// Nine thousand grains in a turning drum. Every grain is a real body: it falls, collides, rubs, piles up and heats when it moves.
// The solving happens in grains.js, in a worker; this side keeps the worker fed and draws the result.
import * as T from '../lib/three.js';
import { HEAD, ATMOS, mat } from './shared.js';
import { Grains } from './grains.js';

export class Drum {
  constructor(scene, counts) {
    const here = new Grains(counts), n = (this.n = here.n), F = Float32Array; this.r = here.r; this.c = here.kinds; this.counts = counts;
    this.spin = 0; this.omega = 0; this.pick = -1; this.flow = 0; this.idle = true; this.wait = 0; this.solver = here; this.spare = new F(n * 3);
    try {
      const w = (this.worker = new Worker(new URL('./grains.js', import.meta.url), { type: 'module' })); w.onerror = () => this.solveHere(); w.postMessage({ counts });
      w.onmessage = ({ data: m }) => { if (!this.worker) return; this.answered = true; this.idle = true; this.spare = this.at.array; this.at.array = m.a; this.at.needsUpdate = true; this.spin = m.spin; this.flow = m.flow; };
    } catch { this.worker = null; }
    const g = new T.BufferGeometry(); this.at = new T.BufferAttribute(new F(n * 3), 3).setUsage(T.DynamicDrawUsage); for (let i = 0; i < n; i++) { this.at.array[i * 3] = here.x[i]; this.at.array[i * 3 + 1] = here.y[i]; } g.setAttribute('position', this.at); g.setAttribute('aC', new T.BufferAttribute(Float32Array.from(this.c, (c, i) => c + ((i * 0.618) % 1) * 0.5), 1)); g.boundingSphere = new T.Sphere();
    const V = () => ({ value: new T.Vector3() });
    this.u = { uO: V(), uR: V(), uUp: V(), uRad: { value: 1 }, uSize: { value: 5 }, uOn: { value: 0 }, uPick: { value: -1 } };
    this.mesh = new T.Points(g, mat({
      uniforms: this.u, transparent: false, alphaToCoverage: true,
      vertexShader: HEAD + /* glsl */ `in vec3 position; in float aC; uniform vec3 uO,uR,uUp; uniform float uRad,uSize,uOn,uPick; out float vH,vC,vD;
        void main(){ vec3 p=uO+(uR*position.x+uUp*position.y)*uRad; vH=position.z; vC=aC; vD=(uPick<-.5||abs(floor(aC)-uPick)<.5)?1.:.0; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); float k=fract(aC)*2.; gl_PointSize=max(uSize*(.92+.2*k),1.6)*step(.02,uOn); }`,
      fragmentShader: HEAD + ATMOS + /* glsl */ `in float vH,vC,vD; uniform float uOn; out vec4 o;
        void main(){ vec2 q=gl_PointCoord*2.-1.; q.y=-q.y; float l=dot(q,q); float a=clamp((1.-l)/max(fwidth(l),.001)+.5,0.,1.); if(a<.02) discard; vec3 N=vec3(q,sqrt(max(1.-l,0.)));
          float k=fract(vC)*2.; float li=max(dot(N,normalize(vec3(-.45,.75,.5))),0.);
          vec3 base=mix(vec3(.16,.155,.15),vec3(.40,.385,.37),k)*(vD>.5?1.:.42); vec3 c=base*(.10+.75*li)*(uStrip*.42+uHor)+uStrip*pow(li,24.)*.22*(vD>.5?1.:.3);
          c=c+heatColor(vH)*(.55+.6*N.z); o=vec4(c*uOn,a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; scene.add(this.mesh);
  }

  step(dt, ptr) {
    const p = { on: ptr.on, x: ptr.x, y: ptr.y, vx: ptr.vx, vy: ptr.vy, r: ptr.r, down: ptr.down };
    if (this.worker) { // hand over one buffer at a time; if the solver is still busy, let it catch up
      this.wait += dt; if (this.idle) { this.idle = false; const a = this.spare; this.asked = performance.now(); this.worker.postMessage({ dt: Math.min(this.wait, 1 / 30), om: this.omega, pick: this.pick, p, a }, [a.buffer]); this.wait = 0; }
      if (!this.answered && performance.now() - this.asked > 3000) this.solveHere(); return;
    }
    const g = this.solver; g.step(dt, this.omega, this.pick, p); g.write(this.at.array); this.at.needsUpdate = true; this.spin = g.spin; this.flow = g.flow;
  }
  solveHere() { this.worker?.terminate(); this.worker = null; } // no worker, or no answer from it

  place(pose, depth, cx, cy, R, on, hpx) {
    const u = this.u; this.mesh.visible = on > 0.01; if (!this.mesh.visible) return; const k = (2 * depth * pose.tan) / pose.h;
    u.uO.value.copy(pose.pos).addScaledVector(pose.fwd, depth).addScaledVector(pose.right, (cx - pose.w / 2) * k).addScaledVector(pose.up, (pose.h / 2 - cy) * k);
    u.uR.value.copy(pose.right); u.uUp.value.copy(pose.up); u.uRad.value = R * k; u.uSize.value = 2 * this.r * R * hpx * 1.02; u.uOn.value = on; u.uPick.value = this.pick;
  }
}
