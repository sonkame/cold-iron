// Sky, ground, grass, water, drifting mist and birds.
import * as T from '../lib/three.js';
import { U, HEAD, NOISE, ATMOS, GROUND, mat, mesh } from './shared.js';
import { rng, groundH, TAU, clamp } from './util.js';

const V3 = T.Vector3;

/* ---------- sky ---------- */
function makeSky() {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = mesh(g, mat({
    uniforms: { uInv: { value: new T.Matrix4() }, uRidge: { value: 1 } },
    vertexShader: HEAD + `in vec3 position; uniform mat4 uInv; out vec3 vD;
      void main(){ gl_Position=vec4(position.xy,.99999,1.); vec4 a=uInv*vec4(position.xy,1.,1.); vD=a.xyz/a.w-cameraPosition; }`,
    fragmentShader: HEAD + NOISE + ATMOS + /* glsl */ `
      uniform float uRidge,uDisc; in vec3 vD; out vec4 o;
      float ridge(float a,float f,float s){ return texture(uNoise,vec2(a*f+s,s*.37)).r*.75+texture(uNoise,vec2(a*f*3.1+s,s*.71)).r*.25; }
      void main(){
        vec3 d=normalize(vD); vec3 c=skyBase(d); float y=d.y;
        float s=max(dot(d,uSun),0.);
        // high, slow cloud streaks
        if(y>.005){
          vec2 q=d.xz/(y+.16);
          float n=texture(uNoise,q*vec2(.05,.09)+vec2(uTime*.0012,0.)).r*.6+texture(uNoise,q*vec2(.13,.31)+vec2(uTime*.002,.4)).g*.4;
          float k=smoothstep(.44,.78,n)*smoothstep(.0,.22,y);
          c=mix(c,c*1.1+uGlow*(.05+pow(s,5.)*.34),k*.8);
          c*=1.-smoothstep(.55,.2,n)*.24*smoothstep(0.,.3,y);
        }
        // stars
        if(uStars>.001&&y>.02){
          vec3 a=abs(d); vec2 p=d.xz/(d.y+.55)*46.; vec2 i=floor(p); float r=h21(i);
          vec2 f=fract(p)-.5-(vec2(h21(i+7.),h21(i+13.))-.5)*.7; float tw=.6+.4*sin(uTime*(1.+r*4.)+r*40.);
          c+=vec3(.86,.93,1.)*smoothstep(.09,.0,length(f))*step(.8,r)*pow(r,9.)*7.*tw*uStars*smoothstep(.02,.3,y);
          float mw=texture(uNoise,vec2(d.x*.7+d.z*.3,y*.55-d.x*.35)).r; c+=vec3(.05,.07,.1)*smoothstep(.46,.9,mw)*uStars*smoothstep(.05,.5,y);
        }
        // a pale disc low in the haze
        float mott=.8+.4*texture(uNoise,d.xy*4.).r; c+=uSunC*uDisc*(smoothstep(.99968,.99982,s)*2.4*mott+pow(s,520.)*.9);
        // four ranges of hills, each paler than the one in front
        if(uRidge>0.){
          float a=atan(d.x,-d.z);
          for(int i=3;i>=0;i--){
            float fi=float(i); float h=(ridge(a,.22+.10*fi,fi*.29+.11)-.36)*(.09+.034*fi)+.004+fi*.007;
            float e=smoothstep(.0014,-.0014,y-h);
            float depth=.42+fi*.16; float base=smoothstep(h-.07-fi*.012,h,y);
            vec3 rc=mix(uZen*.32,skyBase(normalize(vec3(d.x,.02,d.z))),depth+(1.-base)*(1.-depth)*.92);
            c=mix(c,rc,e*uRidge);
          }
        }
        o=vec4(max(c,0.),1.);
      }`,
    depthWrite: false, depthTest: true,
  }));
  m.renderOrder = 50;
  return m;
}

/* ---------- ground ---------- */
function makeGround() {
  const n = 110, size = 190, pos = new Float32Array((n + 1) * (n + 1) * 2), idx = [];
  // denser near the middle, where the camera stands
  const w = (t) => { const s = t * 2 - 1; return Math.sign(s) * Math.pow(Math.abs(s), 1.9) * size; };
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++) { pos[k++] = w(i / n); pos[k++] = w(j / n); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 2)); g.setIndex(idx);
  const m = mesh(g, mat({
    uniforms: { uAt: { value: new T.Vector2() } },
    vertexShader: HEAD + GROUND + `in vec2 position; uniform vec2 uAt; out vec3 vP;
      void main(){ vec2 p=position+uAt; vP=vec3(p.x,groundH(p),p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: HEAD + NOISE + ATMOS + GROUND + /* glsl */ `
      uniform vec3 uGA,uGB; uniform float uGround,uWater,uGrassH; in vec3 vP; out vec4 o;
      void main(){
        float n=texture(uNoise,vP.xz*.045).r, m=texture(uNoise,vP.xz*.31).g;
        vec3 c=mix(uGA*.55,mix(uGA,uGB,.34),smoothstep(.3,.8,n*.6+m*.4));
        c*=.55+.6*m;
        c=fogged(c,vP,cameraPosition);
        o=vec4(mix(skyBase(normalize(vP-cameraPosition)),c,uGround),1.);
      }`,
  }));
  m.renderOrder = 20;
  return m;
}

/* ---------- grass: three square tiles that wrap round the camera, so the field never ends ---------- */
function makeGrass(count, size, segs, width, fadeIn, tall) {
  const g = new T.InstancedBufferGeometry(), v = [], idx = [];
  for (let i = 0; i < segs; i++) { v.push(-1, i / segs, 1, i / segs); }
  v.push(0, 1);
  for (let i = 0; i < segs - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const l = (segs - 1) * 2; idx.push(l, l + 1, l + 2);
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 2)); g.setIndex(idx);
  const r = rng(count + segs), a = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { a[i * 4] = r(); a[i * 4 + 1] = r(); a[i * 4 + 2] = r(); a[i * 4 + 3] = r(); }
  g.setAttribute('aI', new T.InstancedBufferAttribute(a, 4));
  g.instanceCount = count;
  const m = mesh(g, mat({
    uniforms: { uAt: { value: new T.Vector2() }, uSize: { value: size }, uW: { value: width }, uFade: { value: new T.Vector2(...fadeIn) }, uTall: { value: tall }, uRight: { value: new V3(1, 0, 0) }, uFwd: { value: new V3(0, 0, -1) } },
    side: T.DoubleSide,
    vertexShader: HEAD + NOISE + GROUND + /* glsl */ `
      in vec2 position; in vec4 aI;
      uniform vec2 uAt,uFade,uWindDir; uniform float uSize,uW,uTall,uGrassH,uGust,uGround; uniform vec3 uRight,uFwd;
      uniform sampler2D uNoise,uWind; uniform vec4 uPtr,uShock[4];
      out vec3 vP; out vec3 vN; out vec4 vK;
      void main(){
        vec2 o=uAt-uSize*.5, w=o+mod(aI.xy*uSize-o,uSize);
        vec2 e=abs(w-uAt)/(uSize*.5); float edge=smoothstep(1.,.86,max(e.x,e.y));
        vec3 root=vec3(w.x,groundH(w),w.y); float dist=length(root-cameraPosition);
        float near=smoothstep(uFade.x,uFade.y,dist);
        float patchy=texture(uNoise,w*.021).r, tuft=texture(uNoise,w*.13+.3).g;
        float h=uTall*uGrassH*(.45+.8*aI.z)*(.5+.85*patchy)*(.7+.6*tuft)*edge*near*uGround;
        // travelling gusts: long bright waves that cross the field
        vec2 dir=normalize(uWindDir), q=w*.019-dir*uTime*.085*(.6+.4*uGust);
        float gust=texture(uNoise,q).r; gust=smoothstep(.36,.84,gust);
        float flut=sin(uTime*(2.2+aI.z*2.6)+aI.w*40.+w.x*.7+w.y*.5)*.5+.5;
        vec2 push=dir*(gust*1.15+.12+flut*.13*(.4+gust))*uGust*(.86+.24*uBreath);
        float la=aI.w*6.2831; push+=vec2(cos(la),sin(la))*(.16+.3*aI.z);
        // the pointer's own wind, read where this blade stands on screen
        vec4 cl=projectionMatrix*viewMatrix*vec4(root+vec3(0.,h*.6,0.),1.); vec2 suv=cl.xy/cl.w*.5+.5;
        vec2 fl=(cl.w>0.&&suv.x>-.1&&suv.x<1.1&&suv.y>-.2&&suv.y<1.2)?texture(uWind,clamp(suv,0.,1.)).xy:vec2(0.);
        push+=uRight.xz*fl.x*1.5+uFwd.xz*fl.y*1.3;
        vec2 dp=w-uPtr.xz; float dl=length(dp)+1e-3; push+=dp/dl*exp(-dl*dl/2.6)*uPtr.w*1.7;
        float hot=0.;
        for(int i=0;i<4;i++){ vec4 s=uShock[i]; if(s.w<=.001) continue; vec2 ds=w-s.xy; float sl=length(ds)+1e-3; float b=exp(-pow((sl-s.z)*.34,2.))*s.w; push+=ds/sl*b*2.4; hot+=b*b*exp(-s.z*.05); }
        float a=min(length(push),1.5); vec2 pd=push/max(length(push),1e-3);
        float t=position.y, th=max(a*1.12,.02);
        float up=sin(th*t)/th*h, out_=(1.-cos(th*t))/th*h;
        vec3 p=root+vec3(pd.x*out_,up,pd.y*out_);
        vec3 tang=normalize(vec3(pd.x*sin(th*t),cos(th*t),pd.y*sin(th*t)));
        float fa=aI.w*17.; vec3 side=normalize(mix(vec3(cos(fa),0.,sin(fa)),uRight,.62));
        float wid=uW*(1.+dist*.055)*(.65+.7*aI.z)*(1.-pow(t,1.7)*.92);
        p+=side*position.x*wid;
        vN=normalize(cross(side,tang)); vP=p; vK=vec4(t,gust*smoothstep(0.,.9,a),aI.z,hot);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: HEAD + NOISE + ATMOS + /* glsl */ `
      uniform vec3 uGA,uGB,uGS; in vec3 vP,vN; in vec4 vK; out vec4 o;
      void main(){
        vec3 V=normalize(cameraPosition-vP), N=normalize(vN); if(dot(N,V)<0.) N=-N;
        float t=clamp(vK.x,0.,1.); vec3 c=mix(uGA,uGB,pow(t,1.35))*(.62+.62*vK.z);
        float back=pow(max(dot(-V,uSun),0.),3.); c+=uGB*uSunC*back*t*t*1.15;
        vec3 H=normalize(V+uSun); float sp=pow(max(dot(N,H),0.),18.);
        c+=uGS*(sp*.55+vK.y*.34)*t*t;
        c+=heatColor(vK.w*.62)*t*t*.42;
        c*=mix(.32,1.,smoothstep(0.,.55,t));
        o=vec4(fogged(c,vP,cameraPosition),1.);
      }`,
  }));
  m.renderOrder = 10; m.userData = { size, max: count };
  return m;
}

/* ---------- water that rises over the field ---------- */
function makeWater() {
  const g = new T.BufferGeometry(), s = 420;
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-s, -s, s, -s, -s, s, s, s]), 2)); g.setIndex([0, 2, 1, 1, 2, 3]);
  const m = mesh(g, mat({
    uniforms: { uAt: { value: new T.Vector2() }, uLevel: { value: -3 } }, transparent: true, depthWrite: false,
    vertexShader: HEAD + `in vec2 position; uniform vec2 uAt; uniform float uLevel; out vec3 vP; out vec4 vC;
      void main(){ vP=vec3(position.x+uAt.x,uLevel,position.y+uAt.y); vC=projectionMatrix*viewMatrix*vec4(vP,1.); gl_Position=vC; }`,
    fragmentShader: HEAD + NOISE + ATMOS + GROUND + /* glsl */ `
      uniform sampler2D uWind; uniform float uWater,uLevel; uniform vec4 uPtr; in vec3 vP; in vec4 vC; out vec4 o;
      float wave(vec2 p){ return texture(uNoise,p*.09+vec2(uTime*.012,uTime*.007)).g*.6+texture(uNoise,p*.21-vec2(uTime*.011,-uTime*.016)).r*.4; }
      void main(){
        vec2 p=vP.xz; vec3 V=normalize(cameraPosition-vP); float l=length(cameraPosition-vP);
        vec2 e=vec2(.22+l*.012,0.); float h=wave(p);
        vec2 g=vec2(wave(p+e.xy)-h,wave(p+e.yx)-h)/e.x*.30;
        vec2 uv=vC.xy/vC.w*.5+.5; vec2 f=texture(uWind,uv).xy;
        float ff=length(f); g+=vec2(f.x,-f.y)*.09*sin(l*3.-uTime*7.);
        float d=length(p-uPtr.xz); g+=normalize(p-uPtr.xz+1e-3)*sin(d*5.5-uTime*7.)*exp(-d*.55)*.10*uPtr.w;
        vec3 N=normalize(vec3(-g.x,1.,-g.y)); vec3 R=reflect(-V,N); R.y=abs(R.y);
        float F=.05+.95*pow(clamp(1.-dot(N,V),0.,1.),4.);
        vec3 c=mix(uGnd*.10,skyBase(R),F);
        c+=uSunC*pow(max(dot(R,uSun),0.),180.)*2.2;
        float shore=smoothstep(-.02,.34,uLevel-groundH(p));
        c=fogged(c,vP,cameraPosition);
        o=vec4(c,(.35+.62*shore)*uWater*smoothstep(-.05,.03,uLevel-groundH(p)));
      }`,
  }));
  m.renderOrder = 60;
  return m;
}

/* ---------- sheets of mist that the pointer can part ---------- */
function makeMist(n) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), 2)); g.setIndex([0, 1, 2, 2, 1, 3]);
  const a = new Float32Array(n * 4), r = rng(5);
  for (let i = 0; i < n; i++) { a[i * 4] = i / n; a[i * 4 + 1] = r(); a[i * 4 + 2] = r(); a[i * 4 + 3] = r(); }
  g.setAttribute('aI', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = mesh(g, mat({
    uniforms: { uK: { value: 1 }, uSpan: { value: 62 }, uFwd: { value: new V3() }, uRight: { value: new V3() } }, transparent: true, depthWrite: false,
    blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: HEAD + GROUND + /* glsl */ `
      in vec2 position; in vec4 aI; uniform float uSpan; uniform vec3 uFwd,uRight; out vec3 vP; out vec4 vC; out vec4 vI; out vec2 vU;
      void main(){
        // sheets stand across the view and slide towards the camera as it walks
        float along=dot(cameraPosition.xz,uFwd.xz); float d=5.+mod(aI.x*uSpan-along,uSpan);
        vec3 c=cameraPosition+vec3(uFwd.x,0.,uFwd.z)*d; float g=groundH(c.xz);
        float W=9.+d*1.25, H=2.2+d*.17+aI.y*2.;
        vP=vec3(c.x,g-.35,c.z)+vec3(uRight.x,0.,uRight.z)*position.x*W+vec3(0.,position.y*H,0.);
        vU=position; vI=vec4(d,aI.yzw); vC=projectionMatrix*viewMatrix*vec4(vP,1.); gl_Position=vC;
      }`,
    fragmentShader: HEAD + NOISE + ATMOS + /* glsl */ `
      uniform float uK,uSpan,uGround; uniform sampler2D uWind,uMist; in vec3 vP; in vec4 vC,vI; in vec2 vU; out vec4 o;
      void main(){
        vec2 uv=vC.xy/vC.w*.5+.5; vec2 w=texture(uWind,uv).xy; float gone=texture(uMist,uv).r;
        vec2 q=vP.xz*.028+vec2(vI.y*3.,vP.y*.11)+vec2(uTime*.011*(.5+vI.z),0.)-w*.035;
        float n=texture(uNoise,q).r*.62+texture(uNoise,q*2.7+vI.w).g*.38;
        float body=smoothstep(.38,.86,n)*smoothstep(0.,.16,vU.y)*pow(clamp(1.-vU.y,0.,1.),1.35)*smoothstep(1.,.55,abs(vU.x));
        float a=body*.62*uK*smoothstep(4.5,11.,vI.x)*smoothstep(uSpan+5.,uSpan*.72,vI.x)*(1.-gone*.92)*uGround*(.9+.18*uBreath);
        vec3 d=normalize(vP-cameraPosition); vec3 c=skyBase(normalize(vec3(d.x,.035,d.z)))*.98;
        o=vec4(c*a,a);
      }`,
  }));
  m.renderOrder = 70;
  return m;
}

/* ---------- birds: a small flock that keeps clear of the pointer ---------- */
class Birds {
  constructor(n) {
    this.n = n; const g = new T.InstancedBufferGeometry();
    // two wings and a body, flapped in the vertex shader
    const p = new Float32Array([0, 0, -0.5, 0, 0, 0.55, 1, 0, -0.05, 0, 0, -0.35, 1, 0, -0.05, 0, 0, 0.3, 0, 0, -0.35, -1, 0, -0.05, 0, 0, 0.3, 0.09, 0, 0, 0, 0, 0.62, -0.09, 0, 0, 0.09, 0, 0, -0.09, 0, 0, 0, 0, -0.42]);
    g.setAttribute('position', new T.BufferAttribute(p.slice(9), 3));
    this.a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage);
    this.b = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aP', this.a); g.setAttribute('aV', this.b); g.instanceCount = n;
    this.mesh = mesh(g, mat({
      uniforms: {}, side: T.DoubleSide,
      vertexShader: HEAD + /* glsl */ `in vec3 position; in vec4 aP,aV; out vec3 vP; out float vS;
        void main(){ vec3 f=normalize(aV.xyz+1e-4), r=normalize(cross(vec3(0.,1.,0.),f)+1e-4), u=cross(f,r);
          float fl=sin(aP.w)*.75; float w=abs(position.x);
          vec3 q=vec3(position.x*cos(fl*w),sin(fl)*w-.12*fl,position.z)*aV.w;
          vP=aP.xyz+r*q.x+u*q.y+f*q.z; vS=w; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: HEAD + ATMOS + `in vec3 vP; in float vS; out vec4 o; void main(){ o=vec4(fogged(uZen*.12+uGlow*.02*vS,vP,cameraPosition),1.); }`,
    }));
    this.mesh.renderOrder = 15;
    const r = rng(77); this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.ph = new Float32Array(n); this.sz = new Float32Array(n);
    this.c = new V3(0, 17, -70); this.panic = 0; this.fear = new V3(); 
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, q = 10 + r() * 16;
      this.p.set([Math.cos(a) * q, 13 + r() * 14, -70 + Math.sin(a) * q], i * 3);
      this.v.set([-Math.sin(a) * 6, 0, Math.cos(a) * 6], i * 3); this.ph[i] = r() * TAU; this.sz[i] = 0.34 + r() * 0.26;
    }
  }
  scare(x, y, z, k = 1) { this.fear.set(x, y, z); this.panic = Math.max(this.panic, k); }
  step(dt, t, calm) {
    const { n, p, v, c } = this; this.panic *= Math.exp(-dt * 0.8);
    for (let i = 0; i < n; i++) {
      const a = i * 3; let ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, k = 0;
      // look at a rolling handful of neighbours, which is enough to hold a flock together
      for (let s = 1; s <= 14; s++) {
        const b = ((i + s * 7 + 3) % n) * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d2 = dx * dx + dy * dy + dz * dz + 0.01;
        if (d2 < 130) { cx += dx; cy += dy; cz += dz; ax += (v[b] - v[a]) * 0.05; ay += (v[b + 1] - v[a + 1]) * 0.05; az += (v[b + 2] - v[a + 2]) * 0.05; k++; }
        if (d2 < 5) { const q = 5 / d2; ax -= dx * q; ay -= dy * q; az -= dz * q; }
      }
      if (k) { ax += (cx / k) * 0.35; ay += (cy / k) * 0.35; az += (cz / k) * 0.35; }
      // circle the ring, wandering in and out through it
      const rx = p[a] - c.x, ry = p[a + 1] - c.y - Math.sin(t * 0.21 + i) * 5, rz = p[a + 2] - c.z, rl = Math.hypot(rx, rz) + 0.01, want = 19 + 7 * Math.sin(t * 0.13 + i * 0.2);
      ax += (-rz / rl) * 3.2 + (rx / rl) * (want - rl) * 0.35; az += (rx / rl) * 3.2 + (rz / rl) * (want - rl) * 0.35; ay += -ry * 0.35;
      if (this.panic > 0.02) { const fx = p[a] - this.fear.x, fy = p[a + 1] - this.fear.y, fz = p[a + 2] - this.fear.z, f = (this.panic * 900) / (fx * fx + fy * fy + fz * fz + 25); ax += fx * f; ay += fy * f + this.panic * 6; az += fz * f; }
      v[a] += ax * dt; v[a + 1] += ay * dt; v[a + 2] += az * dt;
      const sp = Math.hypot(v[a], v[a + 1], v[a + 2]) + 1e-4, lim = clamp(sp, 5, 9 + this.panic * 16) / sp;
      v[a] *= lim; v[a + 1] *= lim; v[a + 2] *= lim;
      p[a] += v[a] * dt; p[a + 1] = Math.max(4, p[a + 1] + v[a + 1] * dt); p[a + 2] += v[a + 2] * dt;
      this.ph[i] += dt * (6 + clamp(v[a + 1], -3, 6) * 1.3 + this.panic * 12 + (i % 5));
      this.a.array.set([p[a], p[a + 1], p[a + 2], this.ph[i]], i * 4); this.b.array.set([v[a], v[a + 1], v[a + 2], this.sz[i]], i * 4);
    }
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

export class World {
  constructor(stage, q) {
    this.stage = stage;
    this.sky = makeSky(); this.ground = makeGround(); this.water = makeWater(); this.mist = makeMist(q.mist);
    this.grass = [
      makeGrass(q.grass[0], 15, 6, 0.0085, [0.25, 1.1], 0.82),
      makeGrass(q.grass[1], 52, 4, 0.0125, [6, 11], 0.86),
      makeGrass(q.grass[2], 180, 2, 0.022, [22, 34], 0.95),
    ];
    this.birds = new Birds(q.birds);
    stage.scene.add(this.sky, this.ground, this.water, this.mist, ...this.grass, this.birds.mesh);
    this.right = new V3(); this.fwd = new V3();
  }
  density(k) { this.grass.forEach((g) => { g.geometry.instanceCount = Math.round(g.userData.max * k); }); }
  update(dt, t, P) {
    const cam = this.stage.cam, f = this.fwd.set(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize();
    const r = this.right.set(-f.z, 0, f.x), g = P.ground;
    this.sky.material.uniforms.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    this.sky.material.uniforms.uRidge.value = P.ridge;
    this.ground.material.uniforms.uAt.value.set(Math.round(cam.position.x), Math.round(cam.position.z));
    this.ground.visible = g > 0.002; this.mist.visible = g > 0.002 && P.mist > 0.01;
    this.mist.material.uniforms.uK.value = P.mist; this.mist.material.uniforms.uFwd.value.copy(f); this.mist.material.uniforms.uRight.value.copy(r);
    this.grass.forEach((m) => {
      const u = m.material.uniforms, s = m.userData.size;
      m.visible = g > 0.01; u.uAt.value.set(cam.position.x + f.x * s * 0.42, cam.position.z + f.z * s * 0.42); u.uRight.value.copy(r); u.uFwd.value.copy(f);
    });
    this.water.visible = P.water > 0.01 && g > 0.01;
    this.water.material.uniforms.uAt.value.set(cam.position.x, cam.position.z);
    this.water.material.uniforms.uLevel.value = -2.6 + P.water * (2.6 + groundH(cam.position.x + f.x * 14, cam.position.z + f.z * 14) + 0.22);
    this.birds.mesh.visible = P.birds > 0.01;
    if (P.birds > 0.01) this.birds.step(Math.min(dt, 0.033), t);
  }
}
