// Oyunun bütün ayar değerleri. Mantıksal saha 480x720; ekrana ölçeklenerek çizilir.
export const W = 480;
export const H = 720;
export const STEP = 1 / 120; // sabit simülasyon adımı (saniye)

// Izgara: 15 sütun (tek sayı: şekillerin bir orta sütunu olsun), en çok 13 satır.
// Tuğlalar kareye yakın tutuldu ki çiçek gibi şekiller basık görünmesin.
export const COLS = 15;
export const MAX_ROWS = 13;
export const BRICK_W = 29;
export const BRICK_H = 22;
export const GAP = 2;
export const CELL_W = BRICK_W + GAP;
export const CELL_H = BRICK_H + GAP;
export const GRID_X = (W - (COLS * BRICK_W + (COLS - 1) * GAP)) / 2;
export const GRID_Y = 56;

export const PADDLE = { y: H - 58, h: 14, w: 88, wide: 132, narrow: 58, keySpeed: 620, pointerSpeed: 3200 };

export const BALL = {
  r: 7,
  big: 12, // Balkabağı gücündeki yarıçap
  base: 320, // 1. bölüm hızı (px/sn)
  perLevel: 11,
  maxBase: 420,
  ramp: 1.1, // kırılan her tuğlada hız artışı
  maxMul: 1.3, // bölüm içi en fazla hızlanma
  hardMax: 780,
  max: 9, // aynı anda en fazla top
};

export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const SHIELD_Y = H - 16;
export const CLEAR_BONUS = 500;

// Tuğla renkleri: mat, kağıt gibi. Harfler bölüm üreticisinin kullandığı kısaltmalar.
export const COLORS = {
  r: '#f0566f', // gül kırmızısı
  o: '#ff9248',
  y: '#ffcd45',
  g: '#4fbf7f',
  l: '#9bd558', // filiz yeşili
  c: '#3fc3d4',
  b: '#5788f2',
  p: '#a678ee',
  k: '#ff9fc0', // pembe
  w: '#fff9ee',
  n: '#b3774c', // toprak / dal
  d: '#3b3561', // koyu (gövde, göz, benek)
};

// Puan: tuğlanın dayanıklılığına göre. Taş kırılmaz, tomurcuk patlar.
export const POINTS = { 1: 10, 2: 25, 3: 40, bomb: 15 };
export const STONE_COLOR = '#8d93a6';
export const BOMB_COLOR = '#3b3561';

// Düşen güçler. good:false olanlar zorlaştırır; şekilleri de farklı çizilir.
export const POWERS = {
  wide: { label: 'Geniş Raket', good: true, color: '#4fbf7f', dur: 14, weight: 14, minLevel: 1 },
  multi: { label: 'Çoklu Top', good: true, color: '#3fc3d4', dur: 0, weight: 14, minLevel: 1 },
  shield: { label: 'Çit', good: true, color: '#5788f2', dur: 0, weight: 9, minLevel: 1 },
  slow: { label: 'Yavaş Top', good: true, color: '#9bd558', dur: 12, weight: 8, minLevel: 1 },
  sticky: { label: 'Bal', good: true, color: '#ffcd45', dur: 14, weight: 8, minLevel: 2 },
  laser: { label: 'Fıskiye', good: true, color: '#ff9248', dur: 9, weight: 10, minLevel: 2 },
  fire: { label: 'Ateş Topu', good: true, color: '#f0566f', dur: 8, weight: 8, minLevel: 3 },
  life: { label: '+1 Can', good: true, color: '#ff9fc0', dur: 0, weight: 3, minLevel: 1 },
  // Bahçe güçleri
  big: { label: 'Balkabağı', good: true, color: '#ff9248', dur: 10, weight: 9, minLevel: 2 },
  seeds: { label: 'Tohum Topu', good: true, color: '#d9a066', dur: 10, weight: 9, minLevel: 2 },
  bees: { label: 'Arı Sürüsü', good: true, color: '#ffcd45', dur: 0, weight: 6, minLevel: 2 },
  rain: { label: 'Yağmur Bulutu', good: true, color: '#8fb8f7', dur: 8, weight: 6, minLevel: 3 },
  ivy: { label: 'Sarmaşık', good: true, color: '#4fbf7f', dur: 0, weight: 6, minLevel: 3 },
  moth: { label: 'Kelebek Topu', good: true, color: '#c9a8f5', dur: 10, weight: 6, minLevel: 4 },
  worm: { label: 'Solucan', good: true, color: '#f0a3b5', dur: 8, weight: 2, minLevel: 4 },
  rainbow: { label: 'Gökkuşağı', good: true, color: '#fff9ee', dur: 0, weight: 2, minLevel: 5 },
  // Zararlı güçler bilerek seyrek: ağırlıkları düşük, ayrıca BAD_GAP kuralına bağlılar.
  narrow: { label: 'Dar Raket', good: false, color: '#f0566f', dur: 10, weight: 2, minLevel: 2 },
  fast: { label: 'Hızlı Top', good: false, color: '#f0566f', dur: 9, weight: 2, minLevel: 3 },
  weed: { label: 'Yabani Ot', good: false, color: '#f0566f', dur: 0, weight: 1.5, minLevel: 4 },
  stone: { label: 'Taşlaşma', good: false, color: '#f0566f', dur: 10, weight: 1.5, minLevel: 5 },
  wind: { label: 'Rüzgâr', good: false, color: '#f0566f', dur: 8, weight: 1.5, minLevel: 6 },
  thorn: { label: 'Diken', good: false, color: '#f0566f', dur: 10, weight: 1.5, minLevel: 7 },
  crow: { label: 'Karga', good: false, color: '#f0566f', dur: 8, weight: 1, minLevel: 8 },
};

// Zararlı bir güç düştükten sonra bu kadar saniye yenisi düşmez; ekranda ya da
// etkide başka bir zararlı güç varken de düşmez. Oyunu boğmasınlar.
export const BAD_GAP = 30;
export const WIND_PUSH = 170; // rüzgârın topa yanal ivmesi (px/sn²)
export const THORN_STUN = 0.8; // dikene değen raket bu kadar saniye kıpırdayamaz

export const IVY_CHARGES = 2; // Sarmaşık kaç vuruşluk
export const IVY_MAX = 12; // bir vuruşta en çok kaç tuğlaya yayılır
export const BEE_COUNT = 6;
export const WEED_COUNT = 4;
export const STONE_COUNT = 6;
export const WEED_COLOR = '#7dbb4a';

export const SAVE_KEY = 'hanim-gaming:flowers:v1';
// Oyunun adı Pırıltı iken kullanılan anahtar; kayıt ilk açılışta yenisine taşınır.
export const OLD_SAVE_KEY = 'hanim-gaming:pirilti:v1';
