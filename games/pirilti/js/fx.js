const MAX_PARTS = 280;

// Görsel geri bildirim: parçacıklar, uçan yazılar, halkalar, ekran sarsıntısı.
// Kurallara dokunmaz; hepsi kendiliğinden söner ve dinlenme değerine döner.
export class Fx {
  constructor() {
    this.shakeOn = true;
    this.reset();
  }

  reset() {
    this.parts = [];
    this.popups = [];
    this.rings = [];
    this.flashes = [];
    this.trauma = 0;
    this.t = 0;
    this.paddlePop = 0;
    this.tint = 0;
    this.banner = null;
    this.sweep = null;
  }

  burst(x, y, color, n, speed = 160, life = 0.5, size = 3) {
    for (let i = 0; i < n && this.parts.length < MAX_PARTS; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      const max = life * (0.6 + Math.random() * 0.4);
      this.parts.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        life: max,
        max,
        color,
        size: size * (0.6 + Math.random() * 0.7),
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 16,
      });
    }
  }

  /** color: null = temanın yazı rengi, 'bad' = uyarı rengi, ya da doğrudan bir renk. */
  popup(x, y, text, color = null, size = 14) {
    if (this.popups.length >= 14) this.popups.shift();
    this.popups.push({ x, y, text, color, size, t: 0, max: 0.95, dx: (Math.random() - 0.5) * 18 });
  }

  ring(x, y, color, r = 60) {
    this.rings.push({ x, y, color, r, t: 0, max: 0.42 });
  }

  flash(x, y, w, h) {
    this.flashes.push({ x, y, w, h, t: 0, max: 0.14 });
  }

  /** Sarsıntı "travma" olarak birikir ve kendi kendine söner; çıktı travmanın karesidir. */
  shake(amount) {
    if (this.shakeOn) this.trauma = Math.min(1, this.trauma + amount);
  }

  offset() {
    const s = this.trauma * this.trauma;
    if (s <= 0) return { x: 0, y: 0 };
    const t = this.t;
    return {
      x: 9 * s * (0.6 * Math.sin(t * 31) + 0.4 * Math.sin(t * 67 + 1.3)),
      y: 7 * s * (0.6 * Math.sin(t * 37 + 2) + 0.4 * Math.sin(t * 71)),
    };
  }

  update(dt) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    this.paddlePop = Math.max(0, this.paddlePop - dt * 6);
    this.tint = Math.max(0, this.tint - dt * 2.2);

    const parts = this.parts;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        parts[i] = parts[parts.length - 1];
        parts.pop();
        continue;
      }
      p.vy += 380 * dt;
      p.rot += p.vr * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.age(this.popups, dt);
    this.age(this.rings, dt);
    this.age(this.flashes, dt);
    if (this.sweep) {
      this.sweep.t += dt;
      if (this.sweep.t >= this.sweep.max) this.sweep = null;
    }
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t >= this.banner.max) this.banner = null;
    }
  }

  age(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].t += dt;
      if (list[i].t >= list[i].max) list.splice(i, 1);
    }
  }
}
