// The 3D stage: layers that read the analyser + params each frame.
// All motion is accumulated from dt, so the same song + settings always renders the same video.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { RGBShiftShader } from 'three/addons/shaders/RGBShiftShader.js';
import { SPEC_BINS, F_MIN, F_MAX, gridPulse } from './audio.js?v=16';
import { applyMaster, GRID_MULT, COPIES, copyView, TYPE_PRE } from './params.js?v=16';
import { SideLayer } from './side.js?v=16';

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const ToneShader = {
  uniforms: { tDiffuse: { value: null }, uExposure: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uExposure; varying vec2 vUv;
    vec3 RRTAndODTFit(vec3 v){ vec3 a=v*(v+0.0245786)-0.000090537; vec3 b=v*(0.983729*v+0.4329510)+0.238081; return a/b; }
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb*uExposure/0.6;
      const mat3 I=mat3(vec3(0.59719,0.07600,0.02840),vec3(0.35458,0.90834,0.13383),vec3(0.04823,0.01566,0.83777));
      const mat3 O=mat3(vec3(1.60475,-0.10208,-0.00327),vec3(-0.53108,1.10813,-0.07276),vec3(-0.07367,-0.00605,1.07602));
      c=clamp(O*RRTAndODTFit(I*c),0.0,1.0);
      gl_FragColor=vec4(c,1.0);
    }`,
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uHue: { value: 0 }, uSat: { value: 1 }, uVig: { value: 0.5 },
    uFlash: { value: 0 }, uInvert: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uHue,uSat,uVig,uFlash,uInvert; varying vec2 vUv;
    vec3 hueRot(vec3 c,float a){ const vec3 k=vec3(0.57735); float ca=cos(a); return c*ca+cross(k,c)*sin(a)+k*dot(k,c)*(1.0-ca); }
    void main(){
      vec3 col=texture2D(tDiffuse,vUv).rgb;
      col=hueRot(col,uHue);
      float l=dot(col,vec3(0.2126,0.7152,0.0722));
      col=max(mix(vec3(l),col,uSat),0.0);
      float d=distance(vUv,vec2(0.5));
      col*=mix(1.0,smoothstep(0.85,0.2,d),uVig);
      col=mix(col,1.0-col,uInvert);
      col+=vec3(uFlash);
      gl_FragColor=vec4(col,1.0);
    }`,
};

const col3 = (hex, out = new THREE.Color()) => out.set(hex);
const deg = Math.PI / 180;

// one point per distinct vertex (meshes repeat vertices, which would stack up as hot spots in points mode)
// paint: every geometry carries an aPaint colour (rgb + amount) per vertex
function ensurePaint(geo) {
  const n = geo.attributes.position ? geo.attributes.position.count : 0;
  if (!geo.attributes.aPaint || geo.attributes.aPaint.count !== n) geo.setAttribute('aPaint', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  return geo.attributes.aPaint;
}
const qkey = (x, y, z) => `${Math.round(x * 1e3)},${Math.round(y * 1e3)},${Math.round(z * 1e3)}`;
function posKeys(geo) {
  const pos = geo.attributes.position, k = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) k[i] = qkey(pos.getX(i), pos.getY(i), pos.getZ(i));
  return k;
}

function uniquePoints(g, max) {
  const pos = g.attributes.position, nor = g.attributes.normal;
  const seen = new Set(), P = [], N = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x * 1e3)},${Math.round(y * 1e3)},${Math.round(z * 1e3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    P.push(x, y, z); N.push(nor.getX(i), nor.getY(i), nor.getZ(i));
  }
  const n = P.length / 3, stride = Math.max(1, Math.ceil(n / max));
  const pp = [], nn = [];
  for (let i = 0; i < n; i += stride) { pp.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nn.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  return out;
}

// ---------------- Core shape ----------------
class CoreLayer {
  constructor(specTex) {
    this.group = new THREE.Group();
    this.uniforms = {
      uSpec: { value: specTex }, uFlow: { value: 0 }, uAmount: { value: 1 }, uNoise: { value: 2 },
      uDrive: { value: 0 }, uSpecMix: { value: 0.5 }, uBeat: { value: 0 }, uPointSize: { value: 2 },
      uColA: { value: new THREE.Color() }, uColB: { value: new THREE.Color() }, uGlow: { value: 1 }, uIsPoints: { value: 0 }, uPx: { value: 1000 },
    };
    const vs = NOISE + `
      uniform sampler2D uSpec; uniform float uFlow,uAmount,uNoise,uDrive,uSpecMix,uBeat,uPointSize,uPx;
      attribute vec4 aPaint; varying vec4 vPaint;
      varying float vDisp; varying vec3 vN; varying vec3 vV;
      void main(){
        vPaint=aPaint;
        vec3 p=position; vec3 n=normalize(normal);
        float lat=acos(clamp(normalize(p).y,-1.0,1.0))/3.14159265;
        float sv=texture2D(uSpec,vec2(clamp(1.0-abs(lat*2.0-1.0),0.01,0.99),0.5)).r;
        float nz=snoise(p*uNoise+vec3(0.0,uFlow,uFlow*0.5))*0.5+0.5;
        float d=uAmount*(mix(nz*(0.25+uDrive*1.5),sv*1.6,uSpecMix))+uBeat*0.25*uAmount;
        vDisp=d;
        vec4 mv=modelViewMatrix*vec4(p+n*d*0.5,1.0);
        vN=normalize(normalMatrix*n); vV=normalize(-mv.xyz);
        gl_PointSize=min(uPx*0.04,uPointSize*uPx*0.012/max(0.1,-mv.z));
        gl_Position=projectionMatrix*mv;
      }`;
    const fs = `
      uniform vec3 uColA,uColB; uniform float uGlow,uIsPoints;
      varying float vDisp; varying vec3 vN; varying vec3 vV; varying vec4 vPaint;
      void main(){
        if(uIsPoints>0.5){ vec2 c=gl_PointCoord-0.5; if(dot(c,c)>0.25) discard; }
        float fres=pow(1.0-abs(dot(vN,vV)),2.0);
        vec3 col=mix(uColA,uColB,clamp(vDisp*0.9,0.0,1.0));
        col+=uColB*fres*uGlow;
        col=mix(col,vPaint.rgb*(1.0+fres*uGlow*0.6),vPaint.a);
        if(uIsPoints>0.5) col*=0.55;
        gl_FragColor=vec4(col,1.0);
      }`;
    this.solidMat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vs, fragmentShader: fs });
    this.wireMat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vs, fragmentShader: fs, wireframe: true });
    this.pointsUniforms = { ...this.uniforms, uIsPoints: { value: 1 } };
    this.pointMat = new THREE.ShaderMaterial({
      uniforms: this.pointsUniforms, vertexShader: vs, fragmentShader: fs,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.shape = null;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.solidMat);
    this.points = new THREE.Points(new THREE.BufferGeometry(), this.pointMat);
    this.group.add(this.mesh, this.points);
    this.reset();
  }
  reset() { this.flow = 0; this.group.rotation.set(0, 0, 0); }
  setShape(s) {
    if (s === this.shape) return;
    this.shape = s;
    let g;
    switch (s) {
      case 'torus': g = new THREE.TorusGeometry(0.9, 0.38, 96, 256); break;
      case 'knot': g = new THREE.TorusKnotGeometry(0.75, 0.24, 420, 48); break;
      case 'cube': g = new THREE.BoxGeometry(1.4, 1.4, 1.4, 28, 28, 28); break;
      case 'crystal': g = new THREE.IcosahedronGeometry(1, 2); break;
      default: g = new THREE.IcosahedronGeometry(1, 48);
    }
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.points.geometry.dispose();
    this.points.geometry = uniquePoints(g, 14000);
    for (const gg of [this.mesh.geometry, this.points.geometry]) { ensurePaint(gg); gg.userData.pkeys = posKeys(gg); }
  }
  update(dt, a, p, beat) {
    this.group.visible = p.coreOn;
    if (!p.coreOn) return;
    this.setShape(p.coreShape);
    const drive = a.drive(p.coreDrive);
    this.flow += dt * p.coreFlow * (0.5 + drive);
    const u = this.uniforms;
    u.uFlow.value = this.flow;
    u.uAmount.value = p.coreSpikes;
    u.uNoise.value = p.coreNoise;
    u.uDrive.value = drive;
    u.uSpecMix.value = p.coreSpec;
    u.uBeat.value = beat * p.coreBeat * 4;
    u.uPointSize.value = p.corePoint;
    col3(p.coreColA, u.uColA.value);
    col3(p.coreColB, u.uColB.value).multiplyScalar(1);
    u.uGlow.value = p.coreGlow;
    this.mesh.visible = p.coreMode !== 'points';
    this.mesh.material = p.coreMode === 'wire' ? this.wireMat : this.solidMat;
    this.points.visible = p.coreMode === 'points';
    this.group.rotation.y += dt * p.coreSpin * (1 + drive);
    this.group.rotation.x += dt * p.coreSpin * 0.35;
    const s = p.coreSize * (1 + beat * p.coreBeat * 0.4);
    this.group.scale.setScalar(s);
  }
}

// ---------------- Spectrum bars ----------------
const MAX_BARS = 256;
class BarsLayer {
  constructor() {
    this.group = new THREE.Group();
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const sph = new THREE.SphereGeometry(0.5, 16, 12);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.boxes = new THREE.InstancedMesh(box, mat, MAX_BARS);
    this.orbs = new THREE.InstancedMesh(sph, mat, MAX_BARS);
    for (const m of [this.boxes, this.orbs]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, new THREE.Color());
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3();
    this.pos = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.ca = new THREE.Color(); this.cb = new THREE.Color(); this.c = new THREE.Color();
    this.reset();
  }
  reset() { this.spin = 0; }
  shapePos(k, u, R, out, rad) {
    // 0 line, 1 ring, 2 spiral, 3 helix ; rad = outward unit vector
    const a = u * Math.PI * 2;
    switch (k) {
      case 0: out.set((u - 0.5) * R * 3, 0, 0); rad.set(0, 0, 1); break;
      case 1: out.set(Math.sin(a) * R, 0, Math.cos(a) * R); rad.set(Math.sin(a), 0, Math.cos(a)); break;
      case 2: {
        const b = u * Math.PI * 6, r = R * (0.25 + u);
        out.set(Math.sin(b) * r, 0, Math.cos(b) * r); rad.set(Math.sin(b), 0, Math.cos(b)); break;
      }
      default: {
        const b = u * Math.PI * 6;
        out.set(Math.sin(b) * R * 0.6, (u - 0.5) * R * 2.2, Math.cos(b) * R * 0.6); rad.set(Math.sin(b), 0, Math.cos(b));
      }
    }
  }
  update(dt, a, p, beat) {
    this.group.visible = p.barsOn;
    if (!p.barsOn) return;
    const n = Math.round(p.barsCount);
    const orbs = p.barsStyle === 'sphere';
    const mesh = orbs ? this.orbs : this.boxes;
    this.orbs.visible = orbs; this.boxes.visible = !orbs;
    mesh.count = n;
    const lo = p.barsZoom ? Math.max(F_MIN, Math.min(p.focusLo, p.focusHi)) : F_MIN;
    const hi = p.barsZoom ? Math.min(F_MAX, Math.max(p.focusLo, p.focusHi)) : F_MAX;
    const morph = p.barsMorph, k0 = Math.floor(Math.min(morph, 2.999)), fr = morph - k0;
    const R = p.barsRadius;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), rA = new THREE.Vector3(), rB = new THREE.Vector3();
    col3(p.barsColA, this.ca); col3(p.barsColB, this.cb);
    const spacing = (R * Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0;
      const uu = p.barsMirror && !orbs ? u : u;
      const v = a.sample(uu, lo, hi);
      this.shapePos(k0, u, R, A, rA);
      this.shapePos(k0 + 1, u, R, B, rB);
      this.pos.copy(A).lerp(B, fr);
      const rad = rA.lerp(rB, fr).normalize();
      this.dir.copy(this.up).lerp(rad, p.barsOut).normalize();
      this.q.setFromUnitVectors(this.up, this.dir);
      const h = 0.02 + v * p.barsHeight;
      const w = Math.max(0.01, spacing * p.barsWidth);
      if (orbs) {
        const sz = w * (0.6 + v * 2.5);
        this.pos.addScaledVector(this.dir, v * p.barsHeight);
        this.s.set(sz, sz, sz);
      } else {
        if (p.barsMirror) this.pos.addScaledVector(this.dir, -h / 2);
        this.s.set(w, h, w);
      }
      this.m.compose(this.pos, this.q, this.s);
      mesh.setMatrixAt(i, this.m);
      this.c.copy(this.ca).lerp(this.cb, u).multiplyScalar(0.25 + v * p.barsGlow * 1.2 + beat * 0.2);
      mesh.setColorAt(i, this.c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    this.spin += dt * p.barsSpin;
    this.group.rotation.set(p.barsTilt * deg, this.spin, 0);
    this.group.position.y = p.barsY;
  }
}

// ---------------- Tunnel ----------------
const TUN_MAX = 96, TUN_PTS = 128;
class TunnelLayer {
  constructor() {
    this.group = new THREE.Group();
    const segs = TUN_MAX * TUN_PTS;
    this.lineGeo = new THREE.BufferGeometry();
    this.linePos = new Float32Array(segs * 2 * 3);
    this.lineCol = new Float32Array(segs * 2 * 3);
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3).setUsage(THREE.DynamicDrawUsage));
    this.lineGeo.setAttribute('color', new THREE.BufferAttribute(this.lineCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(this.lineGeo, new THREE.LineBasicMaterial({ vertexColors: true }));
    this.dotGeo = new THREE.BufferGeometry();
    this.dotPos = new Float32Array(segs * 3);
    this.dotCol = new Float32Array(segs * 3);
    this.dotGeo.setAttribute('position', new THREE.BufferAttribute(this.dotPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.dotGeo.setAttribute('color', new THREE.BufferAttribute(this.dotCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.dots = new THREE.Points(this.dotGeo, new THREE.PointsMaterial({ vertexColors: true, size: 0.08, sizeAttenuation: true }));
    this.lines.frustumCulled = this.dots.frustumCulled = false;
    this.group.add(this.lines, this.dots);
    this.hist = Array.from({ length: TUN_MAX }, () => new Float32Array(TUN_PTS));
    this.energy = new Float32Array(TUN_MAX);
    this.ca = new THREE.Color(); this.cb = new THREE.Color(); this.c = new THREE.Color();
    this.reset();
  }
  reset() {
    this.offset = 0; this.spin = 0; this.lastSlot = -1;
    for (const h of this.hist) h.fill(0);
    this.energy.fill(0);
  }
  update(dt, a, p, beat, camZ) {
    this.group.visible = p.tunOn;
    if (!p.tunOn) return;
    const rings = Math.round(p.tunRings), sides = Math.round(p.tunSides);
    const drive = a.drive(p.tunDrive);
    const depth = p.tunDepth;
    this.offset += (dt * p.tunSpeed * (1 + drive * p.tunBoost)) / depth;
    this.spin += dt * p.tunSpin;
    // each ring index i has a phase; when a ring wraps back to the far end it grabs the current spectrum
    const near = camZ + 2;
    let vi = 0, di = 0;
    col3(p.tunColA, this.ca); col3(p.tunColB, this.cb);
    const poly = (th) => {
      if (sides >= 48) return 1;
      const seg = (Math.PI * 2) / sides;
      const m = ((th % seg) + seg) % seg;
      return Math.cos(Math.PI / sides) / Math.cos(m - Math.PI / sides);
    };
    for (let i = 0; i < rings; i++) {
      const ph = (i / rings + this.offset) % 1; // 0 far, 1 near
      const cycle = Math.floor(i / rings + this.offset);
      const h = this.hist[i];
      if (h._cycle !== cycle) {
        h._cycle = cycle;
        for (let j = 0; j < TUN_PTS; j++) {
          const th = j / TUN_PTS;
          h[j] = a.sample(1 - Math.abs(th * 2 - 1));
        }
        this.energy[i] = drive;
      }
      const z = near - (1 - ph) * depth;
      const fade = Math.min(1, ph * 4) * Math.min(1, (1 - ph) * 8);
      const rot = this.spin + i * p.tunTwist * 6.283;
      const bright = (0.2 + this.energy[i] * p.tunGlow) * fade;
      this.c.copy(this.cb).lerp(this.ca, ph).multiplyScalar(bright);
      let px = 0, py = 0, fx = 0, fy = 0;
      for (let j = 0; j <= TUN_PTS; j++) {
        const jj = j % TUN_PTS;
        const th = (jj / TUN_PTS) * Math.PI * 2;
        const r = p.tunRadius * poly(th) * (1 + h[jj] * p.tunAmp);
        const x = Math.cos(th + rot) * r, y = Math.sin(th + rot) * r;
        if (j > 0) {
          const o = vi * 3;
          this.linePos[o] = px; this.linePos[o + 1] = py; this.linePos[o + 2] = z;
          this.linePos[o + 3] = x; this.linePos[o + 4] = y; this.linePos[o + 5] = z;
          for (let q = 0; q < 6; q += 3) {
            this.lineCol[o + q] = this.c.r; this.lineCol[o + q + 1] = this.c.g; this.lineCol[o + q + 2] = this.c.b;
          }
          vi += 2;
        } else { fx = x; fy = y; }
        if (j < TUN_PTS) {
          const o = di * 3;
          this.dotPos[o] = x; this.dotPos[o + 1] = y; this.dotPos[o + 2] = z;
          this.dotCol[o] = this.c.r; this.dotCol[o + 1] = this.c.g; this.dotCol[o + 2] = this.c.b;
          di++;
        }
        px = x; py = y;
      }
    }
    const dots = p.tunStyle === 'dots';
    this.lines.visible = !dots; this.dots.visible = dots;
    this.lineGeo.setDrawRange(0, vi);
    this.dotGeo.setDrawRange(0, di);
    this.lineGeo.attributes.position.needsUpdate = this.lineGeo.attributes.color.needsUpdate = true;
    this.dotGeo.attributes.position.needsUpdate = this.dotGeo.attributes.color.needsUpdate = true;
  }
}

// ---------------- Particles ----------------
const PART_MAX = 40000;
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
class ParticleLayer {
  constructor() {
    this.geo = new THREE.BufferGeometry();
    this.base = new Float32Array(PART_MAX * 3);
    this.rand = new Float32Array(PART_MAX);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.base, 3));
    this.geo.setAttribute('aRand', new THREE.BufferAttribute(this.rand, 1));
    ensurePaint(this.geo);
    this.uniforms = {
      uPhase: { value: 0 }, uWobble: { value: 0 }, uBurst: { value: 0 }, uSize: { value: 2 }, uHigh: { value: 0 },
      uColA: { value: new THREE.Color() }, uColB: { value: new THREE.Color() }, uGlow: { value: 1 }, uPx: { value: 1000 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uPhase,uWobble,uBurst,uSize,uHigh,uPx; attribute float aRand; attribute vec4 aPaint; varying float vR; varying vec4 vPaint;
        void main(){
          vPaint=aPaint;
          vec3 p=position; float r=length(p.xz)+0.5;
          float ang=uPhase*(0.4+2.0/r);
          float s=sin(ang),c=cos(ang); p.xz=mat2(c,-s,s,c)*p.xz;
          p*=1.0+uBurst*(0.4+aRand);
          p+=0.12*vec3(sin(uWobble+aRand*50.0),cos(uWobble*1.1+aRand*31.0),sin(uWobble*0.9+aRand*17.0));
          vec4 mv=modelViewMatrix*vec4(p,1.0);
          gl_PointSize=min(uPx*0.03,uSize*(0.4+aRand)*(1.0+uHigh*1.5)*uPx*0.01/max(0.1,-mv.z));
          vR=aRand; gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform vec3 uColA,uColB; uniform float uGlow,uHigh; varying float vR; varying vec4 vPaint;
        void main(){
          float d=length(gl_PointCoord-0.5); if(d>0.5) discard;
          float a=smoothstep(0.5,0.0,d);
          vec3 col=mix(mix(uColA,uColB,vR),vPaint.rgb,vPaint.a)*(0.15+uGlow*(0.25+uHigh*0.8));
          gl_FragColor=vec4(col*a,a);
        }`,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.group = this.points;
    this.shape = null; this.spread = null;
    this.reset();
  }
  reset() { this.phase = 0; this.wobble = 0; this.burst = 0; }
  build(shape, spread) {
    this.shape = shape; this.spread = spread;
    const rnd = mulberry(1234);
    const b = this.base;
    for (let i = 0; i < PART_MAX; i++) {
      let x, y, z;
      const u = rnd(), v = rnd(), w = rnd();
      const th = u * Math.PI * 2, phi = Math.acos(2 * v - 1);
      switch (shape) {
        case 'sphere': {
          const r = Math.cbrt(w) * spread;
          x = Math.sin(phi) * Math.cos(th) * r; y = Math.cos(phi) * r; z = Math.sin(phi) * Math.sin(th) * r; break;
        }
        case 'galaxy': {
          const arm = Math.floor(w * 3), r = Math.pow(v, 0.7) * spread;
          const a = r * 0.55 + (arm * Math.PI * 2) / 3 + (rnd() - 0.5) * 0.6;
          x = Math.cos(a) * r; z = Math.sin(a) * r; y = (rnd() - 0.5) * spread * 0.08 * (1.2 - v); break;
        }
        case 'cube':
          x = (u - 0.5) * spread * 1.6; y = (v - 0.5) * spread * 1.6; z = (w - 0.5) * spread * 1.6; break;
        case 'ring': {
          const r = spread * (0.85 + rnd() * 0.3);
          x = Math.cos(th) * r; z = Math.sin(th) * r; y = (v - 0.5) * spread * 0.1; break;
        }
        default: { // shell
          const r = spread * (0.92 + w * 0.16);
          x = Math.sin(phi) * Math.cos(th) * r; y = Math.cos(phi) * r; z = Math.sin(phi) * Math.sin(th) * r;
        }
      }
      b[i * 3] = x; b[i * 3 + 1] = y; b[i * 3 + 2] = z;
      this.rand[i] = rnd();
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aRand.needsUpdate = true;
    this.geo.computeBoundingSphere();
  }
  update(dt, a, p, beat) {
    this.points.visible = p.partOn;
    if (!p.partOn) return;
    if (p.partShape !== this.shape || p.partSpread !== this.spread) this.build(p.partShape, p.partSpread);
    this.geo.setDrawRange(0, Math.round(p.partCount));
    const drive = a.drive(p.partDrive);
    this.phase += dt * p.partSwirl * (1 + drive);
    this.wobble += dt * (0.6 + drive * 2);
    const target = beat * p.partExplode;
    this.burst += (target - this.burst) * (1 - Math.exp(-dt * (target > this.burst ? 30 : 4)));
    const u = this.uniforms;
    u.uPhase.value = this.phase; u.uWobble.value = this.wobble; u.uBurst.value = this.burst;
    u.uSize.value = p.partSize; u.uHigh.value = drive; u.uGlow.value = p.partGlow * Math.min(1, Math.sqrt(9000 / p.partCount));
    col3(p.partColA, u.uColA.value); col3(p.partColB, u.uColB.value);
  }
}

// ---------------- Terrain ----------------
const TER_MAX_R = 96, TER_C = 96;
class TerrainLayer {
  constructor() {
    this.group = new THREE.Group();
    this.hist = Array.from({ length: TER_MAX_R + 1 }, () => new Float32Array(TER_C));
    const maxV = (TER_MAX_R + 1) * (TER_C - 1) * 2 + TER_C * TER_MAX_R * 2;
    this.pos = new Float32Array(maxV * 3); this.col = new Float32Array(maxV * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true }));
    this.dGeo = new THREE.BufferGeometry();
    this.dPos = new Float32Array((TER_MAX_R + 1) * TER_C * 3); this.dCol = new Float32Array((TER_MAX_R + 1) * TER_C * 3);
    this.dGeo.setAttribute('position', new THREE.BufferAttribute(this.dPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.dGeo.setAttribute('color', new THREE.BufferAttribute(this.dCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.dots = new THREE.Points(this.dGeo, new THREE.PointsMaterial({ vertexColors: true, size: 0.07 }));
    this.lines.frustumCulled = this.dots.frustumCulled = false;
    this.group.add(this.lines, this.dots);
    this.ca = new THREE.Color(); this.cb = new THREE.Color(); this.c = new THREE.Color();
    this.reset();
  }
  reset() { this.acc = 0; this.spin = 0; for (const h of this.hist) h.fill(0); }
  update(dt, a, p, beat, orbit = 0) {
    this.group.visible = p.terOn;
    if (!p.terOn) return;
    // the camera orbit no longer drags the terrain round: it turns only with its own Spin
    this.spin += dt * (p.terSpin || 0);
    this.group.rotation.y = (p.terFollow === false ? 0 : orbit) + this.spin;
    const rows = Math.round(p.terRows);
    this.acc += dt * p.terRate;
    while (this.acc >= 1) {
      this.acc -= 1;
      const last = this.hist.pop();
      for (let j = 0; j < TER_C; j++) {
        const u = Math.abs(j / (TER_C - 1) * 2 - 1); // low freqs in the middle, highs at the edges
        last[j] = a.sample(u);
      }
      this.hist.unshift(last);
    }
    // the newest row is drawn live so the front edge moves every frame
    const live = this.hist[0];
    col3(p.terColA, this.ca); col3(p.terColB, this.cb);
    const W = p.terWidth, D = p.terDepth, H = p.terHeight;
    const rowGap = D / rows;
    const P = (r, j, out) => {
      const z = 2 - (r + this.acc) * rowGap;
      out[0] = (j / (TER_C - 1) - 0.5) * W;
      out[1] = this.hist[r][j] * H;
      out[2] = z;
      return out;
    };
    const A = [0, 0, 0], B = [0, 0, 0];
    let v = 0, d = 0;
    const put = (pt, h, fade) => {
      this.c.copy(this.ca).lerp(this.cb, Math.min(1, h * 1.3)).multiplyScalar((0.25 + h * p.terGlow) * fade);
      const o = v * 3;
      this.pos[o] = pt[0]; this.pos[o + 1] = pt[1]; this.pos[o + 2] = pt[2];
      this.col[o] = this.c.r; this.col[o + 1] = this.c.g; this.col[o + 2] = this.c.b;
      v++;
    };
    const grid = p.terStyle === 'grid';
    for (let r = 0; r < rows; r++) {
      const fade = Math.min(1, (rows - r - this.acc) / 6) * Math.min(1, (r + 1 - this.acc + 0.5));
      for (let j = 0; j < TER_C; j++) {
        P(r, j, A);
        const o = d * 3;
        this.dPos[o] = A[0]; this.dPos[o + 1] = A[1]; this.dPos[o + 2] = A[2];
        this.c.copy(this.ca).lerp(this.cb, Math.min(1, this.hist[r][j] * 1.3)).multiplyScalar((0.25 + this.hist[r][j] * p.terGlow) * fade);
        this.dCol[o] = this.c.r; this.dCol[o + 1] = this.c.g; this.dCol[o + 2] = this.c.b;
        d++;
        if (j < TER_C - 1) {
          P(r, j + 1, B);
          put(A, this.hist[r][j], fade); put(B, this.hist[r][j + 1], fade);
        }
        if (grid && r < rows - 1) {
          P(r + 1, j, B);
          put(A, this.hist[r][j], fade); put(B, this.hist[r + 1][j], fade);
        }
      }
    }
    void live;
    const dots = p.terStyle === 'dots';
    this.lines.visible = !dots; this.dots.visible = dots;
    this.geo.setDrawRange(0, v); this.dGeo.setDrawRange(0, d);
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
    this.dGeo.attributes.position.needsUpdate = this.dGeo.attributes.color.needsUpdate = true;
    this.group.position.y = p.terY;
  }
}

// ---------------- Waveform ----------------
class ScopeLayer {
  constructor() {
    this.N = 512;
    this.pos = new Float32Array((this.N + 1) * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.LineBasicMaterial({ color: 0xffffff });
    this.line = new THREE.Line(this.geo, this.mat);
    this.line.frustumCulled = false;
    this.group = new THREE.Group();
    this.group.add(this.line);
    this.reset();
  }
  reset() { this.spin = 0; }
  update(dt, a, p, beat) {
    this.group.visible = p.scopeOn;
    if (!p.scopeOn) return;
    const w = a.wave, N = this.N, R = p.scopeRadius, ring = p.scopeShape === 'ring';
    for (let i = 0; i <= N; i++) {
      const s = w[i % N] * p.scopeAmp * (ring ? 1 : 1.5);
      const o = i * 3;
      if (ring) {
        const th = (i / N) * Math.PI * 2;
        const r = R + s;
        this.pos[o] = Math.cos(th) * r; this.pos[o + 1] = Math.sin(th) * r; this.pos[o + 2] = 0;
      } else {
        this.pos[o] = (i / N - 0.5) * R * 2; this.pos[o + 1] = s; this.pos[o + 2] = 0;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.setDrawRange(0, ring ? N + 1 : N);
    this.mat.color.set(p.scopeCol).multiplyScalar(0.4 + p.scopeGlow * (0.5 + beat * 0.5));
    this.spin += dt * p.scopeSpin;
    this.group.rotation.z = this.spin;
  }
}

// ---------------- Title (screen-locked) ----------------
const FONTS = {
  sans: '600 {s}px "Segoe UI", Inter, Helvetica, Arial, sans-serif',
  wide: '800 {s}px "Arial Black", "Segoe UI Black", Impact, sans-serif',
  serif: 'italic 600 {s}px Georgia, "Times New Roman", serif',
  mono: '700 {s}px "Consolas", "Courier New", monospace',
};
class ImageLayer {
  constructor(overlayScene, overlayCam, scene) {
    this.tex = null; this.src = ''; this.aspect = 1; this.spin = 0;
    this.uniforms = {
      uTex: { value: null }, uShape: { value: 1 }, uOpacity: { value: 1 }, uRing: { value: 1 },
      uRingCol: { value: new THREE.Color('#ff2bd6') }, uAspect: { value: 1 }, uBoost: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform sampler2D uTex; uniform float uShape,uOpacity,uRing,uAspect,uBoost; uniform vec3 uRingCol; varying vec2 vUv;
        float sdBox(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
        void main(){
          vec2 p=vUv*2.0-1.0;               // plane is 1.3x the picture so the ring has room
          vec2 ip=p*1.3;                    // picture space -1..1
          float d;
          if(uShape<0.5) d=length(ip)-1.0;
          else if(uShape<1.5) d=sdBox(ip,vec2(1.0),0.22);
          else d=sdBox(ip,vec2(min(1.0,uAspect),min(1.0,1.0/uAspect)),0.0);
          vec2 tuv=ip*0.5+0.5;
          if(uShape<1.5){ // cover-crop to a square
            if(uAspect>1.0) tuv.x=(tuv.x-0.5)/uAspect+0.5; else tuv.y=(tuv.y-0.5)*uAspect+0.5;
          } else {
            tuv=vec2((ip.x/min(1.0,uAspect))*0.5+0.5,(ip.y/min(1.0,1.0/uAspect))*0.5+0.5);
          }
          vec4 img=texture2D(uTex,clamp(tuv,0.0,1.0));
          float aa=fwidth(d)*1.5+0.002;
          float inside=1.0-smoothstep(-aa,aa,d);
          float ring=uRing*exp(-max(d,0.0)*14.0)*smoothstep(-0.02,0.0,d)*(0.6+0.4*uBoost);
          vec3 col=img.rgb*inside+uRingCol*ring*(1.0-inside);
          float a=max(inside*img.a,min(1.0,ring))*uOpacity;
          gl_FragColor=vec4(col,a);
        }`,
    });
    mat.extensions = { derivatives: true };
    this.front = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.front.renderOrder = 998; this.front.frustumCulled = false;
    overlayCam.add(this.front);
    const sceneMat = mat.clone();
    sceneMat.uniforms = this.uniforms;
    sceneMat.depthTest = false;
    this.inScene = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sceneMat);
    this.inScene.frustumCulled = false;
    this.inScene.renderOrder = 10;
    scene.add(this.inScene);
  }
  setSource(src) {
    if (src === this.src) return;
    this.src = src;
    if (this.tex) { this.tex.dispose(); this.tex = null; }
    this.uniforms.uTex.value = null;
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      if (this.src !== src) return;
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      this.tex = t; this.aspect = img.width / img.height;
      this.uniforms.uTex.value = t;
    };
    img.src = src;
  }
  update(dt, p, beat, cam, mainCam) {
    this.setSource(p.imgData);
    const show = p.imgOn && (p.imgStyle || 'flat') === 'flat' && !!this.uniforms.uTex.value;
    const u = this.uniforms;
    u.uShape.value = p.imgShape === 'circle' ? 0 : p.imgShape === 'square' ? 1 : 2;
    u.uOpacity.value = p.imgOpacity; u.uRing.value = p.imgRing; u.uAspect.value = this.aspect; u.uBoost.value = beat;
    u.uRingCol.value.set(p.imgRingCol);
    this.spin += dt * p.imgSpin;
    const scale = 1 + beat * p.imgPulse * 0.25;
    const inScene = p.imgPlace === 'scene';
    this.front.visible = show && !inScene;
    this.inScene.visible = show && inScene;
    if (!show) return;
    if (inScene) {
      const s = p.imgSize * 6 * 1.3 * scale;
      this.inScene.scale.set(s, s, 1);
      this.inScene.position.set(0, 0, 0);
      this.inScene.quaternion.copy(mainCam.quaternion);
      this.inScene.rotateZ(this.spin);
      return;
    }
    const dist = 5;
    const visH = 2 * Math.tan((cam.fov * deg) / 2) * dist, visW = visH * cam.aspect;
    const base = Math.min(visW, visH) * (p.imgPlace === 'corner' ? Math.min(p.imgSize, 0.5) * 0.45 : p.imgSize);
    const s = base * 1.3 * scale;
    this.front.scale.set(s, s, 1);
    this.front.rotation.set(0, 0, this.spin);
    let x = 0, y = 0;
    if (p.imgPlace === 'top') y = visH / 2 - base * 0.65;
    else if (p.imgPlace === 'bottom') y = -visH / 2 + base * 0.65;
    else if (p.imgPlace === 'corner') { x = visW / 2 - base * 0.7; y = visH / 2 - base * 0.7; }
    this.front.position.set(x + p.imgMX * 0.55, y + p.imgMY * 0.55, -dist);
  }
}

// The picture rebuilt as a 3D object: one point (or grid vertex) per pixel, pushed by the music.
class ImageObjectLayer {
  constructor(specTex) {
    this.group = new THREE.Group();
    this.key = ''; this.img = null; this.imgSrc = ''; this.spin = 0; this.flow = 0; this.burst = 0;
    this.uniforms = {
      uSpec: { value: specTex }, uDepth: { value: 0.6 }, uWave: { value: 1 }, uDir: { value: 0 }, uBurst: { value: 0 },
      uScatter: { value: 0 }, uTwist: { value: 0 }, uFlow: { value: 0 }, uPoint: { value: 2 }, uPx: { value: 1000 },
      uGlow: { value: 1 }, uDrive: { value: 0 }, uOpacity: { value: 1 }, uTex: { value: null }, uKey: { value: 0 }, uCell: { value: 0.01 }, uProj: { value: 1000 },
    };
    const common = `
      uniform sampler2D uSpec; uniform float uDepth,uWave,uDir,uBurst,uScatter,uTwist,uFlow,uPoint,uPx,uDrive,uCell,uProj;
      float specAt(vec2 g){ // g = picture position, -0.5..0.5
        float u = uDir < 0.5 ? g.x + 0.5 : uDir < 1.5 ? g.y + 0.5 : clamp(length(g) * 1.6, 0.0, 1.0);
        return texture2D(uSpec, vec2(clamp(u, 0.01, 0.99), 0.5)).r;
      }
      vec3 movePoint(vec3 p, float lum, float rnd){
        vec2 g = p.xy / vec2(max(0.0001, 1.0), 1.0);
        float s = specAt(vec2(p.x / max(1.0, 0.0001), p.y));
        p.z += (lum - 0.5) * uDepth + s * uWave * 0.6;
        float a = uTwist * p.y * 2.0; float ca = cos(a), sa = sin(a); p.xz = mat2(ca, -sa, sa, ca) * p.xz;
        vec3 dir = normalize(vec3(p.xy + 0.001, (rnd - 0.5) * 2.0));
        p += dir * (uBurst * (0.3 + rnd) * 0.5 + uScatter * rnd * (0.6 + 0.4 * sin(uFlow + rnd * 40.0)));
        return p;
      }`;
    this.pointMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: common + `
        attribute vec3 aCol; attribute float aLum; attribute float aRnd; attribute vec4 aPaint; varying vec3 vCol;
        void main(){
          vec3 p = movePoint(position, aLum, aRnd);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = max(1.0, uPoint * uCell * uProj / max(0.05, -mv.z));
          vCol = mix(aCol, aPaint.rgb, aPaint.a); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uGlow, uOpacity; varying vec3 vCol;
        void main(){ if (uOpacity < 0.999) { if (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > uOpacity) discard; }
          gl_FragColor = vec4(vCol * uGlow, 1.0); }`,
    });
    this.reliefMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, side: THREE.DoubleSide,
      vertexShader: common + `
        uniform sampler2D uTex; varying vec2 vUv; attribute vec4 aPaint; varying vec4 vPaint;
        void main(){
          vUv = uv; vPaint = aPaint;
          vec3 c = texture2D(uTex, uv).rgb; float lum = dot(c, vec3(0.299, 0.587, 0.114));
          vec3 p = movePoint(position, lum, fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D uTex; uniform float uGlow, uOpacity, uKey; varying vec2 vUv; varying vec4 vPaint;
        void main(){
          vec4 c = texture2D(uTex, vUv); float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
          if ((uKey > 0.5 && uKey < 1.5 && lum < 0.14) || (uKey > 1.5 && lum > 0.88)) discard;
          gl_FragColor = vec4(mix(c.rgb, vPaint.rgb, vPaint.a) * uGlow, uOpacity);
        }`,
    });
    this.points = new THREE.Points(new THREE.BufferGeometry(), this.pointMat);
    this.relief = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.reliefMat);
    ensurePaint(this.relief.geometry);
    this.points.frustumCulled = this.relief.frustumCulled = false;
    this.group.add(this.points, this.relief);
  }
  load(src) {
    if (src === this.imgSrc) return;
    this.imgSrc = src; this.img = null; this.key = '';
    if (!src) return;
    const img = new Image();
    img.onload = () => { if (this.imgSrc === src) { this.img = img; this.key = ''; } };
    img.src = src;
  }
  build(p) {
    const img = this.img;
    const aspect = img.width / img.height;
    const cols = Math.round(p.objDetail * Math.min(1, aspect)), rows = Math.round(p.objDetail * Math.min(1, 1 / aspect));
    const c = document.createElement('canvas'); c.width = cols; c.height = rows;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    const pos = [], col = [], lum = [], rnd = [], pix = [];
    const rand = mulberry(99);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
      const l = 0.299 * r + 0.587 * gg + 0.114 * b;
      const rr = rand();
      if (p.objKey === 'black' && l < 0.14) continue;
      if (p.objKey === 'white' && l > 0.88) continue;
      pos.push((x / (cols - 1) - 0.5) * aspect, 0.5 - y / (rows - 1), 0);
      // colours go linear for the renderer
      col.push(Math.pow(r, 2.2), Math.pow(gg, 2.2), Math.pow(b, 2.2));
      lum.push(l); rnd.push(rr); pix.push(y * cols + x);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aLum', new THREE.Float32BufferAttribute(lum, 1));
    geo.setAttribute('aRnd', new THREE.Float32BufferAttribute(rnd, 1));
    ensurePaint(geo); geo.userData.pkeys = pix;
    this.points.geometry.dispose(); this.points.geometry = geo;
    this.relief.geometry.dispose();
    this.relief.geometry = new THREE.PlaneGeometry(aspect, 1, cols - 1, rows - 1);
    ensurePaint(this.relief.geometry);
    this.paintId = (this.paintNs || 'img') + ':' + this.key;
    this.cellObj = aspect / (cols - 1);
    if (this.uniforms.uTex.value) this.uniforms.uTex.value.dispose();
    const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    this.uniforms.uTex.value = t;
  }
  update(dt, a, p, beat, px, cam) {
    const want = p.imgOn && (p.imgStyle === 'particles' || p.imgStyle === 'relief');
    this.group.visible = false;
    if (!want) return;
    this.load(p.imgData);
    if (!this.img) return;
    const key = [this.imgSrc.length, this.imgSrc.slice(-64), Math.round(p.objDetail), p.objKey].join('|');
    if (key !== this.key) { this.key = key; this.build(p); }
    this.group.visible = true;
    this.points.visible = p.imgStyle === 'particles';
    this.relief.visible = p.imgStyle === 'relief';
    const drive = a.drive(p.objDrive);
    const target = beat * p.objBurst;
    this.burst += (target - this.burst) * (1 - Math.exp(-dt * (target > this.burst ? 30 : 5)));
    this.flow += dt * (0.5 + drive * 2);
    const u = this.uniforms;
    u.uDepth.value = p.objDepth; u.uWave.value = p.objWave * (0.4 + drive);
    u.uDir.value = p.objWaveDir === 'x' ? 0 : p.objWaveDir === 'y' ? 1 : 2;
    u.uBurst.value = this.burst; u.uScatter.value = p.objScatter; u.uTwist.value = p.objTwist;
    u.uFlow.value = this.flow; u.uPoint.value = p.objPoint; u.uPx.value = px; u.uDrive.value = drive;
    u.uGlow.value = p.objGlow; u.uOpacity.value = p.imgOpacity;
    u.uKey.value = p.objKey === 'black' ? 1 : p.objKey === 'white' ? 2 : 0;
    u.uProj.value = px / (2 * Math.tan((cam.fov * deg) / 2));
    this.spin += dt * p.imgSpin;
    const s = p.imgSize * 6 * (1 + beat * p.imgPulse * 0.25);
    this.group.scale.set(s, s, s);
    if (p.objFace !== 'world') {
      // always squared up to the camera, so at rest it looks exactly like the picture
      this.group.quaternion.copy(cam.quaternion);
      this.group.rotateY(this.spin);
      this.group.rotateX(p.objTilt * deg);
    } else this.group.rotation.set(p.objTilt * deg, this.spin, 0);
    u.uCell.value = (this.cellObj || 0.01) * s;
  }
}

class TitleLayer {
  constructor(camera) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 2048; this.canvas.height = 512;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), this.mat);
    this.mesh.renderOrder = 999;
    this.mesh.frustumCulled = false;
    camera.add(this.mesh);
    this.key = '';
  }
  draw(p) {
    const key = [p.titleText, p.artistText, p.titleFont, p.titleCol].join('|');
    if (key === this.key) return;
    this.key = key;
    const g = this.canvas.getContext('2d');
    g.clearRect(0, 0, 2048, 512);
    g.fillStyle = p.titleCol;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 24;
    const font = FONTS[p.titleFont] || FONTS.sans;
    let s = 200;
    g.font = font.replace('{s}', s);
    const title = (p.titleText || '').toUpperCase();
    while (g.measureText(title).width > 1900 && s > 40) { s -= 8; g.font = font.replace('{s}', s); }
    g.fillText(title, 1024, p.artistText ? 210 : 256);
    if (p.artistText) {
      g.font = font.replace('{s}', 84);
      g.globalAlpha = 0.8;
      g.fillText(p.artistText, 1024, 400);
      g.globalAlpha = 1;
    }
    this.tex.needsUpdate = true;
  }
  update(dt, p, beat, camera) {
    this.mesh.visible = p.titleOn && (p.titleText || p.artistText);
    if (!this.mesh.visible) return;
    this.draw(p);
    const dist = 5;
    const visH = 2 * Math.tan((camera.fov * deg) / 2) * dist;
    const visW = visH * camera.aspect;
    const w = Math.min(visW * 0.8, visH * 1.6) * p.titleSize * (1 + beat * p.titlePulse * 0.15);
    this.mesh.scale.set(w / 4, w / 4, 1);
    const h = w / 4;
    const y = p.titlePos === 'top' ? visH / 2 - h * 0.7 : p.titlePos === 'center' ? 0 : -visH / 2 + h * 0.7;
    this.mesh.position.set(p.titleMX, y + p.titleMY, -dist);
    this.mat.opacity = p.titleOpacity;
  }
}

// ---------------- picture pass ----------------
// The picture is drawn after tone mapping so its colours stay exact. To let it sit inside the bars ring,
// the bars and the core first write their depth (no colour), so the parts of them in front of the picture cover it.
class ObjPass extends Pass {
  constructor(stage) {
    super();
    this.stage = stage;
    this.needsSwap = false;
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  }
  render(renderer, writeBuffer, readBuffer) {
    const st = this.stage, cam = st.camera;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    if (st.ringDepth) {
      const sc = st.scene, bg = sc.background, fog = sc.fog, mask = cam.layers.mask;
      sc.background = null; sc.fog = null; sc.overrideMaterial = this.depthMat; cam.layers.set(2);
      renderer.render(sc, cam);
      sc.background = bg; sc.fog = fog; sc.overrideMaterial = null; cam.layers.mask = mask;
    }
    renderer.render(st.objScene, cam);
    renderer.autoClear = ac;
  }
}

// ---------------- Stage ----------------
export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping; // tone mapping runs as its own pass so pictures can skip it
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x000000, 0.02);
    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 600);
    this.scene.add(this.camera);

    this.paint = {}; this.paintVer = 1; this._fwd = new THREE.Vector3();
    this.copies = {};
    const specTex = (this._specTex = () => {
      const d = new Float32Array(SPEC_BINS);
      const tx = new THREE.DataTexture(d, SPEC_BINS, 1, THREE.RedFormat, THREE.FloatType);
      tx.magFilter = tx.minFilter = THREE.LinearFilter;
      tx.needsUpdate = true;
      return tx;
    });
    // each shader object gets its own spectrum, squeezed into the range it hears
    this.specTex = specTex();
    this.objSpecTex = specTex();

    this.core = new CoreLayer(this.specTex);
    this.bars = new BarsLayer();
    this.tunnel = new TunnelLayer();
    this.particles = new ParticleLayer();
    this.terrain = new TerrainLayer();
    this.scope = new ScopeLayer();
    // title text is drawn after the glow so it stays crisp
    this.overlayScene = new THREE.Scene();
    this.overlayCam = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 50);
    this.overlayScene.add(this.overlayCam);
    this.title = new TitleLayer(this.overlayCam);
    this.image = new ImageLayer(this.overlayScene, this.overlayCam, this.scene);
    this.imageObj = new ImageObjectLayer(this.objSpecTex);
    this.objScene = new THREE.Scene();
    // each object sits in a "mover" so it can be dragged around the screen
    const wrap = (group, scene) => { const m = new THREE.Group(); m.add(group); scene.add(m); return m; };
    this.movers = {
      core: wrap(this.core.group, this.scene), bars: wrap(this.bars.group, this.scene), tun: wrap(this.tunnel.group, this.scene),
      part: wrap(this.particles.group, this.scene), ter: wrap(this.terrain.group, this.scene), scope: wrap(this.scope.group, this.scene),
      img: wrap(this.imageObj.group, this.objScene),
    };
    this.inScene = this.image.inScene;
    this.movers.img.add(this.image.inScene);
    this._right = new THREE.Vector3(); this._up = new THREE.Vector3();

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.afterimage = new AfterimagePass(0.8);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.5, 0.1);
    this.tonePass = new ShaderPass(ToneShader);
    this.objPass = new ObjPass(this);
    // everything the picture can hide behind
    for (const m of [this.bars.boxes, this.bars.orbs, this.core.mesh, this.tunnel.group, this.terrain.lines, this.scope.group]) if (m) m.traverse((o) => o.layers.enable(2));
    this.overlayPass = new RenderPass(this.overlayScene, this.overlayCam);
    this.overlayPass.clear = false;
    this.outputPass = new OutputPass();
    this.rgbPass = new ShaderPass(RGBShiftShader);
    this.gradePass = new ShaderPass(GradeShader);
    for (const pass of [this.renderPass, this.afterimage, this.bloomPass, this.tonePass, this.objPass, this.overlayPass, this.outputPass, this.rgbPass, this.gradePass]) this.composer.addPass(pass);
    this.reset();
  }

  reset() {
    this.orbit = 0; this.hue = 0; this.hueKick = 0; this.flashEnv = 0; this.lastBeatCount = -1;
    for (const l of [this.core, this.bars, this.tunnel, this.particles, this.terrain, this.scope]) l.reset();
    for (const gid in this.copies || {}) { const l = this.copies[gid].layer; if (l.reset) l.reset(); }
    if (this.side) this.side.reset();
  }

  // ---- copies (Duplicate) ----
  addCopy(gid, type) {
    if (this.copies[gid]) return;
    let layer, spec = null, scene = this.scene, depth = [];
    if (type === 'roll') return; // piano roll lanes are drawn by the 2D layer
    switch (type) {
      case 'core': spec = this._specTex(); layer = new CoreLayer(spec); depth = [layer.mesh]; break;
      case 'bars': layer = new BarsLayer(); depth = [layer.boxes, layer.orbs]; break;
      case 'tunnel': layer = new TunnelLayer(); depth = [layer.group]; break;
      case 'particles': layer = new ParticleLayer(); break;
      case 'terrain': layer = new TerrainLayer(); depth = [layer.lines]; break;
      case 'scope': layer = new ScopeLayer(); depth = [layer.group]; break;
      case 'image': spec = this._specTex(); layer = new ImageObjectLayer(spec); layer.paintNs = TYPE_PRE.image[0] + gid.slice(5); scene = this.objScene; break;
      default: return;
    }
    for (const m of depth) if (m) m.traverse((o) => o.layers.enable(2));
    const mover = new THREE.Group(); mover.add(layer.group); scene.add(mover);
    this.copies[gid] = { type, layer, spec, mover };
  }
  removeCopy(gid) {
    const c = this.copies[gid];
    if (!c) return;
    c.mover.parent.remove(c.mover);
    c.mover.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
    if (c.spec) c.spec.dispose();
    delete this.copies[gid];
    for (const k of Object.keys(this.paint)) if (k === gid || (c.layer.paintNs && k.startsWith(c.layer.paintNs + ':'))) delete this.paint[k];
  }

  setSize(w, h, ratio = 1) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = this.overlayCam.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.overlayCam.updateProjectionMatrix();
    this.size = [w, h];
  }

  // stems: { name: Analyzer } for objects that listen to one stem instead of the full mix
  update(t, dt, a, p, stems = {}) {
    const raw = p;
    p = applyMaster(p);
    // categories: the side scroller swaps the 3D objects for a 2D game map and player
    const side = p.category === 'side' || p.category === 'piano';
    if (side) p = { ...p, coreOn: false, barsOn: false, tunOn: false, partOn: false, terOn: false, scopeOn: false, imgOn: false };
    if (side) p = p.category === 'piano' ? { ...p, plOn: false } : { ...p, rollOn: false };
    for (const gid in this.copies) this.copies[gid].mover.visible = !side;
    // each copy sees its own values under the original names, with the master on top
    const cps = [];
    if (!side) for (const gid in this.copies) if (COPIES[gid]) cps.push([gid, this.copies[gid], applyMaster(copyView(raw, gid))]);
    const ringWanted = p.imgInRing !== false || cps.some(([, c, q]) => c.type === 'image' && q.imgOn && q.imgInRing !== false);
    const DEPTH_ON = { core: 'coreOn', bars: 'barsOn', tunnel: 'tunOn', terrain: 'terOn', scope: 'scopeOn' };
    this.ringDepth = ringWanted && (p.barsOn || p.coreOn || p.tunOn || p.terOn || p.scopeOn || cps.some(([, c, q]) => DEPTH_ON[c.type] && q[DEPTH_ON[c.type]]));
    const px = this.renderer.getDrawingBufferSize(this._v2 || (this._v2 = new THREE.Vector2())).y;
    this.core.uniforms.uPx.value = px;
    this.particles.uniforms.uPx.value = px;
    const hear = (pre, P = p, key = pre) => {
      const src = P[pre + 'Src'];
      const A = (src && src !== 'mix' && stems[src]) || a;
      return A.view ? A.view(key, P[pre + 'FLo'] ?? 20, P[pre + 'FHi'] ?? 16000, P[pre + 'BeatSens'] ?? 0.5) : A;
    };
    // tempo lock: beats come from the BPM grid, gated so an object only pulses while its sound is playing
    const lock = p.tempoLock && p.bpm > 0;
    const gridOf = (g) => (lock && GRID_MULT[g] ? gridPulse(t, p.bpm, p.bar1 || 0, GRID_MULT[g], p.beatDecay).beat : null);
    const beatOf = (pre, A, P = p) => {
      const g = P[pre + 'Grid'] === 'master' || !P[pre + 'Grid'] ? p.gridMaster : P[pre + 'Grid'];
      const gb = gridOf(g);
      if (gb == null) return A.bands.beat;
      return gb * Math.min(1, A.bands.all * 4);
    };
    const fill = (tx, v) => { tx.image.data.set(v.spec); tx.needsUpdate = true; };
    const aCore = hear('core'), aImg = hear('img');
    fill(this.specTex, aCore); fill(this.objSpecTex, aImg);
    const mg = gridOf(p.gridMaster);
    const beat = mg == null ? a.bands.beat : mg * Math.min(1, a.bands.all * 4);
    const strobe = p.strobePad ? (Math.floor(t * p.strobeRate * 2) % 2 === 0 ? 1 : 0) : 0;

    const cam = this.camera;
    const aspect = cam.aspect;
    // every object reacts only to what it hears: its own range, its own beats
    const aBars = hear('bars'), aPart = hear('part'), aTer = hear('ter'), aScope = hear('scope'), aTun = hear('tun');
    this.core.update(dt, aCore, p, beatOf('core', aCore));
    this.bars.update(dt, aBars, p, beatOf('bars', aBars));
    this.particles.update(dt, aPart, p, beatOf('part', aPart));
    this.terrain.update(dt, aTer, p, beatOf('ter', aTer), this.orbit);
    this.scope.update(dt, aScope, p, beatOf('scope', aScope));
    for (const cp of cps) {
      const [gid, c, q] = cp, pre = TYPE_PRE[c.type][0], A = hear(pre, q, gid), b = beatOf(pre, A, q), L = c.layer;
      cp.push(pre, A, b);
      if (c.spec) fill(c.spec, A);
      if (c.type === 'core') { L.uniforms.uPx.value = px; L.update(dt, A, q, b); }
      else if (c.type === 'particles') { L.uniforms.uPx.value = px; L.update(dt, A, q, b); }
      else if (c.type === 'bars' || c.type === 'scope') L.update(dt, A, q, b);
      else if (c.type === 'terrain') L.update(dt, A, q, b, this.orbit);
    }

    // camera
    const drive = a.bands.all;
    this.orbit += dt * p.camOrbit * (1 + drive * p.camOrbitReact);
    const fit = aspect < 1 ? 1 / aspect : 1;
    const dist = p.camDist * fit * (1 - beat * p.camPunch);
    cam.fov = p.camFov;
    cam.updateProjectionMatrix();
    const sx = Math.sin(t * 37.1) + Math.sin(t * 23.7), sy = Math.cos(t * 41.3) + Math.sin(t * 29.9);
    const shake = beat * p.camShake * 0.25;
    cam.position.set(Math.sin(this.orbit) * dist + sx * shake, p.camHeight + sy * shake, Math.cos(this.orbit) * dist);
    cam.lookAt(0, 0, 0);
    cam.rotateZ(p.camRoll * deg);
    cam.updateMatrixWorld();
    this._right.setFromMatrixColumn(cam.matrixWorld, 0);
    this._up.setFromMatrixColumn(cam.matrixWorld, 1);
    for (const pre in this.movers) {
      this.movers[pre].position.copy(this._right).multiplyScalar(p[pre + 'MX'] || 0).addScaledVector(this._up, p[pre + 'MY'] || 0);
      this.movers[pre].scale.setScalar(p.allSize ?? 1);
      if (pre === 'img' && p.imgZ) this.movers.img.position.addScaledVector(this._fwd.copy(cam.position).normalize(), p.imgZ);
    }
    for (const [, c, q, pre, A, b] of cps) {
      c.mover.position.copy(this._right).multiplyScalar(q[pre + 'MX'] || 0).addScaledVector(this._up, q[pre + 'MY'] || 0);
      c.mover.scale.setScalar(q.allSize ?? 1);
      if (c.type === 'image') {
        if (q.imgZ) c.mover.position.addScaledVector(this._fwd.copy(cam.position).normalize(), q.imgZ);
        c.layer.update(dt, A, q, b, px, cam);
      } else if (c.type === 'tunnel') { c.layer.group.rotation.y = this.orbit; c.layer.update(dt, A, q, b, dist); }
    }
    this.tunnel.group.rotation.y = this.orbit; // keep the tunnel pointing at the camera
    this.tunnel.update(dt, aTun, p, beatOf('tun', aTun), dist);
    this.title.update(dt, p, beat, this.overlayCam);
    const imgBeat = beatOf('img', aImg);
    this.image.update(dt, p, imgBeat, this.overlayCam, cam);
    this.imageObj.update(dt, aImg, p, imgBeat, this.core.uniforms.uPx.value, cam);
    if (side) {
      if (!this.side) this.side = new SideLayer(cam);
      const aMap = hear('map'), aPl = hear('pl');
      if (p.plStyle === 'picture') this.side.loadPicture(p.imgData);
      // piano roll lanes: the first lane plus its copies, each with its own settings
      const lanes = [];
      if (p.category === 'piano') {
        if (p.rollOn) lanes.push(p);
        for (const gid in COPIES) if (COPIES[gid].type === 'roll') { const q = applyMaster(copyView(raw, gid)); if (q.rollOn) lanes.push(q); }
      }
      this.side.update(t, dt, aMap, aPl, p, beatOf('map', aMap), beatOf('pl', aPl), cam, px, lanes, this.midi || {});
    } else if (this.side) this.side.setVisible(false);
    this.syncPaint();

    // colour & fx
    this.scene.background = col3(p.bgCol, this.scene.background instanceof THREE.Color ? this.scene.background : new THREE.Color());
    this.scene.fog.color.set(p.bgCol);
    this.scene.fog.density = p.fog;
    this.tonePass.uniforms.uExposure.value = p.exposure;
    if (a.beatCount !== this.lastBeatCount) {
      if (this.lastBeatCount >= 0 && a.hit) this.hueKick += p.hueBeat;
      this.lastBeatCount = a.beatCount;
    }
    this.hue += dt * p.hueDrift;
    const g = this.gradePass.uniforms;
    g.uHue.value = (p.hue + this.hue + this.hueKick) * deg;
    g.uSat.value = p.sat;
    g.uVig.value = p.vignette;
    g.uInvert.value = p.invert ? 1 : 0;
    this.flashEnv = p.flashPad ? 1 : this.flashEnv * Math.exp(-dt * 10);
    g.uFlash.value = Math.min(1.5, this.flashEnv * 0.9 + beat * p.beatFlash * 0.6 + strobe * 0.9);
    this.bloomPass.strength = p.bloom + beat * p.bloomReact;
    this.bloomPass.radius = p.bloomRadius;
    this.bloomPass.threshold = p.bloomThresh;
    this.afterimage.enabled = p.trails > 0.01;
    this.afterimage.uniforms.damp.value = p.trails;
    this.rgbPass.uniforms.amount.value = p.rgb + beat * p.rgbBeat;
    this.rgbPass.enabled = this.rgbPass.uniforms.amount.value > 0.00005;
  }

  render() { this.composer.render(); }

  // ---- paint ----
  // the geometry a finger paints on for each object, and where its colours are kept
  paintTarget(id) {
    if (id === 'core') { const c = this.core; if (!c.group.visible) return null; const m = c.points.visible ? c.points : c.mesh; return { store: 'core', obj: m, geo: m.geometry }; }
    if (id === 'particles') { const pl = this.particles; if (!pl.points.visible) return null; return { store: 'particles', obj: pl.points, geo: pl.geo, n: pl.geo.drawRange.count, swirl: pl }; }
    if (id === 'image') { const o = this.imageObj; if (!o.group.visible || !o.paintId) return null; const m = o.points.visible ? o.points : o.relief; return { store: o.paintId, obj: m, geo: m.geometry }; }
    const c = this.copies[id];
    if (c) {
      const L = c.layer;
      if (c.type === 'core') { if (!L.group.visible) return null; const m = L.points.visible ? L.points : L.mesh; return { store: id, obj: m, geo: m.geometry }; }
      if (c.type === 'particles') { if (!L.points.visible) return null; return { store: id, obj: L.points, geo: L.geo, n: L.geo.drawRange.count, swirl: L }; }
      if (c.type === 'image') { if (!L.group.visible || !L.paintId) return null; const m = L.points.visible ? L.points : L.relief; return { store: L.paintId, obj: m, geo: m.geometry }; }
    }
    return null;
  }
  _paintGeos() {
    const c = this.core, o = this.imageObj;
    const out = [['core', c.mesh.geometry], ['core', c.points.geometry], ['particles', this.particles.geo], [o.paintId, o.points.geometry], [o.paintId, o.relief.geometry]];
    for (const gid in this.copies) {
      const { type, layer: L } = this.copies[gid];
      if (type === 'core') out.push([gid, L.mesh.geometry], [gid, L.points.geometry]);
      else if (type === 'particles') out.push([gid, L.geo]);
      else if (type === 'image') out.push([L.paintId, L.points.geometry], [L.paintId, L.relief.geometry]);
    }
    return out;
  }
  _applyPaint(store, geo) {
    const attr = ensurePaint(geo), arr = attr.array, keys = geo.userData.pkeys, map = this.paint[store];
    arr.fill(0);
    if (map && map.size) {
      const c = this._pc || (this._pc = new THREE.Color());
      for (let i = 0; i < attr.count; i++) {
        const v = map.get(keys ? keys[i] : i);
        if (v === undefined) continue;
        c.setHex(v); arr[i * 4] = c.r; arr[i * 4 + 1] = c.g; arr[i * 4 + 2] = c.b; arr[i * 4 + 3] = 1;
      }
    }
    attr.needsUpdate = true;
    geo.userData.paintVer = this.paintVer;
  }
  syncPaint() {
    for (const [store, geo] of this._paintGeos()) if (store && geo.attributes.position && geo.userData.paintVer !== this.paintVer) this._applyPaint(store, geo);
  }
  // paint (or erase, hex = null) every vertex of object id within r pixels of (x, y); w, h = canvas size in the same pixels
  paintAt(id, x, y, r, w, h, hex) {
    const t = this.paintTarget(id);
    if (!t) return -1;
    const map = this.paint[t.store] || (this.paint[t.store] = new Map());
    const pos = t.geo.attributes.position, attr = ensurePaint(t.geo), arr = attr.array, keys = t.geo.userData.pkeys;
    const n = Math.min(pos.count, t.n ?? pos.count);
    const v = this._pv || (this._pv = new THREE.Vector3());
    const mw = t.obj.matrixWorld, cam = this.camera;
    const c = new THREE.Color(); if (hex != null) c.setHex(hex);
    const sw = t.swirl, r2 = r * r;
    let hits = 0;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i);
      if (sw) { // follow the particle swirl the shader applies
        const rr = Math.hypot(v.x, v.z) + 0.5, ang = sw.phase * (0.4 + 2 / rr), s = Math.sin(ang), co = Math.cos(ang);
        const x0 = v.x, z0 = v.z; v.x = co * x0 + -s * z0; v.z = s * x0 + co * z0;
        v.multiplyScalar(1 + sw.burst * (0.4 + sw.rand[i]));
      }
      v.applyMatrix4(mw).project(cam);
      if (v.z > 1 || v.z < -1) continue;
      const dx = (v.x + 1) * 0.5 * w - x, dy = (1 - v.y) * 0.5 * h - y;
      if (dx * dx + dy * dy > r2) continue;
      const k = keys ? keys[i] : i;
      if (hex == null) { map.delete(k); arr[i * 4 + 3] = 0; }
      else { map.set(k, hex); arr[i * 4] = c.r; arr[i * 4 + 1] = c.g; arr[i * 4 + 2] = c.b; arr[i * 4 + 3] = 1; }
      hits++;
    }
    if (hits) {
      attr.needsUpdate = true;
      // the other geometry of the same object (solid / points) picks the change up too
      this.paintVer++; t.geo.userData.paintVer = this.paintVer;
    }
    return hits;
  }
  // pictures keep paint per picture, so their stores are 'img:<picture>' (copies: 'img2:<picture>')
  _paintNs(id) { if (id === 'image') return 'img'; const c = this.copies[id]; return c && c.type === 'image' ? c.layer.paintNs : null; }
  clearPaint(id) {
    const ns = this._paintNs(id);
    if (ns) { for (const k of Object.keys(this.paint)) if (k.startsWith(ns + ':')) delete this.paint[k]; }
    else delete this.paint[id];
    this.paintVer++;
  }
  hasPaint(id) {
    const ns = this._paintNs(id);
    if (ns) return Object.keys(this.paint).some((k) => k.startsWith(ns + ':') && this.paint[k].size);
    return !!(this.paint[id] && this.paint[id].size);
  }
  getPaint() {
    const o = {};
    for (const k in this.paint) if (this.paint[k].size) o[k] = [...this.paint[k]];
    return o;
  }
  setPaint(o) {
    this.paint = {};
    for (const k in o || {}) this.paint[k] = new Map(o[k]);
    this.paintVer++;
  }

  // put an object's spin back to zero so it lines up perfectly again
  resetSpin(id) {
    const c = this.copies[id];
    if (c) {
      const L = c.layer;
      if (c.type === 'core') L.group.rotation.set(0, 0, 0);
      else if (c.type === 'particles') { L.phase = 0; L.burst = 0; }
      else if (c.type === 'tunnel') { L.spin = 0; L.offset = 0; }
      else if (c.type === 'image') { L.spin = 0; L.burst = 0; }
      else L.spin = 0;
      return;
    }
    switch (id) {
      case 'core': this.core.group.rotation.set(0, 0, 0); break;
      case 'bars': this.bars.spin = 0; break;
      case 'tunnel': this.tunnel.spin = 0; this.tunnel.offset = 0; break;
      case 'particles': this.particles.phase = 0; this.particles.burst = 0; break;
      case 'scope': this.scope.spin = 0; break;
      case 'terrain': this.terrain.spin = 0; break;
      case 'image': this.image.spin = 0; this.imageObj.spin = 0; this.imageObj.burst = 0; break;
      case 'camera': this.orbit = 0; break;
      case 'fx': this.hue = 0; this.hueKick = 0; break;
    }
  }
}
