export const BEAT_SEC = 0.7692307692307693;
export const SCHEDULE_AHEAD = 0.62;

export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

export type TrackId =
  | 'zelda-stable'
  | 'dueling-dawn'
  | 'korok-breeze'
  | 'hyrule-starlight'
  | 'christmas-eve';

export interface MusicTrack {
  id: TrackId;
  title: string;
  subtitle: string;
  bpm: number;
  leadInstrument: 'fiddle' | 'flute' | 'celesta' | 'musicbox' | 'ocarina';
  sleigh?: boolean;
  bellAccent?: boolean;
  loopsPerCycle: number;
  inDefaultPlaylist: boolean;
  chords: number[][];
  // [bar, beatOffset, midiNote, durationBeats]
  melody: Array<[number, number, number, number]>;
}

// Track 1 (default): Nostalgic Hyrule Stable / Epona-inspired pastoral waltz in D major (warm fiddle + harp + cello)
export const ZELDA_STABLE_CHORDS: number[][] = [
  [50, 57, 62, 66, 69], // D
  [55, 59, 62, 67, 71], // G
  [50, 57, 62, 66, 69], // D
  [45, 52, 57, 61, 64], // A
  [47, 54, 59, 62, 66], // Bm
  [55, 59, 62, 67, 71], // G
  [50, 57, 62, 66, 69], // D
  [45, 52, 57, 64, 67], // A7
];

export const ZELDA_STABLE_MELODY: Array<[number, number, number, number]> = [
  // Classic beloved rising stable/ranch contour: D5 - B4 - A4 ...
  [0, 0, 74, 1.0], [0, 1, 71, 0.5], [0, 1.5, 69, 2.2],
  [1, 0, 74, 1.0], [1, 1, 71, 0.5], [1, 1.5, 69, 2.2],
  [2, 0, 74, 0.75], [2, 0.75, 71, 0.5], [2, 1.25, 69, 1.0], [2, 2.25, 71, 0.75], [2, 3, 73, 0.85],
  [3, 0, 69, 2.8], [3, 3, 66, 0.9],
  [4, 0, 71, 1.0], [4, 1, 74, 0.75], [4, 1.75, 78, 1.25], [4, 3, 76, 0.9],
  [5, 0, 74, 1.0], [5, 1, 71, 0.5], [5, 1.5, 74, 1.25], [5, 2.75, 76, 1.1],
  [6, 0, 78, 1.2], [6, 1.25, 76, 0.75], [6, 2, 74, 0.75], [6, 2.75, 71, 1.0],
  [7, 0, 73, 1.5], [7, 1.5, 76, 1.0], [7, 2.5, 74, 1.4],
];

// Track 2: Original peaceful Dueling Peaks morning tune
export const STABLE_CHORDS: number[][] = [
  [50, 57, 62, 66, 69],
  [55, 59, 62, 67, 71],
  [47, 54, 59, 62, 66],
  [45, 52, 57, 61, 64],
  [50, 57, 62, 66, 69],
  [55, 59, 62, 67, 71],
  [40, 52, 55, 59, 62, 67],
  [45, 52, 57, 62, 64, 69],
];

export const STABLE_MELODY: Array<[number, number, number, number]> = [
  [0, 0, 78, 1], [0, 1, 81, 0.5], [0, 1.5, 86, 0.75], [0, 2.5, 81, 0.5], [0, 3, 78, 0.5], [0, 3.5, 76, 0.5],
  [1, 0, 74, 0.5], [1, 0.5, 79, 0.5], [1, 1, 83, 1], [1, 2, 81, 0.5], [1, 2.5, 79, 0.5], [1, 3, 78, 1],
  [2, 0, 74, 0.5], [2, 0.5, 78, 0.5], [2, 1, 83, 1], [2, 2, 81, 0.75], [2, 2.75, 78, 0.25], [2, 3, 74, 1],
  [3, 0, 76, 1], [3, 1, 73, 1], [3, 2, 76, 0.5], [3, 2.5, 81, 0.5], [3, 3, 79, 0.5], [3, 3.5, 76, 0.5],
  [4, 0, 78, 0.75], [4, 0.75, 81, 0.25], [4, 1, 83, 0.5], [4, 1.5, 81, 0.5], [4, 2, 78, 0.75], [4, 2.75, 76, 0.25], [4, 3, 74, 1],
  [5, 0, 83, 0.5], [5, 0.5, 81, 0.5], [5, 1, 79, 1], [5, 2, 83, 0.5], [5, 2.5, 86, 0.5], [5, 3, 83, 0.5], [5, 3.5, 81, 0.5],
  [6, 0, 79, 1], [6, 1, 76, 0.5], [6, 1.5, 79, 0.5], [6, 2, 83, 0.75], [6, 2.75, 81, 0.25], [6, 3, 79, 0.5], [6, 3.5, 76, 0.5],
  [7, 0, 74, 0.5], [7, 0.5, 76, 0.5], [7, 1, 78, 0.5], [7, 1.5, 76, 0.5], [7, 2, 74, 0.5], [7, 2.5, 76, 0.5], [7, 3, 81, 1],
];

// Track 3: Breezy woodland stroll in G major (Korok Forest vibe)
const KOROK_CHORDS: number[][] = [
  [55, 59, 62, 67, 71], // G
  [48, 55, 60, 64, 67], // C
  [52, 55, 59, 64, 67], // Em
  [50, 57, 62, 66, 69], // D
  [55, 59, 62, 67, 71], // G
  [48, 55, 60, 64, 67], // C
  [45, 52, 57, 60, 64], // Am
  [50, 57, 62, 66, 69], // D
];

const KOROK_MELODY: Array<[number, number, number, number]> = [
  [0, 0, 79, 0.5], [0, 0.5, 83, 0.5], [0, 1, 86, 0.75], [0, 2, 83, 0.5], [0, 2.5, 79, 0.5], [0, 3, 81, 0.85],
  [1, 0, 84, 0.75], [1, 1, 83, 0.5], [1, 1.5, 81, 0.5], [1, 2, 79, 1.2], [1, 3.25, 76, 0.65],
  [2, 0, 79, 0.5], [2, 0.5, 81, 0.5], [2, 1, 83, 0.75], [2, 2, 79, 0.5], [2, 2.5, 76, 0.5], [2, 3, 74, 0.85],
  [3, 0, 78, 1.0], [3, 1, 81, 0.5], [3, 1.5, 83, 0.5], [3, 2, 81, 1.6],
  [4, 0, 79, 0.5], [4, 0.5, 83, 0.5], [4, 1, 86, 0.5], [4, 1.5, 88, 0.5], [4, 2, 86, 0.75], [4, 3, 83, 0.75],
  [5, 0, 84, 0.5], [5, 0.5, 86, 0.5], [5, 1, 88, 1.0], [5, 2, 84, 0.75], [5, 3, 79, 0.85],
  [6, 0, 81, 0.75], [6, 1, 84, 0.5], [6, 1.5, 83, 0.5], [6, 2, 81, 0.75], [6, 3, 79, 0.85],
  [7, 0, 78, 0.75], [7, 1, 79, 0.5], [7, 1.5, 81, 0.75], [7, 2.5, 79, 1.4],
];

// Track 4: Quiet Hyrule Starlight Lullaby in F major (slow music box + warm pads)
const STAR_CHORDS: number[][] = [
  [53, 57, 60, 65, 69], // F
  [46, 53, 58, 62, 65], // Bb
  [50, 57, 62, 65, 69], // Dm
  [48, 55, 60, 64, 67], // C
  [53, 57, 60, 65, 69], // F
  [46, 53, 58, 62, 65], // Bb
  [43, 50, 55, 58, 62], // Gm
  [48, 55, 60, 64, 67], // C
];

const STAR_MELODY: Array<[number, number, number, number]> = [
  [0, 0, 77, 1.4], [0, 1.5, 81, 0.9], [0, 2.5, 84, 1.4],
  [1, 0, 82, 1.4], [1, 1.5, 81, 0.9], [1, 2.5, 79, 1.3],
  [2, 0, 77, 1.0], [2, 1, 79, 1.0], [2, 2, 81, 1.8],
  [3, 0, 79, 2.0], [3, 2, 76, 1.6],
  [4, 0, 77, 1.4], [4, 1.5, 81, 0.9], [4, 2.5, 86, 1.4],
  [5, 0, 84, 1.2], [5, 1.5, 82, 0.9], [5, 2.5, 81, 1.3],
  [6, 0, 79, 1.0], [6, 1, 77, 1.0], [6, 2, 74, 1.6],
  [7, 0, 76, 1.4], [7, 1.5, 79, 0.9], [7, 2.5, 77, 1.4],
];

// Track 5: Christmas Eve
export const CHRISTMAS_CHORDS: number[][] = [
  [48, 55, 60, 64, 67],
  [48, 55, 60, 64, 67],
  [53, 57, 60, 65, 69],
  [48, 55, 60, 64, 67],
  [48, 55, 60, 64, 67],
  [48, 55, 60, 64, 67],
  [53, 57, 60, 65, 69],
  [55, 59, 62, 67, 71],
];

export const CHRISTMAS_MELODY: Array<[number, number, number, number]> = [
  [0, 0, 64, 0.5], [0, 0.5, 64, 0.5], [0, 1, 64, 1], [0, 2, 64, 0.5], [0, 2.5, 64, 0.5], [0, 3, 64, 0.5],
  [1, 0, 64, 0.5], [1, 0.5, 67, 0.5], [1, 1, 72, 0.5], [1, 1.5, 74, 0.5], [1, 2, 76, 1.8],
  [2, 0, 77, 0.5], [2, 0.5, 77, 0.5], [2, 1, 77, 0.5], [2, 1.5, 77, 0.5], [2, 2, 77, 0.5], [2, 2.5, 76, 0.5], [2, 3, 76, 0.5], [2, 3.5, 76, 0.5],
  [3, 0, 76, 0.5], [3, 0.5, 74, 0.5], [3, 1, 74, 0.5], [3, 1.5, 76, 0.5], [3, 2, 74, 1.5], [3, 3.5, 67, 0.5],
  [4, 0, 64, 0.5], [4, 0.5, 64, 0.5], [4, 1, 64, 1], [4, 2, 64, 0.5], [4, 2.5, 64, 0.5], [4, 3, 64, 0.5],
  [5, 0, 64, 0.5], [5, 0.5, 67, 0.5], [5, 1, 72, 0.5], [5, 1.5, 74, 0.5], [5, 2, 76, 1.8],
  [6, 0, 77, 0.5], [6, 0.5, 77, 0.5], [6, 1, 77, 0.5], [6, 1.5, 77, 0.5], [6, 2, 77, 0.5], [6, 2.5, 76, 0.5], [6, 3, 76, 0.5], [6, 3.5, 76, 0.5],
  [7, 0, 74, 0.5], [7, 0.5, 74, 0.5], [7, 1, 74, 0.5], [7, 1.5, 76, 0.5], [7, 2, 74, 1], [7, 3, 72, 1],
];

export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: 'zelda-stable',
    title: '海拉鲁驿站 · 旅人归途',
    subtitle: '提琴与竖琴 · 经典驿站主题变奏',
    bpm: 82,
    leadInstrument: 'fiddle',
    bellAccent: true,
    loopsPerCycle: 2,
    inDefaultPlaylist: true,
    chords: ZELDA_STABLE_CHORDS,
    melody: ZELDA_STABLE_MELODY,
  },
  {
    id: 'dueling-dawn',
    title: '双子山晨雾',
    subtitle: '田园木琴与竖琴',
    bpm: 78,
    leadInstrument: 'ocarina',
    bellAccent: true,
    loopsPerCycle: 2,
    inDefaultPlaylist: true,
    chords: STABLE_CHORDS,
    melody: STABLE_MELODY,
  },
  {
    id: 'korok-breeze',
    title: '克洛格林间微风',
    subtitle: '轻快竹笛与林间拨弦',
    bpm: 92,
    leadInstrument: 'flute',
    loopsPerCycle: 2,
    inDefaultPlaylist: true,
    chords: KOROK_CHORDS,
    melody: KOROK_MELODY,
  },
  {
    id: 'hyrule-starlight',
    title: '海拉鲁星夜摇篮曲',
    subtitle: '八音盒与暖音垫',
    bpm: 66,
    leadInstrument: 'musicbox',
    bellAccent: true,
    loopsPerCycle: 2,
    inDefaultPlaylist: true,
    chords: STAR_CHORDS,
    melody: STAR_MELODY,
  },
  {
    id: 'christmas-eve',
    title: '驿站圣诞夜',
    subtitle: '雪橇铃与钢片琴',
    bpm: 88,
    leadInstrument: 'celesta',
    sleigh: true,
    bellAccent: true,
    loopsPerCycle: 2,
    inDefaultPlaylist: false,
    chords: CHRISTMAS_CHORDS,
    melody: CHRISTMAS_MELODY,
  },
];
