// All sound is made here, from oscillators and noise. No recordings.
export const midi = n => 440 * 2 ** ((n - 69) / 12);
class Sound {
  init() {
    if (this.ctx) { this.ctx.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C({ latencyHint: 'interactive' }); this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 5; this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.out.connect(this.master).connect(c.destination);
    this.music = c.createGain(); this.fx = c.createGain(); this.music.connect(this.out); this.fx.connect(this.out);
    const n = c.sampleRate, noise = this.noiseBuf = c.createBuffer(1, n * 2, n), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, n * 2.4, n); for (let k = 0; k < 2; k++) { const b = ir.getChannelData(k); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.2; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.5; this.verb.connect(vg).connect(this.out); c.resume?.();
  }
  mute(m) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03); }
  get now() { return this.ctx ? this.ctx.currentTime : performance.now() / 1000; }
  duck(v, s = 0.3) { if (this.ctx) this.music.gain.setTargetAtTime(v, this.ctx.currentTime, s); }
  // One shaped note. f can glide to `to`; cut is a low-pass that can glide to `cutTo`.
  tone({ f = 440, to, at = this.now, dur = 0.3, type = 'sine', vol = 0.2, attack = 0.004, hold = 0, cut, cutTo, q = 1, wet = 0, bus = this.fx, det = 0, pan = 0 }) { if (!(vol > 0.0005)) return;
    const c = this.ctx; if (!c) return; at = Math.max(at, c.currentTime); const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur); o.detune.value = det;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + attack); if (hold) g.gain.setValueAtTime(vol, at + attack + hold); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + dur); this.route(o, g, { at, dur: attack + hold + dur, cut, cutTo, q, wet, bus, pan }); o.start(at); o.stop(at + attack + hold + dur + 0.05);
  }
  noise({ at = this.now, dur = 0.2, vol = 0.2, attack = 0.002, cut = 2000, cutTo, q = 1, kind = 'bandpass', wet = 0, bus = this.fx, pan = 0 }) { if (!(vol > 0.0005)) return;
    const c = this.ctx; if (!c) return; at = Math.max(at, c.currentTime); const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + dur);
    this.route(s, g, { at, dur: attack + dur, cut, cutTo, q, kind, wet, bus, pan }); s.start(at, Math.random()); s.stop(at + attack + dur + 0.05);
  }
  route(src, g, { at, dur, cut, cutTo, q, kind = 'lowpass', wet, bus, pan }) {
    const c = this.ctx; let n = src; if (cut) { const b = c.createBiquadFilter(); b.type = kind; b.Q.value = q; b.frequency.setValueAtTime(cut, at); if (cutTo) b.frequency.exponentialRampToValueAtTime(cutTo, at + dur); n.connect(b); n = b; } n.connect(g); let o = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); o = p; } o.connect(bus); if (wet) { const w = c.createGain(); w.gain.value = wet; o.connect(w).connect(this.verb); }
  }
  // Long steady noise with its own volume and pitch, for wind and crowds. Returns set(vol, cut).
  bed(cut, q = 0.7, kind = 'bandpass') { const c = this.ctx; if (!c) return () => {}; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; b.type = kind; b.frequency.value = cut; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(this.fx); s.start(); return (v, f) => { g.gain.setTargetAtTime(v, c.currentTime, 0.12); if (f) b.frequency.setTargetAtTime(f, c.currentTime, 0.12); }; }

  // ---------- Instruments ----------
  kick(at, v = 0.7) { this.tone({ f: 130, to: 42, at, dur: 0.22, vol: v, bus: this.music }); this.noise({ at, dur: 0.02, vol: v * 0.25, cut: 3500, bus: this.music }); }
  snare(at, v = 0.3) { this.noise({ at, dur: 0.15, vol: v, cut: 2400, q: 0.6, wet: 0.2, bus: this.music }); this.tone({ f: 210, to: 150, at, dur: 0.09, type: 'triangle', vol: v * 0.8, bus: this.music }); }
  clap(at, v = 0.25) { [0, 0.011, 0.024].forEach(d => this.noise({ at: at + d, dur: 0.09, vol: v, cut: 1500, q: 1.2, wet: 0.3, bus: this.music })); }
  hat(at, v = 0.08, dur = 0.04) { this.noise({ at, dur, vol: v, cut: 8500, kind: 'highpass', bus: this.music, pan: 0.2 }); }
  taiko(at, v = 0.7, f = 92) { this.tone({ f: f * 1.7, to: f * 0.62, at, dur: 0.42, vol: v, wet: 0.35, bus: this.music }); this.tone({ f: f * 3.1, to: f * 1.4, at, dur: 0.1, type: 'triangle', vol: v * 0.3, bus: this.music }); this.noise({ at, dur: 0.05, vol: v * 0.35, cut: 900, bus: this.music, wet: 0.2 }); }
  bass(at, n, dur = 0.2, v = 0.26) { this.tone({ f: midi(n), at, dur, hold: dur * 0.3, type: 'sawtooth', vol: v, cut: 700, cutTo: 160, q: 3, bus: this.music }); this.tone({ f: midi(n), at, dur, hold: dur * 0.3, vol: v * 0.8, bus: this.music }); }
  pluck(at, n, v = 0.13, pan = 0, dur = 0.5) { this.tone({ f: midi(n), at, dur, type: 'triangle', vol: v, wet: 0.35, bus: this.music, pan }); this.tone({ f: midi(n), at, dur: dur * 0.35, type: 'sawtooth', vol: v * 0.35, cut: 3800, cutTo: 500, bus: this.music, pan }); }
  bell(at, n, v = 0.1, pan = 0, bus = this.music) { const f = midi(n); this.tone({ f, at, dur: 1.1, vol: v, wet: 0.6, bus, pan }); this.tone({ f: f * 2.76, at, dur: 0.35, vol: v * 0.3, wet: 0.4, bus, pan }); this.tone({ f: f * 5.4, at, dur: 0.12, vol: v * 0.14, bus, pan }); }
  lead(at, n, dur = 0.25, v = 0.1) { for (const det of [-9, 8]) this.tone({ f: midi(n), at, dur: dur * 0.6, hold: dur * 0.5, attack: 0.012, type: 'sawtooth', vol: v * 0.6, cut: 2600, cutTo: 1200, q: 1.5, det, wet: 0.4, bus: this.music, pan: det / 40 }); }
  pad(at, notes, dur, v = 0.045) { notes.forEach((n, i) => { for (const det of [-6, 7]) this.tone({ f: midi(n), at, dur: 0.8, hold: Math.max(0.05, dur - 0.7), attack: 0.35, type: 'sawtooth', vol: v, cut: 900, cutTo: 1300, det, wet: 0.5, bus: this.music, pan: (i - 1) * 0.35 }); }); }
  // Plays song.step(i, time) on every sixteenth note, scheduled a little ahead.
  play(song, from = 0) {
    this.stop(); if (!this.ctx) return null; const step = 60 / song.bpm / 4, run = this.run = { song, i: from, t0: this.now + (song.lead ?? 0.12) - from * step, step };
    const pump = () => { if (this.run !== run) return; while (run.t0 + run.i * run.step < this.now + 0.16) { const at = run.t0 + run.i * run.step; if (at > this.now - 0.1) song.step(run.i, at, this); run.i++; if (song.length && run.i >= song.length) { this.run = null; return; } } run.timer = setTimeout(pump, 40); }; pump(); return run;
  }
  stop() { if (this.run) clearTimeout(this.run.timer); this.run = null; }
  // ---------- Menu sounds ----------
  pick() { this.tone({ f: 520, to: 780, dur: 0.12, type: 'triangle', vol: 0.16 }); }
  hover() { this.tone({ f: 700, dur: 0.05, vol: 0.05 }); }
  count(last) { this.tone({ f: last ? 880 : 440, dur: last ? 0.5 : 0.2, type: 'triangle', vol: 0.2, wet: 0.3 }); }
  fanfare(notes = [60, 64, 67, 72, 76, 79]) { notes.forEach((n, i) => this.bell(this.now + i * 0.09, n + 12, 0.16, (i - 2.5) / 5, this.fx)); }
}
export const snd = new Sound();
