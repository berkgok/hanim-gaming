import { W, H, BALL, POWERS, SHIELD_Y } from './config.js';

const FONT = 'ui-rounded, "SF Pro Rounded", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const CHIP_ORDER = ['wide', 'narrow', 'sticky', 'laser', 'fire', 'slow', 'fast'];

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

/** amt > 0 açar, amt < 0 koyulaştırır. */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const target = amt < 0 ? 0 : 255;
  const k = Math.abs(amt);
  const r = Math.round(((n >> 16) & 255) + (target - ((n >> 16) & 255)) * k);
  const gr = Math.round(((n >> 8) & 255) + (target - ((n >> 8) & 255)) * k);
  const b = Math.round((n & 255) + (target - (n & 255)) * k);
  return `rgb(${r},${gr},${b})`;
}

function glowSprite(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${rgb},0.85)`);
  grad.addColorStop(0.3, `rgba(${rgb},0.3)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function drawBrick(g, b) {
  const { x, y, w, h } = b;
  if (b.type === 'metal') {
    g.fillStyle = '#454c63';
    rr(g, x, y, w, h, 3);
    g.fill();
    g.fillStyle = '#6b7491';
    rr(g, x + 1.5, y + 1.5, w - 3, h - 3, 2);
    g.fill();
    g.fillStyle = '#59617a';
    g.fillRect(x + 4, y + 4, w - 8, h - 8);
    g.fillStyle = '#a9b2cc';
    for (const [dx, dy] of [[5, 5], [w - 5, 5], [5, h - 5], [w - 5, h - 5]]) {
      g.beginPath();
      g.arc(x + dx, y + dy, 1.4, 0, TAU);
      g.fill();
    }
    return;
  }

  if (b.type === 'bomb') {
    g.fillStyle = '#2b2140';
    rr(g, x, y, w, h, 5);
    g.fill();
    g.strokeStyle = '#ff9a4d';
    g.lineWidth = 1.5;
    rr(g, x + 1, y + 1, w - 2, h - 2, 4);
    g.stroke();
    g.fillStyle = '#ffb347';
    g.beginPath();
    g.arc(x + w / 2, y + h / 2, 4.5, 0, TAU);
    g.fill();
    return;
  }

  const hurt = b.maxHp > 1 ? 1 - b.hp / b.maxHp : 0;
  const base = hurt > 0 ? shade(b.color, -0.3 * hurt) : b.color;
  g.fillStyle = base;
  rr(g, x, y, w, h, 5);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.3)';
  rr(g, x + 2.5, y + 2, w - 5, h * 0.34, 3);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.16)';
  rr(g, x + 2, y + h - 5.5, w - 4, 3.5, 2);
  g.fill();

  if (b.maxHp > 1) {
    // Çok vuruşlu tuğla: çerçeve + kalan vuruş kadar nokta (renge bağlı kalmasın).
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 1.2;
    rr(g, x + 1, y + 1, w - 2, h - 2, 4);
    g.stroke();
    g.fillStyle = 'rgba(40,24,70,0.8)';
    const gap = 7;
    const start = x + w / 2 - ((b.hp - 1) * gap) / 2;
    for (let i = 0; i < b.hp; i++) {
      g.beginPath();
      g.arc(start + i * gap, y + h / 2 + 1.5, 1.9, 0, TAU);
      g.fill();
    }
    if (hurt > 0) {
      g.strokeStyle = 'rgba(30,16,56,0.6)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x + w * 0.2, y + 2);
      g.lineTo(x + w * 0.32, y + h * 0.5);
      g.lineTo(x + w * 0.24, y + h - 2);
      if (hurt > 0.5) {
        g.moveTo(x + w * 0.82, y + 2);
        g.lineTo(x + w * 0.7, y + h * 0.55);
        g.lineTo(x + w * 0.78, y + h - 2);
      }
      g.stroke();
    }
  }
}

function drawPowerIcon(g, kind, color) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (kind === 'wide') {
    g.beginPath();
    g.moveTo(-10, 0);
    g.lineTo(10, 0);
    g.moveTo(-6, -4);
    g.lineTo(-10, 0);
    g.lineTo(-6, 4);
    g.moveTo(6, -4);
    g.lineTo(10, 0);
    g.lineTo(6, 4);
    g.stroke();
  } else if (kind === 'narrow') {
    g.beginPath();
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
  } else if (kind === 'multi') {
    for (const [dx, dy] of [[-7, 3], [0, -3.5], [7, 3]]) {
      g.beginPath();
      g.arc(dx, dy, 3.3, 0, TAU);
      g.fill();
    }
  } else {
    g.font = `14px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText(POWERS[kind].icon, 0, 1);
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
    const grad = g.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, shade(spec.color, 0.35));
    grad.addColorStop(1, spec.color);
    g.fillStyle = grad;
    rr(g, -w / 2, -h / 2, w, h, h / 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 1.5;
    g.stroke();
    drawPowerIcon(g, kind, '#1c1235');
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
    g.fillStyle = '#3a1020';
    g.fill();
    g.strokeStyle = spec.color;
    g.lineWidth = 2;
    g.stroke();
    drawPowerIcon(g, kind, '#ff9aa8');
  }
  g.restore();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.layer = document.createElement('canvas');
    this.lctx = this.layer.getContext('2d');
    this.layerDirty = true;
    this.glow = glowSprite('255,255,255');
    this.fireGlow = glowSprite('255,150,60');
    this.trails = new WeakMap();
    this.cssW = 1;
    this.cssH = 1;
    this.dpr = 1;
    this.s = 1;
    this.k = 1;
    this.offX = 0;
    this.fieldCssW = W;
    this.stars = [];
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 46; i++) {
      this.stars.push({ x: rnd() * W, y: rnd() * H, s: 0.8 + rnd() * 1.4, ph: rnd() * TAU, sp: 0.6 + rnd() * 1.6 });
    }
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
    this.layer.width = Math.ceil(W * this.k);
    this.layer.height = Math.ceil(H * this.k);
    this.layerDirty = true;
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

  draw(world, alpha, fx, view) {
    const g = this.ctx;
    const { k, dpr } = this;
    const t = fx.t;
    if (this.layerDirty || world.dirty) this.rebuildLayer(world);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#0c0718';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const shake = fx.offset();
    const ox = Math.round(this.offX * dpr + shake.x * k);
    const oy = Math.round(shake.y * k);
    g.setTransform(k, 0, 0, k, ox, oy);

    // --- saha
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#22164d');
    bg.addColorStop(0.55, '#170f36');
    bg.addColorStop(1, '#100a26');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    g.fillStyle = '#ffffff';
    for (const st of this.stars) {
      g.globalAlpha = 0.14 + 0.2 * (0.5 + 0.5 * Math.sin(t * st.sp + st.ph));
      g.fillRect(st.x, st.y, st.s, st.s);
    }
    g.globalAlpha = 1;

    if (world.shield) {
      const pulse = 0.55 + 0.25 * Math.sin(t * 5);
      g.strokeStyle = `rgba(120,175,255,${pulse})`;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(4, SHIELD_Y);
      g.lineTo(W - 4, SHIELD_Y);
      g.stroke();
      g.strokeStyle = `rgba(120,175,255,${pulse * 0.3})`;
      g.lineWidth = 9;
      g.stroke();
    }

    // --- tuğlalar (önbellekli katman)
    g.setTransform(1, 0, 0, 1, ox, oy);
    g.drawImage(this.layer, 0, 0);
    g.setTransform(k, 0, 0, k, ox, oy);

    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    g.globalCompositeOperation = 'lighter';
    for (const b of world.bricks) {
      if (!b.alive || b.type !== 'bomb') continue;
      const size = 20 + pulse * 10;
      g.globalAlpha = 0.5 + 0.3 * pulse;
      g.drawImage(this.fireGlow, b.x + b.w / 2 - size / 2, b.y + b.h / 2 - size / 2, size, size);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    for (const f of fx.flashes) {
      g.globalAlpha = 0.75 * (1 - f.t / f.max);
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

    // --- lazerler
    if (world.lasers.length) {
      g.strokeStyle = '#ffd0c8';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      for (const l of world.lasers) {
        const y = lerp(l.py, l.y, alpha);
        g.moveTo(l.x, y);
        g.lineTo(l.x, y + 12);
      }
      g.stroke();
      g.strokeStyle = 'rgba(255,110,90,0.45)';
      g.lineWidth = 7;
      g.stroke();
    }

    this.drawPaddle(g, world, alpha, fx);
    this.drawBalls(g, world, alpha, t);

    // --- parçacıklar
    g.globalCompositeOperation = 'lighter';
    for (const p of fx.parts) {
      const a = p.life / p.max;
      g.globalAlpha = a;
      g.fillStyle = p.color;
      const sz = p.size * (0.5 + 0.5 * a);
      g.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    for (const ring of fx.rings) {
      const u = ring.t / ring.max;
      const e = 1 - (1 - u) * (1 - u);
      g.globalAlpha = (1 - u) * 0.8;
      g.strokeStyle = ring.color;
      g.lineWidth = 4 * (1 - u) + 1;
      g.beginPath();
      g.arc(ring.x, ring.y, ring.r * e, 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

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
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(20,10,44,0.85)';
      g.strokeText(p.text, px, py);
      g.fillStyle = p.color;
      g.fillText(p.text, px, py);
    }
    g.globalAlpha = 1;

    this.drawChips(g, world);

    if (world.combo >= 3) {
      g.textAlign = 'right';
      g.font = `800 15px ${FONT}`;
      g.fillStyle = '#ffd23f';
      g.fillText(`KOMBO ×${world.combo}`, W - 12, 22);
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
      g.globalAlpha = 0.55 + 0.35 * Math.sin(t * 3.2);
      g.fillStyle = '#f6f0ff';
      g.fillText(text, W / 2, world.paddle.y - 92);
      g.globalAlpha = 1;
    }

    if (fx.banner) {
      const bn = fx.banner;
      const u = bn.t / bn.max;
      const a = u < 0.15 ? u / 0.15 : u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1;
      const rise = (1 - Math.min(u / 0.15, 1)) * 14;
      g.globalAlpha = a;
      g.textAlign = 'center';
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(20,10,44,0.8)';
      g.font = `800 34px ${FONT}`;
      g.strokeText(bn.text, W / 2, H * 0.6 + rise);
      g.fillStyle = '#ffffff';
      g.fillText(bn.text, W / 2, H * 0.6 + rise);
      g.font = `700 18px ${FONT}`;
      g.strokeText(bn.sub, W / 2, H * 0.6 + 32 + rise);
      g.fillStyle = '#ff9cc7';
      g.fillText(bn.sub, W / 2, H * 0.6 + 32 + rise);
      g.globalAlpha = 1;
    }

    if (fx.tint > 0) {
      // Can kaybı: parlak flaş yerine yumuşak kırmızı ton (ışığa duyarlılık için).
      g.fillStyle = `rgba(255,60,90,${0.22 * fx.tint})`;
      g.fillRect(0, 0, W, H);
    }
    g.restore();

    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 1.5;
    g.strokeRect(0.75, 0.75, W - 1.5, H - 1.5);

    // --- sahanın altındaki parmak alanı (dik telefonlarda)
    const fieldH = H * this.s;
    const zone = this.cssH - fieldH;
    if (zone > 34 && view.device === 'touch') {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `600 13px ${FONT}`;
      g.fillStyle = 'rgba(179,166,214,0.55)';
      g.fillText('◂   parmağını burada kaydır   ▸', this.cssW / 2, fieldH + zone / 2);
    }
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
      g.fillStyle = '#ffd0c8';
      g.fillRect(x0 + 5, y0 - 5, 4, 7);
      g.fillRect(-x0 - 9, y0 - 5, 4, 7);
    }
    const grad = g.createLinearGradient(x0, 0, x0 + w, 0);
    grad.addColorStop(0, laser ? '#ff8a7a' : '#ff7eb6');
    grad.addColorStop(1, laser ? '#ff5d8f' : '#b57bff');
    g.fillStyle = grad;
    rr(g, x0, y0, w, p.h, p.h / 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    rr(g, x0 + 7, y0 + 2.5, w - 14, 3.2, 1.6);
    g.fill();
    g.fillStyle = 'rgba(40,16,70,0.25)';
    rr(g, x0 + 5, y0 + p.h - 4.5, w - 10, 2.5, 1.2);
    g.fill();
    if (world.fx.sticky > 0) {
      g.fillStyle = 'rgba(255,220,235,0.95)';
      rr(g, x0 + 6, y0 - 2, w - 12, 4, 2);
      g.fill();
    }
    g.restore();
  }

  drawBalls(g, world, alpha, t) {
    const fire = world.fx.fire > 0;
    const r = BALL.r;
    for (const b of world.balls) {
      const x = lerp(b.px, b.x, alpha);
      const y = lerp(b.py, b.y, alpha);
      let trail = this.trails.get(b);
      if (!trail) {
        trail = [];
        this.trails.set(b, trail);
      }
      if (b.stuck) {
        trail.length = 0;
      } else {
        // Mesafeye göre örnekle: iz uzunluğu ekran yenileme hızından bağımsız kalsın.
        const n0 = trail.length;
        if (n0 === 0 || Math.hypot(x - trail[n0 - 2], y - trail[n0 - 1]) >= 4.5) {
          trail.push(x, y);
          if (trail.length > 20) trail.splice(0, 2);
        }
      }

      g.globalCompositeOperation = 'lighter';
      const n = trail.length / 2;
      g.fillStyle = fire ? '#ff9a3c' : '#c9a6ff';
      for (let i = 0; i < n - 1; i++) {
        const u = (i + 1) / n;
        g.globalAlpha = 0.32 * u;
        g.beginPath();
        g.arc(trail[i * 2], trail[i * 2 + 1], r * (0.35 + 0.6 * u), 0, TAU);
        g.fill();
      }
      const gs = r * (fire ? 6.4 + Math.sin(t * 30) * 0.6 : 5);
      g.globalAlpha = 0.9;
      g.drawImage(fire ? this.fireGlow : this.glow, x - gs / 2, y - gs / 2, gs, gs);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';

      g.fillStyle = fire ? '#fff3d6' : '#ffffff';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.fillStyle = fire ? 'rgba(255,140,40,0.55)' : 'rgba(181,123,255,0.35)';
      g.beginPath();
      g.arc(x + 1.5, y + 2, r * 0.62, 0, TAU);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(x - 2, y - 2.2, r * 0.42, 0, TAU);
      g.fill();
    }
  }

  /** Aktif güçler: sahanın üstünde küçük kapsül + kalan süre çubuğu. */
  drawChips(g, world) {
    let i = 0;
    for (const kind of CHIP_ORDER) {
      const left = world.fx[kind];
      if (left <= 0) continue;
      const cx = 28 + i * 44;
      drawCapsule(g, kind, cx, 20, 0.8);
      const frac = Math.min(left / POWERS[kind].dur, 1);
      g.fillStyle = 'rgba(255,255,255,0.16)';
      rr(g, cx - 16, 34, 32, 3, 1.5);
      g.fill();
      g.fillStyle = left < 3 ? '#ff8a98' : '#ffffff';
      rr(g, cx - 16, 34, Math.max(32 * frac, 3), 3, 1.5);
      g.fill();
      i++;
    }
  }
}
