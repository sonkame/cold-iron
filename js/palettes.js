// Every place on the page is a set of light, fog, grass and weather values. Scrolling blends one into the next.
import { U } from './shared.js';
import { hexToLinear, lerp } from './util.js';

const base = {
  // colours: top of the sky, haze, glow round the sun, sun, underside, studio light on metal, grass root / tip / sheen
  zen: '#20292e', hor: '#7d8987', glow: '#d3d6c8', sunC: '#fff1d8', gnd: '#2b3332', strip: '#dfe9ec', gA: '#0b0f0d', gB: '#5b6250', gS: '#b3bba8',
  fogD: 0.0125, fogH: 0.085, az: 7, el: 2.6, stars: 0, water: 0, ground: 1, grass: 1, gust: 1, mist: 1, ridge: 1, birds: 1,
  gk: 1, sk: 1, disc: 1, iron: 1, rays: 0.55, expo: 1, sat: 1.12, contrast: 1.2, vig: 0.62, bloom: 0.1,
  // weather: amount, size, fall speed, sideways drift, turbulence, glow, shape (0 mote, 1 streak, 2 leaf, 3 flake), colour
  wn: 0.35, ws: 1, wy: -0.1, wx: 0.5, wt: 0.5, wg: 0, wk: 0, wc: '#dfe3d4',
};
const make = (o) => ({ ...base, ...o });

export const RAW = {
  field: make({ iron: 0.5, zen: '#0a1014', hor: '#3d4a4e', glow: '#f6efd8', gk: 1.5, sunC: '#fff4de', sk: 2, gnd: '#141a1b', fogD: 0.0085, fogH: 0.15, gA: '#050706', gB: '#2b3228', gS: '#c4ccbd', rays: 1.1, contrast: 1.42, vig: 0.8, mist: 0.8, expo: 0.95, sat: 1.05 }),
  gate: make({ iron: 0.6, zen: '#161b1e', hor: '#69716e', glow: '#e6e2cf', fogD: 0.014, rays: 0.8, birds: 0.4 }),
  void: make({ disc: 0, zen: '#0b0d0f', hor: '#191d1f', glow: '#59605f', sunC: '#e8ecec', gnd: '#060708', strip: '#f2f6f8', fogD: 0.013, fogH: 0.004, az: -18, el: 11, ground: 0, grass: 0, mist: 0, ridge: 0, birds: 0, rays: 0.4, vig: 0.8, contrast: 1.24, wn: 0.4, ws: 0.8, wy: 0.05, wx: 0.05, wt: 0.35, wc: '#8f999b' }),

  limgrave: make({ zen: '#16211f', hor: '#66756a', glow: '#eae6b8', gk: 1.2, contrast: 1.32, sunC: '#fff0c4', gA: '#0c130c', gB: '#6d7b46', gS: '#d5dba6', fogD: 0.011, az: 24, el: 7, gust: 1.75, grass: 1.12, wn: 0.55, ws: 1.1, wy: -0.35, wx: 5.2, wt: 1.3, wk: 2, wc: '#8d9a63', birds: 0 }),
  liurnia: make({ zen: '#1f2f3b', hor: '#6f858f', glow: '#dcebf2', gk: 1.1, sunC: '#f6fbff', gnd: '#44535c', gA: '#121a1c', gB: '#61757a', gS: '#cfe0e4', fogD: 0.015, fogH: 0.075, az: -14, el: 9, contrast: 1.3, water: 1, gust: 0.45, grass: 0.82, mist: 1.35, wn: 0.6, ws: 0.9, wy: -0.05, wx: 0.25, wt: 0.3, wc: '#e6f1f5', sat: 1.08, birds: 0 }),
  caelid: make({ contrast: 1.3, zen: '#2a0c0a', hor: '#7c2f1c', glow: '#f07a43', sunC: '#ffb27c', gnd: '#2a0d0a', strip: '#ffd2bd', gA: '#130605', gB: '#6e261b', gS: '#d9714d', fogD: 0.02, fogH: 0.07, az: 16, el: 4.5, gust: 0.6, grass: 0.74, mist: 0.9, wn: 1, ws: 1.5, wy: 0.42, wx: 0.35, wt: 1.1, wg: 0.5, wk: 0, wc: '#ff8a55', sat: 1.2, birds: 0 }),
  altus: make({ zen: '#38331f', hor: '#a88a49', glow: '#ffe3a0', gk: 1.1, contrast: 1.28, sunC: '#fff0c2', gnd: '#4a3d22', strip: '#fff1d0', gA: '#191204', gB: '#a98336', gS: '#ffe2a0', fogD: 0.0115, az: -20, el: 8, gust: 1.05, grass: 1.05, mist: 0.75, wn: 0.75, ws: 2, wy: -0.75, wx: 1.5, wt: 1.5, wk: 2, wc: '#e3b24c', sat: 1.12, birds: 0 }),
  mountaintops: make({ zen: '#2f3d49', hor: '#8595a0', glow: '#eef4f7', gk: 1.05, sunC: '#ffffff', gnd: '#8f9ca5', gA: '#4e5a63', gB: '#d7e0e5', gS: '#ffffff', fogD: 0.02, fogH: 0.06, az: 10, el: 10, gust: 1.5, grass: 0.4, mist: 1.3, wn: 1, ws: 1.2, wy: -1.15, wx: 3.4, wt: 1.5, wk: 3, wc: '#f7fbff', sat: 1, contrast: 1.26, birds: 0 }),
  farum: make({ zen: '#141a22', hor: '#46525a', glow: '#b9b190', sunC: '#fff0c4', gnd: '#141a1f', gA: '#090b0c', gB: '#545747', gS: '#c9c8a8', fogD: 0.0145, az: -26, el: 14, gust: 2.5, grass: 0.62, mist: 0.8, wn: 0.9, ws: 1, wy: -2, wx: 9.5, wt: 2.4, wk: 1, wc: '#aeb8b9', contrast: 1.24, birds: 0 }),

  strings: make({ disc: 0.12, zen: '#0a1114', hor: '#15232a', glow: '#4c6670', sunC: '#dcebf0', gnd: '#05080a', strip: '#e2f0f5', fogD: 0.012, fogH: 0.004, az: 10, el: 16, ground: 0, grass: 0, mist: 0, ridge: 0, birds: 0, rays: 0.3, vig: 0.85, contrast: 1.22, wn: 0.3, ws: 0.7, wy: 0.06, wx: 0.05, wt: 0.3, wc: '#7e98a1' }),
  drum: make({ disc: 0, zen: '#080707', hor: '#14100e', glow: '#3a2a21', sunC: '#ffe3cc', gnd: '#040303', strip: '#ffeade', fogD: 0.011, fogH: 0.004, az: 0, el: -8, ground: 0, grass: 0, mist: 0, ridge: 0, birds: 0, rays: 0.2, vig: 0.9, contrast: 1.2, bloom: 0.13, wn: 0.35, ws: 0.8, wy: 0.5, wx: 0.1, wt: 0.6, wg: 0.9, wc: '#ff8f4a' }),
  choice: make({ disc: 0, zen: '#07090c', hor: '#10151a', glow: '#3a444e', sunC: '#e8eef4', gnd: '#030405', strip: '#eef4fa', fogD: 0.011, fogH: 0.004, az: 0, el: 0.6, stars: 0.55, ground: 0, grass: 0, mist: 0, ridge: 0, birds: 0, rays: 0.35, vig: 0.8, wn: 0.3, ws: 0.7, wy: 0.05, wx: 0.05, wt: 0.3, wc: '#9fb0c0' }),

  // the three ways it can end, which also become the opening of the next journey
  mended: make({ iron: 0.8, zen: '#2c3a40', hor: '#8f8363', glow: '#ffe9b4', gk: 1.25, sunC: '#fff3d2', sk: 1.6, gnd: '#3a3526', strip: '#fff3d8', gA: '#0b0f05', gB: '#666c36', gS: '#fff0bd', fogD: 0.0088, fogH: 0.13, az: 6, el: 4.2, gust: 0.9, grass: 1.12, mist: 0.8, rays: 1, expo: 0.98, contrast: 1.34, sat: 1.12, wn: 0.6, ws: 1.3, wy: 0.1, wx: 0.6, wt: 0.7, wg: 0.25, wc: '#fff0c0' }),
  starlit: make({ zen: '#060b16', hor: '#22374d', glow: '#8fb2cf', sunC: '#e6f2ff', gnd: '#0a121b', strip: '#d5e8ff', gA: '#04070a', gB: '#33495a', gS: '#b7d6ec', fogD: 0.0115, az: -6, el: 9, stars: 1.3, gust: 0.6, grass: 1, mist: 1.1, rays: 0.5, sat: 1.15, contrast: 1.2, wn: 0.5, ws: 0.9, wy: 0.12, wx: 0.2, wt: 0.4, wg: 0.5, wc: '#bfe0ff' }),
  ashen: make({ zen: '#1a1210', hor: '#5b3a2a', glow: '#ff9a55', sunC: '#ffc08a', gnd: '#1a0e0a', strip: '#ffd9bf', gA: '#060403', gB: '#2c211b', gS: '#8a5a3c', fogD: 0.0165, az: 9, el: 2.4, gust: 1.1, grass: 0.62, mist: 1.1, rays: 0.75, sat: 1.12, contrast: 1.24, wn: 1, ws: 1.2, wy: 0.9, wx: 0.9, wt: 1.3, wg: 1.2, wc: '#ff8d44', birds: 0.5 }),
};

const COL = ['zen', 'hor', 'glow', 'sunC', 'gnd', 'strip', 'gA', 'gB', 'gS', 'wc'];
export const PAL = {};
for (const [k, v] of Object.entries(RAW)) { const o = { ...v }; for (const c of COL) o[c] = hexToLinear(v[c]); PAL[k] = o; }

const NUM = Object.keys(base).filter((k) => !COL.includes(k) && k !== 'wk');
export function blend(out, a, b, t) {
  for (const k of NUM) out[k] = lerp(a[k], b[k], t);
  for (const c of COL) { const o = out[c] || (out[c] = [0, 0, 0]); for (let i = 0; i < 3; i++) o[i] = lerp(a[c][i], b[c][i], t); }
  out.wk = t < 0.5 ? a.wk : b.wk; out.wkA = a.wk; out.wkB = b.wk; out.wkT = a.wk === b.wk ? 0 : t;
  return out;
}

export function applyPalette(P, stage) {
  const set = (u, c) => U[u].value.setRGB(c[0], c[1], c[2]);
  set('uZen', P.zen); set('uHor', P.hor); U.uGlow.value.setRGB(...P.glow).multiplyScalar(P.gk); U.uSunC.value.setRGB(...P.sunC).multiplyScalar(P.sk); set('uGnd', P.gnd); set('uStrip', P.strip); set('uGA', P.gA); set('uGB', P.gB); set('uGS', P.gS); set('uAccent', P.wc);
  const az = (P.az * Math.PI) / 180, el = (P.el * Math.PI) / 180;
  U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  U.uFogD.value = P.fogD; U.uFogH.value = P.fogH; U.uStars.value = P.stars; U.uGround.value = P.ground; U.uWater.value = P.water; U.uGrassH.value = P.grass; U.uDisc.value = P.disc; U.uIron.value = P.iron; U.uGust.value = P.gust;
  const q = stage.post; q.rays = P.rays; q.expo = P.expo; q.sat = P.sat; q.contrast = P.contrast; q.vig = P.vig; q.bloomK = P.bloom;
}
