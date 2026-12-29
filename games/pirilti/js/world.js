import {
  W, H, COLS, BRICK_W, BRICK_H, CELL_W, CELL_H, GRID_X, GRID_Y,
  PADDLE, BALL, COLORS, POINTS, STONE_COLOR, BOMB_COLOR, POWERS, START_LIVES, MAX_LIVES, SHIELD_Y, CLEAR_BONUS,
  IVY_CHARGES, IVY_MAX, BEE_COUNT, WEED_COUNT, STONE_COUNT, WEED_COLOR, BAD_GAP, WIND_PUSH, THORN_STUN,
} from './config.js';
import { makeLevel } from './gen.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const POWER_KEYS = Object.keys(POWERS);
const MIN_UY = 0.2; // top bundan daha yatay gidemez (sonsuz yatay sekme olmasın)
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Top bu tuğlayı kıramaz: taş ya da geçici olarak taşlaşmış. */
const solid = (br) => br.type === 'metal' || br.stone === true;

// Üreticinin hücresini oyun tuğlasına çevirir. Çok vuruşlu tuğla rengini korur
// (papatyanın sarı göbeği sarı kalır); dayanıklılığı çizimde ayrıca gösterilir.
function brickSpec(cell) {
  if (cell.t === 'm') return { type: 'metal', color: STONE_COLOR, hp: Infinity, points: 0 };
  if (cell.t === 'b') return { type: 'bomb', color: BOMB_COLOR, hp: 1, points: POINTS.bomb };
  const type = cell.hp >= 3 ? 'gold' : cell.hp === 2 ? 'silver' : 'normal';
  return { type, color: COLORS[cell.k], hp: cell.hp, points: POINTS[cell.hp] };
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
    const def = makeLevel(n);
    this.level = n;
    this.name = def.name;
    this.garden = def.garden;
    this.grid = [];
    this.bricks = [];
    this.remaining = 0;
    def.cells.forEach((row, r) => {
      const line = new Array(COLS).fill(null);
      for (let c = 0; c < COLS; c++) {
        if (!row[c]) continue;
        const spec = brickSpec(row[c]);
        const brick = {
          c, r,
          x: GRID_X + c * CELL_W,
          y: GRID_Y + r * CELL_H,
          w: BRICK_W,
          h: BRICK_H,
          type: spec.type,
          color: spec.color,
          points: spec.points,
          hp: spec.hp,
          maxHp: spec.hp,
          alive: true,
        };
        line[c] = brick;
        this.bricks.push(brick);
        if (spec.type !== 'metal') this.remaining++;
      }
      this.grid.push(line);
    });
    this.total = this.remaining;
    this.lost = 0; // bu bölümde kaçan can (çiçek puanı için)
    // İlk bahçede hız bölüm bölüm artar; sonrakilerde her bahçe biraz yavaş başlar.
    this.baseSpeed = n <= 10
      ? Math.min(BALL.base + (n - 1) * BALL.perLevel, BALL.maxBase)
      : BALL.maxBase - 40 + def.pos * 4;
    this.speed = this.baseSpeed;
    this.paddle = { x: W / 2, px: W / 2, y: PADDLE.y, w: PADDLE.w, h: PADDLE.h };
    this.balls = [];
    this.drops = [];
    this.lasers = [];
    this.blasts = [];
    this.pellets = []; // tohumlar ve yağmur damlaları
    this.bees = [];
    this.queue = []; // gecikmeli tuğla hasarları (sarmaşık, gökkuşağı)
    this.fx = {
      wide: 0, narrow: 0, fire: 0, laser: 0, sticky: 0, slow: 0, fast: 0,
      big: 0, seeds: 0, rain: 0, moth: 0, worm: 0, stone: 0, wind: 0, thorn: 0, crow: 0,
    };
    this.windDir = 1;
    this.stun = 0; // raketin dikenden dolayı kıpırdayamadığı süre
    this.crow = null;
    this.badGap = 12; // son zararlı güçten beri geçen süre (bölüm başında biraz nefes)
    this.ivy = 0; // kalan sarmaşık vuruşu
    this.rad = BALL.r; // topun o anki yarıçapı (Balkabağı büyütür)
    this.cloud = { x: W / 2, px: W / 2 };
    this.rainT = 0;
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
    const y = p.y - this.rad - 0.5;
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
    const targetR = this.fx.big > 0 ? BALL.big : BALL.r;
    this.rad += (targetR - this.rad) * Math.min(1, dt * 10);
    if (Math.abs(targetR - this.rad) < 0.05) this.rad = targetR;
    const r = this.rad;

    // --- raket
    p.px = p.x;
    this.badGap += dt;
    if (this.stun > 0) {
      this.stun -= dt;
    } else if (input.mode === 'keys') {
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
        if (kind === 'stone') this.clearStone();
      }
    }

    this.stepExtras(dt);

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

      if (b.dive > 0) {
        // Solucan toprağın altında: süre dolunca başka bir yerden yukarı çıkar.
        b.dive -= dt;
        if (b.dive <= 0) {
          const a = (Math.random() - 0.5) * 1.1;
          b.dive = 0;
          b.x = b.diveX;
          b.y = H + r;
          b.px = b.x;
          b.py = b.y;
          b.vx = sp * Math.sin(a);
          b.vy = -sp * Math.cos(a);
          this.emit('dig', { x: b.x, out: true });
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
      if (this.fx.wind > 0) {
        // Rüzgâr: hız sabit kalır, yön yavaş yavaş yana kayar.
        b.vx += this.windDir * WIND_PUSH * dt;
        len = Math.hypot(b.vx, b.vy);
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

      const worm = this.fx.worm > 0;
      if (this.shield && !worm && b.vy > 0 && b.y + r >= SHIELD_Y) {
        b.y = SHIELD_Y - r;
        b.vy = -Math.abs(b.vy);
        this.shield = false;
        this.emit('shield', { x: b.x, y: SHIELD_Y });
      }
      if (worm && b.y > H + r) {
        // Solucan düşmez: toprağa dalar.
        b.dive = 0.6;
        b.diveX = this.digSpot(b.x);
        b.px = b.x;
        b.py = b.y;
        this.emit('dig', { x: clamp(b.x, 12, W - 12), out: false });
      } else if (b.y - r > H + 12) {
        this.balls.splice(i, 1);
      }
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
          if (b.stuck || b.dive > 0) continue;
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
    const r = this.rad;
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
    if (!best) {
      b.ghost = false;
      return;
    }
    // Kelebek Topu: yukarı çıkarken tuğlaların içinden geçer, inerken vurur. Güç top
    // bir tuğlanın içindeyken biterse, top o tuğla dizisinden çıkana kadar geçmeye devam eder.
    if (b.vy < 0 && (this.fx.moth > 0 || b.ghost)) {
      b.ghost = true;
      return;
    }
    b.ghost = false;

    const hard = solid(best);
    const pierce = (this.fx.fire > 0 || this.fx.worm > 0) && !hard;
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
    if (hard) return;
    if (this.fx.big > 0) this.splash(best);
    if (this.ivy > 0 && best.type !== 'bomb') this.spreadIvy(best);
    if (this.fx.seeds > 0) this.spawnSeeds(b);
  }

  collidePaddle(b) {
    if (b.vy <= 0) return;
    const p = this.paddle;
    const r = this.rad;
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
        if (solid(h)) return false;
        any = true;
      }
      if (any) return true;
    }
    return false;
  }

  hitBrick(br, dmg) {
    const cx = br.x + br.w / 2;
    const cy = br.y + br.h / 2;
    if (solid(br)) {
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
    const pts = Math.round((br.points * mult) / 5) * 5;
    this.score += pts;
    this.speed = Math.min(this.speed + BALL.ramp, this.baseSpeed * BALL.maxMul);
    const x = br.x + br.w / 2;
    const y = br.y + br.h / 2;
    this.emit('break', { x, y, color: br.type === 'bomb' ? '#ff9248' : br.color, kind: br.type, combo: this.combo, pts });
    if (br.type === 'bomb') this.blasts.push({ c: br.c, r: br.r, t: 0.07 });
    else this.maybeDrop(x, y);
    if (this.fx.thorn > 0 && Math.random() < 0.3 && this.pellets.filter((s) => s.kind === 'thorn').length < 4) {
      this.pellets.push({ kind: 'thorn', x, y, px: x, py: y, vx: 0, vy: 230, life: 9 });
    }
  }

  explode(c, r) {
    this.emit('boom', this.cellCenter(c, r));
    for (let dr = -1; dr <= 1; dr++) {
      const row = this.grid[r + dr];
      if (!row) continue;
      for (let dc = -1; dc <= 1; dc++) {
        const n = row[c + dc];
        if (n && n.alive && !solid(n)) this.destroyBrick(n);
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
    if (!POWERS[kind].good) this.badGap = 0;
    this.drops.push({ x: clamp(x, 24, W - 24), y, py: y, vy: 150, kind, t: 0 });
    this.emit('drop', { kind });
  }

  pickPower() {
    const pool = [];
    let total = 0;
    const f = this.fx;
    const badOk = this.badGap >= BAD_GAP
      && !(f.narrow > 0 || f.fast > 0 || f.stone > 0 || f.wind > 0 || f.thorn > 0 || f.crow > 0)
      && this.drops.every((d) => POWERS[d.kind].good);
    for (const k of POWER_KEYS) {
      const spec = POWERS[k];
      if (spec.minLevel > this.level) continue;
      if (!spec.good && !badOk) continue;
      if (k === 'shield' && this.shield) continue;
      if (k === 'life' && this.lives >= MAX_LIVES) continue;
      if (k === 'multi' && this.balls.length >= 6) continue;
      if (k === 'worm' && this.fx.worm > 0) continue;
      if (k === 'ivy' && this.ivy > 0) continue;
      if (k === 'weed' && this.total - this.remaining < 8) continue; // geri bitecek tuğla olsun
      if (k === 'stone' && (this.fx.stone > 0 || this.remaining < 12)) continue;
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
      case 'big':
      case 'seeds':
      case 'rain':
      case 'moth':
      case 'worm':
      case 'thorn':
        this.fx[kind] = spec.dur;
        break;
      case 'wind':
        this.fx.wind = spec.dur;
        this.windDir = Math.random() < 0.5 ? -1 : 1;
        break;
      case 'crow':
        this.fx.crow = spec.dur;
        if (!this.crow) {
          const side = Math.random() < 0.5 ? -1 : 1;
          this.crow = { x: W / 2 - side * (W / 2 + 40), y: 170, px: 0, py: 170, face: side };
          this.crow.px = this.crow.x;
        }
        break;
      case 'ivy':
        this.ivy = IVY_CHARGES;
        break;
      case 'bees':
        this.spawnBees(x, y);
        break;
      case 'rainbow':
        this.rainbow();
        break;
      case 'weed':
        this.growWeeds();
        break;
      case 'stone':
        this.petrify();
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

  // ---------- bahçe güçleri ----------

  /** Tohumlar, yağmur, arılar ve gecikmeli hasarlar: toplardan bağımsız ilerleyenler. */
  stepExtras(dt) {
    // --- yağmur bulutu
    this.cloud.px = this.cloud.x;
    if (this.fx.rain > 0) {
      this.cloud.x = W / 2 + Math.sin(this.time * 1.1) * 185;
      if (!this.serving) {
        this.rainT -= dt;
        if (this.rainT <= 0) {
          this.rainT = 0.2;
          const x = clamp(this.cloud.x + (Math.random() - 0.5) * 52, 6, W - 6);
          this.pellets.push({ kind: 'drop', x, y: 46, px: x, py: 46, vx: 0, vy: 440, life: 9 });
        }
      }
    }

    // --- tohumlar ve damlalar: ilk değdiği tuğlaya bir vuruş
    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const s = this.pellets[i];
      s.px = s.x;
      s.py = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.kind === 'thorn') {
        // Diken tuğlalara takılmaz; rakete değerse raketi kısa süre kilitler.
        const p = this.paddle;
        if (s.y >= p.y - 5 && s.y <= p.y + p.h + 5 && Math.abs(s.x - p.x) <= p.w / 2 + 7) {
          this.stun = THORN_STUN;
          this.emit('stun', { x: s.x, y: p.y });
          this.pellets.splice(i, 1);
        } else if (s.y > H + 12) {
          this.pellets.splice(i, 1);
        }
        continue;
      }
      if (s.x < 3) {
        s.x = 3;
        s.vx = Math.abs(s.vx);
      } else if (s.x > W - 3) {
        s.x = W - 3;
        s.vx = -Math.abs(s.vx);
      }
      if (s.y < 3) {
        s.y = 3;
        s.vy = Math.abs(s.vy);
      }
      const hit = this.brickAt(s.x, s.y);
      if (hit) {
        this.emit('spark', { x: s.x, y: s.y, color: s.kind === 'seed' ? '#d9a066' : '#bfeeff' });
        this.hitBrick(hit, 1);
        this.pellets.splice(i, 1);
      } else if (s.life <= 0 || s.y > H + 10) {
        this.pellets.splice(i, 1);
      }
    }

    // --- arılar: her biri bir tuğla seçer, gidip bir kez vurur
    for (let i = this.bees.length - 1; i >= 0; i--) {
      const bee = this.bees[i];
      bee.px = bee.x;
      bee.py = bee.y;
      bee.life -= dt;
      bee.ph += dt * 9;
      if (bee.life > 0 && (!bee.target || !bee.target.alive || bee.target.stone)) bee.target = this.beeTarget(bee);
      if (bee.life <= 0 || !bee.target) {
        // İş kalmadı: yukarı uçup gider.
        bee.target = null;
        bee.vy -= 700 * dt;
        bee.x += bee.vx * dt;
        bee.y += bee.vy * dt;
        if (bee.y < -20 || bee.life < -3) this.bees.splice(i, 1);
        continue;
      }
      const t = bee.target;
      const dx = t.x + t.w / 2 - bee.x;
      const dy = t.y + t.h / 2 - bee.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 10) {
        this.emit('sting', { x: bee.x, y: bee.y });
        this.hitBrick(t, 1);
        this.bees.splice(i, 1);
        continue;
      }
      // Hedefe yaklaşınca yavaşla: etrafında dönüp durmasın.
      const speed = Math.min(280, 70 + d * 5);
      const wob = Math.sin(bee.ph) * 60 * Math.min(1, d / 70);
      const k = Math.min(1, dt * 9);
      bee.vx += ((dx / d) * speed - (dy / d) * wob - bee.vx) * k;
      bee.vy += ((dy / d) * speed + (dx / d) * wob - bee.vy) * k;
      bee.x += bee.vx * dt;
      bee.y += bee.vy * dt;
    }

    // --- karga: düşmekte olan iyi güçleri kapar (rakete çok yaklaşmış olanlara yetişemez)
    const cr = this.crow;
    if (cr) {
      cr.px = cr.x;
      cr.py = cr.y;
      let tx;
      let ty;
      let speed;
      if (this.fx.crow <= 0) {
        tx = cr.x + cr.face * 300;
        ty = -90;
        speed = 430;
      } else {
        let tgt = null;
        let bd = Infinity;
        for (const d of this.drops) {
          if (!POWERS[d.kind].good || d.y > 560) continue;
          const dd = (d.x - cr.x) ** 2 + (d.y - cr.y) ** 2;
          if (dd < bd) {
            bd = dd;
            tgt = d;
          }
        }
        if (tgt && bd < 18 * 18) {
          this.drops.splice(this.drops.indexOf(tgt), 1);
          this.emit('snatch', { x: tgt.x, y: tgt.y, kind: tgt.kind });
          tgt = null;
        }
        if (tgt) {
          tx = tgt.x;
          ty = tgt.y;
          speed = 520;
        } else {
          tx = W / 2 + Math.sin(this.time * 0.9) * 160;
          ty = 232 + Math.sin(this.time * 2.1) * 26;
          speed = 190;
        }
      }
      const dx = tx - cr.x;
      const dy = ty - cr.y;
      const d = Math.hypot(dx, dy) || 1;
      const go = Math.min(d, speed * dt);
      cr.x += (dx / d) * go;
      cr.y += (dy / d) * go;
      if (Math.abs(dx) > 3) cr.face = dx < 0 ? -1 : 1;
      if (cr.y < -60) this.crow = null;
    }

    // --- sırası gelen gecikmeli hasarlar
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      q.t -= dt;
      if (q.t > 0) continue;
      this.queue.splice(i, 1);
      const br = q.br;
      if (!br.alive || solid(br)) continue;
      this.emit('zap', { kind: q.kind, x: br.x + br.w / 2, y: br.y + br.h / 2, bx: br.x, by: br.y });
      this.hitBrick(br, q.dmg);
    }
  }

  /** Solucanın topraktan çıkacağı yer: üstünde kırılacak tuğla olan bir sütun. */
  digSpot(fromX) {
    const cols = [];
    for (const br of this.bricks) if (br.alive && !solid(br)) cols.push(br.x + br.w / 2);
    for (let tries = 0; tries < 6 && cols.length; tries++) {
      const x = cols[Math.floor(Math.random() * cols.length)];
      if (Math.abs(x - fromX) > 50) return x;
    }
    return 40 + Math.random() * (W - 80);
  }

  /** Balkabağı: vurulan tuğlanın dört komşusu da bir vuruş alır. */
  splash(br) {
    let any = false;
    for (const [dc, dr] of NEAR) {
      const row = this.grid[br.r + dr];
      const n = row && row[br.c + dc];
      if (!n || !n.alive || solid(n)) continue;
      this.hitBrick(n, 1);
      any = true;
    }
    if (any) this.emit('thump', { x: br.x + br.w / 2, y: br.y + br.h / 2 });
  }

  /** Sarmaşık: vurulan tuğlaya bitişik, aynı renkteki tuğlalar sırayla kırılır. */
  spreadIvy(origin) {
    const seen = new Set([origin.r * COLS + origin.c]);
    let frontier = [[origin.c, origin.r]];
    let found = 0;
    for (let depth = 1; frontier.length && found < IVY_MAX; depth++) {
      const next = [];
      for (const [c, r] of frontier) {
        for (const [dc, dr] of NEAR) {
          const row = this.grid[r + dr];
          const n = row && row[c + dc];
          if (!n || !n.alive || solid(n) || n.type === 'bomb' || n.color !== origin.color) continue;
          const key = n.r * COLS + n.c;
          if (seen.has(key) || found >= IVY_MAX) continue;
          seen.add(key);
          found++;
          next.push([n.c, n.r]);
          this.queue.push({ t: depth * 0.06, br: n, dmg: 99, kind: 'ivy' });
        }
      }
      frontier = next;
    }
    if (!found) return; // yayılacak yer yoksa vuruş harcanmaz
    this.ivy--;
    this.emit('ivy', { x: origin.x + origin.w / 2, y: origin.y + origin.h / 2, left: this.ivy });
  }

  /** Tohum Topu: top bir tuğlaya vurunca iki küçük tohum saçılır. */
  spawnSeeds(b) {
    for (let i = 0; i < 2 && this.pellets.length < 40; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.8;
      this.pellets.push({
        kind: 'seed',
        x: b.x, y: b.y, px: b.x, py: b.y,
        vx: Math.cos(a) * 320,
        vy: Math.sin(a) * 320,
        life: 1.1,
      });
    }
  }

  spawnBees(x, y) {
    for (let i = 0; i < BEE_COUNT; i++) {
      const off = i - (BEE_COUNT - 1) / 2;
      this.bees.push({
        x: clamp(x + off * 9, 8, W - 8), y: y - 8,
        px: x, py: y - 8,
        vx: off * 45, vy: -200,
        target: null,
        life: 7,
        ph: Math.random() * 6.28,
      });
    }
  }

  /** En yakın kırılabilir tuğla; mümkünse başka arının seçmediği. */
  beeTarget(bee) {
    let best = null;
    let bestD = Infinity;
    for (let pass = 0; pass < 2 && !best; pass++) {
      for (const br of this.bricks) {
        if (!br.alive || solid(br)) continue;
        if (pass === 0 && this.bees.some((o) => o !== bee && o.target === br)) continue;
        const d = (br.x + br.w / 2 - bee.x) ** 2 + (br.y + br.h / 2 - bee.y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = br;
        }
      }
    }
    return best;
  }

  /** Gökkuşağı: sahadaki bir renk seçilir (çok olan daha olası), o renkteki her tuğla bir vuruş alır. */
  rainbow() {
    const groups = new Map();
    let count = 0;
    for (const br of this.bricks) {
      if (!br.alive || solid(br) || br.type === 'bomb') continue;
      if (!groups.has(br.color)) groups.set(br.color, []);
      groups.get(br.color).push(br);
      count++;
    }
    if (!count) return;
    let roll = Math.random() * count;
    let color = null;
    for (const [k, list] of groups) {
      color = k;
      roll -= list.length;
      if (roll <= 0) break;
    }
    for (const br of groups.get(color)) {
      this.queue.push({ t: 0.12 + (br.x / W) * 0.45, br, dmg: 1, kind: 'rainbow' });
    }
    this.emit('rainbow', { color });
  }

  /** Yabani Ot: kırılmış birkaç tuğla tek vuruşluk olarak geri biter. */
  growWeeds() {
    const pad = this.rad + 3;
    const free = (br) => this.balls.every((b) => {
      if (b.dive > 0) return true;
      const dx = b.x - clamp(b.x, br.x, br.x + br.w);
      const dy = b.y - clamp(b.y, br.y, br.y + br.h);
      return dx * dx + dy * dy > pad * pad;
    });
    const dead = this.bricks.filter((br) => !br.alive && br.type !== 'metal' && free(br));
    // Önce duran tuğlalara bitişik olanlar: ot var olan şekilden yayılır.
    const score = (br) => {
      let n = 0;
      for (const [dc, dr] of NEAR) {
        const row = this.grid[br.r + dr];
        if (row && row[br.c + dc]) n++;
      }
      return n + Math.random();
    };
    const picks = dead.map((br) => [score(br), br]).sort((a, b) => b[0] - a[0]).slice(0, WEED_COUNT);
    for (const [, br] of picks) {
      if (br.type === 'bomb') br.color = WEED_COLOR;
      br.type = 'normal';
      br.hp = 1;
      br.maxHp = 1;
      br.points = POINTS[1];
      br.stone = false;
      br.alive = true;
      this.grid[br.r][br.c] = br;
      this.remaining++;
      this.emit('grow', { x: br.x + br.w / 2, y: br.y + br.h / 2, bx: br.x, by: br.y });
    }
    if (picks.length) this.dirty = true;
  }

  /** Taşlaşma: en alttaki birkaç tuğla süre bitene kadar kırılmaz olur. */
  petrify() {
    this.clearStone();
    const live = this.bricks.filter((br) => br.alive && br.type !== 'metal');
    // Kırılacak bir şeyler hep kalsın: az tuğla varsa hepsini taşlaştırma.
    const n = Math.min(STONE_COUNT, live.length - 3);
    if (n <= 0) {
      this.fx.stone = 0;
      return;
    }
    live.sort((a, b) => b.r - a.r || Math.random() - 0.5);
    for (const br of live.slice(0, n)) {
      br.stone = true;
      this.emit('stone', { x: br.x + br.w / 2, y: br.y + br.h / 2, bx: br.x, by: br.y });
    }
    this.fx.stone = POWERS.stone.dur;
    this.dirty = true;
  }

  clearStone() {
    for (const br of this.bricks) {
      if (!br.stone) continue;
      br.stone = false;
      this.dirty = true;
    }
  }

  loseLife() {
    this.lives--;
    this.lost++;
    for (const kind in this.fx) this.fx[kind] = 0;
    this.drops.length = 0;
    this.lasers.length = 0;
    this.pellets.length = 0;
    this.bees.length = 0;
    this.queue.length = 0;
    this.ivy = 0;
    this.stun = 0;
    this.crow = null;
    this.clearStone();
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
