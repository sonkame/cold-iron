// All the metal on the page: about forty long blades that spell every title, and a ring of loose shards.
// Every piece is a spring-driven rigid body. Touch warms it, a blow makes it ring, and it can be held, thrown or gathered.
import * as T from '../lib/three.js';
import { U, HEAD, NOISE, ATMOS, mat, mesh } from './shared.js';
import { layoutWord } from './letters.js';
import { rng, clamp, lerp, smooth, TAU, groundH } from './util.js';

export const NW = 56; // 0-55 spell the titles
export const NB = NW + 26; // then 8 spares, then the 18 posts and bars that carry the banners

/* ---------- geometry: a four-sided blade with a sharp ridge ---------- */
const TITLE = [[0, 0.1], [0.045, 1], [0.17, 0.74], [0.5, 0.66], [0.8, 0.8], [0.875, 0.9], [1, 0]];
const titleProf = (t) => { let i = 1; while (i < TITLE.length - 1 && t > TITLE[i][0]) i++; const a = TITLE[i - 1], b = TITLE[i]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]))); };
function bladeGeometry(segs, title) {
  const prof = title ? titleProf : (t) => (t < 0.13 ? 0.06 + 0.94 * Math.pow(t / 0.13, 0.8) : t < 0.78 ? 1 - 0.42 * Math.pow((t - 0.13) / 0.65, 0.9) : 0.58 * Math.pow(Math.max(0, (1 - t) / 0.22), 0.94));
  const cross = [[1, 0], [0, 1], [-1, 0], [0, -1]], P = [], N = [], I = [];
  const ts = title ? TITLE.flatMap((k, i) => (i ? [(TITLE[i - 1][0] + k[0]) / 2, k[0]] : [k[0]])) : []; if (!title) for (let i = 0; i <= segs; i++) { const s = i / segs; ts.push(s < 0.25 ? (s / 0.25) * 0.13 : s < 0.75 ? 0.13 + ((s - 0.25) / 0.5) * 0.65 : 0.78 + ((s - 0.75) / 0.25) * 0.22); }
  for (let f = 0; f < 4; f++) {
    const a = cross[f], b = cross[(f + 1) % 4], base = P.length / 3;
    for (const t of ts) {
      const w = prof(t), e = 1e-3, dw = (prof(Math.min(1, t + e)) - prof(Math.max(0, t - e))) / (2 * e);
      const nx = a[0] + b[0], nz = a[1] + b[1];
      for (const c of [a, b]) { P.push(c[0] * w, t, c[1] * w); N.push(nx, -dw * 0.5, nz); }
    }
    for (let i = 0; i < ts.length - 1; i++) { const k = base + i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  return { P: new Float32Array(P), N: new Float32Array(N), I };
}

const ENV = /* glsl */ `
vec3 env(vec3 d){
  float y=d.y, az=atan(d.x,-d.z);
  // the world itself, with the haze as a bright belt and near-black above and below it
  vec3 c=skyBase(d)*mix(.05,1.25,smoothstep(-.34,.03,y))*mix(1.,.34,smoothstep(.12,.75,y));
  // tall soft lights either side, as in a photograph of armour
  float a=smoothstep(.80,.97,cos(az-1.25))*smoothstep(-.5,.02,y)*smoothstep(1.,.35,y);
  float b=smoothstep(.90,.99,cos(az+1.95))*smoothstep(-.6,-.1,y)*smoothstep(.98,.3,y);
  float e=smoothstep(.955,.998,cos(az-2.75))*smoothstep(-.3,.2,y);
  return c+uStrip*(a*1.7+b*1.35+e*1.);
}`;

function ironMaterial() {
  return mat({
    vertexShader: HEAD + NOISE + /* glsl */ `
      in vec3 position,normal; in vec4 aP,aQ,aS,aH; in float aT; out float vT;
      out vec3 vP,vN,vX; out vec3 vL; out vec4 vH; out float vSeed; out vec3 vFwd;
      vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
      void main(){
        float t=position.y-.5, u=t*2.;
        vec3 l=vec3(position.x*aS.x,t*aP.w,position.z*aS.y);
        l.x+=(h11(aS.z*91.+floor(position.y*9.))-.5)*aS.x*.42*step(.5,fract(aS.z))*step(.02,position.y)*step(position.y,.98);
        l.z+=aS.w*(cos(2.2*u)*1.1-.25)*aP.w;
        vec3 n=normalize(vec3(normal.x/aS.x,normal.y/aP.w,normal.z/aS.y));
        vP=aP.xyz+rot(aQ,l); vN=rot(aQ,n); vX=rot(aQ,vec3(1.,0.,0.)); vL=vec3(position.x,position.y,position.z); vH=aH; vSeed=aS.z; vT=aT; vFwd=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
      }`,
    fragmentShader: HEAD + NOISE + ATMOS + ENV + /* glsl */ `
      uniform vec4 uHeatPos, uTitle; uniform vec3 uAccent; uniform vec2 uPx; uniform float uIron; in vec3 vP,vN,vX; in vec3 vL; in vec4 vH; in float vSeed; in float vT; in vec3 vFwd; out vec4 o;
      void main(){
        vec3 L=clamp(vL,vec3(-1.,0.,-1.),vec3(1.)); // edge samples can land just outside the blade
        vec3 V=normalize(cameraPosition-vP), N=normalize(vN), X=normalize(vX); if(dot(N,V)<0.) N=-N;
        // each face is very slightly hollow, with a grain drawn along the length
        float g=texture(uNoise,vec2(L.x*.9+L.z*.9+vSeed*7.,L.y*.05+vSeed)).g-.5, hm=texture(uNoise,vec2(L.y*.8+vSeed*3.,(L.x+L.z)*.35)).r-.5;
        N=normalize(N+X*(L.x*.62+g*.13+hm*.10)+cross(N,X)*hm*.10);
        vec3 R=reflect(-V,N); float nv=clamp(dot(N,V),0.,1.), F=.34+.66*pow(1.-nv,4.);
        // colours part slightly at the edge of a reflection, the way they do on polished steel
        float ds=.05+.06*(1.-nv);
        vec3 c=vec3(env(normalize(R+X*ds)).r,env(R).g,env(normalize(R-X*ds)).b)*F*vec3(.95,.985,1.)*uIron;
        float worn=smoothstep(.42,.85,texture(uNoise,vec2(L.y*.9+vSeed*11.,L.x*.4+L.z*.4)).b); c*=1.-.3*worn;
        // ground edges and the ridge catch a hair of light
        float w=fwidth(vL.x)+1e-4, ax=abs(L.x), az=abs(L.z);
        float line=smoothstep(w*2.2,0.,az)*smoothstep(.05,.2,ax)+smoothstep(w*1.6,0.,ax)*.7;
        c+=(uStrip*.30+skyBase(vec3(0.,.03,-1.))*.25)*line*(.35+.65*nv)*smoothstep(.42,.1,w);
        // Title letters are lit by the place they are in: its sun from above, its air from below, and a glint that passes now and then.
        if(vT>0.){
          vec2 uv=gl_FragCoord.xy*uPx;
          float g=clamp((uv.y-uTitle.y)/max(uTitle.w,.01)*.5+.5,0.,1.); // 0 at the foot of the word, 1 at its head
          float back=dot(skyBase(normalize(vec3(vFwd.x,.04,vFwd.z))),vec3(.3,.5,.2)), bright=smoothstep(.09,.27,back);
          vec3 sunT=uSunC/max(max(uSunC.r,max(uSunC.g,uSunC.b)),1e-3), air=uAccent/max(max(uAccent.r,max(uAccent.g,uAccent.b)),1e-3);
          sunT=pow(sunT,vec3(2.1)); air=pow(air,vec3(1.5)); // deepen both, or the tone curve washes them out
          vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          vec3 Ld=normalize(right*(dot(uSun,right)<0.?-.8:.8)+up*.55+V*.45);
          float dif=smoothstep(.25,.95,dot(N,Ld)), spec=pow(max(dot(N,normalize(Ld+V)),0.),36.);
          float flick=.8+.4*texture(uNoise,vec2(uv.x*2.2-uTime*.05,uv.y*1.4-uTime*.16)).r;
          // silver in the dark, coloured by the sun at the head and by the air at the foot
          vec3 pale=mix(air*air*.3,sunT*.6,smoothstep(.1,.9,g))*(.1+1.15*dif)+air*pow(1.-g,1.7)*.5*flick;
          // dark steel against a bright sky, with the light only along its upper parts
          vec3 dark=mix(air*air*.014,sunT*.085,smoothstep(.15,1.,g))*(.12+1.6*dif)+air*pow(1.-g,2.)*.075*flick;
          vec3 tone=mix(pale,dark,bright);
          tone+=sunT*spec*mix(1.1,.55,bright);
          tone+=mix(air,sunT,g)*line*mix(.85,.55,bright);
          float run=fract(uTime/7.), x=(uv.x-uTitle.x)/max(uTitle.z,.01)+(uv.y-uTitle.y)*.5*uAspect;
          float glint=exp(-pow((x-mix(-1.7,4.6,run))*5.5,2.));
          tone+=sunT*glint*(.4+dif*.9)*mix(1.05,.6,bright);
          c=mix(c,tone+c*.45,vT*.92);
        }
        // heat sits where it was put and creeps outwards
        float k=L.y-vH.y; float h=vH.x*exp(-k*k/max(vH.z,.002));
        float edge=pow(abs(L.x)+abs(L.z)*.2,3.);
        h*=.82+.3*hm+.18*edge;
        vec3 hp=uHeatPos.xyz-vP; float hd=dot(hp,hp); c+=heatColor(.62)*uHeatPos.w*max(dot(N,normalize(hp)),0.)/(1.+hd*.5)*1.6;
        c=mix(c,c*.35,smoothstep(.25,1.,h))+heatColor(h)*1.35+vec3(.62,.8,1.)*vH.w*(1.2+F);
        c=fogged(c,vP,cameraPosition);
        o=vec4(min(c,vec3(30.)),1.);
      }`,
  });
}

const v3 = () => new T.Vector3();
const X = v3(), Y = v3(), Z = v3(), tmp = v3(), tmp2 = v3();
const M = new T.Matrix4(), VP = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion();
const setBasis = (x, y, z) => Q.setFromRotationMatrix(M.makeBasis(x, y, z));

export class Iron {
  constructor(stage, wind, q) {
    this.stage = stage; this.wind = wind;
    const NS = (this.NS = q.shards), n = (this.n = NB + NS), F = Float32Array;
    this.p = new F(n * 3); this.v = new F(n * 3); this.q = new F(n * 4); this.w = new F(n * 3);
    this.tp = new F(n * 3); this.tq = new F(n * 4); this.len = new F(n); this.tl = new F(n); this.wid = new F(n); this.tw = new F(n);
    this.heat = new F(n); this.hotU = new F(n).fill(0.5); this.hotW = new F(n).fill(0.05);
    this.ra = new F(n); this.ph = new F(n); this.loose = new F(n); this.seed = new F(n);
    this.title = new F(n); this.sx = new F(n); this.sy = new F(n); this.sz = new F(n); this.stiff = new F(n); this.cold = new F(n);
    this.k = 1; // spring strength for the formation in play
    this.capBlade = this.capRing = 2; // how hot iron may get; held low on the opening screen
    const r = rng(4242);
    this.par = [];
    for (let i = 0; i < n; i++) {
      this.seed[i] = i < NB ? r() * 0.49 : 0.5 + r() * 0.49; this.ph[i] = r() * TAU; this.q[i * 4 + 3] = 1; this.stiff[i] = 0.75 + r() * 0.6;
      const j = i - NB;
      this.par.push(i < NB
        ? { h: r() - 0.5, roll: (r() - 0.5) * 0.8, a: r() * TAU, r: r(), s: r() }
        : { strand: j % 3, u: Math.floor(j / 3) / Math.ceil(NS / 3) + r() * 0.0015, jr: r(), jt: r() - 0.5, ju: r() - 0.5, roll: r() * TAU, l: 0.62 + r() * 0.76, w: 0.7 + r() * 0.7,
          d: [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], far: r(), del: r(), gx: r(), gz: r(), ga: r() * TAU, gt: r(), ax: [r() - 0.5, r() - 0.5, r() - 0.5] });
    }
    this.keep = []; this.shocks = []; this.hold = 0; this.holdPos = v3(); this.grab = -1; this.grabDepth = 10; this.grabAt = 0.5;
    this.words = {}; this.onHit = () => {}; this.sample = [0, 0];
    this.make(); this.first = true;
  }

  make() {
    const n = this.n, mk = (segs, from, count) => {
      const b = bladeGeometry(segs, from === 0), g = new T.InstancedBufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(b.P, 3)); g.setAttribute('normal', new T.BufferAttribute(b.N, 3)); g.setIndex(b.I);
      const at = {}; for (const k of ['aP', 'aQ', 'aS', 'aH']) { at[k] = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, at[k]); }
      at.aT = new T.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage); g.setAttribute('aT', at.aT);
      g.instanceCount = count; const m = mesh(g, this.mat || (this.mat = ironMaterial()), 5); this.stage.scene.add(m);
      return { m, at, from, count };
    };
    this.sets = [mk(14, 0, NW), mk(14, NW, NB - NW), mk(4, NB, n - NB)];
    // the same letters again, as flat white, for the trace of light drawn round them
    this.outline = new T.Scene(); this.outline.add(mesh(this.sets[0].m.geometry, mat({
      vertexShader: HEAD + NOISE + /* glsl */ `
        in vec3 position; in vec4 aP,aQ,aS; in float aT; out float vT;
        vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
        void main(){
          float t=position.y-.5, u=t*2.; vec3 l=vec3(position.x*aS.x,t*aP.w,position.z*aS.y);
          l.z+=aS.w*(cos(2.2*u)*1.1-.25)*aP.w; vT=aT;
          gl_Position=aT>0.?projectionMatrix*viewMatrix*vec4(aP.xyz+rot(aQ,l),1.):vec4(2.,2.,2.,1.);
        }`,
      fragmentShader: HEAD + `in float vT; out vec4 o; void main(){ o=vec4(vT); }`, side: T.DoubleSide, depthTest: false, depthWrite: false,
    })));
  }

  word(text) { return this.words[text] || (this.words[text] = layoutWord(text)); }

  /* ---------- formations: each writes where a piece wants to be ---------- */
  put(i, x, y, z, len, wid) { const a = i * 3, b = i * 4; this.tp[a] = x; this.tp[a + 1] = y; this.tp[a + 2] = z; this.tq[b] = Q.x; this.tq[b + 1] = Q.y; this.tq[b + 2] = Q.z; this.tq[b + 3] = Q.w; this.tl[i] = len; this.tw[i] = wid; }
  mix(i, x, y, z, len, wid, t) { // blend towards a second formation
    if (t <= 0) return; const a = i * 3, b = i * 4, tq = this.tq;
    this.tp[a] = lerp(this.tp[a], x, t); this.tp[a + 1] = lerp(this.tp[a + 1], y, t); this.tp[a + 2] = lerp(this.tp[a + 2], z, t);
    const s = tq[b] * Q.x + tq[b + 1] * Q.y + tq[b + 2] * Q.z + tq[b + 3] * Q.w < 0 ? -t : t, o = 1 - t;
    const x1 = tq[b] * o + Q.x * s, y1 = tq[b + 1] * o + Q.y * s, z1 = tq[b + 2] * o + Q.z * s, w1 = tq[b + 3] * o + Q.w * s, l = 1 / (Math.hypot(x1, y1, z1, w1) || 1);
    tq[b] = x1 * l; tq[b + 1] = y1 * l; tq[b + 2] = z1 * l; tq[b + 3] = w1 * l; this.tl[i] = lerp(this.tl[i], len, t); this.tw[i] = lerp(this.tw[i], wid, t);
  }

  // A word seen from pose {pos, right, up, fwd, tan (half fov), h, w}: strokes sit at different depths but line up from there.
  // t is how far each blade has come from wherever else it was asked to be.
  spell(text, box, pose, depth, spread, t = 1) {
    const L = this.word(text), n = L.strokes.length, sc = Math.min(box.w / L.width, box.h / L.height);
    const ox = box.x + (box.w - L.width * sc) * (box.align ?? 0.5), oy = box.y + box.h - (box.h - L.height * sc) / 2;
    const { pos, right, up, fwd, tan, h, w } = pose;
    U.uTitle.value.set((ox + (L.width * sc) / 2) / w, 1 - (oy - (L.height * sc) / 2) / h, (L.width * sc) / 2 / w, (L.height * sc) / 2 / h);
    for (let i = 0; i < n; i++) {
      const P = this.par[i], ti = t >= 1 ? 1 : smooth(0, 1, clamp(t * 1.5 - P.s * 0.5)); if (ti <= 0) continue;
      const s = L.strokes[i], d = depth * (1 + spread * P.h * 2), u = (2 * d * tan) / h; // world units per pixel at that depth
      const x0 = (ox + s[0] * sc - w / 2) * u, y0 = (h / 2 - (oy - s[1] * sc)) * u, x1 = (ox + s[2] * sc - w / 2) * u, y1 = (h / 2 - (oy - s[3] * sc)) * u;
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
      tmp.copy(pos).addScaledVector(right, (x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2).addScaledVector(fwd, d);
      Y.copy(right).multiplyScalar(dx / len).addScaledVector(up, dy / len);
      const roll = P.roll * (0.2 + 0.06 * U.uBreath.value); Z.copy(fwd).negate(); X.crossVectors(Y, Z).normalize();
      tmp2.copy(Z).multiplyScalar(Math.cos(roll)).addScaledVector(X, Math.sin(roll)); Z.copy(tmp2); X.crossVectors(Y, Z).normalize();
      setBasis(X, Y, Z);
      this.title[i] = ti; this.mix(i, tmp.x, tmp.y + Math.sin(U.uTime.value * 0.7 + P.a) * 0.0012 * d, tmp.z, len, (s[4] * sc * u) / (w < 600 ? 1.6 : 2) / Math.max(0.72, Math.cos(roll)), ti);
    }
    return n;
  }

  // One piece standing in the ground at x, z
  planted(i, x, z, len, wid, lean, turn) {
    Y.set(Math.cos(turn) * lean, -1, Math.sin(turn) * lean).normalize(); Z.set(Math.sin(turn * 3.1), 0, Math.cos(turn * 3.1)); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); setBasis(X, Y, Z);
    return tmp.set(x, groundH(x, z) + len * 0.36, z);
  }
  // One piece along a direction, facing the camera
  along(cx, cy, cz, dx, dy, dz, fwd, roll = 0) {
    Y.set(dx, dy, dz).normalize(); Z.copy(fwd).negate(); X.crossVectors(Y, Z); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y);
    if (roll) { tmp2.copy(Z).multiplyScalar(Math.cos(roll)).addScaledVector(X, Math.sin(roll)); Z.copy(tmp2); X.crossVectors(Y, Z).normalize(); }
    setBasis(X, Y, Z); return tmp.set(cx, cy, cz);
  }

  // The ring: three strands of shards twisted round each other like a torc. o: {c, R, r, right, up, ax, spin, open}
  ring(i, o) {
    const P = this.par[i], b = U.uBreath.value, t = U.uTime.value;
    const th = P.u * TAU + o.spin, tw = 11, ph = P.u * TAU * tw + (P.strand * TAU) / 3 + t * 0.11 + P.jt * 0.5;
    const r = o.r * (0.72 + 0.4 * P.jr + 0.12 * b * (0.5 + P.jr)), ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph);
    // radial, tangent, axis in the ring's own frame
    const R = o.R + r * cp, lx = ct * R, ly = st * R, lz = r * sp;
    const k = (tw * o.r) / o.R, tx = -st - k * sp * ct, ty = ct - k * sp * st, tz = k * cp;
    const nx = cp * ct, ny = cp * st, nz = sp, { right: a, up: u, ax: f, c } = o;
    Y.set(a.x * tx + u.x * ty + f.x * tz, a.y * tx + u.y * ty + f.y * tz, a.z * tx + u.z * ty + f.z * tz).normalize();
    Z.set(a.x * nx + u.x * ny + f.x * nz, a.y * nx + u.y * ny + f.y * nz, a.z * nx + u.z * ny + f.z * nz);
    Y.addScaledVector(Z, 0.16 + P.jt * 0.42 + 0.05 * b).normalize(); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y);
    setBasis(X, Y, Z);
    tmp.set(c.x + a.x * lx + u.x * ly + f.x * lz, c.y + a.y * lx + u.y * ly + f.y * lz, c.z + a.z * lx + u.z * ly + f.z * lz);
    this._l = o.r * 1.75 * P.l; this._w = o.r * 0.155 * P.w; return tmp;
  }

  /* ---------- physics ---------- */
  shock(x, y, z, amp) { this.shocks.push({ x, y, z, t: 0, amp }); if (this.shocks.length > 4) this.shocks.shift(); }

  project(cam) {
    VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const e = VP.elements, { p, sx, sy, sz, n } = this;
    for (let i = 0, a = 0; i < n; i++, a += 3) {
      const x = p[a], y = p[a + 1], z = p[a + 2], w = e[3] * x + e[7] * y + e[11] * z + e[15], iw = 1 / (w > 0.05 ? w : 0.05);
      sx[i] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * iw; sy[i] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * iw; sz[i] = w;
    }
  }

  // What is under the pointer? Long blades are tested along their length, shards by their centre.
  pick(mx, my, cam, reach = 1) {
    const asp = U.uAspect.value, e = VP.elements, { p, q, len, sx, sy, sz } = this; let best = -1, bd = 0.055 * reach, at = 0.5;
    for (let i = 0; i < NB; i++) {
      if (sz[i] < 0.3) continue; const a = i * 3, b = i * 4, l = len[i] / 2, qx = q[b], qy = q[b + 1], qz = q[b + 2], qw = q[b + 3];
      const ux = 2 * (qx * qy - qw * qz) * l, uy = (1 - 2 * (qx * qx + qz * qz)) * l, uz = 2 * (qy * qz + qw * qx) * l;
      const pr = (s) => { const x = p[a] + ux * s, y = p[a + 1] + uy * s, z = p[a + 2] + uz * s, w = Math.max(0.05, e[3] * x + e[7] * y + e[11] * z + e[15]); return [((e[0] * x + e[4] * y + e[8] * z + e[12]) / w) * asp, (e[1] * x + e[5] * y + e[9] * z + e[13]) / w]; };
      const [x0, y0] = pr(-1), [x1, y1] = pr(1), dx = x1 - x0, dy = y1 - y0, t = clamp(((mx * asp - x0) * dx + (my - y0) * dy) / (dx * dx + dy * dy + 1e-6));
      const d = Math.hypot(mx * asp - x0 - dx * t, my - y0 - dy * t) - (this.wid[i] / sz[i]) * 1.4; if (d < bd) { bd = d; best = i; at = t; }
    }
    if (best < 0) { bd = 0.075 * reach; for (let i = NB; i < this.n; i++) { if (sz[i] < 0.4) continue; const d = Math.hypot((sx[i] - mx) * asp, sy[i] - my) - (len[i] * 0.22) / sz[i]; if (d < bd) { bd = d; best = i; } } }
    return { i: best, at, d: bd };
  }

  hit(i, at, power, dir) {
    const a = i * 3; this.v[a] += dir.x * power; this.v[a + 1] += dir.y * power; this.v[a + 2] += dir.z * power;
    const s = 5.5 * power * 0.12; this.w[a] += (Math.random() - 0.5) * s; this.w[a + 1] += (Math.random() - 0.5) * s; this.w[a + 2] += (Math.random() - 0.5) * s;
    this.heat[i] = Math.min(1.7, this.heat[i] + 0.55 + power * 0.07); this.hotU[i] = at; this.hotW[i] = 0.012; this.ra[i] = Math.min(0.05, this.ra[i] + 0.012 + power * 0.0022);
  }

  step(dt, cam, ptr) {
    const { n, p, v, q, w, tp, tq, len, tl, wid, tw, heat, hotW, hotU, ra, ph, loose, stiff, sx, sy, sz, sample, wind } = this;
    this.project(cam);
    const e = cam.matrixWorld.elements, rx = e[0], ry = e[1], rz = e[2], ux = e[4], uy = e[5], uz = e[6], fx = -e[8], fy = -e[9], fz = -e[10];
    const asp = U.uAspect.value, windy = wind.energy > 0.002, holding = this.hold > 0.02, hp = this.holdPos, cool = Math.exp(-dt * 0.55), spread = dt * 0.02;
    for (const s of this.shocks) s.t += dt; this.shocks = this.shocks.filter((s) => s.t < 5);
    let moving = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = i * 4, blade = i < NB;
      if (this.first) { p[a] = tp[a]; p[a + 1] = tp[a + 1]; p[a + 2] = tp[a + 2]; q[b] = tq[b]; q[b + 1] = tq[b + 1]; q[b + 2] = tq[b + 2]; q[b + 3] = tq[b + 3]; len[i] = tl[i]; wid[i] = tw[i]; }
      let gx = tp[a], gy = tp[a + 1], gz = tp[a + 2], k = (blade ? 34 : 20) * stiff[i] * this.k, c = 2 * Math.sqrt(k) * (blade ? 0.62 : 0.5);
      let qx = tq[b], qy = tq[b + 1], qz = tq[b + 2], qw = tq[b + 3];
      if (loose[i] > 0) { loose[i] = Math.max(0, loose[i] - dt * 0.42); const s = 1 - smooth(0, 1, loose[i]); k *= s * s; c = lerp(0.7, c, s); }

      // iron leans towards the pointer like filings towards a magnet
      const dx = (ptr.x - sx[i]) * asp, dy = ptr.y - sy[i], d2 = dx * dx + dy * dy, vis = sz[i] > 0.4;
      if (vis && ptr.on > 0.01) {
        const g = Math.exp(-d2 / (blade ? 0.012 : 0.03)) * ptr.on;
        if (g > 0.015) {
          if (heat[i] < 0.62) { heat[i] += g * dt * (blade ? 1.5 : 2.1); hotW[i] = Math.max(hotW[i], 0.02); }
          if (!blade) {
            const l = Math.sqrt(d2) + 0.02, nx = dx / l, ny = dy / l, tx = rx * nx + ux * ny - fx * 0.75, ty = ry * nx + uy * ny - fy * 0.75, tz = rz * nx + uz * ny - fz * 0.75, tl2 = 1 / Math.hypot(tx, ty, tz);
            const X0 = 2 * (qx * qy - qw * qz), Y0 = 1 - 2 * (qx * qx + qz * qz), Z0 = 2 * (qy * qz + qw * qx), X1 = tx * tl2, Y1 = ty * tl2, Z1 = tz * tl2;
            let ax = Y0 * Z1 - Z0 * Y1, ay = Z0 * X1 - X0 * Z1, az = X0 * Y1 - Y0 * X1, aw = 1 + X0 * X1 + Y0 * Y1 + Z0 * Z1; const s = g * 0.9; ax *= s; ay *= s; az *= s; aw = lerp(1, aw, s) + 1e-3;
            const il = 1 / Math.hypot(ax, ay, az, aw); ax *= il; ay *= il; az *= il; aw *= il;
            const mx = aw * qx + ax * qw + ay * qz - az * qy, my = aw * qy - ax * qz + ay * qw + az * qx, mz = aw * qz + ax * qy - ay * qx + az * qw, mw = aw * qw - ax * qx - ay * qy - az * qz; qx = mx; qy = my; qz = mz; qw = mw;
            const pull = g * sz[i] * 0.03; gx += (rx * nx + ux * ny) * pull - fx * pull * 1.2; gy += (ry * nx + uy * ny) * pull - fy * pull * 1.2; gz += (rz * nx + uz * ny) * pull - fz * pull * 1.2;
          }
        }
        // press and hold: everything near is drawn into a turning swarm
        if (holding && this.grab < 0 && sz[i] < 95 && d2 < this.hold * this.hold * (blade ? 0.05 : 1.5)) {
          const P = this.par[i], t = U.uTime.value, sc = hp.w0 * (blade ? 0.42 : 0.16 + 0.5 * (P.far || 0.5)), A = P.roll + t * (blade ? 1.5 : 2.4) * (i & 1 ? 1 : -1), B = (P.jr ?? P.r) * TAU + t * 0.9;
          const cx = Math.cos(A) * Math.cos(B), cy = Math.sin(A), cz = Math.cos(A) * Math.sin(B); gx = hp.x + cx * sc; gy = hp.y + cy * sc; gz = hp.z + cz * sc; k = 26; c = 6.2; loose[i] = 0;
          heat[i] = Math.min(1.25, heat[i] + dt * 0.55 * this.hold); hotW[i] = Math.max(hotW[i], 0.2);
        }
      }
      // loose iron stays out of the way of anything you are meant to read
      if (!blade && vis) for (const r of this.keep) { const ex = 1 - Math.abs(sx[i] - r.x) / r.w, ey = 1 - Math.abs(sy[i] - r.y) / r.h; if (ex > 0 && ey > 0) { const s = Math.min(1, ex * 4) * ey * r.h * sz[i] * 0.5 * r.k * (sy[i] < r.y ? -1 : 1); gx += ux * s; gy += uy * s; gz += uz * s; } }
      if (i === this.grab) { gx = this.grabPos.x; gy = this.grabPos.y; gz = this.grabPos.z; k = 150; c = 17; loose[i] = 0; heat[i] = Math.min(1.1, heat[i] + dt * 1.3); }
      let ax = (gx - p[a]) * k - v[a] * c, ay = (gy - p[a + 1]) * k - v[a + 1] * c, az = (gz - p[a + 2]) * k - v[a + 2] * c;
      if (loose[i] > 0.05) ay -= 5.5 * loose[i];
      if (windy && vis && Math.abs(sx[i]) < 1.1 && Math.abs(sy[i]) < 1.1) {
        wind.sample(sx[i] * 0.5 + 0.5, sy[i] * 0.5 + 0.5, sample); const s = sz[i] * (blade ? 1.5 : 3.4) * 0.55, fxw = sample[0] * s, fyw = sample[1] * s;
        ax += rx * fxw + ux * fyw; ay += ry * fxw + uy * fyw; az += rz * fxw + uz * fyw; const tq2 = (sample[0] - sample[1]) * (blade ? 0.8 : 5); w[a] += tq2 * dt * stiff[i]; w[a + 2] += tq2 * dt;
      }
      for (const s of this.shocks) {
        const X0 = p[a] - s.x, Y0 = p[a + 1] - s.y, Z0 = p[a + 2] - s.z, D = Math.sqrt(X0 * X0 + Y0 * Y0 + Z0 * Z0) + 0.2, f = D - s.t * 42, g = Math.exp(-f * f * 0.09) * s.amp / (1 + D * 0.045);
        if (g > 0.01) { const m = (g * 95) / D; ax += X0 * m; ay += Y0 * m; az += Z0 * m + g * 26 * (blade ? 0.2 : 1); w[a] += g * dt * 34 * (stiff[i] - 1); w[a + 1] += g * dt * 22 * (stiff[i] - 1); heat[i] = Math.min(1.5, heat[i] + g * dt * 5.2); hotW[i] = Math.max(hotW[i], 0.12); ra[i] = Math.min(0.045, ra[i] + g * dt * 0.09); }
      }
      v[a] += ax * dt; v[a + 1] += ay * dt; v[a + 2] += az * dt; p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      moving += Math.abs(v[a]) + Math.abs(v[a + 1]);
      // turn towards the wanted orientation
      let s = qx * q[b] + qy * q[b + 1] + qz * q[b + 2] + qw * q[b + 3] < 0 ? -1 : 1; qx *= s; qy *= s; qz *= s; qw *= s;
      const cx = -q[b], cy = -q[b + 1], cz = -q[b + 2], cw = q[b + 3], ex = qw * cx + qx * cw + qy * cz - qz * cy, ey = qw * cy - qx * cz + qy * cw + qz * cx, ez = qw * cz + qx * cy - qy * cx + qz * cw;
      const kr = (blade ? 46 : 32) * stiff[i] * (loose[i] > 0 ? 1 - smooth(0, 1, loose[i]) : 1) * Math.min(1.6, this.k), cr = loose[i] > 0.2 ? 0.7 : blade ? 7.4 : 6.2;
      w[a] += (ex * 2 * kr - w[a] * cr) * dt; w[a + 1] += (ey * 2 * kr - w[a + 1] * cr) * dt; w[a + 2] += (ez * 2 * kr - w[a + 2] * cr) * dt;
      const hx = w[a] * dt * 0.5, hy = w[a + 1] * dt * 0.5, hz = w[a + 2] * dt * 0.5, q0 = q[b], q1 = q[b + 1], q2 = q[b + 2], q3 = q[b + 3];
      let n0 = q0 + hx * q3 + hy * q2 - hz * q1, n1 = q1 - hx * q2 + hy * q3 + hz * q0, n2 = q2 + hx * q1 - hy * q0 + hz * q3, n3 = q3 - hx * q0 - hy * q1 - hz * q2; const nl = 1 / Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2 + n3 * n3);
      q[b] = n0 * nl; q[b + 1] = n1 * nl; q[b + 2] = n2 * nl; q[b + 3] = n3 * nl;
      const e2 = 1 - Math.exp(-dt * 6); len[i] += (tl[i] - len[i]) * e2; wid[i] += (tw[i] - wid[i]) * e2;
      heat[i] = Math.min(heat[i] * cool, blade ? this.capBlade : this.capRing); hotW[i] = Math.min(0.5, hotW[i] + spread * (1 + heat[i])); ph[i] += dt * (blade ? 46 : 70); ra[i] *= Math.exp(-dt * (blade ? 1.5 : 2.6));
    }
    this.first = false; this.motion = moving / n;
    this.upload();
  }

  upload() {
    const { p, q, len, wid, heat, hotU, hotW, ra, ph, seed, cold } = this;
    for (const s of this.sets) {
      const { aP, aQ, aS, aH } = s.at, P = aP.array, A = aQ.array, S = aS.array, H = aH.array;
      for (let j = 0, i = s.from; j < s.count; j++, i++) {
        const c = j * 4, a = i * 3, b = i * 4;
        P[c] = p[a]; P[c + 1] = p[a + 1]; P[c + 2] = p[a + 2]; P[c + 3] = len[i]; A[c] = q[b]; A[c + 1] = q[b + 1]; A[c + 2] = q[b + 2]; A[c + 3] = q[b + 3];
        S[c] = wid[i]; S[c + 1] = wid[i] * (i < NB ? 0.62 : 0.5); S[c + 2] = seed[i]; S[c + 3] = ra[i] * Math.sin(ph[i]); H[c] = heat[i]; H[c + 1] = hotU[i]; H[c + 2] = hotW[i]; H[c + 3] = cold[i];
      }
      const Tt = s.at.aT.array; for (let j = 0; j < s.count; j++) Tt[j] = this.title[s.from + j]; s.at.aT.needsUpdate = true;
      aP.needsUpdate = aQ.needsUpdate = aS.needsUpdate = aH.needsUpdate = true;
    }
  }
}
