// One wind for the whole page: a small fluid simulation in screen space.
// The pointer and the scroll push it; grass, iron, cloth, embers, mist and the words all read from it.
import * as T from '../lib/three.js';
import { U } from './shared.js';
import { Pass, hdr } from './stage.js';
import { clamp } from './util.js';

const MIST = /* glsl */ `
uniform sampler2D prev,uWind,uNoise; uniform vec4 seg,spot; uniform vec4 k; uniform float uTime,uAspect; out vec4 o;
// r: how much mist has been wiped away, g: heat left in the air
void main(){
  float dt=k.x; vec2 w=texture(uWind,vUv).xy; vec2 A=vec2(uAspect,1.);
  float h=texture(prev,vUv).g;
  vec2 rise=vec2((texture(uNoise,vUv*3.+vec2(0.,-uTime*.2)).g-.5)*.10,.13)*min(h,1.6);
  vec4 a=texture(prev,vUv-(w*.55/A)*dt), b=texture(prev,vUv-(w*.45/A+rise/A)*dt);
  float r=a.r*exp(-dt*.42), g=b.g*exp(-dt*1.05);
  vec2 p=vUv*A, s0=seg.xy*A, s1=seg.zw*A, d=s1-s0; float t=clamp(dot(p-s0,d)/max(dot(d,d),1e-6),0.,1.); float l=length(p-s0-d*t);
  r+=(1.-r)*exp(-l*l*90.)*k.y; g+=exp(-l*l*900.)*k.z;
  float q=length((vUv-spot.xy)*A); g+=exp(-q*q/(spot.z*spot.z))*spot.w; r+=(1.-r)*exp(-q*q/(spot.z*spot.z*9.))*min(spot.w,1.);
  o=vec4(clamp(r,0.,1.),min(g,3.),0.,1.);
}`;

export class Wind {
  constructor(renderer) {
    this.r = renderer;
    const w = (this.w = 64), h = (this.h = 36), n = w * h;
    this.u = new Float32Array(n); this.v = new Float32Array(n);
    this.u0 = new Float32Array(n); this.v0 = new Float32Array(n);
    this.p = new Float32Array(n); this.div = new Float32Array(n);
    this.data = new Uint16Array(n * 2);
    this.tex = new T.DataTexture(this.data, w, h, T.RGFormat, T.HalfFloatType);
    this.tex.minFilter = this.tex.magFilter = T.LinearFilter;
    U.uWind.value = this.tex;
    this.a = hdr(256, 144); this.b = hdr(256, 144);
    this.mist = new Pass(MIST, {
      prev: { value: null }, uWind: U.uWind, uNoise: U.uNoise, uTime: U.uTime, uAspect: U.uAspect,
      seg: { value: new T.Vector4(0.5, 0.5, 0.5, 0.5) }, spot: { value: new T.Vector4(0, 0, 0.1, 0) }, k: { value: new T.Vector4() },
    });
    U.uMist.value = this.a.texture;
    this.energy = 0; this.spots = [];
    this.half = T.DataUtils.toHalfFloat;
  }

  // x,y in 0..1 with y up; dx,dy in screen heights per second
  push(x, y, dx, dy, radius = 0.09) {
    const { w, h, u, v } = this, asp = U.uAspect.value;
    const cx = x * w, cy = y * h, rx = (radius / asp) * w * 2.2, ry = radius * h * 2.2;
    for (let j = Math.max(1, (cy - ry) | 0); j < Math.min(h - 1, cy + ry); j++)
      for (let i = Math.max(1, (cx - rx) | 0); i < Math.min(w - 1, cx + rx); i++) {
        const a = ((i + 0.5) / w - x) * asp, b = (j + 0.5) / h - y, g = Math.exp(-(a * a + b * b) / (radius * radius));
        const k = i + j * w; u[k] += dx * g; v[k] += dy * g;
      }
  }
  heat(x, y, amount, radius = 0.05) { this.spots.push([x, y, radius, amount]); }

  sample(x, y, out) {
    const { w, h, u, v } = this;
    const fx = clamp(x * w - 0.5, 0, w - 1.001), fy = clamp(y * h - 0.5, 0, h - 1.001);
    const i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, k = i + j * w;
    const s = (1 - a) * (1 - b), t = a * (1 - b), q = (1 - a) * b, z = a * b;
    out[0] = u[k] * s + u[k + 1] * t + u[k + w] * q + u[k + w + 1] * z;
    out[1] = v[k] * s + v[k + 1] * t + v[k + w] * q + v[k + w + 1] * z;
    return out;
  }

  step(dt, scrollV) {
    const { w, h, u, v, u0, v0, p, div } = this, asp = U.uAspect.value, n = w * h;
    // scrolling drags the whole column of air with it
    if (scrollV) for (let k = 0; k < n; k++) v[k] += scrollV * dt * 1.5;
    // make it divergence-free, so pushed air has to curl round and come back
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const k = i + j * w; div[k] = -0.5 * ((u[k + 1] - u[k - 1]) + (v[k + w] - v[k - w])); 
    }
    for (let it = 0; it < 14; it++) for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const k = i + j * w; p[k] += ((div[k] + p[k - 1] + p[k + 1] + p[k - w] + p[k + w]) * 0.25 - p[k]) * 1.55;
    }
    let e = 0;
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const k = i + j * w; u[k] -= 0.5 * (p[k + 1] - p[k - 1]); v[k] -= 0.5 * (p[k + w] - p[k - w]);
    }
    for (let k = 0; k < n; k++) p[k] *= 0.86;
    // carry the wind along itself
    u0.set(u); v0.set(v);
    const sx = (dt * w) / asp, sy = dt * h, keep = Math.exp(-dt * 1.15);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = i + j * w;
      const x = clamp(i - u0[k] * sx, 0, w - 1.001), y = clamp(j - v0[k] * sy, 0, h - 1.001);
      const a = x | 0, b = y | 0, fx = x - a, fy = y - b, q = a + b * w;
      const s = (1 - fx) * (1 - fy), t = fx * (1 - fy), r = (1 - fx) * fy, z = fx * fy;
      u[k] = (u0[q] * s + u0[q + 1] * t + u0[q + w] * r + u0[q + w + 1] * z) * keep;
      v[k] = (v0[q] * s + v0[q + 1] * t + v0[q + w] * r + v0[q + w + 1] * z) * keep;
      e += Math.abs(u[k]) + Math.abs(v[k]);
    }
    this.energy = e / n;
    const d = this.data, half = this.half;
    for (let k = 0; k < n; k++) { d[k * 2] = half(clamp(u[k], -20, 20)); d[k * 2 + 1] = half(clamp(v[k], -20, 20)); }
    this.tex.needsUpdate = true;
  }

  // pointer path since last frame, how strongly it wipes mist, how much heat it leaves
  drawMist(dt, x0, y0, x1, y1, wipe, heat) {
    const m = this.mist.u;
    m.prev.value = this.a.texture; m.seg.value.set(x0, y0, x1, y1); m.k.value.set(dt, wipe, heat, 0);
    const s = this.spots.shift(); if (s) m.spot.value.set(...s); else m.spot.value.w = 0;
    this.mist.render(this.r, this.b);
    [this.a, this.b] = [this.b, this.a];
    U.uMist.value = this.a.texture;
  }
}
