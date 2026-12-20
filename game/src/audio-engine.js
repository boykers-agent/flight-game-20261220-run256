// audio-engine.js — every sound is synthesised: a puttering radial engine,
// wind over the wings, ring chimes, a stall horn and the thump of arrival.
// No audio files, nothing fetched. M toggles mute.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    this.startWind();
  }

  startEngine() {
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 52;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 26;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.engineSub = sub;
    this.engineFilter = filter;
  }

  startWind() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    src.connect(band);
    band.connect(this.windGain);
    this.windGain.connect(this.master);
    src.start();
  }

  setFlight(throttle, speed, stalled) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 46 + throttle * 88 + speed * 0.12;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.028 + throttle * 0.075, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.16, speed / 900) + (stalled ? 0.05 : 0), t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  ringChime(combo) {
    const base = 660 * Math.pow(1.059, Math.min(combo, 8));
    this.tone(base, 0.5, 'sine', 0.18);
    this.tone(base * 1.5, 0.65, 'sine', 0.13, 0.07);
    this.tone(base * 2, 0.8, 'triangle', 0.08, 0.14);
  }

  stallHorn() { this.tone(392, 0.22, 'square', 0.05); }
  warningBeep() { this.tone(880, 0.12, 'square', 0.045); }
  touchdown(rough) {
    this.tone(rough ? 70 : 96, 0.35, 'sine', rough ? 0.3 : 0.16, 0, 42);
    if (rough) this.tone(180, 0.2, 'sawtooth', 0.08, 0.02, 60);
  }
  crash() {
    this.tone(120, 0.9, 'sawtooth', 0.28, 0, 30);
    this.tone(64, 1.1, 'sine', 0.34, 0.03, 26);
  }
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.15, i * 0.13));
  }
  click() { this.tone(740, 0.07, 'triangle', 0.07); }

  // Dawn chorus over the strip before takeoff: two soft chirps.
  birdsong() {
    this.tone(2400, 0.14, 'sine', 0.035, 0, 3100);
    this.tone(2800, 0.12, 'sine', 0.03, 0.18, 2200);
    this.tone(2600, 0.16, 'sine', 0.028, 0.38, 3300);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }
}
