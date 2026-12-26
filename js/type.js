// The words are loose. Letters and whole words sit on springs, take the same wind as everything else,
// and can be picked up and thrown. They always find their way back, so the text stays readable.
import { clamp } from './util.js';

export class Type {
  constructor(wind) { this.wind = wind; this.items = []; this.held = null; this.s = [0, 0]; this.vis = []; }

  // data-loose="letters" for headings, "words" for paragraphs
  split(root) {
    root.querySelectorAll('[data-loose]').forEach((el) => {
      const letters = el.dataset.loose === 'letters';
      if (letters && !el.hasAttribute('aria-label') && /^H\d$/.test(el.tagName)) el.setAttribute('aria-label', el.textContent.trim());
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
      for (const n of nodes) {
        const frag = document.createDocumentFragment();
        for (const part of n.textContent.split(/(\s+)/)) {
          if (!part) continue; if (/^\s+$/.test(part)) { frag.append(' '); continue; }
          const w = document.createElement('span'); w.className = 'w'; if (letters) { w.setAttribute('aria-hidden', 'true'); for (const ch of part) { const l = document.createElement('span'); l.className = 'l'; l.textContent = ch; w.append(l); this.add(l, 1); } } else { w.classList.add('l'); w.textContent = part; this.add(w, 0.45); }
          frag.append(w);
        }
        n.replaceWith(frag);
      }
    });
  }
  add(el, loose) { const o = { el, loose, x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, hx: 0, hy: 0, k: 46 + Math.random() * 34, m: 0.7 + Math.random() * 0.7, live: false, heat: 0 }; el._t = o; this.items.push(o); }

  measure(scrollY) { // home positions, with every transform taken off first
    for (const o of this.items) if (o.live) { o.el.style.transform = ''; }
    for (const o of this.items) { const b = o.el.getBoundingClientRect(); o.hx = b.left + b.width / 2; o.hy = b.top + b.height / 2; o.sy = scrollY; o.stick = o.el.closest('.stick'); o.w = b.width; }
  }

  grab(el, x, y) { const o = el._t; if (!o) return false; this.held = o; this.gx = x; this.gy = y; this.lx = x; this.ly = y; this.bx = o.x; this.by = o.y; el.classList.add('held'); return true; }
  move(x, y) { if (this.held) { this.lx = x; this.ly = y; } }
  drop() { if (this.held) { this.held.el.classList.remove('held'); this.held.free = 1; this.held = null; } }

  // stickOffset(el) gives how far a pinned block has travelled since it was measured
  step(dt, scrollY, ptr, W, H, vel, stickOffset) {
    const { s, wind } = this, on = ptr.on;
    for (const o of this.items) {
      const y = o.hy - (scrollY - o.sy) + (o.stick ? stickOffset(o.stick) : 0), held = o === this.held;
      const near = y > -260 && y < H + 260; if (near !== o.near) { o.near = near; o.el.style.willChange = near ? 'transform' : ''; } // own layer only while it can be seen
      if (!held && (y < -80 || y > H + 80)) { if (o.live) { o.live = false; o.el.style.transform = ''; o.x = o.y = o.r = o.vx = o.vy = o.vr = 0; } continue; }
      const px = (o.hx + o.x) / W, py = 1 - (y + o.y) / H; let ax = 0, ay = 0, ar = 0;
      if (held) { ax = (this.bx + this.lx - this.gx - o.x) * 420 - o.vx * 34; ay = (this.by + this.ly - this.gy - o.y) * 420 - o.vy * 34; ar = clamp(o.vx * 0.05, -30, 30) * 14 - o.r * 60 - o.vr * 9; }
      else {
        if (px > 0 && px < 1 && py > 0 && py < 1) { wind.sample(px, py, s); const k = 5200 * o.loose * o.m; ax += s[0] * k; ay -= s[1] * k; ar += (s[0] * 900 + s[1] * 500) * o.loose * (o.m - 1); }
        if (on) { const dx = o.hx + o.x - ptr.px, dy = y + o.y - ptr.py, d = dx * dx + dy * dy, R = 3600; if (d < R * 4) { const f = Math.exp(-d / R) * 900 * o.loose, l = Math.sqrt(d) + 1; ax += (dx / l) * f; ay += (dy / l) * f; ar += (dx / l) * f * 0.6; o.heat = Math.min(1, o.heat + Math.exp(-d / 2200) * dt * 5); } }
        if (o.free) { o.free = Math.max(0, o.free - dt * 0.55); }
        const k = o.k * (o.free ? Math.pow(1 - o.free, 2) + 0.02 : 1), c = 2 * Math.sqrt(k) * (o.free ? 0.3 : 0.55); ay += vel * 26 * o.loose * o.m; ax -= o.x * k + o.vx * c; ay -= o.y * k + o.vy * c; ar -= o.r * k + o.vr * c;
        if (o.free) { ay += 900 * o.free; if (y + o.y > H - 20 && o.vy > 0) { o.vy *= -0.5; o.vr += o.vx * 0.2; } if ((o.hx + o.x < 12 && o.vx < 0) || (o.hx + o.x > W - 12 && o.vx > 0)) o.vx *= -0.6; }
      }
      o.vx += ax * dt; o.vy += ay * dt; o.vr += ar * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.r += o.vr * dt; o.heat *= Math.exp(-dt * 1.3);
      const mv = Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.r);
      if (mv > 0.12 || held) { o.el.style.transform = `translate3d(${o.x.toFixed(2)}px,${o.y.toFixed(2)}px,0) rotate(${o.r.toFixed(2)}deg)`; o.live = true; } else if (o.live) { o.el.style.transform = ''; o.live = false; }
      if (o.heat > 0.02) { const h = o.heat; o.el.style.color = `rgb(${Math.round(222 + 33 * h)},${Math.round(224 - 52 * h)},${Math.round(214 - 124 * h)})`; o.hot = true; } else if (o.hot) { o.el.style.color = ''; o.hot = false; }
    }
  }
}
