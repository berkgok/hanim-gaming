import { COLS, MAX_ROWS } from './config.js';
import { MOTIFS } from './motifs.js';

// Bölüm üreticisi. Bölüm numarası tohumdur: aynı numara herkeste, her açılışta aynı
// bölümü verir (yıldızlar ve bölüm haritası bu yüzden anlamlı kalır).
//
// Üç katman var, her biri kendi rastgele akışını kullanır ki biri değişince
// ötekiler karışmasın:
//   1) plan  — bahçenin 10 bölümüne hangi şekil/desen düşeceği (tekrarsız torba)
//   2) şekil — şeklin rengi, çevresindeki süs; ya da desenin parametreleri
//   3) malzeme — sert tuğlalar, tomurcuklar (bomba), taşlar; hep simetrik
// Üretilen her bölüm doğrulanır: bütün tuğlalara ulaşılabilmeli.
//
// DİKKAT: bu dosyadaki kuralları ya da motifs.js'i değiştirmek var olan bölümleri
// değiştirir. Bilerek yapılıyorsa GEN_VERSION'ı artır.
export const GEN_VERSION = 1;

const MID = (COLS - 1) / 2;
const LAST = MAX_ROWS - 1;
const V = `v${GEN_VERSION}`;

function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Kendi sayı üretecimiz (mulberry32): tarayıcıdan bağımsız, aynı anahtar = aynı dizi. */
export function makeRng(key) {
  let a = hash32(key) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n) => Math.floor(next() * n),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

const mod = (a, m) => ((a % m) + m) % m;
const blank = () => Array.from({ length: MAX_ROWS }, () => new Array(COLS).fill(null));
const inGrid = (c, r) => c >= 0 && c < COLS && r >= 0 && r < MAX_ROWS;

function put(g, c, r, k, z) {
  if (inGrid(c, r)) g[r][c] = { k, hp: 1, t: 'n', z };
}

function countBricks(g) {
  let n = 0;
  for (const row of g) for (const cell of row) if (cell && cell.t !== 'm') n++;
  return n;
}

/** Bahçe (10 bölümlük grup), bahçe içi sıra ve zorluk. Zorluk testere dişi gibi: her bahçe biraz kolay başlar. */
export function levelInfo(n) {
  const garden = Math.floor((n - 1) / 10);
  const pos = (n - 1) % 10;
  const base = Math.min(0.08 + garden * 0.09, 0.55);
  const inten = Math.min(1, base + (pos / 9) * 0.35 + (pos === 9 ? 0.08 : 0));
  return { n, garden, pos, inten };
}

// ---------- 1) plan ----------
const FLOWERS = MOTIFS.filter((m) => m.flower);
const OTHERS = MOTIFS.filter((m) => !m.flower);
const PATTERN_IDS = ['rings', 'chevron', 'checker', 'rainbow', 'kilim', 'fringe', 'wave', 'pyramid', 'field'];

/** Listeyi turlar hâlinde karıştırıp `size`'lık dilimlere böler; bir tur bitmeden tekrar olmaz. */
function chunkOf(list, key, index, size) {
  const per = Math.floor(list.length / size);
  const order = makeRng(`${V}:${key}:${Math.floor(index / per)}`).shuffle(list);
  const k = index % per;
  return order.slice(k * size, k * size + size);
}

function planFor(n) {
  const { garden, pos } = levelInfo(n);
  // Her bahçe bir çiçekle açılır, bir çiçekle kapanır. İlk bölüm hep papatya.
  if (pos === 0) return { kind: 'motif', motif: FLOWERS[(garden * 2) % FLOWERS.length] };
  if (pos === 9) return { kind: 'motif', motif: FLOWERS[(garden * 2 + 1) % FLOWERS.length] };
  const mids = chunkOf(OTHERS, 'others', garden, 5).map((motif) => ({ kind: 'motif', motif }));
  const pats = chunkOf(PATTERN_IDS, 'patterns', garden, 3).map((pattern) => ({ kind: 'pattern', pattern }));
  return makeRng(`${V}:order:${garden}`).shuffle([...mids, ...pats])[pos - 1];
}

// ---------- 2a) şekil + çevresindeki süs ----------
const ACCENTS = ['r', 'o', 'y', 'c', 'b', 'p', 'k', 'w'];
const DECOR_COMBOS = [
  [],
  ['band'],
  ['pillars'],
  ['ground'],
  ['corners'],
  ['dots'],
  ['band', 'pillars'],
  ['band', 'ground'],
  ['pillars', 'ground'],
  ['corners', 'ground'],
  ['dots', 'ground'],
];

function buildMotif(g, plan, rng, info, lo, hi) {
  const m = plan.motif;
  const pal = info.n === 1 ? m.pal[0] : rng.pick(m.pal);
  const w = m.rows[0].length;
  const h = m.rows.length;
  const ox = (COLS - w) >> 1;
  const oy = Math.min(MAX_ROWS - h, 2);
  const bottom = oy + h - 1;
  m.rows.forEach((row, r) => {
    for (let c = 0; c < w; c++) if (row[c] !== '.') put(g, ox + c, oy + r, pal[row[c]], row[c]);
  });

  // Şeklin çevresinde bir hücrelik boşluk kalsın ki silüeti okunsun.
  const near = blank();
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!g[r][c]) continue;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) if (inGrid(c + dc, r + dr)) near[r + dr][c + dc] = true;
      }
    }
  }
  const free = (c, r) => inGrid(c, r) && !near[r][c];

  const used = new Set(Object.values(pal));
  const [A, B] = rng.shuffle(ACCENTS.filter((k) => !used.has(k)));
  const style = rng.int(3);
  const groups = {
    band: [],
    pillars: [],
    ground: [],
    corners: [],
    dots: [],
  };
  if (oy >= 2) {
    for (let c = 0; c < COLS; c++) {
      if (style === 2 && c % 2 === 1) continue;
      groups.band.push([c, 0, style === 1 && c % 2 ? B : A]);
    }
  }
  for (let r = oy; r <= bottom; r++) {
    if (style === 1 && (r - oy) % 2 === 1) continue;
    groups.pillars.push([0, r, B], [COLS - 1, r, B]);
  }
  if (bottom + 2 <= LAST) for (let c = 0; c < COLS; c++) groups.ground.push([c, bottom + 2, c % 2 ? 'g' : 'l']);
  for (let r = 0; r <= 2; r++) {
    for (let c = 0; c + r <= 2; c++) groups.corners.push([c, r, A], [COLS - 1 - c, r, A]);
  }
  for (let r = 0; r <= bottom; r += 2) for (let c = 0; c < COLS; c += 2) groups.dots.push([c, r, B]);
  for (const key of Object.keys(groups)) groups[key] = groups[key].filter(([c, r]) => free(c, r));

  const base = countBricks(g);
  let chosen = [];
  if (info.n > 1) {
    let bestMiss = Infinity;
    for (const combo of rng.shuffle(DECOR_COMBOS)) {
      if (combo.some((key) => groups[key].length < 4)) continue;
      const seen = new Set();
      for (const key of combo) for (const [c, r] of groups[key]) seen.add(r * COLS + c);
      const total = base + seen.size;
      const miss = total < lo ? lo - total : total > hi ? (total - hi) * 3 : 0;
      if (miss < bestMiss) {
        bestMiss = miss;
        chosen = combo;
        if (miss === 0) break;
      }
    }
  }
  for (const key of chosen) for (const [c, r, k] of groups[key]) if (!g[r][c]) put(g, c, r, k, key);

  return { name: m.name, tough: [...(m.tough || ['b']), 'band', 'pillars', 'corners', 'ground', 'dots'] };
}

// ---------- 2b) desenler (hepsi sol-sağ simetrik) ----------
const PALS = [
  ['r', 'o', 'y'],
  ['k', 'p', 'b'],
  ['c', 'g', 'l'],
  ['y', 'o', 'r', 'k'],
  ['b', 'c', 'w'],
  ['p', 'k', 'w'],
  ['g', 'l', 'y'],
  ['r', 'k', 'w'],
  ['o', 'y', 'w'],
  ['b', 'p', 'k', 'o'],
  ['c', 'b', 'p'],
];

function pickPal(rng) {
  const p = rng.pick(PALS);
  const off = rng.int(p.length);
  return p.map((_, i) => p[(i + off) % p.length]);
}

const PATTERNS = {
  rings(g, rng) {
    const metric = rng.pick(['diamond', 'oval', 'square']);
    const rows = 7 + 2 * rng.int(3);
    const cy = (rows - 1) / 2;
    const sy = MID / cy;
    const bw = rng.pick([1, 1, 2]);
    const gap = rng.pick([0, 2, 3, 3]);
    const pal = pickPal(rng);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const dx = Math.abs(c - MID);
        const dy = Math.abs(r - cy) * sy;
        const d = metric === 'diamond' ? dx + dy : metric === 'oval' ? Math.hypot(dx, dy) : Math.max(dx, dy);
        if (d > MID + 0.5) continue;
        const band = Math.floor(d / bw + 1e-6);
        if (gap && band % gap === gap - 1) continue;
        put(g, c, r, pal[band % pal.length], `b${band}`);
      }
    }
    return metric === 'diamond' ? 'Baklava' : metric === 'oval' ? 'Halkalar' : 'Çerçeve';
  },

  chevron(g, rng) {
    const rows = 6 + rng.int(6);
    const per = rng.pick([3, 4]);
    const th = rng.pick([1, 2, 2]);
    const dir = rng.pick([1, -1]);
    const pal = pickPal(rng);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const v = r + dir * Math.abs(c - MID) + 28;
        if (v % per >= th) continue;
        const band = Math.floor(v / per);
        put(g, c, r, pal[band % pal.length], `b${band}`);
      }
    }
    return 'Zikzak';
  },

  checker(g, rng) {
    const bw = rng.pick([1, 2, 2, 3]);
    const bh = rng.pick([1, 2]);
    const rows = Math.min(12, bh * (4 + rng.int(5)));
    const solid = rng.chance(0.35);
    const pal = pickPal(rng);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const ix = Math.floor((Math.abs(c - MID) + (bw >> 1)) / bw);
        const iy = Math.floor(r / bh);
        if ((ix + iy) % 2 === 0) put(g, c, r, pal[iy % 2 ? 2 % pal.length : 0], `b${iy % 2}`);
        else if (solid) put(g, c, r, pal[1], 'b2');
      }
    }
    return 'Dama';
  },

  rainbow(g, rng) {
    const rows = 8 + rng.int(3);
    const base = rows - 1;
    const sy = MID / base;
    const nb = 4 + rng.int(4);
    const colors = ['r', 'o', 'y', 'g', 'c', 'b', 'p'];
    for (let r = 0; r <= base; r++) {
      for (let c = 0; c < COLS; c++) {
        const band = Math.floor(MID + 0.5 - Math.hypot(c - MID, (base - r) * sy));
        if (band >= 0 && band < nb) put(g, c, r, colors[band], `b${band}`);
      }
    }
    // Gökkuşağının iki ucunda birer bulut.
    if (base + 2 <= LAST) {
      for (let c = 0; c <= 3; c++) {
        put(g, c, base + 1, 'w', 'cloud');
        put(g, COLS - 1 - c, base + 1, 'w', 'cloud');
      }
      for (let c = 1; c <= 2; c++) {
        put(g, c, base + 2, 'w', 'cloud');
        put(g, COLS - 1 - c, base + 2, 'w', 'cloud');
      }
    }
    return 'Gökkuşağı';
  },

  kilim(g, rng) {
    const rows = rng.pick([9, 11]);
    const cy = (rows - 1) / 2;
    const m = rng.pick([3, 4]);
    const t = rng.pick([1, 2]);
    const m2 = rng.pick([3, 4, 5]);
    const lim = 6 + rng.int(5);
    const pal = pickPal(rng);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = Math.abs(c - MID);
        const y = Math.abs(r - cy);
        const a = (x + y) % m < t;
        const b = mod(x - y, m2) === 0 && x + y <= lim;
        if (!a && !b) continue;
        const band = Math.floor((x + y) / m);
        put(g, c, r, pal[band % pal.length], `b${band}`);
      }
    }
    return 'Kilim';
  },

  fringe(g, rng) {
    const shape = rng.pick(['tri', 'inv', 'cos', 'step']);
    const every = rng.pick([1, 1, 2]);
    const base = 2 + rng.int(3);
    const amp = 4 + rng.int(6);
    const byRow = rng.chance(0.5);
    const pal = pickPal(rng);
    for (let c = 0; c < COLS; c++) {
      const dx = Math.abs(c - MID);
      if (every === 2 && dx % 2 === 1) continue;
      const u = dx / MID;
      const f =
        shape === 'tri' ? 1 - u : shape === 'inv' ? u : shape === 'cos' ? Math.cos((dx * Math.PI) / 3.5) * 0.5 + 0.5 : Math.floor(dx / 2) % 2 ? 0 : 1;
      const h = Math.min(LAST, Math.round(base + amp * f));
      for (let r = 0; r < h; r++) {
        const band = byRow ? Math.floor(r / 2) : Math.floor(dx / 2);
        put(g, c, r, pal[band % pal.length], `b${band}`);
      }
    }
    return 'Saçak';
  },

  wave(g, rng) {
    const rows = 7 + rng.int(5);
    const amp = rng.pick([1, 2]);
    const f = rng.pick([0.6, 0.9, 1.2]);
    const per = rng.pick([3, 4]);
    const th = rng.pick([1, 2]);
    const pal = pickPal(rng);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        const v = r + Math.round(amp * Math.cos(Math.abs(c - MID) * f)) + 8;
        if (v % per >= th) continue;
        const band = Math.floor(v / per);
        put(g, c, r, pal[band % pal.length], `b${band}`);
      }
    }
    return 'Dalga';
  },

  pyramid(g, rng) {
    const type = rng.pick(['up', 'down', 'hour', 'diamond']);
    const rows = 7 + rng.int(5);
    const cy = (rows - 1) / 2;
    const hollow = rng.chance(0.3);
    const pal = pickPal(rng);
    const halfAt = (r) => {
      if (type === 'up') return Math.round((r * MID) / (rows - 1));
      if (type === 'down') return Math.round(((rows - 1 - r) * MID) / (rows - 1));
      const k = Math.round((Math.abs(r - cy) * MID) / cy);
      return type === 'hour' ? k : MID - k;
    };
    for (let r = 0; r < rows; r++) {
      const half = halfAt(r);
      for (let c = 0; c < COLS; c++) {
        const dx = Math.abs(c - MID);
        if (dx > half) continue;
        if (hollow && r % 2 === 1 && dx < half - 1 && dx > 0) continue;
        const band = Math.floor(r / 2);
        put(g, c, r, pal[band % pal.length], `b${band}`);
      }
    }
    return type === 'hour' ? 'Kum Saati' : type === 'diamond' ? 'Elmas Yığını' : 'Piramit';
  },

  field(g, rng, info) {
    // Minik çiçeklerden bir tarla: dörtlü ve üçlü sıralar şaşırtmalı dizilir.
    const petals = rng.shuffle(['w', 'k', 'y', 'p', 'r', 'o', 'c']);
    const nrows = info.inten > 0.3 ? 3 : 2;
    for (let i = 0; i < nrows; i++) {
      const xs = i % 2 === 0 ? [0, 4, 8, 12] : [2, 6, 10];
      const y0 = i * 4;
      for (const x of xs) {
        const col = petals[(i * 2 + Math.round(Math.abs(x + 1 - MID) / 2)) % petals.length];
        put(g, x + 1, y0, col, 'a');
        put(g, x, y0 + 1, col, 'a');
        put(g, x + 2, y0 + 1, col, 'a');
        put(g, x + 1, y0 + 2, col, 'a');
        put(g, x + 1, y0 + 1, col === 'y' ? 'o' : 'y', 'b');
        put(g, x + 1, y0 + 3, 'g', 'c');
      }
    }
    return 'Çiçek Tarlası';
  },
};

// ---------- 3) malzeme: sert tuğla, tomurcuk, taş ----------
function materials(g, rng, info, toughOrder) {
  const zones = new Map();
  let count = 0;
  let lastRow = 0;
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = g[r][c];
      if (!cell) continue;
      count++;
      lastRow = r;
      if (!zones.has(cell.z)) zones.set(cell.z, []);
      zones.get(cell.z).push(cell);
    }
  }

  // Sert tuğlalar bölge bölge verilir (çiçeğin göbeği, bir halka, çerçeve...);
  // rastgele serpiştirilmez.
  const share = info.inten < 0.2 ? 0 : Math.min(0.32, (info.inten - 0.2) * 0.42);
  let budget = Math.round(count * share);
  const order = toughOrder || rng.shuffle([...zones.keys()].sort());
  let first = true;
  for (const z of order) {
    const list = zones.get(z);
    if (!list || budget <= 0 || list.length > budget * 1.3 + 1) continue;
    const hp = first && info.inten > 0.6 ? 3 : 2;
    for (const cell of list) cell.hp = hp;
    budget -= list.length;
    first = false;
  }
  if (first && budget >= 6) {
    // Hiçbir bölge bütçeye sığmadıysa: her üçüncü çaprazı sertleştir (yine desenli).
    for (let r = 0; r < MAX_ROWS && budget > 0; r++) {
      for (let c = 0; c <= MID && budget > 0; c++) {
        const cell = g[r][c];
        if (!cell || (c + r) % 3 !== 0) continue;
        cell.hp = 2;
        budget--;
        const twin = g[r][COLS - 1 - c];
        if (twin && twin !== cell) {
          twin.hp = 2;
          budget--;
        }
      }
    }
  }

  // Tomurcuklar (bomba): kalabalık yerlere, simetrik çiftler hâlinde.
  const wantBombs = info.n < 2 ? 0 : Math.min(5, Math.round(info.inten * 5 + 0.4));
  const crowd = (c, r) => {
    let k = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && inGrid(c + dc, r + dr) && g[r + dr][c + dc]) k++;
    }
    return k;
  };
  const spots = [];
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c <= MID; c++) {
      const cell = g[r][c];
      if (cell && cell.t === 'n' && cell.hp === 1 && crowd(c, r) >= 5) spots.push([c, r]);
    }
  }
  const bombs = [];
  const farFromBombs = (c, r) => bombs.every(([bc, br]) => Math.max(Math.abs(bc - c), Math.abs(br - r)) > 2);
  for (const [c, r] of rng.shuffle(spots)) {
    if (bombs.length >= wantBombs) break;
    if (!farFromBombs(c, r)) continue;
    g[r][c].t = 'b';
    bombs.push([c, r]);
    const mc = COLS - 1 - c;
    const twin = g[r][mc];
    if (mc !== c && bombs.length < wantBombs && twin && twin.t === 'n' && twin.hp === 1 && farFromBombs(mc, r)) {
      twin.t = 'b';
      bombs.push([mc, r]);
    }
  }

  // Taşlar: boş hücrelere, tek tek ve simetrik. Birbirine değmezler, yani yol kapatamazlar.
  const wantStones = info.inten < 0.4 ? 0 : 2 * Math.min(3, 1 + Math.floor((info.inten - 0.4) * 4));
  const stoneNear = (c, r) => {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) if (inGrid(c + dc, r + dr) && g[r + dr][c + dc]?.t === 'm') return true;
    }
    return false;
  };
  const holes = [];
  const maxRow = Math.min(LAST, lastRow + 2);
  for (let r = 1; r <= maxRow; r++) for (let c = 0; c < MID; c++) if (!g[r][c] && !g[r][COLS - 1 - c]) holes.push([c, r]);
  let stones = 0;
  for (const [c, r] of rng.shuffle(holes)) {
    if (stones >= wantStones) break;
    const mc = COLS - 1 - c;
    if (stoneNear(c, r) || stoneNear(mc, r) || mc - c < 3) continue;
    g[r][c] = { k: 'm', hp: 1, t: 'm', z: 'stone' };
    g[r][mc] = { k: 'm', hp: 1, t: 'm', z: 'stone' };
    stones += 2;
  }
}

/** Dışarıdan (üstten ya da alttan) taşa takılmadan ulaşılamayan tuğla var mı? */
function allReachable(g) {
  const seen = blank();
  const queue = [];
  const visit = (c, r) => {
    if (!inGrid(c, r) || seen[r][c] || g[r][c]?.t === 'm') return;
    seen[r][c] = true;
    queue.push([c, r]);
  };
  for (let c = 0; c < COLS; c++) {
    visit(c, 0);
    visit(c, LAST);
  }
  while (queue.length) {
    const [c, r] = queue.pop();
    visit(c + 1, r);
    visit(c - 1, r);
    visit(c, r + 1);
    visit(c, r - 1);
  }
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < COLS; c++) if (g[r][c] && g[r][c].t !== 'm' && !seen[r][c]) return false;
  }
  return true;
}

const cache = new Map();

/**
 * n. bölümü üretir: { n, name, garden, pos, inten, kind, count, cells }.
 * cells[r][c] = null | { k: renk harfi, hp: 1..3, t: 'n' normal | 'b' tomurcuk | 'm' taş }
 */
export function makeLevel(n) {
  const hit = cache.get(n);
  if (hit) return hit;
  const info = levelInfo(n);
  const plan = planFor(n);
  const lo = Math.round(40 + 25 * info.inten);
  const hi = Math.round(78 + 52 * info.inten);

  let best = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const rng = makeRng(`${V}:L${n}:shape:${attempt}`);
    const g = blank();
    let name;
    let tough = null;
    if (plan.kind === 'motif') ({ name, tough } = buildMotif(g, plan, rng, info, lo, hi));
    else name = PATTERNS[plan.pattern](g, rng, info);
    const count = countBricks(g);
    const miss = count < lo ? lo - count : count > hi ? count - hi : 0;
    if (!best || miss < best.miss) best = { g, name, tough, miss };
    if (miss === 0 || plan.kind === 'motif') break;
  }

  const g = best.g;
  materials(g, makeRng(`${V}:L${n}:mat`), info, best.tough);
  if (!allReachable(g)) {
    for (const row of g) for (let c = 0; c < COLS; c++) if (row[c]?.t === 'm') row[c] = null;
  }
  let rows = MAX_ROWS;
  while (rows > 1 && g[rows - 1].every((cell) => !cell)) rows--;

  const def = {
    n,
    name: best.name,
    garden: info.garden,
    pos: info.pos,
    inten: info.inten,
    kind: plan.kind === 'motif' ? plan.motif.id : plan.pattern,
    count: countBricks(g),
    cells: g.slice(0, rows),
  };
  if (cache.size > 400) cache.clear();
  cache.set(n, def);
  return def;
}
