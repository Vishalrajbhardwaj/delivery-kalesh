// All sound is synthesised with WebAudio: no audio files.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try { this.muted = localStorage.getItem('kalesh-mute') === '1'; } catch { /* storage blocked */ }
  }

  // Browsers only allow audio after a click or tap.
  unlock() {
    if (this.ctx) return void this.ctx.resume();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : 0.8;
    this.out.connect(ctx.destination);
    this.engine = ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.frequency.value = 420;
    this.engine.connect(filter).connect(this.engineGain).connect(this.out);
    this.engine.start();
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.step = 0;
    this.next = 0;
  }

  toggle() {
    this.muted = !this.muted;
    if (this.out) this.out.gain.value = this.muted ? 0 : 0.8;
    try { localStorage.setItem('kalesh-mute', this.muted ? '1' : '0'); } catch { /* storage blocked */ }
  }

  tone(freq, dur, { type = 'square', vol = 0.2, to = freq, at = 0 } = {}) {
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur);
  }

  hiss(dur, freq, vol, at = 0) {
    const t = this.ctx.currentTime + at;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t);
    s.stop(t + dur);
  }

  play(name, v = 1) {
    if (!this.ctx) return;
    const tone = (f, d, o = {}) => this.tone(f, d, { ...o, vol: (o.vol ?? 0.2) * v });
    if (name === 'punch') { this.hiss(0.12, 700, 0.9 * v); tone(140, 0.15, { to: 50, type: 'sine', vol: 0.6 }); }
    else if (name === 'whiff' || name === 'miss') this.hiss(0.1, 2500, 0.15 * v);
    else if (name === 'snatch') { tone(300, 0.18, { to: 1400, type: 'triangle', vol: 0.4 }); this.hiss(0.15, 3000, 0.3 * v); }
    else if (name === 'pickup') { tone(660, 0.09); tone(990, 0.14, { at: 0.09 }); }
    else if (name === 'drop' || name === 'throw') tone(500, 0.3, { to: 150, type: 'triangle', vol: 0.35 });
    else if (name === 'crash' || name === 'pothole') { this.hiss(0.2, 300, 0.8 * v); tone(90, 0.2, { to: 40, type: 'sine', vol: 0.5 }); }
    else if (name === 'accident') { this.hiss(0.6, 900, v); this.hiss(0.4, 200, v, 0.1); tone(220, 0.5, { to: 40, type: 'sawtooth', vol: 0.3 }); }
    else if (name === 'horn') for (const at of [0, 0.16]) { tone(415, 0.12, { at }); tone(523, 0.12, { at }); }
    else if (name === 'moo') tone(160, 0.7, { to: 110, type: 'sawtooth', vol: 0.3 });
    else if (name === 'nitro') { tone(200, 0.6, { to: 900, type: 'sawtooth', vol: 0.2 }); this.hiss(0.6, 1500, 0.4 * v); }
    else if (name === 'power') [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.15, { at: i * 0.07, type: 'sine', vol: 0.3 }));
    else if (name === 'tick') tone(440, 0.12);
    else if (name === 'go') tone(880, 0.4);
    else if (name === 'deliver') [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.18, { at: i * 0.11 }));
  }

  // Looping rain hiss and police siren, switched by the game state.
  ambience(rain, siren) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (!this.rainGain) {
      const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
      src.buffer = this.noise;
      src.loop = true;
      f.type = 'highpass';
      f.frequency.value = 1800;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      src.connect(f).connect(this.rainGain).connect(this.out);
      src.start();
    }
    this.rainGain.gain.setTargetAtTime(rain ? 0.09 : 0, t, 0.2);
    if (siren > 0 && t > (this.nextSiren || 0)) {
      this.tone(650, 0.35, { to: 950, type: 'triangle', vol: 0.22 * siren });
      this.tone(950, 0.35, { to: 650, type: 'triangle', vol: 0.22 * siren, at: 0.35 });
      this.nextSiren = t + 0.7;
    }
  }

  // Engine pitch follows speed; a small original beat plays while racing.
  update(active, speed) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(45 + speed * 4.5, t, 0.08);
    this.engineGain.gain.setTargetAtTime(active ? 0.05 + speed * 0.0018 : 0, t, 0.05);
    if (!active) return;
    if (this.next < t) this.next = t + 0.05;
    while (this.next < t + 0.15) {
      const i = this.step++ % 16, at = this.next - t;
      if ([0, 3, 8, 11].includes(i)) this.tone(110, 0.14, { to: 55, type: 'sine', vol: 0.3, at });
      if (i % 2 === 0) this.hiss(0.04, 6000, 0.07, at);
      const note = [392, 0, 0, 440, 0, 523, 0, 0, 587, 0, 523, 0, 440, 0, 0, 0][i];
      if (note) this.tone(note, 0.16, { type: 'triangle', vol: 0.09, at });
      this.next += 0.13;
    }
  }
}
