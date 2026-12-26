// The grain solver. Runs in its own worker so nine thousand colliding bodies never hold up the page;
// the same class also runs directly if a worker cannot be started.
import { rng, TAU } from './util.js';

export class Grains {
  constructor(counts) {
    const n = (this.n = counts.reduce((a, b) => a + b, 0)), F = () => new Float32Array(n);
    this.x = F(); this.y = F(); this.px = F(); this.py = F(); this.h = F(); this.c = new Uint8Array(n); this.id = new Uint16Array(n);
    this.b = { x: F(), y: F(), px: F(), py: F(), h: F(), c: new Uint8Array(n), id: new Uint16Array(n) }; // the other half of a double buffer, used while sorting
    this.r = 0.00705; this.g = Math.ceil(1 / this.r) + 3; this.start = new Int32Array(this.g * this.g + this.g + 4); this.cell = new Int32Array(n);
    const r = rng(2022), ids = []; counts.forEach((k, i) => { for (let j = 0; j < k; j++) ids.push(i); });
    for (let i = n - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [ids[i], ids[j]] = [ids[j], ids[i]]; }
    let k = 0; const s = this.r * 2.02; // start as a settled heap
    for (let row = 0; k < n; row++) { const y = -0.985 + row * s * 0.87, w = Math.sqrt(Math.max(0, 0.985 ** 2 - y * y)); for (let x = -w + (row % 2) * this.r; x < w && k < n; x += s) { this.x[k] = x; this.y[k] = y; k++; } }
    this.px.set(this.x); this.py.set(this.y); this.c.set(ids); this.kinds = Uint8Array.from(ids); for (let i = 0; i < n; i++) this.id[i] = i;
    this.spin = 0; this.flow = 0; this.paddles = 8;
  }

  // put neighbours next to each other in memory, so each grain only looks at two short runs
  sort() {
    const { n, r, g, start, cell, b } = this, inv = 1 / (2 * r), { x, y, px, py, h, c, id } = this; start.fill(0);
    for (let i = 0; i < n; i++) { let a = ((x[i] + 1) * inv + 1) | 0, d = ((y[i] + 1) * inv + 1) | 0; a = a < 0 ? 0 : a >= g ? g - 1 : a; d = d < 0 ? 0 : d >= g ? g - 1 : d; const k = a + d * g; cell[i] = k; start[k + 1]++; }
    for (let k = 0, m = start.length - 1; k < m; k++) start[k + 1] += start[k];
    for (let i = n - 1; i >= 0; i--) { const j = --start[cell[i] + 1]; b.x[j] = x[i]; b.y[j] = y[i]; b.px[j] = px[i]; b.py[j] = py[i]; b.h[j] = h[i]; b.c[j] = c[i]; b.id[j] = id[i]; }
    this.b = { x, y, px, py, h, c, id }; Object.assign(this, { x: b.x, y: b.y, px: b.px, py: b.py, h: b.h, c: b.c, id: b.id });
    // start[k + 1] is now where cell k begins
  }

  touch(i, a, e, d2, r) {
    const { x, y, px, py } = this; let xi = x[i], yi = y[i];
    for (let j = a; j < e; j++) {
      const dx = x[j] - xi, dy = y[j] - yi, dd = dx * dx + dy * dy; if (dd >= d2 || dd < 1e-12) continue;
      const l = Math.sqrt(dd), il = 1 / l, pen = 2 * r - l, nx = dx * il, ny = dy * il, f = pen * 0.5; let ax = -nx * f, ay = -ny * f, bx = nx * f, by = ny * f;
      // rubbing: cancel part of the sideways slip
      const rx = x[j] + bx - px[j] - xi - ax + px[i], ry = y[j] + by - py[j] - yi - ay + py[i], m = pen * 0.9 + r * 0.02; let t = ry * nx - rx * ny; t = (t < -m ? -m : t > m ? m : t) * 0.42;
      xi += ax - ny * t; yi += ay + nx * t; x[j] += bx + ny * t; y[j] += by - nx * t;
    }
    x[i] = xi; y[i] = yi;
  }

  step(dt, om, pick, p) {
    const { n, r, g } = this, d2 = 4 * r * r, sub = 2, dts = Math.min(dt, 1 / 45) / sub, lim = 1 - r, cap = r * 1.7;
    for (let s = 0; s < sub; s++) {
      this.spin += om * dts; const gg = -2.9 * dts * dts, up = -gg * 0.85; let { x, y, px, py, h, c } = this;
      for (let i = 0; i < n; i++) { let vx = (x[i] - px[i]) * 0.9985, vy = (y[i] - py[i]) * 0.9985; const m = vx * vx + vy * vy; if (m > cap * cap) { const k = cap / Math.sqrt(m); vx *= k; vy *= k; } px[i] = x[i]; py[i] = y[i]; x[i] += vx; y[i] += vy + (c[i] === pick ? up : gg); }
      if (p.on) {
        const R = p.r, R2 = R * R, sx = p.vx * dts, sy = p.vy * dts, sp = Math.min(1, Math.sqrt(p.vx * p.vx + p.vy * p.vy) * 0.5), push = r * (0.35 + p.down * 1.1), hot = 0.012 + sp * 0.09 + p.down * 0.03;
        for (let i = 0; i < n; i++) { const dx = x[i] - p.x, dy = y[i] - p.y, q = dx * dx + dy * dy; if (q < R2) { const l = Math.sqrt(q) + 1e-5, f = 1 - l / R, a = (f * push) / l; x[i] += dx * a + sx * f * 0.8; y[i] += dy * a + sy * f * 0.8; h[i] = Math.min(1.5, h[i] + f * hot); } }
      }
      this.sort(); ({ x, y, px, py } = this); const st = this.start, pw = this.paddles / TAU, wv = om * dts;
      for (let it = 0; it < 2; it++) {
        for (let k = 0, kn = g * g; k < kn; k++) { const a = st[k + 1], e = st[k + 2]; if (a === e) continue; const e1 = st[k + 3], b0 = st[k + g], b1 = st[k + g + 3]; for (let i = a; i < e; i++) { if (i + 1 < e1) this.touch(i, i + 1, e1, d2, r); if (b0 < b1) this.touch(i, b0, b1, d2, r); } }
        for (let i = 0; i < n; i++) {
          const q = x[i] * x[i] + y[i] * y[i]; if (q < 0.748) continue; const l = Math.sqrt(q), nx = x[i] / l, ny = y[i] / l;
          // paddles fixed to the drum lift the grains
          let f = ((Math.atan2(ny, nx) - this.spin) * pw) % 1; if (f < 0) f += 1; if (f > 0.5) f -= 1; const arc = f / pw, w = 0.013 / l + r;
          if (arc < w && arc > -w) { const d = (w - Math.abs(arc)) * (arc > 0 ? 1 : -1) * l; x[i] -= ny * d; y[i] += nx * d; const v = wv * l; px[i] += (x[i] - px[i] + ny * v) * 0.5; py[i] += (y[i] - py[i] - nx * v) * 0.5; }
          if (l > lim) { x[i] = nx * lim; y[i] = ny * lim; const vt = (y[i] - py[i]) * nx - (x[i] - px[i]) * ny - wv, k = vt * 0.55; x[i] += ny * k; y[i] -= nx * k; }
        }
      }
    }
    this.dts = dts; this.dt = dt; this.om = om; this.pick = pick;
  }

  // writes x, y, heat for every grain in its own fixed place
  write(a) {
    const { n, x, y, px, py, h, c, id, om, dt, pick } = this, inv = 1 / this.dts, cool = Math.exp(-dt * 1.5), ease = Math.min(1, dt * 3.5); let flow = 0;
    for (let i = 0; i < n; i++) {
      const vx = (x[i] - px[i]) * inv + om * y[i], vy = (y[i] - py[i]) * inv - om * x[i], s = Math.sqrt(vx * vx + vy * vy); flow += s; let q = h[i] * cool + (s > 0.16 ? (s - 0.16) * dt * 2.1 : 0); if (q > 1.45) q = 1.45;
      if (pick >= 0) q += ((c[i] === pick ? 0.92 : q < 0.12 ? q : 0.12) - q) * ease; h[i] = q; const o = id[i] * 3; a[o] = x[i]; a[o + 1] = y[i]; a[o + 2] = q;
    }
    this.flow = flow / n;
  }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let g; self.onmessage = ({ data: m }) => { if (m.counts) { g = new Grains(m.counts); return; } g.step(m.dt, m.om, m.pick, m.p); g.write(m.a); self.postMessage({ a: m.a, spin: g.spin, flow: g.flow }, [m.a.buffer]); };
}
