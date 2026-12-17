import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const Q = new URLSearchParams(location.search);
const W = +(Q.get('w') || 1280), H = +(Q.get('h') || 720);
const FPS = 30;
const DT = 1 / FPS;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

// deterministic RNG
let _seed = 1234567;
function rnd() { _seed |= 0; _seed = (_seed + 0x6D2B79F5) | 0; let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const rr = (a, b) => a + (b - a) * rnd();

window.EVENTS = [];
let TIME = 0;
const ev = (type, gain = 1, extra = {}) => window.EVENTS.push({ t: +TIME.toFixed(3), type, gain: +gain.toFixed(3), ...extra });

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color(0xa8775e);
scene.fog = new THREE.FogExp2(FOG, 0.011);
const camera = new THREE.PerspectiveCamera(45, W / H, 0.05, 400);

// ---------------------------------------------------------------- sky / light
const sky = new Sky();
sky.scale.setScalar(350);
const su = sky.material.uniforms;
su.turbidity.value = 4; su.rayleigh.value = 3.0; su.mieCoefficient.value = 0.0018; su.mieDirectionalG.value = 0.72;
const sunDir = V3(-1, 0.11, 0.1).normalize();
su.sunPosition.value.copy(sunDir);
scene.add(sky);
sky.material.fog = false;

const pmrem = new THREE.PMREMGenerator(renderer);
{
  const envScene = new THREE.Scene(); const s2 = new Sky(); s2.scale.setScalar(100); s2.material.uniforms.sunPosition.value.copy(sunDir);
  Object.assign(s2.material.uniforms.turbidity, { value: 9 }); envScene.add(s2);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
}
scene.environmentIntensity = 0.35;

const hemi = new THREE.HemisphereLight(0xffc9a0, 0x3a3440, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffb27a, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 120;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0x8fa6ff, 0.5); fill.position.set(10, 8, 20); scene.add(fill);

// fire lights pool (fixed count so shaders never recompile)
const fireLights = [];
for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xff6a20, 0, 9, 1.6); scene.add(l); fireLights.push(l); }
const beamLight = new THREE.PointLight(0xff5530, 0, 16, 1.5); scene.add(beamLight);
const impactLight = new THREE.PointLight(0xffa040, 0, 14, 1.4); scene.add(impactLight);

// ---------------------------------------------------------------- textures
const tl = new THREE.TextureLoader();
async function tex(url, flipY) { const t = await tl.loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; t.flipY = flipY; t.anisotropy = 4; return t; }

function canvasTex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); return t; }
// soft puff texture
const puffTex = canvasTex(128, (g, s) => {
  const id = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x - s / 2) / (s / 2), dy = (y - s / 2) / (s / 2); const r = Math.sqrt(dx * dx + dy * dy);
    let n = 0, a = 1, f = 3; for (let o = 0; o < 4; o++) { n += a * (Math.sin(x / s * f * 6.28 + o * 1.7 + Math.sin(y / s * f * 5.1)) * Math.cos(y / s * f * 6.28 - o * 2.3 + Math.sin(x / s * f * 3.3))); a *= 0.5; f *= 2; }
    const v = clamp((1 - r) * 1.3 + n * 0.25 - 0.1, 0, 1); const i = (y * s + x) * 4;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = 255; id.data[i + 3] = Math.pow(v, 1.4) * 255;
  }
  g.putImageData(id, 0, 0);
});
const glowTex = canvasTex(128, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const waterNormal = canvasTex(256, (g, s) => {
  const h = new Float32Array(s * s); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { let v = 0; for (let k = 1; k <= 6; k++) { const ang = k * 1.3; const fx = Math.cos(ang) * k * 2, fy = Math.sin(ang) * k * 2; v += Math.sin((x * Math.round(fx) + y * Math.round(fy)) / s * 6.2832 + k) / k; } h[y * s + x] = v; }
  const id = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const dx = h[y * s + (x + 1) % s] - h[y * s + (x - 1 + s) % s]; const dy = h[((y + 1) % s) * s + x] - h[((y - 1 + s) % s) * s + x]; const i = (y * s + x) * 4; const n = V3(-dx * 1.5, -dy * 1.5, 1).normalize(); id.data[i] = (n.x * 0.5 + 0.5) * 255; id.data[i + 1] = (n.y * 0.5 + 0.5) * 255; id.data[i + 2] = (n.z * 0.5 + 0.5) * 255; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0);
});
waterNormal.wrapS = waterNormal.wrapT = THREE.RepeatWrapping; waterNormal.repeat.set(47, 19);

// ---------------------------------------------------------------- particles (instanced billboards)
class Particles {
  constructor(max, additive, texture) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 4); this.c1 = new Float32Array(max * 4);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.rot = new Float32Array(max); this.rv = new Float32Array(max);
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.aPos.setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.aCol.setUsage(THREE.DynamicDrawUsage);
    this.aSR = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); this.aSR.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.setAttribute('iSR', this.aSR);
    g.instanceCount = 0; this.geo = g;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, fogColor: { value: FOG }, fogDensity: { value: 0.011 }, lightCol: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSR; varying vec2 vUv; varying vec4 vCol; varying float vDepth;
        void main(){ vUv=uv; vCol=iCol; vec4 mv=viewMatrix*vec4(iPos,1.0); float c=cos(iSR.y), s=sin(iSR.y); vec2 q=vec2(c*position.x-s*position.y, s*position.x+c*position.y);
        mv.xy+=q*iSR.x; vDepth=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; uniform float fogDensity; uniform vec3 lightCol; varying vec2 vUv; varying vec4 vCol; varying float vDepth;
        void main(){ vec4 t=texture2D(map,vUv); float f=1.0-exp(-fogDensity*fogDensity*vDepth*vDepth);
        ${additive ? 'vec3 c=vCol.rgb*t.a*vCol.a*(1.0-f); gl_FragColor=vec4(c,1.0);' : 'vec3 c=mix(vCol.rgb*lightCol,fogColor,f); gl_FragColor=vec4(c,t.a*vCol.a);'} }`,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2;
    scene.add(this.mesh);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, drag = 0.5, grav = 0) {
    let i;
    if (this.n < this.max) i = this.n++; else { i = Math.floor(rnd() * this.max); }
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life[i] = 0; this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1;
    for (let k = 0; k < 4; k++) { this.c0[i * 4 + k] = c0[k]; this.c1[i * 4 + k] = c1[k]; }
    this.drag[i] = drag; this.grav[i] = grav; this.rot[i] = rnd() * 6.28; this.rv[i] = rr(-0.6, 0.6);
  }
  update(dt) {
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt; if (this.life[i] >= this.maxLife[i]) continue;
      const d = Math.exp(-this.drag[i] * dt);
      this.v[i * 3] *= d; this.v[i * 3 + 1] = this.v[i * 3 + 1] * d - this.grav[i] * dt; this.v[i * 3 + 2] *= d;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      if (this.grav[i] > 0 && this.p[i * 3 + 1] < 0) { this.p[i * 3 + 1] = 0; this.v[i * 3 + 1] *= -0.2; }
      this.rot[i] += this.rv[i] * dt;
      if (j !== i) {
        for (let k = 0; k < 3; k++) { this.p[j * 3 + k] = this.p[i * 3 + k]; this.v[j * 3 + k] = this.v[i * 3 + k]; }
        for (let k = 0; k < 4; k++) { this.c0[j * 4 + k] = this.c0[i * 4 + k]; this.c1[j * 4 + k] = this.c1[i * 4 + k]; }
        this.life[j] = this.life[i]; this.maxLife[j] = this.maxLife[i]; this.s0[j] = this.s0[i]; this.s1[j] = this.s1[i]; this.drag[j] = this.drag[i]; this.grav[j] = this.grav[i]; this.rot[j] = this.rot[i]; this.rv[j] = this.rv[i];
      }
      j++;
    }
    this.n = j;
    const P = this.aPos.array, C = this.aCol.array, S = this.aSR.array;
    for (let i = 0; i < j; i++) {
      const u = this.life[i] / this.maxLife[i];
      P[i * 3] = this.p[i * 3]; P[i * 3 + 1] = this.p[i * 3 + 1]; P[i * 3 + 2] = this.p[i * 3 + 2];
      for (let k = 0; k < 4; k++) C[i * 4 + k] = lerp(this.c0[i * 4 + k], this.c1[i * 4 + k], u);
      const fadeIn = Math.min(1, u * 8); C[i * 4 + 3] *= fadeIn * (1 - Math.pow(u, 3));
      S[i * 2] = lerp(this.s0[i], this.s1[i], Math.sqrt(u)); S[i * 2 + 1] = this.rot[i];
    }
    this.geo.instanceCount = j;
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSR.needsUpdate = true;
  }
}
const smoke = new Particles(5000, false, puffTex);
const fire = new Particles(3500, true, puffTex);
const sparks = new Particles(2500, true, glowTex);
const spray = new Particles(2500, false, puffTex);

// ---------------------------------------------------------------- debris
const DMAX = 3000;
const debrisMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.05 });
const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), debrisMat, DMAX);
debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage); debris.castShadow = true; debris.frustumCulled = false; debris.count = 0;
debris.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(DMAX * 3), 3);
scene.add(debris);
const D = []; let dNext = 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V3(), _e = new THREE.Euler();
function spawnDebris(x, y, z, vx, vy, vz, size, col) {
  const d = { p: V3(x, y, z), v: V3(vx, vy, vz), r: V3(rnd() * 6, rnd() * 6, rnd() * 6), w: V3(rr(-6, 6), rr(-6, 6), rr(-6, 6)), s: V3(size * rr(0.6, 1.4), size * rr(0.4, 1.2), size * rr(0.6, 1.4)), rest: false, hot: 0 };
  const i = dNext; dNext = (dNext + 1) % DMAX; D[i] = d; debris.count = Math.max(debris.count, i + 1);
  const c = new THREE.Color(col).multiplyScalar(rr(0.6, 1.1)); debris.instanceColor.setXYZ(i, c.r, c.g, c.b); debris.instanceColor.needsUpdate = true;
}
function updateDebris(dt) {
  for (let i = 0; i < debris.count; i++) {
    const d = D[i]; if (!d) continue;
    if (!d.rest) {
      d.v.y -= 9.8 * 0.55 * dt; d.p.addScaledVector(d.v, dt); d.r.addScaledVector(d.w, dt);
      const floor = d.s.y * 0.5;
      if (d.p.y < floor) { d.p.y = floor; d.v.y *= -0.25; d.v.x *= 0.5; d.v.z *= 0.5; d.w.multiplyScalar(0.5); if (Math.abs(d.v.y) < 0.3 && d.v.lengthSq() < 0.2) d.rest = true; }
    }
    _q.setFromEuler(_e.set(d.r.x, d.r.y, d.r.z)); _m.compose(d.p, _q, d.s); debris.setMatrixAt(i, _m);
  }
  debris.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- world: ground, water
const groundMat = new THREE.MeshStandardMaterial({ color: 0x3b3a3c, roughness: 0.95 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), groundMat); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.03, 95.3); ground.receiveShadow = true; scene.add(ground);
const waterMat = new THREE.MeshStandardMaterial({ color: 0x1b3440, roughness: 0.22, metalness: 0.1, normalMap: waterNormal, normalScale: new THREE.Vector2(0.25, 0.25), envMapIntensity: 1.0 });
const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), waterMat); water.rotation.x = -Math.PI / 2; water.position.set(0, -0.35, -84.8); water.receiveShadow = true; scene.add(water);
const seawall = new THREE.Mesh(new THREE.BoxGeometry(260, 0.6, 0.35), new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 0.9 })); seawall.position.set(0, -0.32, -4.85); seawall.receiveShadow = true; scene.add(seawall);

// ---------------------------------------------------------------- load assets
const [cityTex, gzTex, eyeTex, fbx, gltf] = await Promise.all([
  tex('/assets/pngout_noesisdupname_001.png', true), tex('/assets/material_0_baseColor.png', false), tex('/assets/eyes_baseColor.png', false),
  new FBXLoader().loadAsync('/assets/city.fbx'), new GLTFLoader().loadAsync('/assets/godzilla.glb'),
]);
const cityMat = new THREE.MeshStandardMaterial({ map: cityTex, roughness: 0.85, metalness: 0.05 });
const burntMat = new THREE.MeshStandardMaterial({ map: cityTex, color: 0x3a3330, roughness: 1, emissive: 0x401000, emissiveIntensity: 0.6 });

// ---- split city meshes into individual buildings
const sources = []; // {geo (static, whole), buildings:[{geo, cx, cz, minY, size}]}
fbx.updateMatrixWorld(true);
fbx.traverse((o) => { if (o.isMesh) sources.push(o); });
const flatGeos = []; const bldTemplates = [];
function extract(mesh) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  g = g.clone(); g.applyMatrix4(mesh.matrixWorld);
  const pos = g.attributes.position, uv = g.attributes.uv, nor = g.attributes.normal;
  const triN = pos.count / 3;
  const key = new Map(); const vid = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) { const k = Math.round(pos.getX(i) * 2000) + ',' + Math.round(pos.getY(i) * 2000) + ',' + Math.round(pos.getZ(i) * 2000); let id = key.get(k); if (id === undefined) { id = key.size; key.set(k, id); } vid[i] = id; }
  const par = new Int32Array(key.size); for (let i = 0; i < par.length; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t < triN; t++) { const a = find(vid[t * 3]), b = find(vid[t * 3 + 1]), c = find(vid[t * 3 + 2]); par[b] = a; par[find(c)] = a; }
  const islands = new Map();
  for (let t = 0; t < triN; t++) { const r = find(vid[t * 3]); let is = islands.get(r); if (!is) { is = { tris: [], min: V3(1e9, 1e9, 1e9), max: V3(-1e9, -1e9, -1e9) }; islands.set(r, is); } is.tris.push(t); for (let k = 0; k < 3; k++) { const i = t * 3 + k; is.min.min(V3(pos.getX(i), pos.getY(i), pos.getZ(i))); is.max.max(V3(pos.getX(i), pos.getY(i), pos.getZ(i))); } }
  const flat = [], bl = [];
  for (const is of islands.values()) { if (is.max.y - is.min.y < 0.04 && is.min.y < 0.06) flat.push(is); else bl.push(is); }
  // merge building islands overlapping in XZ
  const p2 = bl.map((_, i) => i); const f2 = (a) => { while (p2[a] !== a) a = p2[a] = p2[p2[a]]; return a; };
  const e = 0.004;
  for (let i = 0; i < bl.length; i++) for (let j = i + 1; j < bl.length; j++) { const A = bl[i], B = bl[j]; if (A.min.x < B.max.x - e && B.min.x < A.max.x - e && A.min.z < B.max.z - e && B.min.z < A.max.z - e) p2[f2(j)] = f2(i); }
  const groups = new Map(); bl.forEach((is, i) => { const r = f2(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(is); });
  const build = (tris, off) => { const P = new Float32Array(tris.length * 9), N = new Float32Array(tris.length * 9), U = new Float32Array(tris.length * 6); let q = 0; for (const t of tris) for (let k = 0; k < 3; k++) { const i = t * 3 + k; P[q * 3] = pos.getX(i) - off.x; P[q * 3 + 1] = pos.getY(i) - off.y; P[q * 3 + 2] = pos.getZ(i) - off.z; N[q * 3] = nor.getX(i); N[q * 3 + 1] = nor.getY(i); N[q * 3 + 2] = nor.getZ(i); U[q * 2] = uv.getX(i); U[q * 2 + 1] = uv.getY(i); q++; } const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(P, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(N, 3)); bg.setAttribute('uv', new THREE.BufferAttribute(U, 2)); bg.computeBoundingBox(); bg.computeBoundingSphere(); return bg; };
  flatGeos.push(build(flat.flatMap((i) => i.tris), V3()));
  for (const gr of groups.values()) {
    const min = V3(1e9, 1e9, 1e9), max = V3(-1e9, -1e9, -1e9); const tris = [];
    for (const is of gr) { min.min(is.min); max.max(is.max); tris.push(...is.tris); }
    const off = V3((min.x + max.x) / 2, Math.max(0, min.y), (min.z + max.z) / 2);
    bldTemplates.push({ geo: build(tris, off), off, size: V3().subVectors(max, min) });
  }
}
for (const m of sources) extract(m);
const cityStatic = new THREE.Group(); scene.add(cityStatic);
const buildings = [];
const CX = 25.05, CZ = 9.342, CITY_CX = 0.997;
const flatMerged = flatGeos; // static ground plates per copy
for (let gx = -3; gx <= 3; gx++) for (let gz = 0; gz <= 7; gz++) {
  const flip = ((gx * 7 + gz * 3) & 1) === 1 && !(gx === 0 && gz <= 1);
  const ox = gx * CX, oz = gz * CZ;
  const tr = (x, z) => flip ? [2 * CITY_CX - x + ox, -z + oz] : [x + ox, z + oz];
  for (const fg of flatGeos) { const m = new THREE.Mesh(fg, cityMat); m.receiveShadow = true; if (flip) { m.rotation.y = Math.PI; m.position.set(2 * CITY_CX + ox, 0, oz); } else m.position.set(ox, 0, oz); cityStatic.add(m); }
  const dist = Math.hypot(gx, gz * 0.6);
  for (const b of bldTemplates) {
    const [x, z] = tr(b.off.x, b.off.z);
    const m = new THREE.Mesh(b.geo, cityMat); m.position.set(x, b.off.y, z); if (flip) m.rotation.y = Math.PI;
    m.castShadow = dist < 3; m.receiveShadow = true; scene.add(m);
    const hx = (flip ? b.size.x : b.size.x) / 2, hz = b.size.z / 2;
    buildings.push({ m, x, z, y0: b.off.y, h: b.size.y, hx, hz, state: 0, t: 0, dir: new THREE.Vector2(1, 0), mode: '', tilt: 0, sink: 0, burning: 0, fireT: 0, rotY: m.rotation.y });
  }
}
window.STATS = { buildings: buildings.length, templates: bldTemplates.length };

// ---------------------------------------------------------------- Godzilla
const S = 6.2 / 1573;
const gz = new THREE.Group(); scene.add(gz);
const model = gltf.scene; model.scale.setScalar(S); gz.add(model);
// glowing vein mask derived from the model's own texture
const veinTex = (() => {
  const img = gzTex.image; const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height); const a = d.data;
  for (let i = 0; i < a.length; i += 4) { const r = a[i], gg = a[i + 1], b = a[i + 2]; const m = clamp((r - Math.max(gg, b) - 25) / 90, 0, 1); a[i] = 255 * m; a[i + 1] = 90 * m; a[i + 2] = 40 * m; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const gzMat = new THREE.MeshStandardMaterial({ map: gzTex, roughness: 0.62, metalness: 0.0, emissiveMap: veinTex, emissive: 0xffffff, emissiveIntensity: 0.25, envMapIntensity: 0.6 });
const eyeMat = new THREE.MeshStandardMaterial({ map: eyeTex, roughness: 0.3, emissive: 0xff6020, emissiveIntensity: 0.4 });
model.traverse((o) => { if (o.isMesh) { o.material = o.material.name === 'eyes' ? eyeMat : gzMat; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
const B = {}; model.traverse((o) => { if (o.isBone) B[o.name] = o; });
const bone = (n) => { if (!B[n]) throw new Error('missing bone ' + n); return B[n]; };
const center = bone('センター'), upper = bone('上半身'), upper2 = bone('上半身2'), neck = bone('首'), neck2 = bone('首2'), neck3 = bone('首3'), head = bone('頭'), jaw = bone('jaw'), lower = bone('下半身');
const legL = bone('左足'), kneeL = bone('左ひざ'), ankL = bone('左足首'), legR = bone('右足'), kneeR = bone('右ひざ'), ankR = bone('右足首');
const armL = bone('左腕'), elbL = bone('左ひじ'), wriL = bone('左手首'), armR = bone('右腕'), elbR = bone('右ひじ'), wriR = bone('右手首');
const shL = bone('左肩'), shR = bone('右肩');
const tail = ['tail', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'tail7', 'tail8', 'tail9', 'tail10', 'tail11', 'tail12', 'tail13', 'tail14'].map(bone);
const mouthBone = bone('tongue4');
const fingers = Object.keys(B).filter((n) => /指１$/.test(n)).map(bone);
const centerY0 = center.position.y;
const LEG = 648.8 * S;

// ---------------------------------------------------------------- beam
const beamMat = new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, alpha: { value: 0 } },
  vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float time; uniform float alpha; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ float f=abs(dot(vN,vV)); float core=pow(f,3.0); float n=0.75+0.25*sin(vUv.y*80.0-time*60.0+sin(vUv.x*6.28*3.0)*2.0);
    vec3 c=mix(vec3(1.0,0.18,0.05),vec3(1.0,0.85,0.6),core)*(1.5+3.0*core)*n; gl_FragColor=vec4(c*alpha*f,1.0); }`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
});
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); beamGeo.translate(0, 0.5, 0); beamGeo.rotateX(Math.PI / 2);
const beam = new THREE.Mesh(beamGeo, beamMat); beam.frustumCulled = false; beam.renderOrder = 4; scene.add(beam); beam.visible = false;
const beamOuter = new THREE.Mesh(beamGeo, beamMat); beamOuter.frustumCulled = false; beamOuter.renderOrder = 4; scene.add(beamOuter); beamOuter.visible = false;

// ---------------------------------------------------------------- post
const composer = new EffectComposer(renderer);
composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.6, 0.82); composer.addPass(bloom);
composer.addPass(new OutputPass());
const titleTex = canvasTex(1024, (g, s) => {
  g.clearRect(0, 0, s, s); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.font = '900 150px "DejaVu Sans", sans-serif'; g.shadowColor = 'rgba(255,60,20,0.9)'; g.shadowBlur = 30;
  g.fillText('GODZILLA', s / 2, s / 2 - 40); g.shadowBlur = 0; g.font = '600 38px "DejaVu Sans", sans-serif'; g.fillStyle = '#ddd';
  g.fillText('T  O  K  Y  O     F  A  L  L  S', s / 2, s / 2 + 75);
});
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, fade: { value: 0 }, box: { value: 0.12 }, title: { value: titleTex }, titleA: { value: 0 }, aspect: { value: W / H } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D title; uniform float time, fade, box, titleA, aspect; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 uv=vUv; vec2 ca=(uv-0.5)*0.0025; vec3 c; c.r=texture2D(tDiffuse,uv+ca).r; c.g=texture2D(tDiffuse,uv).g; c.b=texture2D(tDiffuse,uv-ca).b;
      vec2 d=uv-0.5; d.x*=aspect; c*=1.0-0.42*smoothstep(0.35,1.0,length(d));
      c+= (h(uv*vec2(1280.0,720.0)+fract(time*7.13)*100.0)-0.5)*0.045;
      c=mix(c, c*vec3(1.04,0.98,0.92), 0.6);
      vec2 tuv=vec2((uv.x-0.5)*aspect*0.85+0.5, (uv.y-0.5)*0.85+0.5); vec4 t=texture2D(title,tuv); c*=1.0-fade; c=mix(c,t.rgb,t.a*titleA); if(uv.y<box*0.5||uv.y>1.0-box*0.5) c=vec3(0.0); gl_FragColor=vec4(c,1.0); }`,
});
composer.addPass(finish);

// ---------------------------------------------------------------- destruction
const tmpV = V3(), tmpW = V3();
function sphereHits(b, p, r) {
  const top = b.y0 + b.h * (1 - b.sink);
  const cx = clamp(p.x, b.x - b.hx, b.x + b.hx), cz = clamp(p.z, b.z - b.hz, b.z + b.hz), cy = clamp(p.y, b.y0, top);
  const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz; return dx * dx + dy * dy + dz * dz < r * r;
}
const bColor = [0x8a8680, 0x9a948a, 0x6f7377, 0xa09a90, 0x5a5c60];
function destroy(b, mode, dx, dz, power = 1) {
  if (b.state) return; b.state = 1; b.t = 0; b.mode = mode; const l = Math.hypot(dx, dz) || 1; b.dir.set(dx / l, dz / l);
  b.tiltMax = mode === 'topple' ? rr(0.9, 1.35) : mode === 'explode' ? rr(0.3, 0.7) : rr(0.1, 0.35);
  b.dur = mode === 'crush' ? rr(0.9, 1.5) : mode === 'topple' ? rr(2.0, 2.8) : rr(1.3, 2.0);
  const vol = b.hx * b.hz * b.h; const big = clamp(vol * 2, 0.4, 3);
  ev(mode === 'explode' ? 'explode' : 'crash', clamp(0.4 + big * 0.3, 0.3, 1.2), { x: +b.x.toFixed(2), z: +b.z.toFixed(2) });
  const n = Math.round(25 + big * 35 * power);
  for (let i = 0; i < n; i++) {
    const px = b.x + rr(-b.hx, b.hx), pz = b.z + rr(-b.hz, b.hz), py = b.y0 + rnd() * b.h;
    const sp = mode === 'explode' ? 5 : 2.2;
    spawnDebris(px, py, pz, b.dir.x * rr(0, sp) + rr(-1.5, 1.5) * power, rr(0.5, mode === 'explode' ? 6 : 2.5), b.dir.y * rr(0, sp) + rr(-1.5, 1.5) * power, rr(0.04, 0.16) * Math.min(1.5, Math.sqrt(big)), bColor[Math.floor(rnd() * bColor.length)]);
  }
  for (let i = 0; i < 6 + big * 5; i++) dust(b.x + rr(-b.hx, b.hx), rr(0, 0.3), b.z + rr(-b.hz, b.hz), 1.2 + big * 0.4);
  if (mode === 'explode') {
    b.burning = 1; b.m.material = burntMat;
    for (let i = 0; i < 40 + big * 25; i++) { const a = rnd() * 6.28, u = rr(-1, 1), s = Math.sqrt(1 - u * u), sp = rr(1, 4.5); fire.emit(b.x, b.y0 + b.h * 0.5 + rr(0, 0.5), b.z, Math.cos(a) * s * sp, Math.abs(u) * sp + 1, Math.sin(a) * s * sp, rr(0.6, 1.4), rr(0.5, 0.9), rr(1.8, 3.2) * (0.7 + big * 0.2), [1, 0.75, 0.4, 1], [0.8, 0.12, 0.02, 0.6], 2.5, -0.6); }
    for (let i = 0; i < 60; i++) sparks.emit(b.x, b.y0 + b.h * 0.6, b.z, rr(-6, 6), rr(2, 9), rr(-6, 6), rr(0.5, 1.4), 0.08, 0.04, [1, 0.8, 0.4, 1], [1, 0.3, 0.05, 1], 0.6, 6);
    for (let i = 0; i < 5; i++) smoke.emit(b.x + rr(-0.5, 0.5), b.y0 + b.h * 0.6, b.z + rr(-0.5, 0.5), rr(-1, 1), rr(0.8, 2.5), rr(-1, 1), rr(4, 7), 1.0, 3.5, [0.13, 0.1, 0.09, 0.85], [0.2, 0.18, 0.17, 0.0], 0.4, -0.08);
    impactFlash = 1; impactPos.set(b.x, b.y0 + b.h * 0.6, b.z);
  } else if (rnd() < 0.12) { b.burning = 0.4; }
}
function dust(x, y, z, s = 1) { smoke.emit(x, y, z, rr(-1.2, 1.2) * s, rr(0.2, 0.8) * s, rr(-1.2, 1.2) * s, rr(2, 3.5), 0.4 * s, rr(1.4, 2.4) * s, [0.42, 0.38, 0.34, 0.55], [0.38, 0.35, 0.32, 0], 1.0, -0.05); }
let impactFlash = 0; const impactPos = V3();
function updateBuildings(dt) {
  for (const b of buildings) {
    if (!b.state) continue;
    b.t += dt; const u = clamp(b.t / b.dur, 0, 1);
    if (b.state === 1) {
      const fall = b.mode === 'topple' ? Math.pow(u, 2.2) : u * u;
      b.tilt = b.tiltMax * fall;
      b.sink = b.mode === 'topple' ? smooth(seg(u, 0.55, 1)) * 0.92 : Math.min(0.97, fall * 1.05);
      const ax = V3(b.dir.y, 0, -b.dir.x);
      _q.setFromAxisAngle(ax, b.tilt); b.m.quaternion.setFromAxisAngle(V3(0, 1, 0), b.rotY).premultiply(_q);
      const jit = (1 - u) * 0.03;
      b.m.position.set(b.x + Math.sin(b.t * 50) * jit + b.dir.x * b.h * 0.15 * fall, b.y0 - b.h * b.sink, b.z + Math.cos(b.t * 43) * jit + b.dir.y * b.h * 0.15 * fall);
      // rolling dust + falling chunks during collapse
      if (rnd() < 0.35) dust(b.x + rr(-b.hx, b.hx) * 1.3, rr(0, 0.2), b.z + rr(-b.hz, b.hz) * 1.3, 0.6 + b.h * 0.15);
      if (rnd() < 0.5) { const top = b.y0 + b.h * (1 - b.sink); spawnDebris(b.x + rr(-b.hx, b.hx), top, b.z + rr(-b.hz, b.hz), rr(-1, 1) + b.dir.x, rr(0, 1.5), rr(-1, 1) + b.dir.y, rr(0.03, 0.1), bColor[Math.floor(rnd() * 5)]); }
      if (u >= 1) { b.state = 2; if (b.sink > 0.95) b.m.visible = false; }
    }
    if (b.burning > 0) {
      b.fireT += dt; const k = b.burning * Math.max(0.35, 1 - b.fireT / 25);
      const top = Math.max(0.1, b.y0 + b.h * (1 - b.sink));
      if (rnd() < 0.6 * k) fire.emit(b.x + rr(-b.hx, b.hx) * 0.8, top * rr(0.1, 0.9), b.z + rr(-b.hz, b.hz) * 0.8, rr(-0.2, 0.2), rr(0.6, 1.4), rr(-0.2, 0.2), rr(0.6, 1.2), rr(0.7, 1.1) * (0.5 + b.burning), 0.25, [1, 0.6, 0.25, 0.9], [0.9, 0.15, 0.03, 0.5], 0.5, -0.4);
      if (rnd() < 0.09 * k) smoke.emit(b.x + rr(-b.hx, b.hx) * 0.6, top + 0.4, b.z + rr(-b.hz, b.hz) * 0.6, 0.45 + rr(-0.2, 0.2), rr(0.9, 1.6), 0.2 + rr(-0.2, 0.2), rr(7, 11), 0.8, rr(3, 5), [0.07, 0.06, 0.06, 0.7], [0.2, 0.18, 0.17, 0], 0.1, -0.06);
    }
  }
}

// ---------------------------------------------------------------- animation state
const G = { x: 0.6, z: -15, y: -7.5, yaw: 0, phase: 0, walk: 0, roar: 0, breath: 0, charge: 0, aimYaw: 0, aimPitch: 0, swipe: 0, tailSweep: 0, lastStepSign: 0 };
const beamTarget = V3(); let beamOn = 0; let beamLen = 0;
const camShake = { a: 0 };

function poseGodzilla(t, dt) {
  const w = G.walk; // 0..1 walking blend
  const ph = G.phase;
  const A = 0.36 * w;
  const sL = Math.sin(ph), sR = Math.sin(ph + Math.PI), cL = Math.cos(ph), cR = Math.cos(ph + Math.PI);
  const lL = -A * sL, lR = -A * sR;
  const kL = 0.55 * w * Math.pow(Math.max(0, cL), 1.3) + 0.08, kR = 0.55 * w * Math.pow(Math.max(0, cR), 1.3) + 0.08;
  legL.rotation.set(lL - 0.04, 0, 0); kneeL.rotation.set(kL, 0, 0); ankL.rotation.set(-(lL + kL) + 0.04, 0, 0);
  legR.rotation.set(lR - 0.04, 0, 0); kneeR.rotation.set(kR, 0, 0); ankR.rotation.set(-(lR + kR) + 0.04, 0, 0);
  const extL = LEG * (1 - Math.cos(Math.max(Math.abs(lL), Math.abs(lR)))) + 0.08 * LEG * 0.12;
  const bob = -(extL / S) - 9 * w * Math.abs(Math.cos(ph)) - 18;
  center.position.y = centerY0 + bob;
  // body
  const breathe = Math.sin(t * 1.6) * 0.015;
  upper.rotation.set(0.10 + breathe - G.roar * 0.22 - G.charge * 0.05 + G.breath * 0.05, Math.sin(ph) * 0.06 * w + G.swipe * 0.35 + G.aimYaw * 0.15, Math.sin(ph) * 0.05 * w);
  upper2.rotation.set(0.05 - G.roar * 0.12, G.aimYaw * 0.15 + G.swipe * 0.2, 0);
  lower.rotation.set(0, -Math.sin(ph) * 0.07 * w - G.swipe * 0.15, -Math.sin(ph) * 0.03 * w);
  // neck / head
  const look = Math.sin(t * 0.7) * 0.08 * (1 - G.breath);
  neck.rotation.set(-0.05 - G.roar * 0.22 + G.aimPitch * 0.3, look + G.aimYaw * 0.25, 0);
  neck2.rotation.set(-0.03 - G.roar * 0.2 + G.aimPitch * 0.3, look * 0.5 + G.aimYaw * 0.2, 0);
  neck3.rotation.set(0.04 - G.roar * 0.15 + G.aimPitch * 0.2, G.aimYaw * 0.15, 0);
  head.rotation.set(0.12 - G.roar * 0.25 + G.aimPitch * 0.2 + Math.sin(ph * 2) * 0.03 * w, G.aimYaw * 0.15, Math.sin(t * 25) * 0.015 * G.roar);
  jaw.rotation.set(0.04 + G.roar * 0.55 + G.breath * 0.45 + G.charge * 0.12, 0, 0);
  // arms: lowered, forward, claws
  const armSw = Math.sin(ph + 0.4) * 0.12 * w;
  const raise = G.roar * 0.35;
  armL.rotation.set(0, -0.55 + armSw, -0.75 + raise + G.swipe * 0.4);
  armR.rotation.set(0, 0.55 + armSw, 0.75 - raise + Math.max(0, -G.swipe) * 0);
  elbL.rotation.set(0, -0.25 - raise * 0.4 - G.swipe * 0.3, -0.25); elbR.rotation.set(0, 0.25 + raise * 0.4, 0.25);
  wriL.rotation.set(0, -0.15, -0.3); wriR.rotation.set(0, 0.15, 0.3);
  for (const f of fingers) f.rotation.set(0, 0, (f.name[0] === '左' ? -1 : 1) * (0.35 + G.roar * 0.3));
  // tail: travelling wave + sweep
  for (let i = 0; i < tail.length; i++) {
    const k = i / tail.length;
    tail[i].rotation.set(i < 4 ? 0.06 - 0.04 * w : -0.012 + Math.sin(t * 1.3 - i * 0.4) * 0.01, Math.sin(ph - i * 0.35) * (0.02 + 0.035 * k) * (0.6 + w) + G.tailSweep * 0.075, 0);
  }
}

// world-space probes
const probes = { footL: V3(), footR: V3(), handL: V3(), handR: V3(), chest: V3(), mouth: V3(), tail: [] };
function readProbes() {
  ankL.getWorldPosition(probes.footL); ankR.getWorldPosition(probes.footR);
  wriL.getWorldPosition(probes.handL); wriR.getWorldPosition(probes.handR);
  upper2.getWorldPosition(probes.chest); mouthBone.getWorldPosition(probes.mouth);
  probes.tail = tail.filter((_, i) => i % 2 === 1).map((b) => b.getWorldPosition(V3()));
  const fwd = V3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
  probes.mouth.addScaledVector(fwd, 0.25).y -= 0.05;
}

function collide() {
  const list = [
    [probes.footL, 0.55, 'crush'], [probes.footR, 0.55, 'crush'], [probes.chest, 1.0, 'topple'],
    [probes.handL, 0.45, 'topple'], [probes.handR, 0.45, 'topple'],
    ...probes.tail.map((p, i) => [p, 0.3 + (i < 3 ? 0.25 : 0.1), 'topple']),
  ];
  const lowerC = V3(G.x, 1.5, G.z);
  for (const b of buildings) {
    if (b.state) continue;
    if (Math.abs(b.x - G.x) > 14 || Math.abs(b.z - G.z) > 14) continue;
    for (const [p, r, mode] of list) {
      if (sphereHits(b, p, r)) { const dx = b.x - p.x, dz = b.z - p.z; destroy(b, mode, mode === 'topple' ? dx + (p === probes.chest ? 0 : 0) : dx, dz, 1); break; }
    }
    if (!b.state && sphereHits(b, lowerC, 1.05)) destroy(b, 'topple', b.x - G.x, b.z - G.z + 0.5);
  }
}

// ---------------------------------------------------------------- director
const T_END = 56;
const shots = [];
function shot(a, b, fn) { shots.push({ a, b, fn }); }
const gzPos = () => V3(G.x, 0, G.z);

// timeline of Godzilla behaviour
function direct(t, dt) {
  // emergence 5.5 -> 13
  G.y = lerp(-7.6, 0, smooth(seg(t, 5.5, 12.5)));
  let walking = 0;
  if (t > 6 && t < 13.5) walking = 0.55;             // wading up the slope
  if (t >= 17.2 && t < 29.5) walking = 1;            // march into city
  if (t >= 39.5 && t < 47.5) walking = 1;            // rampage
  G.walk = lerp(G.walk, walking, 1 - Math.exp(-dt * 2.2));
  // roar 13.5 -> 17.2 and 48.5 -> 53
  const roarA = smooth(seg(t, 13.6, 14.4)) * (1 - smooth(seg(t, 16.4, 17.2)));
  const roarB = smooth(seg(t, 48.6, 49.4)) * (1 - smooth(seg(t, 52.8, 53.8)));
  G.roar = Math.max(roarA, roarB);
  // atomic breath: charge 29.5-32.3, fire 32.3-38.6
  G.charge = smooth(seg(t, 29.6, 32.2)) * (1 - smooth(seg(t, 38.4, 39.5)));
  beamOn = t > 32.3 && t < 38.6 ? 1 : 0;
  G.breath = smooth(seg(t, 32.0, 32.4)) * (1 - smooth(seg(t, 38.4, 39.0)));
  // swipe & tail sweep during rampage
  G.swipe = Math.sin(clamp(seg(t, 42.2, 43.6), 0, 1) * Math.PI) * 1.0;
  G.tailSweep = Math.sin(seg(t, 44.0, 47.0) * Math.PI * 2) * 1.0 * (t > 44 && t < 47 ? 1 : 0) + Math.sin(seg(t, 49, 52) * Math.PI * 2) * 0.5 * (t > 49 && t < 52 ? 1 : 0);
  // gait phase & forward motion matched to stance leg
  const T = 2.7; const om = (2 * Math.PI / T) * Math.max(0.0, G.walk > 0.02 ? 1 : 0);
  const prevPh = G.phase;
  G.phase += om * dt * (0.4 + 0.6 * G.walk);
  const v = LEG * 0.36 * Math.abs(Math.cos(G.phase)) * om * (0.4 + 0.6 * G.walk) * G.walk;
  G.z += v * dt;
  // footstep events
  const stepL = Math.floor((G.phase - Math.PI / 2) / Math.PI), stepP = Math.floor((prevPh - Math.PI / 2) / Math.PI);
  if (stepL !== stepP && G.walk > 0.3) {
    const left = stepL % 2 === 0; const fp = left ? probes.footL : probes.footR;
    if (G.y > -0.5) {
      ev('step', 1, { side: left ? 'L' : 'R' });
      camShake.a = Math.max(camShake.a, 0.9);
      for (let i = 0; i < 8; i++) dust(fp.x + rr(-0.5, 0.5), 0.05, fp.z + rr(-0.5, 0.5), 1.1);
      for (let i = 0; i < 10; i++) spawnDebris(fp.x + rr(-0.6, 0.6), 0.05, fp.z + rr(-0.6, 0.6), rr(-1.5, 1.5), rr(1, 3), rr(-1.5, 1.5), rr(0.03, 0.07), 0x4a4846);
    } else {
      ev('splash', 0.8); for (let i = 0; i < 40; i++) spray.emit(fp.x + rr(-0.5, 0.5), -0.3, fp.z + rr(-0.5, 0.5), rr(-1.5, 1.5), rr(2, 5), rr(-1.5, 1.5), rr(0.8, 1.6), 0.3, 1.2, [0.85, 0.9, 0.95, 0.8], [0.8, 0.85, 0.9, 0], 0.8, 4);
    }
  }
  // breath aim
  if (t > 29 && t < 40) {
    const u = seg(t, 32.3, 38.6);
    // sweep: right-near -> left-far -> right-far
    const sx = Math.sin(u * Math.PI * 1.15 + 0.6) * 9 - 0.5;
    const sz = G.z + 9 + u * 7;
    beamTarget.set(G.x + sx, 0.6 + Math.sin(u * 9) * 0.25, sz);
    const dx = beamTarget.x - G.x, dz = beamTarget.z - G.z;
    const tgYaw = Math.atan2(dx, dz); const tgPitch = Math.atan2(5.2 - beamTarget.y, Math.hypot(dx, dz));
    const blend = smooth(seg(t, 30.5, 32.2)) * (1 - smooth(seg(t, 38.8, 40)));
    G.aimYaw = tgYaw * blend; G.aimPitch = (tgPitch - 0.15) * blend * 0.9;
  } else { G.aimYaw *= Math.exp(-dt * 2); G.aimPitch *= Math.exp(-dt * 2); }
  if (t > 13.6 && t < 14.0 && !G.roared1) { G.roared1 = 1; ev('roar', 1); }
  if (t > 48.6 && t < 49 && !G.roared2) { G.roared2 = 1; ev('roar', 1.1); }
  if (t > 29.6 && !G.charged) { G.charged = 1; ev('charge', 1); }
  if (t > 32.3 && !G.fired) { G.fired = 1; ev('beam', 1, { dur: 6.3 }); }
  if (t > 5.5 && !G.emerged) { G.emerged = 1; ev('emerge', 1); }
}

function emergenceFX(t) {
  if (t < 5.3 || t > 16) return;
  const k = t < 13 ? 1 : 1 - seg(t, 13, 16);
  // churning water around body
  const n = Math.floor((t < 12.5 ? 14 : 5) * k);
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.28, r = rr(0.6, 2.6);
    spray.emit(G.x + Math.cos(a) * r, -0.3, G.z + Math.sin(a) * r * 1.3 - 1, Math.cos(a) * rr(0.5, 2), rr(1.5, t < 8 ? 7 : 4), Math.sin(a) * rr(0.5, 2), rr(0.8, 2.0), rr(0.25, 0.6), rr(1.2, 2.6), [0.62, 0.66, 0.7, 0.5], [0.55, 0.6, 0.65, 0], 0.6, 3.5);
  }
  // dripping water off the body
  if (G.y > -6) for (let i = 0; i < 10 * k; i++) {
    const h = rr(0.2, 5.5) + G.y; if (h < 0) continue;
    spray.emit(G.x + rr(-1.3, 1.3), h, G.z + rr(-1.2, 1.5), rr(-0.2, 0.2), rr(-0.5, 0), rr(-0.2, 0.2), rr(0.6, 1.2), 0.06, 0.12, [0.6, 0.66, 0.72, 0.6], [0.6, 0.66, 0.72, 0.2], 0.1, 6);
  }
  // mist
  if (rnd() < 0.3 * k) smoke.emit(G.x + rr(-3, 3), 0.2, G.z + rr(-3, 3), rr(-0.4, 0.4), rr(0.1, 0.4), rr(-0.4, 0.4), rr(4, 7), 1.5, 4, [0.75, 0.72, 0.7, 0.2], [0.85, 0.82, 0.8, 0], 0.3, 0);
}

function beamUpdate(t, dt) {
  const a = beamOn ? Math.min(1, (t - 32.3) / 0.25) * Math.min(1, (38.6 - t) / 0.3) : 0;
  beam.visible = beamOuter.visible = a > 0.01;
  beamMat.uniforms.time.value = t; beamMat.uniforms.alpha.value = a;
  beamLight.intensity = a * 60 + G.charge * 10; beamLight.position.copy(probes.mouth);
  if (!beam.visible) return;
  const from = probes.mouth.clone(); const dir = V3().subVectors(beamTarget, from); let len = dir.length(); dir.normalize();
  // march: stop at first standing building hit
  for (let s = 0.5; s < len; s += 0.25) {
    tmpV.copy(from).addScaledVector(dir, s);
    let hit = null;
    for (const b of buildings) { if (b.state === 2 || Math.abs(b.x - tmpV.x) > 3 || Math.abs(b.z - tmpV.z) > 3) continue; if (sphereHits(b, tmpV, 0.2)) { hit = b; break; } }
    if (hit) { len = s; if (!hit.state) destroy(hit, 'explode', dir.x, dir.z, 1.3); break; }
  }
  beamLen = len;
  const end = from.clone().addScaledVector(dir, len);
  const look = new THREE.Matrix4().lookAt(from, end, V3(0, 1, 0));
  const flick = 1 + Math.sin(t * 90) * 0.08;
  beam.position.copy(from); beam.quaternion.setFromRotationMatrix(look); beam.rotateY(Math.PI); beam.scale.set(0.09 * flick, 0.09 * flick, len);
  beamOuter.position.copy(from); beamOuter.quaternion.copy(beam.quaternion); beamOuter.scale.set(0.24 * flick, 0.24 * flick, len);
  // impact
  for (const b of buildings) { if (b.state || Math.abs(b.x - end.x) > 2 || Math.abs(b.z - end.z) > 2) continue; if (sphereHits(b, end, 0.9)) destroy(b, 'explode', b.x - from.x, b.z - from.z, 1.3); }
  for (let i = 0; i < 10; i++) fire.emit(end.x, end.y, end.z, rr(-3, 3), rr(0.5, 4), rr(-3, 3), rr(0.3, 0.8), 0.5, rr(1.2, 2.2), [1, 0.85, 0.55, 1], [0.9, 0.15, 0.03, 0.5], 2, -1);
  for (let i = 0; i < 6; i++) sparks.emit(end.x, end.y, end.z, rr(-7, 7), rr(1, 8), rr(-7, 7), rr(0.4, 1.0), 0.07, 0.03, [1, 0.8, 0.5, 1], [1, 0.3, 0.05, 1], 0.5, 6);
  if (rnd() < 0.2) smoke.emit(end.x, end.y + 0.3, end.z, rr(-0.6, 0.6), rr(1, 2), rr(-0.6, 0.6), rr(5, 8), 1, 4, [0.1, 0.08, 0.08, 0.8], [0.22, 0.2, 0.2, 0], 0.3, -0.05);
  // particles along beam
  for (let i = 0; i < 6; i++) { const s = rnd() * len; tmpV.copy(from).addScaledVector(dir, s); sparks.emit(tmpV.x, tmpV.y, tmpV.z, rr(-0.4, 0.4), rr(-0.4, 0.4), rr(-0.4, 0.4), rr(0.2, 0.5), rr(0.15, 0.3), 0.05, [1, 0.5, 0.2, 1], [1, 0.2, 0.05, 1], 1, 0); }
  for (let i = 0; i < 3; i++) fire.emit(from.x, from.y, from.z, dir.x * 2 + rr(-0.5, 0.5), dir.y * 2 + rr(-0.5, 0.5), dir.z * 2 + rr(-0.5, 0.5), 0.25, 0.4, 1.0, [1, 0.8, 0.6, 1], [1, 0.2, 0.05, 0.3], 1, 0);
  impactLight.position.copy(end).y += 0.6; impactLight.intensity = Math.max(impactLight.intensity, 40 * a);
  camShake.a = Math.max(camShake.a, 0.35);
}

// ---------------------------------------------------------------- cameras
const camP = V3(), camT = V3();
const cr = (pts, u) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p)), false, 'centripetal'); return c.getPoint(clamp(u, 0, 1)); };
shot(0, 5.5, (t, u) => { camP.copy(cr([[22, 16, 34], [14, 11, 22], [7, 7.5, 12]], smooth(u * 0.9 + 0.05))); camT.set(lerp(-2, 0, u), lerp(1, 1.5, u), lerp(2, -12, u)); camera.fov = 42; });
shot(5.5, 11, (t, u) => { camP.set(lerp(4.6, 3.8, u), lerp(0.35, 0.5, u), lerp(-5.4, -5.9, u)); camT.set(G.x, Math.max(0.6, G.y + 5.0) * smooth(seg(t, 5.5, 11)) + 0.8, G.z); camera.fov = 50; });
shot(11, 13.6, (t, u) => { camP.set(lerp(-9, -7.5, u), lerp(1.2, 1.6, u), lerp(-6, -7, u)); camT.set(G.x, 3.2, G.z - 1); camera.fov = 40; });
shot(13.6, 17.2, (t, u) => { const p = probes.mouth; camP.set(p.x + lerp(3.4, 2.8, u), p.y - 2.2, p.z + lerp(4.6, 4.0, u)); camT.set(p.x, p.y + 0.3, p.z); camera.fov = 38; });
shot(17.2, 23, (t, u) => { camP.set(G.x + 11, lerp(1.8, 2.4, u), G.z + lerp(1, 4, u)); camT.set(G.x, 2.6, G.z + 1); camera.fov = 44; });
shot(23, 29.5, (t, u) => { camP.set(G.x + lerp(2.2, 1.6, u), lerp(0.35, 0.5, u), G.z + lerp(6.5, 5.2, u)); camT.set(G.x, lerp(2.2, 3.5, u), G.z); camera.fov = 58; });
shot(29.5, 32.3, (t, u) => { camP.set(G.x - 3.0, 6.6, G.z - 6.5 + u * 0.6); camT.set(G.x + 1, 3.2, G.z + 10); camera.fov = 45; });
shot(32.3, 35.6, (t, u) => { camP.set(G.x + lerp(-14, -12, u), lerp(5, 5.5, u), G.z + lerp(8, 10, u)); camT.set(G.x + 1.5, 2.5, G.z + 8); camera.fov = 48; });
shot(35.6, 39.5, (t, u) => { camP.set(G.x + lerp(7, 5.5, u), lerp(3.2, 2.8, u), G.z + lerp(4.5, 3.5, u)); camT.set(G.x - 0.5, 3.6, G.z + 3); camera.fov = 52; });
shot(39.5, 44, (t, u) => { const a = lerp(0.9, 0.35, u); camP.set(G.x + Math.sin(a) * 9, lerp(3, 4, u), G.z + Math.cos(a) * 9); camT.set(G.x, 2.8, G.z); camera.fov = 46; });
shot(44, 48.5, (t, u) => { camP.set(G.x - 6, 7.5, G.z - 11 + u * 1.5); camT.set(G.x, 1.5, G.z - 3); camera.fov = 48; });
shot(48.5, T_END, (t, u) => { const k = smooth(u); camP.set(G.x + lerp(-4, -9, k), lerp(1.2, 9, k), G.z + lerp(14, 26, k)); camT.set(G.x, lerp(4, 3, k), G.z); camera.fov = 40; });

function cameraUpdate(t, dt) {
  const s = shots.find((s) => t >= s.a && t < s.b) || shots[shots.length - 1];
  s.fn(t, (t - s.a) / (s.b - s.a));
  camShake.a *= Math.exp(-dt * 3.5);
  const d = camP.distanceTo(gzPos()); const prox = clamp(10 / (d + 2), 0.2, 1.5);
  const k = camShake.a * 0.05 * prox;
  camP.x += (Math.sin(t * 37.3) + Math.sin(t * 61.7)) * k; camP.y += (Math.sin(t * 43.1) + Math.cos(t * 71.3)) * k; camT.x += Math.sin(t * 29.7) * k * 2;
  camP.x += Math.sin(t * 0.7) * 0.03; camP.y += Math.sin(t * 0.9 + 1) * 0.02; // handheld drift
  camera.position.copy(camP); camera.lookAt(camT); camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- frame
let frameNo = 0;
function step(doRender = true) {
  const t = frameNo / FPS; TIME = t;
  direct(t, DT);
  gz.position.set(G.x, G.y, G.z); gz.rotation.y = G.yaw;
  poseGodzilla(t, DT);
  gz.updateMatrixWorld(true);
  readProbes();
  if (G.y > -1) collide();
  emergenceFX(t);
  beamUpdate(t, DT);
  updateBuildings(DT);
  updateDebris(DT);
  smoke.update(DT); fire.update(DT); sparks.update(DT); spray.update(DT);
  // charge glow
  const glow = 0.25 + G.charge * 3.2 + beamOn * 1.2 + Math.sin(t * 30) * 0.3 * G.charge;
  gzMat.emissiveIntensity = glow; eyeMat.emissiveIntensity = 0.4 + G.charge * 3;
  if (G.charge > 0.05) for (let i = 0; i < 4 * G.charge; i++) { const p = probes.chest; sparks.emit(p.x + rr(-0.5, 0.5), p.y + rr(-0.6, 1.6), p.z - rr(0.3, 1.2), rr(-0.3, 0.3), rr(0.5, 1.5), rr(-0.3, 0.3), rr(0.3, 0.7), rr(0.12, 0.25), 0.02, [1, 0.4, 0.15, 1], [1, 0.1, 0.02, 1], 1, -0.5); }
  // fire lights: attach to biggest burning sites near camera
  const burning = buildings.filter((b) => b.burning > 0).sort((a, b) => camera.position.distanceToSquared(V3(a.x, 0, a.z)) - camera.position.distanceToSquared(V3(b.x, 0, b.z)));
  fireLights.forEach((l, i) => { const b = burning[i]; if (b) { l.position.set(b.x, 0.8, b.z); l.intensity = 9 * b.burning * (0.8 + 0.2 * Math.sin(t * 13 + i * 3) + 0.1 * Math.sin(t * 31 + i)); } else l.intensity = 0; });
  impactFlash *= Math.exp(-DT * 6); impactLight.intensity *= Math.exp(-DT * 8); impactLight.intensity = Math.max(impactLight.intensity, impactFlash * 50); if (impactFlash > 0.5) impactLight.position.copy(impactPos);
  // smoke darkening of ambient as city burns
  const destroyed = buildings.filter((b) => b.state).length;
  const dark = clamp(destroyed / 140, 0, 0.45);
  sun.intensity = 3.2 * (1 - dark * 0.6); hemi.intensity = 0.9 * (1 - dark * 0.5);
  smoke.mesh.material.uniforms.lightCol.value.setRGB(1, 0.92 - dark * 0.2, 0.85 - dark * 0.3);
  // water motion
  waterNormal.offset.set(t * 0.01, t * 0.016);
  // shadow follows the action
  sun.target.position.set(G.x, 0, G.z + 4); sun.position.copy(sun.target.position).addScaledVector(sunDir, 60);
  cameraUpdate(t, DT);
  // post
  finish.uniforms.time.value = t;
  finish.uniforms.fade.value = Math.max(1 - smooth(seg(t, 0, 1.5)), smooth(seg(t, T_END - 1.0, T_END)) * 0.0 + (t > 53.2 ? smooth(seg(t, 53.2, 54.2)) * 0.82 : 0));
  finish.uniforms.titleA.value = smooth(seg(t, 53.6, 54.6)) * (1 - smooth(seg(t, T_END - 0.6, T_END)));
  if (t > T_END - 0.6) finish.uniforms.fade.value = Math.max(finish.uniforms.fade.value, smooth(seg(t, T_END - 0.6, T_END)));
  if (doRender) composer.render();
  frameNo++;
}
window.TOTAL = Math.round(T_END * FPS);
window.renderTo = (n) => { while (frameNo < n) step(false); step(true); return frameNo; };
window.grab = (q = 0.93) => renderer.domElement.toDataURL('image/jpeg', q);
window.READY = true;
