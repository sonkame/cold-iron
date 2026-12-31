// The director. Scrolling moves one camera through one world; this file decides where everything wants to be,
// and the physics in the other modules decides how it gets there.
import * as T from '../lib/three.js';
import { U } from './shared.js';
import { Stage } from './stage.js';
import { Wind } from './wind.js';
import { World } from './world.js';
import { Iron, NB, NW } from './iron.js';
import { Weather } from './weather.js';
import { Banner } from './cloth.js';
import { Harp } from './harp.js';
import { Drum } from './drum.js';
import { Audio, note } from './audio.js';
import { Type } from './type.js';
import { Scroll } from './scroll.js';
import { PAL, blend, applyPalette } from './palettes.js';
import { REGIONS, ATTRS, CLASSES, CAUSES, YEARS, ENDINGS } from './data.js';
import { clamp, lerp, smooth, damp, groundH, hexToLinear, TAU, rng } from './util.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], html = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

/* ================= words and controls on the page ================= */
$('#regions').innerHTML = REGIONS.map((r, i) => `<article class="region" id="r${i}"><div><h3 data-loose="letters">${r.name}</h3><p data-loose="words">${r.text}</p></div></article>`).join('');
$('#classes').innerHTML = CLASSES.map((c, i) => `<button type="button" data-class="${i}" aria-pressed="${!i}">${c[0]}</button>`).join('');
$('#harp').innerHTML = ATTRS.map((a, i) => `<div class="string"><div class="wire"></div><input type="range" id="at${i}" min="1" max="99" value="${CLASSES[0][i + 1]}" aria-label="${a}"><output for="at${i}">${CLASSES[0][i + 1]}</output><span>${a}</span></div>`).join('');
$('#causes').innerHTML = CAUSES.map((c, i) => `<button type="button" data-cause="${i}" aria-pressed="false"><b>${c[0]}</b><span>${c[1]}</span></button>`).join('');
$('#years').innerHTML = YEARS.map((y) => `<li><b data-loose="letters">${y[0]}</b><i>${y[1]}</i><p data-loose="words">${y[2]}</p></li>`).join('');

const state = { outcome: null, journey: 1, world: 'field', k: 0, burn: 0, burnTo: 0, flash: 0, strikes: 0, threw: 0, tore: 0, plucks: 0 };
try { const s = JSON.parse(localStorage.getItem('cold-iron') || '{}'); if (PAL[s.world] && s.journey > 1) { state.world = s.world; state.journey = Math.min(999, s.journey | 0); } } catch {}
const showJourney = () => { $('#journey').textContent = state.journey > 1 ? `, journey ${state.journey}` : ''; $('#restart').textContent = `Begin journey ${state.journey + 1}`; };
showJourney();

/* ================= quality ================= */
function tier(gl) {
  const e = gl.getExtension('WEBGL_debug_renderer_info'), n = (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '') + '', small = Math.min(screen.width, screen.height) < 620;
  const strong = /NVIDIA|GeForce|RTX|GTX|Radeon RX|Apple M\d|Arc/i.test(n) && !small, weak = small || /UHD|HD Graphics|Mali|Adreno [1-6]\d\d|SwiftShader|llvmpipe/i.test(n);
  if (strong) return { grass: [26000, 46000, 30000], shards: 1800, motes: [160, 112], mist: 13, birds: 120, sparks: 700, samples: 4, mp: 2.6 };
  if (weak) pace.steady = true;
  if (weak) return { grass: [8000, 13000, 9000], shards: 960, motes: [96, 64], mist: 8, birds: 60, sparks: 320, samples: 2, mp: 0.62 };
  pace.steady = true; return { grass: [17000, 28000, 18000], shards: 1500, motes: [128, 96], mist: 10, birds: 90, sparks: 520, samples: 4, mp: 1.2 };
}

/* ================= world ================= */
let stage, wind, world, iron, weather, banners = [], harp, drum, type, Q, ready = false;
const audio = new Audio(), scroll = new Scroll(still);
const RING = { c: v3(0, 0, -70), R: 14.6, r: 1.5, right: v3(1, 0, 0), up: v3(0, 1, 0), ax: v3(0, 0, 1), spin: 0 };
const E0 = groundH(0, 0) + 1.5, HEROPITCH = 0.06;
const Zr = (i) => -142 - 27 * i, side = (i) => (i % 2 ? -1 : 1);
let W = innerWidth, H = innerHeight, Y = {}, stops = [], pals = [], wide = true, AY = 0;
const cur = {}, ptr = { x: 9, y: 9, px: -99, py: -99, on: 0, target: 0, down: false, vx: 0, vy: 0, lx: 0.5, ly: 0.5, ray: v3(), ground: v3(), held: 0 };
const pose = { pos: v3(), right: v3(1), up: v3(0, 1), fwd: v3(0, 0, -1), tan: 1, h: 1, w: 1 }, hero = { pos: v3(0, E0, 0), right: v3(1), up: v3(0, Math.cos(HEROPITCH), Math.sin(HEROPITCH)), fwd: v3(0, Math.sin(HEROPITCH), -Math.cos(HEROPITCH)), tan: 1, h: 1, w: 1 };
const eye = v3(), look = { yaw: 0, pitch: HEROPITCH }, A = v3(), B = v3(), C = v3();
let time = 0, breathT = 0, breath = 0, arousal = 0, idle = 0, hand = 0, fall = 0;

const topOf = (el) => el.getBoundingClientRect().top + window.scrollY;
const secs = ['field', 'broken', 'wander', 'become', 'die', 'mend', 'again'];

function layout() {
  W = html.clientWidth; H = innerHeight; wide = W > 900; const asp = W / H;
  stage.cam.fov = asp < 0.8 ? 50 : asp < 1.2 ? 44 : 38;
  const tan = Math.tan((stage.cam.fov * Math.PI) / 360); pose.tan = hero.tan = tan; pose.h = hero.h = H; pose.w = hero.w = W;
  RING.R = Math.min(14.6, 70 * tan * asp * 0.8); RING.r = RING.R * 0.103; RING.c.set(0, E0 + (asp < 0.8 ? 15 : 11.6), -70);
  const px = W * H * Math.min(devicePixelRatio, 1.6) ** 2; stage.base = Math.min(1, Math.sqrt((Q.mp * 1e6) / px)); resize();
  type.measure(window.scrollY); for (const s of secs) Y[s] = topOf($('#' + s));
  Y.end = html.scrollHeight - H; Y.hh = topOf($('#harp-hold')); Y.hhe = Y.hh + $('#harp-hold').offsetHeight - H; Y.dh = topOf($('#drum-hold')); Y.dhe = Y.dh + $('#drum-hold').offsetHeight - H; Y.mh = topOf($('#mend-hold')); Y.mhe = Y.mh + $('#mend-hold').offsetHeight - H;
  const reg = REGIONS.map((_, i) => { const e = $('#r' + i); return topOf(e) + e.offsetHeight / 2 - H / 2; }); Y.reg = reg;
  $$('[data-word]').forEach((e) => { e._w = !wide && e.dataset.narrow ? e.dataset.narrow : e.dataset.word; });
  const h1 = $('h1').getBoundingClientRect(); hero.box = { x: h1.left, y: h1.top + window.scrollY, w: h1.width, h: h1.height };

  // where the camera stands for each stretch of scroll: [y, position, yaw, pitch]
  const g = (z) => groundH(0, z), up = 40, zv = Zr(5) - 16; stops = [];
  const F = stage.cam.fov, add = (y, x, yy, z, yaw, pitch, fov = F) => stops.push({ y, p: v3(x, yy, z), yaw, pitch, fov });
  // the lens opens as the ring swallows the view, then snaps shut on the other side
  add(0, 0, E0, 0, 0, HEROPITCH); add(Y.broken - 1.12 * H, 0, E0 + 5, -32, 0, 0.12, F * 1.16); add(Y.broken - 0.62 * H, 0, RING.c.y - 1.4, -48, 0, 0.03, Math.min(92, F * 1.9)); add(Y.broken + 0.1 * H, 0, RING.c.y, -72, 0, 0, F * 1.25); add(Y.broken + 0.5 * H, 0, RING.c.y, -80, 0, 0);
  add(Y.wander - 0.85 * H, 0, RING.c.y - 1, -98, 0, -0.03); add(Y.wander + 0.12 * H, 0, g(-114) + 2.5, -114, 0, 0.05);
  add(reg[0] - 0.75 * H, 0, g(-126) + 1.8, -126, 0, 0.04);
  REGIONS.forEach((_, i) => {
    const z = Zr(i) + (wide ? 8.4 : 9.4), yaw = wide ? -side(i) * 0.055 : -side(i) * 0.17, y = g(z) + 1.7, pitch = wide ? 0.085 : 0.02;
    add(reg[i] - 0.2 * H, 0, y, z + 0.7, yaw, pitch); add(reg[i] + 0.2 * H, 0, y, z - 0.7, yaw, pitch);
  });
  add(Y.become - 0.05 * H, 0, g(Zr(5) - 8) + 7, Zr(5) - 8, 0, 0.3); add(Y.become + 0.45 * H, 0, up, zv, 0, 0); add(Y.again - 0.95 * H, 0, up, zv - 1, 0, 0);
  const ay = AY = wide ? 0.5 : 0.1; add(Y.again + 0.05 * H, 0, g(zv - 20) + 2.1, zv - 20, ay, 0.075); add(Math.max(Y.again + 0.5 * H, Y.end), 0, g(zv - 30) + 1.9, zv - 30, ay, 0.09);
  Y.zv = zv;

  const P = (y, k) => pals.push([y, k]); pals = [];
  P(0, 'hero'); P(Y.broken - 1.2 * H, 'gate'); P(Y.broken - 0.64 * H, 'gate'); P(Y.broken - 0.3 * H, 'void'); P(Y.wander - 0.8 * H, 'void'); P(Y.wander + 0.12 * H, 'limgrave');
  REGIONS.forEach((r, i) => { P(reg[i] - 0.28 * H, r.key); P(reg[i] + 0.28 * H, r.key); });
  P(Y.become + 0.2 * H, 'strings'); P(Y.die - 0.1 * H, 'strings'); P(Y.die + 0.5 * H, 'drum'); P(Y.mend - 0.75 * H, 'drum'); P(Y.mend + 0.05 * H, 'choice'); P(Y.again - 0.8 * H, 'choice'); P(Y.again + 0.02 * H, 'end');
}
function resize() { stage.samples = Q.samples; stage.scale = stage.base * (stage.adapt ?? 1); stage.resize(W, H, Math.min(devicePixelRatio, 1.6)); }

function mixVoid(out, k) { const o = blend(out, PAL.choice, PAL[k], k === 'mended' ? 0.4 : 0.78); o.ground = o.grass = o.mist = o.ridge = o.birds = o.water = 0; o.fogD = 0.011; o.fogH = 0.004; o.el = lerp(PAL.choice.el, PAL[k].el, 0.5); return o; }
const outcomeKey = () => ({ mend: 'mended', stars: 'starlit', burn: 'ashen' })[state.outcome] || (state.world === 'field' ? 'field' : state.world);
const palTmp = {}, palTmp2 = {};
function paletteAt(y) {
  const get = (k) => k === 'hero' ? PAL[state.world] : k === 'end' ? PAL[outcomeKey()] : k === 'choice' && state.outcome ? blend(palTmp, PAL.choice, mixVoid(palTmp2, outcomeKey()), smooth(0, 1, state.k)) : PAL[k];
  let i = 0; while (i < pals.length - 2 && y > pals[i + 1][0]) i++; const [a, ka] = pals[i], [b, kb] = pals[i + 1];
  return blend(cur, get(ka), get(kb), ka === kb ? 0 : smooth(0, 1, (y - a) / (b - a)));
}
function cameraAt(y) {
  let i = 0; while (i < stops.length - 2 && y > stops[i + 1].y) i++; const a = stops[i], b = stops[i + 1], t = clamp((y - a.y) / Math.max(1, b.y - a.y)), s = i === 0 ? t * t * (1.6 - 0.6 * t) : lerp(t, smooth(0, 1, t), 0.8);
  eye.lerpVectors(a.p, b.p, s); look.fov = lerp(a.fov, b.fov, s); look.yaw = lerp(a.yaw, b.yaw, s); look.pitch = lerp(a.pitch, b.pitch, s);
}

/* ================= formations ================= */
const HL = [[-0.1, -0.2], [-0.06, 0.04], [-0.088, 0.36], [-0.06, 0.74], [0.1, 1.0], [0.5, 1.085], [0.9, 1.0], [1.06, 0.74], [1.088, 0.36], [1.06, 0.04], [1.1, -0.2]], LY = [];
{ const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); for (let s = 0; s < HL.length - 1; s++) for (let k = 0; k < 14; k++) { const p = (j) => HL[clamp(j, 0, HL.length - 1)], t = k / 14; LY.push([cr(p(s - 1)[0], p(s)[0], p(s + 1)[0], p(s + 2)[0], t), cr(p(s - 1)[1], p(s)[1], p(s + 1)[1], p(s + 2)[1], t)]); } LY.push(HL[HL.length - 1]); }
const R = { harp: null, drum: null, ring: null };
const px = (x, y, d, out) => { const k = (2 * d * pose.tan) / H; return out.copy(pose.pos).addScaledVector(pose.fwd, d).addScaledVector(pose.right, (x - W / 2) * k).addScaledVector(pose.up, (H / 2 - y) * k); };
const HD = 15, DD = 18, MD = 24;

const form = {
  hero(i) { return iron.ring(i, RING); },
  burst(i, t) { // blown outwards from where the ring stood, then left drifting around the camera's path
    const P = iron.par[i], o = form.o, th = P.u * TAU, sp = 6 + P.far * 34, tt = U.uTime.value;
    C.set(Math.cos(th) * (3.5 + sp * 0.8) + P.d[0] * 5, Math.sin(th) * (3.2 + sp * 0.55) + P.d[1] * 5, -84 - P.jr * 64 + P.d[2] * 6);
    const a = P.roll + tt * (0.05 + 0.12 * P.jr) * (i & 1 ? 1 : -1); iron.along(C.x + Math.sin(tt * 0.21 + P.roll) * 0.6, RING.c.y + C.y + Math.cos(tt * 0.17 + P.roll) * 0.6, C.z, Math.cos(a), Math.sin(a) * 0.8 + P.d[1] * 0.4, P.d[2], pose.fwd, P.roll + tt * 0.1);
    iron._l = 1.2 + P.l * 1.9; iron._w = 0.13 + 0.1 * P.w; return A.set(C.x + Math.sin(tt * 0.21 + P.roll) * 0.6, RING.c.y + C.y + Math.cos(tt * 0.17 + P.roll) * 0.6, C.z);
  },
  planted(i) { const P = iron.par[i], z = -112 - P.gz * 205, s = P.gx < 0.5 ? -1 : 1, x = s * (2.6 + Math.pow(Math.abs(P.gx - 0.5) * 2, 1.7) * 44); iron._l = 0.9 + P.l * 0.95 * (0.7 + P.gt); iron._w = 0.05 + 0.035 * P.w; return iron.planted(i, x, z, iron._l, iron._w, 0.08 + 0.3 * P.gt * P.gt, P.ga); },
  harp(i) { // a lyre: one long bent horn and a bar across it
    const P = iron.par[i], h = R.harp, bar = i % 7 === 0, tt = U.uTime.value; let x, y, tx, ty;
    if (bar) { const u = P.u; x = lerp(-0.1, 1.1, u); y = 0.0 - 0.035 * Math.sin(u * Math.PI); tx = 1; ty = -0.1 * Math.cos(u * Math.PI); }
    else { const f = P.u * (LY.length - 1), k = Math.min(LY.length - 2, f | 0), t = f - k; x = lerp(LY[k][0], LY[k + 1][0], t); y = lerp(LY[k][1], LY[k + 1][1], t); tx = (LY[k + 1][0] - LY[k][0]) * h.w; ty = (LY[k + 1][1] - LY[k][1]) * h.h; }
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const thick = Math.min(h.w * 0.0125, 9) * (bar ? 0.62 : 0.8 + 0.85 * Math.sin(P.u * Math.PI)), ph = P.u * (bar ? 46 : 120) + (P.strand * TAU) / 3 + tt * 0.14 + P.jt * 0.6, rr = thick * (0.7 + 0.45 * P.jr), c = Math.cos(ph) * rr, s = Math.sin(ph) * rr, k = (2 * HD * pose.tan) / H;
    px(h.x + x * h.w - ty * c, h.y + y * h.h + tx * c, HD, A).addScaledVector(pose.fwd, s * k); const lean = 0.3 + P.jt * 0.5; B.copy(pose.right).multiplyScalar(tx - ty * lean * Math.cos(ph)).addScaledVector(pose.up, -(ty + tx * lean * Math.cos(ph))).addScaledVector(pose.fwd, lean * Math.sin(ph) * 0.8);
    iron.along(0, 0, 0, B.x, B.y, B.z, pose.fwd, P.roll); iron._l = thick * k * 4.2 * P.l; iron._w = thick * k * 0.34 * P.w; return A;
  },
  camRing(i, r, d, thick, spin, open) {
    const o = form.o || (form.o = { c: v3(), right: pose.right, up: pose.up, ax: v3(), R: 1, r: 1, spin: 0 }), k = (2 * d * pose.tan) / H; o.ax.copy(pose.fwd).negate(); px(r.x, r.y, d, o.c); o.r = r.R * k * thick; o.R = r.R * k + o.r * 0.9; o.spin = spin; A.copy(iron.ring(i, o));
    if (open > 0) { const P = iron.par[i], th = P.u * TAU + spin, q = open * r.R * k, tt = U.uTime.value; A.addScaledVector(pose.right, Math.cos(th) * q * (P.far * 0.75 - 0.12) + Math.sin(tt * 0.3 + P.roll) * q * 0.05).addScaledVector(pose.up, Math.sin(th) * q * (P.far * 0.7 - 0.12) + Math.cos(tt * 0.26 + P.roll) * q * 0.05).addScaledVector(pose.fwd, P.d[2] * q * 0.7); }
    return A;
  },
  drum(i) { return form.camRing(i, R.drum, DD, 0.052, drum.spin, 0); },
  ring(i) {
    const P = iron.par[i], k = smooth(0, 1, clamp(state.k * 1.35 - P.del * 0.35)), t = U.uTime.value, e = state.outcome, u = (2 * MD * pose.tan) / H, rr = R.ring.R * u;
    const loose = 0.62; form.camRing(i, R.ring, MD, 0.085, t * 0.05, e === 'mend' ? loose * (1 - k) : loose);
    if (e === 'stars' && k > 0) { // drawn out into a slow spiral
      const q = Math.sqrt(P.far) * 2.9 + 0.25, a = P.roll * 0.16 + (i % 3) * (TAU / 3) + q * 1.5 - t * 0.09 / (0.4 + q * 0.4); px(R.ring.x, R.ring.y, MD + 3, C); C.addScaledVector(pose.right, Math.cos(a) * q * rr).addScaledVector(pose.up, Math.sin(a) * q * rr * 0.42 + P.d[1] * rr * 0.12).addScaledVector(pose.fwd, Math.sin(a) * q * rr * 0.8); A.lerp(C, k); iron._l *= lerp(1, 0.36, k); iron._w *= lerp(1, 0.5, k); }
    if (e === 'burn' && k > 0) { // sucked up into a column of fire
      const hgt = (P.far + t * (0.05 + 0.06 * P.jr)) % 1, a = P.roll + t * (1.5 - hgt * 0.8), q = rr * (0.22 + hgt * hgt * 1.25); px(R.ring.x, R.ring.y, MD, C); C.addScaledVector(pose.right, Math.cos(a) * q).addScaledVector(pose.up, (hgt * 3.6 - 1.7) * rr).addScaledVector(pose.fwd, Math.sin(a) * q); A.lerp(C, k); iron._l *= lerp(1, 0.7, k); }
    return A;
  },
  again(i) {
    const P = iron.par[i], e = state.outcome, t = U.uTime.value;
    if (e) { const o = form.ag || (form.ag = { c: v3(), right: v3(1), up: v3(0, 1), ax: v3(0, 0, 1), R: 1, r: 1, spin: 0 }); const ya = AY - (wide ? 0.24 : 0), sx = -Math.sin(ya), cz = Math.cos(ya); o.R = RING.R; o.r = RING.r; o.c.set(sx * 84, groundH(sx * 84, Y.zv - 20 - cz * 84) + (e === 'burn' ? 4 : RING.R * 0.9 + 1), Y.zv - 20 - cz * 84); o.right.set(cz, 0, sx); o.ax.set(-sx, 0, cz); o.spin = t * 0.02; A.copy(iron.ring(i, o));
      if (e === 'stars') { const q = 1 + 0.9 * P.far; const c0 = Math.cos(P.u * TAU + t * 0.02) * RING.R * 1.5 * q; A.set(o.c.x + o.right.x * c0, o.c.y + 9 + Math.sin(P.u * TAU + t * 0.02) * RING.R * 0.62 * q + P.d[1] * 2, o.c.z + o.right.z * c0 + P.d[2] * 14); iron._l *= 0.42; iron._w *= 0.6; }
      if (e === 'burn') { const broken = Math.sin(P.u * TAU) < -0.1 || P.far > 0.8; if (broken) { const x = o.c.x * 0.6 + P.d[0] * 34, z = Y.zv - 26 - P.gz * 74; iron._l = 0.9 + P.l * 0.9; iron._w = 0.055; return iron.planted(i, Math.abs(x) < 2.4 ? x + 5 * Math.sign(x || 1) : x, z, iron._l, 0.05, 0.6, P.ga); } }
      return A; }
    const s = P.gx < 0.5 ? -1 : 1; iron._l = 0.9 + P.l * 0.95 * (0.7 + P.gt); iron._w = 0.05 + 0.035 * P.w; const w = 24 + P.gz * 80, ya = AY + s * (0.05 + Math.abs(P.gx - 0.5) * 1.3); return iron.planted(i, -Math.sin(ya) * w, Y.zv - 20 - Math.cos(ya) * w, iron._l, iron._w, 0.12 + 0.34 * P.gt, P.ga);
  },
};
// spare blades that are not spelling anything form a slow halo, or stand in the field
const bladeRest = {
  hero(i) { const P = iron.par[i], a = P.a, z = -26 - P.r * 34, x = (i % 2 ? 1 : -1) * (9 + P.s * 26); iron._l = 2.2 + P.r * 2.4; iron._w = 0.13; return iron.planted(i, x, z, iron._l, 0.13, 0.12 + 0.2 * P.s, a); },
  burst(i) { const P = iron.par[i], t = U.uTime.value * 0.12, s = i % 2 ? 1 : -1, d = 13 + P.r * 16, e = pose.tan * d; A.copy(pose.pos).addScaledVector(pose.fwd, d).addScaledVector(pose.right, s * e * (W / H) * (0.72 + P.s * 0.5)).addScaledVector(pose.up, (P.r * 2 - 1) * e * 0.9); iron._l = 2.4 + P.s * 2; iron._w = 0.15; iron.along(0, 0, 0, Math.sin(P.a + t), -Math.cos(P.a + t) - 0.4, P.h, pose.fwd, P.roll + t); return A; },
  planted(i) { const P = iron.par[i], z = Zr(0) + 14 - ((i * 7) % 32) * 5.2, s = i % 2 ? 1 : -1; iron._l = 2.4 + P.r * 1.6; iron._w = 0.13; return iron.planted(i, s * (5.8 + P.s * 9), z, iron._l, 0.13, 0.14 + 0.2 * P.r, P.a); },
  halo(i, r, d, k, dir, arc = 2.1) { const n = NW / 2, f = ((i >> 1) + 0.5) / n - 0.5, a = (i & 1 ? 0.25 : 0.75) * TAU + f * arc + 0.06 * Math.sin(U.uTime.value * 0.23 * dir + f * 5), u = (2 * d * pose.tan) / H, q = r.R * u * k, l = r.R * u * (0.16 + 0.1 * ((i >> 1) % 2)); px(r.x, r.y, d, A).addScaledVector(pose.right, Math.cos(a) * (q + l * 0.5)).addScaledVector(pose.up, Math.sin(a) * (q + l * 0.5)); B.copy(pose.right).multiplyScalar(Math.cos(a)).addScaledVector(pose.up, Math.sin(a)); iron._l = l; iron._w = l * 0.075; iron.along(0, 0, 0, B.x, B.y, B.z, pose.fwd, 0.5 + 0.4 * Math.sin(a * 3 + U.uTime.value * 0.3)); return A; },
  harp(i) { const h = R.harp; return bladeRest.halo(i, { x: h.x + h.w / 2, y: h.y + h.h * 0.5, R: Math.max(h.w, h.h) * 0.66 }, 26, 1.12, 1); },
  drum(i) { return bladeRest.halo(i, R.drum, 22, 1.2, -1); },
  ring(i) { return bladeRest.halo(i, R.ring, 30, 1.42 + 0.5 * smooth(0, 1, state.k), 1, 5.6); },
  again(i) { const P = iron.par[i], w = 13 + ((i * 7) % 32) * 1.2, ya = AY + (i % 2 ? 1 : -1) * (0.2 + P.s * 0.5); iron._l = 2.4 + P.r * 1.8; iron._w = 0.13; return iron.planted(i, -Math.sin(ya) * w, Y.zv - 20 - Math.cos(ya) * w, iron._l, 0.13, 0.14 + 0.2 * P.r, P.a); },
};
const seq = ['hero', 'burst', 'planted', 'harp', 'drum', 'ring', 'again'];
function windows(y) { return [1, smooth(Y.broken - 0.66 * H, Y.broken + 0.3 * H, y), smooth(Y.wander - 1.05 * H, Y.wander + 0.02 * H, y), smooth(Y.become + 0.35 * H, Y.hh + 0.02 * H, y), smooth(Y.hhe + 0.35 * H, Y.dh - 0.02 * H, y), smooth(Y.mh - 0.8 * H, Y.mh - 0.02 * H, y), smooth(Y.again - 0.75 * H, Y.again + 0.15 * H, y)]; }

function arrange(y) {
  // screen places the set pieces hang from
  const hs = $$('.wire'), a = hs[0].getBoundingClientRect(), b = hs[7].getBoundingClientRect(); R.harp = { x: a.left, y: a.top, w: b.right - a.left, h: a.height };
  const d = $('#drum').getBoundingClientRect(); R.drum = { x: d.left + d.width / 2, y: d.top + d.height / 2, R: d.width / 2 }; const m = $('#ring').getBoundingClientRect(); R.ring = { x: m.left + m.width / 2, y: m.top + m.height / 2, R: m.width / 2 };
  form.o || form.camRing(NB, R.drum, DD, 0.05, 0, 0);
  const w = windows(y); let k = 0; for (let j = 1; j < seq.length; j++) if (w[j] >= 1) k = j; const nx = k + 1 < seq.length ? k + 1 : k, t = nx === k ? 0 : w[nx], fa = form[seq[k]], fb = form[seq[nx]], ra = bladeRest[seq[k]], rb = bladeRest[seq[nx]];
  iron.k = seq[k] === 'planted' && t === 0 ? 1.5 : seq[k] === 'drum' ? 2.4 : 1; const travelling = t > 0 && t < 1;
  for (let i = NB; i < iron.n; i++) {
    const P = iron.par[i]; let p; const ti = t <= 0 ? 0 : smooth(0, 1, clamp(t * 1.55 - P.del * 0.55));
    if (ti < 1) { p = fa(i, t); iron.put(i, p.x, p.y, p.z, iron._l, iron._w); if (ti > 0) { p = fb(i, t); iron.mix(i, p.x, p.y, p.z, iron._l, iron._w, ti); if (travelling && seq[nx] === 'planted') iron.tp[i * 3 + 1] += Math.sin(ti * Math.PI) * 6; if (travelling && seq[nx] === 'burst') { const s = Math.sin(Math.min(1, ti * 1.25) * Math.PI), th = P.u * TAU; iron.tp[i * 3] += Math.cos(th) * s * (3 + P.far * 9); iron.tp[i * 3 + 1] += Math.sin(th) * s * (2 + P.far * 7); iron.tp[i * 3 + 2] += s * (6 + P.jr * 34); } } } else { p = fb(i, t); iron.put(i, p.x, p.y, p.z, iron._l, iron._w); }
    // the thud of landing in the ground
    if (seq[nx] === 'planted') { if (ti >= 0.995 && P.air) { P.air = 0; iron.ra[i] = 0.05; } else if (ti < 0.9) P.air = 1; }
  }
  for (let i = 0; i < NW + 8; i++) {
    const P = iron.par[i], ti = t <= 0 ? 0 : smooth(0, 1, clamp(t * 1.5 - P.s * 0.5)), j = i < NW ? i : i - NW; let p;
    if (ti < 1) { p = ra(i); iron.put(i, p.x, p.y, p.z, iron._l, iron._w); if (ti > 0) { p = rb(i); iron.mix(i, p.x, p.y, p.z, iron._l, iron._w, ti); } } else { p = rb(i); iron.put(i, p.x, p.y, p.z, iron._l, iron._w); }
  }
  // eight spares become the weights on the strings, then the paddles in the drum
  const hk = w[3] * (1 - w[4]), dk = w[4] * (1 - w[5]);
  for (let j = 0; j < 8; j++) {
    const i = NW + j;
    if (hk > 0.4) { const s = harp.s[j], by = beadY(j), u = (2 * (HD - 0.25) * pose.tan) / H, sz = Math.min(30, R.harp.w / 16); px(s.x + (s.held ? s.hx * 0.2 : 0), by, HD - 0.25, A); iron.along(0, 0, 0, pose.right.x, pose.right.y, pose.right.z, pose.fwd, 0.55); iron.put(i, A.x, A.y, A.z, sz * 2.1 * u, sz * 0.3 * u); }
    else if (dk > 0.4) { const a = drum.spin + ((j + 0.0) / 8) * TAU, u = (2 * DD * pose.tan) / H, q = R.drum.R * u; px(R.drum.x, R.drum.y, DD, A).addScaledVector(pose.right, Math.cos(a) * q * 0.955).addScaledVector(pose.up, Math.sin(a) * q * 0.955); B.copy(pose.right).multiplyScalar(-Math.cos(a)).addScaledVector(pose.up, -Math.sin(a)); iron.along(0, 0, 0, B.x, B.y, B.z, pose.fwd, 0.6); iron.put(i, A.x, A.y, A.z, q * 0.2, q * 0.017); }
  }
  // posts and bars for the six banners; they rise out of the field with the grass
  const grown = smooth(0.02, 0.45, U.uGround.value) + 1e-3;
  for (let r = 0; r < 6; r++) for (let j = 0; j < 3; j++) {
    const i = NW + 8 + r * 3 + j, c = bar(r), gx = c.x + c.ax.x * (j - 0.5) * 3.0, gz = c.z + c.ax.z * (j - 0.5) * 3.0, up = U.uGround.value;
    if (j < 2) { const top = c.y + 0.75, base = groundH(gx, gz) - 0.55, L = top - base; iron.along(0, 0, 0, 0, -1, 0, pose.fwd, 0.6 + j); iron.put(i, gx, base + L / 2 - (1 - up) * 14, gz, L * grown, 0.11 * grown); }
    else { iron.along(0, 0, 0, c.ax.x, 0, c.ax.z, pose.fwd, 0.7); iron.put(i, c.x, c.y + 0.06 - (1 - up) * 14, c.z, 3.7 * grown, 0.1 * grown); }
  }
  // titles, and the patches of screen that loose iron should leave clear
  iron.title.fill(0);
  iron.keep.length = 0; const free = U.uGround.value < 0.4;
  if (free) for (const e of clears) { const b = e.getBoundingClientRect(); if (b.bottom < -40 || b.top > H + 40) continue; iron.keep.push({ x: ((b.left + b.width / 2) / W) * 2 - 1, y: 1 - ((b.top + b.height / 2) / H) * 2, w: (b.width + 90) / W, h: (b.height + 70) / H, k: e.tagName === 'H2' ? 0.9 : 1.15 }); }
  if (y < Y.broken - 0.75 * H) iron.spell($('h1')._w, hero.box, hero, 12.5, 0.16, 1 - smooth(Y.broken - 1.15 * H, Y.broken - 0.75 * H, y));
  for (const e of heads) { const b = e.getBoundingClientRect(); if (b.bottom < -0.5 * H || b.top > 1.45 * H) continue; const t = smooth(1.35 * H, 0.82 * H, b.top) * smooth(-0.32 * H, 0.0, b.bottom); if (t > 0) iron.spell(e._w, { x: b.left, y: b.top, w: b.width, h: b.height, align: wide && e.parentElement.id === 'broken' ? 0 : 0.5 }, pose, 13, 0.12, t); }
}
const heads = $$('h2[data-word]'), clears = $$('#broken h2, #broken .col p, #become .open h2, #become .open .mid, #die .open h2, #die .open .mid, #mend h2, #mend-text, #choices');
const bars = REGIONS.map((_, i) => { const s = side(i), a = s * 0.3, z = Zr(i), o = { ax: v3(Math.cos(a), 0, Math.sin(a) * 1), nz: v3(-Math.sin(a), 0, Math.cos(a)), x: 0, y: 0, z }; return o; });
const bar = (r) => { const b = bars[r]; b.x = side(r) * (wide ? 2.15 : 1.35); b.y = groundH(b.x, b.z) + 5.0; return b; };

/* ================= the harp's numbers ================= */
const inputs = $$('.string input'), outs = $$('.string output');
const vT = (v) => Math.log(v) / Math.log(99);
const shown = CLASSES[0].slice(1).map(Number), beadY = (j) => { const s = harp.s[j]; return lerp(s.y1 - 6, s.y0 + 10, vT(shown[j])); };
const pitch = (j) => note([0, 2, 4, 5, 7, 9, 10, 12][j] + Math.round((+inputs[j].value - 10) / 2.4), 73.42 * 2);
function total() { const s = inputs.reduce((a, e) => a + +e.value, 0); $('#level').textContent = Math.max(1, s - 79); }
function setAttr(j, v, quiet) { inputs[j].value = v; outs[j].textContent = v; total(); if (!quiet) $$('#classes button').forEach((b) => b.setAttribute('aria-pressed', CLASSES[b.dataset.class].slice(1).every((x, k) => +inputs[k].value === x))); }
inputs.forEach((e, j) => e.addEventListener('input', () => { setAttr(j, e.value); pluck(j, 0.5, 9); }));
function pluck(j, at, amp, sound = true) { harp.pluck(j, at, amp, clamp(Math.abs(amp) / 30, 0.15, 0.8)); state.plucks++; if (sound) audio.pluck(pitch(j), clamp(Math.abs(amp) / 34, 0.15, 1), (j - 3.5) / 5); const s = harp.s[j]; wind.push(s.x / W, 1 - lerp(s.y0, s.y1, at) / H, amp * 0.012, 0.05, 0.05); iron.heat[NW + j] = Math.min(1, iron.heat[NW + j] + 0.25); }
let chord = [];
$('#classes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const c = CLASSES[b.dataset.class]; $$('#classes button').forEach((x) => x.setAttribute('aria-pressed', x === b)); for (let j = 0; j < 8; j++) setAttr(j, c[j + 1], true); chord = Array.from({ length: 8 }, (_, j) => ({ j, t: 0.12 + j * 0.095 })); });

/* ================= causes ================= */
$('#causes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.cause, off = drum.pick === i; drum.pick = off ? -1 : i; $$('#causes button').forEach((x) => x.setAttribute('aria-pressed', !off && x === b)); audio.strike(0.75, 0.4); });

/* ================= endings ================= */
$('#choices').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) end(b.dataset.end); });
function end(kind) {
  if (state.outcome === kind) return; state.outcome = kind; state.k = 0; $$('#choices button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.end === kind)); const [a, b] = ENDINGS[kind]; $('#mend-text').textContent = `${a} ${b}`;
  if (!ready) return; audio.swell(kind); state.burnTo = kind === 'burn' ? 0.13 : 0; const o = form.o.c; iron.shock(o.x, o.y, o.z, kind === 'stars' ? 0.5 : 1.1); if (kind !== 'mend') state.boom = 0.01; else state.boom = 1.5; arousal = 1; $('#again-text').dataset.k = kind;
}
$('#restart').addEventListener('click', () => {
  $('#veil').classList.add('on'); state.burnTo = state.outcome === 'burn' ? 1.3 : state.burnTo; audio.strike(1, 0.9);
  setTimeout(() => {
    state.world = outcomeKey(); state.journey++; state.outcome = null; state.k = state.burn = state.burnTo = 0; iron.cold.fill(0); iron.heat.fill(0); drum.pick = -1; $$('#causes button,#choices button').forEach((x) => x.setAttribute('aria-pressed', false));
    $('#mend-text').textContent = 'Six endings, and they come down to three things you can do with a broken ring. Choose one. Spoilers, naturally.'; try { localStorage.setItem('cold-iron', JSON.stringify({ world: state.world, journey: state.journey })); } catch {}
    showJourney(); scroll.set(0); camReady = false; iron.first = true; setTimeout(() => $('#veil').classList.remove('on'), 350); $('h1').focus({ preventScroll: true });
  }, still ? 60 : 1000);
});
// the best place to stand in each section; also reachable from outside, as in …#die
const spots = { field: () => 0, broken: () => Y.broken + 0.36 * H, wander: () => Y.wander + 0.36 * H, become: () => Y.hh + 0.35 * H, die: () => Y.dh + 0.4 * H, mend: () => Y.mh + 0.3 * H, again: () => Y.again + 0.36 * H };
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => { const f = spots[a.getAttribute('href').slice(1)]; if (!f || !ready) return; e.preventDefault(); scroll.go(f()); }));
// sound: the words switch it, the speaker opens the volume. The chosen volume is remembered in this browser.
{ const box = $('#volume'), words = $('#sound'), speaker = $('#speaker'), slide = $('#slide input'); let pinned = false, over = false, away = 0, back = 0.6;
  const draw = () => { const v = audio.level; words.setAttribute('aria-pressed', audio.on); words.textContent = audio.on ? 'Sound is on' : 'Sound is off'; slide.value = Math.round(v * 100); slide.setAttribute('aria-valuetext', `${slide.value}%`); box.style.setProperty('--v', v); box.dataset.level = !audio.on || v < 0.005 ? 'none' : v < 0.45 ? 'low' : 'high'; };
  const show = () => { const open = pinned || over; box.classList.toggle('out', open); speaker.setAttribute('aria-expanded', open); };
  const keep = () => { const v = audio.level; if (v >= 0.1) back = v; try { localStorage.setItem('cold-iron-volume', v || back); } catch {} }; // `back` is where the words return to after sliding to nothing
  const turn = async (on) => { if (on === audio.on) return; if (on) await audio.start(); else audio.stop(); };
  words.addEventListener('click', async () => { if (!audio.on && audio.level < 0.005) audio.volume(back); await turn(!audio.on); draw(); if (audio.on) audio.strike(0.9, 0.6); });
  slide.addEventListener('input', async () => { audio.volume(slide.value / 100); draw(); await turn(audio.level > 0); draw(); }); // sliding up switches the sound on, sliding to nothing switches it off
  slide.addEventListener('change', () => { keep(); audio.strike(0.7, 0.3); }); // one soft note on letting go, to judge the level by
  speaker.addEventListener('click', () => { pinned = !pinned; if (!pinned) over = false; show(); });
  for (const e of [speaker, $('#slide')]) { e.addEventListener('pointerenter', (p) => { if (p.pointerType !== 'mouse') return; clearTimeout(away); over = true; show(); }); e.addEventListener('pointerleave', () => { clearTimeout(away); away = setTimeout(() => { over = false; show(); }, 350); }); }
  addEventListener('pointerdown', (e) => { if (pinned && !box.contains(e.target)) { pinned = false; show(); } });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pinned) { pinned = over = false; show(); speaker.focus(); } });
  try { const v = parseFloat(localStorage.getItem('cold-iron-volume')); if (v > 0 && v <= 1) { audio.volume(v); back = Math.max(v, 0.1); } } catch {} draw(); }

/* ================= pointer ================= */
let mode = null, downAt = 0, moved = 0, lastSay = '';
const inHarp = () => R.harp && Math.abs(scroll.y - clamp(scroll.y, Y.hh - 0.25 * H, Y.hhe + 0.25 * H)) < 1, inDrum = () => R.drum && Math.abs(scroll.y - clamp(scroll.y, Y.dh - 0.25 * H, Y.dhe + 0.25 * H)) < 1;
const uiAt = (t) => t.closest?.('a,button,input,#marks,header');
function setPtr(e) { ptr.px = e.clientX; ptr.py = e.clientY; ptr.x = (e.clientX / W) * 2 - 1; ptr.y = 1 - (e.clientY / H) * 2; ptr.target = 1; idle = 0; }
function nearBanner() { let best = null; for (const b of banners) if (b.live && b.near < 0.0045 && (!best || b.near < best.near)) best = b; return best; }

addEventListener('pointermove', (e) => {
  if (!ready) return; const ox = ptr.px, oy = ptr.py; setPtr(e); moved += Math.hypot(e.movementX || 0, e.movementY || 0); if (type.held) return type.move(e.clientX, e.clientY);
  if (inHarp() && ox > -90) { const h = R.harp; if (mode?.bead !== undefined) { const s = harp.s[mode.bead], v = clamp(Math.round(Math.pow(99, clamp((s.y1 - 6 - ptr.py) / (s.y1 - s.y0 - 16)))), 1, 99); if (v !== +inputs[mode.bead].value) { setAttr(mode.bead, v); shown[mode.bead] = v; if (Math.random() < 0.5) harp.pluck(mode.bead, 0.5, 3, 0.1); } return; }
    harp.s.forEach((s, j) => { const at = (ptr.py - s.y0) / (s.y1 - s.y0); if (at < 0.02 || at > 0.98) return; if (s.held) { if (Math.abs(ptr.px - s.x) > Math.min(70, h.w / 9)) { const a = harp.letGo(j); after(j, a, at); } else harp.hold(j, ptr.px - s.x, at); } else if ((ox - s.x) * (ptr.px - s.x) < 0) { if (ptr.down) harp.hold(j, ptr.px - s.x, at); else pluck(j, at, clamp((ptr.px - ox) * 0.75, -34, 34)); } }); }
}, { passive: true });
const after = (j, a, at) => { state.plucks++; audio.pluck(pitch(j), clamp(a / 60, 0.2, 1), (j - 3.5) / 5); wind.push(harp.s[j].x / W, 1 - ptr.py / H, a * 0.02, 0, 0.08); };

addEventListener('pointerdown', (e) => {
  if (!ready || e.button > 0) return; setPtr(e); ptr.on = Math.max(ptr.on, 0.6); ptr.down = true; downAt = performance.now(); moved = 0; mode = null;
  if (e.target.classList?.contains('l')) { type.grab(e.target, e.clientX, e.clientY); e.preventDefault(); mode = { letter: 1 }; return; }
  if (uiAt(e.target)) { ptr.down = false; return; }
  aim();
  if (inHarp()) { const j = harp.s.findIndex((s, k) => Math.abs(ptr.px - s.x) < 30 && Math.abs(ptr.py - beadY(k)) < 24); if (j >= 0) { mode = { bead: j }; return; } const k = harp.s.findIndex((s) => Math.abs(ptr.px - s.x) < 14); if (k >= 0) { const s = harp.s[k]; harp.hold(k, ptr.px - s.x || 1, (ptr.py - s.y0) / (s.y1 - s.y0)); } mode = { harp: 1 }; return; }
  if (inDrum()) { const r = R.drum, d = Math.hypot(ptr.px - r.x, ptr.py - r.y) / r.R; if (d < 0.93) mode = { stir: 1 }; else if (d < 1.22) mode = { spin: 1, a: Math.atan2(-(ptr.py - r.y), ptr.px - r.x) }; if (mode) return; }
  const pk = iron.pick(ptr.x, ptr.y, stage.cam, touch ? 1.6 : 1), b = nearBanner();
  if (pk.i >= 0 && pk.i < NB && !(b && (pk.d > 0.006 || iron.sz[pk.i] > b.nearW))) { mode = { blade: pk.i, at: pk.at }; iron.grabDepth = iron.sz[pk.i]; }
  else if (b) { mode = { cloth: b }; b.grab = b.nearI; b.depth = b.nearW; } else if (pk.i >= 0) mode = { shard: pk.i }; else mode = { air: 1 };
});
function up(e) {
  if (!ready) return; const quick = performance.now() - downAt < 260 && moved < 12; if (type.held) { type.drop(); state.threw++; if (!quick) audio.strike(0.2, 0.15); }
  harp?.s.forEach((s, j) => { if (s.held) { const at = s.hy, a = harp.letGo(j); after(j, a, at); } });
  if (iron.hold > 0.05) scatter(); else if (iron.grab >= 0) { iron.loose[iron.grab] = 0.75; const a = iron.grab * 3; if (Math.hypot(iron.v[a], iron.v[a + 1], iron.v[a + 2]) > 5) state.threw++; } 
  if (e.type === 'pointerup' && quick && mode && !mode.letter && !mode.cloth) strike(); if (mode?.cloth) { mode.cloth.grab = -1; if (quick) { mode.cloth.warm = 1; strike(); } }
  if (mode?.spin) drum.free = 1.2; iron.grab = -1; iron.hold = 0; ptr.down = false; mode = null; if (e.pointerType !== 'mouse') ptr.target = 0;
}
addEventListener('pointerup', up); addEventListener('pointercancel', up);
document.addEventListener('pointerleave', () => { ptr.target = 0; }); addEventListener('blur', () => { ptr.target = 0; });
addEventListener('contextmenu', (e) => { if (touch || (mode && !uiAt(e.target))) e.preventDefault(); });
// On touch, a drag that starts upwards or downwards always scrolls; a sideways drag, or a press held still first, plays.
let finger = null; addEventListener('touchstart', (e) => { const t = e.touches[0]; finger = { x: t.clientX, y: t.clientY, k: 0 }; }, { passive: true });
addEventListener('touchmove', (e) => {
  if (!finger) return; const t = e.touches[0], dx = Math.abs(t.clientX - finger.x), dy = Math.abs(t.clientY - finger.y);
  if (!finger.k) { if (mode?.bead !== undefined || iron?.hold > 0.05) finger.k = 1; else if (dx + dy < 6) return; else finger.k = dx > dy ? 1 : 2; }
  if (finger.k === 1 && (mode || type?.held)) e.preventDefault();
}, { passive: false });

function aim() { // a ray from the pointer into the world, and the spot of ground it meets
  const c = stage.cam; ptr.ray.set(ptr.x * pose.tan * (W / H), ptr.y * pose.tan, -1).applyQuaternion(c.quaternion); let t = 30; for (let i = 0; i < 6; i++) { const gy = groundH(c.position.x + ptr.ray.x * t, c.position.z + ptr.ray.z * t); t = ptr.ray.y < -0.004 ? Math.min(90, (gy - c.position.y) / ptr.ray.y) : 90; }
  ptr.ground.copy(c.position).addScaledVector(ptr.ray, t); ptr.gt = t;
}
const at = (d, o) => o.copy(stage.cam.position).addScaledVector(ptr.ray, d);

function strike() {
  state.strikes++; const x = ptr.px / W, y = 1 - ptr.py / H, pk = iron.pick(ptr.x, ptr.y, stage.cam, touch ? 1.6 : 1); arousal = Math.min(1, arousal + 0.35);
  let p = B; if (pk.i >= 0) { const i = pk.i, a = i * 3, L = clamp(iron.len[i] / 5); p.set(iron.p[a], iron.p[a + 1], iron.p[a + 2]); at(iron.sz[i], C); if (i < NB) p.copy(C); iron.hit(i, pk.at, i < NB ? 4.5 : 9, C.copy(pose.fwd).addScaledVector(pose.up, 0.25)); iron.shock(p.x, p.y, p.z, i < NB ? 0.4 : 1); weather.spray(p.x, p.y, p.z, i < NB ? 46 : 70, 2.2 + iron.sz[i] * 0.09, -pose.fwd.x * 0.5, 0.2, -pose.fwd.z * 0.5); audio.strike(L, i < NB ? 0.75 : 0.95, ptr.x); wind.heat(x, y, 1.1, 0.045); stage.strike(x, y, i < NB ? 0.5 : 0.9); if (navigator.vibrate) navigator.vibrate(12); }
  else { aim(); at(Math.min(ptr.gt, 26), p); stage.strike(x, y, 0.45); wind.heat(x, y, 0.5, 0.05); weather.blast(p.x, p.y, p.z, 9); audio.strike(0.08, 0.14, ptr.x); }
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; wind.push(x + (Math.cos(a) * 0.04) / U.uAspect.value, y + Math.sin(a) * 0.04, Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.05); }
  thump(p.x, p.z, pk.i >= 0 ? 1 : 0.6); world.birds.scare(p.x, p.y, p.z, 1); if (inDrum() && drum.on) { const r = R.drum; kick = { x: (ptr.px - r.x) / r.R, y: -(ptr.py - r.y) / r.R, t: 0.12 }; }
}
let kick = null, shockI = 0; const thump = (x, z, k) => { const s = U.uShock.value[shockI++ % 4]; s.set(x, z, 0.5, k); };

function scatter() {
  const h = iron.holdPos, n = iron.n, w = h.w0, k = 6 + iron.hold * 16 * clamp(w / 5, 0.5, 2.2); state.strikes++;
  for (let i = 0; i < n; i++) { const a = i * 3, x = iron.p[a] - h.x, y = iron.p[a + 1] - h.y, z = iron.p[a + 2] - h.z, d = Math.hypot(x, y, z); if (d < w * 1.5) { const f = (k * (0.5 + Math.random())) / (d + 0.1); iron.v[a] += x * f; iron.v[a + 1] += y * f + k * 0.25; iron.v[a + 2] += z * f; iron.w[a] += (Math.random() - 0.5) * 26; iron.w[a + 2] += (Math.random() - 0.5) * 26; iron.loose[i] = i < NW + 8 ? 0.7 : 1; iron.heat[i] = Math.min(1.6, iron.heat[i] + 0.5); } }
  weather.spray(h.x, h.y, h.z, 240, 9); weather.blast(h.x, h.y, h.z, 26); audio.strike(1, 1, ptr.x); setTimeout(() => audio.strike(0.6, 0.6, -ptr.x), 60); stage.strike(ptr.px / W, 1 - ptr.py / H, 1.6); wind.heat(ptr.px / W, 1 - ptr.py / H, 1.8, 0.12); thump(h.x, h.z, 1.4); world.birds.scare(h.x, h.y, h.z, 1.5); arousal = 1; if (navigator.vibrate) navigator.vibrate([20, 30, 60]);
  for (let k2 = 0; k2 < 16; k2++) { const a = (k2 / 16) * TAU; wind.push(ptr.px / W + (Math.cos(a) * 0.08) / U.uAspect.value, 1 - ptr.py / H + Math.sin(a) * 0.08, Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.09); }
}

/* ================= the needle (custom pointer) ================= */
const needle = $('#needle'), nI = needle.firstElementChild, nS = needle.lastElementChild; let nA = 0, nV = 0;
function say(t) { if (t !== lastSay) { lastSay = t; if (t) nS.textContent = t; needle.classList.toggle('say', !!t); } }
function moveNeedle(dt) {
  if (touch || still) return; wind.sample(ptr.px / W, 1 - ptr.py / H, sm); const want = clamp((ptr.vx + sm[0]) * 0.9, -1.2, 1.2); nV += (want - nA) * 130 * dt - nV * 9 * dt; nA += nV * dt; needle.style.transform = `translate3d(${ptr.px}px,${ptr.py}px,0)`; nI.style.transform = `rotate(${nA.toFixed(3)}rad) scaleY(${(1 - 0.3 * (ptr.down ? 1 : 0)).toFixed(2)})`; needle.style.opacity = ptr.target;
}
const sm = [0, 0]; let hoverEl = null; addEventListener('pointerover', (e) => { hoverEl = e.target; }, { passive: true });
function hint() {
  if (type.held) return 'let go'; if (iron.hold > 0.05) return 'let go'; if (hoverEl?.classList?.contains('l')) return 'throw'; if (hoverEl && uiAt(hoverEl)) return ''; if (mode?.cloth) return 'pull hard'; if (mode?.spin) return 'spin';
  if (inHarp()) { const h = R.harp; if (harp.s.some((s, k) => Math.abs(ptr.px - s.x) < 30 && Math.abs(ptr.py - beadY(k)) < 24)) return 'drag'; if (ptr.px > h.x - 20 && ptr.px < h.x + h.w + 20 && ptr.py > h.y && ptr.py < h.y + h.h) return 'strum'; }
  if (inDrum()) { const r = R.drum, d = Math.hypot(ptr.px - r.x, ptr.py - r.y) / r.R; if (d < 0.93) return 'stir'; if (d < 1.2) return 'spin'; }
  if (hovering < 0 || hovering >= NB) if (nearBanner()) return 'pull'; return hovering >= 0 ? (hovering < NB ? 'throw' : 'strike') : '';
}
let hovering = -1, hoverT = 0;

/* ================= every frame ================= */
let camReady = false, sway = v3(), prevY = 0;
export function frame(dt, draw = true) {
  time += still ? dt * 0.3 : dt; scroll.step(dt); const y = scroll.y, vel = scroll.v; idle += dt;
  // breathing: slower when left alone, faster when handled
  arousal = damp(arousal, clamp(Math.abs(vel) * 0.35 + wind.energy * 6), 0.9, dt); breathT += dt * lerp(0.95, 2.3, arousal) * (still ? 0.4 : 1); const b0 = Math.sin(breathT); breath = damp(breath, 0.5 + 0.5 * Math.sign(b0) * Math.pow(Math.abs(b0), 0.8), 6, dt);
  U.uTime.value = time; U.uBreath.value = breath;

  const P = paletteAt(y); state.k = state.outcome ? Math.min(1, state.k + dt * (state.outcome === 'burn' ? 0.42 : 0.36)) : 0;
  P.gust *= 1 + 0.25 * (state.journey > 1 ? 1 : 0); P.expo *= 0.97 + 0.05 * breath; applyPalette(P, stage);
  stage.post.vel = damp(stage.post.vel, still ? 0 : vel, 8, dt); state.burn = damp(state.burn, state.burnTo * (y > Y.mend - H ? 1 : 0), 1.1, dt); stage.post.burn = state.burn < 0.01 ? 0 : state.burn; state.flash *= Math.exp(-dt * 1.7); U.uFlash.value = state.flash + lightning(P, dt);

  // camera, with a little of the pointer and the breath in it
  cameraAt(y); const cam = stage.cam, par = still ? 0 : 1, depthy = y < H ? 0.2 : 0.34; sway.set(damp(sway.x, ptr.x < 5 && !touch ? ptr.x * depthy : 0, 2.4, dt), damp(sway.y, ptr.x < 5 && !touch ? ptr.y * depthy * 0.6 : 0, 2.4, dt), 0);
  const k = camReady ? 1 - Math.exp(-dt * 7) : 1; camReady = true; A.copy(eye); camPos.lerp(A, k); camYaw = lerp(camYaw, look.yaw, k); camPitch = lerp(camPitch, look.pitch, k); camFov = lerp(camFov || look.fov, look.fov, k); cam.fov = camFov; pose.tan = Math.tan((camFov * Math.PI) / 360);
  cam.rotation.set(camPitch + sway.y * 0.03 * par + (breath - 0.5) * 0.0035 * par, camYaw - sway.x * 0.05 * par, -clamp(vel, -3, 3) * 0.0016 * par, 'YXZ'); cam.position.copy(camPos).addScaledVector(A.set(1, 0, 0).applyQuaternion(cam.quaternion), sway.x * par); cam.position.y += sway.y * 0.5 * par + (breath - 0.5) * 0.03 * par;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); cam.vpElements = vp.elements;
  pose.pos.copy(cam.position); pose.right.set(1, 0, 0).applyQuaternion(cam.quaternion); pose.up.set(0, 1, 0).applyQuaternion(cam.quaternion); pose.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);

  // pointer into wind
  ptr.on = damp(ptr.on, ptr.target, 9, dt); const nx = ptr.px / W, ny = 1 - ptr.py / H, inside = ptr.px > -90; if (inside && ptr.lx < -5) { ptr.lx = nx; ptr.ly = ny; } if (!inside) ptr.lx = -9;
  const mx = inside ? clamp((nx - ptr.lx) / dt, -14, 14) * U.uAspect.value : 0, my = inside ? clamp((ny - ptr.ly) / dt, -14, 14) : 0; ptr.vx = damp(ptr.vx, mx, 18, dt); ptr.vy = damp(ptr.vy, my, 18, dt); const sp = Math.hypot(ptr.vx, ptr.vy);
  if (inside && sp > 0.01) wind.push(nx, ny, ptr.vx * dt * 6.5, ptr.vy * dt * 6.5, 0.085); aim();
  U.uPtr.value.set(ptr.ground.x, ptr.ground.y, ptr.ground.z, ptr.gt < 60 ? ptr.on : 0); const hold = iron.hold;
  wind.step(dt, still ? 0 : -vel * 0.55); wind.drawMist(dt, inside ? ptr.lx : -9, inside ? ptr.ly : -9, inside ? nx : -9, inside ? ny : -9, inside ? clamp(sp * 0.35, 0, 0.6) * ptr.on : 0, inside ? (clamp(sp * 0.03, 0, 0.1) + hold * 0.06) * ptr.on : 0); if (inside) { ptr.lx = nx; ptr.ly = ny; }
  U.uShock.value.forEach((s) => { if (s.w > 0.001) { s.z += dt * 24; s.w *= Math.exp(-dt * 0.95); } }); 

  arrange(y);

  // holding and dragging
  if (ptr.down && mode) {
    const long = performance.now() - downAt > 240 || demo; if (mode.blade !== undefined && moved > 7 && iron.grab < 0 && iron.hold < 0.05) { iron.grab = mode.blade; iron.grabPos = v3(); }
    if (iron.grab >= 0) at(iron.grabDepth, iron.grabPos); else if (long && moved < 14 && (mode.shard !== undefined || mode.air || mode.blade !== undefined) && iron.hold < 0.05) { let d = 0, n = 0; for (let i = 0; i < iron.n; i++) if (iron.sz[i] > 2 && iron.sz[i] < 90 && Math.hypot((iron.sx[i] - ptr.x) * U.uAspect.value, iron.sy[i] - ptr.y) < 0.4) { d += 1 / iron.sz[i]; n++; } iron.holdD = n ? clamp(n / d, 6, 74) : 14; iron.hold = 0.051; }
    if (iron.hold > 0.05) { iron.hold = Math.min(1, iron.hold + dt * 0.62); at(iron.holdD, iron.holdPos); iron.holdPos.w0 = iron.holdD * pose.tan * (0.16 + 0.26 * iron.hold); U.uHeatPos.value.set(iron.holdPos.x, iron.holdPos.y, iron.holdPos.z, iron.hold * 3); if (Math.random() < iron.hold * 0.7) weather.spray(iron.holdPos.x, iron.holdPos.y, iron.holdPos.z, 2, 4); wind.push(nx, ny, -ptr.vx * 0.02 + Math.sin(time * 9) * 0.05, 0.05, 0.12); stage.post.vel = Math.max(stage.post.vel, iron.hold * 0.55); }
    if (mode.spin) { const r = R.drum, a = Math.atan2(-(ptr.py - r.y), ptr.px - r.x); let d = a - mode.a; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; mode.a = a; drum.omega = damp(drum.omega, clamp(d / dt, -9, 9), 14, dt); }
  } 
  if (iron.hold <= 0.05) U.uHeatPos.value.w *= Math.exp(-dt * 6);

  // the outcome keeps feeding heat or cold into the iron
  if (state.outcome) { const g = dt * 1.4; for (let i = NB; i < iron.n; i++) { if (state.outcome !== 'stars') iron.cold[i] -= iron.cold[i] * g; if (state.outcome === 'stars') iron.cold[i] += ((0.35 + 1.5 * iron.par[i].jr * iron.par[i].jr) * state.k - iron.cold[i]) * g; else if (state.outcome === 'burn') { if (iron.heat[i] < 1.05) iron.heat[i] += dt * 1.6 * state.k * (y < Y.again - 0.4 * H ? 1 : 0.45); iron.hotW[i] = 0.4; } else if (state.k < 1 && state.k > 0.25) { if (iron.heat[i] < 1.25) iron.heat[i] += dt * 1.9; iron.hotW[i] = 0.4; } } }
  else if (iron.cold[NB] > 0.001) for (let i = NB; i < iron.n; i++) iron.cold[i] *= Math.exp(-dt * 1.5);
  if (state.world === 'ashen' && y < Y.broken - 0.5 * H && !state.outcome) for (let i = NB; i < iron.n; i++) if (iron.heat[i] < 0.42 + 0.25 * Math.sin(time * 0.8 + iron.par[i].roll)) { iron.heat[i] += dt * 0.5; iron.hotW[i] = 0.3; } 
  if (state.world === 'starlit' && y < Y.broken - 0.5 * H && !state.outcome) for (let i = NB; i < iron.n; i++) iron.cold[i] += (0.5 * iron.par[i].jr * iron.par[i].jr - iron.cold[i]) * dt;
  if (state.boom > 0) { state.boom -= dt; if (state.boom <= 0) { const o = form.o.c; state.flash = state.outcome === 'burn' ? 0.6 : 1.4; stage.strike(R.ring.x / W, 1 - R.ring.y / H, 2.2); weather.spray(o.x, o.y, o.z, 260, 12); weather.blast(o.x, o.y, o.z, 40); state.boom = 0; } }

  const charge = smooth(Y.broken - 1.3 * H, Y.broken - 0.66 * H, y) * (1 - smooth(Y.broken - 0.6 * H, Y.broken - 0.1 * H, y));
  if (charge > 0.02) for (let i = NB; i < iron.n; i++) { const w = charge * (0.35 + 0.75 * iron.par[i].jr); if (iron.heat[i] < w) iron.heat[i] += dt * 1.9 * charge; iron.hotW[i] = Math.max(iron.hotW[i], 0.16); iron.ra[i] = Math.max(iron.ra[i], charge * charge * 0.012); }
  // the opening screen stays calm: strikes only warm the iron to an ember there, and the blaze belongs to the walk through the ring
  const past = state.outcome ? 1 : smooth(Y.broken - 1.1 * H, Y.broken - 0.75 * H, y);
  iron.capRing = lerp(0.4, 2, past); iron.capBlade = lerp(0.6, 2, past); stage.post.heatK = lerp(0.25, 1, past);
  const gateY = Y.broken - 0.6 * H; if ((prevY < gateY) !== (y < gateY) && Math.abs(y - prevY) < H) { const down = y > prevY; state.flash = down ? 0.9 : 0.3; stage.strike(0.5, 0.5, down ? 2 : 0.8); audio.strike(1, down ? 0.25 : 0.15); thump(0, -70, 1.4); world.birds.scare(0, RING.c.y, -70, 1.4); if (down) { weather.spray(0, RING.c.y, -66, 200, 14, 0, 0, 0.8); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; wind.push(0.5 + Math.cos(a) * 0.1, 0.5 + Math.sin(a) * 0.14, Math.cos(a) * 2.4, Math.sin(a) * 2.4, 0.12); } arousal = 1; } }
  RING.spin = time * 0.02 + scroll.y / H * 0.05; iron.step(Math.min(dt, 1 / 40), cam, ptr); stage.lettering.on = iron.title.some((v) => v > 0.02);

  // cloth
  banners.forEach((b, i) => {
    const c = bar(i), dz = cam.position.z - c.z, live = dz > -4 && dz < 46 && U.uGround.value > 0.03; b.live = live; b.mesh.visible = live && dz > -3; if (!live) { b.ready = false; return; }
    const a = (NW + 8 + i * 3 + 2) * 3, q = iron.q, q4 = (NW + 8 + i * 3 + 2) * 4; b.c.set(iron.p[a], iron.p[a + 1] - 0.07, iron.p[a + 2]); const X = q[q4], Yq = q[q4 + 1], Zq = q[q4 + 2], Wq = q[q4 + 3]; b.ax.set(2 * (X * Yq - Wq * Zq), 1 - 2 * (X * X + Zq * Zq), 2 * (Yq * Zq + Wq * X)); b.nz.copy(c.nz); if (b.grab >= 0) at(b.depth, b.hit); b.step(Math.min(dt, 1 / 45), time, wind, cam, ptr, b.hit);
  });

  // strings
  const hOn = smooth(Y.hh - 0.55 * H, Y.hh - 0.02 * H, y) * (1 - smooth(Y.hhe + 0.12 * H, Y.hhe + 0.7 * H, y));
  if (hOn > 0) { const h = R.harp; harp.s.forEach((s, j) => { const u = (j + 0.5) / 8; s.x = h.x + u * h.w; s.y0 = h.y + (0.0 - 0.035 * Math.sin(u * Math.PI)) * h.h; s.y1 = h.y + (1.0 + 0.06 * Math.sin(u * Math.PI)) * h.h; }); chord = chord.filter((c) => (c.t -= dt) > 0 || (pluck(c.j, 0.38, 26), false)); harp.step(dt, wind, (s) => { wind.sample(s.x / W, 1 - (s.y0 + s.y1) / 2 / H, sm); return sm[0] * 260; }); harp.place(pose, HD, hOn); for (let j = 0; j < 8; j++) { shown[j] = damp(shown[j], +inputs[j].value, 7, dt); } }
  else harp.mesh.visible = false;

  // grains
  const dOn = smooth(Y.dh - 0.62 * H, Y.dh - 0.1 * H, y) * (1 - smooth(Y.dhe + 0.05 * H, Y.dhe + 0.55 * H, y)); drum.on = dOn > 0.01;
  if (drum.on) { const r = R.drum; drum.free = Math.max(0, (drum.free || 0) - dt * 0.4); if (!(mode?.spin)) drum.omega = damp(drum.omega, clamp(vel * 2.1, -5, 5) + 0.17, drum.free > 0 ? 0.6 : 5, dt); const gx = (ptr.px - r.x) / r.R, gy = -(ptr.py - r.y) / r.R, asp = H / r.R; stir.on = ptr.on > 0.1 && Math.hypot(gx, gy) < 1.1; stir.x = gx; stir.y = gy; stir.vx = ptr.vx * asp; stir.vy = ptr.vy * asp; stir.down = mode?.stir ? 1 : 0; stir.r = 0.12 + 0.1 * stir.down; if (kick) { stir.on = true; stir.x = kick.x; stir.y = kick.y; stir.r = 0.34; stir.down = 1.8; kick.t -= dt; if (kick.t < 0) kick = null; } drum.step(dt, stir); drum.place(pose, DD, r.x, r.y, r.R, dOn, stage.H / H); } else drum.mesh.visible = false;

  weather.update(Math.min(dt, 1 / 30), P); world.update(dt, time, P); type.step(Math.min(dt, 1 / 40), y, ptr, W, H, still ? 0 : vel, stickOffset);
  hoverT += dt; if (hoverT > 0.08) { hoverT = 0; hovering = ptr.on > 0.3 && !ptr.down ? iron.pick(ptr.x, ptr.y, cam).i : -1; say(touch ? '' : hint()); section(y); }
  moveNeedle(dt); { // how hard the air is being pushed, for the sound: quick to rise, slower to die away, and levelling off so even a wild flick stays gentle
    const ease = (now, to) => now + (to - now) * (1 - Math.exp(-dt / (to > now ? 0.14 : 0.55))), m = touch ? 0 : sp, f = Math.abs(vel); hand = ease(hand, m / (m + 2.2)); fall = ease(fall, f / (f + 2.2)); }
  audio.update({ gust: P.gust * (0.3 + 0.7 * P.ground), hand, fall, side: ptr.x, grit: drum.on ? drum.flow * dOn : 0, dark: 1 - P.ground });
  if (draw) stage.render(dt); prevY = y;
}
const camPos = v3(0, E0, 0), vp = new T.Matrix4(), stir = { on: false, x: 0, y: 0, vx: 0, vy: 0, r: 0.1, down: 0 }; let camYaw = 0, camPitch = HEROPITCH, camFov = 0, demo = false;
const stickOffset = (el) => { const h = el.parentElement, k = el.id === 'harp-stage' ? [Y.hh, Y.hhe] : el.id === 'drum-stage' ? [Y.dh, Y.dhe] : [Y.mh, Y.mhe]; return clamp(scroll.y - k[0], 0, k[1] - k[0]) - clamp(type.base - k[0], 0, k[1] - k[0]); };
let bolt = 0, nextBolt = 3; function lightning(P, dt) { const on = smooth(7, 9.5, P.wx); bolt *= Math.exp(-dt * 7); if (on > 0 && !still && (nextBolt -= dt) < 0) { nextBolt = 2.5 + Math.random() * 6; bolt = 0.8 + Math.random() * 0.7; setTimeout(() => audio.strike(1, 0.35, Math.random() * 2 - 1), 260); } return bolt * on * (0.6 + 0.4 * Math.sin(time * 70)); }
let secNow = ''; function section(y) { let s = secs[0]; for (const k of secs) if (y > Y[k] - H * 0.5) s = k; if (s !== secNow) { secNow = s; document.body.dataset.at = s; $$('#marks a').forEach((a) => a.getAttribute('href') === '#' + s ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); if (s === 'again') $('#tally').textContent = tally(); } }
const plural = (n, a, b = a + 's') => `${n} ${n === 1 ? a : b}`;
function tally() { const p = []; if (state.strikes) p.push(`struck ${plural(state.strikes, 'blow')}`); if (state.plucks) p.push(`plucked ${plural(state.plucks, 'string')}`); if (state.threw) p.push(`threw ${plural(state.threw, 'thing')}`); if (state.tore) p.push(`tore down ${plural(state.tore, 'banner')}`); if (!p.length) return 'You touched nothing this time. The next journey is more fun if you do.'; const l = p.pop(); return `This time you ${p.length ? p.join(', ') + ' and ' : ''}${l}.`; }

/* ================= keeping it smooth ================= */
// Watches for late frames. Sharpness is given up first and only comes back once everything has been smooth for a while.
// On a fast screen that it cannot fill, it draws on every second refresh: an even 60 looks far smoother than an uneven 90.
const pace = { dts: [], hz: 1 / 60, calm: 0, late: 0, steady: false };
function stageAdapt(dt) {
  const p = pace; p.dts.push(dt); if (p.dts.length < 90) return;
  const s = p.dts.sort((a, b) => a - b), mid = s[45]; if (!p.steady) p.hz = Math.min(p.hz, Math.max(1 / 165, s[8])); const goal = Math.max(p.hz, 1 / 61), over = s.filter((d) => d > goal * 1.4).length / 90; p.late = over; p.dts = []; if (!p.steady && p.hz < 0.0115 && s[60] > p.hz * 1.5) p.steady = true;
  let a = stage.adapt ?? 1; const g = stage.gpuMs, heavy = g ? g > 9.5 : over > 0.12 || mid > goal * 1.25, light = g ? g < 7.2 : over < 0.04;
  if (heavy) { p.calm = 0; p.bad = (p.bad || 0) + 1; if (p.bad < 2) return; p.bad = 0;
    if (a > 0.62) a = Math.max(0.62, a * (over > 0.4 ? 0.86 : 0.93)); else if (Q.samples > 2) Q.samples = 2; else if (!p.thin) { p.thin = 1; world.density(0.62); return; } else return;
  } else { p.bad = 0; p.calm++; if (p.calm < 5 || a >= 1 || !light) return; p.calm = 3; a = Math.min(1, a * 1.05); }
  stage.adapt = a; resize();
}

/* ================= #stats: a small readout for tuning ================= */
const stats = { on: /stats/.test(location.hash), n: 0, t: 0, js: 0, worst: 0, paint: 0 };
addEventListener('hashchange', () => { stats.on = /stats/.test(location.hash); });
addEventListener('keydown', (e) => { if (e.key === '`') { stats.on = !stats.on; if (!stats.on && stats.el) { stats.el.remove(); stats.el = null; } } });
const chan = new MessageChannel(); chan.port1.onmessage = () => { stats.paint += performance.now() - stats.end; };
function showStats(dt, js) {
  const s = stats; s.n++; s.t += dt; s.js += js; s.worst = Math.max(s.worst, dt); (s.d ||= []).push(dt); s.end = performance.now(); chan.port2.postMessage(0); if (s.t < 2) return; if (!s.el) { s.el = document.createElement('pre'); s.el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:6px 10px;background:#000c;color:#fff;font:14px/1.35 monospace;pointer-events:none'; document.body.append(s.el); }
  s.d.sort((a, b) => a - b); const q = (k) => (s.d[(s.d.length * k) | 0] * 1000).toFixed(0);
  s.el.textContent = `${(s.n / s.t).toFixed(0)} fps  frame p10 ${q(0.1)} p50 ${q(0.5)} p90 ${q(0.9)} p99 ${q(0.99)} ms\ngpu ${stage.gpuMs.toFixed(1)}  js ${(s.js / s.n).toFixed(1)}  paint ${(s.paint / s.n).toFixed(1)} ms\n${stage.W}x${stage.H}  x${(stage.adapt ?? 1).toFixed(2)}  msaa ${Q.samples}  loose ${type.items.filter((o) => o.live).length}\n${secNow}  tris ${(stage.r.info.render.triangles / 1000) | 0}k  calls ${stage.r.info.render.calls}`; s.n = s.t = s.js = s.worst = s.paint = 0; s.d = [];
}

/* ================= start ================= */
// Built in steps with a pause after each, so the title is on screen at once and the bar shows real progress.
let steps = 0; const done = () => { $('#load').style.setProperty('--p', ++steps / 8); return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };
async function boot() {
  const canvas = $('#world'), h = location.hash;
  await Promise.race([Promise.all([document.fonts.load('600 60px "Grenze Gotisch"'), document.fonts.load('400 20px Grenze')]), new Promise((r) => setTimeout(r, 2500))]); await done();
  stage = new Stage(canvas); Q = tier(stage.gl); if (/test/.test(h)) Object.assign(Q, { mp: 9, samples: 4 }); await done();
  wind = new Wind(stage.r); type = new Type(wind); type.split(document.body); world = new World(stage, Q); await done();
  iron = new Iron(stage, wind, Q); stage.lettering = { scene: iron.outline, on: false }; stage.stillHue = still; weather = new Weather(stage, Q); await done();
  banners = REGIONS.map((r, i) => { const b = new Banner(stage.scene, i, { ...r, c0: hexToLinear(r.c0), c1: hexToLinear(r.c1) }); b.hit = v3(); b.onRip = (x, y, z) => { weather.spray(x, y, z, 6, 2); audio.strike(0.05, 0.2); if (b.pinned.reduce((a, c) => a + c, 0) === 3) state.tore++; }; return b; }); await done();
  harp = new Harp(stage.scene); drum = new Drum(stage.scene, CAUSES.map((c) => c[2])); await done();
  layout(); type.base = window.scrollY; total(); await done();
  await Promise.race([stage.r.compileAsync(stage.scene, stage.cam), new Promise((r) => setTimeout(r, 7000))]); await done();
  addEventListener('resize', () => { clearTimeout(boot.t); boot.t = setTimeout(() => { layout(); type.base = window.scrollY; }, 140); });
  if (spots[h.slice(1)]) scroll.set(spots[h.slice(1)]()); addEventListener('hashchange', () => { const f = spots[location.hash.slice(1)]; if (f) scroll.go(f()); }); ready = true; window.coldIron = { stage, wind, world, iron, weather, banners, harp, drum, type, scroll, state, ptr, frame, layout, U, Y, PAL, strike, scatter, end, audio, set demo(v) { demo = v; }, get cur() { return cur; } };
  if (/test/.test(h)) { html.classList.add('gl', 'needle'); window.ready = true; return; }
  let last = 0; canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); html.classList.remove('gl', 'live', 'needle'); ready = false; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
  const loop = (t) => { if (!ready) return; if (pace.steady && t - last < 11.5) { requestAnimationFrame(loop); return; } const dt = clamp((t - (last || t - 16)) / 1000, 0.001, 0.05); last = t; const t0 = performance.now(); frame(dt); if (stats.on) showStats(dt, performance.now() - t0); if (!html.classList.contains('gl') && time > 0.05) { html.classList.add('gl'); if (!touch && !still) html.classList.add('needle'); setTimeout(() => html.classList.add('live'), 2200); } if (time > 1.5 && document.visibilityState === 'visible' && dt < 0.049) stageAdapt(dt); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
boot().catch((e) => { console.error(e); html.classList.remove('gl', 'needle'); html.classList.add('plain'); }); // the words stay readable without the world
