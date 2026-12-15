import * as THREE from 'three';
import { rand, clamp } from '../core/util.js';

/**
 * Visual effects pools: additive energy particles (circles and triangles),
 * dust/smoke, physical debris chunks, shockwave rings, slash arcs, flash
 * spheres, beams and short-lived point lights. Everything is pooled so a
 * building collapse doesn't allocate.
 */
const PART_VS = `
  attribute float aSize; attribute vec4 aColor; attribute float aShape;
  varying vec4 vColor; varying float vShape;
  void main(){
    vColor = aColor; vShape = aShape;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = min(aSize * (300.0 / -mv.z), 72.0); // keep particles near the camera from filling the screen
    gl_Position = projectionMatrix * mv;
  }`;
const PART_FS = `
  varying vec4 vColor; varying float vShape;
  void main(){
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float a;
    if (vShape > 0.5) {
      // equilateral-ish triangle
      p.y = -p.y;
      float d = max(abs(p.x) * 0.866 + p.y * 0.5, -p.y);
      a = smoothstep(0.62, 0.45, d);
    } else {
      a = smoothstep(1.0, 0.0, length(p));
      a *= a;
    }
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor.rgb, vColor.a * a);
  }`;

class ParticleSystem {
  constructor(scene, n, blending) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.base = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.size0 = new Float32Array(n);
    this.shape = new Float32Array(n);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aShape', new THREE.BufferAttribute(this.shape, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: PART_VS, fragmentShader: PART_FS, transparent: true, depthWrite: false, blending });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -9999;
  }
  spawn(x, y, z, vx, vy, vz, color, alpha, size, life, opts = {}) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.base[i * 4] = color.r; this.base[i * 4 + 1] = color.g; this.base[i * 4 + 2] = color.b; this.base[i * 4 + 3] = alpha;
    this.size0[i] = size; this.size[i] = size;
    this.shape[i] = opts.tri ? 1 : 0;
    this.life[i] = life; this.max[i] = life;
    this.grav[i] = opts.grav ?? 0; this.drag[i] = opts.drag ?? 1.5; this.grow[i] = opts.grow ?? 0;
  }
  update(dt) {
    const { pos, vel, col, base, size, size0, life, max, grav, drag, grow } = this;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { pos[i * 3 + 1] = -9999; col[i * 4 + 3] = 0; continue; }
      const k = Math.exp(-drag[i] * dt);
      vel[i * 3] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k - grav[i] * dt; vel[i * 3 + 2] *= k;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const t = life[i] / max[i];
      col[i * 4] = base[i * 4]; col[i * 4 + 1] = base[i * 4 + 1]; col[i * 4 + 2] = base[i * 4 + 2];
      col[i * 4 + 3] = base[i * 4 + 3] * Math.min(1, t * 2.5);
      size[i] = size0[i] * (1 + grow[i] * (1 - t));
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true; a.aColor.needsUpdate = true; a.aSize.needsUpdate = true; a.aShape.needsUpdate = true;
  }
  clear() { this.life.fill(0); for (let i = 0; i < this.n; i++) this.pos[i * 3 + 1] = -9999; }
}

export class FX {
  constructor(scene, collision, settings) {
    this.scene = scene;
    this.col = collision;
    this.settings = settings;
    this.audio = null;
    this.shake = null; // (amount, at) => void, set by the game
    const q = settings.gfx.particles;
    this.quality = q;
    this.glow = new ParticleSystem(scene, Math.floor(5000 * Math.max(q, 0.5)), THREE.AdditiveBlending);
    this.smoke = new ParticleSystem(scene, Math.floor(1600 * Math.max(q, 0.5)), THREE.NormalBlending);
    this.c = new THREE.Color();
    this.buildDebris();
    this.buildRings();
    this.buildArcs();
    this.buildFlashes();
    this.lights = [];
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 18, 2);
      l.userData.t = 0;
      scene.add(l);
      this.lights.push(l);
    }
    this.beams = [];
  }

  // -------------------------------------------------------------- particles
  burst(p, n, color, opts = {}) {
    n = Math.max(1, Math.round(n * this.quality));
    const c = this.c.set(color);
    const sp = opts.speed ?? 8, size = opts.size ?? 0.5, life = opts.life ?? 0.6;
    for (let i = 0; i < n; i++) {
      let vx = rand(-1, 1), vy = rand(-1, 1) + (opts.up ?? 0), vz = rand(-1, 1);
      const l = Math.hypot(vx, vy, vz) || 1;
      const s = sp * rand(0.4, 1);
      this.glow.spawn(p.x, p.y, p.z, (vx / l) * s, (vy / l) * s, (vz / l) * s, c, opts.alpha ?? 1, size * rand(0.6, 1.3), life * rand(0.6, 1.2), { tri: opts.tri ?? Math.random() < 0.35, grav: opts.grav ?? 0, drag: opts.drag ?? 3 });
    }
  }
  /** Rising aura particles around a point (transformation aura). */
  aura(p, radius, color, n = 2, opts = {}) {
    const c = this.c.set(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = radius * Math.sqrt(Math.random());
      this.glow.spawn(p.x + Math.cos(a) * r, p.y + rand(0, opts.h ?? 1.6), p.z + Math.sin(a) * r, rand(-0.3, 0.3), rand(1.5, 4) * (opts.rise ?? 1), rand(-0.3, 0.3), c, 0.9, rand(0.15, 0.4) * (opts.size ?? 1), rand(0.4, 0.9), { tri: Math.random() < 0.6, drag: 1 });
    }
  }
  trail(p, color, size = 0.4, life = 0.3) {
    this.glow.spawn(p.x, p.y, p.z, rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4), this.c.set(color), 0.9, size, life, { tri: Math.random() < 0.3, drag: 2 });
  }
  dust(p, scale = 1, color = 0x6b6670) {
    const n = Math.max(2, Math.round(10 * scale * this.quality));
    const c = this.c.set(color);
    for (let i = 0; i < n; i++) {
      this.smoke.spawn(p.x + rand(-1, 1) * scale, p.y + rand(-0.5, 0.5) * scale, p.z + rand(-1, 1) * scale, rand(-2, 2) * scale, rand(0, 2), rand(-2, 2) * scale, c, 0.35, rand(1.5, 3) * scale, rand(1.2, 2.4), { drag: 1.2, grow: 1.5 });
    }
  }
  smokePuff(p, color = 0x222228, n = 6, size = 2) {
    const c = this.c.set(color);
    for (let i = 0; i < n * this.quality; i++) this.smoke.spawn(p.x + rand(-0.5, 0.5), p.y + rand(0, 1), p.z + rand(-0.5, 0.5), rand(-1, 1), rand(1, 3), rand(-1, 1), c, 0.5, size * rand(0.6, 1.2), rand(1.5, 3), { drag: 0.8, grow: 2 });
  }

  // -------------------------------------------------------------- debris
  buildDebris() {
    const N = 360;
    this.deb = { n: N, cursor: 0, p: new Float32Array(N * 3), v: new Float32Array(N * 3), r: new Float32Array(N * 3), w: new Float32Array(N * 3), s: new Float32Array(N), life: new Float32Array(N) };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
    this.debMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), mat, N);
    this.debMesh.castShadow = true;
    this.debMesh.frustumCulled = false;
    this.debMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) { this.debMesh.setMatrixAt(i, zero); this.debMesh.setColorAt(i, new THREE.Color(0x777777)); }
    this.scene.add(this.debMesh);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3();
  }
  debrisBurst(p, n, color, dir) {
    const D = this.deb;
    n = Math.max(1, Math.round(n * Math.max(0.5, this.quality)));
    for (let k = 0; k < n; k++) {
      const i = D.cursor; D.cursor = (D.cursor + 1) % D.n;
      D.p[i * 3] = p.x + rand(-1.5, 1.5); D.p[i * 3 + 1] = p.y + rand(-1.2, 1.2); D.p[i * 3 + 2] = p.z + rand(-1.5, 1.5);
      D.v[i * 3] = rand(-6, 6) + (dir ? dir.x * 8 : 0); D.v[i * 3 + 1] = rand(2, 9); D.v[i * 3 + 2] = rand(-6, 6) + (dir ? dir.z * 8 : 0);
      D.w[i * 3] = rand(-8, 8); D.w[i * 3 + 1] = rand(-8, 8); D.w[i * 3 + 2] = rand(-8, 8);
      D.s[i] = rand(0.35, 1.3);
      D.life[i] = rand(3, 5.5);
      const c = this.c.copy(color).multiplyScalar(rand(0.6, 1.1));
      this.debMesh.setColorAt(i, c);
    }
    this.debMesh.instanceColor.needsUpdate = true;
  }
  updateDebris(dt) {
    const D = this.deb;
    let any = false;
    for (let i = 0; i < D.n; i++) {
      if (D.life[i] <= 0) continue;
      any = true;
      D.life[i] -= dt;
      const x = i * 3;
      D.v[x + 1] -= 24 * dt;
      D.p[x] += D.v[x] * dt; D.p[x + 1] += D.v[x + 1] * dt; D.p[x + 2] += D.v[x + 2] * dt;
      const g = this.col.groundHeight(D.p[x], D.p[x + 2], D.p[x + 1] + 0.5, 0.1, 0.2);
      const rad = D.s[i] * 0.45;
      if (D.p[x + 1] - rad < g) {
        D.p[x + 1] = g + rad;
        if (D.v[x + 1] < 0) D.v[x + 1] *= -0.3;
        D.v[x] *= 0.7; D.v[x + 2] *= 0.7; D.w[x] *= 0.7; D.w[x + 1] *= 0.7; D.w[x + 2] *= 0.7;
      }
      D.r[x] += D.w[x] * dt; D.r[x + 1] += D.w[x + 1] * dt; D.r[x + 2] += D.w[x + 2] * dt;
      const s = D.s[i] * clamp(D.life[i] / 0.6, 0, 1);
      this._q.setFromEuler(this._e.set(D.r[x], D.r[x + 1], D.r[x + 2]));
      this._m.compose(this._v.set(D.p[x], D.p[x + 1], D.p[x + 2]), this._q, this._s.set(s, s, s));
      this.debMesh.setMatrixAt(i, this._m);
    }
    if (any || this._debAny) this.debMesh.instanceMatrix.needsUpdate = true;
    this._debAny = any;
  }

  // -------------------------------------------------------------- rings / arcs / flashes
  buildRings() {
    this.rings = [];
    const geo = new THREE.RingGeometry(0.85, 1, 48);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.visible = false; m.userData = { t: 0, dur: 1, r0: 1, r1: 5 };
      this.scene.add(m); this.rings.push(m);
    }
  }
  ring(p, color, r0, r1, dur = 0.5, vertical = null, opacity = 1, linear = false) {
    const m = this.rings.find((r) => !r.visible) || this.rings[0];
    m.visible = true;
    m.position.set(p.x, p.y, p.z);
    if (vertical) { m.rotation.set(0, Math.atan2(vertical.x, vertical.z), 0); }
    else m.rotation.set(-Math.PI / 2, 0, 0);
    m.material.color.set(color);
    Object.assign(m.userData, { t: 0, dur, r0, r1, op: opacity, lin: linear });
    m.scale.setScalar(r0);
  }
  buildArcs() {
    this.arcs = [];
    const geo = new THREE.RingGeometry(1.2, 2.1, 24, 1, -Math.PI * 0.55, Math.PI * 1.1);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x66aaff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.visible = false; m.userData = { t: 0, dur: 0.18 };
      this.scene.add(m); this.arcs.push(m);
    }
  }
  /** Melee swoosh arc in front of an actor. tilt: roll of the swing plane. */
  slash(p, yaw, color, scale = 1, tilt = 0) {
    const m = this.arcs.find((a) => !a.visible) || this.arcs[0];
    m.visible = true;
    m.position.set(p.x, p.y, p.z);
    // ring lies in XY centred on +X: flatten to XZ, roll by tilt, then face yaw
    m.rotation.set(tilt - Math.PI / 2, yaw - Math.PI / 2, 0, 'YXZ');
    m.material.color.set(color);
    m.scale.setScalar(scale);
    m.userData.t = 0; m.userData.dur = 0.2;
  }
  buildFlashes() {
    this.flashes = [];
    const geo = new THREE.SphereGeometry(1, 16, 12);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false; m.userData = { t: 0, dur: 0.3, r0: 0.5, r1: 2 };
      this.scene.add(m); this.flashes.push(m);
    }
  }
  flash(p, color, r0, r1, dur = 0.3, opacity = 1) {
    const m = this.flashes.find((f) => !f.visible) || this.flashes[0];
    m.visible = true; m.position.set(p.x, p.y, p.z); m.material.color.set(color);
    Object.assign(m.userData, { t: 0, dur, r0, r1, op: opacity });
    m.scale.setScalar(r0);
  }
  light(p, color, intensity = 30, dur = 0.3, dist = 18) {
    const l = this.lights.reduce((a, b) => (a.userData.t <= b.userData.t ? a : b));
    l.position.set(p.x, p.y, p.z); l.color.set(color); l.distance = dist;
    l.userData = { t: dur, dur, i0: intensity };
    l.intensity = intensity;
  }
  /** A straight beam (cylinder) from a to b. Returns the handle so callers can move it. */
  beam(a, b, width, color, dur) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    const g = new THREE.Group(); g.add(core, glow);
    this.scene.add(g);
    const h = { g, core, glow, t: 0, dur, width, a: a.clone(), b: b.clone() };
    this.placeBeam(h, a, b);
    this.beams.push(h);
    return h;
  }
  placeBeam(h, a, b) {
    h.a.copy(a); h.b.copy(b);
    const d = this._v.subVectors(b, a), len = d.length();
    h.g.position.copy(a).addScaledVector(d, 0.5);
    h.g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    h.core.scale.set(h.width * 0.35, len, h.width * 0.35);
    h.glow.scale.set(h.width, len, h.width);
  }

  update(dt) {
    this.glow.update(dt);
    this.smoke.update(dt);
    this.updateDebris(dt);
    for (const m of this.rings) {
      if (!m.visible) continue;
      const u = m.userData; u.t += dt;
      const k = u.t / u.dur;
      if (k >= 1) { m.visible = false; continue; }
      m.scale.setScalar(u.r0 + (u.r1 - u.r0) * (u.lin ? k : 1 - (1 - k) ** 2));
      m.material.opacity = (u.lin ? Math.min(1, (1 - k) * 4) : 1 - k) * u.op;
    }
    for (const m of this.arcs) {
      if (!m.visible) continue;
      const u = m.userData; u.t += dt;
      const k = u.t / u.dur;
      if (k >= 1) { m.visible = false; continue; }
      m.material.opacity = 1 - k;
      m.scale.multiplyScalar(1 + dt * 1.5);
    }
    for (const m of this.flashes) {
      if (!m.visible) continue;
      const u = m.userData; u.t += dt;
      const k = u.t / u.dur;
      if (k >= 1) { m.visible = false; continue; }
      m.scale.setScalar(u.r0 + (u.r1 - u.r0) * Math.sqrt(k));
      m.material.opacity = (1 - k) * u.op;
    }
    for (const l of this.lights) {
      if (l.userData.t <= 0) { l.intensity = 0; continue; }
      l.userData.t -= dt;
      l.intensity = l.userData.i0 * Math.max(0, l.userData.t / l.userData.dur);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const h = this.beams[i];
      h.t += dt;
      const k = h.t / h.dur;
      const w = Math.min(1, h.t * 8) * (k > 0.8 ? (1 - k) / 0.2 : 1);
      h.core.material.opacity = w; h.glow.material.opacity = 0.6 * w;
      if (k >= 1) { this.scene.remove(h.g); h.core.geometry.dispose(); h.core.material.dispose(); h.glow.material.dispose(); this.beams.splice(i, 1); }
    }
  }

  clear() {
    this.glow.clear(); this.smoke.clear();
    this.deb.life.fill(0.01);
    for (const m of [...this.rings, ...this.arcs, ...this.flashes]) m.visible = false;
    for (const h of this.beams) this.scene.remove(h.g);
    this.beams = [];
  }
}
