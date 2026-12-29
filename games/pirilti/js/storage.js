import { SAVE_KEY } from './config.js';

const reducedMotion =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const DEFAULTS = {
  v: 1,
  best: 0,
  unlocked: 1,
  settings: { sound: true, shake: !reducedMotion, haptics: true },
};

// Kayıt: en iyi skor, açılan bölüm ve ayarlar. localStorage kapalıysa (gizli sekme)
// oyun yine çalışır, sadece kaydetmez.
export class Store {
  constructor(maxLevel) {
    this.maxLevel = maxLevel;
    this.data = structuredClone(DEFAULTS);
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (Number.isFinite(raw.best) && raw.best > 0) this.data.best = Math.floor(raw.best);
        if (Number.isInteger(raw.unlocked)) {
          this.data.unlocked = Math.min(Math.max(raw.unlocked, 1), maxLevel);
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
    const next = Math.min(level, this.maxLevel);
    if (next > this.data.unlocked) {
      this.data.unlocked = next;
      this.save();
    }
  }
}
