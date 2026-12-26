// The camera, the HDR render target and everything that happens to the picture after the scene is drawn.
import * as T from '../lib/three.js';
import { U, FSQ } from './shared.js';
import { clamp } from './util.js';

const tri = new T.BufferGeometry();
tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
tri.boundingSphere = new T.Sphere();
const quadCam = new T.Camera();

export class Pass {
  constructor(fragmentShader, uniforms = {}, extra = {}) {
    this.u = uniforms;
    this.mat = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader: FSQ, fragmentShader: 'precision highp float; precision highp sampler2D; in vec2 vUv;\n' + fragmentShader,
      uniforms, depthTest: false, depthWrite: false, blending: T.NoBlending, ...extra,
    });
    this.scene = new T.Scene();
    const m = new T.Mesh(tri, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
    this.scene.matrixWorldAutoUpdate = false;
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, quadCam); }
}

export const hdr = (w, h, o = {}) => new T.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
  type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o,
});

const DOWN = /* glsl */ `
uniform sampler2D tex; uniform vec2 px; uniform float first; out vec4 o;
vec3 s(vec2 a){ return min(texture(tex,vUv+a*px).rgb,vec3(24.)); }
float k(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))); }
void main(){
  vec3 a=s(vec2(-1.,-1.)),b=s(vec2(1.,-1.)),c=s(vec2(-1.,1.)),d=s(vec2(1.,1.)),e=s(vec2(0.));
  vec3 f=s(vec2(-2.,0.)),g=s(vec2(2.,0.)),h=s(vec2(0.,-2.)),i=s(vec2(0.,2.));
  if(first>.5){
    float wa=k(a),wb=k(b),wc=k(c),wd=k(d),we=k(e);
    o=vec4((a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we),1.);
  } else o=vec4(e*.2+(a+b+c+d)*.13+(f+g+h+i)*.07,1.);
}`;

const UP = /* glsl */ `
uniform sampler2D tex, base; uniform vec2 px; uniform float mixv; out vec4 o;
void main(){
  vec3 c=texture(tex,vUv).rgb*4.;
  c+=(texture(tex,vUv+vec2(px.x,0.)).rgb+texture(tex,vUv-vec2(px.x,0.)).rgb+texture(tex,vUv+vec2(0.,px.y)).rgb+texture(tex,vUv-vec2(0.,px.y)).rgb)*2.;
  c+=texture(tex,vUv+px).rgb+texture(tex,vUv-px).rgb+texture(tex,vUv+vec2(px.x,-px.y)).rgb+texture(tex,vUv+vec2(-px.x,px.y)).rgb;
  o=vec4(mix(texture(base,vUv).rgb,c/16.,mixv),1.);
}`;

const RAYS = /* glsl */ `
uniform sampler2D tex; uniform vec2 sun; uniform float str,time; out vec4 o;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec2 d=(sun-vUv)*.72/26.; vec2 p=vUv+d*ign(gl_FragCoord.xy+floor(time*60.)*5.588); vec3 c=vec3(0.); float w=1.;
  for(int i=0;i<26;i++){ vec3 s=texture(tex,p).rgb; float l=dot(s,vec3(.3,.5,.2)); c+=s*smoothstep(.32,1.5,l)*w; w*=.955; p+=d; }
  o=vec4(min(c/16.,vec3(6.))*str,1.);
}`;

// From the flat letters: r = a thin line just outside them, g = a soft spread further out, b = the letters themselves.
const TRACE = /* glsl */ `
uniform sampler2D tex; uniform vec2 px; out vec4 o;
void main(){
  float me=texture(tex,vUv).r, near=0., mid=0., far=0.;
  for(int i=0;i<12;i++){
    float a=float(i)*.5236; vec2 d=vec2(cos(a),sin(a))*px;
    near=max(near,texture(tex,vUv+d*1.7).r); mid+=texture(tex,vUv+d*6.).r; far+=texture(tex,vUv+d*13.).r;
  }
  o=vec4(clamp(near-me,0.,1.),clamp((mid+far)/14.,0.,1.),me,1.);
}`;

const FINAL = /* glsl */ `
uniform sampler2D scene,bloom,rays,uMist,uWind,uNoise,trace;
uniform float traceOn, hueTime; uniform vec3 uAccent;
uniform vec2 px; uniform float uTime,uAspect,vel,expo,bloomK,burn,vig,fade,heatK,sat,contrast;
uniform vec4 ripple; uniform vec3 tint;
out vec4 o;
vec3 agxC(vec3 x){ vec3 a=x*x,b=a*a; return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232; }
vec3 agx(vec3 v){
  v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*max(v,vec3(1e-6));
  v=clamp((log2(v)+12.47393)/16.5,0.,1.); v=agxC(v);
  float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(contrast)); l=pow(max(l,0.),contrast); v=l+(v-l)*sat;
  return clamp(mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v,0.,1.);
}
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 hot(float h){ return vec3(smoothstep(0.,.5,h),smoothstep(.2,1.05,h)*.62,smoothstep(.6,1.5,h)*.5)*(h*h*5.+h*.35); }
void main(){
  vec2 uv=vUv, c=uv-.5;
  // heat shimmer: refract along the gradient of the heat that the pointer left behind
  vec4 m=texture(uMist,uv); vec2 e=vec2(1./160.,1./90.);
  float gx=texture(uMist,uv+vec2(e.x,0.)).g-texture(uMist,uv-vec2(e.x,0.)).g, gy=texture(uMist,uv+vec2(0.,e.y)).g-texture(uMist,uv-vec2(0.,e.y)).g;
  float wob=texture(uNoise,uv*vec2(uAspect,1.)*2.2+vec2(0.,-uTime*.35)).g-.5;
  vec2 q=uv-vec2(gx,gy)*.022*heatK+vec2(wob,wob*.4)*.007*m.g*heatK;
  // a blow travels through the air as a thin lens
  vec2 r=(uv-ripple.xy)*vec2(uAspect,1.); float rl=length(r), band=exp(-pow((rl-ripple.z)*16.,2.))*ripple.w;
  q-=r/max(rl,1e-3)*band*.03/vec2(uAspect,1.);
  float ca=(abs(vel)*.0035+.0011+band*.006)*(.35+dot(c,c)*3.4);
  vec2 cd=c*ca+vec2(0.,vel*.0016);
  vec3 s=vec3(texture(scene,q+cd).r,texture(scene,q).g,texture(scene,q-cd).b);
  vec3 b=texture(bloom,q).rgb;
  vec2 rp=px*3.2; vec3 col=mix(s,b,bloomK)+(texture(rays,q+rp).rgb+texture(rays,q-rp).rgb+texture(rays,q+vec2(rp.x,-rp.y)).rgb+texture(rays,q+vec2(-rp.x,rp.y)).rgb)*.25;
  col+=hot(m.g*.55)*.22*heatK;
  // paper-burn, used when the last choice is fire
  if(burn>0.){
    vec2 bp=uv*vec2(uAspect,1.);
    float n=texture(uNoise,bp*.55).r*.62+texture(uNoise,bp*1.9+.3).g*.28+texture(uNoise,bp*6.).b*.1;
    float edge=n*.62+1.02-length(c*vec2(min(uAspect,1.7)*.62,1.))*1.55-burn*1.62; // eats inwards from the corners
    float k=smoothstep(.0,.015,edge);
    col=mix(vec3(.004,.003,.003),col,k)+hot(1.)*smoothstep(.022,.0,abs(edge-.006))*.8+hot(.5)*smoothstep(.13,.0,edge)*step(0.,edge)*.4;
  }
  vec3 tr=traceOn>0.?texture(trace,q).rgb:vec3(0.);
  col*=1.-tr.g*(1.-tr.b)*.55; // a soft shade behind the letters lifts them off whatever is there
  col+=uAccent*tr.g*(1.-tr.b)*.16; // and a little of the place's own light spills round them
  col*=expo*tint;
  float v=1.-dot(c*vec2(1.05,1.),c*vec2(1.05,1.))*vig; col*=clamp(v,0.,1.);
  col=agx(col);
  if(traceOn>0.){
    // colours drift slowly round the lettering, like the light behind a television
    float h=atan(c.y*1.6,c.x*uAspect)/6.2832*2.+hueTime*.045;
    vec3 rgb=.55+.45*cos(6.2832*(h+vec3(0.,.67,.33)));
    col=mix(col,mix(vec3(.62),rgb,.75),tr.r*.36)+rgb*tr.g*(1.-tr.b)*.035;
  }
  float g=h21(gl_FragCoord.xy+fract(uTime*7.13)*431.)-.5; float lum=dot(col,vec3(.33));
  col+=g*.052*(1.-lum*.62);
  col*=fade;
  o=vec4(col,1.);
}`;

export class Stage {
  constructor(canvas) {
    this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    const r = this.r;
    r.autoClear = false;
    r.outputColorSpace = T.LinearSRGBColorSpace; // the final pass writes display values itself
    r.toneMapping = T.NoToneMapping;
    r.info.autoReset = false; // count a whole frame, not one pass
    this.gl = r.getContext();
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(38, 1, 0.1, 900);
    this.scale = 1; this.samples = 4;
    this.rippleT = 9; this.ripple = new T.Vector4(0.5, 0.5, 0, 0);
    this.post = { vel: 0, expo: 1, bloomK: 0.1, burn: 0, vig: 0.55, rays: 0.5, fade: 1, heatK: 1, sat: 1.12, contrast: 1.18 };
    this.tint = new T.Color(1, 1, 1);
    this.mkNoise();
    this.down = new Pass(DOWN, { tex: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
    this.up = new Pass(UP, { tex: { value: null }, base: { value: null }, px: { value: new T.Vector2() }, mixv: { value: 0.6 } });
    this.rays = new Pass(RAYS, { tex: { value: null }, sun: { value: new T.Vector2() }, str: { value: 0.5 }, time: U.uTime });
    this.trace = new Pass(TRACE, { tex: { value: null }, px: { value: new T.Vector2() } });
    this.final = new Pass(FINAL, {
      uAccent: U.uAccent, trace: { value: null }, traceOn: { value: 0 }, hueTime: { value: 0 },
      scene: { value: null }, bloom: { value: null }, rays: { value: null }, uMist: U.uMist, uWind: U.uWind, uNoise: U.uNoise, uTime: U.uTime, uAspect: U.uAspect,
      px: { value: new T.Vector2() }, ripple: { value: this.ripple }, tint: { value: this.tint },
      ...Object.fromEntries(['vel', 'expo', 'bloomK', 'burn', 'vig', 'fade', 'heatK', 'sat', 'contrast'].map((k) => [k, { value: 0 }])),
    });
    this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.gpuMs = 0; this.queries = [];
  }

  // Tiling cloud noise, drawn once on the graphics card. r: broad fbm, g: fine fbm, b: ridged, a: white.
  mkNoise() {
    const t = new T.WebGLRenderTarget(256, 256, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false });
    const p = new Pass(/* glsl */ `
      out vec4 o;
      vec2 h(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return -1.+2.*fract(sin(p)*43758.5453); }
      float n(vec2 p,float per){ vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
        #define G(a) dot(h(mod(i+a,per)),f-a)
        return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x),mix(G(vec2(0,1)),G(vec2(1,1)),u.x),u.y); }
      float fbm(vec2 p,float per,int k){ float a=.5,s=0.; for(int i=0;i<k;i++){ s+=a*n(p*per,per); per*=2.; a*=.5; } return s; }
      void main(){
        vec2 u=vUv;
        float a=fbm(u,4.,5), b=fbm(u+.37,9.,4), r=0.,amp=.5,per=5.;
        for(int i=0;i<5;i++){ r+=amp*(1.-abs(n((u+.13)*per,per))*2.2); per*=2.; amp*=.5; }
        o=vec4(clamp(a*1.15+.5,0.,1.),clamp(b*1.25+.5,0.,1.),clamp(r*.98-.1,0.,1.),fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453));
      }`);
    p.render(this.r, t);
    U.uNoise.value = t.texture;
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    const W = Math.max(2, Math.round(w * dpr * this.scale)), H = Math.max(2, Math.round(h * dpr * this.scale));
    if (W === this.W && H === this.H && this.samples === this.builtSamples) return;
    this.W = W; this.H = H; this.builtSamples = this.samples;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false);
    this.cam.aspect = w / h; U.uAspect.value = w / h; U.uPx.value.set(1 / W, 1 / H);
    this.main?.dispose(); this.mips?.forEach((m) => { m.d.dispose(); m.u?.dispose(); }); this.rt?.dispose();
    this.main = hdr(W, H, { samples: this.samples, depthBuffer: true, resolveDepthBuffer: false });
    this.mips = [];
    let mw = W >> 1, mh = H >> 1;
    for (let i = 0; i < 6 && mh > 6; i++) { this.mips.push({ d: hdr(mw, mh), u: hdr(mw, mh), w: mw, h: mh }); mw >>= 1; mh >>= 1; }
    this.rt = hdr(W >> 2, H >> 2);
    this.flat?.dispose(); this.traced?.dispose();
    const lo = { type: T.UnsignedByteType }; this.flat = hdr(W >> 1, H >> 1, lo); this.traced = hdr(W >> 1, H >> 1, lo);
  }

  strike(x, y, power) { this.ripple.set(x, y, 0, power); this.rippleT = 0; }

  render(dt) {
    const { r } = this;
    r.info.reset(); this.beginTimer();
    r.setRenderTarget(this.main); r.clear(true, true, false);
    r.render(this.scene, this.cam);
    // bloom pyramid
    let src = this.main.texture, sw = this.W, sh = this.H;
    this.mips.forEach((m, i) => {
      this.down.u.tex.value = src; this.down.u.px.value.set(1 / sw, 1 / sh); this.down.u.first.value = i ? 0 : 1;
      this.down.render(r, m.d); src = m.d.texture; sw = m.w; sh = m.h;
    });
    let acc = this.mips[this.mips.length - 1].d.texture, aw = this.mips[this.mips.length - 1].w, ah = this.mips[this.mips.length - 1].h;
    for (let i = this.mips.length - 2; i >= 0; i--) {
      const m = this.mips[i];
      this.up.u.tex.value = acc; this.up.u.base.value = m.d.texture; this.up.u.px.value.set(1 / aw, 1 / ah); this.up.u.mixv.value = 0.62;
      this.up.render(r, m.u); acc = m.u.texture; aw = m.w; ah = m.h;
    }
    // light shafts from the sun, blurred outwards on a small copy of the frame
    const s = sunNdc.copy(U.uSun.value).multiplyScalar(400).add(this.cam.position).project(this.cam);
    const front = U.uSun.value.dot(fwd.set(0, 0, -1).applyQuaternion(this.cam.quaternion));
    this.rays.u.tex.value = this.mips[1].d.texture; this.rays.u.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5);
    this.rays.u.str.value = this.post.rays * clamp(front * 1.6 - 0.4);
    this.rays.render(r, this.rt);
    const lit = !!this.lettering?.on;
    if (lit) {
      r.setRenderTarget(this.flat); r.clear(true, false, false); r.render(this.lettering.scene, this.cam);
      this.trace.u.tex.value = this.flat.texture; const fine = Math.min(1, Math.max(0.5, this.w / 1400)); this.trace.u.px.value.set(fine / this.w, fine / this.h); // thinner on small screens, where the letters are this.trace.render(r, this.traced);
    }
    this.final.u.trace.value = this.traced.texture; this.final.u.traceOn.value = lit ? 1 : 0;
    this.final.u.hueTime.value = this.stillHue ? 0 : U.uTime.value;
    this.rippleT += dt; this.ripple.z = this.rippleT * 1.15; this.ripple.w *= Math.exp(-dt * 3.2);
    const f = this.final.u;
    f.scene.value = this.main.texture; f.bloom.value = acc; f.rays.value = this.rt.texture; f.px.value.set(1 / this.W, 1 / this.H);
    for (const k of ['vel', 'expo', 'bloomK', 'burn', 'vig', 'fade', 'heatK', 'sat', 'contrast']) f[k].value = this.post[k];
    this.final.render(r, null);
    this.endTimer();
  }

  beginTimer() {
    if (!this.timer || this.queries.length > 3) return;
    this.q = this.gl.createQuery(); this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, this.q);
  }
  endTimer() {
    if (this.q) { this.gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.queries.push(this.q); this.q = null; }
    const q = this.queries[0];
    if (q && this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) {
      if (!this.gl.getParameter(this.timer.GPU_DISJOINT_EXT)) {
        const ms = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6;
        this.gpuMs = this.gpuMs ? this.gpuMs * 0.93 + ms * 0.07 : ms;
      }
      this.gl.deleteQuery(q); this.queries.shift();
    }
  }
}
const sunNdc = new T.Vector3(), fwd = new T.Vector3();
