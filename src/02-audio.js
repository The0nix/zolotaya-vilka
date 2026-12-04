
// ============================================================ audio (all synthesized, no files)
const _ap = new THREE.Vector3();
const AU = {
  ctx: null, sfxG: null, musG: null, nb: null, humG: null, musT: null,
  init() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    try { this.ctx = new C(); } catch (e) { return; }
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 5; comp.connect(c.destination);
    this.sfxG = c.createGain(); this.sfxG.connect(comp);
    this.musG = c.createGain(); this.musG.connect(comp);
    const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nb = b;
    this.setVol();
    this.startHum();
    this.startMusic();
  },
  resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  setVol() { if (!this.ctx) return; this.sfxG.gain.value = S.set.sfx; this.musG.gain.value = S.set.music * 0.55; },
  dest(pos, vol = 1) {
    const c = this.ctx; if (!c) return null;
    let v = vol, pan = 0;
    if (pos) {
      const d = camera.position.distanceTo(pos);
      v *= Math.pow(clamp(1 - d / 24, 0, 1), 1.4);
      if (v < 0.01) return null;
      _ap.copy(pos).applyMatrix4(camera.matrixWorldInverse);
      pan = clamp(_ap.x / (Math.abs(_ap.z) + 1.2), -0.85, 0.85);
    }
    const g = c.createGain(); g.gain.value = v;
    if (pos && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxG); } else g.connect(this.sfxG);
    return g;
  },
  osc(type, f0, f1, dur, vol, o = {}) {
    const c = this.ctx; if (!c) return;
    const out = o.dest || this.dest(o.pos); if (!out) return;
    const t = c.currentTime + (o.delay || 0);
    const os = c.createOscillator(); os.type = type;
    os.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) os.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    os.connect(g); g.connect(out); os.start(t); os.stop(t + dur + 0.05);
  },
  noise(dur, vol, o = {}) {
    const c = this.ctx; if (!c) return;
    const out = o.dest || this.dest(o.pos); if (!out) return;
    const t = c.currentTime + (o.delay || 0);
    const s = c.createBufferSource(); s.buffer = this.nb;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f || 1000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  },
  // ---------- effects
  scrape(metal, pos) {
    this.noise(0.07, 0.22, { f: rand(1600, 3600), q: 2.5, pos });
    if (metal > 0.3) this.osc('sine', rand(2800, 4600), rand(2600, 4200), 0.06, 0.05 * metal, { pos });
    else this.noise(0.05, 0.12, { type: 'lowpass', f: 700, pos });
  },
  squish(pos) { this.noise(0.14, 0.32, { type: 'lowpass', f: 900, f1: 180, pos }); this.osc('sine', 240, 80, 0.12, 0.18, { pos }); },
  pop(pos) { this.osc('sine', 320, 980, 0.09, 0.24, { pos }); this.noise(0.04, 0.1, { type: 'highpass', f: 3000, pos }); },
  tink() { this.osc('triangle', rand(2300, 2700), 2200, 0.07, 0.1); },
  whoosh() { this.noise(0.13, 0.09, { f: 500, f1: 2200, q: 1.2 }); },
  clean(combo, pos) {
    const b = 523 * Math.pow(2, Math.min(combo, 24) / 24);
    [0, 4, 7, 12].forEach((s, i) => this.osc('triangle', b * Math.pow(2, s / 12), b * Math.pow(2, s / 12), 0.22, 0.16, { delay: i * 0.055 }));
    this.noise(0.35, 0.06, { type: 'highpass', f: 6000, delay: 0.1 });
    if (pos) this.flush(pos, 0.6);
  },
  coin() { this.osc('square', 988, 988, 0.07, 0.05); this.osc('square', 1319, 1319, 0.12, 0.05, { delay: 0.07 }); },
  flush(pos, vol = 1) {
    this.noise(1.3, 0.34 * vol, { type: 'lowpass', f: 2600, f1: 260, q: 2, attack: 0.06, pos });
    for (let i = 0; i < 6; i++) this.osc('sine', rand(250, 520), rand(120, 220), 0.12, 0.08 * vol, { delay: 0.3 + i * rand(0.08, 0.16), pos });
  },
  fart(pos, len = rand(0.35, 0.95)) {
    const c = this.ctx; if (!c) return;
    const out = this.dest(pos, 1.1); if (!out) return;
    const t = c.currentTime, base = rand(58, 115);
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(base, t);
    o.frequency.linearRampToValueAtTime(base * rand(0.55, 1.35), t + len);
    const lfo = c.createOscillator(); lfo.frequency.value = rand(16, 38);
    const lg = c.createGain(); lg.gain.value = 0.45;
    const amp = c.createGain(); amp.gain.value = 0.55;
    lfo.connect(lg); lg.connect(amp.gain);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = rand(420, 800); lp.Q.value = 5;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(0.5, t + 0.03);
    env.gain.setValueAtTime(0.45, t + len - 0.08); env.gain.linearRampToValueAtTime(0.0001, t + len);
    o.connect(amp); amp.connect(lp); lp.connect(env); env.connect(out);
    o.start(t); lfo.start(t); o.stop(t + len + 0.05); lfo.stop(t + len + 0.05);
    this.noise(len * 0.8, 0.08, { type: 'lowpass', f: 500, pos });
  },
  bonk(pos) { this.osc('sine', 190, 55, 0.18, 0.5, { pos }); this.noise(0.04, 0.2, { f: 1400, q: 3, pos }); },
  crit() { this.osc('square', 1500, 700, 0.09, 0.07); },
  step(pos) { this.noise(0.05, 0.05, { type: 'lowpass', f: 380, pos }); },
  throwS() { this.noise(0.16, 0.12, { f: 900, f1: 280, q: 1.5 }); },
  buy() { this.osc('square', 660, 990, 0.1, 0.06); this.coin(); },
  denied() { this.osc('square', 210, 150, 0.16, 0.07); },
  notify() { this.osc('sine', 880, 880, 0.1, 0.12); this.osc('sine', 1320, 1320, 0.14, 0.12, { delay: 0.08 }); },
  ouch() { this.osc('triangle', 520, 260, 0.2, 0.18); },
  levelup() {
    [523, 659, 784, 1047].forEach((f, i) => this.osc('square', f, f, 0.12, 0.07, { delay: i * 0.09 }));
    [523, 659, 784].forEach((f) => this.osc('triangle', f * 2, f * 2, 0.6, 0.06, { delay: 0.38 }));
  },
  siren() { for (let i = 0; i < 3; i++) { this.osc('sawtooth', 560, 900, 0.45, 0.06, { delay: i * 0.9 }); this.osc('sawtooth', 900, 560, 0.45, 0.06, { delay: i * 0.9 + 0.45 }); } },
  babble(pos, n = 5, base = 260) {
    for (let i = 0; i < n; i++) this.osc(i % 2 ? 'triangle' : 'square', base * rand(0.85, 1.35), base * rand(0.7, 1.2), 0.07, 0.05, { delay: i * 0.08, pos });
  },
  choir() {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime, out = this.dest(null, 1);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600; lp.connect(out);
    const g = c.createGain(); g.connect(lp);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 1.6); g.gain.setValueAtTime(0.16, t + 5); g.gain.linearRampToValueAtTime(0.0001, t + 7.5);
    for (const m of [48, 55, 60, 64, 67, 72]) for (const det of [-9, 0, 8]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12); o.detune.value = det;
      o.connect(g); o.start(t); o.stop(t + 7.6);
    }
    [72, 76, 79, 84, 88, 91].forEach((m, i) => this.osc('sine', 440 * Math.pow(2, (m - 69) / 12), 440 * Math.pow(2, (m - 69) / 12), 1.4, 0.07, { delay: 1 + i * 0.22 }));
  },
  startHum() {
    const c = this.ctx;
    this.humG = c.createGain(); this.humG.gain.value = 0.012; this.humG.connect(this.sfxG);
    for (const f of [100, 120, 240]) { const o = c.createOscillator(); o.frequency.value = f; o.connect(this.humG); o.start(); }
    setInterval(() => { if (G.mode === 'play' && Math.random() < 0.35) this.osc('sine', rand(1200, 1700), rand(700, 900), 0.09, 0.03); }, 1400);
  },
  setHum(on) { if (this.humG) this.humG.gain.value = on ? 0.012 : 0; },
  mnote(type, f, dur, vol, t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.musG); o.start(t); o.stop(t + dur + 0.05);
  },
  startMusic() {
    const c = this.ctx, beat = 60 / 94;
    const prog = [[48, [64, 67, 71, 74]], [45, [64, 67, 69, 72]], [50, [65, 69, 72, 76]], [43, [65, 67, 71, 74]]];
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    let step = 0, next = c.currentTime + 0.3;
    this.musT = setInterval(() => {
      if (next < c.currentTime - 0.1) next = c.currentTime + 0.05;
      while (next < c.currentTime + 0.35) {
        const bar = Math.floor(step / 8) % 4, s = step % 8, [bass, ch] = prog[bar];
        if (s === 0 || s === 3 || s === 4 || s === 7) this.mnote('triangle', mtof(bass + (s >= 4 ? 7 : 0)), beat * 0.5, 0.2, next);
        if (s === 0 || s === 3 || s === 5) for (const m of ch) this.mnote('sine', mtof(m), beat * 0.4, 0.035, next);
        if (Math.random() < 0.16) this.mnote('triangle', mtof(pick([76, 79, 81, 83, 84, 86])), beat * 0.5, 0.05, next);
        const s2 = c.createBufferSource(); s2.buffer = this.nb;
        const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
        const g = c.createGain(); g.gain.setValueAtTime(s % 2 ? 0.02 : 0.035, next); g.gain.exponentialRampToValueAtTime(0.0001, next + 0.05);
        s2.connect(hp); hp.connect(g); g.connect(this.musG); s2.start(next, Math.random()); s2.stop(next + 0.06);
        next += beat / 2; step++;
      }
    }, 100);
  },
};
