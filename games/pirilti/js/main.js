import { STEP, POWERS, CLEAR_BONUS, BRICK_W, BRICK_H } from './config.js';
import { LEVELS } from './levels.js';
import { Store } from './storage.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { Fx } from './fx.js';
import { World } from './world.js';
import { Renderer } from './render.js';

const $ = (id) => document.getElementById(id);
const fmt = new Intl.NumberFormat('tr-TR');

const store = new Store(LEVELS.length);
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

// mode: menu | play | ending (bölüm/oyun bitiş animasyonu) | pause | clear | over | win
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

// ---------- HUD ----------
const hudLevel = $('hud-level');
const hudScore = $('hud-score');
const hudLives = $('hud-lives');
let shownScore = -1;
let shownLives = -1;

function bump(el) {
  el.classList.remove('bump');
  void el.offsetWidth; // animasyonu baştan başlat
  el.classList.add('bump');
}

function syncHud() {
  hudDirty = false;
  hudLevel.textContent = String(world.level);
  if (world.score !== shownScore) {
    shownScore = world.score;
    hudScore.textContent = fmt.format(world.score);
  }
  if (world.lives !== shownLives) {
    if (shownLives >= 0) bump(hudLives);
    shownLives = world.lives;
    hudLives.textContent = world.lives > 0 ? '♥'.repeat(world.lives) : '–';
    hudLives.setAttribute('aria-label', `${world.lives} can`);
  }
}

// ---------- akış ----------
function refreshMenu() {
  const { best, unlocked } = store.data;
  $('menu-best').textContent = best > 0 ? `En iyi skor: ${fmt.format(best)}` : 'Hadi ilk rekorunu kır!';
  $('btn-play').textContent = unlocked > 1 ? `Devam Et · Bölüm ${unlocked}` : 'Oyna';
  const grid = $('level-grid');
  grid.textContent = '';
  LEVELS.forEach((lv, i) => {
    const n = i + 1;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'level-btn';
    btn.disabled = n > unlocked;
    btn.append(String(n));
    const name = document.createElement('small');
    name.textContent = n > unlocked ? 'kilitli' : lv.name;
    btn.append(name);
    btn.setAttribute('aria-label', n > unlocked ? `Bölüm ${n}, kilitli` : `Bölüm ${n}, ${lv.name}`);
    btn.addEventListener('click', () => startRun(n));
    grid.append(btn);
  });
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

function recordNote(record) {
  return record ? 'Yeni rekor! 🎉' : `En iyi skor: ${fmt.format(store.data.best)}`;
}

function showClear() {
  store.unlock(world.level + 1);
  const record = store.submitScore(world.score);
  if (world.level >= LEVELS.length) {
    $('win-score').textContent = fmt.format(world.score);
    $('win-note').textContent = recordNote(record);
    setMode('win');
    onlyScreen('win');
    return;
  }
  $('clear-name').textContent = `Bölüm ${world.level} · ${world.name}`;
  $('clear-score').textContent = fmt.format(world.score);
  $('clear-note').textContent = `Bölüm bonusu +${CLEAR_BONUS}${record ? ' · Yeni rekor! 🎉' : ''}`;
  setMode('clear');
  onlyScreen('clear');
}

function showGameOver() {
  const record = store.submitScore(world.score);
  $('over-score').textContent = fmt.format(world.score);
  $('over-note').textContent = recordNote(record);
  setMode('over');
  onlyScreen('over');
}

// ---------- oyun olayları -> ses, efekt, HUD ----------
function handle(e) {
  switch (e.type) {
    case 'level':
      fx.banner = { text: `Bölüm ${e.level}`, sub: e.name, t: 0, max: 2 };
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
      fx.burst(e.x, e.y, e.color, e.kind === 'normal' ? 7 : 12, 170, 0.5);
      if (e.combo >= 3 || e.pts >= 40) fx.popup(e.x, e.y, `+${e.pts}`, '#ffffff', 12 + Math.min(e.combo, 10) * 0.5);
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
      fx.burst(e.x, e.y, '#ff8a7a', 3, 90, 0.25, 2);
      break;
    case 'boom':
      sfx.play('boom');
      fx.shake(0.5);
      fx.ring(e.x, e.y, '#ffb347', 72);
      fx.burst(e.x, e.y, '#ffb347', 20, 300, 0.6, 4);
      fx.burst(e.x, e.y, '#fff1c2', 8, 180, 0.4, 3);
      buzz(30);
      break;
    case 'power': {
      const spec = POWERS[e.kind];
      sfx.play(e.kind === 'life' ? 'life' : spec.good ? 'good' : 'bad');
      fx.popup(e.x, e.y - 16, spec.label, spec.good ? '#ffffff' : '#ff9aa8', 15);
      fx.ring(e.x, e.y, spec.color, 46);
      fx.paddlePop = 0.8;
      hudDirty = true;
      buzz(15);
      break;
    }
    case 'shield':
      sfx.play('shield');
      fx.ring(e.x, e.y, '#5b9dff', 60);
      fx.burst(e.x, e.y, '#9cc4ff', 12, 200, 0.45);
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
          const color = ['#ff7eb6', '#ffd23f', '#4dd9e8', '#b57bff', '#5ee08a'][i % 5];
          fx.burst(x, y, color, 22, 260, 0.8, 4);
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
$('btn-levels').addEventListener('click', () => openScreen('levels'));
$('btn-settings').addEventListener('click', () => openScreen('settings'));
$('btn-resume').addEventListener('click', resume);
$('btn-restart').addEventListener('click', () => startRun(world.level));
$('btn-pause-settings').addEventListener('click', () => openScreen('settings'));
$('btn-pause-menu').addEventListener('click', toMenu);
$('btn-next').addEventListener('click', nextLevel);
$('btn-clear-menu').addEventListener('click', toMenu);
$('btn-retry').addEventListener('click', () => startRun(world.level));
$('btn-over-menu').addEventListener('click', toMenu);
$('btn-again').addEventListener('click', () => startRun(1));
$('btn-win-menu').addEventListener('click', toMenu);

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
