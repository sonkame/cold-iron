// Every sound is synthesised here: struck bars, plucked strings and a slow drone, with wind and sand if they are turned up. Nothing is sampled.
import { clamp } from './util.js';

const SCALE = [0, 3, 5, 7, 10]; // minor pentatonic, in semitones
export const note = (deg, root = 73.42) => root * Math.pow(2, (Math.floor(deg / 5) * 12 + SCALE[((deg % 5) + 5) % 5]) / 12);

// How loud things are. 0 is silent, and doubling a number is a clear step up.
const BREEZE = 0.2;   // the wind
const MOVES = 0.38;   // the air you push about yourself, with the mouse or by scrolling
const HUM = 0.1;      // the low drone under everything
const HITS = 0.6;     // struck metal
const STRINGS = 0.16; // the harp
const ENDINGS = 0.2;  // the chord when an ending is chosen
const SAND = 0;       // the grains in the drum. Off, because it hissed; 0.25 is a soft pouring sound

export class Audio {
  constructor() { this.on = false; this.last = 0; this.level = 0.6; }
  // the volume slider, 0 to 1. 0.6 is the level everything above was balanced at; the curve is squared because ears hear it that way
  volume(v) { this.level = clamp(v); if (this.on) this.out.gain.setTargetAtTime(this.gain(), this.ctx.currentTime, 0.05); }
  gain() { return 0.85 * Math.pow(this.level / 0.6, 2); }
  async start() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return false; const c = (this.ctx = new C());
      this.out = c.createGain(); this.out.gain.value = 0; const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; this.out.connect(comp).connect(c.destination);
      // a long stone room
      const len = c.sampleRate * 4.2, ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len, w = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 900 ? i / 900 : 1); lp += (w - lp) * (0.55 - 0.45 * t); d[i] = lp; } }
      this.room = c.createConvolver(); this.room.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.55; const dull = c.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 900; dull.Q.value = 0.5; this.room.connect(dull).connect(wet).connect(this.out); // echoes lose their top, so they fade instead of hissing
      this.dry = c.createGain(); this.dry.connect(this.out); this.send = c.createGain(); this.send.gain.value = 0.8; this.send.connect(this.room);
      if (SAND) this.makeSand(c);
      if (BREEZE || MOVES) this.makeBreeze(c);
      // The hum: three plain tones in exact 2:3:4 steps. Tones that are even slightly off beat against each other, and that beating is heard as a slow woosh, woosh.
      this.pads = [73.42, 110.13, 146.84].map((f) => { const g = c.createGain(), lp = c.createBiquadFilter(), o = c.createOscillator(); g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.5; o.type = 'triangle'; o.frequency.value = f; o.connect(lp).connect(g).connect(this.dry); o.start(); return { g: g.gain }; });
      this.strings = new Map();
    }
    await this.ctx.resume(); this.on = true; this.out.gain.setTargetAtTime(this.gain(), this.ctx.currentTime, 0.4); return true;
  }
  stop() { this.on = false; if (this.ctx) this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); }

  makeSand(c) {
    const nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = nb.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.02) * 1.6; }
    const bed = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = 0.9 + Math.random() * 0.2; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.dry); g.connect(this.send); s.start(0, Math.random() * 3); return { f: fl.frequency, g: g.gain }; };
    this.grit = bed('bandpass', 850, 0.4);
  }

  makeBreeze(c) {
    // The breeze: soft noise, different in each ear, trimmed at both ends so it can neither rumble nor hiss. The top is cut twice over,
    // because anything steady up there sounds like a badly tuned radio.
    // The end of the loop is faded into its beginning, so the seam cannot be heard.
    const sr = c.sampleRate, n = sr * 11, x = sr, air = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) { const o = air.getChannelData(ch), a = new Float32Array(n + x); let p0 = 0, p1 = 0, p2 = 0; for (let i = 0; i < n + x; i++) { const w = Math.random() * 2 - 1; p0 = 0.997 * p0 + w * 0.029; p1 = 0.985 * p1 + w * 0.032; p2 = 0.95 * p2 + w * 0.048; a[i] = p0 + p1 + p2 + w * 0.02; } for (let i = 0; i < n; i++) { const k = i < x ? i / x : 1; o[i] = a[i] * Math.sqrt(k) + (i < x ? a[n + i] * Math.sqrt(1 - k) : 0); } }
    const breeze = (lo, hi) => { const s = c.createBufferSource(), h = c.createBiquadFilter(), l = c.createBiquadFilter(), l2 = c.createBiquadFilter(), g = c.createGain(); s.buffer = air; s.loop = true; h.type = 'highpass'; h.frequency.value = lo; h.Q.value = 0.5; l.type = 'lowpass'; l.frequency.value = hi; l.Q.value = 0.5; l2.type = 'lowpass'; l2.frequency.value = hi * 1.6; l2.Q.value = 0.5; g.gain.value = 0; s.connect(h).connect(l).connect(l2).connect(g); g.connect(this.dry); g.connect(this.send); s.start(0, Math.random() * 10); return { f: l.frequency, g: g.gain }; };
    this.breeze = breeze(130, 420); this.grass = breeze(700, 1500);
    // The same noise through one soft, wide band, which gives it a pitch: the voice of the wind, a swish that follows the mouse, and a deeper rush for scrolling.
    const band = (hz, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), l = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); s.buffer = air; s.loop = true; b.type = 'bandpass'; b.frequency.value = hz; b.Q.value = q; l.type = 'lowpass'; l.frequency.value = 1500; l.Q.value = 0.5; g.gain.value = 0; s.connect(b).connect(l).connect(g).connect(p); p.connect(this.dry); p.connect(this.send); s.start(0, Math.random() * 10); return { f: b.frequency, g: g.gain, pan: p.pan }; };
    this.voice = band(420, 1.3); this.swish = band(520, 1); this.rush = band(260, 0.9);
  }

  // a metal bar: the partials of a free bar, each fading at its own speed
  strike(size = 0.5, power = 0.6, pan = 0) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime; if (t - this.last < 0.025) return; this.last = t;
    const f = 180 * Math.pow(2, (1 - size) * 2.3) * (0.985 + Math.random() * 0.03), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = clamp(pan, -0.8, 0.8); g.connect(p); p.connect(this.dry); p.connect(this.send);
    [1, 2.756, 5.404, 8.933, 13.34].forEach((r, i) => { if (f * r > 15000) return; const o = c.createOscillator(), e = c.createGain(), dur = (3.6 * (0.4 + size)) / (1 + i * 0.95); o.frequency.value = f * r; o.detune.value = Math.random() * 6; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime((HITS * power * 0.23 * Math.pow(0.62 + power * 0.25, i)) / (1 + i * 0.25), t + 0.002); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(e).connect(g); o.start(t); o.stop(t + dur + 0.05); });
    const n = c.createBufferSource(), nl = (c.sampleRate * 0.03) | 0, b = c.createBuffer(1, nl, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < nl; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / nl, 4); n.buffer = b; const ng = c.createGain(); ng.gain.value = HITS * power * 0.35; const nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 1800; n.connect(nf).connect(ng).connect(this.dry); n.start(t); // kept out of the echo, where it would hiss
  }

  // a plucked wire (Karplus–Strong), rendered once per pitch and reused
  pluck(freq, power = 0.6, pan = 0) {
    if (!this.on) return; const c = this.ctx, now = c.currentTime, key = Math.round(freq * 10);
    // Sweeping across the strings plays many notes at once. The faster they come, the softer each one is, so a strum never piles up.
    this.busy = (this.busy || 0) * Math.exp((this.lastPluck - now) / 0.9 || 0) + 1; this.lastPluck = now;
    const soft = STRINGS / Math.pow(this.busy, 0.8); let b = this.strings.get(key);
    if (!b) { const sr = c.sampleRate, N = Math.max(2, Math.round(sr / freq)), len = (sr * 3.4) | 0; b = c.createBuffer(1, len, sr); const d = b.getChannelData(0), z = new Float32Array(N); let lp = 0; for (let i = 0; i < N; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.55; z[i] = lp; } let k = 0; for (let i = 0; i < len; i++) { const m = (k + 1) % N, v = z[k]; d[i] = v * (1 - i / len); z[k] = (z[k] * 0.52 + z[m] * 0.48) * 0.9975; k = m; } if (this.strings.size > 60) this.strings.clear(); this.strings.set(key, b); }
    const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = clamp(pan, -0.8, 0.8); s.buffer = b; f.type = 'lowpass'; f.frequency.value = 500 + power * 800; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(soft * (0.35 + power * 0.55), now + 0.012); s.connect(f).connect(g).connect(p); p.connect(this.dry); p.connect(this.send); s.start();
  }

  swell(kind) { // a soft chord that fades in and out in one place: no rising pitch and no opening filter, which together make a woosh
    if (!this.on) return; const c = this.ctx, t = c.currentTime, set = kind === 'mend' ? [146.84, 220.26, 293.68, 367.1] : kind === 'stars' ? [220.26, 330.39, 440.52, 660.78] : [73.42, 110.13, 146.84, 176.21];
    set.forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 800; l.Q.value = 0.5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((ENDINGS * 0.09) / (1 + i * 0.3), t + 2.2 + i * 0.3); g.gain.setTargetAtTime(0, t + 3.4 + i * 0.3, 1.5); o.connect(l).connect(g); g.connect(this.dry); g.connect(this.send); o.start(t); o.stop(t + 14); });
    setTimeout(() => this.strike(1, 0.2), 1700);
  }

  // Called every frame with what the world is doing. `hand` and `fall` are how fast the mouse and the page are moving, 0 to 1,
  // already eased in main.js so they swell and fade and never snap. `side` is where the mouse is, -1 to 1.
  update({ gust, grit, dark, hand = 0, fall = 0, side = 0 }) {
    if (!this.on) return; const t = this.ctx.currentTime, s = (p, v, k) => p.setTargetAtTime(v, t, k);
    if (BREEZE) { // gusts: three slow waves that never line up, so they come unevenly. There is always some air between them
      const w = clamp(0.5 + 0.24 * Math.sin(t * 0.47) + 0.2 * Math.sin(t * 0.83 + 1.3) + 0.14 * Math.sin(t * 0.31 + 4)), blow = 0.3 + 0.7 * Math.pow(w, 1.4), force = Math.pow(gust, 0.45), v = BREEZE * force;
      s(this.breeze.g, v * blow, 0.9); s(this.breeze.f, 340 + 160 * w + 40 * force, 1.2);
      s(this.voice.g, v * 0.55 * blow * blow, 0.9); s(this.voice.f, 330 + 250 * w + 50 * force, 1.2);
      s(this.grass.g, v * 0.3 * blow * w, 0.7);
    }
    if (MOVES) { // the faster you go, the fuller and slightly higher it gets. Softer in still places, where it would stand out
      const m = MOVES * Math.min(1, Math.pow(gust, 0.35)); s(this.swish.g, m * hand, 0.09); s(this.swish.f, 400 + 380 * hand, 0.15); if (this.swish.pan) s(this.swish.pan, clamp(side, -1, 1) * 0.6, 0.12);
      s(this.rush.g, m * 1.3 * fall, 0.12); s(this.rush.f, 210 + 260 * fall, 0.2);
    }
    if (SAND) s(this.grit.g, SAND * 0.16 * (grit / (grit + 0.6)), 0.7);
    this.pads.forEach((p) => s(p.g, HUM * (0.016 + 0.013 * dark), 2.5)); // steady: it only settles to a new level from place to place
  }
}
