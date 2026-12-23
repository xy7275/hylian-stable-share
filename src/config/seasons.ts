export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASON_IDS: SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];

export interface SeasonTheme {
  label: string;
  subtitle: string;
  title: string;
  toast: string;
  sky: {
    top: string;
    mid: string;
    low: string;
    bottom: string;
    glow: string;
    star: string;
    cloud: string;
    sun: string;
  };
  light: {
    hemiSky: number;
    hemiGround: number;
    hemi: number;
    ambient: number;
    ambientI: number;
    sun: number;
    sunI: number;
    fill: number;
    fillI: number;
    rim: number;
    rimI: number;
    front: number;
    frontI: number;
    exposure: number;
  };
  water: [string, string, string, string, string];
}

export const SEASON_THEMES: Record<SeasonId, SeasonTheme> = {
  spring: {
    label: '春',
    subtitle: '花信',
    title: '春 · 花信',
    toast: '春 · 花信：风把花瓣轻轻放在新绿上',
    sky: {
      top: '#9bbbd4',
      mid: '#e8c6d0',
      low: '#e7b7ac',
      bottom: '#c58e8e',
      glow: '#ffe2cf',
      star: '.22',
      cloud: '.44',
      sun: '#ffe9c8',
    },
    light: {
      hemiSky: 0xffe9f1,
      hemiGround: 0x4d402e,
      hemi: 1.72,
      ambient: 0xffe3cd,
      ambientI: 0.36,
      sun: 0xffe382,
      sunI: 2.32,
      fill: 0xa6e5ff,
      fillI: 0.55,
      rim: 0xff9a60,
      rimI: 0.66,
      front: 0xffe090,
      frontI: 0.45,
      exposure: 1.06,
    },
    water: ['#0a4d47', '#11776c', '#43bca5', '#edfff7', '#ffd9be'],
  },
  summer: {
    label: '夏',
    subtitle: '晴昼',
    title: '夏 · 晴昼',
    toast: '夏 · 晴昼：草色正深，流萤绕着灯影飞',
    sky: {
      top: '#225f7b',
      mid: '#559ca1',
      low: '#aecfa9',
      bottom: '#d9bd8d',
      glow: '#ffe5a1',
      star: '.12',
      cloud: '.34',
      sun: '#fff1b8',
    },
    light: {
      hemiSky: 0xd9f2ff,
      hemiGround: 0x344a38,
      hemi: 1.83,
      ambient: 0xfff0d2,
      ambientI: 0.32,
      sun: 0xffefc4,
      sunI: 2.58,
      fill: 0x73d8e0,
      fillI: 0.64,
      rim: 0xffb066,
      rimI: 0.55,
      front: 0xffdfa8,
      frontI: 0.42,
      exposure: 1.03,
    },
    water: ['#034c4b', '#0b8177', '#35c8b2', '#e6fff8', '#ffe4a4'],
  },
  autumn: {
    label: '秋',
    subtitle: '金风',
    title: '秋 · 金风',
    toast: '秋 · 金风：树叶与灯火都染上了琥珀色',
    sky: {
      top: '#5a4266',
      mid: '#bc705e',
      low: '#df9e68',
      bottom: '#b56f61',
      glow: '#ffc779',
      star: '.30',
      cloud: '.50',
      sun: '#ffd089',
    },
    light: {
      hemiSky: 0xffd7b3,
      hemiGround: 0x462a22,
      hemi: 1.58,
      ambient: 0xffbc8d,
      ambientI: 0.35,
      sun: 0xffb865,
      sunI: 2.7,
      fill: 0x8fc3d1,
      fillI: 0.4,
      rim: 0xff7a47,
      rimI: 0.82,
      front: 0xffae77,
      frontI: 0.47,
      exposure: 1.01,
    },
    water: ['#193e3a', '#1d6b5c', '#529f84', '#f6ead2', '#ffbe79'],
  },
  winter: {
    label: '冬',
    subtitle: '初雪',
    title: '冬 · 初雪',
    toast: '冬 · 初雪：雪落下来，驿站把灯留得更亮',
    sky: {
      top: '#192d47',
      mid: '#496580',
      low: '#94a9bd',
      bottom: '#71849d',
      glow: '#d6e8ff',
      star: '.72',
      cloud: '.24',
      sun: '#e6f2ff',
    },
    light: {
      hemiSky: 0xd6e8ff,
      hemiGround: 0x33414f,
      hemi: 1.75,
      ambient: 0xc2d8ef,
      ambientI: 0.32,
      sun: 0xe9f3ff,
      sunI: 2.04,
      fill: 0x8ecfeb,
      fillI: 0.72,
      rim: 0xbdd8f6,
      rimI: 0.46,
      front: 0xd6eaff,
      frontI: 0.4,
      exposure: 0.99,
    },
    water: ['#193742', '#2b6271', '#70adbb', '#f1fbff', '#c7e0ff'],
  },
};

// Fix exact original decimal light color values for 1:1 visual parity
Object.assign(SEASON_THEMES.spring.light, {
  hemiSky: 16771825, hemiGround: 5062718, ambient: 16770269, sun: 16770242, fill: 10938079, rim: 16751536, front: 16769488,
});
Object.assign(SEASON_THEMES.summer.light, {
  hemiSky: 14283775, hemiGround: 3426872, ambient: 16773586, sun: 16773316, fill: 7592400, rim: 16757094, front: 16769192,
});
Object.assign(SEASON_THEMES.autumn.light, {
  hemiSky: 16767155, hemiGround: 4598306, ambient: 16760205, sun: 16759141, fill: 9422017, rim: 16743239, front: 16756599,
});
Object.assign(SEASON_THEMES.winter.light, {
  hemiSky: 14084351, hemiGround: 3359055, ambient: 12769535, sun: 15332351, fill: 9358827, rim: 12441334, front: 14084863,
});

export const SEASON_MATERIAL_COLORS: Record<SeasonId, Record<string, number>> = {
  spring: {
    meadowTop: 15398098, grassTop: 8629854, grassBlade: 9355634, grassBladeGold: 14145169,
    moss: 8431450, mossCap: 8431450, vine: 7182929, vineLeaf: 8959336,
    leaf: 9023076, leafGold: 12963208, leafMuted: 9546356, reed: 7843166,
    reedGold: 13094018, bamboo: 10335599, padMat: 7117410,
  },
  summer: {
    meadowTop: 15137224, grassTop: 6197310, grassBlade: 6266182, grassBladeGold: 14074219,
    moss: 6192696, mossCap: 6192696, vine: 5209397, vineLeaf: 6131267,
    leaf: 5274677, leafGold: 12036428, leafMuted: 6587474, reed: 5211969,
    reedGold: 11841118, bamboo: 9347162, padMat: 4948037,
  },
  autumn: {
    meadowTop: 15780750, grassTop: 11506768, grassBlade: 12097614, grassBladeGold: 14459722,
    moss: 10127173, mossCap: 10127173, vine: 9202999, vineLeaf: 11437384,
    leaf: 11042363, leafGold: 14653502, leafMuted: 11442273, reed: 11571021,
    reedGold: 14000205, bamboo: 10983769, padMat: 9142856,
  },
  winter: {
    meadowTop: 14477816, grassTop: 11124169, grassBlade: 11584208, grassBladeGold: 13950179,
    moss: 8426909, mossCap: 8426909, vine: 7702672, vineLeaf: 9084581,
    leaf: 8493728, leafGold: 11977153, leafMuted: 8821663, reed: 9217712,
    reedGold: 12964056, bamboo: 10136496, padMat: 7902106,
  },
};

export const SEASON_PAD_PALETTES: Record<SeasonId, string[]> = {
  spring: ['#5f9565', '#78aa76', '#91bc82', '#54865e', '#a9bc7f'],
  summer: ['#4b8045', '#5f9650', '#75a35b', '#416f3f', '#8d9b58'],
  autumn: ['#887e43', '#a3924b', '#b09b50', '#776c3f', '#b79d5d'],
  winter: ['#68858d', '#829ba1', '#96b0b5', '#5a7781', '#afc1c2'],
};

export const SEASON_LEAF_PALETTES: Record<SeasonId, string[]> = {
  spring: ['#3e6b43', '#6d9b5f', '#e7aec3', '#f5c7d5', '#ffeef3'],
  summer: ['#254f2b', '#3c773b', '#5a9950', '#86b967', '#c9e29c'],
  autumn: ['#69301f', '#9b4224', '#c75e27', '#e08a39', '#f0be6b'],
  winter: ['#54656b', '#72868a', '#9dafb0', '#c8d4d1', '#eff6f3'],
};

export const SEASON_LEAF_TEXTURE_SEEDS: Array<[string, number]> = [
  ['leafA', 5], ['leafB', 17], ['leafC', 29], ['leafGold', 41],
  ['greenLeafA', 101], ['greenLeafB', 107], ['greenLeafC', 113],
];

export interface ParticleConfig {
  kind: 'petal' | 'firefly' | 'leaf' | 'snow';
  count: number;
  size: number;
  colors: string[];
  opacity: number;
  fall: number;
  wind: number;
  sway: number;
  spanX: number;
  spanZ: number;
  minY: number;
  maxY: number;
}

export const SEASON_PARTICLE_CONFIGS: Record<SeasonId, ParticleConfig> = {
  spring: {
    kind: 'petal', count: 230, size: 10,
    colors: ['#fff2f5', '#ffc7d8', '#ffacbf', '#ffe7d1'],
    opacity: 0.94, fall: 0.38, wind: 0.3, sway: 0.48,
    spanX: 25, spanZ: 16, minY: 0.25, maxY: 8,
  },
  summer: {
    kind: 'firefly', count: 140, size: 15,
    colors: ['#fff7b0', '#ffe787', '#c7f790', '#94efcb'],
    opacity: 0.96, fall: 0, wind: 0.12, sway: 0.24,
    spanX: 23, spanZ: 15, minY: 0.42, maxY: 6.2,
  },
  autumn: {
    kind: 'leaf', count: 235, size: 12.5,
    colors: ['#f2b24c', '#e88b36', '#cb592b', '#f4d27a', '#bb442a'],
    opacity: 0.95, fall: 0.62, wind: 0.4, sway: 0.5,
    spanX: 25, spanZ: 16, minY: 0.2, maxY: 8.1,
  },
  winter: {
    kind: 'snow', count: 580, size: 10,
    colors: ['#ffffff', '#e8f4ff', '#d2e6ff', '#f7fbff'],
    opacity: 0.94, fall: 0.5, wind: 0.25, sway: 0.36,
    spanX: 27, spanZ: 18, minY: 0.25, maxY: 8.9,
  },
};
