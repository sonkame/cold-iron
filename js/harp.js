// Eight strings, one per attribute. Each is solved as a sum of its natural vibrations, so it rings the way a real string does.
import * as T from '../lib/three.js';
import { HEAD, ATMOS, mat, mesh } from './shared.js';
import { clamp } from './util.js';

const K = 10, SEG = 64;
const SIN = Array.from({ length: K }, (_, k) => Float32Array.from({ length: SEG + 1 }, (_, i) => Math.sin(((k + 1) * Math.PI * i) / SEG)));

export class Harp {
  constructor(scene) {
    this.s = Array.from({ length: 8 }, (_, i) => ({ a: new Float32Array(K), b: new Float32Array(K), heat: 0, held: false, hx: 0, hy: 0.5, f: 4.6 + i * 0.72, x: 0, y0: 0, y1: 0, w: 3.1 - i * 0.24, amp: 0 }));
    this.data = new Float32Array((SEG + 1) * 8 * 4); this.tex = new T.DataTexture(this.data, SEG + 1, 8, T.RGBAFormat, T.FloatType);
    const g = new T.InstancedBufferGeometry(), v = [], id = [], inst = [];
    for (let i = 0; i <= SEG; i++) v.push(-1, i, 1, i);
    for (let i = 0; i < SEG; i++) { const a = i * 2; id.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    for (const layer of [0, 1]) for (let i = 0; i < 8; i++) inst.push(i, layer);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 2)); g.setAttribute('aI', new T.InstancedBufferAttribute(new Float32Array(inst), 2)); g.setIndex(id); g.instanceCount = 16;
    const V = () => ({ value: new T.Vector3() });
    this.u = { uD: { value: this.tex }, uS: { value: this.s.map(() => new T.Vector4()) }, uO: V(), uR: V(), uUp: V(), uPxW: { value: 0.01 }, uView: { value: new T.Vector2() }, uOn: { value: 0 } };
    this.mesh = mesh(g, mat({
      uniforms: this.u, transparent: true, depthWrite: false, depthTest: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, side: T.DoubleSide,
      vertexShader: HEAD + /* glsl */ `in vec2 position,aI; uniform sampler2D uD; uniform vec4 uS[8]; uniform vec3 uO,uR,uUp; uniform float uPxW; uniform vec2 uView; out vec4 vA; out vec3 vP; out vec2 vN;
        void main(){ int s=int(aI.x+.5); vec4 S=uS[s], d=texelFetch(uD,ivec2(int(position.y+.5),s),0); float t=position.y/${SEG}.;
          float core=aI.y; float w=mix(d.y+S.w*1.6,S.w*(1.+d.z*.7),core); float x=S.x+mix(0.,d.x,core)+position.x*w, y=mix(S.y,S.z,t);
          vP=uO+uR*(x-uView.x*.5)*uPxW+uUp*(uView.y*.5-y)*uPxW; vA=vec4(position.x,d.y,d.z,core); vN=vec2(t,S.w/w); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: HEAD + ATMOS + /* glsl */ `in vec4 vA; in vec3 vP; in vec2 vN; uniform float uOn; out vec4 o;
        void main(){ float x=vA.x; float ends=smoothstep(0.,.02,vN.x)*smoothstep(1.,.98,vN.x);
          if(vA.w<.5){ // the blur a vibrating string leaves in the air
            float edge=1.-smoothstep(.55,1.,abs(x)); float e=(.35+1.3*pow(abs(x),3.))*edge*smoothstep(1.5,9.,vA.y); vec3 c=(uStrip*.10+heatColor(vA.z*.75)*.34)*e*(.35+vN.y*2.); o=vec4(c*uOn*ends,0.); }
          else { float n=sqrt(max(1.-x*x,0.)); float spec=pow(max(1.-abs(x+.28),0.),6.); vec3 c=mix(uHor*.5,uStrip*.5,n*.6)+uStrip*spec*1.1; float wound=.86+.14*sin(vN.x*900.); c=c*wound+heatColor(vA.z)*1.1; float a=smoothstep(0.,.35,n)*uOn; o=vec4(c*a,a); } }`,
    }), 65);
    this.mesh.visible = false; scene.add(this.mesh);
  }

  // x in px across, y in 0..1 along; amount in px
  pluck(i, y, amount, heat = 0.7) {
    const s = this.s[i], d = clamp(y, 0.06, 0.94);
    for (let k = 1; k <= K; k++) s.a[k - 1] += ((2 * amount) / (k * k * Math.PI * Math.PI * d * (1 - d))) * Math.sin(k * Math.PI * d);
    s.heat = Math.min(1.25, s.heat + heat);
  }
  hold(i, dx, y) { const s = this.s[i]; s.held = true; s.hx = clamp(dx, -90, 90); s.hy = clamp(y, 0.05, 0.95); s.heat = Math.min(1.1, s.heat + 0.03); }
  letGo(i) { const s = this.s[i]; if (!s.held) return 0; s.held = false; s.a.fill(0); s.b.fill(0); this.pluck(i, s.hy, s.hx, 0.35); return Math.abs(s.hx); }

  step(dt, wind, sample) {
    const { s, data } = this;
    s.forEach((q, i) => {
      q.heat *= Math.exp(-dt * 0.95); let tot = 0;
      if (sample && !q.held) { const f = sample(q) * dt; q.b[0] += f; q.b[1] += f * 0.4; }
      for (let k = 0; k < K; k++) {
        const w = 6.283 * q.f * (k + 1) * (1 + 0.0009 * k * k) * dt, c = Math.cos(w), n = Math.sin(w), z = Math.exp(-dt * (0.75 + 0.42 * k)), a = q.a[k], b = q.b[k];
        q.a[k] = (a * c - b * n) * z; q.b[k] = (a * n + b * c) * z; tot += Math.hypot(a, b);
      }
      q.amp = tot;
      for (let j = 0; j <= SEG; j++) {
        const o = (i * (SEG + 1) + j) * 4, t = j / SEG; let x = 0, e = 0;
        if (q.held) x = q.hx * (t < q.hy ? t / q.hy : (1 - t) / (1 - q.hy));
        else for (let k = 0; k < K; k++) { const sn = SIN[k][j]; x += q.a[k] * sn; e += (q.a[k] * q.a[k] + q.b[k] * q.b[k]) * sn * sn; }
        data[o] = x; data[o + 1] = Math.sqrt(e) * 1.25; data[o + 2] = q.heat;
      }
    });
    this.tex.needsUpdate = true;
  }

  place(pose, depth, on) {
    const u = this.u; this.mesh.visible = on > 0.01; if (!this.mesh.visible) return; const k = (2 * depth * pose.tan) / pose.h;
    u.uO.value.copy(pose.pos).addScaledVector(pose.fwd, depth); u.uR.value.copy(pose.right); u.uUp.value.copy(pose.up); u.uPxW.value = k; u.uView.value.set(pose.w, pose.h); u.uOn.value = on;
    this.s.forEach((q, i) => u.uS.value[i].set(q.x, q.y0, q.y1, q.w * 0.5));
  }
}
