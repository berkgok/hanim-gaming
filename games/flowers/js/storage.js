import { SAVE_KEY, OLD_SAVE_KEY } from './config.js';

const reducedMotion =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const DEFAULTS = {
  v: 1,
  best: 0,
  unlocked: 1,
  stars: {}, // bölüm numarası -> kazanılan çiçek (1..3)
  settings: { sound: true, shake: !reducedMotion, haptics: true },
};

const MAX_LEVEL = 9999;

// Kayıt: en iyi skor, açılan bölüm, bölüm çiçekleri ve ayarlar. localStorage kapalıysa
// (gizli sekme) oyun yine çalışır, sadece kaydetmez. Eski kayıtlarda `stars` yoktur;
// alan eksikse boş kabul edilir.
export class Store {
  constructor() {
    this.data = structuredClone(DEFAULTS);
    let migrate = false;
    try {
      let text = localStorage.getItem(SAVE_KEY);
      if (text == null) {
        text = localStorage.getItem(OLD_SAVE_KEY);
        migrate = text != null;
      }
      const raw = JSON.parse(text || 'null');
      if (raw && typeof raw === 'object') {
        if (Number.isFinite(raw.best) && raw.best > 0) this.data.best = Math.floor(raw.best);
        if (Number.isInteger(raw.unlocked)) {
          this.data.unlocked = Math.min(Math.max(raw.unlocked, 1), MAX_LEVEL);
        }
        if (raw.stars && typeof raw.stars === 'object') {
          for (const [key, val] of Object.entries(raw.stars)) {
            const n = Number(key);
            if (Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL && Number.isInteger(val) && val >= 1 && val <= 3) {
              this.data.stars[n] = val;
            }
          }
        }
        if (raw.settings && typeof raw.settings === 'object') {
          for (const key of Object.keys(DEFAULTS.settings)) {
            if (typeof raw.settings[key] === 'boolean') this.data.settings[key] = raw.settings[key];
          }
        }
      }
    } catch {
      /* bozuk kayıt: varsayılanlarla devam */
    }
    if (migrate) {
      // Eski addaki kaydı yeni anahtara taşı; yazılabildiyse eskisini sil.
      this.save();
      try {
        if (localStorage.getItem(SAVE_KEY) != null) localStorage.removeItem(OLD_SAVE_KEY);
      } catch {
        /* silinemedi: sorun değil */
      }
    }
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      /* kaydedilemedi: oyun devam eder */
    }
  }

  get settings() {
    return this.data.settings;
  }

  /** Skoru kaydeder; yeni rekorsa true döner. */
  submitScore(score) {
    if (score > this.data.best) {
      this.data.best = score;
      this.save();
      return true;
    }
    return false;
  }

  unlock(level) {
    const next = Math.min(level, MAX_LEVEL);
    if (next > this.data.unlocked) {
      this.data.unlocked = next;
      this.save();
    }
  }

  starsOf(level) {
    return this.data.stars[level] || 0;
  }

  /** Bölümün çiçek sayısını kaydeder; yalnızca öncekinden iyiyse yazar. */
  setStars(level, n) {
    if (n > this.starsOf(level)) {
      this.data.stars[level] = n;
      this.save();
    }
  }

  totalStars() {
    let sum = 0;
    for (const key in this.data.stars) sum += this.data.stars[key];
    return sum;
  }
}
