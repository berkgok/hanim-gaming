import { W } from './config.js';

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const LAUNCH = new Set(['Space', 'ArrowUp', 'Enter', 'KeyW']);
const MIN_TAP = 45;

// Fare, dokunmatik ve klavyeyi tek "raket hedefi + fırlat" girdisine çevirir.
// Tuşlar e.code ile okunur: klavye düzeni ne olursa olsun aynı fiziksel tuşlar çalışır.
export class Input {
  constructor(stage, toFieldX) {
    this.mode = 'pointer'; // 'pointer' | 'keys'
    this.device = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    this.pointerX = W / 2;
    this.left = false;
    this.right = false;
    this.active = false;
    this.touchId = null;
    this.mouseX = 0;
    this.mouseAnchor = null;
    this.downAt = { left: 0, right: 0 };
    this.onLaunch = () => {};

    stage.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.mode = 'pointer';
      this.pointerX = toFieldX(e.clientX);
      if (e.pointerType === 'mouse') {
        this.device = 'mouse';
        this.mouseAnchor = null;
        if (e.button === 0) this.onLaunch();
      } else {
        this.device = 'touch';
        this.touchId = e.pointerId;
      }
      e.preventDefault();
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        this.mouseX = e.clientX;
        if (!this.active) return;
        // Klavyeyle oynarken farenin ufak titremesi raketi kaçırmasın.
        if (this.mouseAnchor != null && Math.abs(e.clientX - this.mouseAnchor) < 12) return;
        this.mouseAnchor = null;
        this.mode = 'pointer';
        this.device = 'mouse';
        this.pointerX = toFieldX(e.clientX);
      } else if (this.active && e.pointerId === this.touchId) {
        this.pointerX = toFieldX(e.clientX);
      }
    });

    const release = (e) => {
      if (e.pointerId !== this.touchId) return;
      this.touchId = null;
      // Parmağı kaldırmak = topu bırak.
      if (this.active && e.type === 'pointerup') this.onLaunch();
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);

    window.addEventListener('keydown', (e) => {
      if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
      if (LEFT.has(e.code) || RIGHT.has(e.code)) {
        const dir = LEFT.has(e.code) ? 'left' : 'right';
        if (!e.repeat) this.downAt[dir] = performance.now();
        this[dir] = true;
        this.mode = 'keys';
        this.device = 'key';
        this.mouseAnchor = this.mouseX;
        e.preventDefault();
      } else if (LAUNCH.has(e.code)) {
        if (!e.repeat) this.onLaunch();
        this.device = 'key';
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      const dir = LEFT.has(e.code) ? 'left' : RIGHT.has(e.code) ? 'right' : null;
      if (!dir) return;
      // Çok kısa bir dokunuş iki simülasyon adımının arasına düşüp kaybolmasın:
      // her basış en az MIN_TAP ms sayılır.
      const pressedAt = this.downAt[dir];
      const wait = MIN_TAP - (performance.now() - pressedAt);
      if (wait <= 0) {
        this[dir] = false;
      } else {
        setTimeout(() => {
          if (this.downAt[dir] === pressedAt) this[dir] = false;
        }, wait);
      }
    });

    window.addEventListener('blur', () => this.release());
  }

  get axis() {
    return (this.right ? 1 : 0) - (this.left ? 1 : 0);
  }

  release() {
    this.left = false;
    this.right = false;
    this.downAt.left = 0;
    this.downAt.right = 0;
    this.touchId = null;
  }

  setActive(on) {
    this.active = on;
    if (!on) this.release();
  }
}
