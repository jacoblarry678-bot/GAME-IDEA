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

// ---------------------------------------------------------------- twilight sky / light
const sky = new Sky(); sky.scale.setScalar(350); sky.material.fog = false; scene.add(sky);
const su = sky.material.uniforms; su.turbidity.value = 4; su.rayleigh.value = 2.8; su.mieCoefficient.value = 0.003; su.mieDirectionalG.value = 0.8;
const sunDir = V3(1, -0.05, -0.4).normalize();
const sunAz = new THREE.Vector2(1, -0.4).normalize();
function setSunElev(deg) { const e = THREE.MathUtils.degToRad(deg); sunDir.set(sunAz.x * Math.cos(e), Math.sin(e), sunAz.y * Math.cos(e)).normalize(); su.sunPosition.value.copy(sunDir); }
setSunElev(-2);
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); const envSky = new Sky(); envSky.scale.setScalar(100); envScene.add(envSky); envSky.material.uniforms.rayleigh.value = 2.8;
let envRT = null;
function updateEnv() { envSky.material.uniforms.sunPosition.value.copy(sunDir); const rt = pmrem.fromScene(envScene, 0.04); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; }
scene.environmentIntensity = 0.5;
const hemi = new THREE.HemisphereLight(0x6a70a0, 0x2a2030, 0.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xaab8ff, 0.8);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 140;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
const glowL = new THREE.DirectionalLight(0xff8a50, 0.35); glowL.position.set(30, 3, -12); scene.add(glowL); // last light of dusk in the west
const fireLights = [];
for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xff6a20, 0, 9, 1.6); scene.add(l); fireLights.push(l); }
const beamLight = new THREE.PointLight(0xff5530, 0, 16, 1.5); scene.add(beamLight);
const impactLight = new THREE.PointLight(0xffa040, 0, 14, 1.4); scene.add(impactLight);
const eggLight = new THREE.PointLight(0xff7030, 0, 9, 1.4); scene.add(eggLight);
const spot = new THREE.SpotLight(0xd8e4ff, 0, 40, 0.13, 0.6, 1.2); scene.add(spot, spot.target);
const spot2 = new THREE.SpotLight(0xd8e4ff, 0, 40, 0.13, 0.6, 1.2); scene.add(spot2, spot2.target);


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
  g.fillText('BIRTH', s / 2, s / 2 - 40); g.shadowBlur = 0; g.font = '600 38px "DejaVu Sans", sans-serif'; g.fillStyle = '#ddd';
  g.fillText('P A R T   I V', s / 2, s / 2 + 75); g.font = '500 30px "DejaVu Sans", sans-serif'; g.fillStyle = '#bbb'; g.fillText('T O   B E   C O N T I N U E D', s / 2, s / 2 + 150);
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

// ================================================================ PART 4 — BIRTH
const T_END = 120;
const GZ0 = 38.54;
const E = V3(0.6, 0, 46.0); // the egg, where Godzilla knelt in part 3
const starMat = new THREE.PointsMaterial({ color: 0xc0c8e0, size: 1.3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 });
{ const sg = new THREE.BufferGeometry(); const sp = []; for (let i = 0; i < 1800; i++) { const a = rnd() * 6.28, e = rr(0.1, 1.4); sp.push(Math.cos(a) * Math.cos(e) * 300, Math.sin(e) * 300, Math.sin(a) * Math.cos(e) * 300); } sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); scene.add(new THREE.Points(sg, starMat)); }
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xe8ecff, fog: false, depthWrite: false, transparent: true })); moon.scale.setScalar(14); moon.position.set(-90, 55, 170); scene.add(moon);
const moonCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, fog: false, depthWrite: false, transparent: true })); moonCore.scale.setScalar(4.5); moonCore.position.copy(moon.position); scene.add(moonCore);
cityMat.emissiveMap = cityTex; cityMat.emissive.set(0xffc080); cityMat.emissiveIntensity = 0.1;

// ---------------------------------------------------------------- ruins (parts 1-3)
for (const b of buildings) {
  const p1 = Math.abs(b.x - 0.6) < 3.2 && b.z > -5 && b.z < GZ0 + 9;
  const sweep = b.z > 10 && b.z < 28 && Math.abs(b.x) < 10 && rnd() < 0.35;
  const ring = Math.hypot(b.x - 0.6, b.z - GZ0) < 15;
  if (p1 || sweep || ring) {
    b.state = 2; b.sink = ring ? rr(0.75, 1.0) : rr(0.55, 0.97); b.m.material = burntMat;
    b.m.position.y = b.y0 - b.h * b.sink; b.m.rotation.x = rr(-0.2, 0.2); b.m.rotation.z = rr(-0.25, 0.25);
    if (b.sink > 0.98) b.m.visible = false;
    b.burning = rnd() < 0.08 ? rr(0.2, 0.45) : 0; b.fireT = rr(18, 24);
    if (rnd() < 0.5) for (let i = 0; i < 3; i++) spawnDebris(b.x + rr(-b.hx, b.hx), 0.05, b.z + rr(-b.hz, b.hz), 0, 0, 0, rr(0.04, 0.12), bColor[Math.floor(rnd() * 5)]);
  }
}
burntMat.emissiveIntensity = 0.15;
for (let i = 0; i < 60; i++) updateDebris(0.1);
// wrecks from the battle
const wreckMat = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 1 });
function tankWreck(x, z, yaw, roll) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.56), wreckMat); hull.position.y = 0.06; g.add(hull);
  const tur = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.26), wreckMat); tur.position.set(rr(-0.4, 0.4), 0.05, rr(-0.5, 0.5)); tur.rotation.set(rr(-1, 1), rr(0, 3), rr(-1, 1)); g.add(tur);
  g.position.set(x, 0, z); g.rotation.set(0, yaw, roll); g.scale.setScalar(1.4); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g);
}
[[-7.5, 48], [-5.2, 48.2], [-2.8, 45.5], [3.8, 48.4], [6.0, 47.6], [8.4, 48.1], [-9.6, 39.5], [-9.8, 36], [10.2, 40.6], [-2, 36.4]].forEach(([x, z]) => tankWreck(x + rr(-0.3, 0.3), z + rr(-0.3, 0.3), rr(0, 6.28), rnd() < 0.3 ? rr(1.2, 2.8) : 0));
const smolder = [[-7.5, 48], [3.8, 48.4], [-9.6, 39.5], [10.2, 40.6], [8.4, 48.1]].map(([x, z]) => V3(x, 0.2, z));

// ---------------------------------------------------------------- the egg
const eggProfile = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; const y = -Math.cos(a); const r = Math.sin(a) * (1 - 0.18 * y); eggProfile.push(new THREE.Vector2(r * 0.95, y * 1.25 + 1.25)); }
const crackTex = (() => {
  const S = 512; const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const id = g.createImageData(S, S);
  const pts = []; for (let i = 0; i < 70; i++) pts.push([rnd() * S, rnd() * S, rnd()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9, k = 0;
    for (const p of pts) for (const ox of [-S, 0, S]) { const dx = x - p[0] - ox, dy = y - p[1]; const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; k = p[2]; } else if (d < d2) d2 = d; }
    const edge = Math.sqrt(d2) - Math.sqrt(d1); const i = (y * S + x) * 4;
    const line = edge < 2.2 ? 1 : edge < 4 ? 0.4 : 0;
    // stage: cracks near the top (small y) appear first
    const stage = clamp(0.25 + 0.75 * (1 - y / S) * 0.6 + k * 0.4, 0, 1);
    id.data[i] = 255 * line; id.data[i + 1] = 255 * stage * (line > 0 ? 1 : 0); id.data[i + 2] = 0; id.data[i + 3] = 255;
  }
  g.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t;
})();
const shellTex = canvasTex(512, (g, s) => {
  g.fillStyle = '#3b3530'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) { const x = rnd() * s, y = rnd() * s, r = rr(3, 11); g.fillStyle = `rgba(${Math.floor(rr(40, 90))},${Math.floor(rr(35, 75))},${Math.floor(rr(30, 65))},0.55)`; g.beginPath(); g.ellipse(x, y, r, r * rr(0.6, 1), rnd() * 3, 0, 6.28); g.fill(); }
});
shellTex.colorSpace = THREE.SRGBColorSpace;
const eggU = { crack: { value: 0 }, pulse: { value: 0 } };
const eggMat = new THREE.MeshStandardMaterial({ map: shellTex, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, emissive: 0xff5a1a });
eggMat.onBeforeCompile = (sh) => {
  sh.uniforms.crackMap = { value: crackTex }; sh.uniforms.uCrack = eggU.crack; sh.uniforms.uPulse = eggU.pulse;
  sh.fragmentShader = 'uniform sampler2D crackMap; uniform float uCrack; uniform float uPulse;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
    `vec4 ck = texture2D(crackMap, vMapUv * vec2(2.0, 1.0)); float open = step(1.0 - uCrack, ck.g) * ck.r;
     totalEmissiveRadiance = emissive * (open * (2.5 + 2.0 * uPulse) + uPulse * 0.22);
     diffuseColor.rgb *= 1.0 - open * 0.8;`);
};
const egg = new THREE.Group(); egg.position.copy(E); egg.position.y = -0.25; scene.add(egg);
const shards = [];
{
  const bands = [[0, 5], [5, 9], [9, 13], [13, 17], [17, 21], [21, 24]]; // bottom -> top
  const segs = 10;
  bands.forEach(([a, b], bi) => {
    for (let s = 0; s < segs; s++) {
      const jitter = (bi % 2) * 0.5;
      const geo = new THREE.LatheGeometry(eggProfile.slice(a, b + 1), 4, (s + jitter) / segs * Math.PI * 2, Math.PI * 2 / segs);
      geo.computeBoundingBox(); const ctr = geo.boundingBox.getCenter(V3()); geo.translate(-ctr.x, -ctr.y, -ctr.z);
      const m = new THREE.Mesh(geo, eggMat); m.position.copy(ctr); m.castShadow = true; m.receiveShadow = true; egg.add(m);
      shards.push({ m, band: bi, home: ctr.clone(), v: V3(), w: V3(), free: false, rest: false });
    }
  });
}
const eggCap = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 12), new THREE.MeshBasicMaterial({ color: 0xffa060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); eggCap.position.set(0, 1.2, 0); eggCap.scale.set(1, 1.3, 1); egg.add(eggCap);
function freeShard(sh, power) {
  if (sh.free) return; sh.free = true;
  const wp = sh.m.getWorldPosition(V3()); egg.remove(sh.m); scene.add(sh.m); sh.m.position.copy(wp);
  const out = V3(wp.x - E.x, 0, wp.z - E.z).normalize();
  sh.v.set(out.x * rr(0.6, 2.2) * power, rr(1.5, 4.5) * power, out.z * rr(0.6, 2.2) * power); sh.w.set(rr(-5, 5), rr(-5, 5), rr(-5, 5));
}
function updateShards(dt) {
  for (const sh of shards) {
    if (!sh.free || sh.rest) continue;
    sh.v.y -= 9.8 * 0.6 * dt; sh.m.position.addScaledVector(sh.v, dt); sh.m.rotation.x += sh.w.x * dt; sh.m.rotation.y += sh.w.y * dt; sh.m.rotation.z += sh.w.z * dt;
    if (sh.m.position.y < 0.12) { sh.m.position.y = 0.12; sh.v.y *= -0.3; sh.v.x *= 0.5; sh.v.z *= 0.5; sh.w.multiplyScalar(0.4); if (Math.abs(sh.v.y) < 0.3) { sh.rest = true; sh.m.rotation.x = Math.round(sh.m.rotation.x / Math.PI) * Math.PI + rr(-0.3, 0.3); } }
  }
}

// ---------------------------------------------------------------- Godzilla Jr. (the 1954 model)
const tl2 = new THREE.TextureLoader();
const T2 = async (u, srgb = true) => { const t = await tl2.loadAsync(u); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const [jbc, jnm, jrg, jeye, jteeth, jteethN, jgl] = await Promise.all([T2('/assets/jr/atlas_Base_color.png'), T2('/assets/jr/atlas_Normal_OpenGL.png', false), T2('/assets/jr/atlas_Roughness.png', false), T2('/assets/jr/s_G54Eyes_Base_color_1001.png'), T2('/assets/jr/s_G54Teeth_Base_color_1001.png'), T2('/assets/jr/s_G54Teeth_Normal_OpenGL_1001.png', false), new GLTFLoader().loadAsync('/assets/jr/jr.glb')]);
const jBody = new THREE.MeshStandardMaterial({ map: jbc, normalMap: jnm, roughnessMap: jrg, roughness: 1, envMapIntensity: 0.6 });
const jSpine = new THREE.MeshStandardMaterial({ map: jbc, normalMap: jnm, roughnessMap: jrg, roughness: 1, emissive: 0x60b0ff, emissiveIntensity: 0, envMapIntensity: 0.6 });
const jEye = new THREE.MeshStandardMaterial({ map: jeye, roughness: 0.15 });
const jTeeth = new THREE.MeshStandardMaterial({ map: jteeth, normalMap: jteethN, roughness: 0.5 });
const jr = new THREE.Group(); scene.add(jr);
const jm = jgl.scene; const JS = 1.55 / 834; jm.scale.setScalar(JS); jr.add(jm);
{
  const done = new Set();
  jm.traverse((o) => {
    if (!o.isMesh) return; const n = o.material.name;
    if (/Spines_|Eyes_AL/.test(n)) { o.visible = false; return; }
    if (/Head|Body|Limbs|Spines/.test(n)) { if (!done.has(o.geometry)) { done.add(o.geometry); const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 4); uv.needsUpdate = true; } o.material = /Spines/.test(n) ? jSpine : jBody; }
    else if (/Eyes/.test(n)) o.material = jEye; else if (/Teeth/.test(n)) o.material = jTeeth;
    o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
  });
}
jm.updateMatrixWorld(true);
const JB = {}; jm.traverse((o) => { if (o.isBone && !JB[o.name]) JB[o.name] = o; });
const jRest = new Map(); for (const n in JB) { const b = JB[n]; jRest.set(b, { q: b.quaternion.clone(), w: b.getWorldQuaternion(new THREE.Quaternion()), p: b.position.clone() }); }
const _E = new THREE.Euler(), _Q = new THREE.Quaternion();
function jrot(n, x, y, z) { const b = JB[n]; const r = jRest.get(b); _Q.setFromEuler(_E.set(x, y, z)); b.quaternion.copy(r.q).multiply(r.w.clone().invert().multiply(_Q).multiply(r.w)); }
const jtail = []; for (let i = 1; i <= 16; i++) jtail.push('tail' + i);
const J = { x: E.x, z: E.z, y: -1.6, yaw: Math.PI, walk: 0, phase: 0, sit: 0, crouch: 1, lookYaw: 0, lookPitch: 0, jaw: 0, shake: 0, wag: 0.3, glow: 0, spd: 0, fall: 0 };
function poseJr(t, dt) {
  const w = J.walk, ph = J.phase;
  const A = 0.42 * w;
  const sit = J.sit;
  const lL = -A * Math.sin(ph) - sit * 1.25 - J.crouch * 0.55, lR = A * Math.sin(ph) - sit * 1.25 - J.crouch * 0.55;
  jrot('足L', lL, 0, 0); jrot('足R', lR, 0, 0);
  jrot('足首L', -lL * 0.6, 0, 0); jrot('足首R', -lR * 0.6, 0, 0);
  const c = JB['センター']; const r = jRest.get(c);
  c.position.y = r.p.y - (0.1 * w * Math.abs(Math.sin(ph))) - sit * 1.9 - J.crouch * 1.0;
  // waddle: roll side to side, lean into the step
  const roll = Math.sin(ph) * 0.13 * w;
  jrot('下半身', 0, Math.sin(ph) * 0.12 * w, -roll);
  jrot('上半身1', 0.12 * w + J.crouch * 0.5 + sit * 0.15 + J.fall * 0.5, Math.sin(ph) * -0.08 * w, roll * 1.2);
  jrot('上半身2', 0.05 + J.crouch * 0.15 - J.jaw * 0.1, J.lookYaw * 0.2, 0);
  jrot('首1', -0.05 + J.lookPitch * 0.4 - J.jaw * 0.15, J.lookYaw * 0.35 + Math.sin(t * 14) * J.shake * 0.25, 0);
  jrot('首2', J.lookPitch * 0.3, J.lookYaw * 0.25 + Math.sin(t * 14 + 0.5) * J.shake * 0.3, Math.sin(t * 11) * J.shake * 0.15);
  jrot('頭', J.lookPitch * 0.3 - J.jaw * 0.2 + Math.sin(t * 2.1) * 0.03, J.lookYaw * 0.2, Math.sin(t * 1.3) * 0.06);
  jrot('jaw', J.jaw * 0.75, 0, 0);
  const flap = Math.sin(ph + 0.6) * 0.25 * w + Math.sin(t * 3) * 0.05;
  jrot('腕L', 0.3 * sit, 0, -0.35 + flap - J.jaw * 0.4); jrot('腕R', 0.3 * sit, 0, 0.35 + flap + J.jaw * 0.4);
  jrot('ひじL', 0, -0.4, 0); jrot('ひじR', 0, 0.4, 0);
  for (let i = 0; i < jtail.length; i++) { const k = i / jtail.length; jrot(jtail[i], (i < 3 ? sit * 0.25 : 0) - 0.01, Math.sin(t * 4.5 - i * 0.45) * J.wag * (0.03 + 0.05 * k) + Math.sin(ph - i * 0.35) * 0.04 * w, 0); }
}
const jProbe = { head: V3(), mouth: V3() };
function readJr() { JB['頭'].getWorldPosition(jProbe.head); JB['tongue5'].getWorldPosition(jProbe.mouth); const f = V3(0, 0, 1).applyQuaternion(JB['頭'].getWorldQuaternion(new THREE.Quaternion())); }

// ---------------------------------------------------------------- observation helicopters
const heliMat = new THREE.MeshStandardMaterial({ color: 0x3c4434, roughness: 0.6, metalness: 0.3 });
const slMat = new THREE.ShaderMaterial({
  uniforms: { a: { value: 0.2 } },
  vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float a; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(abs(dot(vN,vV)),1.5); gl_FragColor=vec4(vec3(0.75,0.82,1.0)*f*pow(vY,1.5)*a,1.0); }`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const coneGeo = new THREE.ConeGeometry(0.9, 10, 20, 1, true); coneGeo.translate(0, -5, 0); coneGeo.rotateX(-Math.PI / 2);
function makeHeli() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), heliMat); body.scale.set(0.1, 0.09, 0.2); g.add(body);
  const boomM = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 0.32, 6), heliMat); boomM.rotation.x = Math.PI / 2; boomM.position.set(0, 0.02, -0.3); g.add(boomM);
  const rotor = new THREE.Group(); rotor.position.y = 0.1; g.add(rotor);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.004, 0.025), new THREE.MeshStandardMaterial({ color: 0x111111 })); b.rotation.y = i * Math.PI / 4; rotor.add(b); }
  const light = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3030, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); light.scale.setScalar(0.14); light.position.set(0, -0.08, 0); g.add(light);
  const beamC = new THREE.Mesh(coneGeo, slMat); beamC.frustumCulled = false; beamC.renderOrder = 5; scene.add(beamC);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(g); g.visible = false; return { g, rotor, light, beamC };
}
const helis = [makeHeli(), makeHeli()];
helis.forEach((h, i) => Object.assign(h, { phi: i * 3.1 + 0.4, w: i ? -0.12 : 0.1, p: V3(), t0: 24 + i * 1.5 }));
function updateHelis(t, dt) {
  helis.forEach((h, i) => {
    if (t < h.t0 || t > 92) { h.g.visible = false; h.beamC.visible = false; return; }
    const e = smooth(seg(t, h.t0, h.t0 + 8)); const flee = smooth(seg(t, 84.5, 91));
    const a = h.phi + h.w * (t - h.t0);
    const R = lerp(30, 7.5, e) + flee * 30; const hy = lerp(9, 4.6 + i * 0.6, e) + flee * 6;
    const ctr = t < 78 ? E : V3(lerp(E.x, G.x, smooth(seg(t, 76, 80))), 0, lerp(E.z, G.z, smooth(seg(t, 76, 80))));
    h.p.set(ctr.x + Math.sin(a) * R, hy + Math.sin(t * 0.9 + i) * 0.2, ctr.z + Math.cos(a) * R);
    h.g.visible = true; h.g.position.copy(h.p); h.g.lookAt(ctr.x, h.p.y - 0.4, ctr.z); h.g.rotateX(0.12); if (flee > 0) h.g.rotateY(flee * Math.PI);
    h.rotor.rotation.y += dt * 40; h.light.material.opacity = Math.sin(t * 6 + i) > 0.6 ? 1 : 0.15;
    // searchlight: egg / baby, then the parent
    const tgt = t < 76 ? V3(J.x, t < 46 ? 1.2 : 0.8, J.z) : V3(G.x, 4, G.z);
    h.beamC.visible = flee < 0.5; h.beamC.position.copy(h.p).y -= 0.08; h.beamC.lookAt(tgt);
    const sp = i ? spot2 : spot; sp.position.copy(h.p); sp.target.position.copy(tgt); sp.intensity = (1 - flee * 2 > 0 ? 1 - flee * 2 : 0) * 120 * e;
  });
}

// ---------------------------------------------------------------- the parent: back from the sea
G.x = 0.6; G.z = 22.0; G.y = 0; G.yaw = 0; G.crouch = 0; G.flinch = 0;
gz.visible = false;
const BWIN = null;

// baby's mini atomic breath
const miniBeamMat = beamMat.clone(); miniBeamMat.uniforms = { time: { value: 0 }, alpha: { value: 0 } };
const miniBeam = new THREE.Mesh(beamGeo, miniBeamMat); miniBeam.frustumCulled = false; miniBeam.renderOrder = 4; miniBeam.visible = false; scene.add(miniBeam);
const RUBBLE = V3(0.6 + 4 * Math.sin(Math.PI + 0.95), 0.25, 43.78 + 4 * Math.cos(Math.PI + 0.95));

// ---------------------------------------------------------------- director
const once = (k, cond, fn) => { if (cond && !G['_' + k]) { G['_' + k] = 1; fn(); } };
function direct(t, dt) {
  // ---- egg
  const heart = Math.pow(Math.max(0, Math.sin(t * Math.PI / 0.75 * (t < 36 ? 0.5 : 0.8))), 8);
  eggU.pulse.value = heart * (t < 46 ? 1 : 0) + (t > 40 && t < 46 ? seg(t, 40, 46) * 0.6 : 0);
  eggU.crack.value = smooth(seg(t, 19, 44)) * 0.95;
  eggMat.emissiveIntensity = t < 46 ? 1 : 0.04 + 0.96 * Math.exp(-(t - 46) * 0.7);
  if (heart > 0.9 && t < 46 && !G.hbFlag) { G.hbFlag = 1; ev('heartbeat', 0.5 + seg(t, 8, 44) * 0.6); } if (heart < 0.3) G.hbFlag = 0;
  const wob = t > 22 && t < 46 ? (Math.sin(t * 9) * 0.03 + Math.sin(t * 23) * 0.01) * seg(t, 22, 44) * (1 + 3 * Math.pow(Math.max(0, Math.sin(t * 1.7)), 12)) : 0;
  egg.rotation.set(wob, 0, wob * 0.7);
  eggLight.position.set(E.x, 1.4, E.z); eggLight.intensity = (t < 47 ? 4 + heart * 18 * (0.4 + seg(t, 8, 44)) : 22 * Math.exp(-(t - 47) * 0.6) + 1.5 * (t < 70 ? 1 : 0));
  // shards popping during cracking
  if (t > 34 && t < 46 && rnd() < 0.04 * seg(t, 34, 45)) { const sh = shards.filter((s) => !s.free && s.band >= 4); if (sh.length) { freeShard(sh[Math.floor(rnd() * sh.length)], 0.5); ev('crack', 0.6); } }
  if (t > 24 && t < 46 && rnd() < 0.05) ev('crack', 0.25 + seg(t, 24, 46) * 0.4);
  once('hatch', t > 46, () => {
    ev('hatch', 1.2); impactFlash = 1.2; impactPos.set(E.x, 1.8, E.z);
    for (const sh of shards) if (sh.band >= 3) freeShard(sh, 1.1);
    for (let i = 0; i < 60; i++) { const a = rnd() * 6.28; smoke.emit(E.x + Math.cos(a) * 0.5, 1.8, E.z + Math.sin(a) * 0.5, Math.cos(a) * rr(0.5, 2), rr(0.8, 2.5), Math.sin(a) * rr(0.5, 2), rr(3, 6), 0.4, 2.2, [0.75, 0.7, 0.66, 0.5], [0.4, 0.38, 0.38, 0], 1.2, -0.04); }
    for (let i = 0; i < 80; i++) sparks.emit(E.x, 1.6, E.z, rr(-3, 3), rr(1, 6), rr(-3, 3), rr(0.6, 1.4), 0.07, 0.03, [1, 0.8, 0.5, 1], [1, 0.4, 0.1, 1], 0.5, 4);
  });
  once('crumble', t > 53.5, () => { for (const sh of shards) freeShard(sh, 0.35); ev('crack', 0.8); });
  eggCap.material.opacity = (t < 46 ? heart * 0.12 * seg(t, 30, 46) : 0);
  // ---- baby
  jr.visible = t > 44;
  J.y = lerp(-1.6, 0, smooth(seg(t, 46.4, 51.5)));
  J.crouch = 1 - smooth(seg(t, 50.5, 55));
  J.shake = (t > 52.5 && t < 54.8 ? Math.sin(seg(t, 52.5, 54.8) * Math.PI) : 0);
  const squeaks = [[56, 58], [89.5, 91.5], [96.2, 97.6]];
  J.jaw = Math.max(...squeaks.map(([a, b]) => smooth(seg(t, a, a + 0.3)) * (1 - smooth(seg(t, b - 0.4, b)))), (t > 98 && t < 99.4 ? Math.sin(seg(t, 98, 99.4) * Math.PI) * 0.8 : 0), (t > 101.6 && t < 104.2 ? 0.9 * (1 - smooth(seg(t, 103.6, 104.2))) : 0));
  // first steps, the fall, getting back up
  let jw = 0;
  if (t > 59 && t < 63.6) jw = 1; if (t > 67.5 && t < 70.5) jw = 0.8;
  if (t > 109 && t < T_END) jw = 1;
  J.walk = lerp(J.walk, jw, 1 - Math.exp(-dt * 4));
  J.sit = smooth(seg(t, 63.6, 64.2)) * (1 - smooth(seg(t, 65.6, 67.2)));
  J.fall = smooth(seg(t, 63.4, 63.8)) * (1 - smooth(seg(t, 64.1, 64.6)));
  once('fall', t > 64.1, () => { ev('thump', 0.6); for (let i = 0; i < 14; i++) dust(J.x + rr(-0.4, 0.4), 0.05, J.z + rr(-0.4, 0.4), 0.4); });
  J.wag = 0.3 + (t > 66 && t < 72 ? 0.7 : 0) + (t > 92 && t < 96 ? 0.9 : 0) + (t > 104 ? 0.5 : 0);
  const prevPh = J.phase;
  J.phase += dt * 2 * Math.PI / (t > 109 ? 0.62 : 0.9) * (J.walk > 0.02 ? 1 : 0);
  const sp = (t > 109 ? 1.25 : 0.32) * J.walk;
  if (t < 109) { J.z += Math.cos(J.yaw) * sp * dt; J.x += Math.sin(J.yaw) * sp * dt; }
  if (Math.floor(J.phase / Math.PI) !== Math.floor(prevPh / Math.PI) && J.walk > 0.4) { ev('pat', 0.5); dust(J.x + rr(-0.15, 0.15), 0.03, J.z + rr(-0.15, 0.15), 0.25); }
  // where the baby looks
  let lyaw = 0, lpitch = 0;
  if (t > 56 && t < 58.5) lpitch = -0.5;                              // first cry at the sky
  if (t > 70 && t < 76) { lyaw = Math.sin(t * 1.4) * 0.6; }             // what's that rumbling?
  if (t > 76 && t < 108) { const dx = G.x - J.x, dz = G.z - J.z; let rel = Math.atan2(dx, dz) - J.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); lyaw = clamp(rel, -1, 1); lpitch = -clamp(Math.atan2(4.6, Math.hypot(dx, dz)), 0, 0.9); }
  if (t > 97.8 && t < 104.5) { lyaw = 0.95; lpitch = 0.12; }           // aims at the rubble pile
  J.lookYaw = lerp(J.lookYaw, lyaw, 1 - Math.exp(-dt * 4)); J.lookPitch = lerp(J.lookPitch, lpitch, 1 - Math.exp(-dt * 4));
  J.glow = Math.max(smooth(seg(t, 99.6, 101.6)) * (1 - smooth(seg(t, 104.2, 106))), 0.25 * Math.sin(seg(t, 97.6, 99.2) * Math.PI) * (t > 97.6 && t < 99.2 ? 1 : 0));
  once('sq1', t > 56, () => ev('squeak', 0.8)); once('sq2', t > 89.5, () => ev('squeak', 0.9)); once('sq3', t > 96.2, () => ev('squeak', 1));
  once('puff', t > 98.3, () => { ev('puff', 0.7); const m = jProbe.mouth; const d = V3(Math.sin(J.yaw + 0.95), 0.1, Math.cos(J.yaw + 0.95)); for (let i = 0; i < 26; i++) smoke.emit(m.x, m.y, m.z, d.x * rr(0.8, 1.8) + rr(-0.2, 0.2), rr(0, 0.4), d.z * rr(0.8, 1.8) + rr(-0.2, 0.2), rr(1.5, 2.8), 0.08, 0.5, [0.5, 0.5, 0.52, 0.6], [0.4, 0.4, 0.42, 0], 1.6, -0.05); for (let i = 0; i < 10; i++) sparks.emit(m.x, m.y, m.z, d.x * 2 + rr(-0.5, 0.5), rr(0, 0.6), d.z * 2 + rr(-0.5, 0.5), rr(0.2, 0.5), 0.05, 0.02, [0.6, 0.85, 1, 1], [0.2, 0.5, 1, 1], 1, 1); });
  once('glow', t > 99.6, () => ev('charge', 0.5, { small: 1 }));
  once('mb', t > 101.7, () => ev('minibeam', 1, { dur: 2.4 }));
  once('mbhit', t > 102.1, () => { ev('explode', 0.6, { x: 3.6 }); impactFlash = 0.8; impactPos.copy(RUBBLE); for (let i = 0; i < 25; i++) spawnDebris(RUBBLE.x, 0.3, RUBBLE.z, rr(-2, 2), rr(1, 4), rr(-2, 2), rr(0.03, 0.08), 0x5a5652); });
  // ---- parent
  gz.visible = t > 66;
  let walking = 0;
  if (t > 68 && t < 81.5) walking = 1;
  if (t > 107 && t < 112.5) walking = 0.5;
  if (t > 112.5) walking = 1;
  G.walk = lerp(G.walk, walking, 1 - Math.exp(-dt * 2.2));
  G.yaw = Math.PI * smooth(seg(t, 107, 112.5));
  const roars = [[84.3, 88.3], [104.2, 108]];
  G.roar = Math.max(...roars.map(([a, b]) => smooth(seg(t, a, a + 0.8)) * (1 - smooth(seg(t, b - 0.8, b)))));
  G.crouch = smooth(seg(t, 88.5, 91.5)) * (1 - smooth(seg(t, 95.5, 98)));
  G.charge = 0.55 * smooth(seg(t, 102.2, 103.8)) * (1 - smooth(seg(t, 107, 109)));
  // parent looks at the baby
  if (t > 82 && t < 107) { const dx = J.x - G.x, dz = J.z - G.z; G.aimYaw = lerp(G.aimYaw, clamp(Math.atan2(dx, dz), -1, 1), 1 - Math.exp(-dt * 2)); G.aimPitch = lerp(G.aimPitch, G.roar > 0.3 && t > 84 && t < 89 ? -0.45 : 0.55, 1 - Math.exp(-dt * 2)); }
  else { G.aimYaw *= Math.exp(-dt * 2); G.aimPitch *= Math.exp(-dt * 2); }
  const T = 2.9; const om = (2 * Math.PI / T) * (G.walk > 0.02 ? 1 : 0);
  const prevG = G.phase; G.phase += om * dt * (0.4 + 0.6 * G.walk);
  const turning = t > 107 && t < 112.5 ? 0.12 : 1;
  const v = LEG * 0.36 * Math.abs(Math.cos(G.phase)) * om * (0.4 + 0.6 * G.walk) * G.walk * turning;
  G.x += Math.sin(G.yaw) * v * dt; G.z += Math.cos(G.yaw) * v * dt;
  const sL = Math.floor((G.phase - Math.PI / 2) / Math.PI), sP = Math.floor((prevG - Math.PI / 2) / Math.PI);
  if (sL !== sP && G.walk > 0.3 && gz.visible) {
    const left = sL % 2 === 0; const fp = left ? probes.footL : probes.footR;
    ev('step', 1, { side: left ? 'L' : 'R' }); camShake.a = Math.max(camShake.a, 0.8);
    for (let i = 0; i < 8; i++) dust(fp.x + rr(-0.5, 0.5), 0.05, fp.z + rr(-0.5, 0.5), 1.1);
    for (let i = 0; i < 6; i++) spawnDebris(fp.x + rr(-0.6, 0.6), 0.05, fp.z + rr(-0.6, 0.6), rr(-1.5, 1.5), rr(1, 3), rr(-1.5, 1.5), rr(0.03, 0.07), 0x4a4846);
  }
  // distant thuds before we see him
  if (t > 66 && t < 70 && Math.floor(t / 1.35) !== Math.floor((t - dt) / 1.35)) { ev('step', 0.45, { far: 1 }); camShake.a = Math.max(camShake.a, 0.35); }
  once('r1', t > 84.3, () => ev('roar', 1)); once('r2', t > 104.2, () => ev('roar', 0.9, { soft: 1 }));
  once('heli', t > 24, () => ev('heli', 0.5, { dur: 64 }));
  // baby trots after the parent at the end
  if (t > 109) {
    const tx = G.x + 2.3, tz = G.z + 0.6; const dx = tx - J.x, dz = tz - J.z; const d = Math.hypot(dx, dz);
    if (d > 0.3) { let dy = Math.atan2(dx, dz) - J.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); J.yaw += dy * (1 - Math.exp(-dt * 3)); }
    const vv = Math.min(d * 1.6, 1.7) * J.walk; J.x += Math.sin(J.yaw) * vv * dt; J.z += Math.cos(J.yaw) * vv * dt;
  }
}

function miniBeamUpdate(t) {
  const a = t > 101.7 && t < 104.1 ? Math.min(1, (t - 101.7) / 0.15) * Math.min(1, (104.1 - t) / 0.3) * (0.75 + 0.25 * Math.sin(t * 40)) : 0;
  miniBeam.visible = a > 0.01; miniBeamMat.uniforms.time.value = t; miniBeamMat.uniforms.alpha.value = a;
  if (!miniBeam.visible) return;
  const from = jProbe.mouth.clone(); const to = RUBBLE.clone().add(V3(Math.sin(t * 5) * 0.2, 0, Math.cos(t * 4) * 0.2)); const len = from.distanceTo(to);
  miniBeam.position.copy(from); miniBeam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, V3(0, 1, 0))); miniBeam.rotateY(Math.PI); miniBeam.scale.set(0.035, 0.035, len);
  for (let i = 0; i < 5; i++) fire.emit(to.x, to.y, to.z, rr(-1.5, 1.5), rr(0.5, 2.5), rr(-1.5, 1.5), rr(0.25, 0.6), 0.25, rr(0.6, 1.1), [1, 0.85, 0.55, 1], [0.9, 0.2, 0.05, 0.5], 2, -0.6);
  for (let i = 0; i < 3; i++) sparks.emit(to.x, to.y, to.z, rr(-3, 3), rr(1, 4), rr(-3, 3), rr(0.3, 0.7), 0.05, 0.02, [1, 0.8, 0.5, 1], [1, 0.3, 0.05, 1], 0.5, 5);
  impactLight.position.copy(to).y += 0.4; impactLight.intensity = Math.max(impactLight.intensity, 18 * a);
  beamLight.position.copy(from); beamLight.intensity = Math.max(beamLight.intensity, 10 * a);
}

// ---------------------------------------------------------------- cameras
const camP = V3(), camT = V3();
const shots = [];
function shot(a, b, fn) { shots.push({ a, b, fn }); }
const gzPos = () => V3(G.x, 0, G.z);
const JH = () => V3(J.x, J.y + 1.15, J.z);
shot(0, 9, (t, u) => { const k = smooth(u); camP.set(E.x + lerp(-16, -7, k), lerp(13, 4.5, k), E.z + lerp(-14, -7.5, k)); camT.set(E.x, lerp(0.5, 1.0, k), E.z); camera.fov = 42; });
shot(9, 20, (t, u) => { const a = lerp(-2.4, -1.4, u); camP.set(E.x + Math.sin(a) * lerp(4.6, 3.8, u), lerp(1.4, 1.1, u), E.z + Math.cos(a) * lerp(4.6, 3.8, u)); camT.set(E.x, 1.15, E.z); camera.fov = 40; });
shot(20, 28, (t, u) => { camP.set(E.x + lerp(-0.9, -0.6, u), lerp(2.2, 2.0, u), E.z - lerp(1.8, 1.55, u)); camT.set(E.x, lerp(1.9, 1.7, u), E.z); camera.fov = 38; });
shot(28, 36, (t, u) => { camP.set(E.x + lerp(6.5, 5.5, u), lerp(1.0, 1.3, u), E.z + lerp(6, 5.4, u)); camT.set(E.x, 1.8, E.z); camera.fov = 44; });
shot(36, 44, (t, u) => { camP.set(E.x + lerp(1.6, 1.2, u), lerp(1.3, 1.25, u), E.z - lerp(3.3, 2.8, u)); camT.set(E.x, 1.3, E.z); camera.fov = 42; });
shot(44, 50, (t, u) => { camP.set(E.x + lerp(0.9, 1.1, u), lerp(1.4, 1.6, u), E.z - lerp(4.4, 4.6, u)); camT.set(E.x, lerp(1.6, 1.4, u), E.z); camera.fov = 46; });
shot(50, 58.5, (t, u) => { const h = JH(); camP.set(h.x + lerp(0.7, 0.5, u), lerp(0.9, 0.75, u), h.z - lerp(2.2, 1.9, u)); camT.copy(h).y -= 0.05; camera.fov = 40; });
shot(58.5, 66.5, (t, u) => { camP.set(J.x + lerp(1.1, 0.8, u), 0.62, J.z - lerp(2.9, 2.6, u)); camT.set(J.x, 0.75, J.z); camera.fov = 44; });
shot(66.5, 76, (t, u) => { camP.set(J.x + lerp(0.9, 0.7, u), lerp(0.75, 0.8, u), J.z + lerp(2.0, 1.7, u)); camT.set(lerp(J.x, G.x, 0.85), lerp(1.2, 2.6, smooth(u)), lerp(J.z - 6, G.z, smooth(u))); camera.fov = 46; });
shot(76, 84.3, (t, u) => { camP.set(G.x + lerp(9, 8, u), lerp(2.6, 3, u), G.z + lerp(4, 6, u)); camT.set(G.x, 3.6, G.z + 1.5); camera.fov = 42; });
shot(84.3, 88.5, (t, u) => { camP.set(G.x + lerp(5.2, 4.6, u), lerp(1.3, 1.2, u), G.z + lerp(10.5, 9.8, u)); camT.set(G.x, 4.6, G.z + 0.5); camera.fov = 44; });
shot(88.5, 94, (t, u) => { const h = JH(); camP.set(h.x + 0.45, h.y + 0.1, h.z + 1.25); camT.set(lerp(probes.mouth.x, h.x, 0.1), lerp(probes.mouth.y, h.y, 0.15), lerp(probes.mouth.z, h.z, 0.1)); camera.fov = 48; });
shot(94, 97.6, (t, u) => { const mx = (G.x + J.x) / 2, mz = (G.z + J.z) / 2; camP.set(mx + lerp(12, 11, u), lerp(2.4, 2.6, u), mz + lerp(1.2, 0.6, u)); camT.set(mx, 2.2, mz); camera.fov = 42; });
shot(97.6, 104.2, (t, u) => { camP.set(J.x + lerp(4.3, 3.9, u), lerp(1.15, 1.0, u), J.z + lerp(0.7, 0.4, u)); camT.set((J.x + RUBBLE.x) / 2, 0.75, (J.z + RUBBLE.z) / 2); camera.fov = 50; });
shot(104.2, 108.5, (t, u) => { camP.set(G.x + lerp(2.6, 3.2, u), lerp(0.45, 0.6, u), G.z + lerp(7.2, 8, u)); camT.set(G.x, lerp(3.6, 4.0, u), G.z + 1); camera.fov = 52; });
shot(108.5, 114, (t, u) => { camP.set(G.x + lerp(12, 11, u), lerp(3.5, 4, u), G.z + lerp(-2, -4, u)); camT.set(G.x + 1, 2, G.z - 1); camera.fov = 42; });
shot(114, T_END, (t, u) => { const k = smooth(u); camP.set(G.x + lerp(3, 4, k), lerp(2.5, 9, k), G.z + lerp(7, 13, k)); camT.set(G.x + 1, lerp(2.4, 1.5, k), G.z - lerp(4, 10, k)); camera.fov = 44; });

function cameraUpdate(t, dt) {
  const s = shots.find((s) => t >= s.a && t < s.b) || shots[shots.length - 1];
  s.fn(t, (t - s.a) / (s.b - s.a));
  camShake.a *= Math.exp(-dt * 3.5);
  const d = camP.distanceTo(gzPos()); const prox = clamp(10 / (d + 2), 0.3, 1.5);
  const k = camShake.a * 0.05 * prox;
  camP.x += (Math.sin(t * 37.3) + Math.sin(t * 61.7)) * k; camP.y += (Math.sin(t * 43.1) + Math.cos(t * 71.3)) * k; camT.x += Math.sin(t * 29.7) * k * 2;
  camP.x += Math.sin(t * 0.7) * 0.02; camP.y += Math.sin(t * 0.9 + 1) * 0.015;
  camera.position.copy(camP); camera.lookAt(camT); camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- time of day: dusk -> night
const cA = new THREE.Color(), cB = new THREE.Color();
let lastEnv = -99;
function timeOfDay(t) {
  const elev = lerp(-1.5, -9, smooth(seg(t, 0, 120)));
  setSunElev(elev);
  const night = smooth(seg(elev, -2, -8));
  hemi.intensity = lerp(0.8, 0.7, night); hemi.color.copy(cA.set(0x7078a8).lerp(cB.set(0x3a4470), night));
  sun.intensity = lerp(0.8, 1.15, night); sun.color.copy(cA.set(0xb8b8f0).lerp(cB.set(0x9db4ff), night));
  sun.position.set(-0.45, 0.6, 0.7).normalize();
  glowL.intensity = 0.4 * (1 - night);
  FOG.copy(cA.set(0x544a66).lerp(cB.set(0x1b1d30), night)); scene.fog.density = lerp(0.012, 0.015, night);
  for (const p of [smoke, fire, sparks, spray]) p.mesh.material.uniforms.fogDensity.value = scene.fog.density;
  starMat.opacity = smooth(seg(elev, -4, -8));
  moon.material.opacity = moonCore.material.opacity = smooth(seg(t, 20, 70));
  cityMat.emissiveIntensity = lerp(0.06, 0.16, night);
  renderer.toneMappingExposure = lerp(0.95, 1.05, night);
  smoke.mesh.material.uniforms.lightCol.value.setRGB(lerp(0.55, 0.32, night), lerp(0.5, 0.33, night), lerp(0.6, 0.45, night));
  if (t - lastEnv > 4) { lastEnv = t; updateEnv(); }
}

// ---------------------------------------------------------------- frame
let frameNo = 0;
function step(doRender = true) {
  const t = frameNo / FPS; TIME = t;
  timeOfDay(t);
  direct(t, DT);
  gz.position.set(G.x, G.y, G.z); gz.rotation.y = G.yaw;
  poseGodzilla(t, DT);
  const c = G.crouch;
  if (c > 0.001) {
    for (const [lg, kn, an] of [[legL, kneeL, ankL], [legR, kneeR, ankR]]) { lg.rotation.x -= 0.8 * c; kn.rotation.x += 1.5 * c; an.rotation.x = -(lg.rotation.x + kn.rotation.x) + 0.04; }
    center.position.y -= 160 * c; upper.rotation.x += 0.35 * c; upper2.rotation.x += 0.1 * c;
  }
  gz.updateMatrixWorld(true);
  readProbes();
  jr.position.set(J.x, J.y, J.z); jr.rotation.y = J.yaw;
  poseJr(t, DT); jr.updateMatrixWorld(true); readJr();
  updateHelis(t, DT);
  miniBeamUpdate(t);
  updateShards(DT);
  updateBuildings(DT);
  updateDebris(DT);
  // smoldering wrecks and ruins
  for (const p of smolder) if (rnd() < 0.08) smoke.emit(p.x + rr(-0.2, 0.2), 0.3, p.z + rr(-0.2, 0.2), 0.3, rr(0.4, 0.9), 0.1, rr(6, 9), 0.3, 2.2, [0.12, 0.11, 0.12, 0.55], [0.2, 0.19, 0.2, 0], 0.1, -0.04);
  if (rnd() < 0.15) { const a = rnd() * 6.28, r = rr(0.6, 2.5); smoke.emit(E.x + Math.cos(a) * r, 0.05, E.z + Math.sin(a) * r, rr(-0.1, 0.1), rr(0.05, 0.2), rr(-0.1, 0.1), rr(4, 7), 0.8, 2.5, [0.5, 0.42, 0.42, 0.18], [0.4, 0.38, 0.4, 0], 0.3, 0); } // ground steam around the egg
  if (t > 8 && t < 46 && rnd() < 0.25) { const a = rnd() * 6.28; sparks.emit(E.x + Math.cos(a) * rr(0.2, 1.3), rr(0.2, 2.4), E.z + Math.sin(a) * rr(0.2, 1.3), 0, rr(0.1, 0.35), 0, rr(1.5, 3), 0.05, 0.02, [1, 0.6, 0.3, 1], [1, 0.3, 0.1, 1], 0.2, -0.02); } // drifting embers
  smoke.update(DT); fire.update(DT); sparks.update(DT); spray.update(DT);
  gzMat.emissiveIntensity = 0.3 + G.charge * 2.2 + Math.sin(t * 6) * 0.1 * G.charge; eyeMat.emissiveIntensity = 0.6 + G.charge * 2;
  jSpine.emissiveIntensity = J.glow * (1.6 + Math.sin(t * 25) * 0.3);
  if (J.glow > 0.3) for (let i = 0; i < 2; i++) sparks.emit(J.x + rr(-0.15, 0.15), J.y + rr(0.6, 1.3), J.z - Math.cos(J.yaw) * rr(0.15, 0.35), rr(-0.1, 0.1), rr(0.3, 0.7), rr(-0.1, 0.1), rr(0.3, 0.6), 0.07, 0.02, [0.6, 0.85, 1, 1], [0.2, 0.5, 1, 1], 1, -0.3);
  if (G.charge > 0.1) for (let i = 0; i < 3 * G.charge; i++) { const p = probes.chest; sparks.emit(p.x + rr(-0.6, 0.6), p.y + rr(-1.2, 1.8), p.z - rr(0.3, 1.4), rr(-0.3, 0.3), rr(0.5, 1.5), rr(-0.3, 0.3), rr(0.3, 0.7), rr(0.12, 0.25), 0.02, [1, 0.4, 0.15, 1], [1, 0.1, 0.02, 1], 1, -0.5); }
  const burning = buildings.filter((b) => b.burning > 0).sort((a, b) => camera.position.distanceToSquared(V3(a.x, 0, a.z)) - camera.position.distanceToSquared(V3(b.x, 0, b.z)));
  fireLights.forEach((l, i) => { const b = burning[i]; if (b) { l.position.set(b.x, 0.8, b.z); l.intensity = 8 * b.burning * (0.8 + 0.2 * Math.sin(t * 13 + i * 3)); } else l.intensity = 0; });
  impactFlash *= Math.exp(-DT * 5); impactLight.intensity *= Math.exp(-DT * 8); impactLight.intensity = Math.max(impactLight.intensity, impactFlash * 40); if (impactFlash > 0.5) impactLight.position.copy(impactPos);
  beamLight.intensity *= Math.exp(-DT * 10);
  sun.target.position.set(lerp(E.x, G.x, 0.5), 0, lerp(E.z, G.z, 0.5)); sun.position.copy(sun.target.position).add(V3(-0.45, 0.6, 0.7).normalize().multiplyScalar(60));
  cameraUpdate(t, DT);
  finish.uniforms.time.value = t;
  finish.uniforms.flash.value = 0;
  let fade = 1 - smooth(seg(t, 0, 2.5));
  if (t > 116) fade = Math.max(fade, smooth(seg(t, 116, 117)) * 0.8);
  if (t > T_END - 0.6) fade = Math.max(fade, smooth(seg(t, T_END - 0.6, T_END)));
  finish.uniforms.fade.value = fade;
  finish.uniforms.titleA.value = smooth(seg(t, 116.3, 117.3)) * (1 - smooth(seg(t, T_END - 0.5, T_END)));
  if (doRender) composer.render();
  frameNo++;
}
window.GDBG_F = () => ({ G: [G.x, G.z, G.yaw], J: [J.x, J.y, J.z, J.yaw], free: shards.filter((s) => s.free).length });
window.TOTAL = Math.round(T_END * FPS);
window.renderTo = (n) => { while (frameNo < n) step(false); step(true); return frameNo; };
window.grab = (q = 0.93) => renderer.domElement.toDataURL('image/jpeg', q);
window.READY = true;
