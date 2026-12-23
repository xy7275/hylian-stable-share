import * as THREE from 'three';

export interface HotspotDef {
  id: 'head' | 'tent' | 'entrance' | 'camp' | 'wagon' | 'horse' | 'pond';
  label: string;
  anchor: THREE.Vector3;
  kicker: string;
  title: string;
  body: string;
  tags: string[];
  view: {
    target: THREE.Vector3;
    dir: THREE.Vector3;
    dist: number;
    zoom: number;
  };
  tagsAnchor?: [THREE.Vector3, THREE.Vector3];
  el?: HTMLButtonElement;
  el2?: HTMLButtonElement;
  chip?: HTMLButtonElement;
}

export const ACTION_TOASTS: Record<string, string> = {
  head: '马头轻轻点了点头，像在说：欢迎回来。',
  tent: '风穿过布幔，檐下的灯一盏盏亮起来。',
  entrance: '铜铃响了几声，把远路的人都轻轻唤住。',
  camp: '炉火旺了一瞬，锅里的汤咕嘟起来。',
  wagon: '车轮转了转，星屑从车篷里落下来。',
  horse: '旅马轻轻打了个响鼻，几颗爱心飘了上来。',
  pond: '几尾锦鲤摆着尾巴，从莲叶边游过。',
};

export interface TourStop {
  id?: HotspotDef['id'];
  view?: string;
  ms: number;
  label: string;
  final?: boolean;
}

export const TOUR_STOPS: TourStop[] = [
  { id: 'head', ms: 3900, label: '马头圆帐 · 去最高的地方看看' },
  { id: 'tent', ms: 3800, label: '布幔圆帐 · 听风穿过十二道开间' },
  { id: 'entrance', ms: 4100, label: 'STABLE 门头 · 听一声铜铃' },
  { id: 'camp', ms: 4000, label: '篝火边 · 把今晚的汤煮上' },
  { id: 'wagon', ms: 3700, label: '旅行货车 · 下一段路在篷布下' },
  { id: 'horse', ms: 3700, label: '旅马 · 一路辛苦了' },
  { id: 'pond', ms: 4100, label: '莲池小径 · 看锦鲤把水光带走' },
  { view: 'reference', ms: 2800, label: '回到驿站门前', final: true },
];

export const IDLE_QUOTES = [
  '炉火还亮着，你可以多坐一会儿。',
  '不用急着赶路，驿站今晚替你留着灯。',
  '风尘可以留在门外，故事慢慢讲就好。',
  '如果今天有点累，就把脚步放轻一些。',
  '林克，今天也辛苦了。慢一点，也是一种抵达。',
  '外面的风很大，驿站里的灯很暖。',
  '你回来就好，故事可以慢慢讲。',
  '有些路，不必急着抵达。',
];

export const CHRISTMAS_IDLE_QUOTES = [
  '圣诞快乐，旅人。雪落在驿站，灯一盏盏为你亮着。',
  '愿今晚的炉火，替你焙热一路的风雪。',
  'Merry Christmas · 把疲惫留在门外，把故事带进灯里。',
  '愿这个冬天，总有一盏灯为你留着。',
  '雪落得很轻，驿站的祝福也很轻：一路平安。',
  '圣诞的钟声很远，这里的炉火很近。',
  '把想说的话挂在圣诞树上，风会替你带到远方。',
  '今晚不必急着赶路，雪会替你多留一会儿。',
];
