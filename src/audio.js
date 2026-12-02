// WebAudio synthesizer: gentle generative background music and distinct sound effects.
// No audio files were supplied, so everything here is synthesized at runtime.
export class Audio {
  constructor() {
    this.ctx = null; this.musicVol = 0.5; this.sfxVol = 0.7; this.track = null; this.timer = null; this.step = 0;
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.music = this.ctx.createGain(); this.music.gain.value = this.musicVol * 0.22; this.music.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.sfxVol * 0.5; this.sfx.connect(this.ctx.destination);
      if (this.pending) { const p = this.pending; this.pending = null; this.play(p); }
    } catch (e) { console.warn('Audio unavailable', e); }
  }
  setMusic(v) { this.musicVol = v; if (this.music) this.music.gain.value = v * 0.22; }
  setSfx(v) { this.sfxVol = v; if (this.sfx) this.sfx.gain.value = v * 0.5; }

  tone(freq, dur, { type = 'triangle', vol = 0.3, at = 0, dest, slide = 0, attack = 0.01 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, { vol = 0.2, at = 0, freq = 1200 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at, n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t);
  }
  sfxPlay(name) {
    const N = n => 440 * Math.pow(2, (n - 69) / 12);
    switch (name) {
      case 'menu': this.tone(N(84), 0.07, { vol: 0.12, type: 'sine' }); break;
      case 'back': this.tone(N(76), 0.07, { vol: 0.1, type: 'sine' }); break;
      case 'step': this.noise(0.05, { vol: 0.05, freq: 900 }); break;
      case 'talk': this.tone(N(79 + Math.floor(Math.random() * 4)), 0.04, { vol: 0.05, type: 'square' }); break;
      case 'encounter': [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => this.tone(N(n), 0.12, { at: i * 0.06, vol: 0.18, type: 'square' })); break;
      case 'hit': this.noise(0.18, { vol: 0.35, freq: 700 }); this.tone(220, 0.15, { type: 'square', vol: 0.15, slide: 0.5 }); break;
      case 'super': this.noise(0.25, { vol: 0.45, freq: 1500 }); this.tone(330, 0.25, { type: 'square', vol: 0.18, slide: 0.4 }); break;
      case 'weak': this.noise(0.12, { vol: 0.2, freq: 400 }); break;
      case 'miss': this.tone(N(70), 0.2, { vol: 0.1, slide: 0.7, type: 'sine' }); break;
      case 'buff': [67, 71, 74, 79].forEach((n, i) => this.tone(N(n), 0.12, { at: i * 0.05, vol: 0.14 })); break;
      case 'debuff': [79, 74, 71, 67].forEach((n, i) => this.tone(N(n), 0.12, { at: i * 0.05, vol: 0.14 })); break;
      case 'status': this.tone(N(70), 0.4, { vol: 0.15, type: 'sine', slide: 1.5 }); this.tone(N(74), 0.4, { vol: 0.1, at: 0.1, type: 'sine', slide: 0.6 }); break;
      case 'throw': this.tone(N(72), 0.3, { vol: 0.15, type: 'sine', slide: 2 }); break;
      case 'wobble': this.tone(N(64), 0.08, { vol: 0.2, type: 'square' }); break;
      case 'capture': [72, 76, 79, 84, 88].forEach((n, i) => this.tone(N(n), 0.25, { at: i * 0.09, vol: 0.18 })); break;
      case 'breakout': this.noise(0.25, { vol: 0.3, freq: 2000 }); this.tone(N(76), 0.2, { vol: 0.12, slide: 0.5 }); break;
      case 'heal': [72, 79, 76, 84, 88, 91].forEach((n, i) => this.tone(N(n), 0.3, { at: i * 0.11, vol: 0.14, type: 'sine' })); break;
      case 'levelup': [72, 76, 79, 84].forEach((n, i) => this.tone(N(n), 0.18, { at: i * 0.08, vol: 0.18, type: 'square' })); break;
      case 'evolve': for (let i = 0; i < 16; i++) this.tone(N(60 + i * 2), 0.2, { at: i * 0.12, vol: 0.12, type: 'sine' }); break;
      case 'evolved': [72, 76, 79, 84, 79, 84, 88, 91].forEach((n, i) => this.tone(N(n), 0.3, { at: i * 0.1, vol: 0.18 })); break;
      case 'faint': this.tone(N(67), 0.6, { vol: 0.15, slide: 0.4, type: 'sine' }); break;
      case 'item': [79, 84, 88].forEach((n, i) => this.tone(N(n), 0.18, { at: i * 0.08, vol: 0.16, type: 'sine' })); break;
      case 'run': [76, 72, 67].forEach((n, i) => this.tone(N(n), 0.1, { at: i * 0.06, vol: 0.12 })); break;
      case 'bump': this.tone(110, 0.08, { vol: 0.08, type: 'sine' }); break;
      case 'save': [84, 91].forEach((n, i) => this.tone(N(n), 0.15, { at: i * 0.1, vol: 0.14, type: 'sine' })); break;
    }
  }
  // Each species has its own little cry, deeper for later stages.
  cry(seed, stage = 1) {
    if (!this.ctx) return;
    const base = 520 + (seed % 9) * 45 - (stage - 1) * 70, types = ['triangle', 'square', 'sine'];
    const type = types[seed % 3];
    [0, 1, 2].forEach(i => this.tone(base * (1 + ((seed >> (i + 1)) % 5) * 0.12), 0.14, { at: i * 0.09, vol: 0.18, type, slide: i === 2 ? (seed % 2 ? 1.5 : 0.7) : 1 }));
  }
  // ---- music: small generative loops per mood ----
  play(trackId) {
    if (!this.ctx) { this.pending = trackId; return; }
    if (this.track === trackId) return;
    this.track = trackId; this.step = 0;
    clearInterval(this.timer);
    const T = TRACKS[trackId]; if (!T) return;
    const beat = 60 / T.bpm / 2;
    this.timer = setInterval(() => this.musicStep(T, beat), beat * 1000);
  }
  musicStep(T, beat) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const N = n => 440 * Math.pow(2, (n - 69) / 12);
    const s = this.step++;
    const chord = T.chords[Math.floor(s / 8) % T.chords.length];
    if (s % 8 === 0) for (const n of chord) this.tone(N(n + T.root - 12), beat * 7.5, { type: 'sine', vol: 0.12, dest: this.music, attack: 0.15 });
    if (s % 2 === 0) this.tone(N(chord[0] + T.root - 24), beat * 1.6, { type: 'triangle', vol: 0.16, dest: this.music });
    const mel = T.melody[s % T.melody.length];
    if (mel != null) this.tone(N(mel + T.root), beat * 1.6, { type: T.lead || 'triangle', vol: 0.1, dest: this.music });
  }
  stop() { clearInterval(this.timer); this.track = null; }
}
const TRACKS = {
  town:   { bpm: 92, root: 60, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [5, 9, 12]], melody: [12, null, 16, 14, 12, null, 9, null, 7, null, 9, 12, 14, null, null, null, 17, null, 16, 14, 12, null, 14, null, 16, null, 12, null, 9, null, null, null] },
  route:  { bpm: 112, root: 62, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], melody: [7, 9, 12, null, 14, 12, 9, null, 7, null, 4, 7, 9, null, null, null, 12, 14, 16, null, 19, 16, 14, null, 12, null, 9, 12, 7, null, null, null] },
  cave:   { bpm: 76, root: 57, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], melody: [12, null, null, 15, null, 14, null, null, 10, null, null, 12, null, null, null, null], lead: 'sine' },
  battle: { bpm: 150, root: 57, chords: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]], melody: [12, 12, 15, 12, 17, 15, 12, 10, 12, null, 15, 17, 19, 17, 15, 12], lead: 'square' },
  snow:   { bpm: 88, root: 65, chords: [[0, 4, 7], [2, 5, 9], [-3, 0, 4], [-5, -1, 2]], melody: [12, null, 14, null, 16, 19, null, 16, 14, null, 12, null, 11, null, null, null, 7, null, 9, 11, 12, null, 16, null, 14, null, 12, null, 9, null, null, null], lead: 'sine' },
  title:  { bpm: 84, root: 64, chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], melody: [12, null, 11, 12, 16, null, 14, null, 12, null, 9, null, 11, null, null, null], lead: 'sine' },
};
