import { H, STEP, POWERS, CLEAR_BONUS, BRICK_W, BRICK_H, START_LIVES, WEED_COLOR } from './config.js';
import { makeLevel } from './gen.js';
import { themeFor } from './themes.js';
import { Store } from './storage.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { Fx } from './fx.js';
import { World } from './world.js';
import { Renderer } from './render.js';

const $ = (id) => document.getElementById(id);
const fmt = new Intl.NumberFormat('tr-TR');

const store = new Store();
const sfx = new Sfx();
sfx.enabled = store.settings.sound;
const fx = new Fx();
fx.shakeOn = store.settings.shake;
const world = new World();
const stage = $('stage');
const canvas = $('game');
const hud = $('hud');
const renderer = new Renderer(canvas);
let stageLeft = 0;
const input = new Input(stage, (clientX) => renderer.toFieldX(clientX, stageLeft));

// mode: menu | play | ending (bölüm/oyun bitiş animasyonu) | pause | clear | over
let mode = 'menu';
let acc = 0;
let last = performance.now();
let hudDirty = true;
const timers = [];
const view = { device: input.device, hint: false };

// ---------- ekran yığını: sadece en üstteki ekran görünür ve girdi alır ----------
const screenEls = [...document.querySelectorAll('.screen')];
const stack = [];

function syncScreens() {
  const top = stack[stack.length - 1] || null;
  for (const el of screenEls) el.hidden = el.id !== `screen-${top}`;
  $('screens').hidden = !top;
  if (top) {
    const el = $(`screen-${top}`);
    const target = el.querySelector('[data-autofocus]:not([disabled])') || el.querySelector('button:not([disabled])');
    if (target) target.focus({ preventScroll: true });
  } else if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

const openScreen = (id) => {
  stack.push(id);
  syncScreens();
};
const backScreen = () => {
  if (stack.length > 1) stack.pop();
  syncScreens();
};
const onlyScreen = (id) => {
  stack.length = 0;
  if (id) stack.push(id);
  syncScreens();
};

function setMode(next) {
  mode = next;
  input.setActive(next === 'play');
  stage.classList.toggle('playing', next === 'play');
  hud.classList.toggle('idle', next === 'menu');
}

const after = (ms, fn) => timers.push({ at: performance.now() + ms, fn });

function buzz(ms) {
  if (store.settings.haptics && input.device === 'touch' && navigator.vibrate) navigator.vibrate(ms);
}

// ---------- çiçek simgesi (canlar ve bölüm puanı) ----------
const SVG_NS = 'http://www.w3.org/2000/svg';

function blossom(on) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', on ? 'blossom on' : 'blossom');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', '#i-blossom');
  svg.append(use);
  return svg;
}

function fillBlossoms(el, count, of) {
  el.textContent = '';
  for (let i = 0; i < of; i++) {
    const b = blossom(i < count);
    b.style.setProperty('--i', String(i));
    el.append(b);
  }
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

const levelTitle = (n, name) => `Bölüm ${n} · ${name}`;

// ---------- HUD ----------
const hudLevel = $('hud-level');
const hudName = $('hud-name');
const hudScore = $('hud-score');
const hudLives = $('hud-lives');
const hudBar = $('hud-bar');
let shownScore = -1;
let shownLives = -1;
let shownLevel = -1;

function bump(node) {
  node.classList.remove('bump');
  void node.offsetWidth; // animasyonu baştan başlat
  node.classList.add('bump');
}

function syncHud() {
  hudDirty = false;
  if (world.level !== shownLevel) {
    shownLevel = world.level;
    hudLevel.textContent = `Bölüm ${world.level}`;
    hudName.textContent = world.name;
  }
  if (world.score !== shownScore) {
    shownScore = world.score;
    hudScore.textContent = fmt.format(world.score);
  }
  if (world.lives !== shownLives) {
    if (shownLives >= 0) bump(hudLives);
    shownLives = world.lives;
    fillBlossoms(hudLives, world.lives, Math.max(world.lives, START_LIVES));
    hudLives.setAttribute('aria-label', `${world.lives} can`);
  }
  hudBar.style.width = `${world.total ? Math.round((1 - world.remaining / world.total) * 100) : 0}%`;
}

// ---------- akış ----------
function refreshMenu() {
  const { best, unlocked } = store.data;
  const total = store.totalStars();
  $('menu-blossoms').textContent = fmt.format(total);
  $('menu-best').textContent = fmt.format(best);
  const fresh = unlocked === 1 && total === 0;
  $('play-label').textContent = fresh ? 'Oyna' : 'Devam Et';
  $('play-sub').textContent = fresh ? '' : levelTitle(unlocked, makeLevel(unlocked).name);
}

/** Bahçe yolu: açılmış bahçelerin bölümleri kıvrılan bir patika üzerinde. */
function buildMap() {
  const map = $('map');
  map.textContent = '';
  const { unlocked } = store.data;
  const lastGarden = Math.floor((unlocked - 1) / 10);
  const xAt = (n) => 50 + 31 * Math.sin(n * 0.9);
  let current = null;

  for (let gi = 0; gi <= lastGarden; gi++) {
    const th = themeFor(gi);
    const sec = el('section', 'garden');
    sec.style.setProperty('--g0', th.sky[0]);
    sec.style.setProperty('--g1', th.sky[1]);
    sec.style.setProperty('--g2', th.sky[2]);
    sec.style.setProperty('--gt', th.dark ? '#fff9ee' : '#2e2a4f');

    let sum = 0;
    for (let i = 1; i <= 10; i++) sum += store.starsOf(gi * 10 + i);
    const head = el('div', 'garden-head');
    head.append(el('small', null, `${gi + 1}. bahçe`), el('strong', null, th.name));
    const tally = el('span', 'tally');
    tally.append(blossom(true), `${sum}/30`);
    head.append(tally);
    sec.append(head);

    const path = el('ol', 'path');
    for (let i = 1; i <= 10; i++) {
      const n = gi * 10 + i;
      const x = xAt(n);
      const px = xAt(n - 1);
      const name = makeLevel(n).name;
      const stars = store.starsOf(n);
      const locked = n > unlocked;
      const li = el('li', locked ? 'locked' : null);
      li.style.setProperty('--x', `${x.toFixed(1)}%`);
      li.style.setProperty('--px', `${px.toFixed(1)}%`);
      li.style.setProperty('--tilt', `${Math.atan2(68, (x - px) * 3.4).toFixed(3)}rad`);

      const btn = el('button', `node${n === unlocked ? ' current' : n < unlocked ? ' done' : ''}`, String(n));
      btn.type = 'button';
      btn.disabled = locked;
      btn.setAttribute('aria-label', locked ? `Bölüm ${n}, ${name}, kilitli` : `Bölüm ${n}, ${name}, ${stars} çiçek`);
      btn.addEventListener('click', () => startRun(n));
      if (n === unlocked) current = li;

      const label = el('div', `node-label ${x < 50 ? 'right' : 'left'}`);
      label.append(el('span', null, name));
      if (!locked) {
        const row = el('span', 'blossoms');
        fillBlossoms(row, stars, 3);
        label.append(row);
      }
      li.append(btn, label);
      path.append(li);
    }
    sec.append(path);
    map.append(sec);
  }
  requestAnimationFrame(() => current?.scrollIntoView({ block: 'center' }));
}

function beginLevel() {
  acc = 0;
  last = performance.now();
  onlyScreen(null);
  setMode('play');
  hudDirty = true;
}

function startRun(level) {
  timers.length = 0;
  fx.reset();
  world.events.length = 0;
  world.startRun(level);
  beginLevel();
}

function nextLevel() {
  timers.length = 0;
  fx.reset();
  world.events.length = 0;
  world.loadLevel(world.level + 1);
  beginLevel();
}

function pause() {
  if (mode !== 'play') return;
  $('pause-name').textContent = levelTitle(world.level, world.name);
  setMode('pause');
  onlyScreen('pause');
}

function resume() {
  if (mode !== 'pause') return;
  last = performance.now();
  onlyScreen(null);
  setMode('play');
}

function toMenu() {
  timers.length = 0;
  store.submitScore(world.score);
  fx.reset();
  world.loadLevel(store.data.unlocked); // menünün arkasında duran sahne
  world.events.length = 0;
  refreshMenu();
  setMode('menu');
  onlyScreen('menu');
}

function showClear() {
  // Çiçek puanı: bölümü kaç can kaybederek bitirdiğine göre.
  const stars = world.lost === 0 ? 3 : world.lost === 1 ? 2 : 1;
  store.setStars(world.level, stars);
  store.unlock(world.level + 1);
  const record = store.submitScore(world.score);
  const gardenDone = world.level % 10 === 0;
  $('clear-name').textContent = levelTitle(world.level, world.name);
  $('clear-title').textContent = gardenDone ? 'Bahçe tamam!' : 'Bölüm tamam!';
  const row = $('clear-blossoms');
  fillBlossoms(row, stars, 3);
  row.setAttribute('aria-label', `3 çiçekten ${stars}`);
  $('clear-score').textContent = fmt.format(world.score);
  const notes = [];
  if (stars === 3) notes.push('Hiç top kaçırmadan!');
  notes.push(`Bonus +${CLEAR_BONUS}`);
  if (record) notes.push('Yeni rekor!');
  if (gardenDone) notes.push(`Sıradaki: ${themeFor(world.garden + 1).name}`);
  $('clear-note').textContent = notes.join(' · ');
  for (let i = 0; i < stars; i++) after(140 + i * 160, () => sfx.play('ui'));
  if (stars === 3) after(640, () => sfx.play('good'));
  setMode('clear');
  onlyScreen('clear');
}

function showGameOver() {
  const record = store.submitScore(world.score);
  $('over-name').textContent = levelTitle(world.level, world.name);
  $('over-score').textContent = fmt.format(world.score);
  $('over-note').textContent = record ? 'Yeni rekor!' : `En iyi skor: ${fmt.format(store.data.best)}`;
  setMode('over');
  onlyScreen('over');
}

// ---------- oyun olayları -> ses, efekt, HUD ----------
function handle(e) {
  switch (e.type) {
    case 'level':
      fx.banner = { text: `Bölüm ${e.level}`, sub: e.name, t: 0, max: 2.1 };
      hudDirty = true;
      break;
    case 'launch':
      sfx.play('launch');
      break;
    case 'paddle':
      sfx.play('paddle');
      fx.paddlePop = 1;
      buzz(8);
      break;
    case 'catch':
      sfx.play('catch');
      fx.paddlePop = 0.6;
      break;
    case 'wall':
      sfx.play('wall');
      break;
    case 'break':
      sfx.play('brick', e.combo);
      fx.burst(e.x, e.y, e.color, e.kind === 'normal' ? 7 : 12, 170, 0.6, 4);
      if (e.combo >= 3 || e.pts >= 40) fx.popup(e.x, e.y, `+${e.pts}`, null, 12 + Math.min(e.combo, 10) * 0.5);
      hudDirty = true;
      break;
    case 'crack':
      sfx.play('crack');
      fx.flash(e.bx, e.by, BRICK_W, BRICK_H);
      fx.burst(e.x, e.y, '#ffffff', 3, 90, 0.3, 2);
      hudDirty = true;
      break;
    case 'metal':
      sfx.play('metal');
      fx.flash(e.bx, e.by, BRICK_W, BRICK_H);
      break;
    case 'spark':
      fx.burst(e.x, e.y, e.color || '#bfeeff', 3, 90, 0.25, 3);
      break;
    case 'dig':
      sfx.play('dig');
      fx.shake(0.18);
      fx.burst(e.x, H - 6, '#8a5a34', 16, 240, 0.55, 5);
      fx.burst(e.x, H - 6, '#b3774c', 8, 160, 0.45, 4);
      break;
    case 'sting':
      sfx.play('sting');
      fx.burst(e.x, e.y, '#ffcd45', 4, 90, 0.3, 3);
      break;
    case 'zap':
      if (e.kind === 'ivy') fx.burst(e.x, e.y, '#4fbf7f', 5, 130, 0.5, 4);
      else fx.flash(e.bx, e.by, BRICK_W, BRICK_H);
      break;
    case 'ivy':
      sfx.play('ivy');
      fx.ring(e.x, e.y, '#4fbf7f', 52);
      break;
    case 'rainbow':
      sfx.play('rainbow');
      fx.sweep = { t: 0, max: 0.75 };
      break;
    case 'grow':
      sfx.play('grow');
      fx.flash(e.bx, e.by, BRICK_W, BRICK_H);
      fx.burst(e.x, e.y, WEED_COLOR, 6, 110, 0.5, 4);
      hudDirty = true;
      break;
    case 'stone':
      sfx.play('metal');
      fx.flash(e.bx, e.by, BRICK_W, BRICK_H);
      break;
    case 'snatch':
      sfx.play('caw');
      fx.burst(e.x, e.y, '#2b2740', 8, 150, 0.6, 4);
      break;
    case 'stun':
      sfx.play('stun');
      fx.shake(0.25);
      fx.burst(e.x, e.y, '#7a2e3a', 8, 170, 0.45, 4);
      buzz(40);
      break;
    case 'thump':
      sfx.play('thump');
      fx.shake(0.12);
      break;
    case 'boom':
      sfx.play('boom');
      fx.shake(0.5);
      fx.ring(e.x, e.y, '#ff9248', 72);
      fx.burst(e.x, e.y, '#ff9248', 20, 300, 0.7, 5);
      fx.burst(e.x, e.y, '#ffe08a', 10, 180, 0.5, 4);
      buzz(30);
      break;
    case 'power': {
      const spec = POWERS[e.kind];
      sfx.play(e.kind === 'life' ? 'life' : spec.good ? 'good' : 'bad');
      if (e.kind === 'bees') sfx.play('bees');
      if (e.kind === 'crow') sfx.play('caw');
      fx.popup(e.x, e.y - 16, spec.label, spec.good ? null : 'bad', 15);
      fx.ring(e.x, e.y, spec.color, 46);
      fx.paddlePop = 0.8;
      hudDirty = true;
      buzz(15);
      break;
    }
    case 'shield':
      sfx.play('shield');
      fx.ring(e.x, e.y, '#fffdf6', 60);
      fx.burst(e.x, e.y, '#fffdf6', 12, 200, 0.5, 4);
      break;
    case 'laser':
      sfx.play('laser');
      break;
    case 'lose':
      sfx.play('lose');
      fx.shake(0.7);
      fx.tint = 1;
      hudDirty = true;
      buzz(90);
      break;
    case 'gameover':
      setMode('ending');
      after(700, () => sfx.play('over'));
      after(1000, showGameOver);
      break;
    case 'clear':
      setMode('ending');
      sfx.play('clear');
      for (let i = 0; i < 6; i++) {
        after(i * 130, () => {
          const x = 60 + Math.random() * 360;
          const y = 120 + Math.random() * 260;
          const color = ['#ff9fc0', '#ffcd45', '#3fc3d4', '#a678ee', '#4fbf7f'][i % 5];
          fx.burst(x, y, color, 22, 260, 0.9, 5);
          fx.ring(x, y, color, 50);
        });
      }
      hudDirty = true;
      after(1250, showClear);
      break;
    default:
      break;
  }
}

function runTimers(now) {
  for (let i = 0; i < timers.length; i++) {
    if (timers[i].at > now) continue;
    const { fn } = timers[i];
    timers.splice(i, 1);
    i--;
    fn();
  }
}

// ---------- ana döngü: sabit adımlı simülasyon, aradeğerli çizim ----------
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.1) dt = 0.1;

  if (mode === 'play') {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 10) {
      world.step(STEP, input);
      acc -= STEP;
      steps++;
    }
    if (steps === 10) acc = 0; // takılmadan sonra birikeni atla, hızlı ileri sarma
    if (world.events.length) {
      const events = world.events.splice(0);
      for (const e of events) handle(e);
    }
  }
  if (mode !== 'pause') {
    fx.update(dt);
    runTimers(now);
  }
  if (hudDirty) syncHud();
  view.device = input.device;
  view.hint = mode === 'play' && world.serving;
  renderer.setTheme(themeFor(world.garden));
  renderer.draw(world, mode === 'play' ? acc / STEP : 1, fx, view);
}

// ---------- girdi ve düğmeler ----------
input.onLaunch = () => {
  if (mode === 'play') world.launch();
};

window.addEventListener('pointerdown', () => sfx.unlock(), true);
window.addEventListener('keydown', (e) => {
  sfx.unlock();
  if (e.code === 'Escape' || (e.code === 'KeyP' && (mode === 'play' || mode === 'pause'))) {
    if (mode === 'play') pause();
    else if (stack.length > 1) backScreen();
    else if (mode === 'pause') resume();
    e.preventDefault();
  }
});

$('screens').addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return;
  if (e.target.closest('[data-back]')) backScreen();
  if (e.target.closest('button')) sfx.play('ui');
});

$('btn-pause').addEventListener('click', pause);
$('btn-play').addEventListener('click', () => startRun(store.data.unlocked));
$('btn-levels').addEventListener('click', () => {
  buildMap();
  openScreen('levels');
});
$('btn-settings').addEventListener('click', () => openScreen('settings'));
$('btn-resume').addEventListener('click', resume);
$('btn-restart').addEventListener('click', () => startRun(world.level));
$('btn-pause-settings').addEventListener('click', () => openScreen('settings'));
$('btn-pause-menu').addEventListener('click', toMenu);
$('btn-next').addEventListener('click', nextLevel);
$('btn-clear-menu').addEventListener('click', toMenu);
$('btn-retry').addEventListener('click', () => startRun(world.level));
$('btn-over-menu').addEventListener('click', toMenu);

function bindToggle(id, key, apply) {
  const el = $(id);
  const render = () => el.setAttribute('aria-checked', String(store.settings[key]));
  el.addEventListener('click', () => {
    store.settings[key] = !store.settings[key];
    store.save();
    render();
    if (apply) apply(store.settings[key]);
  });
  render();
}

bindToggle('set-sound', 'sound', (on) => {
  sfx.setEnabled(on);
  if (on) sfx.unlock();
});
bindToggle('set-shake', 'shake', (on) => {
  fx.shakeOn = on;
});
bindToggle('set-haptics', 'haptics', (on) => {
  if (on && navigator.vibrate) navigator.vibrate(20);
});
if (!navigator.vibrate) $('set-haptics').hidden = true;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  sfx.setHidden(document.hidden);
});
window.addEventListener('blur', pause);
// Telefon yana çevrilince "dik tut" uyarısı çıkar; o sırada oyun beklesin.
matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)').addEventListener('change', (e) => {
  if (e.matches) pause();
});
stage.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

function resize() {
  const rect = stage.getBoundingClientRect();
  stageLeft = rect.left;
  renderer.resize(rect.width, rect.height);
  document.documentElement.style.setProperty('--field-w', `${Math.round(renderer.fieldCssW)}px`);
}
new ResizeObserver(resize).observe(stage);
window.addEventListener('resize', resize);
resize();

// ---------- başlat ----------
world.loadLevel(store.data.unlocked);
world.events.length = 0;
refreshMenu();
setMode('menu');
onlyScreen('menu');
requestAnimationFrame(frame);

// Tarayıcı testleri için salt-okunur pencere (oyunun kendisi kullanmaz).
window.__pirilti = {
  world,
  fx,
  sfx,
  input,
  store,
  get mode() {
    return mode;
  },
};
