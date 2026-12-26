// Weighted scrolling for wheels, arrow keys and jumps. Touch and trackball scrollbars stay native.
import { clamp } from './util.js';
export class Scroll {
  constructor(still) {
    this.y = this.to = window.scrollY; this.v = 0; this.still = still; this.own = false; this.locked = false;
    if (!still) addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented) return; for (let n = e.target; n && n !== document.body; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 2 && Math.abs(e.deltaX) > Math.abs(e.deltaY) && getComputedStyle(n).overflowX !== 'visible') return;
      e.preventDefault(); if (this.locked) return; const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight * 0.9 : 1; this.to = clamp(this.to + clamp(e.deltaY * k, -420, 420), 0, this.max()); this.drive = true;
    }, { passive: false });
    addEventListener('scroll', () => { if (!this.drive) this.to = window.scrollY; }, { passive: true });
    addEventListener('pointerdown', () => { this.drive = this.jump ? this.drive : false; this.to = window.scrollY; }, true);
    addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) { this.drive = false; } });
  }
  max() { return document.documentElement.scrollHeight - innerHeight; }
  go(y, slow = 2.2) { y = clamp(y, 0, this.max()); if (this.still) { window.scrollTo(0, y); this.to = this.y = y; return; } this.drive = true; this.jump = { a: this.y, b: y, t: 0, d: clamp(Math.abs(y - this.y) / innerHeight * 0.34 + 0.9, 1, 4.4) }; this.to = y; }
  set(y) { window.scrollTo(0, y); this.y = this.to = y; this.v = 0; this.jump = null; this.drive = false; }
  step(dt) {
    const old = this.y;
    if (this.jump) { const j = this.jump; j.t += dt / j.d; const t = clamp(j.t), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; this.y = j.a + (j.b - j.a) * e; window.scrollTo(0, this.y); if (t >= 1) { this.jump = null; this.drive = false; } }
    else if (this.drive) { this.y += (this.to - this.y) * (1 - Math.exp(-dt * 7)); if (Math.abs(this.to - this.y) < 0.4) { this.y = this.to; this.drive = false; } window.scrollTo(0, this.y); }
    else this.y = window.scrollY;
    const v = (this.y - old) / Math.max(dt, 1e-3) / innerHeight; this.v += (clamp(v, -9, 9) - this.v) * (1 - Math.exp(-dt * 10));
  }
}
