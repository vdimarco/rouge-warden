// Rootfall sound: every effect and both tunes are made with Web Audio in the page. The melodies are original.
// The context starts on the first press, suspends when the page is hidden, and schedules nothing while hidden.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null; this.master = null; this.music = null; this.sfx = null;
    this.vol = { master: 0.8, music: 0.5, sfx: 0.8 };
    try { const s = JSON.parse(localStorage.getItem("rootfall.sound") || "null"); if (s) Object.assign(this.vol, s); } catch (e) { /* storage off */ }
    this.song = null; this.step = 0; this.nextT = 0; this.timer = null; this.heat = 0; this.last = new Map();
    document.addEventListener("visibilitychange", () => this.onVis());
  }
  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(this.master);
      this.music = this.ctx.createGain(); this.music.connect(comp);
      this.sfx = this.ctx.createGain(); this.sfx.connect(comp);
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
      window.__rootfallAudio = this.ctx;
    }
    if (this.ctx.state === "suspended" && !document.hidden) this.ctx.resume();
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 60);
  }
  apply() {
    if (!this.ctx) return;
    this.master.gain.value = this.vol.master; this.music.gain.value = this.vol.music * 0.55; this.sfx.gain.value = this.vol.sfx;
    try { localStorage.setItem("rootfall.sound", JSON.stringify(this.vol)); } catch (e) { /* storage off */ }
  }
  onVis() {
    if (!this.ctx) return;
    if (document.hidden) this.ctx.suspend();
    else { this.ctx.resume(); this.nextT = this.ctx.currentTime + 0.1; }
  }

  // ---------------------------------------------------------- building blocks
  tone(f, t, dur, { type = "triangle", vol = 0.3, attack = 0.005, to = null, dest = this.sfx, filter = null } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filter) { const fl = c.createBiquadFilter(); fl.type = filter.type || "lowpass"; fl.frequency.value = filter.f; fl.Q.value = filter.q || 0.7; o.connect(fl); node = fl; }
    node.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(t, dur, { vol = 0.3, f = 1200, type = "bandpass", q = 1, to = null, dest = this.sfx, attack = 0.003 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  // ---------------------------------------------------------- effects
  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const vol = o.vol ?? 1; if (vol <= 0.02) return;
    // the same sound no more than once every 40 ms
    const now = this.ctx.currentTime, key = name + (o.key || "");
    if (now - (this.last.get(key) || 0) < (o.gap ?? 0.04)) return; this.last.set(key, now);
    const t = now + 0.005, v = (x) => x * vol;
    switch (name) {
      case "ui": this.tone(1046, t, 0.06, { type: "square", vol: v(0.06), filter: { f: 3000 } }); break;
      case "select": this.tone(784, t, 0.07, { vol: v(0.15) }); this.tone(1175, t + 0.06, 0.1, { vol: v(0.15) }); break;
      case "back": this.tone(660, t, 0.07, { vol: v(0.12) }); this.tone(440, t + 0.05, 0.1, { vol: v(0.12) }); break;
      case "error": this.tone(220, t, 0.12, { type: "square", vol: v(0.06), filter: { f: 900 } }); this.tone(196, t + 0.1, 0.14, { type: "square", vol: v(0.06), filter: { f: 900 } }); break;
      case "move": this.tone(520, t, 0.05, { vol: v(0.05) }); break;
      case "swing": this.noise(t, 0.12, { vol: v(0.12), f: 1800, to: 600, q: 0.8 }); break;
      case "hit": this.noise(t, 0.08, { vol: v(0.22), f: 900, q: 1.2 }); this.tone(140, t, 0.1, { type: "sine", vol: v(0.25), to: 70 }); break;
      case "shot": this.noise(t, 0.1, { vol: v(0.1), f: 3500, to: 1500, type: "highpass" }); break;
      case "tower": this.tone(110, t, 0.25, { type: "sine", vol: v(0.35), to: 55 }); this.noise(t, 0.15, { vol: v(0.12), f: 400 }); break;
      case "magic": this.tone(880, t, 0.25, { type: "sine", vol: v(0.15), to: 220 }); break;
      case "fire": this.noise(t, 0.45, { vol: v(0.3), f: 500, to: 2400, type: "lowpass", attack: 0.03 }); this.tone(180, t, 0.3, { type: "sawtooth", vol: v(0.06), to: 90, filter: { f: 800 } }); break;
      case "nature": [0, 4, 7, 12].forEach((s, i) => this.tone(midi(74 + s), t + i * 0.05, 0.4, { type: "sine", vol: v(0.1) })); break;
      case "wind": this.noise(t, 0.6, { vol: v(0.25), f: 600, to: 2500, q: 2, attack: 0.08 }); break;
      case "stone": this.tone(80, t, 0.4, { type: "sine", vol: v(0.45), to: 40 }); this.noise(t, 0.3, { vol: v(0.25), f: 300, type: "lowpass" }); break;
      case "dusk": this.tone(330, t, 0.4, { type: "sine", vol: v(0.12), to: 660 }); this.tone(331, t, 0.4, { type: "sine", vol: v(0.08), to: 990 }); break;
      case "blink": this.tone(600, t, 0.18, { type: "sine", vol: v(0.15), to: 1800 }); break;
      case "burst": this.noise(t, 0.6, { vol: v(0.45), f: 200, to: 60, type: "lowpass" }); this.tone(90, t, 0.5, { type: "sine", vol: v(0.4), to: 35 }); break;
      case "heal": [0, 7, 12, 16].forEach((s, i) => this.tone(midi(79 + s), t + i * 0.06, 0.35, { type: "sine", vol: v(0.08) })); break;
      case "gold": this.tone(1568, t, 0.08, { type: "square", vol: v(0.05), filter: { f: 5000 } }); this.tone(2093, t + 0.06, 0.16, { type: "square", vol: v(0.05), filter: { f: 5000 } }); break;
      case "level": [0, 4, 7, 12, 16].forEach((s, i) => this.tone(midi(67 + s), t + i * 0.07, 0.3, { type: "triangle", vol: v(0.14) })); break;
      case "death": this.tone(440, t, 0.6, { type: "triangle", vol: v(0.2), to: 110 }); this.noise(t, 0.3, { vol: v(0.1), f: 700 }); break;
      case "creepDeath": this.tone(500, t, 0.18, { type: "triangle", vol: v(0.08), to: 200 }); break;
      case "kill": [0, 7, 12].forEach((s) => this.tone(midi(62 + s), t, 0.9, { type: "triangle", vol: v(0.12) })); this.tone(midi(74), t + 0.15, 0.8, { type: "sine", vol: v(0.12) }); break;
      case "fall": [0, 3, 7].forEach((s) => this.tone(midi(50 + s), t, 1.2, { type: "sawtooth", vol: v(0.06), filter: { f: 900 } })); this.tone(60, t, 1, { type: "sine", vol: v(0.4), to: 30 }); break;
      case "recall": this.tone(392, t, 1.2, { type: "sine", vol: v(0.08), to: 784 }); break;
      case "buy": this.tone(988, t, 0.06, { type: "square", vol: v(0.05), filter: { f: 4000 } }); this.tone(1319, t + 0.05, 0.12, { type: "square", vol: v(0.05), filter: { f: 4000 } }); break;
      case "victory": [[62, 0], [66, 0.18], [69, 0.36], [74, 0.54], [78, 0.9]].forEach(([n, d]) => this.tone(midi(n), t + d, 1.1, { type: "triangle", vol: v(0.18) })); break;
      case "defeat": [[69, 0], [65, 0.3], [62, 0.6], [57, 0.9]].forEach(([n, d]) => this.tone(midi(n), t + d, 1.1, { type: "triangle", vol: v(0.15) })); break;
      case "horn": this.tone(midi(50), t, 1.4, { type: "sawtooth", vol: v(0.1), attack: 0.15, filter: { f: 700 } }); this.tone(midi(57), t + 0.2, 1.3, { type: "sawtooth", vol: v(0.08), attack: 0.15, filter: { f: 700 } }); break;
    }
  }

  // ---------------------------------------------------------- music
  playSong(name) { if (this.song === name) return; this.song = name; this.step = 0; if (this.ctx) this.nextT = this.ctx.currentTime + 0.15; }
  setHeat(h) { this.heat = Math.max(this.heat * 0.97, h); }
  schedule() {
    if (!this.ctx || !this.song || document.hidden || this.ctx.state !== "running") return;
    const ahead = this.ctx.currentTime + 0.25;
    if (this.nextT < this.ctx.currentTime - 0.5) this.nextT = this.ctx.currentTime + 0.05;
    while (this.nextT < ahead) { this.note(this.nextT, this.step); this.step++; this.nextT += this.song === "title" ? 0.21 : 0.25; }
    this.heat *= 0.995;
  }
  note(t, i) {
    const m = this.music;
    // D dorian. Chords: Dm, C, Bb, C. Sixteen steps a bar.
    const bar = Math.floor(i / 16) % 4, s = i % 16;
    const roots = [50, 48, 46, 48], chord = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]][bar];
    if (this.song === "title") {
      const mel = [
        [74, null, 77, 79, 81, null, 79, 77, 76, null, 74, null, 72, 74, null, null],
        [72, null, 76, 79, 79, null, 77, 76, 74, null, 72, null, 74, 76, null, null],
        [70, null, 74, 77, 81, null, 82, 81, 79, null, 77, null, 76, 77, null, null],
        [79, null, 76, 72, 74, null, 76, 77, 76, null, 74, 72, 74, null, null, null],
      ][bar];
      if (mel[s]) this.tone(midi(mel[s]), t, 0.5, { type: "triangle", vol: 0.16, dest: m });
      if (s % 4 === 0) chord.forEach((c) => this.tone(midi(roots[bar] + 12 + c), t, 0.9, { type: "sine", vol: 0.05, attack: 0.05, dest: m }));
      if (s === 0 || s === 8) this.tone(midi(roots[bar] - 12), t, 0.7, { type: "triangle", vol: 0.2, dest: m });
      if (s % 2 === 1) this.tone(midi(roots[bar] + 24 + chord[(s >> 1) % 3]), t, 0.18, { type: "sine", vol: 0.035, dest: m });
      if (s === 4 || s === 12) this.noise(t, 0.08, { vol: 0.06, f: 6000, type: "highpass", dest: m });
    } else if (this.song === "match") {
      const h = Math.min(1, this.heat);
      if (s % 8 === 0) chord.forEach((c) => this.tone(midi(roots[bar] + 12 + c), t, 2.2, { type: "sine", vol: 0.04, attack: 0.3, dest: m }));
      if (s === 0 || s === 10) this.tone(midi(roots[bar] - 12), t, 0.6, { type: "triangle", vol: 0.12 + h * 0.08, dest: m });
      const arp = [0, 7, 12, 7, 3, 7, 12, 15];
      if (s % 2 === 0) this.tone(midi(roots[bar] + 24 + arp[(s >> 1) % 8] + (chord[1] === 4 && arp[(s >> 1) % 8] === 3 ? 1 : 0)), t, 0.3, { type: "triangle", vol: 0.03 + h * 0.03, dest: m });
      if (s % 4 === 0) this.tone(70, t, 0.18, { type: "sine", vol: 0.12 + h * 0.25, to: 40, dest: m });
      if (h > 0.3 && s % 4 === 2) this.noise(t, 0.06, { vol: 0.04 + h * 0.06, f: 5000, type: "highpass", dest: m });
      if (h > 0.6 && (s === 6 || s === 14)) this.noise(t, 0.12, { vol: 0.12 * h, f: 1500, q: 0.7, dest: m });
    } else if (this.song === "end") {
      if (s % 8 === 0) chord.forEach((c) => this.tone(midi(roots[bar] + 12 + c), t, 2.4, { type: "sine", vol: 0.05, attack: 0.4, dest: m }));
    }
  }
}
