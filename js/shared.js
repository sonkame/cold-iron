// Uniforms and GLSL that every material shares: one sky, one fog, one wind.
import * as T from '../lib/three.js';

const c = () => ({ value: new T.Color() });
const f = (v = 0) => ({ value: v });

export const U = {
  uTime: f(), uBreath: f(), uAspect: f(1), uPx: { value: new T.Vector2(1, 1) },
  uZen: c(), uHor: c(), uGlow: c(), uSunC: c(), uGnd: c(), uStrip: c(),
  uGA: c(), uGB: c(), uGS: c(),
  uSun: { value: new T.Vector3(0, 0.1, -1) },
  uFogD: f(0.012), uFogH: f(0.09), uStars: f(), uGround: f(1), uWater: f(), uGrassH: f(1), uGust: f(1), uDisc: f(1), uIron: f(1),
  uWindDir: { value: new T.Vector2(0.8, 0.6) },
  uWind: { value: null }, uMist: { value: null }, uNoise: { value: null },
  uPtr: { value: new T.Vector4(0, 0, 0, 0) },
  uShock: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, 0)) },
  uHeatPos: { value: new T.Vector4(0, 0, 0, 0) },
  uFlash: f(),
  uAccent: c(), uTitle: { value: new T.Vector4(0.5, 0.5, 0.3, 0.2) }, // the colour of each place's air, and where the title sits on screen
};

export const HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
uniform vec3 cameraPosition;
uniform float uTime, uBreath, uAspect;
`;

export const NOISE = /* glsl */ `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
`;

// Sky, distance fog and black-body heat. The fog is the sky seen in the same direction, so far things melt into it.
export const ATMOS = /* glsl */ `
uniform vec3 uZen,uHor,uGlow,uSunC,uGnd,uStrip,uSun;
uniform float uFogD,uFogH,uStars,uFlash;
uniform sampler2D uNoise;
vec3 skyBase(vec3 d){
  float y=max(d.y,0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*3.4));
  float az=clamp(dot(normalize(d.xz+vec2(1e-4)),normalize(uSun.xz+vec2(1e-4)))*.5+.5,0.,1.);
  float s=max(dot(d,uSun),0.);
  c+=uGlow*(pow(az,9.)*exp(-y*3.6)*.15+pow(az,64.)*exp(-y*6.)*.42+pow(s,26.)*.5);
  c=mix(c,uGnd,smoothstep(0.,-.35,d.y)*.9);
  return c+uFlash*vec3(.7,.8,.9)*exp(-y*2.);
}
float fogAmount(vec3 p,vec3 cam){
  vec3 v=p-cam; float l=length(v);
  float a=uFogD*exp(-max(cam.y,0.)*uFogH), dy=v.y/l*uFogH;
  float f=abs(dy*l)>1e-3?a*(1.-exp(-l*dy))/dy:a*l;
  f=f*.86+uFogD*.16*l;
  float n=texture(uNoise,p.xz*.0075+vec2(uTime*.004,uTime*.0015)).r;
  f*=.55+.95*n+.08*uBreath;
  return 1.-exp(-max(f,0.));
}
vec3 fogged(vec3 c,vec3 p,vec3 cam){
  vec3 d=normalize(p-cam);
  return mix(c,skyBase(normalize(vec3(d.x,max(d.y,0.)*.7,d.z))),fogAmount(p,cam));
}
vec3 heatColor(float h){
  h=max(h,0.);
  return vec3(smoothstep(0.,.5,h),smoothstep(.2,1.05,h)*.62,smoothstep(.6,1.5,h)*.5)*(h*h*5.+h*.35);
}
`;

export const GROUND = /* glsl */ `
float groundH(vec2 p){
  return sin(p.x*.043+1.7)*cos(p.y*.037-.4)*.9+sin(p.x*.117+p.y*.083)*.22+sin(p.x*.021-p.y*.017+2.1)*1.3;
}
`;

export const FSQ = /* glsl */ `
precision highp float;
in vec3 position; out vec2 vUv;
void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }
`;

// A mesh that is never culled and never asked for its bounds (its shape only exists in the shader).
export const mesh = (g, m, order = 0) => { g.boundingSphere = new T.Sphere(); const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; return o; };

export const mat = (o) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, ...o, uniforms: { ...U, ...(o.uniforms || {}) } });
