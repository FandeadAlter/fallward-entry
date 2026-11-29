// FALLWARD — WebAudio synth sounds only: no audio files, every effect is
// a few oscillators through a gain envelope. The context is created lazily
// on the first user gesture (browsers block audio before that).

export class AudioFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.22;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  _tone(freq, dur, type = 'sine', vol = 1, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noise(dur, vol = 0.5, low = 400) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  place() { this._tone(140, 0.12, 'triangle', 0.9, 70); this._noise(0.08, 0.25, 300); }
  remove() { this._tone(320, 0.1, 'square', 0.35, 180); }
  flip() { this._tone(220, 0.5, 'sine', 0.7, 880); this._noise(0.35, 0.18, 1200); }
  bounce() { this._tone(180, 0.22, 'sine', 0.8, 620); }
  land() { this._noise(0.12, 0.4, 260); this._tone(90, 0.1, 'triangle', 0.6, 55); }
  quake() { this._noise(0.5, 0.6, 180); this._tone(55, 0.5, 'sine', 0.8, 38); }

  // Shard chime climbs a pentatonic step with each shard collected.
  shard(n) {
    const scale = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568];
    const f = scale[Math.min(n, scale.length - 1)];
    this._tone(f, 0.35, 'sine', 0.8);
    this._tone(f * 2, 0.25, 'sine', 0.3, null, 0.02);
  }

  win() {
    const notes = [523, 659, 784, 1047, 1319, 1568];
    notes.forEach((f, i) => this._tone(f, 0.5, 'sine', 0.7, null, i * 0.11));
    this._tone(262, 1.4, 'triangle', 0.35, null, 0.1);
  }

  lose() {
    [392, 330, 262, 196].forEach((f, i) => this._tone(f, 0.45, 'sine', 0.6, null, i * 0.16));
  }
}
