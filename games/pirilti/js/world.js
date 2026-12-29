import {
  W, H, COLS, BRICK_W, BRICK_H, CELL_W, CELL_H, GRID_X, GRID_Y,
  PADDLE, BALL, COLORS, BRICK_TYPES, POWERS, START_LIVES, MAX_LIVES, SHIELD_Y, CLEAR_BONUS,
} from './config.js';
import { LEVELS } from './levels.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const POWER_KEYS = Object.keys(POWERS);
const MIN_UY = 0.2; // top bundan daha yatay gidemez (sonsuz yatay sekme olmasın)

function parseCell(ch) {
  if (ch === 'S') return { type: 'silver', color: BRICK_TYPES.silver.color };
  if (ch === 'G') return { type: 'gold', color: BRICK_TYPES.gold.color };
  if (ch === '#') return { type: 'metal', color: BRICK_TYPES.metal.color };
  if (ch === '*') return { type: 'bomb', color: BRICK_TYPES.bomb.color };
  if (COLORS[ch]) return { type: 'normal', color: COLORS[ch] };
  return null;
}

// Oyunun bütün kuralları burada; çizim ve ses bilmez. Olan biteni `events`
// listesine yazar, ana döngü oradan ses/efekt/HUD üretir.
export class World {
  constructor() {
    this.events = [];
    this.score = 0;
    this.lives = START_LIVES;
    this.loadLevel(1);
  }

  emit(type, data) {
    this.events.push(data ? { type, ...data } : { type });
  }

  startRun(level) {
    this.score = 0;
    this.lives = START_LIVES;
    this.loadLevel(level);
  }

  loadLevel(n) {
    const def = LEVELS[n - 1];
    this.level = n;
    this.name = def.name;
    this.grid = [];
    this.bricks = [];
    this.remaining = 0;
    def.rows.forEach((row, r) => {
      const line = new Array(COLS).fill(null);
      for (let c = 0; c < COLS; c++) {
        const cell = parseCell(row[c]);
        if (!cell) continue;
        const hp = BRICK_TYPES[cell.type].hp;
        const brick = {
          c, r,
          x: GRID_X + c * CELL_W,
          y: GRID_Y + r * CELL_H,
          w: BRICK_W,
          h: BRICK_H,
          type: cell.type,
          color: cell.color,
          hp,
          maxHp: hp,
          alive: true,
        };
        line[c] = brick;
        this.bricks.push(brick);
        if (cell.type !== 'metal') this.remaining++;
      }
      this.grid.push(line);
    });
    this.total = this.remaining;
    this.baseSpeed = Math.min(BALL.base + (n - 1) * BALL.perLevel, BALL.maxBase);
    this.speed = this.baseSpeed;
    this.paddle = { x: W / 2, px: W / 2, y: PADDLE.y, w: PADDLE.w, h: PADDLE.h };
    this.balls = [];
    this.drops = [];
    this.lasers = [];
    this.blasts = [];
    this.fx = { wide: 0, narrow: 0, fire: 0, laser: 0, sticky: 0, slow: 0, fast: 0 };
    this.shield = false;
    this.combo = 0;
    this.sinceDrop = 5;
    this.stall = 0;
    this.dry = 0; // son tuğla hasarından beri geçen süre
    this.laserT = 0;
    this.time = 0;
    this.cleared = false;
    this.over = false;
    this.dirty = true; // tuğla katmanı yeniden çizilsin
    this.spawnBall();
    this.emit('level', { level: n, name: def.name });
  }

  spawnBall() {
    const p = this.paddle;
    const y = p.y - BALL.r - 0.5;
    this.balls.push({ x: p.x, y, px: p.x, py: y, vx: 0, vy: 0, stuck: true, off: 0, held: 0 });
    this.serving = true;
  }

  currentSpeed() {
    let s = this.speed;
    if (this.fx.slow > 0) s *= 0.7;
    if (this.fx.fast > 0) s *= 1.22;
    return Math.min(s, BALL.hardMax);
  }

  releaseBall(b) {
    const half = this.paddle.w / 2;
    let ang = clamp(b.off / half, -1, 1) * (Math.PI / 3);
    if (Math.abs(ang) < 0.12) ang = (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.2);
    const sp = this.currentSpeed();
    b.stuck = false;
    b.held = 0;
    b.vx = sp * Math.sin(ang);
    b.vy = -sp * Math.cos(ang);
  }

  /** Rakete yapışık topları fırlatır. Fırlatılan top varsa true. */
  launch() {
    if (this.cleared || this.over) return false;
    let any = false;
    for (const b of this.balls) {
      if (!b.stuck) continue;
      this.releaseBall(b);
      any = true;
    }
    if (any) {
      this.serving = false;
      this.stall = 0;
      this.emit('launch');
    }
    return any;
  }

  step(dt, input) {
    if (this.cleared || this.over) return;
    this.time += dt;
    const p = this.paddle;
    const r = BALL.r;

    // --- raket
    p.px = p.x;
    if (input.mode === 'keys') {
      p.x += input.axis * PADDLE.keySpeed * dt;
    } else {
      const max = PADDLE.pointerSpeed * dt;
      p.x += clamp(input.pointerX - p.x, -max, max);
    }
    const targetW = this.fx.wide > 0 ? PADDLE.wide : this.fx.narrow > 0 ? PADDLE.narrow : PADDLE.w;
    p.w += (targetW - p.w) * Math.min(1, dt * 14);
    if (Math.abs(targetW - p.w) < 0.05) p.w = targetW;
    p.x = clamp(p.x, p.w / 2, W - p.w / 2);

    // --- süreli güçler
    for (const kind in this.fx) {
      if (this.fx[kind] <= 0) continue;
      this.fx[kind] -= dt;
      if (this.fx[kind] <= 0) {
        this.fx[kind] = 0;
        this.emit('fxend', { kind });
        if (kind === 'sticky' && !this.serving) this.launch();
      }
    }

    // --- lazer
    if (this.fx.laser > 0 && !this.serving) {
      this.laserT -= dt;
      if (this.laserT <= 0) {
        this.laserT = 0.34;
        const y = p.y - 2;
        this.lasers.push({ x: p.x - p.w / 2 + 7, y, py: y }, { x: p.x + p.w / 2 - 7, y, py: y });
        this.emit('laser');
      }
    }
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.py = l.y;
      l.y -= 760 * dt;
      const hit = this.brickAt(l.x, l.y);
      if (hit) {
        this.emit('spark', { x: l.x, y: hit.y + hit.h });
        this.hitBrick(hit, 1);
        this.lasers.splice(i, 1);
      } else if (l.y < -10) {
        this.lasers.splice(i, 1);
      }
    }

    // --- toplar
    const sp = this.currentSpeed();
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.px = b.x;
      b.py = b.y;
      if (b.stuck) {
        const lim = Math.max(p.w / 2 - 4, 0);
        b.off = clamp(b.off, -lim, lim);
        b.x = clamp(p.x + b.off, r, W - r);
        b.y = p.y - r - 0.5;
        b.px = b.x;
        b.py = b.y;
        if (!this.serving) {
          b.held += dt;
          if (b.held > 2.5) {
            this.releaseBall(b);
            this.emit('launch');
          }
        }
        continue;
      }

      // Hızı hedefe sabitle, fazla yatay açıyı dikleştir.
      let len = Math.hypot(b.vx, b.vy);
      if (len < 1e-6) {
        b.vx = 0;
        b.vy = -1;
        len = 1;
      }
      let ux = b.vx / len;
      let uy = b.vy / len;
      if (Math.abs(uy) < MIN_UY) {
        uy = uy < 0 ? -MIN_UY : MIN_UY;
        ux = (ux < 0 ? -1 : 1) * Math.sqrt(1 - MIN_UY * MIN_UY);
      }
      b.vx = ux * sp;
      b.vy = uy * sp;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.x < r) {
        b.x = r;
        b.vx = Math.abs(b.vx);
        this.emit('wall');
      } else if (b.x > W - r) {
        b.x = W - r;
        b.vx = -Math.abs(b.vx);
        this.emit('wall');
      }
      if (b.y < r) {
        b.y = r;
        b.vy = Math.abs(b.vy);
        this.emit('wall');
      }

      this.collideBricks(b);
      this.collidePaddle(b);

      if (this.shield && b.vy > 0 && b.y + r >= SHIELD_Y) {
        b.y = SHIELD_Y - r;
        b.vy = -Math.abs(b.vy);
        this.shield = false;
        this.emit('shield', { x: b.x, y: SHIELD_Y });
      }
      if (b.y - r > H + 12) this.balls.splice(i, 1);
    }

    // --- düşen güçler
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.py = d.y;
      d.y += d.vy * dt;
      d.t += dt;
      if (d.y + 11 >= p.y && d.y - 11 <= p.y + p.h && Math.abs(d.x - p.x) <= p.w / 2 + 20) {
        this.drops.splice(i, 1);
        this.applyPower(d.kind, d.x, p.y);
      } else if (d.y > H + 30) {
        this.drops.splice(i, 1);
      }
    }

    // --- bomba zinciri
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const bl = this.blasts[i];
      bl.t -= dt;
      if (bl.t <= 0) {
        this.blasts.splice(i, 1);
        this.explode(bl.c, bl.r);
      }
    }

    if (this.remaining <= 0) {
      for (const bl of this.blasts) this.emit('boom', this.cellCenter(bl.c, bl.r));
      this.blasts.length = 0;
      this.cleared = true;
      this.score += CLEAR_BONUS;
      this.emit('clear');
      return;
    }

    if (this.balls.length === 0) {
      this.loseLife();
      return;
    }

    // --- takılma koruması: top uzun süre hiçbir şey kırmadan dolaşırsa açısını oynat
    if (!this.serving) {
      this.dry += dt;
      this.stall += dt;
      if (this.stall > 9) {
        this.stall = 4;
        for (const b of this.balls) {
          if (b.stuck) continue;
          const a = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.25);
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          const vx = b.vx * cos - b.vy * sin;
          b.vy = b.vx * sin + b.vy * cos;
          b.vx = vx;
        }
      }
    }
  }

  cellCenter(c, r) {
    return { x: GRID_X + c * CELL_W + BRICK_W / 2, y: GRID_Y + r * CELL_H + BRICK_H / 2 };
  }

  brickAt(x, y) {
    const c = Math.floor((x - GRID_X) / CELL_W);
    const r = Math.floor((y - GRID_Y) / CELL_H);
    const row = this.grid[r];
    const br = row && row[c];
    return br && br.alive && x <= br.x + br.w && y <= br.y + br.h ? br : null;
  }

  collideBricks(b) {
    const r = BALL.r;
    const c0 = Math.max(Math.floor((b.x - r - GRID_X) / CELL_W), 0);
    const c1 = Math.min(Math.floor((b.x + r - GRID_X) / CELL_W), COLS - 1);
    const r0 = Math.max(Math.floor((b.y - r - GRID_Y) / CELL_H), 0);
    const r1 = Math.min(Math.floor((b.y + r - GRID_Y) / CELL_H), this.grid.length - 1);
    let best = null;
    let bestD = r * r;
    let bdx = 0;
    let bdy = 0;
    let bnx = 0;
    let bny = 0;
    for (let rr = r0; rr <= r1; rr++) {
      const row = this.grid[rr];
      for (let cc = c0; cc <= c1; cc++) {
        const br = row[cc];
        if (!br || !br.alive) continue;
        const nx = clamp(b.x, br.x, br.x + br.w);
        const ny = clamp(b.y, br.y, br.y + br.h);
        const dx = b.x - nx;
        const dy = b.y - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) {
          best = br;
          bestD = d2;
          bdx = dx;
          bdy = dy;
          bnx = nx;
          bny = ny;
        }
      }
    }
    if (!best) return;

    const pierce = this.fx.fire > 0 && best.type !== 'metal';
    if (!pierce) {
      // Hızı çevirmek yerine tuğladan uzağa yönlendir: aynı tuğlaya iki kez çarpıp
      // içinden geçme hatası olmaz.
      if (bestD > 1e-6) {
        let alongX = Math.abs(bdx) > Math.abs(bdy);
        if (alongX) {
          const s = bdx < 0 ? -1 : 1;
          const nx = bnx + s * r;
          // Tuğla ile duvar arasında topa yer yoksa yana değil dikey sektir.
          if (nx < r || nx > W - r) {
            alongX = false;
          } else {
            b.vx = s * Math.abs(b.vx);
            b.x = nx;
          }
        }
        if (!alongX) {
          const s = bdy !== 0 ? (bdy < 0 ? -1 : 1) : b.vy > 0 ? -1 : 1;
          b.vy = s * Math.abs(b.vy);
          b.y = (s < 0 ? best.y : best.y + best.h) + s * r;
        }
      } else if (b.py <= best.y || b.py >= best.y + best.h) {
        const above = b.py <= best.y;
        b.vy = (above ? -1 : 1) * Math.abs(b.vy);
        b.y = above ? best.y - r : best.y + best.h + r;
      } else {
        const left = b.px <= best.x;
        b.vx = (left ? -1 : 1) * Math.abs(b.vx);
        b.x = clamp(left ? best.x - r : best.x + best.w + r, r, W - r);
      }
    }
    this.hitBrick(best, pierce ? 99 : 1);
  }

  collidePaddle(b) {
    if (b.vy <= 0) return;
    const p = this.paddle;
    const r = BALL.r;
    const bottom = b.y + r;
    // Top raketin üst yüzüne yukarıdan geldiyse sektir; yandan/alttan geçtiyse kaçmıştır.
    if (bottom < p.y || b.py + r > p.y + 8) return;
    if (Math.abs(b.x - p.x) > p.w / 2 + r * 0.8) return;

    const rel = clamp((b.x - p.x) / (p.w / 2), -1, 1);
    let ang = rel * (Math.PI / 3); // vuruş noktası açıyı belirler: kenar = 60 derece
    if (this.dry > (this.remaining <= 5 ? 5 : 7)) {
      // Gizli yardım: top uzun süredir hiçbir şey kıramadıysa (genelde son birkaç tuğla),
      // oyuncunun verdiği açıya en yakın "bir tuğlaya ulaşan" açıyı seç.
      const better = this.findAim(b.x, p.y - r, ang);
      if (better != null) ang = better;
    }
    if (Math.abs(ang) < 0.08) ang = ang < 0 ? -0.08 : 0.08;
    const sp = Math.hypot(b.vx, b.vy);
    b.vx = sp * Math.sin(ang);
    b.vy = -sp * Math.cos(ang);
    b.y = p.y - r - 0.01;
    this.combo = 0;
    this.stall = 0;
    if (this.fx.sticky > 0) {
      b.stuck = true;
      b.off = b.x - p.x;
      b.held = 0;
      this.emit('catch');
    } else {
      this.emit('paddle', { x: b.x });
    }
  }

  /** Raketten çıkıp (duvar sekmeleri dahil) kırılabilir bir tuğlaya ulaşan, `prefer`e en yakın açı. */
  findAim(x, y, prefer) {
    const span = Math.PI / 3;
    let best = null;
    let bestDiff = Infinity;
    for (let i = 0; i <= 40; i++) {
      const a = -span + (i / 40) * span * 2;
      const diff = Math.abs(a - prefer);
      if (diff < bestDiff && this.rayReachesBrick(x, y, a)) {
        best = a;
        bestDiff = diff;
      }
    }
    return best;
  }

  rayReachesBrick(x, y, ang) {
    const r = BALL.r;
    const startY = y;
    let dx = Math.sin(ang) * 5;
    let dy = -Math.cos(ang) * 5;
    for (let i = 0; i < 500; i++) {
      x += dx;
      y += dy;
      if (x < r) {
        x = 2 * r - x;
        dx = -dx;
      } else if (x > W - r) {
        x = 2 * (W - r) - x;
        dx = -dx;
      }
      if (y < r) {
        y = 2 * r - y;
        dy = -dy;
      }
      if (y > startY) return false;
      // Topun genişliği kadar üç noktadan bak: dar aralıktan geçemeyeceği yolu seçmesin.
      const ox = (dy / 5) * 6;
      const oy = (-dx / 5) * 6;
      const hits = [this.brickAt(x, y), this.brickAt(x + ox, y + oy), this.brickAt(x - ox, y - oy)];
      let any = false;
      for (const h of hits) {
        if (!h) continue;
        if (h.type === 'metal') return false;
        any = true;
      }
      if (any) return true;
    }
    return false;
  }

  hitBrick(br, dmg) {
    const cx = br.x + br.w / 2;
    const cy = br.y + br.h / 2;
    if (br.type === 'metal') {
      this.emit('metal', { x: cx, y: cy, bx: br.x, by: br.y });
      return;
    }
    this.stall = 0;
    this.dry = 0;
    br.hp -= dmg;
    if (br.hp > 0) {
      this.score += 5;
      this.dirty = true;
      this.emit('crack', { x: cx, y: cy, bx: br.x, by: br.y });
      return;
    }
    this.destroyBrick(br);
  }

  destroyBrick(br) {
    br.alive = false;
    br.hp = 0;
    this.grid[br.r][br.c] = null;
    this.remaining--;
    this.dirty = true;
    this.stall = 0;
    this.dry = 0;
    this.combo++;
    const mult = Math.min(1 + (this.combo - 1) * 0.1, 3);
    const pts = Math.round((BRICK_TYPES[br.type].points * mult) / 5) * 5;
    this.score += pts;
    this.speed = Math.min(this.speed + BALL.ramp, this.baseSpeed * BALL.maxMul);
    const x = br.x + br.w / 2;
    const y = br.y + br.h / 2;
    this.emit('break', { x, y, color: br.type === 'bomb' ? '#ffb347' : br.color, kind: br.type, combo: this.combo, pts });
    if (br.type === 'bomb') this.blasts.push({ c: br.c, r: br.r, t: 0.07 });
    else this.maybeDrop(x, y);
  }

  explode(c, r) {
    this.emit('boom', this.cellCenter(c, r));
    for (let dr = -1; dr <= 1; dr++) {
      const row = this.grid[r + dr];
      if (!row) continue;
      for (let dc = -1; dc <= 1; dc++) {
        const n = row[c + dc];
        if (n && n.alive && n.type !== 'metal') this.destroyBrick(n);
      }
    }
  }

  maybeDrop(x, y) {
    this.sinceDrop++;
    if (this.drops.length >= 3) return;
    // Uzun süre güç düşmediyse şansı yükselt: kuru geçen bölüm olmasın.
    const chance = this.sinceDrop >= 9 ? 0.6 : 0.17;
    if (Math.random() >= chance) return;
    this.sinceDrop = 0;
    const kind = this.pickPower();
    this.drops.push({ x: clamp(x, 24, W - 24), y, py: y, vy: 150, kind, t: 0 });
    this.emit('drop', { kind });
  }

  pickPower() {
    const pool = [];
    let total = 0;
    for (const k of POWER_KEYS) {
      const spec = POWERS[k];
      if (spec.minLevel > this.level) continue;
      if (k === 'shield' && this.shield) continue;
      if (k === 'life' && this.lives >= MAX_LIVES) continue;
      if (k === 'multi' && this.balls.length >= 6) continue;
      pool.push(k);
      total += spec.weight;
    }
    let roll = Math.random() * total;
    for (const k of pool) {
      roll -= POWERS[k].weight;
      if (roll <= 0) return k;
    }
    return pool[0];
  }

  applyPower(kind, x, y) {
    const spec = POWERS[kind];
    switch (kind) {
      case 'wide':
        this.fx.wide = spec.dur;
        this.fx.narrow = 0;
        break;
      case 'narrow':
        this.fx.narrow = spec.dur;
        this.fx.wide = 0;
        break;
      case 'slow':
        this.fx.slow = spec.dur;
        this.fx.fast = 0;
        break;
      case 'fast':
        this.fx.fast = spec.dur;
        this.fx.slow = 0;
        break;
      case 'fire':
      case 'laser':
      case 'sticky':
        this.fx[kind] = spec.dur;
        break;
      case 'shield':
        this.shield = true;
        break;
      case 'life':
        this.lives = Math.min(this.lives + 1, MAX_LIVES);
        break;
      case 'multi':
        this.multiBall();
        break;
      default:
        break;
    }
    if (spec.good) this.score += 50;
    this.emit('power', { kind, x, y });
  }

  multiBall() {
    for (const b of this.balls.slice()) {
      for (const sgn of [-1, 1]) {
        if (this.balls.length >= BALL.max) return;
        if (b.stuck) {
          this.balls.push({ ...b, off: b.off + sgn * 16, held: 0 });
        } else {
          const cos = Math.cos(sgn * 0.42);
          const sin = Math.sin(sgn * 0.42);
          this.balls.push({ ...b, vx: b.vx * cos - b.vy * sin, vy: b.vx * sin + b.vy * cos });
        }
      }
    }
  }

  loseLife() {
    this.lives--;
    for (const kind in this.fx) this.fx[kind] = 0;
    this.drops.length = 0;
    this.lasers.length = 0;
    this.combo = 0;
    this.speed = this.baseSpeed + (this.speed - this.baseSpeed) * 0.4;
    this.emit('lose', { lives: this.lives });
    if (this.lives <= 0) {
      this.over = true;
      this.emit('gameover');
      return;
    }
    this.spawnBall();
  }
}
