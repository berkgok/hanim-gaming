import { W, H, BALL, POWERS, SHIELD_Y, IVY_CHARGES, THORN_STUN } from './config.js';
import { THEMES } from './themes.js';

// Görünüm: kağıt kesme bir bahçe. Düz renkler, alt kenarında kısa bir "dudak"
// gölgesi olan mat tuğlalar, koyu mürekkep çizgiler. Parlama/neon yok; bu yüzden
// her şey normal karışımla çizilir ve hem açık hem koyu temada okunur.
const FONT = 'ui-rounded, "SF Pro Rounded", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';
const TAU = Math.PI * 2;
const INK = '#2e2a4f';
const PAPER = '#fbf3e4';
const LIP = 3;
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (a, m) => ((a % m) + m) % m;
const CHIP_ORDER = ['wide', 'narrow', 'sticky', 'laser', 'fire', 'big', 'seeds', 'rain', 'moth', 'worm', 'slow', 'fast', 'stone', 'wind', 'thorn', 'crow'];
const RAINBOW = ['#f0566f', '#ff9248', '#ffcd45', '#4fbf7f', '#5788f2', '#a678ee'];
const SOIL = '#8a5a34';

function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const channels = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** amt > 0 açar, amt < 0 koyulaştırır. */
function shade(hex, amt) {
  const target = amt < 0 ? 0 : 255;
  const k = Math.abs(amt);
  const [r, gr, b] = channels(hex).map((v) => Math.round(v + (target - v) * k));
  return `rgb(${r},${gr},${b})`;
}

function lum(hex) {
  const [r, gr, b] = channels(hex);
  return (0.299 * r + 0.587 * gr + 0.114 * b) / 255;
}

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Küçük papatya: can simgesi ve +1 can gücü için. */
function drawDaisy(g, x, y, R, petal, core) {
  g.fillStyle = petal;
  g.strokeStyle = 'rgba(46,42,79,0.75)';
  g.lineWidth = Math.max(0.8, R * 0.14);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    g.beginPath();
    g.arc(x + Math.cos(a) * R * 0.58, y + Math.sin(a) * R * 0.58, R * 0.42, 0, TAU);
    g.fill();
    g.stroke();
  }
  g.fillStyle = core;
  g.beginPath();
  g.arc(x, y, R * 0.36, 0, TAU);
  g.fill();
  g.stroke();
}

function drawBrick(g, b) {
  const { x, y, w, h } = b;
  const bh = h - LIP;

  if (b.stone) {
    // Taşlaşmış: gri taş; ortadaki küçük pencere asıl rengini gösterir (geri dönecek).
    g.fillStyle = '#676d84';
    rr(g, x, y + LIP, w, bh, 6);
    g.fill();
    g.fillStyle = '#9aa0b3';
    rr(g, x, y, w, bh, 6);
    g.fill();
    g.fillStyle = b.color;
    rr(g, x + w / 2 - 5, y + bh / 2 - 3.5, 10, 7, 3);
    g.fill();
    g.strokeStyle = 'rgba(56,60,82,0.7)';
    g.lineWidth = 1.2;
    g.stroke();
    g.beginPath();
    g.moveTo(x + 4, y + 3);
    g.lineTo(x + 7, y + bh * 0.55);
    g.moveTo(x + w - 4, y + bh - 3);
    g.lineTo(x + w - 7.5, y + bh * 0.4);
    g.stroke();
    return;
  }

  if (b.type === 'metal') {
    // Taş: kırılmaz.
    g.fillStyle = '#676d84';
    rr(g, x, y + LIP, w, bh, 7);
    g.fill();
    g.fillStyle = b.color;
    rr(g, x, y, w, bh, 7);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.3)';
    rr(g, x + 4, y + 2.5, w - 14, 2.2, 1.1);
    g.fill();
    g.fillStyle = 'rgba(56,60,82,0.42)';
    const k = (b.c * 7 + b.r * 13) % 3;
    for (const [dx, dy, r] of [[7 + k, 9, 1.5], [17 - k, 13, 1.2], [22, 7 + k, 1.3]]) {
      g.beginPath();
      g.arc(x + dx, y + dy, r, 0, TAU);
      g.fill();
    }
    return;
  }

  if (b.type === 'bomb') {
    // Tomurcuk: patlayınca çevresini de açar.
    g.fillStyle = '#241f44';
    rr(g, x, y + LIP, w, bh, 5);
    g.fill();
    g.fillStyle = b.color;
    rr(g, x, y, w, bh, 5);
    g.fill();
    const cx = x + w / 2;
    const cy = y + bh / 2;
    g.fillStyle = '#ff9248';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - Math.PI / 2;
      const rad = i % 2 === 0 ? 7 : 2.6;
      g.lineTo(cx + Math.cos(a) * rad * 1.15, cy + Math.sin(a) * rad);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#ffe08a';
    g.beginPath();
    g.arc(cx, cy, 2, 0, TAU);
    g.fill();
    return;
  }

  g.fillStyle = shade(b.color, -0.26);
  rr(g, x, y + LIP, w, bh, 5);
  g.fill();
  g.fillStyle = b.color;
  rr(g, x, y, w, bh, 5);
  g.fill();

  if (b.maxHp === 1) {
    g.fillStyle = 'rgba(255,255,255,0.4)';
    rr(g, x + 3.5, y + 2.5, w - 7, 2.2, 1.1);
    g.fill();
    return;
  }

  // Çok vuruşlu tuğla: iç çerçeve + kalan vuruş kadar nokta. Renk tek ipucu olmasın.
  const mark = lum(b.color) > 0.6 ? 'rgba(46,42,79,' : 'rgba(255,255,255,';
  g.strokeStyle = `${mark}0.62)`;
  g.lineWidth = 1.4;
  rr(g, x + 2.2, y + 2.2, w - 4.4, bh - 4.4, 3.2);
  g.stroke();
  g.fillStyle = `${mark}0.92)`;
  const gap = 6.5;
  const start = x + w / 2 - ((b.hp - 1) * gap) / 2;
  for (let i = 0; i < b.hp; i++) {
    g.beginPath();
    g.arc(start + i * gap, y + bh / 2, 2.1, 0, TAU);
    g.fill();
  }
  const hurt = 1 - b.hp / b.maxHp;
  if (hurt > 0) {
    g.strokeStyle = `${mark}0.7)`;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x + 5, y + 2.5);
    g.lineTo(x + 8, y + bh * 0.5);
    g.lineTo(x + 5.5, y + bh - 2.5);
    if (hurt > 0.5) {
      g.moveTo(x + w - 5, y + 2.5);
      g.lineTo(x + w - 8.5, y + bh * 0.55);
      g.lineTo(x + w - 6, y + bh - 2.5);
    }
    g.stroke();
  }
}

/** Güç simgeleri: emoji yerine elle çizilmiş, ±10'luk kutuya sığar. */
function drawPowerIcon(g, kind, color) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  switch (kind) {
    case 'wide':
      g.moveTo(-10, 0);
      g.lineTo(10, 0);
      g.moveTo(-6, -4);
      g.lineTo(-10, 0);
      g.lineTo(-6, 4);
      g.moveTo(6, -4);
      g.lineTo(10, 0);
      g.lineTo(6, 4);
      g.stroke();
      break;
    case 'narrow':
      g.moveTo(-11, 0);
      g.lineTo(-3, 0);
      g.moveTo(-7, -4);
      g.lineTo(-3, 0);
      g.lineTo(-7, 4);
      g.moveTo(11, 0);
      g.lineTo(3, 0);
      g.moveTo(7, -4);
      g.lineTo(3, 0);
      g.lineTo(7, 4);
      g.stroke();
      break;
    case 'multi':
      for (const [dx, dy] of [[-7, 3], [0, -3.5], [7, 3]]) {
        g.moveTo(dx + 3.3, dy);
        g.arc(dx, dy, 3.3, 0, TAU);
      }
      g.fill();
      break;
    case 'shield': // çit
      for (const px of [-7, 0, 7]) {
        g.moveTo(px - 2.3, 6.5);
        g.lineTo(px - 2.3, -3);
        g.lineTo(px, -6.5);
        g.lineTo(px + 2.3, -3);
        g.lineTo(px + 2.3, 6.5);
        g.closePath();
      }
      g.rect(-10, 0.5, 20, 2.2);
      g.fill();
      break;
    case 'slow':
    case 'fast': {
      const s = kind === 'slow' ? 1 : -1;
      g.moveTo(-5.5, -5 * s);
      g.lineTo(0, 0);
      g.lineTo(5.5, -5 * s);
      g.moveTo(-5.5, 1 * s);
      g.lineTo(0, 6 * s);
      g.lineTo(5.5, 1 * s);
      g.stroke();
      break;
    }
    case 'sticky': // bal damlası
      g.moveTo(0, -8);
      g.bezierCurveTo(4.5, -2.5, 6.2, 0.5, 6.2, 2.8);
      g.arc(0, 2.8, 6.2, 0, Math.PI);
      g.bezierCurveTo(-6.2, 0.5, -4.5, -2.5, 0, -8);
      g.fill();
      break;
    case 'laser': // fıskiye
      g.moveTo(0, 6);
      g.lineTo(0, -7.5);
      g.moveTo(-3.5, 6);
      g.lineTo(-8, -4);
      g.moveTo(3.5, 6);
      g.lineTo(8, -4);
      g.stroke();
      break;
    case 'fire':
      g.moveTo(0, -9);
      g.bezierCurveTo(1, -4, 7, -3, 6, 3);
      g.bezierCurveTo(5.5, 8, -5.5, 8, -6, 3);
      g.bezierCurveTo(-6.5, -1, -2, -3, 0, -9);
      g.fill();
      break;
    case 'life':
      drawDaisy(g, 0, 0, 8.5, '#ffffff', '#ffcd45');
      break;
    case 'big': // balkabağı
      g.ellipse(0, 1.5, 8.5, 7, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.moveTo(0, -5);
      g.quadraticCurveTo(0.5, -8.5, 3.5, -9);
      g.stroke();
      break;
    case 'seeds':
      for (const [dx, dy, rot] of [[-5.5, 2.5, -0.5], [0, -3.5, 0], [5.5, 2.5, 0.5]]) {
        g.moveTo(dx, dy);
        g.ellipse(dx, dy, 2.6, 4.3, rot, 0, TAU);
      }
      g.fill();
      break;
    case 'bees':
      g.ellipse(0, 2, 6.5, 4.6, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.lineWidth = 1.8;
      g.ellipse(-3.2, -5, 3.2, 2.3, -0.5, 0, TAU);
      g.moveTo(6.2, -5);
      g.ellipse(3.2, -5, 3.2, 2.3, 0.5, 0, TAU);
      g.stroke();
      break;
    case 'rain':
      g.arc(-4.5, -3, 4.2, 0, TAU);
      g.arc(1.5, -5, 5, 0, TAU);
      g.arc(6, -2.5, 3.4, 0, TAU);
      g.rect(-7, -3, 14, 4.2);
      g.fill();
      g.beginPath();
      for (const dx of [-5, 0.5, 6]) {
        g.moveTo(dx, 4.5);
        g.lineTo(dx - 1.3, 8.5);
      }
      g.stroke();
      break;
    case 'ivy':
      g.moveTo(-8, 8);
      g.quadraticCurveTo(-1, 5, 7, -8.5);
      g.stroke();
      g.beginPath();
      g.ellipse(-4.5, 1.5, 4, 2.4, 0.5, 0, TAU);
      g.moveTo(8, 0);
      g.ellipse(5.5, -0.5, 4, 2.4, -0.2, 0, TAU);
      g.fill();
      break;
    case 'moth': // kelebek
      g.ellipse(-5, -2.5, 4.6, 5.6, -0.45, 0, TAU);
      g.ellipse(5, -2.5, 4.6, 5.6, 0.45, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(-3.6, 5, 3, 0, TAU);
      g.arc(3.6, 5, 3, 0, TAU);
      g.fill();
      break;
    case 'worm':
      g.lineWidth = 4.2;
      g.moveTo(-9, 4);
      g.bezierCurveTo(-5, -9, -1, 10, 3, 0);
      g.bezierCurveTo(4.5, -4, 7, -5, 9, -4);
      g.stroke();
      break;
    case 'rainbow':
      g.lineWidth = 2;
      for (const rad of [9.5, 6.3, 3.1]) {
        g.moveTo(-rad, 6);
        g.arc(0, 6, rad, Math.PI, 0);
      }
      g.stroke();
      break;
    case 'weed':
      g.moveTo(-1, 8);
      g.quadraticCurveTo(-2, 0, -8, -5);
      g.moveTo(0, 8);
      g.quadraticCurveTo(0, -2, 1, -9);
      g.moveTo(1, 8);
      g.quadraticCurveTo(3, 1, 8.5, -4);
      g.stroke();
      break;
    case 'wind':
      g.moveTo(-9, -4);
      g.quadraticCurveTo(2, -8, 5, -4);
      g.quadraticCurveTo(6, -1, 2, -1);
      g.moveTo(-10, 2);
      g.lineTo(8, 2);
      g.moveTo(-7, 7);
      g.quadraticCurveTo(1, 9, 4, 6);
      g.stroke();
      break;
    case 'thorn':
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU - Math.PI / 2;
        const rad = i % 2 === 0 ? 9.5 : 3.6;
        g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      g.closePath();
      g.fill();
      break;
    case 'crow':
      g.ellipse(-1, 2, 7, 4.6, -0.15, 0, TAU);
      g.arc(5.5, -3, 3.4, 0, TAU);
      g.fill();
      g.beginPath();
      g.moveTo(8, -4);
      g.lineTo(11.5, -2.2);
      g.lineTo(8, -1.2);
      g.closePath();
      g.moveTo(-6, 1);
      g.lineTo(-11, -4);
      g.lineTo(-5, -2);
      g.closePath();
      g.fill();
      break;
    case 'stone':
      rr(g, -9, -6, 18, 12, 3.5);
      g.moveTo(-2, -6);
      g.lineTo(1.5, -1.5);
      g.lineTo(-1.5, 1);
      g.lineTo(1, 6);
      g.stroke();
      break;
    default:
      break;
  }
}

function drawCapsule(g, kind, x, y, scale = 1) {
  const spec = POWERS[kind];
  const w = 44;
  const h = 22;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  if (spec.good) {
    g.fillStyle = shade(spec.color, -0.3);
    rr(g, -w / 2, -h / 2 + 3, w, h, h / 2);
    g.fill();
    g.fillStyle = spec.color;
    rr(g, -w / 2, -h / 2, w, h, h / 2);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    rr(g, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, h / 2);
    g.stroke();
    drawPowerIcon(g, kind, INK);
  } else {
    // Zararlı güç: köşeli, koyu gövde. Renk görmeyen de şeklinden ayırır.
    g.beginPath();
    g.moveTo(-w / 2, 0);
    g.lineTo(-w / 2 + 9, -h / 2);
    g.lineTo(w / 2 - 9, -h / 2);
    g.lineTo(w / 2, 0);
    g.lineTo(w / 2 - 9, h / 2);
    g.lineTo(-w / 2 + 9, h / 2);
    g.closePath();
    g.fillStyle = '#3a1830';
    g.fill();
    g.strokeStyle = spec.color;
    g.lineWidth = 2.2;
    g.stroke();
    drawPowerIcon(g, kind, '#ffb3c0');
  }
  g.restore();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.layer = document.createElement('canvas');
    this.lctx = this.layer.getContext('2d');
    this.bg = document.createElement('canvas');
    this.bctx = this.bg.getContext('2d');
    this.layerDirty = true;
    this.bgDirty = true;
    this.theme = THEMES[0];
    this.trails = new WeakMap();
    this.cssW = 1;
    this.cssH = 1;
    this.dpr = 1;
    this.s = 1;
    this.k = 1;
    this.offX = 0;
    this.fieldCssW = W;
    const rnd = seeded(11);
    this.motes = Array.from({ length: 16 }, (_, i) => ({
      x0: rnd() * W,
      y0: rnd() * H,
      vx: 6 + rnd() * 14,
      vy: 10 + rnd() * 18,
      ph: rnd() * TAU,
      spin: 0.4 + rnd() * 1.2,
      sz: 3.2 + rnd() * 2.6,
      i,
    }));
  }

  setTheme(theme) {
    if (theme === this.theme) return;
    this.theme = theme;
    this.bgDirty = true;
  }

  resize(cssW, cssH) {
    if (cssW < 1 || cssH < 1) return;
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.s = Math.min(cssW / W, cssH / H);
    this.k = this.s * this.dpr;
    this.fieldCssW = W * this.s;
    this.offX = (cssW - this.fieldCssW) / 2;
    for (const c of [this.layer, this.bg]) {
      c.width = Math.ceil(W * this.k);
      c.height = Math.ceil(H * this.k);
    }
    this.layerDirty = true;
    this.bgDirty = true;
  }

  /** Ekran x koordinatını saha koordinatına çevirir. */
  toFieldX(clientX, stageLeft) {
    return (clientX - stageLeft - this.offX) / this.s;
  }

  rebuildLayer(world) {
    const g = this.lctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.layer.width, this.layer.height);
    g.setTransform(this.k, 0, 0, this.k, 0, 0);
    for (const b of world.bricks) if (b.alive) drawBrick(g, b);
    this.layerDirty = false;
    world.dirty = false;
  }

  /** Arka plan (gök, güneş/ay, kağıt tepeler) bir kez çizilir, her karede yapıştırılır. */
  rebuildBg() {
    const g = this.bctx;
    const th = this.theme;
    g.setTransform(this.k, 0, 0, this.k, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, th.sky[0]);
    sky.addColorStop(0.5, th.sky[1]);
    sky.addColorStop(1, th.sky[2]);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    const rnd = seeded(5);
    if (th.stars) {
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 70; i++) {
        g.globalAlpha = 0.3 + rnd() * 0.6;
        const sz = 0.8 + rnd() * 1.4;
        g.fillRect(rnd() * W, rnd() * H * 0.7, sz, sz);
      }
      g.globalAlpha = 1;
    }

    const o = th.orb;
    g.fillStyle = o.halo;
    g.beginPath();
    g.arc(o.x, o.y, o.r * 2.1, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(o.x, o.y, o.r * 1.5, 0, TAU);
    g.fill();
    g.fillStyle = o.color;
    g.beginPath();
    g.arc(o.x, o.y, o.r, 0, TAU);
    g.fill();

    if (th.clouds) {
      g.fillStyle = 'rgba(255,255,255,0.8)';
      for (const [cx, cy, sc] of [[250, 438, 1], [392, 476, 0.8], [330, 398, 0.55]]) {
        for (const [dx, dy, r] of [[-26, 4, 16], [-6, -6, 22], [18, 0, 18], [36, 6, 12]]) {
          g.beginPath();
          g.arc(cx + dx * sc, cy + dy * sc, r * sc, 0, TAU);
          g.fill();
        }
        g.fillRect(cx - 30 * sc, cy + 4 * sc, 70 * sc, 14 * sc);
      }
    }

    // Üç kat kağıt tepe: her birinin üst kenarında açık renk bir kesim çizgisi.
    const tops = [H - 196, H - 132, H - 62];
    const amps = [26, 20, 13];
    th.hills.forEach((color, i) => {
      const f1 = 0.008 + i * 0.004;
      const f2 = 0.021 + i * 0.006;
      const p1 = 1.3 + i * 2.1;
      const p2 = 0.4 + i * 1.7;
      const yAt = (x) => tops[i] + Math.sin(x * f1 + p1) * amps[i] + Math.sin(x * f2 + p2) * amps[i] * 0.4;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) g.lineTo(x, yAt(x));
      g.lineTo(W, H);
      g.closePath();
      g.fillStyle = color;
      g.fill();
      g.beginPath();
      for (let x = 0; x <= W; x += 8) g.lineTo(x, yAt(x) + 1.5);
      g.strokeStyle = shade(color, 0.2);
      g.lineWidth = 3;
      g.stroke();
      if (i === 2 && !th.stars) {
        // Ön tepede birkaç minik çiçek.
        for (let n = 0; n < 7; n++) {
          const x = 30 + rnd() * (W - 60);
          const y = yAt(x) + 14 + rnd() * 26;
          drawDaisy(g, x, y, 4.2, th.moteColors[n % th.moteColors.length], '#ffcd45');
        }
      }
    });
    this.bgDirty = false;
  }

  draw(world, alpha, fx, view) {
    const g = this.ctx;
    const { k, dpr, theme: th } = this;
    const t = fx.t;
    if (this.bgDirty) this.rebuildBg();
    if (this.layerDirty || world.dirty) this.rebuildLayer(world);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = PAPER;
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const shake = fx.offset();
    const ox = Math.round(this.offX * dpr + shake.x * k);
    const oy = Math.round(shake.y * k);
    g.setTransform(k, 0, 0, k, ox, oy);

    // --- saha (köşeleri yuvarlak bir çerçeve gibi)
    g.save();
    rr(g, 0, 0, W, H, 14);
    g.clip();
    g.setTransform(1, 0, 0, 1, ox, oy);
    g.drawImage(this.bg, 0, 0);
    g.setTransform(k, 0, 0, k, ox, oy);

    this.drawMotes(g, t);

    if (world.shield) {
      // Çit: en alttaki son şans.
      const a = 0.82 + 0.18 * Math.sin(t * 5);
      g.globalAlpha = a;
      g.fillStyle = '#fffdf6';
      g.strokeStyle = 'rgba(46,42,79,0.55)';
      g.lineWidth = 1.2;
      g.beginPath();
      for (let x = 6; x < W - 6; x += 17) {
        g.moveTo(x, H);
        g.lineTo(x, SHIELD_Y - 5);
        g.lineTo(x + 5, SHIELD_Y - 11);
        g.lineTo(x + 10, SHIELD_Y - 5);
        g.lineTo(x + 10, H);
        g.closePath();
      }
      g.rect(0, SHIELD_Y + 1, W, 4);
      g.fill();
      g.stroke();
      g.globalAlpha = 1;
    }

    // --- tuğlalar (önbellekli katman)
    g.setTransform(1, 0, 0, 1, ox, oy);
    g.drawImage(this.layer, 0, 0);
    g.setTransform(k, 0, 0, k, ox, oy);

    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    g.lineWidth = 2;
    g.strokeStyle = `rgba(255,146,72,${0.25 + 0.5 * pulse})`;
    for (const b of world.bricks) {
      if (!b.alive || b.type !== 'bomb') continue;
      const p = 1 + pulse * 1.6;
      rr(g, b.x - p, b.y - p, b.w + p * 2, b.h + p * 2, 6 + p);
      g.stroke();
    }

    if (world.fx.stone > 0) {
      // Taşlaşma bitmeye yakın çerçeve hızlı yanıp söner.
      const left = world.fx.stone;
      const blink = left < 2.5 ? 0.5 + 0.5 * Math.sin(t * 16) : 0.35;
      g.strokeStyle = `rgba(255,253,246,${0.25 + 0.6 * blink})`;
      g.lineWidth = 1.6;
      for (const b of world.bricks) {
        if (!b.alive || !b.stone) continue;
        rr(g, b.x - 1, b.y - 1, b.w + 2, b.h + 2, 7);
        g.stroke();
      }
    }

    if (fx.sweep) {
      // Gökkuşağı: soldan sağa geçen renk şeridi (hasar da aynı sırayla gelir).
      const u = (fx.sweep.t - 0.12) / 0.45;
      if (u >= -0.05 && u <= 1.1) {
        g.globalAlpha = 0.6;
        RAINBOW.forEach((c, i) => {
          g.fillStyle = c;
          g.fillRect(u * W - 18 + i * 6, 46, 6, 330);
        });
        g.globalAlpha = 1;
      }
    }

    for (const f of fx.flashes) {
      g.globalAlpha = 0.8 * (1 - f.t / f.max);
      g.fillStyle = '#ffffff';
      rr(g, f.x, f.y, f.w, f.h, 5);
      g.fill();
    }
    g.globalAlpha = 1;

    // --- düşen güçler
    for (const d of world.drops) {
      const y = lerp(d.py, d.y, alpha);
      drawCapsule(g, d.kind, d.x, y, 1 + 0.05 * Math.sin(d.t * 9));
    }

    // --- fıskiye damlaları
    if (world.lasers.length) {
      g.lineCap = 'round';
      g.beginPath();
      for (const l of world.lasers) {
        const y = lerp(l.py, l.y, alpha);
        g.moveTo(l.x, y);
        g.lineTo(l.x, y + 11);
      }
      g.strokeStyle = 'rgba(46,42,79,0.5)';
      g.lineWidth = 6.5;
      g.stroke();
      g.strokeStyle = '#bfeeff';
      g.lineWidth = 4;
      g.stroke();
    }

    this.drawExtras(g, world, alpha, t);
    this.drawPaddle(g, world, alpha, fx);
    if (world.stun > 0) {
      // Dikene takılan raket: üstünü dikenli bir dal sarar, süre bitene kadar titrer.
      const p = world.paddle;
      const px = lerp(p.px, p.x, alpha) + Math.sin(t * 60) * 1.2 * (world.stun / THORN_STUN);
      g.strokeStyle = '#3f7d3a';
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      g.beginPath();
      const x0 = px - p.w / 2 - 3;
      for (let i = 0; i <= 8; i++) {
        const sx = x0 + ((p.w + 6) * i) / 8;
        const sy = p.y + p.h / 2 + (i % 2 === 0 ? -6 : 6);
        if (i === 0) g.moveTo(sx, sy);
        else g.lineTo(sx, sy);
      }
      g.stroke();
      g.fillStyle = '#7a2e3a';
      for (let i = 0; i <= 8; i++) {
        const sx = x0 + ((p.w + 6) * i) / 8;
        const up = i % 2 === 0 ? -1 : 1;
        const sy = p.y + p.h / 2 + up * 6;
        g.beginPath();
        g.moveTo(sx - 2.6, sy);
        g.lineTo(sx, sy + up * 6);
        g.lineTo(sx + 2.6, sy);
        g.closePath();
        g.fill();
      }
    }
    this.drawBalls(g, world, alpha, t);
    this.drawCrow(g, world, alpha, t);

    // --- konfeti (dönüyormuş gibi görünsün diye eni nefes alır)
    for (const p of fx.parts) {
      const a = p.life / p.max;
      g.globalAlpha = Math.min(1, a * 1.6);
      g.fillStyle = p.color;
      const pw = p.size * 1.5 * (0.25 + 0.75 * Math.abs(Math.cos(p.rot)));
      const ph = p.size;
      g.fillRect(p.x - pw / 2, p.y - ph / 2, pw, ph);
    }
    for (const ring of fx.rings) {
      const u = ring.t / ring.max;
      const e = 1 - (1 - u) * (1 - u);
      g.globalAlpha = (1 - u) * 0.9;
      g.strokeStyle = ring.color;
      g.lineWidth = 5 * (1 - u) + 1.5;
      g.beginPath();
      g.arc(ring.x, ring.y, ring.r * e, 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;

    // --- uçan yazılar
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const p of fx.popups) {
      const u = p.t / p.max;
      const e = 1 - (1 - u) * (1 - u) * (1 - u);
      const pop = u < 0.15 ? 0.7 + (u / 0.15) * 0.4 : 1.1 - Math.min((u - 0.15) / 0.2, 1) * 0.1;
      g.globalAlpha = u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1;
      g.font = `800 ${p.size * pop}px ${FONT}`;
      const px = Math.min(Math.max(p.x + p.dx * e, 50), W - 50);
      const py = p.y - 34 * e;
      g.lineWidth = 4;
      g.strokeStyle = th.stroke;
      g.strokeText(p.text, px, py);
      g.fillStyle = p.color === 'bad' ? (th.dark ? '#ffb3c0' : '#d7334f') : p.color || th.text;
      g.fillText(p.text, px, py);
    }
    g.globalAlpha = 1;

    this.drawChips(g, world);

    if (world.combo >= 3) {
      g.textAlign = 'right';
      g.font = `800 15px ${FONT}`;
      g.lineWidth = 4;
      g.strokeStyle = th.stroke;
      g.strokeText(`KOMBO ×${world.combo}`, W - 14, 24);
      g.fillStyle = th.text;
      g.fillText(`KOMBO ×${world.combo}`, W - 14, 24);
    }

    if (view.hint) {
      const text =
        view.device === 'touch'
          ? 'Parmağını kaydır, bırakınca top fırlar'
          : view.device === 'key'
            ? 'Fırlatmak için Boşluk tuşu'
            : 'Fırlatmak için tıkla';
      g.textAlign = 'center';
      g.font = `700 16px ${FONT}`;
      g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 3.2);
      g.lineWidth = 4;
      g.strokeStyle = th.stroke;
      g.strokeText(text, W / 2, world.paddle.y - 92);
      g.fillStyle = th.text;
      g.fillText(text, W / 2, world.paddle.y - 92);
      g.globalAlpha = 1;
    }

    if (fx.banner) {
      const bn = fx.banner;
      const u = bn.t / bn.max;
      const a = u < 0.15 ? u / 0.15 : u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1;
      const rise = (1 - Math.min(u / 0.15, 1)) * 14;
      const y = H * 0.6 + rise;
      g.globalAlpha = a;
      g.textAlign = 'center';
      g.lineWidth = 6;
      g.strokeStyle = th.stroke;
      g.font = `800 20px ${FONT}`;
      g.strokeText(bn.text, W / 2, y - 30);
      g.fillStyle = th.text;
      g.fillText(bn.text, W / 2, y - 30);
      g.font = `900 38px ${FONT}`;
      g.strokeText(bn.sub, W / 2, y + 6);
      g.fillStyle = th.dark ? '#ffd98a' : '#e0456a';
      g.fillText(bn.sub, W / 2, y + 6);
      g.globalAlpha = 1;
    }

    if (fx.tint > 0) {
      // Can kaybı: parlak flaş yerine yumuşak kırmızı ton (ışığa duyarlılık için).
      g.fillStyle = `rgba(240,86,111,${0.24 * fx.tint})`;
      g.fillRect(0, 0, W, H);
    }
    g.restore();

    g.strokeStyle = 'rgba(46,42,79,0.22)';
    g.lineWidth = 2;
    rr(g, 1, 1, W - 2, H - 2, 13);
    g.stroke();

    // --- sahanın altındaki parmak alanı (dik telefonlarda)
    const fieldH = H * this.s;
    const zone = this.cssH - fieldH;
    if (zone > 34 && view.device === 'touch') {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pad = 12;
      const top = fieldH + 10;
      const ph = Math.min(zone - 20, 120);
      g.setLineDash([6, 7]);
      g.strokeStyle = 'rgba(46,42,79,0.2)';
      g.lineWidth = 2;
      rr(g, this.offX + pad, top, this.fieldCssW - pad * 2, ph, 18);
      g.stroke();
      g.setLineDash([]);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 13px ${FONT}`;
      g.fillStyle = 'rgba(46,42,79,0.45)';
      g.fillText('◂   parmağını burada kaydır   ▸', this.cssW / 2, top + ph / 2);
    }
  }

  /** Havada süzülenler: yaprak, taç yaprağı ya da ateşböceği. Konumları zamandan hesaplanır. */
  drawMotes(g, t) {
    const th = this.theme;
    const colors = th.moteColors;
    for (const m of this.motes) {
      const color = colors[m.i % colors.length];
      if (th.mote === 'firefly') {
        const x = mod(m.x0 + Math.sin(t * 0.3 + m.ph) * 40, W);
        const y = mod(m.y0 - m.vy * 0.4 * t, H * 0.8) + H * 0.1;
        const a = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.1 + m.ph));
        g.fillStyle = color;
        g.globalAlpha = a * 0.22;
        g.beginPath();
        g.arc(x, y, 7, 0, TAU);
        g.fill();
        g.globalAlpha = a;
        g.beginPath();
        g.arc(x, y, 1.9, 0, TAU);
        g.fill();
        continue;
      }
      const x = mod(m.x0 + m.vx * t + Math.sin(t * 0.7 + m.ph) * 18, W + 40) - 20;
      const y = mod(m.y0 + m.vy * t, H + 40) - 20;
      const big = th.mote === 'leaf' ? 1.5 : 1;
      g.globalAlpha = 0.78;
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(x, y, m.sz * big, m.sz * 0.5 * big, t * m.spin + m.ph, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  drawPaddle(g, world, alpha, fx) {
    const p = world.paddle;
    const x = lerp(p.px, p.x, alpha);
    const w = p.w;
    const pop = fx.paddlePop;
    g.save();
    g.translate(x, p.y + p.h);
    g.scale(1 + 0.07 * pop, 1 - 0.3 * pop);
    const x0 = -w / 2;
    const y0 = -p.h;

    const laser = world.fx.laser > 0;
    if (laser) {
      g.fillStyle = '#5ab8f0';
      rr(g, x0 + 4, y0 - 6, 7, 9, 2);
      g.fill();
      rr(g, -x0 - 11, y0 - 6, 7, 9, 2);
      g.fill();
    }
    g.fillStyle = 'rgba(46,42,79,0.16)';
    rr(g, x0 + 2, y0 + 6, w, p.h, p.h / 2);
    g.fill();
    g.fillStyle = '#c93a56';
    rr(g, x0, y0 + 3, w, p.h, p.h / 2);
    g.fill();
    g.fillStyle = '#ff6f8a';
    rr(g, x0, y0, w, p.h, p.h / 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    rr(g, x0 + 8, y0 + 2.8, w - 16, 3, 1.5);
    g.fill();
    g.fillStyle = '#fffdf6';
    for (const cx of [x0 + 8, -x0 - 8]) {
      g.beginPath();
      g.arc(cx, y0 + p.h / 2, 2.4, 0, TAU);
      g.fill();
    }
    if (world.fx.sticky > 0) {
      g.fillStyle = '#ffcd45';
      rr(g, x0 + 5, y0 - 2.5, w - 10, 5, 2.5);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.6)';
      rr(g, x0 + 10, y0 - 1.6, w - 20, 1.6, 0.8);
      g.fill();
    }
    g.restore();
  }

  /** Tohumlar, yağmur bulutu ve damlaları, arılar. */
  drawExtras(g, world, alpha, t) {
    g.lineCap = 'round';

    if (world.fx.wind > 0) {
      // Rüzgâr çizgileri: estiği yöne akar, topun nereye kayacağını gösterir.
      const dir = world.windDir;
      const fade = Math.min(1, world.fx.wind * 2, (POWERS.wind.dur - world.fx.wind) * 3);
      g.strokeStyle = this.theme.dark ? '#ffffff' : INK;
      g.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const y = 70 + i * 68 + ((i * 37) % 23);
        const x = mod(i * 131 + t * dir * (240 + (i % 3) * 60), W + 120) - 60;
        g.globalAlpha = fade * (0.16 + (i % 3) * 0.07);
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + dir * 18, y - 5, x + dir * 38, y);
        g.stroke();
      }
      g.globalAlpha = 1;
    }

    for (const s of world.pellets) {
      const x = lerp(s.px, s.x, alpha);
      const y = lerp(s.py, s.y, alpha);
      if (s.kind === 'thorn') {
        g.save();
        g.translate(x, y);
        g.rotate(t * 5 + s.x);
        g.fillStyle = '#7a2e3a';
        g.strokeStyle = '#ffd9df';
        g.lineWidth = 1.2;
        g.beginPath();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          const rad = i % 2 === 0 ? 12.5 : 5;
          g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      } else if (s.kind === 'seed') {
        g.fillStyle = '#d9a066';
        g.strokeStyle = 'rgba(46,42,79,0.75)';
        g.lineWidth = 1.1;
        g.beginPath();
        g.ellipse(x, y, 2.7, 4.2, Math.atan2(s.vy, s.vx) + Math.PI / 2, 0, TAU);
        g.fill();
        g.stroke();
      } else {
        g.beginPath();
        g.moveTo(x, y - 9);
        g.lineTo(x, y);
        g.strokeStyle = 'rgba(46,42,79,0.5)';
        g.lineWidth = 5.5;
        g.stroke();
        g.strokeStyle = '#bfeeff';
        g.lineWidth = 3.2;
        g.stroke();
      }
    }

    if (world.fx.rain > 0) {
      const left = world.fx.rain;
      const cx = lerp(world.cloud.px, world.cloud.x, alpha);
      const cy = 31 + Math.sin(t * 2.2) * 1.5;
      g.globalAlpha = Math.min(1, (POWERS.rain.dur - left) * 4, left * 2.5);
      for (const [dy, color] of [[3, '#b9c6de'], [0, '#ffffff']]) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(cx - 15, cy + 3 + dy, 9, 0, TAU);
        g.arc(cx - 2, cy - 4 + dy, 12.5, 0, TAU);
        g.arc(cx + 14, cy + 1 + dy, 10, 0, TAU);
        g.rect(cx - 16, cy + 2 + dy, 31, 10);
        g.fill();
      }
      g.globalAlpha = 1;
    }

    for (const bee of world.bees) {
      const x = lerp(bee.px, bee.x, alpha);
      const y = lerp(bee.py, bee.y, alpha);
      const flap = Math.sin(t * 46 + bee.ph);
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(bee.vy, bee.vx));
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.strokeStyle = 'rgba(46,42,79,0.55)';
      g.lineWidth = 0.9;
      for (const sgn of [-1, 1]) {
        g.beginPath();
        g.ellipse(-1, sgn * (4.6 + flap * 0.8), 3.3, 2.1 + flap * 0.7, sgn * 0.5, 0, TAU);
        g.fill();
        g.stroke();
      }
      g.fillStyle = '#ffcd45';
      g.strokeStyle = INK;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(0, 0, 5.8, 3.9, 0, 0, TAU);
      g.fill();
      g.stroke();
      g.lineWidth = 1.7;
      g.beginPath();
      g.moveTo(-2, -3.3);
      g.lineTo(-2, 3.3);
      g.moveTo(1.2, -3.4);
      g.lineTo(1.2, 3.4);
      g.stroke();
      g.fillStyle = INK;
      g.beginPath();
      g.arc(5, 0, 2.1, 0, TAU);
      g.fill();
      g.restore();
    }
  }

  drawCrow(g, world, alpha, t) {
    const cr = world.crow;
    if (!cr) return;
    const x = lerp(cr.px, cr.x, alpha);
    const y = lerp(cr.py, cr.y, alpha);
    const flap = Math.sin(t * 15);
    g.save();
    g.translate(x, y);
    g.scale(cr.face * 1.3, 1.3);
    g.strokeStyle = 'rgba(255,253,246,0.75)';
    g.lineWidth = 1.4;
    g.fillStyle = '#2b2740';
    // kuyruk
    g.beginPath();
    g.moveTo(-9, 0);
    g.lineTo(-21, -4);
    g.lineTo(-20, 5);
    g.closePath();
    g.fill();
    g.stroke();
    // gövde ve baş
    g.beginPath();
    g.ellipse(0, 1, 12, 7.5, -0.12, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(10.5, -5, 6, 0, TAU);
    g.fill();
    g.stroke();
    // gaga
    g.fillStyle = '#ff9248';
    g.beginPath();
    g.moveTo(15, -7);
    g.lineTo(23, -4);
    g.lineTo(15, -2);
    g.closePath();
    g.fill();
    // göz
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(12, -6.5, 1.9, 0, TAU);
    g.fill();
    // kanat
    g.fillStyle = '#3d3860';
    g.beginPath();
    g.moveTo(-6, -1);
    g.quadraticCurveTo(-4, -8 - flap * 13, 5, -5 - flap * 17);
    g.quadraticCurveTo(5, -2, 6, 1);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  drawBalls(g, world, alpha, t) {
    const fire = world.fx.fire > 0;
    const worm = world.fx.worm > 0;
    const moth = world.fx.moth > 0;
    const th = this.theme;
    const r = world.rad;
    const big = r > BALL.r + 0.5;
    // Solucan zamanla uzar.
    const cap = worm ? Math.min(34, 12 + Math.floor((POWERS.worm.dur - world.fx.worm) * 4) * 2) : 20;
    for (const b of world.balls) {
      const x = lerp(b.px, b.x, alpha);
      const y = lerp(b.py, b.y, alpha);
      let trail = this.trails.get(b);
      if (!trail) {
        trail = [];
        this.trails.set(b, trail);
      }
      const diving = b.dive > 0;
      if (b.stuck) {
        trail.length = 0;
      } else if (diving) {
        // Gövde toprağa doğru akar.
        if (trail.length) trail.splice(0, 2);
      } else {
        const n0 = trail.length;
        // Topraktan başka yerde çıktıysa eski iz kopsun.
        if (n0 && Math.hypot(x - trail[n0 - 2], y - trail[n0 - 1]) > 60) trail.length = 0;
        // Mesafeye göre örnekle: iz uzunluğu ekran yenileme hızından bağımsız kalsın.
        if (trail.length === 0 || Math.hypot(x - trail[trail.length - 2], y - trail[trail.length - 1]) >= 4.5) {
          trail.push(x, y);
          while (trail.length > cap) trail.splice(0, 2);
        }
      }
      const n = trail.length / 2;

      if (worm || diving) {
        // Toprak tümsekleri: daldığı yer ve çıkacağı yer.
        if (diving) {
          const grow = 1 - b.dive / 0.6;
          g.fillStyle = SOIL;
          g.strokeStyle = '#5e3a20';
          g.lineWidth = 1.5;
          for (const [mx, sc] of [[b.x, 1 - grow * 0.5], [b.diveX, 0.35 + grow * 0.65]]) {
            g.beginPath();
            g.ellipse(mx, H + 1, 26 * sc, (17 + Math.sin(t * 34) * 2) * sc, 0, Math.PI, 0);
            g.fill();
            g.stroke();
          }
        }
        g.fillStyle = '#f0a3b5';
        g.strokeStyle = '#c4627e';
        g.lineWidth = 1.3;
        for (let i = 0; i < n - (diving ? 0 : 1); i++) {
          const u = (i + 1) / n;
          g.beginPath();
          g.arc(trail[i * 2], trail[i * 2 + 1], r * (0.55 + 0.4 * u), 0, TAU);
          g.fill();
          g.stroke();
        }
        if (diving) continue;
        g.fillStyle = '#f7b9c7';
        g.beginPath();
        g.arc(x, y, r + 1, 0, TAU);
        g.fill();
        g.stroke();
        const len = Math.hypot(b.vx, b.vy) || 1;
        const ux = b.vx / len;
        const uy = b.vy / len;
        for (const sgn of [-1, 1]) {
          const ex = x + ux * 2.4 - uy * sgn * 3;
          const ey = y + uy * 2.4 + ux * sgn * 3;
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(ex, ey, 2.1, 0, TAU);
          g.fill();
          g.fillStyle = INK;
          g.beginPath();
          g.arc(ex + ux * 0.8, ey + uy * 0.8, 1.1, 0, TAU);
          g.fill();
        }
        continue;
      }

      g.fillStyle = fire ? '#ff9248' : th.dark ? '#ffffff' : INK;
      const strength = fire ? 0.5 : th.dark ? 0.34 : 0.17;
      for (let i = 0; i < n - 1; i++) {
        const u = (i + 1) / n;
        g.globalAlpha = strength * u;
        g.beginPath();
        g.arc(trail[i * 2], trail[i * 2 + 1], r * (0.3 + 0.6 * u), 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;

      if (moth) {
        // Kelebek kanatları; yukarı çıkarken (tuğlalardan geçerken) top soluklaşır.
        const flap = 0.35 + 0.65 * Math.abs(Math.sin(t * 16));
        g.fillStyle = '#c9a8f5';
        g.strokeStyle = 'rgba(46,42,79,0.6)';
        g.lineWidth = 1.1;
        for (const sgn of [-1, 1]) {
          g.beginPath();
          g.ellipse(x + sgn * (r + 4.5 * flap), y - 3, 6.5 * flap, 8, sgn * 0.35, 0, TAU);
          g.fill();
          g.stroke();
          g.beginPath();
          g.ellipse(x + sgn * (r + 3 * flap), y + 6, 4.2 * flap, 4.6, sgn * -0.3, 0, TAU);
          g.fill();
          g.stroke();
        }
        if (b.vy < 0 && !b.stuck) g.globalAlpha = 0.6;
      }

      g.fillStyle = 'rgba(46,42,79,0.2)';
      g.beginPath();
      g.arc(x + 2, y + 3.5, r, 0, TAU);
      g.fill();
      const rad = fire ? r + 0.8 + Math.sin(t * 30) * 0.5 : r;
      g.fillStyle = fire ? '#ffb24d' : big ? '#ff9248' : '#ffffff';
      g.beginPath();
      g.arc(x, y, rad, 0, TAU);
      g.fill();
      g.strokeStyle = fire ? '#d2452d' : big ? '#c25a1f' : 'rgba(46,42,79,0.7)';
      g.lineWidth = 1.6;
      g.stroke();
      if (big && !fire) {
        // Balkabağı dilimleri ve sapı.
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(x, y, r * 0.42, r - 0.8, 0, 0, TAU);
        g.stroke();
        g.strokeStyle = '#3f9f5b';
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(x, y - r + 0.5);
        g.quadraticCurveTo(x + 0.5, y - r - 3.5, x + 4, y - r - 4);
        g.stroke();
      } else {
        g.fillStyle = fire ? '#fff0b8' : 'rgba(134,207,230,0.5)';
        g.beginPath();
        g.arc(x + 1.2, y + 1.6, r * 0.55, 0, TAU);
        g.fill();
      }
      g.fillStyle = big && !fire ? 'rgba(255,255,255,0.75)' : '#ffffff';
      g.beginPath();
      g.arc(x - r * 0.3, y - r * 0.32, r * 0.3, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }
  }

  /** Aktif güçler: sahanın üstünde küçük kapsül + kalan süre çubuğu. */
  drawChips(g, world) {
    const th = this.theme;
    let i = 0;
    for (const kind of CHIP_ORDER) {
      const left = world.fx[kind];
      if (left <= 0) continue;
      const cx = 30 + i * 44;
      drawCapsule(g, kind, cx, 20, 0.8);
      const frac = Math.min(left / POWERS[kind].dur, 1);
      g.fillStyle = th.dark ? 'rgba(255,255,255,0.25)' : 'rgba(46,42,79,0.2)';
      rr(g, cx - 16, 36, 32, 3.5, 1.75);
      g.fill();
      g.fillStyle = left < 3 ? '#f0566f' : th.text;
      rr(g, cx - 16, 36, Math.max(32 * frac, 3.5), 3.5, 1.75);
      g.fill();
      i++;
    }
    if (world.ivy > 0) {
      // Sarmaşık süreli değil: kalan vuruş kadar dolu.
      const cx = 30 + i * 44;
      drawCapsule(g, 'ivy', cx, 20, 0.8);
      g.fillStyle = th.dark ? 'rgba(255,255,255,0.25)' : 'rgba(46,42,79,0.2)';
      rr(g, cx - 16, 36, 32, 3.5, 1.75);
      g.fill();
      g.fillStyle = th.text;
      rr(g, cx - 16, 36, 32 * (world.ivy / IVY_CHARGES), 3.5, 1.75);
      g.fill();
    }
  }
}
