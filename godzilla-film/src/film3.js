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
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color(0x1d2230);
scene.fog = new THREE.FogExp2(FOG, 0.016);
const camera = new THREE.PerspectiveCamera(45, W / H, 0.05, 400);

// ---------------------------------------------------------------- pre-dawn -> sunrise sky / light
const sky = new Sky(); sky.scale.setScalar(350); sky.material.fog = false; scene.add(sky);
const su = sky.material.uniforms; su.turbidity.value = 3; su.rayleigh.value = 2.2; su.mieCoefficient.value = 0.0012; su.mieDirectionalG.value = 0.7;
const sunDir = V3(-0.35, -0.1, -1).normalize();
const sunAz = new THREE.Vector2(-0.35, -1).normalize();
function setSunElev(deg) { const e = THREE.MathUtils.degToRad(deg); sunDir.set(sunAz.x * Math.cos(e), Math.sin(e), sunAz.y * Math.cos(e)).normalize(); su.sunPosition.value.copy(sunDir); }
setSunElev(-6);
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); const envSky = new Sky(); envSky.scale.setScalar(100); envScene.add(envSky);
Object.assign(envSky.material.uniforms.turbidity, { value: 5 }); envSky.material.uniforms.rayleigh.value = 2.4;
let envRT = null;
function updateEnv() { envSky.material.uniforms.sunPosition.value.copy(sunDir); const rt = pmrem.fromScene(envScene, 0.04); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; }
scene.environmentIntensity = 0.35;
const hemi = new THREE.HemisphereLight(0x3a4a70, 0x2a1a10, 0.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xff9050, 0);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 140;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
const moonL = new THREE.DirectionalLight(0x8ea8ff, 0.7); moonL.position.set(20, 30, 25); scene.add(moonL);
const fill = new THREE.DirectionalLight(0xff7a3a, 0.3); fill.position.set(-10, 3, 20); scene.add(fill);
const fireLights = [];
for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xff6a20, 0, 10, 1.5); scene.add(l); fireLights.push(l); }
const beamLight = new THREE.PointLight(0xff5530, 0, 16, 1.5); scene.add(beamLight);
const impactLight = new THREE.PointLight(0xffa040, 0, 14, 1.4); scene.add(impactLight);
const hitLight = new THREE.PointLight(0xffb060, 0, 10, 1.5); scene.add(hitLight);
const maserLight = new THREE.PointLight(0x60a0ff, 0, 14, 1.4); scene.add(maserLight);
const spot = new THREE.SpotLight(0xc8d8ff, 240, 60, 0.16, 0.6, 1.2); scene.add(spot, spot.target);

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
      uniforms: { map: { value: texture }, fogColor: { value: FOG }, fogDensity: { value: 0.016 }, lightCol: { value: new THREE.Color(1, 1, 1) } },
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
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.75, 0.6, 0.7); composer.addPass(bloom);
composer.addPass(new OutputPass());
const titleTex = canvasTex(1024, (g, s) => {
  g.clearRect(0, 0, s, s); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.font = '900 150px "DejaVu Sans", sans-serif'; g.shadowColor = 'rgba(255,60,20,0.9)'; g.shadowBlur = 30;
  g.fillText('GODZILLA', s / 2, s / 2 - 40); g.shadowBlur = 0; g.font = '600 38px "DejaVu Sans", sans-serif'; g.fillStyle = '#ddd';
  g.fillText('P A R T   I I I   —   D A W N', s / 2, s / 2 + 75); g.font = '500 30px "DejaVu Sans", sans-serif'; g.fillStyle = '#bbb'; g.fillText('T H E   E N D', s / 2, s / 2 + 150);
});
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, fade: { value: 0 }, box: { value: 0.12 }, title: { value: titleTex }, titleA: { value: 0 }, flash: { value: 0 }, aspect: { value: W / H } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D title; uniform float time, fade, box, titleA, aspect, flash; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 uv=vUv; vec2 ca=(uv-0.5)*0.0025; vec3 c; c.r=texture2D(tDiffuse,uv+ca).r; c.g=texture2D(tDiffuse,uv).g; c.b=texture2D(tDiffuse,uv-ca).b;
      vec2 d=uv-0.5; d.x*=aspect; c*=1.0-0.42*smoothstep(0.35,1.0,length(d));
      c+= (h(uv*vec2(1280.0,720.0)+fract(time*7.13)*100.0)-0.5)*0.045;
      c=mix(c, c*vec3(1.04,0.98,0.92), 0.6);
      vec2 tuv=vec2((uv.x-0.5)*aspect*0.85+0.5, (uv.y-0.5)*0.85+0.5); vec4 t=texture2D(title,tuv); c=mix(c,vec3(1.0,0.85,0.7),flash); c*=1.0-fade; c=mix(c,t.rgb,t.a*titleA); if(uv.y<box*0.5||uv.y>1.0-box*0.5) c=vec3(0.0); gl_FragColor=vec4(c,1.0); }`,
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
const G = { x: 0.6, z: -15, y: 0, yaw: 0, phase: 0, walk: 0, roar: 0, breath: 0, charge: 0, aimYaw: 0, aimPitch: 0, swipe: 0, tailSweep: 0, lastStepSign: 0 };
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

// ================================================================ PART 3 — DAWN
const T_END = 180;
const GZ0 = 38.54; // where part 2 ended
// stars
const starMat = new THREE.PointsMaterial({ color: 0xaab4d0, size: 1.2, sizeAttenuation: false, fog: false, transparent: true });
{ const sg = new THREE.BufferGeometry(); const sp = []; for (let i = 0; i < 1500; i++) { const a = rnd() * 6.28, e = rr(0.12, 1.4); sp.push(Math.cos(a) * Math.cos(e) * 300, Math.sin(e) * 300, Math.sin(a) * Math.cos(e) * 300); } sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); scene.add(new THREE.Points(sg, starMat)); }
cityMat.emissiveMap = cityTex; cityMat.emissive.set(0xffc080); cityMat.emissiveIntensity = 0.14;

// ---------------------------------------------------------------- ruins from parts 1 & 2
for (const b of buildings) {
  const p1 = Math.abs(b.x - 0.6) < 3.2 && b.z > -5 && b.z < GZ0 + 0.5;
  const sweep = b.z > 10 && b.z < 28 && Math.abs(b.x) < 10 && rnd() < 0.35;
  const ring = Math.hypot(b.x - 0.6, b.z - GZ0) < 15;
  if (p1 || sweep || ring) {
    b.state = 2; b.sink = ring ? rr(0.75, 1.0) : rr(0.55, 0.97); b.m.material = burntMat;
    b.m.position.y = b.y0 - b.h * b.sink; b.m.rotation.x = rr(-0.2, 0.2); b.m.rotation.z = rr(-0.25, 0.25);
    if (b.sink > 0.98) b.m.visible = false;
    b.burning = rnd() < 0.3 ? rr(0.25, 0.7) : 0; b.fireT = rr(5, 20);
    if (rnd() < 0.5) for (let i = 0; i < 3; i++) spawnDebris(b.x + rr(-b.hx, b.hx), 0.05, b.z + rr(-b.hz, b.hz), 0, 0, 0, rr(0.04, 0.12), bColor[Math.floor(rnd() * 5)]);
  }
}
// settle the scattered debris instantly
for (let i = 0; i < 60; i++) updateDebris(0.1);

// ---------------------------------------------------------------- generic helpers
const olive = new THREE.MeshStandardMaterial({ color: 0x4d5536, roughness: 0.8, metalness: 0.2 });
const darkOlive = new THREE.MeshStandardMaterial({ color: 0x353a26, roughness: 0.8, metalness: 0.2 });
const wreckMat = new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 1 });
const metal = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.3, metalness: 0.8 });
const heliMat = new THREE.MeshStandardMaterial({ color: 0x3c4434, roughness: 0.6, metalness: 0.3 });
function boom(p, s = 1, ground = false) {
  for (let i = 0; i < 30 * s; i++) { const a = rnd() * 6.28, b = ground ? rr(0.2, 1) : rr(-1, 1), v = rr(1, 3.5) * s; fire.emit(p.x, p.y, p.z, Math.cos(a) * v, Math.abs(b) * v + (ground ? 1 : 0), Math.sin(a) * v, rr(0.4, 1.0), 0.3 * s, rr(1.0, 2.0) * s, [1, 0.85, 0.5, 1], [0.85, 0.15, 0.02, 0.5], 2.5, -0.5); }
  for (let i = 0; i < 30 * s; i++) sparks.emit(p.x, p.y, p.z, rr(-6, 6), rr(0, 8), rr(-6, 6), rr(0.4, 1.2), 0.06, 0.03, [1, 0.8, 0.4, 1], [1, 0.3, 0.05, 1], 0.5, 6);
  for (let i = 0; i < 5 * s; i++) smoke.emit(p.x + rr(-0.3, 0.3), p.y + 0.2, p.z + rr(-0.3, 0.3), rr(-0.6, 0.6), rr(0.6, 1.6), rr(-0.6, 0.6), rr(4, 7), 0.6, 2.8 * s, [0.1, 0.09, 0.08, 0.8], [0.22, 0.2, 0.19, 0], 0.4, -0.06);
  hitLight.position.copy(p); hitLight.intensity = Math.max(hitLight.intensity, 30 * s);
}
const tmpQ = new THREE.Quaternion();
function segDist(p, a, dir, len) { const rel = V3().subVectors(p, a); const t = clamp(rel.dot(dir), 0, len); return rel.addScaledVector(dir, -t).length(); }

// ---------------------------------------------------------------- tanks
const tanks = []; const headlights = [];
function makeTank() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.56), olive); hull.position.y = 0.09; g.add(hull);
  for (const sx of [-1, 1]) { const tr = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.6), darkOlive); tr.position.set(sx * 0.17, 0.05, 0); g.add(tr); }
  const turret = new THREE.Group(); turret.position.y = 0.17; g.add(turret);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.26), olive); turret.add(tb);
  const gun = new THREE.Group(); gun.position.set(0, 0.01, 0.1); turret.add(gun);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.36, 8), darkOlive); barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.18; gun.add(barrel);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  for (const sx of [-1, 1]) { const hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff2c0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); hl.scale.setScalar(0.22); hl.position.set(sx * 0.11, 0.12, 0.3); g.add(hl); headlights.push(hl); }
  g.scale.setScalar(1.4); scene.add(g); return { g, turret, gun, parts: g.children };
}
function addTank(sx, sz, ex, ez, t0, dur) {
  const t = makeTank(); Object.assign(t, { s: V3(sx, 0, sz), e: V3(ex, 0, ez), t0, dur, alive: true, nextFire: 0, p: V3(sx, 0, sz), heading: Math.atan2(ex - sx, ez - sz), vy: 0, dead: 0 });
  t.g.position.copy(t.s); t.g.rotation.y = t.heading; tanks.push(t);
}
// front line (in the path of Godzilla's advance), flanks
{
  const zl = GZ0 + 9.5;
  const xs = [-7.5, -5.2, -2.8, -0.6, 1.6, 3.8, 6.0, 8.4];
  xs.forEach((x, i) => addTank(x + rr(-0.4, 0.4), GZ0 + 13 + rr(0, 0.6), x, zl + rr(-0.4, 0.4) + (Math.abs(x - 0.6) < 3 ? -2.4 : 0), 12 + i * 0.6, 9));
  addTank(-13, GZ0 + 2, -9.5, GZ0 + 1.0, 15, 8); addTank(-13.5, GZ0 - 1.5, -9.8, GZ0 - 2.6, 16, 8);
  addTank(14, GZ0 + 3, 10.2, GZ0 + 2.2, 15.5, 8); addTank(14.5, GZ0 - 1, 10.5, GZ0 - 1.8, 16.5, 8);
  // rear group for the tail sweep
  addTank(-3, GZ0 - 12, -2.0, GZ0 - 2.0, 18, 10); addTank(2.5, GZ0 - 12.5, 3.4, GZ0 - 2.6, 18.5, 10);
}
const shells = [];
function fireTank(t, tp) {
  const muzzle = V3(0, 0, 0.36).applyMatrix4(t.gun.matrixWorld);
  boom(muzzle, 0.12); fire.emit(muzzle.x, muzzle.y, muzzle.z, 0, 0.3, 0, 0.15, 0.4, 0.2, [1, 0.9, 0.6, 1], [1, 0.4, 0.1, 0.5], 0, 0);
  for (let i = 0; i < 4; i++) smoke.emit(muzzle.x, muzzle.y, muzzle.z, rr(-0.3, 0.3), rr(0.1, 0.4), rr(-0.3, 0.3), rr(1.5, 2.5), 0.15, 0.7, [0.5, 0.48, 0.45, 0.5], [0.4, 0.4, 0.4, 0], 1, -0.05);
  shells.push({ p: muzzle, v: V3().subVectors(tp, muzzle).normalize().multiplyScalar(28), tp: tp.clone(), life: 0 });
  ev('cannon', 0.5, { x: +(t.p.x - G.x).toFixed(1) });
}
function killTank(t, vy = 3, dir = V3()) {
  if (!t.alive) return; t.alive = false; t.dead = 0.001; t.vy = vy; t.vel = dir.clone().multiplyScalar(1.5);
  t.g.traverse((o) => { if (o.isMesh) o.material = wreckMat; });
  const p = t.g.position.clone().setY(0.2); boom(p, 0.6, true); ev('tankboom', 0.8, { x: +(t.p.x - G.x).toFixed(1) });
  spawnDebris(p.x, 0.25, p.z, rr(-2, 2), rr(3, 6), rr(-2, 2), 0.12, 0x353a26);
  for (let i = 0; i < 8; i++) spawnDebris(p.x, 0.2, p.z, rr(-3, 3), rr(1, 4), rr(-3, 3), rr(0.03, 0.06), 0x4d5536);
  t.turret.visible = false; t.burn = 1;
}
function updateTanks(t, dt) {
  const chest = probes.chest;
  for (const k of tanks) {
    if (k.alive) {
      const u = smooth(seg(t, k.t0, k.t0 + k.dur));
      k.p.lerpVectors(k.s, k.e, u); k.g.position.copy(k.p); k.g.position.y = u > 0 && u < 1 ? Math.abs(Math.sin(t * 30)) * 0.004 : 0;
      if (u > 0.02 && u < 0.98 && rnd() < 0.3) dust(k.p.x + rr(-0.2, 0.2), 0.05, k.p.z + rr(-0.2, 0.2), 0.25);
      if (u > 0.01 && !k.engine) { k.engine = 1; if (tanks.indexOf(k) % 4 === 0) ev('tank', 0.5, { dur: k.dur }); }
      // aim
      k.g.updateMatrixWorld(true);
      const local = k.g.worldToLocal(chest.clone());
      const yaw = Math.atan2(local.x, local.z); k.turret.rotation.y = lerp(k.turret.rotation.y, u > 0.6 ? yaw : 0, 1 - Math.exp(-dt * 2));
      const pitch = Math.atan2(local.y - 0.18, Math.hypot(local.x, local.z)); k.gun.rotation.x = lerp(k.gun.rotation.x, u > 0.6 ? -pitch : 0, 1 - Math.exp(-dt * 2));
      // fire windows
      const firing = (t > 26 && t < 44) || (t > 46 && t < 58.5);
      if (firing && u >= 1 && t > k.nextFire) { k.nextFire = t + rr(1.2, 2.6); if (k.nextFire - t < 3) { const tgts = [upper, upper2, neck, lower]; const tp = tgts[Math.floor(rnd() * 4)].getWorldPosition(V3()).add(V3(rr(-0.4, 0.4), rr(-0.3, 0.5), rr(-0.2, 0.3))); fireTank(k, tp); } }
      // stomped / swept
      for (const [p, r] of [[probes.footL, 0.65], [probes.footR, 0.65]]) if (p.y < 1.0 && Math.hypot(p.x - k.p.x, p.z - k.p.z) < r) { killTank(k, 0.3); k.flat = 1; break; }
      if (k.alive) for (let i = 0; i < probes.tail.length; i++) { const p = probes.tail[i]; if (p.y < 1.2 && Math.hypot(p.x - k.p.x, p.z - k.p.z) < 0.7) { killTank(k, 5, V3(k.p.x - G.x, 0, k.p.z - G.z).normalize().multiplyScalar(4)); break; } }
    } else {
      k.dead += dt;
      if (k.flat) { k.g.scale.y = Math.max(0.25, 1 - k.dead * 8); }
      else if (k.g.position.y > 0 || k.vy > 0) { k.vy -= 9.8 * 0.6 * dt; k.g.position.y = Math.max(0, k.g.position.y + k.vy * dt); k.g.position.addScaledVector(k.vel, dt); k.g.rotation.x += dt * 3; k.g.rotation.z += dt * 2; if (k.g.position.y === 0) { k.vy = 0; k.vel.set(0, 0, 0); } }
      if (k.burn > 0) { k.burn = Math.max(0.3, 1 - k.dead / 30); if (rnd() < 0.5 * k.burn) fire.emit(k.g.position.x, 0.2, k.g.position.z, rr(-0.1, 0.1), rr(0.5, 1), rr(-0.1, 0.1), rr(0.4, 0.8), 0.3, 0.1, [1, 0.6, 0.25, 0.9], [0.9, 0.15, 0.03, 0.5], 0.5, -0.4); if (rnd() < 0.12) smoke.emit(k.g.position.x, 0.4, k.g.position.z, 0.3, rr(0.6, 1.2), 0.1, rr(5, 8), 0.4, 2.5, [0.07, 0.06, 0.06, 0.7], [0.2, 0.18, 0.17, 0], 0.1, -0.06); }
    }
  }
  for (const s of shells) {
    if (s.dead) continue; s.life += dt;
    const prev = s.p.clone(); s.p.addScaledVector(s.v, dt);
    for (let i = 0; i < 3; i++) { tmpV.lerpVectors(prev, s.p, i / 3); sparks.emit(tmpV.x, tmpV.y, tmpV.z, 0, 0, 0, 0.08, 0.07, 0.03, [1, 0.85, 0.5, 1], [1, 0.4, 0.1, 1], 0, 0); }
    if (s.p.distanceTo(s.tp) < 0.6 || s.life > 2) { s.dead = true; boom(s.p, 0.35); ev('hit', 0.35, { x: +(s.p.x - G.x).toFixed(1) }); G.flinch = Math.min(1, G.flinch + 0.15); }
  }
}

// ---------------------------------------------------------------- helicopters
const helis = [];
function makeHeli() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), heliMat); body.scale.set(0.1, 0.09, 0.2); g.add(body);
  const boomM = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.32, 6), heliMat); boomM.rotation.x = Math.PI / 2; boomM.position.set(0, 0.02, -0.3); g.add(boomM);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.08, 0.05), heliMat); fin.position.set(0, 0.06, -0.45); g.add(fin);
  const pods = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.06), heliMat); pods.position.set(0, -0.03, 0.02); g.add(pods);
  const rotor = new THREE.Group(); rotor.position.y = 0.1; g.add(rotor);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x111111, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.004, 0.025), bladeMat); b.rotation.y = i * Math.PI / 4; rotor.add(b); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.12, depthWrite: false })); disc.rotation.x = -Math.PI / 2; rotor.add(disc);
  const light = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3030, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); light.scale.setScalar(0.12); light.position.set(0, -0.08, 0); g.add(light);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.visible = false; scene.add(g); return { g, rotor, light };
}
function addHeli(t0, phi, R, h, w, fires) { const k = makeHeli(); Object.assign(k, { t0, phi, R, h, w, fires: [...fires], alive: true, p: V3(), v: V3(), wreck: null }); helis.push(k); }
addHeli(7.5, 0.6, 8.5, 5.2, 0.11, [28.5, 33.5, 39.5]);
addHeli(8.2, -0.5, 9.5, 6.0, -0.09, [29.5, 36, 41]);
addHeli(9.0, 1.4, 10.5, 4.6, 0.08, [31, 38, 47.5]);
addHeli(9.6, -1.5, 9.0, 5.6, -0.1, [32, 40, 49]);
function heliPos(k, t, out) {
  const e = smooth(seg(t, k.t0, k.t0 + 7)); const a = k.phi + k.w * (t - k.t0);
  const r = lerp(34, k.R, e);
  return out.set(G.x + Math.sin(a) * r, lerp(10, k.h, e) + Math.sin(t * 0.9 + k.phi * 3) * 0.25, G.z + Math.cos(a) * r);
}
const missiles = [];
const missileGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6); missileGeo.rotateX(Math.PI / 2);
const missileMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
const missileMeshes = []; for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(missileGeo, missileMat); m.visible = false; scene.add(m); missileMeshes.push(m); }
function launchMissile(from, vel) {
  const targets = [upper2, upper, neck, lower, armL, armR];
  missiles.push({ p: from.clone(), v: vel.clone(), tb: targets[Math.floor(rnd() * targets.length)], off: V3(rr(-0.4, 0.4), rr(-0.4, 0.4), rr(-0.2, 0.4)), life: 0 });
  ev('missile', 0.5, { x: +(from.x - G.x).toFixed(1) });
}
function killHeli(k) {
  if (!k.alive) return; k.alive = false; ev('jetboom', 0.9, { x: +(k.p.x - G.x).toFixed(1) }); boom(k.p, 1.1);
  for (let i = 0; i < 15; i++) spawnDebris(k.p.x, k.p.y, k.p.z, rr(-3, 3), rr(-1, 3), rr(-3, 3), rr(0.02, 0.05), 0x3c4434);
  k.wreck = { v: V3(rr(-1, 1), 1, rr(-1, 1)).add(V3().subVectors(k.p, gzPos()).setY(0).normalize().multiplyScalar(2)), spin: rr(6, 10) };
  impactFlash = 1; impactPos.copy(k.p);
}
function updateHelis(t, dt) {
  for (const k of helis) {
    if (t < k.t0) continue;
    if (k.alive) {
      if (!k.ev) { k.ev = 1; ev('heli', 0.6, { dur: 60 }); }
      const prev = k.p.clone(); heliPos(k, t, k.p); k.v.subVectors(k.p, prev).divideScalar(dt);
      k.g.visible = true; k.g.position.copy(k.p);
      k.g.lookAt(G.x, k.p.y - 0.4, G.z); const side = k.v.clone().applyQuaternion(k.g.quaternion.clone().invert()).x; k.g.rotateZ(clamp(-side * 0.08, -0.4, 0.4)); k.g.rotateX(0.12);
      k.rotor.rotation.y += dt * 40; k.light.material.opacity = Math.sin(t * 6 + k.phi) > 0.6 ? 1 : 0.15;
      while (k.fires.length && t >= k.fires[0]) { k.fires.shift(); for (let i = 0; i < 2; i++) launchMissile(k.p.clone().add(V3(i ? 0.12 : -0.12, -0.04, 0)), V3().subVectors(gzPos().setY(4), k.p).normalize().multiplyScalar(6)); }
      if (probes.handL.distanceTo(k.p) < 1.1 || probes.handR.distanceTo(k.p) < 1.1) killHeli(k);
    } else if (!k.wreck.done) {
      const w = k.wreck; w.v.y -= 9.8 * 0.55 * dt; k.p.addScaledVector(w.v, dt); k.g.position.copy(k.p); k.g.rotation.y += w.spin * dt; k.g.rotation.x += dt * 0.8; k.rotor.rotation.y += dt * 20;
      for (let i = 0; i < 2; i++) fire.emit(k.p.x, k.p.y, k.p.z, rr(-0.3, 0.3), rr(0, 0.4), rr(-0.3, 0.3), rr(0.3, 0.6), 0.3, 0.7, [1, 0.7, 0.3, 1], [0.8, 0.15, 0.02, 0.4], 1, -0.5);
      smoke.emit(k.p.x, k.p.y, k.p.z, 0, 0.2, 0, rr(3, 5), 0.25, 1.4, [0.08, 0.07, 0.07, 0.8], [0.2, 0.18, 0.18, 0], 0.5, -0.05);
      let hit = k.p.y < 0.15; if (!hit) for (const b of buildings) { if (b.state === 2 || Math.abs(b.x - k.p.x) > 2 || Math.abs(b.z - k.p.z) > 2) continue; if (sphereHits(b, k.p, 0.25)) { hit = true; break; } }
      if (hit) { w.done = true; k.g.visible = false; ev('bigboom', 1, { x: +(k.p.x - G.x).toFixed(1) }); boom(V3(k.p.x, Math.max(0.3, k.p.y), k.p.z), 1.6, true); for (const b of buildings) if (!b.state && Math.hypot(b.x - k.p.x, b.z - k.p.z) < 1.4) destroy(b, 'explode', b.x - k.p.x, b.z - k.p.z, 1); impactFlash = 1.2; impactPos.copy(k.p); }
    }
  }
  for (const m of missiles) {
    if (m.dead) continue; m.life += dt;
    const tp = m.tb.getWorldPosition(V3()).add(m.off);
    m.v.lerp(V3().subVectors(tp, m.p).normalize().multiplyScalar(14), 1 - Math.exp(-dt * (2 + m.life * 6))); m.p.addScaledVector(m.v, dt);
    for (let k = 0; k < 2; k++) smoke.emit(m.p.x, m.p.y, m.p.z, rr(-0.1, 0.1), rr(-0.1, 0.1), rr(-0.1, 0.1), rr(1.2, 2.2), 0.08, 0.45, [0.75, 0.74, 0.72, 0.45], [0.5, 0.5, 0.5, 0], 1.5, -0.05);
    fire.emit(m.p.x, m.p.y, m.p.z, 0, 0, 0, 0.12, 0.12, 0.05, [1, 0.8, 0.5, 1], [1, 0.4, 0.1, 0.5], 0, 0);
    if (m.p.distanceTo(tp) < 0.35 || m.life > 4) { m.dead = true; ev('hit', 0.6, { x: +(m.p.x - G.x).toFixed(1) }); boom(m.p, 0.7); G.flinch = Math.min(1.2, G.flinch + 0.4); camShake.a = Math.max(camShake.a, 0.4); }
  }
  const live = missiles.filter((x) => !x.dead);
  missileMeshes.forEach((mm, i) => { const m = live[i]; if (m) { mm.visible = true; mm.position.copy(m.p); mm.lookAt(V3().addVectors(m.p, m.v)); } else mm.visible = false; });
}

// ---------------------------------------------------------------- maser cannons
const masers = [];
const maserBeamMat = new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, alpha: { value: 1 } },
  vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float time; uniform float alpha; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ float f=abs(dot(vN,vV)); float core=pow(f,3.0); float n=0.7+0.3*sin(vUv.y*120.0-time*80.0);
    vec3 c=mix(vec3(0.15,0.45,1.0),vec3(0.85,0.95,1.0),core)*(1.4+3.0*core)*n; gl_FragColor=vec4(c*alpha*f,1.0); }`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
});
const segGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); segGeo.translate(0, 0.5, 0); segGeo.rotateX(Math.PI / 2);
function makeMaser() {
  const g = new THREE.Group();
  const truck = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.7), olive); truck.position.y = 0.1; g.add(truck);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.16), darkOlive); cab.position.set(0, 0.2, 0.28); g.add(cab);
  const mast = new THREE.Group(); mast.position.set(0, 0.16, -0.1); g.add(mast);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.5, 8), metal); arm.position.y = 0.25; mast.add(arm);
  const head = new THREE.Group(); head.position.y = 0.5; mast.add(head);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 10, 0, Math.PI * 2, 0, 0.85), metal); dish.material = metal; dish.rotation.x = -Math.PI / 2; dish.position.z = 0.05; dish.scale.set(1, 1, 0.6); head.add(dish);
  dish.material.side = THREE.DoubleSide;
  const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), metal); emitter.rotation.x = Math.PI / 2; emitter.position.z = 0.12; head.add(emitter);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x6aa8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); glow.scale.setScalar(0.7); glow.position.z = 0.25; head.add(glow);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const core = new THREE.Mesh(segGeo, maserBeamMat); core.frustumCulled = false; core.visible = false; scene.add(core);
  const bolts = []; for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(segGeo, maserBeamMat); s.frustumCulled = false; s.visible = false; scene.add(s); bolts.push(s); }
  scene.add(g); return { g, mast, head, glow, core, bolts };
}
function addMaser(sx, sz, ex, ez, t0) { const m = makeMaser(); Object.assign(m, { s: V3(sx, 0, sz), e: V3(ex, 0, ez), t0, alive: true, p: V3(sx, 0, sz), fireA: 80 + masers.length * 0.8, fireB: 106 + masers.length * 2.4 }); m.g.position.copy(m.s); m.g.rotation.y = Math.atan2(ex - sx, ez - sz); masers.push(m); }
function placeSeg(mesh, a, b, r) { mesh.position.copy(a); mesh.lookAt(b); mesh.scale.set(r, r, a.distanceTo(b)); }
function killMaser(m) {
  if (!m.alive) return; m.alive = false; ev('bigboom', 1.2, { x: +(m.p.x - G.x).toFixed(1) });
  const p = m.p.clone().setY(0.4); boom(p, 1.8, true); m.g.traverse((o) => { if (o.isMesh) o.material = wreckMat; }); m.head.visible = false; m.glow.visible = false;
  for (let i = 0; i < 20; i++) spawnDebris(p.x, 0.4, p.z, rr(-4, 4), rr(2, 7), rr(-4, 4), rr(0.03, 0.09), 0xc8ccd2);
  m.core.visible = false; m.bolts.forEach((b) => (b.visible = false)); m.burn = 1; impactFlash = 1.4; impactPos.copy(p);
}
function updateMasers(t, dt) {
  maserBeamMat.uniforms.time.value = t;
  let anyFire = 0; maserLight.intensity = 0;
  for (const m of masers) {
    if (m.alive) {
      const u = smooth(seg(t, m.t0, m.t0 + 7)); m.p.lerpVectors(m.s, m.e, u); m.g.position.copy(m.p);
      if (u > 0.02 && u < 0.98 && rnd() < 0.3) dust(m.p.x, 0.05, m.p.z, 0.3);
      // raise mast & aim dish
      const raise = smooth(seg(t, m.t0 + 7, m.t0 + 9.5));
      m.mast.rotation.x = (1 - raise) * 1.3;
      m.g.updateMatrixWorld(true);
      const tgt = upper2.getWorldPosition(V3());
      const hp = m.head.getWorldPosition(V3());
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(tgt, hp, V3(0, 1, 0)));
      const parentQ = m.head.parent.getWorldQuaternion(new THREE.Quaternion());
      if (raise > 0.5) m.head.quaternion.slerp(parentQ.invert().multiply(q), 1 - Math.exp(-dt * 3));
      const firing = t > m.fireA && t < m.fireB;
      const pre = smooth(seg(t, m.fireA - 1.5, m.fireA));
      m.glow.material.opacity = firing ? 1 : pre * 0.8; m.glow.scale.setScalar(firing ? 0.7 + Math.sin(t * 40) * 0.15 : 0.5);
      if (firing) {
        anyFire++;
        const a = V3(0, 0, 0.25).applyMatrix4(m.head.matrixWorld);
        const hitP = tgt.clone().add(V3(Math.sin(t * 3 + m.t0) * 0.3, Math.sin(t * 2.3) * 0.4, 0));
        m.core.visible = true; placeSeg(m.core, a, hitP, 0.05 + Math.sin(t * 60) * 0.01);
        // jagged lightning
        if (!m.pts || frameNo % 2 === 0) { m.pts = [a.clone()]; for (let i = 1; i < 7; i++) { const p = V3().lerpVectors(a, hitP, i / 7); p.add(V3(rr(-0.35, 0.35), rr(-0.35, 0.35), rr(-0.35, 0.35))); m.pts.push(p); } m.pts.push(hitP.clone()); }
        m.bolts.forEach((b, i) => { b.visible = true; placeSeg(b, m.pts[i], m.pts[i + 1], 0.018); });
        for (let i = 0; i < 8; i++) sparks.emit(hitP.x, hitP.y, hitP.z, rr(-4, 4), rr(-2, 5), rr(-4, 4), rr(0.2, 0.6), 0.08, 0.03, [0.7, 0.85, 1, 1], [0.2, 0.5, 1, 1], 0.8, 4);
        if (rnd() < 0.3) smoke.emit(hitP.x, hitP.y, hitP.z, rr(-0.3, 0.3), rr(0.3, 0.8), rr(-0.3, 0.3), rr(1.5, 3), 0.3, 1.4, [0.3, 0.32, 0.38, 0.5], [0.3, 0.3, 0.32, 0], 0.6, -0.05);
        maserLight.position.copy(hitP); maserLight.intensity += 25;
        if (!m.evF) { m.evF = 1; ev('maser', 0.8, { dur: +(m.fireB - m.fireA).toFixed(1), x: +(m.p.x - G.x).toFixed(1) }); }
      } else { m.core.visible = false; m.bolts.forEach((b) => (b.visible = false)); }
    } else if (m.burn) { if (rnd() < 0.6) fire.emit(m.p.x + rr(-0.2, 0.2), 0.3, m.p.z + rr(-0.2, 0.2), rr(-0.1, 0.1), rr(0.6, 1.2), rr(-0.1, 0.1), rr(0.5, 1), 0.4, 0.15, [1, 0.6, 0.25, 0.9], [0.9, 0.15, 0.03, 0.5], 0.5, -0.4); if (rnd() < 0.15) smoke.emit(m.p.x, 0.5, m.p.z, 0.3, rr(0.6, 1.2), 0.1, rr(5, 8), 0.4, 2.5, [0.07, 0.06, 0.06, 0.7], [0.2, 0.18, 0.17, 0], 0.1, -0.06); }
  }
  G.zap = anyFire;
}

// ---------------------------------------------------------------- Godzilla state & director
G.x = 0.6; G.z = GZ0; G.y = 0; G.flinch = 0; G.crouch = 0; G.zap = 0; G.yaw = 0;
let beamWin = null;
const BEAMS = [
  { a: 59.2, b: 65.6, aim: (t) => t < 63.6 ? V3(G.x + lerp(-9, 9.5, smooth(seg(t, 59.2, 63.4))), 0.2, GZ0 + 9.5) : (helis.find((k) => k.alive) || helis[0]).p.clone(), sky: (t) => t >= 63.6 },
  { a: 106.0, b: 113.4, aim: (t) => { const i = t < 108.4 ? 0 : t < 110.8 ? 1 : 2; const ord = [1, 0, 2]; const m = masers[ord[i]]; return m.p.clone().setY(0.45); }, sky: () => false },
];
function direct(t, dt) {
  let walking = 0, T = 2.7;
  if (t >= 44.5 && t < 50.2) walking = 1;              // advance on the tank line
  if (t >= 121.5 && t < 127.5) walking = 0.55;         // turning around
  if (t >= 127.5 && t < 178) { walking = 1; T = 2.7; } // return to the sea
  G.walk = lerp(G.walk, walking, 1 - Math.exp(-dt * 2.2));
  // turn toward the sea
  G.yaw = Math.PI * smooth(seg(t, 121.5, 127.8));
  const roars = [[35.6, 39.0], [90.5, 94.5], [113.8, 118.5], [171.0, 175.5]];
  G.roar = Math.max(...roars.map(([a, b]) => smooth(seg(t, a, a + 0.8)) * (1 - smooth(seg(t, b - 0.8, b)))));
  G.flinch *= Math.exp(-dt * 3);
  if (G.zap) G.flinch = Math.max(G.flinch, 0.6 + 0.3 * Math.sin(t * 17));
  // crouch: knocked down by masers, rises 100-104
  G.crouch = smooth(seg(t, 84, 89.5)) * (1 - smooth(seg(t, 99.5, 104)));
  // breath
  beamWin = BEAMS.find((w) => t >= w.a - 2.2 && t < w.b + 0.6) || null;
  const ch1 = smooth(seg(t, 56.2, 59.0)) * (1 - smooth(seg(t, 65.0, 66.5)));
  const ch2 = smooth(seg(t, 100.0, 105.8)) * (1 - smooth(seg(t, 113.0, 114.5)));
  G.charge = Math.max(ch1, ch2 * 1.2);
  const bw = BEAMS.find((w) => t >= w.a && t < w.b);
  beamOn = bw ? 1 : 0; G.beamA = bw ? Math.min(1, (t - bw.a) / 0.2) * Math.min(1, (bw.b - t) / 0.25) : 0;
  G.breath = Math.max(...BEAMS.map((w) => smooth(seg(t, w.a - 0.3, w.a)) * (1 - smooth(seg(t, w.b, w.b + 0.4)))));
  G.swipe = Math.sin(clamp(seg(t, 49.6, 51.0), 0, 1) * Math.PI);
  G.tailSweep = (t > 53.5 && t < 57 ? Math.sin(seg(t, 53.5, 57) * Math.PI * 2) * 1.6 : 0) + (t > 122 && t < 127 ? Math.sin(seg(t, 122, 127) * Math.PI) * -0.8 : 0);
  // gait with heading
  const om = (2 * Math.PI / T) * (G.walk > 0.02 ? 1 : 0);
  const prevPh = G.phase;
  G.phase += om * dt * (0.4 + 0.6 * G.walk);
  const turning = (t >= 121.5 && t < 127.8 ? 0.15 : 1) * (G.z < -5 ? 0.5 : 1);
  const v = LEG * 0.36 * Math.abs(Math.cos(G.phase)) * om * (0.4 + 0.6 * G.walk) * G.walk * turning;
  G.x += Math.sin(G.yaw) * v * dt; G.z += Math.cos(G.yaw) * v * dt;
  // wading into the bay
  G.y = -clamp((-4.9 - G.z) * 0.9, 0, 9.5);
  const stepL = Math.floor((G.phase - Math.PI / 2) / Math.PI), stepP = Math.floor((prevPh - Math.PI / 2) / Math.PI);
  if (stepL !== stepP && G.walk > 0.3) {
    const left = stepL % 2 === 0; const fp = left ? probes.footL : probes.footR;
    if (G.z > -5) {
      ev('step', 1, { side: left ? 'L' : 'R' }); camShake.a = Math.max(camShake.a, 0.9);
      for (let i = 0; i < 8; i++) dust(fp.x + rr(-0.5, 0.5), 0.05, fp.z + rr(-0.5, 0.5), 1.1);
      for (let i = 0; i < 10; i++) spawnDebris(fp.x + rr(-0.6, 0.6), 0.05, fp.z + rr(-0.6, 0.6), rr(-1.5, 1.5), rr(1, 3), rr(-1.5, 1.5), rr(0.03, 0.07), 0x4a4846);
    } else if (G.y > -6) { ev('splash', 0.9); for (let i = 0; i < 40; i++) spray.emit(fp.x + rr(-0.6, 0.6), -0.3, fp.z + rr(-0.6, 0.6), rr(-1.5, 1.5), rr(2, 5), rr(-1.5, 1.5), rr(0.8, 1.6), 0.3, 1.2, [0.7, 0.75, 0.8, 0.7], [0.65, 0.7, 0.75, 0], 0.8, 4); }
  }
  // aim (relative to body heading)
  let aimT = null;
  if (beamWin) aimT = beamWin.aim(Math.max(t, beamWin.a));
  if (aimT) {
    beamTarget.copy(aimT);
    const dx = aimT.x - G.x, dz = aimT.z - G.z;
    let rel = Math.atan2(dx, dz) - G.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const tgPitch = Math.atan2(5.6 - aimT.y, Math.hypot(dx, dz));
    G.aimYaw = lerp(G.aimYaw, clamp(rel, -1.3, 1.3), 1 - Math.exp(-dt * 6)); G.aimPitch = lerp(G.aimPitch, clamp(tgPitch * 0.9 - 0.1, -0.8, 0.6), 1 - Math.exp(-dt * 6));
  } else { G.aimYaw *= Math.exp(-dt * 2); G.aimPitch *= Math.exp(-dt * 2); }
  // one-shot events
  const once = (k, cond, fn) => { if (cond && !G['_' + k]) { G['_' + k] = 1; fn(); } };
  once('r1', t > 35.6, () => ev('roar', 1)); once('r2', t > 90.5, () => ev('roar', 0.9, { pain: 1 }));
  once('r3', t > 113.8, () => ev('roar', 1.2)); once('r4', t > 171.0, () => ev('roar', 0.8, { far: 1 }));
  once('c1', t > 56.2, () => ev('charge', 1)); once('c2', t > 100.0, () => ev('charge', 1.3, { long: 1 }));
  once('sub', t > 160, () => ev('emerge', 1));
  for (const w of BEAMS) if (t > w.a && !w.ev) { w.ev = 1; ev('beam', 1, { dur: +(w.b - w.a).toFixed(2) }); }
  // masers arrive
  once('m', t > 69, () => { addMaser(G.x - 12, G.z - 2, G.x - 7.5, G.z + 3, 70); addMaser(G.x + 5, G.z + 6.5, G.x + 1.2, G.z + 6.2, 71); addMaser(G.x + 12, G.z - 2, G.x + 7.8, G.z + 2.8, 72); ev('tank', 0.6, { dur: 8 }); });
}

function beamUpdate(t, dt) {
  const a = G.beamA || 0;
  beam.visible = beamOuter.visible = a > 0.01;
  beamMat.uniforms.time.value = t; beamMat.uniforms.alpha.value = a;
  beamLight.intensity = a * 60 + G.charge * 10; beamLight.position.copy(probes.mouth);
  if (!beam.visible) return;
  const from = probes.mouth.clone();
  const tdir = V3().subVectors(beamTarget, from).normalize();
  const dir = tdir;
  const sky = beamWin && beamWin.sky(t);
  let len = sky ? 60 : from.distanceTo(beamTarget) + 0.3;
  for (let s = 0.5; s < len; s += 0.25) {
    tmpV.copy(from).addScaledVector(dir, s);
    if (tmpV.y < 0) { len = s; break; }
    let hit = null;
    for (const b of buildings) { if (b.state === 2 || Math.abs(b.x - tmpV.x) > 3 || Math.abs(b.z - tmpV.z) > 3) continue; if (sphereHits(b, tmpV, 0.2)) { hit = b; break; } }
    if (hit) { len = s; if (!hit.state) destroy(hit, 'explode', dir.x, dir.z, 1.3); break; }
  }
  const end = from.clone().addScaledVector(dir, len);
  for (const k of tanks) if (k.alive && Math.hypot(k.p.x - end.x, k.p.z - end.z) < 1.1) killTank(k, 4, V3(k.p.x - end.x, 0, k.p.z - end.z).normalize().multiplyScalar(2));
  for (const k of helis) if (k.alive && t > k.t0 && segDist(k.p, from, dir, len) < 0.7 && t > 64.2) killHeli(k);
  for (const m of masers) if (m.alive && Math.hypot(m.p.x - end.x, m.p.z - end.z) < 1.0 && t > beamWin.a + 0.9) { const idx = [1, 0, 2].indexOf(masers.indexOf(m)); const slot = [106, 108.4, 110.8][idx]; if (t > slot + 0.9) killMaser(m); }
  const look = new THREE.Matrix4().lookAt(from, end, V3(0, 1, 0));
  const flick = 1 + Math.sin(t * 90) * 0.08;
  beam.position.copy(from); beam.quaternion.setFromRotationMatrix(look); beam.rotateY(Math.PI); beam.scale.set(0.09 * flick, 0.09 * flick, len);
  beamOuter.position.copy(from); beamOuter.quaternion.copy(beam.quaternion); beamOuter.scale.set(0.24 * flick, 0.24 * flick, len);
  if (!sky) {
    for (let i = 0; i < 10; i++) fire.emit(end.x, end.y, end.z, rr(-3, 3), rr(0.5, 4), rr(-3, 3), rr(0.3, 0.8), 0.5, rr(1.2, 2.2), [1, 0.85, 0.55, 1], [0.9, 0.15, 0.03, 0.5], 2, -1);
    if (rnd() < 0.25) smoke.emit(end.x, end.y + 0.3, end.z, rr(-0.6, 0.6), rr(1, 2), rr(-0.6, 0.6), rr(5, 8), 1, 3.5, [0.1, 0.08, 0.08, 0.8], [0.22, 0.2, 0.2, 0], 0.3, -0.05);
    if (rnd() < 0.35) { ev('explode', 0.5, { x: +(end.x - G.x).toFixed(1) }); }
    impactLight.position.copy(end).y += 0.6; impactLight.intensity = Math.max(impactLight.intensity, 40 * a);
  }
  for (let i = 0; i < 8; i++) { const s = rnd() * Math.min(len, 25); tmpV.copy(from).addScaledVector(dir, s); sparks.emit(tmpV.x, tmpV.y, tmpV.z, rr(-0.4, 0.4), rr(-0.4, 0.4), rr(-0.4, 0.4), rr(0.2, 0.5), rr(0.15, 0.3), 0.05, [1, 0.5, 0.2, 1], [1, 0.2, 0.05, 1], 1, 0); }
  for (let i = 0; i < 3; i++) fire.emit(from.x, from.y, from.z, dir.x * 2 + rr(-0.5, 0.5), dir.y * 2 + rr(-0.5, 0.5), dir.z * 2 + rr(-0.5, 0.5), 0.25, 0.4, 1.0, [1, 0.8, 0.6, 1], [1, 0.2, 0.05, 0.3], 1, 0);
  camShake.a = Math.max(camShake.a, 0.35);
}

function wadeFX(t) {
  if (G.z > -4.2 || t > 178) return;
  const k = clamp((G.y + 9) / 4, 0, 1);
  for (let i = 0; i < 6 * k + 2; i++) { const a = rnd() * 6.28, r = rr(0.8, 2.4); spray.emit(G.x + Math.cos(a) * r, -0.3, G.z + Math.sin(a) * r, Math.cos(a) * rr(0.3, 1.2), rr(0.8, 2.5), Math.sin(a) * rr(0.3, 1.2), rr(0.8, 1.6), rr(0.25, 0.5), rr(1, 2), [0.75, 0.78, 0.8, 0.45], [0.7, 0.72, 0.75, 0], 0.6, 3); }
  if (rnd() < 0.3) smoke.emit(G.x + rr(-3, 3), 0.1, G.z + rr(-3, 3), rr(-0.3, 0.3), rr(0.05, 0.2), rr(-0.3, 0.3), rr(4, 7), 1.5, 4, [0.85, 0.82, 0.8, 0.18], [0.85, 0.82, 0.8, 0], 0.3, 0);
}

// ---------------------------------------------------------------- cameras
const camP = V3(), camT = V3();
const shots = [];
function shot(a, b, fn) { shots.push({ a, b, fn }); }
const gzPos = () => V3(G.x, 0, G.z);
const Gz = () => G.z, Gx = () => G.x;
const tk = (i) => tanks[i].g.position;
// ACT 1: pre-dawn
shot(0, 7.5, (t, u) => { const k = smooth(u); const a = lerp(2.4, 1.6, k); camP.set(G.x + Math.sin(a) * lerp(26, 19, k), lerp(13, 9, k), G.z + Math.cos(a) * lerp(26, 19, k)); camT.set(G.x, 3, G.z); camera.fov = 38; });
shot(7.5, 13, (t, u) => { const h = helis[0].p; camP.set(G.x + lerp(-7, -6, u), 6.2, G.z + lerp(13, 11.5, u)); camT.lerpVectors(V3(G.x - 2, 6, G.z + 18), V3(G.x, 4.5, G.z), smooth(seg(t, 9, 12.5))); camera.fov = 46; });
shot(13, 20, (t, u) => { camP.set(G.x + lerp(-1.6, -1.0, u), 0.42, G.z + lerp(11.2, 10.6, u)); camT.set(G.x + 0.2, lerp(1.0, 2.6, smooth(u)), G.z); camera.fov = 50; });
shot(20, 26, (t, u) => { camP.set(G.x + lerp(7.5, 6.8, u), lerp(1.3, 1.5, u), G.z + lerp(12.5, 12, u)); camT.set(G.x + 1, 1.4, G.z + 7); camera.fov = 42; });
// ACT 2: barrage
shot(26, 31, (t, u) => { const p = tk(3); camP.set(p.x - 0.5, 0.5, p.z + 1.6); camT.set(G.x, lerp(3, 3.6, u), G.z); camera.fov = 44; });
shot(31, 35.6, (t, u) => { camP.set(G.x + lerp(-11, -10, u), lerp(3, 3.6, u), G.z + lerp(5, 6, u)); camT.set(G.x, 3.6, G.z + 1); camera.fov = 44; });
shot(35.6, 39.5, (t, u) => { camP.set(G.x + lerp(4, 3.4, u), lerp(2.2, 2.0, u), G.z + lerp(6.5, 5.8, u)); camT.set(G.x, 5.2, G.z + 0.5); camera.fov = 44; });
shot(39.5, 44.5, (t, u) => { const h = helis[2].p; camP.set(h.x + 1.2, h.y + 0.5, h.z + 1.2); camT.set(G.x, 4, G.z); camera.fov = 50; });
// ACT 3: Godzilla strikes back
shot(44.5, 49.5, (t, u) => { camP.set(G.x + lerp(1.8, 1.2, u), 0.32, G.z + lerp(7.5, 5.8, u)); camT.set(G.x, lerp(2.4, 3.6, u), G.z); camera.fov = 60; });
shot(49.5, 53.5, (t, u) => { camP.set(G.x + lerp(9, 8, u), lerp(5, 5.4, u), G.z + lerp(4, 3, u)); camT.set(G.x, 4.2, G.z); camera.fov = 46; });
shot(53.5, 57.2, (t, u) => { camP.set(G.x + lerp(-6, -4, u), lerp(8.5, 7.5, u), G.z + lerp(-8, -9, u)); camT.set(G.x, 1, G.z - 3); camera.fov = 50; });
shot(57.2, 61.5, (t, u) => { camP.set(G.x - 2.6, 6.2, G.z - 5.2); camT.set(G.x + 0.5, lerp(4.5, 1.5, smooth(seg(t, 58.5, 60))), G.z + 9); camera.fov = 50; });
shot(61.5, 66.5, (t, u) => { camP.set(G.x + lerp(-15, -14, u), lerp(3.5, 4, u), G.z + lerp(12, 13, u)); camT.set(G.x + 1, 3.5, G.z + 6); camera.fov = 44; });
// ACT 4: masers
shot(66.5, 73, (t, u) => { const k = smooth(u); camP.set(G.x + lerp(14, 6, k), lerp(14, 9, k), G.z + lerp(22, 18, k)); camT.set(G.x, 2.5, G.z + 3); camera.fov = 40; });
shot(73, 80, (t, u) => { const m = masers[1] ? masers[1].p : V3(G.x, 0, G.z + 11); camP.set(m.x + 1.0, 0.45, m.z + 1.6); camT.set(lerp(m.x, G.x, smooth(seg(t, 75, 78.5))), lerp(0.6, 3.6, smooth(seg(t, 75, 78.5))), lerp(m.z, G.z, smooth(seg(t, 75, 78.5)))); camera.fov = 46; });
shot(80, 85, (t, u) => { camP.set(G.x + lerp(-12, -11, u), lerp(3.2, 3.6, u), G.z + lerp(10, 9, u)); camT.set(G.x - 1, 3.2, G.z + 3); camera.fov = 46; });
shot(85, 90.5, (t, u) => { camP.set(G.x + lerp(3.6, 3.0, u), lerp(1.4, 1.2, u), G.z + lerp(5.5, 4.8, u)); camT.set(G.x, lerp(3.6, 2.8, u), G.z); camera.fov = 46; });
shot(90.5, 95, (t, u) => { camP.set(G.x + lerp(-3, -2.4, u), lerp(0.6, 0.5, u), G.z + lerp(6, 5.4, u)); camT.set(G.x, 3.6, G.z); camera.fov = 50; });
shot(95, 100, (t, u) => { const k = smooth(u); camP.set(G.x + lerp(16, 13, k), lerp(12, 10, k), G.z + lerp(10, 8, k)); camT.set(G.x, 1.5, G.z + 3); camera.fov = 40; });
// ACT 5: rise
shot(100, 106, (t, u) => { camP.set(G.x + lerp(2.6, 2.2, u), lerp(0.4, 0.5, u), G.z + lerp(4.4, 4.0, u)); camT.set(G.x, lerp(2.6, 4.6, smooth(u)), G.z); camera.fov = 55; });
shot(106, 109.6, (t, u) => { camP.set(G.x - 2.6, 6.3, G.z - 5.0); camT.copy(beamTarget).lerp(V3(G.x, 2, G.z + 8), 0.3); camera.fov = 52; });
shot(109.6, 113.8, (t, u) => { camP.set(G.x + lerp(-16, -15, u), lerp(5, 5.5, u), G.z + lerp(14, 15, u)); camT.set(G.x + 0.5, 2.5, G.z + 5); camera.fov = 46; });
shot(113.8, 121.5, (t, u) => { const k = smooth(u); camP.set(G.x + lerp(2.5, 5, k), lerp(0.4, 1.2, k), G.z + lerp(5, 8.5, k)); camT.set(G.x, lerp(5.0, 4.6, k), G.z); camera.fov = 48; });
// ACT 6: dawn, return to the sea
shot(121.5, 128, (t, u) => { const k = smooth(u); camP.set(G.x + lerp(13, 11, k), lerp(7, 6, k), G.z + lerp(-2, -5, k)); camT.set(G.x, 3, G.z); camera.fov = 42; });
shot(128, 138, (t, u) => { camP.set(G.x + lerp(-6.5, -6, u), lerp(5.5, 5, u), G.z + lerp(7, 6, u)); camT.set(G.x, 3, G.z - 6); camera.fov = 46; });
shot(138, 148, (t, u) => { camP.set(G.x + 9, lerp(5, 5.6, u), G.z - lerp(7, 8, u)); camT.set(G.x, 3.2, G.z); camera.fov = 44; });
shot(148, 157, (t, u) => { const k = smooth(u); camP.set(lerp(18, 13, k), lerp(16, 12, k), G.z + lerp(26, 22, k)); camT.set(G.x, 2, G.z - 6); camera.fov = 40; });
shot(157, 165, (t, u) => { camP.set(lerp(6, 5, u), lerp(0.5, 0.6, u), lerp(-5.6, -5.8, u)); camT.set(G.x, lerp(3.4, 2.4, u), G.z); camera.fov = 46; });
shot(165, 172, (t, u) => { camP.set(lerp(-12, -11, u), lerp(1.3, 1.6, u), lerp(-6.5, -7, u)); camT.set(G.x, Math.max(0.6, G.y + 4.6), G.z); camera.fov = 40; });
shot(172, T_END, (t, u) => { const k = smooth(u); camP.set(lerp(6.5, 8, k), lerp(2.2, 3.6, k), lerp(-3.5, -1, k)); camT.set(G.x, Math.max(0.8, G.y + 4.5), G.z); camera.fov = lerp(38, 44, k); });

function cameraUpdate(t, dt) {
  const s = shots.find((s) => t >= s.a && t < s.b) || shots[shots.length - 1];
  s.fn(t, (t - s.a) / (s.b - s.a));
  camShake.a *= Math.exp(-dt * 3.5);
  const d = camP.distanceTo(gzPos()); const prox = clamp(10 / (d + 2), 0.3, 1.5);
  const k = camShake.a * 0.05 * prox;
  camP.x += (Math.sin(t * 37.3) + Math.sin(t * 61.7)) * k; camP.y += (Math.sin(t * 43.1) + Math.cos(t * 71.3)) * k; camT.x += Math.sin(t * 29.7) * k * 2;
  camP.x += Math.sin(t * 0.7) * 0.03; camP.y += Math.sin(t * 0.9 + 1) * 0.02;
  camera.position.copy(camP); camera.lookAt(camT); camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- time of day
const cA = new THREE.Color(), cB = new THREE.Color();
let lastEnv = -99;
function timeOfDay(t) {
  const elev = lerp(-7, 11, smooth(seg(t, 66, 178)));
  setSunElev(elev);
  const day = smooth(seg(elev, -4, 6));
  sun.intensity = 2.8 * smooth(seg(elev, -1.5, 7)); sun.color.setRGB(1, lerp(0.5, 0.78, day), lerp(0.25, 0.55, day));
  moonL.intensity = 0.7 * (1 - day);
  hemi.intensity = lerp(0.5, 0.95, day); hemi.color.copy(cA.set(0x3a4a70).lerp(cB.set(0xa8b8d8), day)); hemi.groundColor.copy(cA.set(0x2a1a10).lerp(cB.set(0x5a4636), day));
  FOG.copy(cA.set(0x1d2230).lerp(cB.set(0x8a7c78), day)); scene.fog.density = lerp(0.016, 0.009, day);
  for (const p of [smoke, fire, sparks, spray]) p.mesh.material.uniforms.fogDensity.value = scene.fog.density;
  starMat.opacity = 1 - smooth(seg(elev, -6, -1.5));
  cityMat.emissiveIntensity = 0.14 * (1 - day);
  spot.intensity = 240 * (1 - day);
  renderer.toneMappingExposure = lerp(1.0, 0.72, day); for (const h of headlights) h.material.opacity = 1 - day;
  bloom.strength = lerp(0.75, 0.4, day); bloom.threshold = lerp(0.7, 0.92, day);
  smoke.mesh.material.uniforms.lightCol.value.setRGB(lerp(0.4, 0.95, day), lerp(0.32, 0.82, day), lerp(0.32, 0.75, day));
  if (t - lastEnv > 3) { lastEnv = t; updateEnv(); }
}

// ---------------------------------------------------------------- frame
let frameNo = 0;
function step(doRender = true) {
  const t = frameNo / FPS; TIME = t;
  timeOfDay(t);
  direct(t, DT);
  gz.position.set(G.x, G.y, G.z); gz.rotation.y = G.yaw;
  poseGodzilla(t, DT);
  // overlays: flinch, crouch/kneel, pain
  upper.rotation.x -= G.flinch * 0.18; upper2.rotation.y += Math.sin(t * 9) * G.flinch * 0.08; head.rotation.x -= G.flinch * 0.15;
  const c = G.crouch;
  if (c > 0.001) {
    for (const [lg, kn, an] of [[legL, kneeL, ankL], [legR, kneeR, ankR]]) { lg.rotation.x -= 1.0 * c; kn.rotation.x += 1.9 * c; an.rotation.x = -(lg.rotation.x + kn.rotation.x) + 0.04; }
    center.position.y -= 235 * c; upper.rotation.x += 0.45 * c; neck.rotation.x -= 0.25 * c;
    armL.rotation.z += 0.35 * c; armR.rotation.z -= 0.35 * c;
  }
  gz.updateMatrixWorld(true);
  readProbes();
  if (G.y > -1.5) collide();
  updateTanks(t, DT);
  updateHelis(t, DT);
  updateMasers(t, DT);
  beamUpdate(t, DT);
  wadeFX(t);
  updateBuildings(DT);
  updateDebris(DT);
  smoke.update(DT); fire.update(DT); sparks.update(DT); spray.update(DT);
  const zapFlicker = G.zap ? (Math.sin(t * 47) > 0 ? 1 : 0.3) : 0;
  const glow = 0.35 + G.charge * 3.2 + beamOn * 1.2 + Math.sin(t * 30) * 0.3 * G.charge + zapFlicker * 0.8;
  gzMat.emissiveIntensity = glow; gzMat.emissive.setRGB(1 - zapFlicker * 0.5, 1, 1 + zapFlicker * 0.6); eyeMat.emissiveIntensity = 0.6 + G.charge * 3;
  if (G.charge > 0.05) for (let i = 0; i < 5 * G.charge; i++) { const p = probes.chest; sparks.emit(p.x + rr(-0.6, 0.6), p.y + rr(-1.2, 1.8), p.z - Math.cos(G.yaw) * rr(0.3, 1.4), rr(-0.3, 0.3), rr(0.5, 1.5), rr(-0.3, 0.3), rr(0.3, 0.7), rr(0.12, 0.25), 0.02, [1, 0.4, 0.15, 1], [1, 0.1, 0.02, 1], 1, -0.5); }
  const burning = buildings.filter((b) => b.burning > 0).sort((a, b) => camera.position.distanceToSquared(V3(a.x, 0, a.z)) - camera.position.distanceToSquared(V3(b.x, 0, b.z)));
  fireLights.forEach((l, i) => { const b = burning[i]; if (b) { l.position.set(b.x, 0.8, b.z); l.intensity = 12 * b.burning * (0.8 + 0.2 * Math.sin(t * 13 + i * 3) + 0.1 * Math.sin(t * 31 + i)); } else l.intensity = 0; });
  impactFlash *= Math.exp(-DT * 5); impactLight.intensity *= Math.exp(-DT * 8); impactLight.intensity = Math.max(impactLight.intensity, impactFlash * 60); if (impactFlash > 0.5) impactLight.position.copy(impactPos);
  hitLight.intensity *= Math.exp(-DT * 10);
  waterNormal.offset.set(t * 0.01, t * 0.016);
  spot.position.set(G.x + 10, 0.5, G.z + 26); spot.target.position.set(G.x, 3.5 + Math.sin(t * 0.5) * 0.6, G.z);
  sun.target.position.set(G.x, 0, G.z); sun.position.copy(sun.target.position).addScaledVector(sunDir.clone().setY(Math.max(0.08, sunDir.y)).normalize(), 70);
  cameraUpdate(t, DT);
  finish.uniforms.time.value = t;
  finish.uniforms.flash.value = 0;
  let fade = 1 - smooth(seg(t, 0, 2));
  if (t > 176) fade = Math.max(fade, smooth(seg(t, 176, 177)) * 0.8);
  if (t > T_END - 0.6) fade = Math.max(fade, smooth(seg(t, T_END - 0.6, T_END)));
  finish.uniforms.fade.value = fade;
  finish.uniforms.titleA.value = smooth(seg(t, 176.3, 177.3)) * (1 - smooth(seg(t, T_END - 0.5, T_END)));
  if (doRender) composer.render();
  frameNo++;
}
window.GDBG_F = () => ({ z: G.z, x: G.x, y: G.y, yaw: G.yaw, tanks: tanks.filter((k) => k.alive).length, helis: helis.filter((k) => k.alive).length, masers: masers.filter((k) => k.alive).length });
window.TOTAL = Math.round(T_END * FPS);
window.renderTo = (n) => { while (frameNo < n) step(false); step(true); return frameNo; };
window.grab = (q = 0.93) => renderer.domElement.toDataURL('image/jpeg', q);
window.READY = true;
