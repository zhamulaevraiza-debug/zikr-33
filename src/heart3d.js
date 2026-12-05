// 3D heart renderer (Three.js). Bundled into ../heart3d.js with esbuild.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const NOISE = `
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

const VERT = `
varying vec3 vObj; varying vec3 vN; varying vec3 vV;
void main(){
  vObj = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
uniform float uDark, uLevel, uSpots, uRim, uTime, uGlow, uFull, uAlpha, uWarm;
uniform vec3 uLiqTop, uLiqBot;
varying vec3 vObj; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
  vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  vec3 V = normalize(vV);
  vec3 L1 = normalize(vec3(-0.55, 0.75, 0.85));
  vec3 L2 = normalize(vec3(0.8, 0.15, 0.5));
  vec3 L3 = normalize(vec3(0.2, 0.6, -0.9));
  float d1 = max(dot(N, L1), 0.0), d2 = max(dot(N, L2), 0.0), d3 = max(dot(N, L3), 0.0);
  float diff = 0.16 + d1 * 0.78 + d2 * 0.28;
  float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 70.0);
  float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 40.0);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);

  // matte grey (intro) vs black glass
  vec3 grey = vec3(0.50, 0.53, 0.58) * diff + vec3(0.9) * s1 * 0.12 + fres * vec3(0.25, 0.27, 0.32);
  vec3 glass = vec3(0.030, 0.034, 0.042) * (0.4 + diff) + (s1 * 0.95 + s2 * 0.35) * vec3(0.86, 0.9, 1.0)
             + fres * vec3(0.30, 0.34, 0.42) + d3 * 0.05;
  vec3 col = mix(grey, glass, uDark);

  // black patches ("sins"), shrinking with uSpots; glowing rim when burning
  float n = snoise(vObj * 5.2) * 0.62 + snoise(vObj * 11.0 + 3.1) * 0.28 + snoise(vObj * 26.0 - 1.7) * 0.10;
  float thr = mix(0.10, 1.15, uSpots);
  float spot = smoothstep(thr, thr + 0.025, n);
  float rim = smoothstep(thr - 0.07, thr - 0.005, n) * (1.0 - spot);
  vec3 spotCol = vec3(0.006, 0.006, 0.008) + fres * 0.04 + s1 * 0.25;
  col = mix(col, spotCol, spot);
  col += rim * uRim * vec3(1.0, 0.84, 0.52) * 1.25;

  // golden liquid rising from the bottom
  float wave = sin(vObj.x * 24.0 + uTime * 3.0) * 0.005 + sin(vObj.z * 31.0 - uTime * 2.3) * 0.004;
  float lv = uLevel + wave * (1.0 - uFull);
  if (vObj.y < lv) {
    float depth = clamp((lv - vObj.y) * 2.2, 0.0, 1.0);
    vec3 lc = mix(uLiqTop, uLiqBot, depth);
    vec3 liq = lc * (0.42 + 0.62 * diff) + (s1 * 0.75 + s2 * 0.25) * vec3(1.0, 0.95, 0.82)
             + fres * mix(lc, vec3(1.0, 0.9, 0.6), 0.5) * 0.65;
    col = liq;
  }
  float men = (1.0 - smoothstep(0.0, 0.011, abs(vObj.y - lv))) * step(-0.495, uLevel) * (1.0 - uFull);
  col = mix(col, vec3(1.0, 0.97, 0.88), men * 0.9);

  col += uGlow * fres * vec3(1.0, 0.78, 0.4) * 0.55;
  col = mix(col, col * vec3(1.06, 1.0, 0.9) + vec3(0.03, 0.02, 0.0), uWarm);
  gl_FragColor = vec4(col, uAlpha);
}`;

function b64ToArrayBuffer(b64) {
  const bin = atob(b64); const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

export class Heart3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: false });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(16, 1, 0.1, 50);
    this.camera.position.set(0, 0, 4.4);
    this.camera.lookAt(0, 0, 0);
    this.uniforms = {
      uDark: { value: 0 }, uLevel: { value: -0.6 }, uSpots: { value: 0 }, uRim: { value: 0 }, uTime: { value: 0 },
      uGlow: { value: 0 }, uFull: { value: 0 }, uAlpha: { value: 0 }, uWarm: { value: 0 },
      uLiqTop: { value: new THREE.Color(0.96, 0.93, 0.85) }, uLiqBot: { value: new THREE.Color(0.9, 0.86, 0.74) },
    };
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide, transparent: true });
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.ready = false;
    this._v = new THREE.Vector3();
  }
  load(b64) {
    return new Promise((res, rej) => {
      new GLTFLoader().parse(b64ToArrayBuffer(b64), '', gltf => {
        gltf.scene.traverse(o => { if (o.isMesh) { o.material = this.material; o.geometry.computeVertexNormals(); } });
        this.model = gltf.scene;
        this.pivot.add(this.model);
        this.ready = true;
        res();
      }, rej);
    });
  }
  resize(cssW, cssH, pixelRatio) {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(cssW, cssH, false);
    this.camera.aspect = cssW / cssH;
    this.camera.updateProjectionMatrix();
  }
  // p: {dark, level, spots, rim, glow, full, alpha, warm, rotY, rotX, scale, liqTop:[r,g,b], liqBot:[r,g,b], time}
  render(p) {
    if (!this.ready) return;
    const u = this.uniforms;
    u.uDark.value = p.dark; u.uLevel.value = p.level; u.uSpots.value = p.spots; u.uRim.value = p.rim;
    u.uGlow.value = p.glow; u.uFull.value = p.full; u.uAlpha.value = p.alpha; u.uWarm.value = p.warm || 0; u.uTime.value = p.time;
    u.uLiqTop.value.setRGB(p.liqTop[0], p.liqTop[1], p.liqTop[2]);
    u.uLiqBot.value.setRGB(p.liqBot[0], p.liqBot[1], p.liqBot[2]);
    this.pivot.rotation.set(p.rotX || 0, p.rotY || 0, p.rotZ || 0);
    this.pivot.scale.setScalar(p.scale || 1);
    this.renderer.render(this.scene, this.camera);
  }
  // returns y (0..1 from top of canvas) of a point on the vertical axis at object-space height y
  screenY(objY) {
    this._v.set(0, objY, 0);
    this.pivot.updateMatrixWorld();
    this._v.applyMatrix4(this.pivot.matrixWorld).project(this.camera);
    return (1 - this._v.y) / 2;
  }
}
window.Heart3D = Heart3D;
