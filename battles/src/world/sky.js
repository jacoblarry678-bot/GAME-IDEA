import * as THREE from 'three';
import { clamp, lerp, smooth, rng } from '../core/util.js';

/**
 * Atmosphere: sky dome (time of day, stars, rift/void mode), the Fracture in
 * the sky, floating fragments of other universes, lights, fog, environment
 * reflections and weather (rain + lightning).
 */
const KEYS = [
  // t, top, horizon, sun colour, sun intensity, hemi intensity, fog
  [0.0, 0x04050e, 0x191238, 0x8ea6ff, 0.6, 0.85, 0x0b0a1c],
  [0.2, 0x0a0d2a, 0x3a2050, 0x9fb0ff, 0.55, 0.8, 0x141029],
  [0.25, 0x1d2a5c, 0xd9825f, 0xffb27a, 1.1, 0.8, 0x6a5a6e],
  [0.32, 0x2a5fa8, 0x9cc4e6, 0xfff0dc, 2.0, 1.05, 0x8fa8c0],
  [0.5, 0x2d6ed0, 0xb6d4f0, 0xfff6ea, 2.5, 1.15, 0x9db6cf],
  [0.68, 0x2c5aa0, 0xa8bfd8, 0xffe7c8, 2.0, 1.0, 0x8a9db8],
  [0.75, 0x2a2766, 0xe06a52, 0xff9a6a, 1.0, 0.75, 0x5a4058],
  [0.8, 0x0b0c26, 0x2c1a52, 0x9fb0ff, 0.6, 0.85, 0x120e26],
  [1.0, 0x04050e, 0x191238, 0x8ea6ff, 0.6, 0.85, 0x0b0a1c],
];

function sampleKeys(t) {
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++) if (t >= KEYS[i][0] && t <= KEYS[i + 1][0]) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  const k = smooth(clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1));
  const c = (i) => new THREE.Color(a[i]).lerp(new THREE.Color(b[i]), k);
  return { top: c(1), horizon: c(2), sun: c(3), sunI: lerp(a[4], b[4], k), hemiI: lerp(a[5], b[5], k), fog: c(6) };
}

export function nightFactor(t) {
  // 1 at night, 0 in daylight
  if (t > 0.3 && t < 0.7) return 0;
  if (t >= 0.7 && t <= 0.8) return smooth((t - 0.7) / 0.1);
  if (t >= 0.2 && t <= 0.3) return 1 - smooth((t - 0.2) / 0.1);
  return 1;
}

export class Atmosphere {
  constructor(engine, uniforms, settings) {
    this.engine = engine;
    this.scene = engine.scene;
    this.uniforms = uniforms;
    this.settings = settings;
    this.time = 0.92;
    this.cycle = false; // advance time of day
    this.daySeconds = 1200;
    this.rift = 0; // 0 = normal sky, 1 = corrupted dimension
    this.riftTarget = 0;
    this.veil = 0; this.veilTarget = 0; // Darth Raylee's darkness (Chapter 2)
    this.indoor = 0; // underground facility: no sun, dim fill
    this.draft = 0; // the Forgotten Dimension: pale, flat, unfinished light (Chapter 4)
    this.storm = 0; // the Storm Sand King's sandstorm
    this.inForgotten = false;
    this.temple = 0; // the Ancient Temple: warm, low desert sun (Chapter 5)
    this.templeDark = 0; // inside its dark halls
    this.inTemple = false;
    this.spored = 0; // the Spored Universe: sick green-teal haze (Chapter 6)
    this.sporeHeal = 0; // ...and how far it has healed
    this.inSpored = false;
    this.shorts = 0; // the Animated Shorts Universe: flat, bright cartoon daylight (Chapter 7)
    this.inShorts = false;
    this.afterlife = 0; // the Gaming Afterlife: deep blue void light (Chapter 8)
    this.inAfterlife = false;
    this.convergence = 0; // the Convergence: six skies at war, a white crack down the middle (Chapter 9)
    this.inConvergence = false;
    this.lostsave = 0; // the Lost Save: an arcade sunset that never finishes setting (Chapter 10)
    this.inLostSave = false;
    this.ascent = 0; // the Ascent: white-gold light above the clouds (Chapter 11)
    this.inAscent = false;
    this.zeropoint = 0; // the Zero Point: white floors in an ink-black void (Chapter 12)
    this.inZeroPoint = false;
    this.rain = 0; this.rainTarget = 0;
    this.lightningT = 4;
    this.flash = 0;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.buildSky();
    this.buildLights();
    this.buildFracture();
    this.buildFragments();
    this.buildVoid();
    this.buildRain();
    this.scene.fog = new THREE.FogExp2(0x0b0a1c, 0.0042);
    this.pmrem = new THREE.PMREMGenerator(engine.renderer);
    this.envScene = new THREE.Scene();
    this.envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.skyMat);
    this.envScene.add(this.envSky);
    this.lastEnvT = -1;
    this.apply(true);
  }

  buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uNight: this.uniforms.uNight,
        uTime: this.uniforms.uTime, uRift: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `
        uniform vec3 uTop, uHorizon, uSunDir; uniform float uNight, uTime, uRift; varying vec3 vDir;
        float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float y = clamp(d.y, -0.2, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(max(y, 0.0), 0.55));
          col = mix(col, uHorizon * 0.4, smoothstep(0.0, -0.2, d.y));
          // stars
          vec3 sp = floor(d * 220.0);
          float s = step(0.9965, h(sp)) * (0.6 + 0.4 * sin(uTime * 3.0 + h(sp + 1.0) * 40.0));
          col += vec3(s) * uNight * smoothstep(0.0, 0.25, d.y);
          // sun / moon disc + glow
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          col += mix(vec3(1.0, 0.85, 0.6), vec3(0.75, 0.82, 1.0), uNight) * (pow(sd, 900.0) * 3.0 + pow(sd, 12.0) * 0.18);
          // corrupted dimension: void + triangle lattice
          if (uRift > 0.001) {
            vec3 v = mix(vec3(0.02, 0.0, 0.05), vec3(0.12, 0.03, 0.25), pow(max(y, 0.0), 0.7));
            vec2 q = vec2(atan(d.z, d.x) * 6.0, d.y * 14.0 + uTime * 0.15);
            vec2 c = floor(q); vec2 f = fract(q);
            float tri = step(f.x, f.y);
            float id = h(vec3(c, tri));
            float edge = smoothstep(0.05, 0.0, min(min(f.x, f.y), abs(f.x - f.y)));
            vec3 tc = mix(vec3(0.15, 0.4, 1.0), vec3(0.7, 0.3, 1.0), id);
            v += tc * (edge * 0.35 + step(0.96, id) * 0.5 * (0.5 + 0.5 * sin(uTime * 2.0 + id * 20.0)));
            col = mix(col, v, uRift);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(850, 48, 24), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.group.add(this.sky);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0x8899ff, 0x1a1420, 0.6);
    this.previewBoost = 0; // menu character preview fill
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 400;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.6;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    // the fracture throws violet light onto the city
    this.riftLight = new THREE.DirectionalLight(0x8a5cff, 0.35);
    this.riftLight.position.set(0, 200, -80);
    this.scene.add(this.riftLight);
  }

  buildFracture() {
    this.fractureMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { uOpen: { value: 0 }, uTime: this.uniforms.uTime, uRage: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uOpen, uTime, uRage; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float crack(vec2 uv, float off, float amp, float w, float x0, float x1){
          float x = uv.x;
          float cy = 0.5 + off + amp * (0.5*sin(x*9.1+off*7.0) + 0.3*sin(x*23.7+1.3) + 0.15*sin(x*61.0+off*3.0));
          float span = smoothstep(x0, x0 + 0.08, x) * smoothstep(x1, x1 - 0.08, x);
          float width = w * span * pow(sin(3.14159 * clamp((x - x0) / (x1 - x0), 0.0, 1.0)), 0.6);
          return width - abs(uv.y - cy);
        }
        void main(){
          vec2 uv = vUv;
          float o = uOpen;
          float m = crack(uv, 0.0, 0.18, 0.11 * o, 0.04, 0.96);
          float b1 = crack(uv, 0.18, 0.12, 0.025 * o, 0.25, 0.55);
          float b2 = crack(uv, -0.2, 0.1, 0.02 * o, 0.5, 0.85);
          float b3 = crack(uv, 0.3, 0.08, 0.012 * o, 0.62, 0.8);
          float d = max(max(m, b1), max(b2, b3));
          float inside = smoothstep(0.0, 0.006, d);
          float edge = smoothstep(-0.01, 0.0, d) * (1.0 - smoothstep(0.0, 0.012, d));
          float halo = d < 0.0 ? exp(d * 55.0) : 0.0;
          vec2 q = uv * vec2(8.0, 4.0);
          float sw = n(q + vec2(uTime * 0.3, -uTime * 0.2)) * 0.6 + n(q * 2.3 - uTime * 0.4) * 0.4;
          // the other side: a deep void with drifting nebula and stars
          vec3 inner = mix(vec3(0.03, 0.01, 0.1), vec3(0.25, 0.35, 0.95), sw * sw);
          inner += vec3(0.5, 0.2, 0.9) * pow(sw, 4.0) * 0.8;
          inner += vec3(step(0.985, h(floor(uv * 300.0)))) * 1.2;
          inner = mix(inner, vec3(0.9, 0.2, 0.45), uRage * 0.5 * sw);
          vec3 ec = mix(vec3(0.55, 0.85, 1.0), vec3(0.95, 0.55, 1.0), sin(uTime * 3.0) * 0.5 + 0.5);
          vec3 col = inner * inside + ec * (edge * 1.6 + halo * 0.45);
          float a = clamp(inside + edge + halo * 0.55, 0.0, 1.0);
          gl_FragColor = vec4(col / max(a, 0.001), a);
        }`,
    });
    this.fracture = new THREE.Mesh(new THREE.PlaneGeometry(300, 160), this.fractureMat);
    this.fracture.position.set(0, 175, -70);
    this.fracture.rotation.x = 0.55;
    this.fracture.frustumCulled = false;
    this.fracture.renderOrder = -5;
    this.group.add(this.fracture);
  }

  /** Shards of other universes hanging in the sky. */
  buildFragments() {
    const R = rng(404);
    const worlds = [
      { a: '#1d4d2a', b: '#8fe07a', kind: 'spore' }, // fungal world
      { a: '#071a3a', b: '#38b6ff', kind: 'tri' }, // gaming afterlife
      { a: '#3a2410', b: '#f0b44a', kind: 'dune' }, // desert storm
      { a: '#2a0b18', b: '#ff4f6e', kind: 'crack' }, // fractured timeline
      { a: '#2b2b22', b: '#d9d0a8', kind: 'old' }, // the original world (sepia)
      { a: '#13082c', b: '#a77bff', kind: 'tri' },
    ];
    this.fragments = [];
    worlds.forEach((w, i) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const g = cv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, w.a); gr.addColorStop(1, w.b);
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      g.globalAlpha = 0.85;
      if (w.kind === 'spore') for (let k = 0; k < 9; k++) { const x = R() * 256, hh = 60 + R() * 120; g.fillStyle = '#0c2414'; g.fillRect(x - 4, 256 - hh, 8, hh); g.beginPath(); g.ellipse(x, 256 - hh, 30 + R() * 20, 16, 0, 0, Math.PI * 2); g.fill(); }
      if (w.kind === 'tri') { g.strokeStyle = w.b; g.lineWidth = 3; for (let k = 0; k < 7; k++) { const x = R() * 256, y = R() * 256, s = 12 + R() * 30; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y + s); g.lineTo(x - s, y + s); g.closePath(); g.stroke(); } }
      if (w.kind === 'dune') { g.fillStyle = '#5a3a18'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(0, 256); for (let x = 0; x <= 256; x += 16) g.lineTo(x, 170 + k * 25 + Math.sin(x * 0.03 + k) * 20); g.lineTo(256, 256); g.fill(); } }
      if (w.kind === 'crack') { g.strokeStyle = '#ffd0da'; g.lineWidth = 2; for (let k = 0; k < 5; k++) { g.beginPath(); let x = R() * 256, y = 0; g.moveTo(x, y); while (y < 256) { x += (R() - 0.5) * 40; y += 20 + R() * 20; g.lineTo(x, y); } g.stroke(); } }
      if (w.kind === 'old') { g.fillStyle = '#4a4636'; for (let k = 0; k < 8; k++) { const x = k * 34 + R() * 10, hh = 40 + R() * 90; g.fillRect(x, 256 - hh, 26, hh); } }
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.BufferGeometry();
      const s = R.range(40, 70);
      const pts = [[0, s], [s * R.range(0.7, 1.1), -s * R.range(0.5, 0.9)], [-s * R.range(0.7, 1.1), -s * R.range(0.4, 0.8)], [s * 0.2, -s * 0.2]];
      geo.setAttribute('position', new THREE.Float32BufferAttribute([...pts[0], 0, ...pts[1], 0, ...pts[2], 0, ...pts[1], 0, ...pts[3], 0, ...pts[2], 0].map((v) => v), 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 1, 1, 0, 0, 0, 1, 0, 0.6, 0.4, 0, 0], 2));
      const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
      const m = new THREE.Mesh(geo, mat);
      const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.slice(0, 3).map((p) => new THREE.Vector3(p[0], p[1], 0))), new THREE.LineBasicMaterial({ color: 0xbfd8ff, fog: false }));
      m.add(edge);
      const a = (i / worlds.length) * Math.PI * 2 + 0.4, r = R.range(380, 470);
      m.position.set(Math.cos(a) * r, R.range(150, 260), Math.sin(a) * r);
      m.lookAt(0, 0, 0);
      m.userData = { base: m.position.clone(), ph: R() * 6, spin: R.range(-0.04, 0.04) };
      m.visible = false;
      this.fragments.push(m);
      this.group.add(m);
    });
  }

  /** Floating debris that surrounds the arena in the corrupted dimension. */
  buildVoid() {
    const R = rng(99);
    this.voidGroup = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2338, roughness: 0.8, emissive: 0x2a1060, emissiveIntensity: 0.4, flatShading: true });
    const triMat = new THREE.MeshBasicMaterial({ color: 0x4a8cff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, fog: false });
    const triGeo = new THREE.CircleGeometry(1, 3);
    this.voidRocks = [];
    for (let i = 0; i < 46; i++) {
      const rock = new THREE.Mesh(i % 3 === 0 ? triGeo : geo, i % 3 === 0 ? triMat : mat);
      const a = R() * Math.PI * 2, r = R.range(55, 140);
      const s = i % 3 === 0 ? R.range(3, 9) : R.range(2, 7);
      rock.scale.setScalar(s);
      rock.position.set(Math.cos(a) * r, R.range(8, 70), Math.sin(a) * r);
      rock.userData = { a, r, y: rock.position.y, sp: R.range(0.02, 0.06) * (R() < 0.5 ? -1 : 1), rot: R.range(0.1, 0.5) };
      this.voidRocks.push(rock);
      this.voidGroup.add(rock);
    }
    this.voidGroup.visible = false;
    this.scene.add(this.voidGroup);
  }

  buildRain() {
    const N = 2200;
    const pos = new Float32Array(N * 6);
    this.rainData = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.rainData[i * 3] = (Math.random() - 0.5) * 60; this.rainData[i * 3 + 1] = Math.random() * 40; this.rainData[i * 3 + 2] = (Math.random() - 0.5) * 60; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainMesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.35, fog: true }));
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.scene.add(this.rainMesh);
  }

  setTime(t) { this.time = ((t % 1) + 1) % 1; this.apply(true); }
  setFracture(open) { this.fractureMat.uniforms.uOpen.value = open; for (const f of this.fragments) f.visible = open > 0.3; }

  apply(forceEnv = false) {
    const k = sampleKeys(this.time);
    const night = nightFactor(this.time);
    this.uniforms.uNight.value = night;
    const rainDim = 1 - this.rain * 0.35;
    const riftC = new THREE.Color(0x14052a);
    this.skyMat.uniforms.uTop.value.copy(k.top).multiplyScalar(rainDim);
    this.skyMat.uniforms.uHorizon.value.copy(k.horizon).lerp(new THREE.Color(0x4a4a5a), this.rain * 0.4);
    this.skyMat.uniforms.uRift.value = this.rift;
    const a = (this.time - 0.25) * Math.PI * 2; // sun angle; at night the moon takes over
    const sunUp = Math.sin(a);
    const dir = new THREE.Vector3(Math.cos(a) * 0.8, Math.abs(sunUp) * 0.9 + 0.25, 0.45).normalize();
    this.skyMat.uniforms.uSunDir.value.copy(dir);
    this.sunDir = dir;
    this.sun.color.copy(k.sun);
    this.sun.intensity = k.sunI * (1 - this.rain * 0.5) * (1 - this.rift * 0.5) * (1 - this.veil * 0.8) * (1 - this.indoor * 0.92);
    this.hemi.color.copy(k.top).lerp(new THREE.Color(0xffffff), 0.35).lerp(new THREE.Color(0x7a4cff), this.rift * 0.6);
    this.hemi.groundColor.set(0x1a1420);
    this.hemi.intensity = k.hemiI * (1 + this.flash * 3 + this.previewBoost) * (1 - this.veil * 0.5);
    if (this.indoor > 0) {
      // the lab has its own work lighting, whatever the time outside
      this.hemi.color.lerp(new THREE.Color(0xcfe4ff), this.indoor);
      this.hemi.groundColor.lerp(new THREE.Color(0x2a3440), this.indoor);
      this.hemi.intensity = lerp(this.hemi.intensity, 1.35, this.indoor);
    }
    if (this.draft > 0) {
      // an unfinished world: flat, even, slightly too bright, like an editor viewport
      this.hemi.color.lerp(new THREE.Color(0xe8eef8), this.draft);
      this.hemi.groundColor.lerp(new THREE.Color(0x6a7080), this.draft);
      this.hemi.intensity = lerp(this.hemi.intensity, 1.3, this.draft);
      this.sun.color.lerp(new THREE.Color(0xffffff), this.draft);
      this.sun.intensity = lerp(this.sun.intensity, 1.7, this.draft);
    }
    if (this.temple > 0) {
      // late sun through sandstone: amber light, deep warm shadows; darker in the halls
      this.hemi.color.lerp(new THREE.Color(0xffd8a8), this.temple);
      this.hemi.groundColor.lerp(new THREE.Color(0x5a3420), this.temple);
      this.hemi.intensity = lerp(this.hemi.intensity, lerp(1.1, 0.42, this.templeDark), this.temple);
      this.sun.color.lerp(new THREE.Color(0xffb468), this.temple);
      this.sun.intensity = lerp(this.sun.intensity, lerp(1.9, 0.25, this.templeDark), this.temple);
    }
    if (this.spored > 0) {
      // light filtered through spore haze: green-teal and dim; warm and clear once it heals
      const h = this.sporeHeal;
      this.hemi.color.lerp(new THREE.Color(0xa8e0b0).lerp(new THREE.Color(0xfff0d8), h), this.spored);
      this.hemi.groundColor.lerp(new THREE.Color(0x2a3420), this.spored);
      this.hemi.intensity = lerp(this.hemi.intensity, lerp(0.75, 1.1, h), this.spored);
      this.sun.color.lerp(new THREE.Color(0xc8ff9a).lerp(new THREE.Color(0xffe0b0), h), this.spored);
      this.sun.intensity = lerp(this.sun.intensity, lerp(0.8, 1.7, h), this.spored);
    }
    if (this.shorts > 0) {
      // cartoon daylight: strong, warm, nearly shadowless
      this.hemi.color.lerp(new THREE.Color(0xfff8f0), this.shorts);
      this.hemi.groundColor.lerp(new THREE.Color(0x8a9ab0), this.shorts);
      this.hemi.intensity = lerp(this.hemi.intensity, 1.5, this.shorts);
      this.sun.color.lerp(new THREE.Color(0xfff0d0), this.shorts);
      this.sun.intensity = lerp(this.sun.intensity, 1.6, this.shorts);
    }
    if (this.afterlife > 0) {
      // light from below: the void glows blue, the sky is nearly black
      this.hemi.color.lerp(new THREE.Color(0x8ab8ff), this.afterlife);
      this.hemi.groundColor.lerp(new THREE.Color(0x1a4a9a), this.afterlife);
      this.hemi.intensity = lerp(this.hemi.intensity, 1.05, this.afterlife);
      this.sun.color.lerp(new THREE.Color(0xbfe0ff), this.afterlife);
      this.sun.intensity = lerp(this.sun.intensity, 1.1, this.afterlife);
    }
    if (this.lostsave > 0) {
      this.hemi.color.lerp(new THREE.Color(0xffd8e8), this.lostsave);
      this.hemi.groundColor.lerp(new THREE.Color(0x3a2a4a), this.lostsave);
      this.hemi.intensity = lerp(this.hemi.intensity, 1.15, this.lostsave);
      this.sun.color.lerp(new THREE.Color(0xffb08a), this.lostsave);
      this.sun.intensity = lerp(this.sun.intensity, 1.25, this.lostsave);
    }
    if (this.ascent > 0) {
      // above the clouds: a deep blue zenith over a pale gold-violet horizon, so white and gold read against it
      this.hemi.color.lerp(new THREE.Color(0xf4ead8), this.ascent);
      this.hemi.groundColor.lerp(new THREE.Color(0x4a4468), this.ascent);
      this.hemi.intensity = lerp(this.hemi.intensity, 0.95, this.ascent);
      this.sun.color.lerp(new THREE.Color(0xffe6c0), this.ascent);
      this.sun.intensity = lerp(this.sun.intensity, 1.3, this.ascent);
      this.skyMat.uniforms.uTop.value.lerp(new THREE.Color(0x1e2a66), this.ascent);
      this.skyMat.uniforms.uHorizon.value.lerp(new THREE.Color(0xb8a8cc), this.ascent);
    }
    if (this.zeropoint > 0) {
      // ink-black void, cool white light: the floors read like paper, the heroes like ink
      this.hemi.color.lerp(new THREE.Color(0xe8ecff), this.zeropoint);
      this.hemi.groundColor.lerp(new THREE.Color(0x30304a), this.zeropoint);
      this.hemi.intensity = lerp(this.hemi.intensity, 1.05, this.zeropoint);
      this.sun.color.lerp(new THREE.Color(0xffffff), this.zeropoint);
      this.sun.intensity = lerp(this.sun.intensity, 1.35, this.zeropoint);
    }
    if (this.convergence > 0) {
      this.hemi.color.lerp(new THREE.Color(0xe8d8ff), this.convergence);
      this.hemi.groundColor.lerp(new THREE.Color(0x4a3a5a), this.convergence);
      this.hemi.intensity = lerp(this.hemi.intensity, 1.2, this.convergence);
      this.sun.color.lerp(new THREE.Color(0xfff2e0), this.convergence);
      this.sun.intensity = lerp(this.sun.intensity, 1.35, this.convergence);
    }
    if (this.storm > 0) {
      this.hemi.color.lerp(new THREE.Color(0xe0c090), this.storm * 0.7);
      this.sun.intensity *= 1 - this.storm * 0.6;
    }
    const fog = this.scene.fog;
    fog.color.copy(k.fog).lerp(new THREE.Color(0x3a3d4a), this.rain * 0.4).lerp(riftC, this.rift);
    fog.color.lerp(new THREE.Color(0x0a0612), this.veil * 0.85);
    fog.density = 0.0036 + this.rain * 0.004 + this.rift * 0.004 + night * 0.0008 + this.veil * 0.014;
    if (this.indoor > 0) { fog.color.lerp(new THREE.Color(0x0c1418), this.indoor); fog.density = lerp(fog.density, 0.012, this.indoor); }
    if (this.draft > 0) { fog.color.lerp(new THREE.Color(0xd8dee8), this.draft); fog.density = lerp(fog.density, 0.0042, this.draft); }
    if (this.storm > 0) { fog.color.lerp(new THREE.Color(0xb89a68), this.storm); fog.density = lerp(fog.density, 0.045, this.storm); }
    if (this.temple > 0) { fog.color.lerp(new THREE.Color(0xc89060), this.temple).lerp(new THREE.Color(0x1a0e08), this.templeDark * this.temple); fog.density = lerp(fog.density, lerp(0.0045, 0.03, this.templeDark), this.temple); }
    if (this.spored > 0) { fog.color.lerp(new THREE.Color(0x4a6a40).lerp(new THREE.Color(0xb8c8a8), this.sporeHeal), this.spored); fog.density = lerp(fog.density, lerp(0.016, 0.006, this.sporeHeal), this.spored); }
    if (this.shorts > 0) { fog.color.lerp(new THREE.Color(0xa8dcff), this.shorts); fog.density = lerp(fog.density, 0.0035, this.shorts); }
    if (this.afterlife > 0) { fog.color.lerp(new THREE.Color(0x061430), this.afterlife); fog.density = lerp(fog.density, 0.006, this.afterlife); }
    if (this.lostsave > 0) { fog.color.lerp(new THREE.Color(0x3a2440), this.lostsave); fog.density = lerp(fog.density, 0.004, this.lostsave); }
    if (this.ascent > 0) { fog.color.lerp(new THREE.Color(0x8e88b0), this.ascent); fog.density = lerp(fog.density, 0.0026, this.ascent); }
    if (this.zeropoint > 0) { fog.color.lerp(new THREE.Color(0x07070e), this.zeropoint); fog.density = lerp(fog.density, 0.0032, this.zeropoint); }
    if (this.convergence > 0) { fog.color.lerp(new THREE.Color(0x2a2236), this.convergence); fog.density = lerp(fog.density, 0.0045, this.convergence); }
    this.riftLight.intensity = 0.25 + this.fractureMat.uniforms.uOpen.value * 0.35 + this.rift * 1.2;
    this.engine.renderer.toneMappingExposure = lerp(1.0, 1.12, night);
    if (forceEnv || Math.abs(this.time - this.lastEnvT) > 0.02 || this._lastRift !== this.rift) this.updateEnv();
  }

  updateEnv() {
    this.lastEnvT = this.time;
    this._lastRift = this.rift;
    try {
      const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      if (this.envRT) this.envRT.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = 0.55;
    } catch { /* PMREM unsupported */ }
  }

  update(dt, focus) {
    if (this.cycle) this.time = (this.time + dt / this.daySeconds) % 1;
    // rift transition
    if (this.rift !== this.riftTarget) {
      this.rift += Math.sign(this.riftTarget - this.rift) * Math.min(Math.abs(this.riftTarget - this.rift), dt * 0.7);
    }
    this.voidGroup.visible = this.rift > 0.02 && !this.inFractured && !this.inForgotten && !this.inTemple && !this.inSpored && !this.inShorts && !this.inAfterlife && !this.inConvergence && !this.inLostSave && !this.inAscent && !this.inZeroPoint;
    if (this.voidGroup.visible) {
      const t = this.uniforms.uTime.value;
      for (const r of this.voidRocks) {
        const u = r.userData;
        const a = u.a + t * u.sp;
        r.position.set(Math.cos(a) * u.r, u.y + Math.sin(t * 0.5 + u.a * 3) * 2 - (1 - this.rift) * 90, Math.sin(a) * u.r);
        r.rotation.x += dt * u.rot; r.rotation.y += dt * u.rot * 0.7;
      }
    }
    this.veil += (this.veilTarget - this.veil) * Math.min(1, dt * 0.9);
    // weather
    this.rain += (this.rainTarget - this.rain) * Math.min(1, dt * 0.4);
    this.rainMesh.visible = this.rain > 0.03 && this.indoor < 0.5 && !this.inTemple && !this.inSpored && !this.inShorts && !this.inAfterlife && !this.inConvergence && !this.inLostSave && !this.inAscent && !this.inZeroPoint;
    if (this.rainMesh.visible) this.updateRain(dt, focus);
    if (this.rain > 0.5) {
      this.lightningT -= dt;
      if (this.lightningT <= 0) { this.lightningT = 7 + Math.random() * 14; this.flash = 1; this.onLightning?.(); }
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    this.engine.grade.uniforms.uFlash.value = Math.max(this.engine.grade.uniforms.uFlash.value * 0.9, this.flash * 0.25);
    // shadow camera follows the action
    if (focus) {
      const d = this.sunDir;
      this.sun.position.set(focus.x + d.x * 150, focus.y + d.y * 150, focus.z + d.z * 150);
      this.sun.target.position.set(focus.x, focus.y, focus.z);
      this.barrierNear?.copy(focus);
    }
    const t = this.uniforms.uTime.value;
    for (const f of this.fragments) {
      f.position.y = f.userData.base.y + Math.sin(t * 0.2 + f.userData.ph) * 6;
      f.rotation.z += f.userData.spin * dt;
    }
    this.apply(false);
  }

  updateRain(dt, focus) {
    const pos = this.rainMesh.geometry.attributes.position.array;
    const N = this.rainData.length / 3;
    const n = Math.floor(N * Math.min(1, this.rain));
    const fx = focus ? focus.x : 0, fz = focus ? focus.z : 0, fy = focus ? focus.y : 0;
    for (let i = 0; i < N; i++) {
      let y = this.rainData[i * 3 + 1] - dt * 32;
      if (y < 0) y += 40;
      this.rainData[i * 3 + 1] = y;
      const x = fx + this.rainData[i * 3], z = fz + this.rainData[i * 3 + 2], yy = fy - 8 + y;
      const o = i * 6;
      if (i >= n) { pos[o + 1] = pos[o + 4] = -1000; continue; }
      pos[o] = x; pos[o + 1] = yy; pos[o + 2] = z;
      pos[o + 3] = x + 0.08; pos[o + 4] = yy - 0.9; pos[o + 5] = z + 0.05;
    }
    this.rainMesh.geometry.attributes.position.needsUpdate = true;
    this.rainMesh.material.opacity = 0.35 * this.rain;
  }
}
