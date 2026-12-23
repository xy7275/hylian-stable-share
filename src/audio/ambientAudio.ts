import {
  MUSIC_TRACKS,
  SCHEDULE_AHEAD,
  midiToFreq,
  type MusicTrack,
  type TrackId,
} from './musicData';

export type MusicStatus = 'idle' | 'playing' | 'muted' | 'blocked' | 'unavailable' | 'campfire';
export type LoopMode = 'playlist' | 'single';

export interface AmbientAudio {
  enable: () => Promise<boolean>;
  disable: () => void;
  playSfx: (name: string) => void;
  setChristmas: (on: boolean) => void;
  setTrack: (id: TrackId, startIfPaused?: boolean) => void;
  getTrackId: () => TrackId;
  getCurrentTrack: () => MusicTrack;
  getTracks: () => MusicTrack[];
  setLoopMode: (mode: LoopMode) => void;
  getLoopMode: () => LoopMode;
  setCampfireNoise: (on: boolean) => void;
  readonly isCampfireActive: boolean;
  setVolume: (v: number) => void;
  getVolume: () => number;
  readonly playing: boolean;
  readonly wanted: boolean;
  readonly contextState: string;
}

export function createAmbientAudio(
  onStatus: (s: MusicStatus) => void = () => {},
  onTrackChange: (track: MusicTrack) => void = () => {}
): AmbientAudio {
  let ctx: AudioContext | null = null;
  let comp: DynamicsCompressorNode | null = null;
  let musicGain: GainNode | null = null;
  let reverbBus: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let campfireGain: GainNode | null = null;
  let campfireSource: AudioBufferSourceNode | null = null;
  let fireBuffer: Promise<AudioBuffer> | null = null;
  let fireStopTimer = 0;

  let noiseBuf: AudioBuffer | null = null;
  let timer: number | null = null;
  let christmas = false;
  let currentTrackId: TrackId = 'zelda-stable';
  let prevTrackBeforeXmas: TrackId | null = null;
  let loopMode: LoopMode = 'playlist';
  let loopsDone = 0;

  let beatIndex = 0;
  let nextBeatTime = 0;
  let wanted = false;
  let playing = false;
  let volume = 0.7;
  let suspendedByHidden = false;

  // The campfire takes over from the playlist until the listener moves away.
  let campfireActive = false;
  let wasPlayingBeforeCampfire = false;

  const getTrack = (id: TrackId = currentTrackId): MusicTrack =>
    MUSIC_TRACKS.find((t) => t.id === id) || MUSIC_TRACKS[0];

  const getBeatSec = () => 60 / getTrack().bpm;

  function ensureContext(): AudioContext {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) throw new Error('Web Audio is not available in this browser');
    ctx = new AudioCtx();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.012;
    comp.release.value = 0.35;
    comp.connect(ctx.destination);

    musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(comp);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.9 * volume;
    sfxGain.connect(comp);

    campfireGain = ctx.createGain();
    campfireGain.gain.value = 0;
    campfireGain.connect(comp);

    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 3), ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;

    reverbBus = ctx.createGain();
    reverbBus.gain.value = 1;
    reverbBus.connect(musicGain);

    const irBuf = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.1), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = irBuf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < data.length; i++) {
        lp = lp * 0.72 + (Math.random() * 2 - 1) * 0.28;
        data[i] = lp * Math.exp((-i / ctx.sampleRate) * 3.25) * 0.75;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = irBuf;
    const wet = ctx.createGain();
    wet.gain.value = 0.17;
    reverbBus.connect(wet);
    wet.connect(conv);
    conv.connect(musicGain);
    return ctx;
  }

  function routePan(node: AudioNode, pan = 0): void {
    if (!ctx || !reverbBus) return;
    if (!ctx.createStereoPanner) {
      node.connect(reverbBus);
      return;
    }
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    p.connect(reverbBus);
  }

  function playPluck(t: number, midi: number, dur: number, vol = 0.055, pan = 0): void {
    if (!ctx) return;
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = midiToFreq(midi);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = midiToFreq(midi + 12);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(720, t + dur + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(1e-4, t + dur + 0.4);
    const g2 = ctx.createGain();
    g2.gain.value = 0.16;
    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    routePan(g, pan);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.45);
    o2.stop(t + dur + 0.45);
  }

  function playPad(t: number, chord: number[], beats: number): void {
    if (!ctx) return;
    const dur = beats * getBeatSec();
    for (let i = 0; i < chord.length; i++) {
      const m = chord[i];
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = i === 0 ? 'sine' : 'triangle';
      o2.type = 'sine';
      o1.frequency.value = midiToFreq(m);
      o2.frequency.value = midiToFreq(m + 12);
      o1.detune.value = (i - 2) * 2.2;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = i === 0 ? 500 : 860;
      const g = ctx.createGain();
      const g2 = ctx.createGain();
      g2.gain.value = 0.14;
      const peak = i === 0 ? 0.105 : 0.036;
      g.gain.setValueAtTime(1e-4, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.72);
      g.gain.setValueAtTime(peak, t + Math.max(0.85, dur - 0.18));
      g.gain.exponentialRampToValueAtTime(1e-4, t + dur + 1.2);
      o1.connect(lp);
      o2.connect(g2);
      g2.connect(lp);
      lp.connect(g);
      routePan(g, ((i % 3) - 1) * 0.16);
      o1.start(t);
      o2.start(t);
      o1.stop(t + dur + 1.25);
      o2.stop(t + dur + 1.25);
    }
  }

  function playLead(t: number, midi: number, beats: number, instrument: MusicTrack['leadInstrument'], vol = 0.072): void {
    if (!ctx) return;
    const dur = Math.max(0.18, beats * getBeatSec());
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';

    let attack = 0.055;
    let vibratoHz = 5.0;
    let vibratoDepth = 1.8;
    let secondVol = 0.17;

    if (instrument === 'fiddle') {
      // Warm Zelda stable bowed fiddle (richer harmonics + expressive vibrato)
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o2.frequency.value = midiToFreq(midi + 12);
      lp.frequency.value = 1750;
      lp.Q.value = 1.1;
      attack = 0.095;
      vibratoHz = 5.5;
      vibratoDepth = 2.6;
      secondVol = 0.24;
      vol *= 0.85;
    } else if (instrument === 'flute') {
      o1.type = 'sine';
      o2.type = 'triangle';
      o2.frequency.value = midiToFreq(midi + 12);
      lp.frequency.value = 2200;
      lp.Q.value = 0.5;
      attack = 0.07;
      vibratoHz = 4.6;
      vibratoDepth = 1.6;
      secondVol = 0.14;
    } else if (instrument === 'musicbox' || instrument === 'celesta') {
      o1.type = 'sine';
      o2.type = 'sine';
      o2.frequency.value = midiToFreq(midi + 12);
      lp.frequency.value = 3200;
      lp.Q.value = 0.5;
      attack = 0.008;
      vibratoHz = 0;
      vibratoDepth = 0;
      secondVol = instrument === 'celesta' ? 0.28 : 0.34;
    } else {
      // ocarina
      o1.type = 'triangle';
      o2.type = 'sine';
      o2.frequency.value = midiToFreq(midi + 12);
      lp.frequency.value = 2100;
      lp.Q.value = 0.6;
    }

    o1.frequency.value = midiToFreq(midi);
    const g2 = ctx.createGain();
    g2.gain.value = secondVol;
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    if (instrument === 'musicbox' || instrument === 'celesta') {
      g.gain.exponentialRampToValueAtTime(1e-4, t + dur + 1.05);
    } else {
      g.gain.setValueAtTime(vol * 0.86, t + Math.max(attack + 0.04, dur - 0.09));
      g.gain.exponentialRampToValueAtTime(1e-4, t + dur + 0.25);
    }

    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    routePan(g, -0.1);

    let lfo: OscillatorNode | null = null;
    if (vibratoDepth > 0) {
      lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      lfo.frequency.value = vibratoHz;
      lfoG.gain.value = vibratoDepth;
      lfo.connect(lfoG);
      lfoG.connect(o1.frequency);
      lfoG.connect(o2.frequency);
      lfo.start(t);
    }

    const stopAt = t + dur + (instrument === 'musicbox' || instrument === 'celesta' ? 1.1 : 0.32);
    o1.start(t);
    o2.start(t);
    o1.stop(stopAt);
    o2.stop(stopAt);
    lfo?.stop(stopAt);
  }

  function playBell(t: number, midi: number, vol = 0.024): void {
    if (!ctx) return;
    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = midiToFreq(midi);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = midiToFreq(midi + 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 1.45);
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    o1.connect(g);
    o2.connect(g2);
    g2.connect(g);
    routePan(g, 0.28);
    o1.start(t);
    o2.start(t);
    o1.stop(t + 1.5);
    o2.stop(t + 1.5);
  }

  function playSleigh(t: number, vol = 0.024): void {
    if (!ctx || !noiseBuf || !reverbBus) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4600;
    hp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 0.17);
    src.connect(hp);
    hp.connect(g);
    g.connect(reverbBus);
    src.start(t, Math.random() * 1.25);
    src.stop(t + 0.19);
  }

  function tone(t: number, f0: number, dur: number, vol: number, type: OscillatorType = 'sine', f1: number | null = null): void {
    if (!ctx || !sfxGain) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.connect(g);
    g.connect(sfxGain);
    o.start(t);
    o.stop(t + dur + 0.04);
  }

  function noise(t: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', f0 = 900, q = 1, f1: number | null = null): void {
    if (!ctx || !noiseBuf || !sfxGain) return;
    const src = ctx.createBufferSource();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = noiseBuf;
    flt.type = type;
    flt.frequency.setValueAtTime(f0, t);
    flt.Q.value = q;
    if (f1) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.014);
    g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(sfxGain);
    src.start(t, Math.random() * 1.35);
    src.stop(t + dur + 0.04);
  }

  function playSfx(name: string): void {
    try {
      const c = ensureContext();
      if (c.state === 'suspended') c.resume().catch(() => {});
    } catch {
      return;
    }
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.008;
    if (name === 'head') {
      tone(t, 210, 0.17, 0.095, 'triangle', 128);
      tone(t, 410, 0.08, 0.032, 'sine', 250);
    } else if (name === 'tent') {
      noise(t, 0.72, 0.035, 'bandpass', 1050, 0.8, 420);
      tone(t + 0.05, 659, 0.45, 0.032);
      tone(t + 0.14, 880, 0.45, 0.03);
      tone(t + 0.24, 1046, 0.52, 0.027);
    } else if (name === 'entrance') {
      for (let i = 0; i < 3; i++) {
        const dt = t + i * 0.21;
        const v = [0.07, 0.052, 0.036][i];
        tone(dt, 1318, 0.58, v);
        tone(dt + 0.004, 1760, 0.46, v * 0.56);
        tone(dt + 0.008, 2640, 0.3, v * 0.28);
      }
    } else if (name === 'fire-on') {
      // Use a short burst from the same recording when the pot is stirred.
      const bus = sfxGain;
      const context = ctx;
      if (bus) void loadFire(context).then((buffer) => {
        const wood = context.createBufferSource();
        const gain = context.createGain();
        wood.buffer = buffer;
        wood.connect(gain).connect(bus);
        const start = context.currentTime;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.75, start + 0.075);
        gain.gain.linearRampToValueAtTime(0, start + 1.1);
        wood.start(start, 11.7, 1.1);
      }).catch(() => {});
    } else if (name === 'fire-off') {
      noise(t, 0.45, 0.06, 'bandpass', 1250, 0.9, 320);
      tone(t, 160, 0.18, 0.028, 'sine', 90);
    } else if (name === 'wagon') {
      noise(t, 0.1, 0.1, 'bandpass', 620, 1.1, 430);
      noise(t + 0.12, 0.11, 0.075, 'bandpass', 520, 1.2);
      tone(t + 0.07, 860, 0.2, 0.022, 'sine', 610);
    } else if (name === 'horse') {
      noise(t, 0.28, 0.18, 'bandpass', 320, 1.3, 230);
      noise(t + 0.21, 0.13, 0.09, 'bandpass', 270, 1.2);
      tone(t, 145, 0.19, 0.035, 'sine', 110);
    } else if (name === 'pond') {
      tone(t, 860, 0.24, 0.042, 'sine', 390);
      noise(t, 0.15, 0.028, 'highpass', 1600, 0.8);
      tone(t + 0.14, 730, 0.22, 0.032, 'sine', 330);
    } else if (name === 'season') {
      tone(t, 523, 0.38, 0.024);
      tone(t + 0.07, 659, 0.4, 0.024);
      tone(t + 0.14, 880, 0.46, 0.022);
    } else if (name === 'paper') {
      noise(t, 0.16, 0.038, 'highpass', 1400, 0.8);
    } else if (name === 'page-flip') {
      // Realistic two-stage paper page rustle + gentle landing tap
      noise(t, 0.15, 0.06, 'bandpass', 1250, 0.9, 2800);
      noise(t + 0.09, 0.22, 0.045, 'bandpass', 2400, 1.1, 950);
      tone(t + 0.28, 130, 0.07, 0.028, 'sine', 72);
    } else if (name === 'unwrap') {
      noise(t + 0.02, 0.3, 0.075, 'bandpass', 780, 0.85, 1900);
      tone(t + 0.16, 523, 0.32, 0.034);
      tone(t + 0.25, 659, 0.36, 0.034);
      tone(t + 0.34, 784, 0.42, 0.032);
      tone(t + 0.45, 1047, 0.56, 0.028);
    } else if (name === 'korok') {
      [880, 1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => {
        tone(t + i * 0.065, f, 0.36, 0.048, 'triangle');
        tone(t + i * 0.065 + 0.01, f * 2, 0.22, 0.018, 'sine');
      });
    } else if (name === 'cook-great') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone(t + i * 0.07, f, 0.5, 0.05, 'triangle');
      });
    } else if (name === 'cook-dubious') {
      tone(t, 360, 0.28, 0.06, 'sawtooth', 190);
      tone(t + 0.18, 220, 0.34, 0.05, 'triangle', 140);
    } else if (name === 'horse-feed') {
      noise(t, 0.09, 0.07, 'bandpass', 950, 1.8);
      noise(t + 0.14, 0.09, 0.07, 'bandpass', 1050, 1.8);
      tone(t + 0.28, 587.3, 0.32, 0.042, 'sine');
      tone(t + 0.38, 880, 0.42, 0.042, 'sine');
    }
  }

  // Vite embeds the crossfaded recording in the single-file build.
  function loadFire(context: AudioContext) {
    fireBuffer ??= fetch(new URL('../assets/campfire.mp3', import.meta.url))
      .then((response) => {
        if (!response.ok) throw new Error('无法读取柴火声');
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data));
    return fireBuffer;
  }

  async function startCampfire(context: AudioContext, bus: GainNode) {
    clearTimeout(fireStopTimer);
    if (campfireSource) return;
    try {
      const buffer = await loadFire(context);
      // A quick click away or a second click can happen during decoding.
      if (!campfireActive || campfireSource) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(bus);
      source.start();
      campfireSource = source;
    } catch (error) {
      fireBuffer = null;
      console.warn('柴火声解码失败', error);
      if (campfireActive) setCampfireNoise(false);
    }
  }

  function scheduleBeat(beat: number, t: number): void {
    const track = getTrack();
    const beatSec = getBeatSec();
    const bar = Math.floor(beat / 4) % track.chords.length;
    const bInBar = beat % 4;
    const chord = track.chords[bar];
    if (bInBar === 0) {
      playPad(t, chord, 4);
      if (track.bellAccent) playBell(t, chord[chord.length - 1] + 12, 0.022);
    }
    if (track.sleigh) playSleigh(t, bInBar === 0 ? 0.032 : 0.016);
    const arp = [chord[1], chord[2], chord[3], chord[2], chord[1], chord[3], chord[Math.min(4, chord.length - 1)], chord[2]];
    playPluck(t, arp[(bInBar * 2 + bar) % arp.length], beatSec * 0.86, 0.048, -0.22);
    playPluck(t + beatSec * 0.5, arp[(bInBar * 2 + bar + 3) % arp.length], beatSec * 0.72, 0.032, 0.28);
    if (bInBar === 0 || bInBar === 2) playPluck(t, chord[0], beatSec * 1.9, 0.058, 0);
    for (const [mBar, mBeat, note, dur] of track.melody) {
      if (mBar === bar && mBeat >= bInBar && mBeat < bInBar + 1) {
        playLead(t + (mBeat - bInBar) * beatSec, note, dur, track.leadInstrument, 0.07);
      }
    }
  }

  function advancePlaylistTrack() {
    const list = christmas
      ? MUSIC_TRACKS
      : MUSIC_TRACKS.filter((t) => t.inDefaultPlaylist);
    const idx = list.findIndex((t) => t.id === currentTrackId);
    const next = list[(idx + 1) % list.length];
    if (next) {
      currentTrackId = next.id;
      loopsDone = 0;
      onTrackChange(next);
    }
  }

  function pump(): void {
    if (!ctx || ctx.state !== 'running' || !timer || campfireActive) return;
    if (nextBeatTime < ctx.currentTime - 0.15) nextBeatTime = ctx.currentTime + 0.05;
    while (nextBeatTime < ctx.currentTime + SCHEDULE_AHEAD) {
      const track = getTrack();
      const totalBeats = track.chords.length * 4;
      scheduleBeat(beatIndex, nextBeatTime);
      nextBeatTime += getBeatSec();
      beatIndex += 1;
      if (beatIndex >= totalBeats) {
        beatIndex = 0;
        loopsDone += 1;
        if (loopMode === 'playlist' && !christmas && loopsDone >= track.loopsPerCycle) {
          advancePlaylistTrack();
        }
      }
    }
  }

  function restartScheduler() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (ctx && playing && !campfireActive && ctx.state === 'running') {
      beatIndex = 0;
      loopsDone = 0;
      nextBeatTime = ctx.currentTime + 0.08;
      pump();
      timer = window.setInterval(pump, 80);
    }
  }

  async function enable(): Promise<boolean> {
    wanted = true;
    try {
      ensureContext();
    } catch (err) {
      console.warn('[BGM]', err);
      onStatus('unavailable');
      return false;
    }
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch { /* ignore */ }
    }
    if (!wanted || !ctx) return false;
    if (ctx.state !== 'running') {
      onStatus('blocked');
      return false;
    }
    if (campfireActive) {
      // Remember user wants BGM back once leaving the campfire!
      wasPlayingBeforeCampfire = true;
      onStatus('campfire');
      return true;
    }
    playing = true;
    restartScheduler();
    if (musicGain) {
      musicGain.gain.cancelScheduledValues(ctx.currentTime);
      musicGain.gain.setTargetAtTime(volume, ctx.currentTime, 0.09);
    }
    onStatus('playing');
    onTrackChange(getTrack());
    return true;
  }

  function disable(): void {
    wanted = false;
    playing = false;
    wasPlayingBeforeCampfire = false;
    suspendedByHidden = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (ctx && musicGain) {
      musicGain.gain.cancelScheduledValues(ctx.currentTime);
      musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    }
    onStatus(campfireActive ? 'campfire' : 'muted');
  }

  function setCampfireNoise(on: boolean): void {
    if (on === campfireActive) return;
    try {
      const c = ensureContext();
      if (c.state === 'suspended') c.resume().catch(() => {});
    } catch {
      return;
    }
    if (!ctx || !campfireGain || !musicGain) return;
    campfireActive = on;

    if (on) {
      wasPlayingBeforeCampfire = playing || wanted;
      // Pause music scheduler & fade BGM down cleanly
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      musicGain.gain.cancelScheduledValues(ctx.currentTime);
      musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.14);

      void startCampfire(ctx, campfireGain);
      campfireGain.gain.cancelScheduledValues(ctx.currentTime);
      campfireGain.gain.setTargetAtTime(1.45 * volume, ctx.currentTime, 0.22);
      onStatus('campfire');
    } else {
      campfireGain.gain.cancelScheduledValues(ctx.currentTime);
      campfireGain.gain.setTargetAtTime(0, ctx.currentTime, 0.18);
      fireStopTimer = window.setTimeout(() => {
        if (campfireActive || !campfireSource) return;
        campfireSource.stop();
        campfireSource.disconnect();
        campfireSource = null;
      }, 960);

      if (wasPlayingBeforeCampfire && wanted) {
        playing = true;
        restartScheduler();
        musicGain.gain.cancelScheduledValues(ctx.currentTime);
        musicGain.gain.setTargetAtTime(volume, ctx.currentTime, 0.25);
        onStatus('playing');
      } else {
        onStatus(playing ? 'playing' : 'muted');
      }
    }
  }

  function setTrack(id: TrackId, startIfPaused = false): void {
    const track = getTrack(id);
    currentTrackId = track.id;
    loopsDone = 0;
    onTrackChange(track);
    if (startIfPaused && !playing && !campfireActive) {
      void enable();
      return;
    }
    restartScheduler();
  }

  function setChristmas(on: boolean): void {
    christmas = !!on;
    if (on) {
      prevTrackBeforeXmas = currentTrackId;
      currentTrackId = 'christmas-eve';
    } else if (prevTrackBeforeXmas) {
      currentTrackId = prevTrackBeforeXmas;
      prevTrackBeforeXmas = null;
    }
    loopsDone = 0;
    onTrackChange(getTrack());
    restartScheduler();
  }

  function setLoopMode(mode: LoopMode): void {
    loopMode = mode;
  }

  function setVolume(v: number): void {
    volume = Math.max(0, Math.min(1, v));
    if (ctx) {
      if (musicGain && playing && !campfireActive) {
        musicGain.gain.setTargetAtTime(volume, ctx.currentTime, 0.06);
      }
      if (campfireGain && campfireActive) {
        campfireGain.gain.setTargetAtTime(1.45 * volume, ctx.currentTime, 0.06);
      }
      if (sfxGain) {
        sfxGain.gain.setTargetAtTime(0.9 * volume, ctx.currentTime, 0.06);
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      if (playing || campfireActive) {
        suspendedByHidden = true;
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        ctx.suspend().catch(() => {});
      }
    } else if (suspendedByHidden) {
      suspendedByHidden = false;
      ctx.resume().then(() => {
        if (playing && !campfireActive && !timer && ctx && ctx.state === 'running') {
          nextBeatTime = ctx.currentTime + 0.08;
          pump();
          timer = window.setInterval(pump, 80);
        }
      }).catch(() => {});
    }
  });

  return {
    enable,
    disable,
    playSfx,
    setChristmas,
    setTrack,
    getTrackId: () => currentTrackId,
    getCurrentTrack: () => getTrack(),
    getTracks: () => MUSIC_TRACKS,
    setLoopMode,
    getLoopMode: () => loopMode,
    setCampfireNoise,
    get isCampfireActive() { return campfireActive; },
    setVolume,
    getVolume: () => volume,
    get playing() { return playing; },
    get wanted() { return wanted; },
    get contextState() { return ctx?.state || 'idle'; },
  };
}
