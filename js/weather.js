// What is in the air. A few thousand motes are simulated on the graphics card (dust, leaves, spores, snow, rain, embers),
// and sparks from struck metal are simulated here.
import * as T from '../lib/three.js';
import { U, HEAD, NOISE, ATMOS, FSQ, mat, mesh } from './shared.js';
import { rng, groundH, clamp } from './util.js';

const SIM = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec2 vUv; layout(location=0) out vec4 oP; layout(location=1) out vec4 oV;
uniform sampler2D tP,tV,uNoise,uWind; uniform mat4 uVP; uniform vec3 uC,uWas,uBox,uR,uUp,uF; uniform vec4 uW; uniform vec2 uWindDir; uniform float uDt,uTime,uGust; uniform vec4 uBlast;
void main(){
  // positions are kept relative to a box that travels with the camera, so half-precision textures are enough on phones
  vec4 p=texture(tP,vUv), v=texture(tV,vUv); float r=v.w; p.xyz+=uWas;
  float t=uTime*.05;
  vec3 n=vec3(texture(uNoise,p.xz*.031+t).r,texture(uNoise,p.xy*.037-t*1.3).g,texture(uNoise,p.zy*.033+t*.8).r)-.5;
  vec3 m=vec3(texture(uNoise,p.zy*.11-t*2.).g,texture(uNoise,p.xz*.12+t).r,texture(uNoise,p.yx*.1+t*1.7).g)-.5;
  float g=.6+.9*texture(uNoise,p.xz*.012-uWindDir*uTime*.05).r*uGust;
  vec3 want=vec3(uWindDir.x,0.,uWindDir.y)*uW.y*g*(.6+.8*r)+vec3(0.,uW.x*(.55+.9*fract(r*7.)),0.)+(n*5.+m*3.4)*uW.z;
  vec4 c=uVP*vec4(p.xyz,1.); vec2 s=c.xy/c.w*.5+.5;
  float grip=2.2;
  if(c.w>.2&&s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.){ vec2 f=texture(uWind,s).xy; float k=min(c.w,16.)*1.15; want+=(uR*f.x+uUp*f.y)*k; grip+=min(length(f)*5.,7.); }
  vec3 b=p.xyz-uBlast.xyz; float bl=length(b)+.3; v.xyz+=b/bl*uBlast.w*exp(-bl*.22)*uDt*60.;
  v.xyz+=(want-v.xyz)*(1.-exp(-uDt*grip)); p.xyz+=v.xyz*uDt;
  vec3 h=uBox*.5; p.xyz=mod(p.xyz-uC+h,uBox)-h;
  oP=p; oV=vec4(v.xyz,r);
}`;

export class Weather {
  constructor(stage, q) {
    this.stage = stage; const w = (this.tw = q.motes[0]), h = (this.th = q.motes[1]), n = w * h, r = rng(9);
    this.box = new T.Vector3(34, 17, 34);
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { A.set([(r() - 0.5) * 34, (r() - 0.5) * 17, (r() - 0.5) * 34, r()], i * 4); B.set([0, 0, 0, r()], i * 4); }
    const dt = (a) => { const t = new T.DataTexture(a, w, h, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; };
    this.init = [dt(A), dt(B)];
    const deep = stage.gl.getExtension('EXT_color_buffer_float') && !q.half; const rt = () => new T.WebGLRenderTarget(w, h, { count: 2, type: deep ? T.FloatType : T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
    this.a = rt(); this.b = rt(); this.fresh = true;
    this.u = {
      tP: { value: null }, tV: { value: null }, uNoise: U.uNoise, uWind: U.uWind, uVP: { value: new T.Matrix4() }, uC: { value: new T.Vector3() }, uWas: { value: new T.Vector3() }, uBox: { value: this.box },
      uR: { value: new T.Vector3() }, uUp: { value: new T.Vector3() }, uF: { value: new T.Vector3() }, uW: { value: new T.Vector4() }, uWindDir: U.uWindDir, uDt: { value: 0.016 }, uTime: U.uTime, uGust: U.uGust, uBlast: { value: new T.Vector4() },
    };
    const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.simScene = new T.Scene(); this.simCam = new T.Camera();
    this.simScene.add(mesh(tri, new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: FSQ, fragmentShader: SIM, uniforms: this.u, depthTest: false, depthWrite: false, blending: T.NoBlending })));
    const g = new T.BufferGeometry(), id = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { id[i * 2] = ((i % w) + 0.5) / w; id[i * 2 + 1] = (Math.floor(i / w) + 0.5) / h; }
    g.setAttribute('position', new T.BufferAttribute(id, 2)); g.boundingSphere = new T.Sphere();
    this.du = { tP: { value: null }, tV: { value: null }, uAmt: { value: 0.5 }, uSz: { value: 1 }, uKind: { value: new T.Vector3(0, 0, 0) }, uCol: { value: new T.Color() }, uGl: { value: 0 }, uH: { value: 700 }, uBox: { value: this.box }, uC: this.u.uC };
    this.points = new T.Points(g, mat({
      uniforms: this.du, transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: HEAD + ATMOS + /* glsl */ `
        in vec2 position; uniform sampler2D tP,tV; uniform float uAmt,uSz,uH,uGl; uniform vec3 uKind,uBox,uC; out vec4 vA; out vec4 vB; out vec3 vCol; uniform vec3 uCol;
        void main(){
          vec4 p=texture(tP,position), v=texture(tV,position); p.xyz+=uC; float r=v.w, k=fract(r*13.7)<uKind.z?uKind.y:uKind.x;
          vec4 e=viewMatrix*vec4(p.xyz,1.); gl_Position=projectionMatrix*e; float d=-e.z;
          float on=step(fract(r*37.1),uAmt), near=k<.5?smoothstep(.5,2.2,d):smoothstep(1.6,5.,d);
          vec3 b=abs(p.xyz-uC)/(uBox*.5); float edge=smoothstep(1.,.78,max(b.x,max(b.y,b.z)));
          float px=projectionMatrix[1][1]*uH/max(d,.1);
          // out-of-focus motes near the lens grow and fade
          float blur=max(0.,1.6/d-.18)*step(abs(k-1.),.5)*0.+max(0.,2.2/d-.22);
          float base=(k<.5?.022:k<1.5?.5:k<2.5?.085:.036)*uSz*(.55+.9*fract(r*91.));
          float sz=(base+(k<1.5&&k>.5?0.:blur*.05))*px*2.;
          float a=on*near*edge*min(1.,base*base/max((base+blur*.05)*(base+blur*.05),1e-6)+.12);
          if(k>.5&&k<1.5) a=on*near*edge*.42;
          gl_PointSize=clamp(sz,1.2,190.); a*=min(1.,sz/1.2);
          vec3 ve=(viewMatrix*vec4(v.xyz,0.)).xyz; vec2 dir=normalize(ve.xy-e.xy/e.z*ve.z+1e-5);
          vA=vec4(k,a,blur,r); vB=vec4(dir,uTime*(1.2+r*3.)+r*60.,d);
          vec3 lit=skyBase(normalize(vec3(p.x-cameraPosition.x,.06,p.z-cameraPosition.z)));
          vCol=uCol*(lit*.95+uGlow*.18+uStrip*.05)+uCol*uGl*(1.6+1.4*sin(uTime*(2.+r*5.)+r*50.));
          if(a<.004) gl_Position=vec4(2.,2.,2.,1.);
        }`,
      fragmentShader: HEAD + /* glsl */ `
        in vec4 vA,vB; in vec3 vCol; uniform float uGl; out vec4 o;
        void main(){
          vec2 q=gl_PointCoord*2.-1.; q.y=-q.y; float a=0.;
          if(vA.x<.5) a=smoothstep(1.,mix(.1,.72,clamp(vA.z,0.,1.)),length(q));
          else if(vA.x<1.5){ vec2 s=vec2(dot(q,vB.xy),dot(q,vec2(-vB.y,vB.x))); a=smoothstep(1.,.2,abs(s.x))*smoothstep(.035,.0,abs(s.y)); }
          else if(vA.x<2.5){ float c=cos(vB.z*.6),n=sin(vB.z*.6); q=mat2(c,-n,n,c)*q; q.y/=.28+.6*abs(sin(vB.z*.9)); float w=.42*(1.-q.x*q.x); a=smoothstep(w+.06,w-.06,abs(q.y))*step(abs(q.x),1.); a*=.85+.15*step(.03,abs(q.y)); }
          else { float l=length(q), an=atan(q.y,q.x)+vB.z*.3; a=smoothstep(1.,.15,l)*(.72+.28*cos(an*6.)); }
          a*=vA.y; if(a<.003) discard;
          o=vec4(vCol*a,a*(1.-uGl*.55));
        }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 80; stage.scene.add(this.points);
    this.makeSparks(q.sparks);
  }

  blast(x, y, z, k) { this.u.uBlast.value.set(x, y, z, k); }

  update(dt, P) {
    const { stage, u, du } = this, cam = stage.cam, r = stage.r, e = cam.matrixWorld.elements;
    u.uR.value.set(e[0], e[1], e[2]); u.uUp.value.set(e[4], e[5], e[6]); u.uF.value.set(-e[8], -e[9], -e[10]);
    u.uWas.value.copy(u.uC.value); u.uC.value.copy(cam.position).addScaledVector(u.uF.value, 14); u.uC.value.y += P.ground * 2.4; if (this.fresh || u.uWas.value.distanceToSquared(u.uC.value) > 900) u.uWas.value.copy(u.uC.value);
    u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uDt.value = dt; u.uW.value.set(P.wy, P.wx, P.wt, 0);
    u.tP.value = this.fresh ? this.init[0] : this.a.textures[0]; u.tV.value = this.fresh ? this.init[1] : this.a.textures[1]; this.fresh = false;
    r.setRenderTarget(this.b); r.render(this.simScene, this.simCam); [this.a, this.b] = [this.b, this.a]; u.uBlast.value.w *= Math.exp(-dt * 12);
    du.tP.value = this.a.textures[0]; du.tV.value = this.a.textures[1]; du.uAmt.value = P.wn; du.uSz.value = P.ws; du.uKind.value.set(P.wkA, P.wkB, P.wkT); du.uCol.value.setRGB(...P.wc); du.uGl.value = P.wg; du.uH.value = stage.H * 0.5;
    this.points.visible = P.wn > 0.01;
    this.stepSparks(dt);
  }

  /* ---------- sparks ---------- */
  makeSparks(n) {
    this.sn = n; this.sp = new Float32Array(n * 3); this.sv = new Float32Array(n * 3); this.sl = new Float32Array(n); this.sm = new Float32Array(n).fill(1); this.si = 0;
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), 2)); g.setIndex([0, 1, 2, 2, 1, 3]);
    this.sa = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage); this.sb = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aA', this.sa); g.setAttribute('aB', this.sb); g.instanceCount = 0; this.sg = g;
    this.sparks = mesh(g, mat({
      uniforms: {}, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: HEAD + /* glsl */ `in vec2 position; in vec4 aA; in vec3 aB; uniform vec2 uPx; out vec2 vU; out float vL;
        void main(){ vec4 a=projectionMatrix*viewMatrix*vec4(aA.xyz,1.), b=projectionMatrix*viewMatrix*vec4(aB,1.); vec2 s0=a.xy/a.w, s1=b.xy/b.w; vec2 d=(s1-s0)*vec2(uAspect,1.); float l=length(d)+1e-5; vec2 n=vec2(-d.y,d.x)/l/vec2(uAspect,1.);
          float w=max(.011/a.w,uPx.y*1.5); vec4 p=mix(a,b,position.y); p.xy+=n*position.x*w*p.w*(1.-position.y*.8); vU=position; vL=aA.w; gl_Position=(a.w<.2||b.w<.2)?vec4(2.,2.,2.,1.):p; }`,
      fragmentShader: HEAD + ATMOS + `in vec2 vU; in float vL; out vec4 o; void main(){ float a=(1.-abs(vU.x))*(1.-vU.y*.85); o=vec4(heatColor(.35+vL*1.25)*a*1.5,1.); }`,
    }), 90);
    this.stage.scene.add(this.sparks);
  }
  spray(x, y, z, count, speed, dx = 0, dy = 0, dz = 0) {
    const { sp, sv, sl, sm, sn } = this;
    for (let k = 0; k < count; k++) {
      const i = this.si; this.si = (i + 1) % sn; const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), q = speed * (0.25 + Math.random() * Math.random() * 1.6);
      sp[i * 3] = x; sp[i * 3 + 1] = y; sp[i * 3 + 2] = z; sv[i * 3] = Math.cos(a) * s * q + dx * q; sv[i * 3 + 1] = (u * 0.8 + 0.35) * q + dy * q; sv[i * 3 + 2] = Math.sin(a) * s * q + dz * q; sl[i] = 1; sm[i] = 0.5 + Math.random() * 1.3;
    }
  }
  stepSparks(dt) {
    const { sp, sv, sl, sm, sn, sa, sb } = this; let m = 0; const drag = Math.exp(-dt * 0.9), g = U.uGround.value > 0.4;
    for (let i = 0; i < sn; i++) {
      if (sl[i] <= 0) continue; const a = i * 3; sl[i] -= dt / sm[i]; if (sl[i] <= 0) continue;
      sv[a + 1] -= 9.8 * dt; sv[a] *= drag; sv[a + 1] *= drag; sv[a + 2] *= drag; sp[a] += sv[a] * dt; sp[a + 1] += sv[a + 1] * dt; sp[a + 2] += sv[a + 2] * dt;
      if (g) { const y = groundH(sp[a], sp[a + 2]) + 0.05; if (sp[a + 1] < y) { sp[a + 1] = y; sv[a + 1] = Math.abs(sv[a + 1]) * 0.42; sv[a] *= 0.6; sv[a + 2] *= 0.6; } }
      const k = 0.028 + 0.02 * sl[i]; sa.array.set([sp[a], sp[a + 1], sp[a + 2], sl[i]], m * 4); sb.array.set([sp[a] - sv[a] * k, sp[a + 1] - sv[a + 1] * k, sp[a + 2] - sv[a + 2] * k], m * 3); m++;
    }
    this.sg.instanceCount = m; this.sparks.visible = m > 0; if (m) sa.needsUpdate = sb.needsUpdate = true;
  }
}
