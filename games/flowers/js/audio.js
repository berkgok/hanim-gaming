// Bütün sesler Web Audio ile anında üretilir; ses dosyası yok.
const PENTA = [0, 2, 4, 7, 9];

export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastAt = {};
  }

  /** İlk dokunuş/tuşta çağrılır: tarayıcılar sesi ancak kullanıcı hareketiyle açar. */
  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, len);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setEnabled(on) {
    this.enabled = on;
    if (!this.ctx) return;
    if (on) this.ctx.resume().catch(() => {});
    else this.ctx.suspend().catch(() => {});
  }

  /** Sekme arka plana geçince sustur, dönünce aç. */
  setHidden(hidden) {
    if (!this.ctx) return;
    if (hidden) this.ctx.suspend().catch(() => {});
    else if (this.enabled) this.ctx.resume().catch(() => {});
  }

  ready() {
    return this.enabled && this.ctx && this.ctx.state === 'running';
  }

  throttle(name, ms) {
    const now = performance.now();
    if (now - (this.lastAt[name] || 0) < ms) return true;
    this.lastAt[name] = now;
    return false;
  }

  tone({ type = 'sine', f, f2, dur = 0.1, vol = 0.2, delay = 0, attack = 0.004 }) {
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  noise({ dur = 0.1, vol = 0.2, f = 2000, f2, type = 'lowpass', q = 0.8, delay = 0 }) {
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f, t);
    if (f2) filter.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  note(step) {
    const octave = Math.floor(step / PENTA.length);
    const semis = octave * 12 + PENTA[step % PENTA.length];
    return 523.25 * Math.pow(2, semis / 12);
  }

  play(name, arg = 0) {
    if (!this.ready()) return;
    switch (name) {
      case 'paddle':
        this.tone({ type: 'triangle', f: 196, f2: 294, dur: 0.09, vol: 0.3 });
        break;
      case 'wall':
        if (this.throttle('wall', 40)) return;
        this.tone({ type: 'sine', f: 330, dur: 0.05, vol: 0.1 });
        break;
      case 'brick': {
        // Kombo arttıkça nota tırmanır: arka arkaya kırmak melodi gibi duyulur.
        if (this.throttle('brick', 22)) return;
        const f = this.note(Math.min(Math.max(arg - 1, 0), 14));
        this.tone({ type: 'triangle', f, dur: 0.13, vol: 0.22 });
        this.tone({ type: 'sine', f: f * 2, dur: 0.07, vol: 0.07 });
        this.noise({ dur: 0.035, vol: 0.08, f: 5200, type: 'highpass' });
        break;
      }
      case 'crack':
        if (this.throttle('crack', 30)) return;
        this.tone({ type: 'square', f: 880, f2: 660, dur: 0.06, vol: 0.09 });
        this.noise({ dur: 0.05, vol: 0.1, f: 3200, type: 'bandpass', q: 3 });
        break;
      case 'metal':
        if (this.throttle('metal', 40)) return;
        this.tone({ type: 'square', f: 1180, dur: 0.05, vol: 0.06 });
        this.tone({ type: 'sine', f: 1770, dur: 0.11, vol: 0.06 });
        break;
      case 'boom':
        if (this.throttle('boom', 50)) return;
        this.noise({ dur: 0.38, vol: 0.5, f: 1500, f2: 90 });
        this.tone({ type: 'sine', f: 130, f2: 42, dur: 0.36, vol: 0.5 });
        break;
      case 'good':
        [0, 2, 4].forEach((s, i) => this.tone({ type: 'triangle', f: this.note(s + 5), dur: 0.12, vol: 0.2, delay: i * 0.06 }));
        break;
      case 'bad':
        this.tone({ type: 'sawtooth', f: 330, f2: 220, dur: 0.14, vol: 0.12 });
        this.tone({ type: 'sawtooth', f: 247, f2: 165, dur: 0.2, vol: 0.12, delay: 0.1 });
        break;
      case 'life':
        [0, 2, 4, 5].forEach((s, i) => this.tone({ type: 'sine', f: this.note(s + 5), dur: 0.16, vol: 0.22, delay: i * 0.07 }));
        break;
      case 'laser':
        this.tone({ type: 'sawtooth', f: 1500, f2: 420, dur: 0.07, vol: 0.05 });
        break;
      case 'launch':
        this.tone({ type: 'triangle', f: 294, f2: 587, dur: 0.11, vol: 0.2 });
        break;
      case 'catch':
        this.tone({ type: 'sine', f: 392, f2: 262, dur: 0.1, vol: 0.18 });
        break;
      case 'shield':
        this.tone({ type: 'sine', f: 660, f2: 990, dur: 0.18, vol: 0.2 });
        this.noise({ dur: 0.12, vol: 0.08, f: 4000, type: 'highpass' });
        break;
      case 'lose':
        this.tone({ type: 'triangle', f: 440, f2: 110, dur: 0.5, vol: 0.3 });
        this.noise({ dur: 0.25, vol: 0.12, f: 900, f2: 120 });
        break;
      case 'clear':
        [0, 2, 4, 5, 7].forEach((s, i) => this.tone({ type: 'triangle', f: this.note(s), dur: 0.22, vol: 0.22, delay: i * 0.09 }));
        this.tone({ type: 'sine', f: this.note(10), dur: 0.5, vol: 0.18, delay: 0.45 });
        break;
      case 'over':
        [392, 330, 262, 196].forEach((f, i) => this.tone({ type: 'triangle', f, dur: 0.3, vol: 0.2, delay: i * 0.17 }));
        break;
      case 'ui':
        this.tone({ type: 'sine', f: 660, dur: 0.05, vol: 0.1 });
        break;
      case 'dig':
        this.noise({ dur: 0.28, vol: 0.3, f: 700, f2: 160 });
        this.tone({ type: 'sine', f: 150, f2: 70, dur: 0.22, vol: 0.25 });
        break;
      case 'bees':
        this.tone({ type: 'sawtooth', f: 210, f2: 250, dur: 0.55, vol: 0.06 });
        this.tone({ type: 'sawtooth', f: 222, f2: 236, dur: 0.55, vol: 0.06 });
        break;
      case 'sting':
        if (this.throttle('sting', 40)) return;
        this.tone({ type: 'square', f: 1320, f2: 990, dur: 0.04, vol: 0.06 });
        break;
      case 'ivy':
        [0, 1, 2, 3, 4].forEach((s, i) => this.tone({ type: 'sine', f: this.note(s + 3), dur: 0.09, vol: 0.14, delay: i * 0.04 }));
        break;
      case 'rainbow':
        [0, 2, 4, 5, 7, 9].forEach((s, i) => this.tone({ type: 'triangle', f: this.note(s + 2), dur: 0.14, vol: 0.16, delay: i * 0.07 }));
        break;
      case 'grow':
        if (this.throttle('grow', 60)) return;
        this.tone({ type: 'triangle', f: 196, f2: 262, dur: 0.12, vol: 0.14 });
        break;
      case 'caw':
        if (this.throttle('caw', 120)) return;
        this.tone({ type: 'sawtooth', f: 620, f2: 420, dur: 0.14, vol: 0.1 });
        this.tone({ type: 'sawtooth', f: 580, f2: 380, dur: 0.16, vol: 0.1, delay: 0.17 });
        break;
      case 'stun':
        this.tone({ type: 'square', f: 180, f2: 90, dur: 0.18, vol: 0.14 });
        this.noise({ dur: 0.12, vol: 0.14, f: 2400, type: 'bandpass', q: 2 });
        break;
      case 'thump':
        if (this.throttle('thump', 50)) return;
        this.tone({ type: 'sine', f: 120, f2: 70, dur: 0.1, vol: 0.22 });
        break;
      default:
        break;
    }
  }
}
