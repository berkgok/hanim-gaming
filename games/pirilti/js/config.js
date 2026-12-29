// Oyunun bütün ayar değerleri. Mantıksal saha 480x720; ekrana ölçeklenerek çizilir.
export const W = 480;
export const H = 720;
export const STEP = 1 / 120; // sabit simülasyon adımı (saniye)

export const COLS = 10;
export const BRICK_W = 44;
export const BRICK_H = 20;
export const GAP = 2;
export const CELL_W = BRICK_W + GAP;
export const CELL_H = BRICK_H + GAP;
export const GRID_X = (W - (COLS * BRICK_W + (COLS - 1) * GAP)) / 2;
export const GRID_Y = 64;

export const PADDLE = { y: H - 58, h: 14, w: 88, wide: 132, narrow: 58, keySpeed: 620, pointerSpeed: 3200 };

export const BALL = {
  r: 7,
  base: 320, // 1. bölüm hızı (px/sn)
  perLevel: 11,
  maxBase: 420,
  ramp: 1.6, // kırılan her tuğlada hız artışı
  maxMul: 1.3, // bölüm içi en fazla hızlanma
  hardMax: 780,
  max: 9, // aynı anda en fazla top
};

export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const SHIELD_Y = H - 16;
export const CLEAR_BONUS = 500;

export const COLORS = {
  r: '#ff5d8f',
  o: '#ff9a4d',
  y: '#ffd23f',
  g: '#5ee08a',
  c: '#4dd9e8',
  b: '#5b9dff',
  p: '#b57bff',
  w: '#fff1f6',
};

export const BRICK_TYPES = {
  normal: { hp: 1, points: 10 },
  silver: { hp: 2, points: 25, color: '#c9d3e6' },
  gold: { hp: 3, points: 40, color: '#ffc94a' },
  metal: { hp: Infinity, points: 0, color: '#59617a' },
  bomb: { hp: 1, points: 15, color: '#2b2140' },
};

// Düşen güçler. good:false olanlar zorlaştırır; şekilleri de farklı çizilir.
export const POWERS = {
  wide: { label: 'Geniş Raket', good: true, color: '#5ee08a', dur: 14, weight: 14, minLevel: 1 },
  multi: { label: 'Çoklu Top', good: true, color: '#4dd9e8', dur: 0, weight: 13, minLevel: 1 },
  shield: { label: 'Kalkan', good: true, color: '#5b9dff', dur: 0, weight: 9, minLevel: 1, icon: '🛡️' },
  slow: { label: 'Yavaş Top', good: true, color: '#9be7c4', dur: 12, weight: 8, minLevel: 1, icon: '🐢' },
  sticky: { label: 'Mıknatıs', good: true, color: '#ffb3d1', dur: 14, weight: 8, minLevel: 2, icon: '🧲' },
  laser: { label: 'Lazer', good: true, color: '#ff8a7a', dur: 9, weight: 9, minLevel: 2, icon: '⚡' },
  fire: { label: 'Ateş Topu', good: true, color: '#ffb347', dur: 8, weight: 7, minLevel: 3, icon: '🔥' },
  life: { label: '+1 Can', good: true, color: '#ff7eb6', dur: 0, weight: 3, minLevel: 1, icon: '❤️' },
  narrow: { label: 'Dar Raket', good: false, color: '#e2475d', dur: 10, weight: 6, minLevel: 2 },
  fast: { label: 'Hızlı Top', good: false, color: '#e2475d', dur: 9, weight: 5, minLevel: 3, icon: '💨' },
};

export const SAVE_KEY = 'hanim-gaming:pirilti:v1';
