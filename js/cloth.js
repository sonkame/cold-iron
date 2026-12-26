// Six banners. Each is a sheet of threads (position-based cloth) that hangs from the iron, takes the wind,
// can be pushed with the pointer, pulled, and torn right off its bar.
import * as T from '../lib/three.js';
import { U, HEAD, NOISE, ATMOS, mat, mesh } from './shared.js';
import { rng, clamp, groundH, TAU } from './util.js';

const NX = 13, NY = 21, W = 2.5, H = 4.15;

/* ---------- the woven pictures: one kind of weather each, drawn for this page ---------- */
const art = {
  wind(c, r) { // long strokes combed one way
    c.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const x = 20 + i * 10.4 + r() * 8, h = 120 + r() * 330, b = 60 + r() * 120; c.lineWidth = 2.2 + r() * 4.5; c.beginPath(); c.moveTo(x, 640); c.bezierCurveTo(x + 4, 640 - h * 0.5, x + b * 0.25, 640 - h * 0.86, x + b, 640 - h); c.stroke(); }
    for (let i = 0; i < 7; i++) { c.lineWidth = 3; c.beginPath(); const y = 110 + i * 26; c.moveTo(40 + r() * 60, y); c.bezierCurveTo(180, y - 38 + r() * 20, 300, y + 34, 470 - r() * 90, y - 10); c.stroke(); }
  },
  water(c, r) { // a disc and its broken reflection
    c.beginPath(); c.arc(256, 200, 92, 0, TAU); c.fill();
    for (let i = 0; i < 19; i++) { const y = 330 + i * 17, w = 40 + Math.abs(Math.sin(i * 1.7 + 0.6)) * 150 + i * 3; c.fillRect(256 - w + (r() - 0.5) * 34, y, w * 2, 4 + (i % 3) * 2.4); }
    c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(256, 200, 112 + i * 16, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
  },
  rot(c, r) { // blooms drifting up out of a swollen line
    for (let i = 0; i < 74; i++) { const t = r(), y = 640 - t * 540, s = (1 - t) * 38 * (0.3 + r()) + 3, x = 256 + (r() - 0.5) * (170 + t * 260); c.beginPath(); c.arc(x, y, s, 0, TAU); if (i % 3) c.fill(); else { c.lineWidth = 3.5; c.stroke(); c.beginPath(); c.arc(x, y, s * 0.45, 0, TAU); c.fill(); } }
  },
  leaf(c, r) { // leaves coming down on a curl of air
    for (let i = 0; i < 40; i++) { const t = i / 40, a = t * 9.2, R = 40 + t * 190, x = 256 + Math.cos(a) * R * 0.92, y = 110 + t * 500 + Math.sin(a) * 62, l = 15 + r() * 25, q = a + r() * 1.6; c.save(); c.translate(x, y); c.rotate(q); c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, -l * 0.62, l, 0); c.quadraticCurveTo(0, l * 0.62, -l, 0); c.fill(); c.restore(); }
  },
  snow(c, r) { // stacked peaks, hatched on the lee side
    for (let k = 0; k < 4; k++) { const y = 640 - k * 118, n = 2 + (k % 2); for (let i = 0; i < n; i++) { const x = 256 + (i - (n - 1) / 2) * 190 + (r() - 0.5) * 30, h = 150 + r() * 60, w = 105; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + w, y); c.lineTo(x + 6, y); c.lineTo(x - 14, y - h * 0.46); c.closePath(); c.fill(); c.lineWidth = 3; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x - w, y); c.stroke(); } }
    for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(36 + r() * 440, 96 + r() * 420, 1.6 + r() * 3.4, 0, TAU); c.fill(); }
  },
  storm(c, r) { // broken blocks held in a turning wind
    for (let i = 0; i < 62; i++) { const t = i / 62, a = t * 17, R = 34 + t * 205; c.save(); c.translate(256 + Math.cos(a) * R, 360 + Math.sin(a) * R * 1.22); c.rotate(a + r()); const s = 7 + t * 24 * (0.5 + r()); c.fillRect(-s, -s * 0.5, s * 2, s); c.restore(); }
    c.lineWidth = 3; for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(256, 360, 64 + i * 52, 82 + i * 62, 0.3, i, i + 2.4); c.stroke(); }
  },
};

function weave(kind, name, seed) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 850; const c = cv.getContext('2d'), r = rng(seed);
  c.fillStyle = '#000'; c.fillRect(0, 0, 512, 850); c.fillStyle = c.strokeStyle = '#fff';
  c.lineWidth = 5; c.strokeRect(17, 17, 478, 816); c.lineWidth = 2; c.strokeRect(29, 29, 454, 792);
  c.save(); c.beginPath(); c.rect(36, 44, 440, 560); c.clip(); c.translate(0, -42); art[kind](c, r); c.restore();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const lines = name.length > 12 ? name.split(' ').reduce((a, w) => { const l = a[a.length - 1]; if ((l + ' ' + w).trim().length > 13) a.push(w); else a[a.length - 1] = (l + ' ' + w).trim(); return a; }, ['']) : [name];
  let fs = lines.length > 2 ? 52 : lines.length > 1 ? 60 : 84; c.font = `600 ${fs}px "Grenze Gotisch", serif`; while (Math.max(...lines.map((l) => c.measureText(l).width)) > 410) { fs -= 2; c.font = `600 ${fs}px "Grenze Gotisch", serif`; }
  lines.forEach((l, i) => c.fillText(l, 256, 700 + (i - (lines.length - 1) / 2) * fs * 0.92));
  const t = new T.CanvasTexture(cv); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; t.colorSpace = T.NoColorSpace; return t;
}

const FETCH = /* glsl */ `
uniform sampler2D uPos;
vec3 g(int x,int y){ return texelFetch(uPos,ivec2(clamp(x,0,${NX - 1}),clamp(y,0,${NY - 1})),0).xyz; }
vec4 cr(float t){ float a=t*t,b=a*t; return .5*vec4(-b+2.*a-t,3.*b-5.*a+2.,-3.*b+4.*a+t,b-a); }
vec4 cd(float t){ float a=t*t; return .5*vec4(-3.*a+4.*t-1.,9.*a-10.*t,-9.*a+8.*t+1.,3.*a-2.*t); }
void cloth(vec2 uv,out vec3 p,out vec3 n){
  vec2 q=uv*vec2(${NX - 1}.,${NY - 1}.); ivec2 i=ivec2(min(floor(q),vec2(${NX - 2}.,${NY - 2}.))); vec2 f=q-vec2(i);
  vec4 wx=cr(f.x),wy=cr(f.y),dx=cd(f.x),dy=cd(f.y); p=vec3(0.); vec3 a=vec3(0.),b=vec3(0.);
  for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec3 s=g(i.x+x-1,i.y+y-1); p+=s*wx[x]*wy[y]; a+=s*dx[x]*wy[y]; b+=s*wx[x]*dy[y]; }
  n=normalize(cross(b,a)+1e-6);
}`;

export class Banner {
  constructor(scene, i, o) {
    this.i = i; this.o = o; const n = NX * NY; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3);
    this.data = new Float32Array(n * 4); this.tex = new T.DataTexture(this.data, NX, NY, T.RGBAFormat, T.FloatType); this.pinned = new Uint8Array(NX).fill(1); this.dmg = new Float32Array(NX); this.torn = 0; this.grab = -1; this.burn = 0; this.warm = 0;
    this.c = new T.Vector3(); this.ax = new T.Vector3(1, 0, 0); this.nz = new T.Vector3(0, 0, 1); this.live = false; this.ready = false;
    const g = new T.BufferGeometry(), gx = 34, gy = 58, uv = [], id = [];
    for (let y = 0; y <= gy; y++) for (let x = 0; x <= gx; x++) uv.push(x / gx, y / gy);
    for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) { const a = y * (gx + 1) + x; id.push(a, a + gx + 1, a + 1, a + 1, a + gx + 1, a + gx + 2); }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(id);
    this.u = { uPos: { value: this.tex }, uArt: { value: weave(o.art, o.name, 31 + i * 7) }, uC0: { value: new T.Color(...o.c0) }, uC1: { value: new T.Color(...o.c1) }, uBurn: { value: 0 }, uWarm: { value: 0 }, uSeed: { value: i * 1.37 } };
    this.mesh = mesh(g, mat({
      uniforms: this.u, side: T.DoubleSide, alphaToCoverage: true,
      vertexShader: HEAD + FETCH + `in vec2 position; out vec3 vP,vN; out vec2 vU; void main(){ cloth(position,vP,vN); vU=position; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: HEAD + NOISE + ATMOS + /* glsl */ `
        uniform sampler2D uArt; uniform vec3 uC0,uC1; uniform float uBurn,uWarm,uSeed; in vec3 vP,vN; in vec2 vU; out vec4 o;
        void main(){
          vec2 u=vU; vec3 V=normalize(cameraPosition-vP), N=normalize(vN); if(dot(N,V)<0.) N=-N;
          float n=texture(uNoise,u*vec2(1.1,1.7)+uSeed).r, f=texture(uNoise,u*vec2(5.,2.2)+uSeed).g;
          // frayed hem and worn sides
          float hem=.992-.045*n-.03*f-.022*step(.5,fract(u.x*30.+f)); float a=smoothstep(.0,.006,hem-u.y); float sd=min(u.x,1.-u.x); a*=smoothstep(.0,.006,sd-.006*f-.012*smoothstep(.55,.8,n));
          float hole=smoothstep(.93,.95,texture(uNoise,u*vec2(1.7,2.9)+uSeed*2.).g+u.y*.1); a*=1.-hole;
          float b=0.; if(uBurn>0.){ float e=n*.7+f*.3-uBurn*1.35+.2; a*=smoothstep(0.,.02,e); b=smoothstep(.1,0.,e); }
          float ink=texture(uArt,vec2(u.x,1.-u.y)).r; ink*=.72+.4*texture(uNoise,u*vec2(9.,14.)).g;
          vec2 th=u*vec2(210.,350.); float fw=clamp(fwidth(th.x)*.8,0.,1.); float wv=mix(.5+.5*sin(th.x*6.283)*sin(th.y*6.283),.5,smoothstep(.2,.9,fw));
          vec3 c=mix(uC0,uC1,clamp(ink,0.,1.))*(.78+.34*wv)*(.72+.5*n);
          float sh=max(dot(N,uSun),0.), back=max(dot(-V,normalize(uSun+vec3(0.,.1,0.))),0.);
          vec3 sky=skyBase(normalize(N+vec3(0.,.35,0.)));
          vec3 l=sky*1.15+uSunC*sh*.35+uStrip*.05;
          vec3 through=uGlow*(.10+.9*pow(back,5.))*(1.-.5*ink)*.55;
          c=c*l+c*through+pow(clamp(1.-dot(N,V),0.,1.),3.)*sky*.12;
          c+=heatColor(uWarm*(.35+.9*ink))*.55+heatColor(1.3*b)*b*1.4;
          a=clamp((a-.5)/max(fwidth(a),.001)+.5,0.,1.); if(a<.02) discard;
          o=vec4(fogged(c,vP,cameraPosition),a);
        }`,
    }), 8);
    this.mesh.visible = false; scene.add(this.mesh); this.out = [0, 0];
  }

  idx(x, y) { return (y * NX + x) * 3; }

  reset() {
    const { p, q, c, ax, nz } = this;
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const a = this.idx(x, y), u = (x / (NX - 1) - 0.5) * W, w = Math.sin(y * 0.5 + x * 0.7 + this.i) * 0.04 * (y / NY);
      p[a] = c.x + ax.x * u + nz.x * w; p[a + 1] = c.y - (y / (NY - 1)) * H; p[a + 2] = c.z + ax.z * u + nz.z * w;
    }
    q.set(p); this.pinned.fill(1); this.dmg.fill(0); this.torn = 0; this.ready = true;
  }

  // bar: centre c, direction ax, facing nz. wind: page wind. ptr: pointer state with a ray.
  step(dt, t, wind, cam, ptr, hit) {
    const { p, q, c, ax, nz, pinned } = this; if (!this.ready) this.reset();
    const e = cam.matrixWorld.elements, v = cam.vpElements, gust = U.uGust.value, wd = U.uWindDir.value, n = NX * NY, sub = 2, h = dt / sub, rx = W / (NX - 1), ry = H / (NY - 1);
    this.near = 9; const asp = U.uAspect.value;
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < n; i++) {
        const a = i * 3; let fx = 0, fy = -7.5, fz = 0;
        // wind presses on the face of the sheet
        const g = gust * (3.4 + 3.4 * Math.sin(t * 1.1 + p[a] * 0.9 + p[a + 1] * 0.7 + this.i) + 2.2 * Math.sin(t * 2.7 + p[a] * 2.1 - p[a + 1] * 1.3));
        let wx = wd.x * g, wy = 0.6 * Math.sin(t * 1.9 + p[a + 1] * 2), wz = wd.y * g * 0.5;
        const cw = v[3] * p[a] + v[7] * p[a + 1] + v[11] * p[a + 2] + v[15];
        if (cw > 0.3) {
          const sx = (v[0] * p[a] + v[4] * p[a + 1] + v[8] * p[a + 2] + v[12]) / cw, sy = (v[1] * p[a] + v[5] * p[a + 1] + v[9] * p[a + 2] + v[13]) / cw;
          if (sx > -1 && sx < 1 && sy > -1 && sy < 1) { wind.sample(sx * 0.5 + 0.5, sy * 0.5 + 0.5, this.out); const k = 26; wx += (e[0] * this.out[0] + e[4] * this.out[1]) * k; wy += (e[1] * this.out[0] + e[5] * this.out[1]) * k; wz += (e[2] * this.out[0] + e[6] * this.out[1]) * k - (Math.abs(this.out[0]) + Math.abs(this.out[1])) * 9; }
          if (s === 0 && ptr.on > 0) { const dx = (sx - ptr.x) * asp, dy = sy - ptr.y, d = dx * dx + dy * dy; if (d < this.near) { this.near = d; this.nearI = i; this.nearW = cw; } if (this.grab < 0 && d < 0.05) { const f = Math.exp(-d / 0.012) * 46 * ptr.on; wx -= e[8] * f; wy -= e[9] * f; wz -= e[10] * f; } }
        }
        const N = this.nrm, dn = wx * N[a] + wy * N[a + 1] + wz * N[a + 2]; fx += N[a] * dn + wx * 0.12; fy += N[a + 1] * dn + wy * 0.12; fz += N[a + 2] * dn + wz * 0.12;
        if (this.torn > 0) { fx += wd.x * 9 * gust; fy += 5.5; fz += 3; }
        const dr = 0.985; for (let k = 0; k < 3; k++) { const x = p[a + k], f = k === 0 ? fx : k === 1 ? fy : fz; const nx = x + (x - q[a + k]) * dr + f * h * h; q[a + k] = x; p[a + k] = nx; }
      }
      for (let x = 0; x < NX; x++) if (pinned[x]) { const a = x * 3, u = (x / (NX - 1) - 0.5) * W; p[a] = c.x + ax.x * u; p[a + 1] = c.y + ax.y * u; p[a + 2] = c.z + ax.z * u; }
      if (this.grab >= 0) { const a = this.grab * 3; p[a] += (hit.x - p[a]) * 0.6; p[a + 1] += (hit.y - p[a + 1]) * 0.6; p[a + 2] += (hit.z - p[a + 2]) * 0.6; }
      for (let it = 0; it < 5; it++) {
        for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
          const a = (y * NX + x) * 3;
          if (x < NX - 1) this.link(a, a + 3, rx, y === 0 && pinned[x], y === 0 && pinned[x + 1], 1);
          if (y < NY - 1) this.link(a, a + NX * 3, ry, y === 0 && pinned[x], false, 1);
          if (x < NX - 1 && y < NY - 1) { this.link(a, a + NX * 3 + 3, Math.hypot(rx, ry), y === 0 && pinned[x], false, 0.35); this.link(a + 3, a + NX * 3, Math.hypot(rx, ry), y === 0 && pinned[x + 1], false, 0.35); }
        }
      }
      // pull hard enough and the stitches along the bar give way one by one
      if (this.grab >= 0) { const gx = this.grab % NX, gy = Math.floor(this.grab / NX); for (let x = 0; x < NX; x++) if (pinned[x]) { const a = x * 3, rest = Math.hypot((gx - x) * rx, gy * ry) + 0.25, r = Math.hypot(hit.x - p[a], hit.y - p[a + 1], hit.z - p[a + 2]) / rest; this.dmg[x] = Math.max(0, this.dmg[x] + (r - 1.32) * h * 5); if (this.dmg[x] > 0.55) { pinned[x] = 0; this.onRip?.(p[a], p[a + 1], p[a + 2]); } } }
      if (U.uGround.value > 0.3 && this.torn) for (let i = 0; i < n; i++) { const a = i * 3, y = groundH(p[a], p[a + 2]) + 0.1; if (p[a + 1] < y) { p[a + 1] = y; q[a] = p[a]; q[a + 2] = p[a + 2]; } }
    }
    let left = 0; for (let x = 0; x < NX; x++) left += pinned[x]; if (left <= 3 && !this.torn) { pinned.fill(0); this.torn = 0.001; }
    if (this.torn) { this.torn += dt; if (this.torn > 5.5 && this.grab < 0) { this.reset(); this.burn = 1; } }
    if (this.burn > 0 && !this.torn) this.burn = Math.max(0, this.burn - dt * 0.55);
    this.warm *= Math.exp(-dt * 0.7); this.u.uBurn.value = this.burn; this.u.uWarm.value = this.warm;
    this.normals(); this.write();
  }

  link(a, b, rest, fa, fb, k) {
    const p = this.p, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, f = ((d - rest) / d) * k; if (k < 1 && f < 0) return;
    const wa = fa ? 0 : fb ? 1 : 0.5, wb = fb ? 0 : fa ? 1 : 0.5; p[a] += dx * f * wa; p[a + 1] += dy * f * wa; p[a + 2] += dz * f * wa; p[b] -= dx * f * wb; p[b + 1] -= dy * f * wb; p[b + 2] -= dz * f * wb;
  }
  normals() {
    const { p, nrm } = this;
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const a = this.idx(x, y), l = this.idx(Math.max(0, x - 1), y), r = this.idx(Math.min(NX - 1, x + 1), y), u = this.idx(x, Math.max(0, y - 1)), d = this.idx(x, Math.min(NY - 1, y + 1));
      const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]; let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const k = 1 / (Math.hypot(nx, ny, nz) + 1e-6); nrm[a] = nx * k; nrm[a + 1] = ny * k; nrm[a + 2] = nz * k;
    }
  }
  write() { const { p, data } = this; for (let i = 0, n = NX * NY; i < n; i++) { data[i * 4] = p[i * 3]; data[i * 4 + 1] = p[i * 3 + 1]; data[i * 4 + 2] = p[i * 3 + 2]; } this.tex.needsUpdate = true; }
}
