// Small maths helpers shared by every module.
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Frame-rate independent easing towards a target.
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const TAU = Math.PI * 2;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hexToLinear = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
};

// The ground. The same function exists in GLSL (see shared.js), so grass, blades and camera agree.
export const groundH = (x, z) =>
  Math.sin(x * 0.043 + 1.7) * Math.cos(z * 0.037 - 0.4) * 0.9 +
  Math.sin(x * 0.117 + z * 0.083) * 0.22 +
  Math.sin(x * 0.021 - z * 0.017 + 2.1) * 1.3;
