import * as THREE from 'three';

/**
 * Portals: paired oval gateways. Anything that steps into one leaves the
 * other with its velocity and facing rotated through the pair. Used by
 * Colton's Portal ability, the district's permanent rifts, and boss effects.
 */
const SWIRL_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SWIRL_FS = `
  uniform float uTime, uOpen; uniform vec3 uColA, uColB; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  void main(){
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float a = atan(p.y, p.x);
    float sw = sin(a * 3.0 + r * 10.0 - uTime * 6.0) * 0.5 + 0.5;
    float sw2 = sin(a * 5.0 - r * 14.0 + uTime * 4.0) * 0.5 + 0.5;
    vec3 col = mix(uColA, uColB, sw * 0.7 + sw2 * 0.3);
    col *= 0.35 + r * 0.9;
    col += vec3(step(0.992, h(floor(p * 40.0 + uTime))) * (1.0 - r));
    float rim = smoothstep(0.75, 1.0, r);
    col += uColB * rim * 1.6;
    float alpha = (0.55 + 0.45 * r) * uOpen;
    gl_FragColor = vec4(col * alpha, alpha);
  }`;

export class Portal {
  constructor(scene, uniforms, colA = 0x1a3cff, colB = 0x9b6cff) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.mat = new THREE.ShaderMaterial({
      vertexShader: SWIRL_VS, fragmentShader: SWIRL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uTime: uniforms.uTime, uOpen: { value: 0 }, uColA: { value: new THREE.Color(colA) }, uColB: { value: new THREE.Color(colB) } },
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), this.mat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(colB).multiplyScalar(1.6) }));
    this.inner = new THREE.Group();
    this.inner.add(disc, ring);
    this.inner.scale.set(1.25, 1.9, 1);
    this.inner.position.y = 1.9;
    this.group.add(this.inner);
    this.group.visible = false;
    this.colA = new THREE.Color(colA); this.colB = new THREE.Color(colB);
    this.open = 0;
    this.yaw = 0;
    this.pos = new THREE.Vector3();
    scene.add(this.group);
  }
  place(pos, yaw) {
    this.pos.copy(pos); this.yaw = yaw;
    this.group.position.copy(pos);
    this.group.rotation.y = yaw;
    this.group.visible = true;
  }
  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  set(open) {
    this.open = open;
    this.mat.uniforms.uOpen.value = open;
    const s = Math.max(0.001, open);
    this.group.scale.set(s, s, s);
    this.group.visible = open > 0.001;
  }
  dispose() { this.scene.remove(this.group); this.mat.dispose(); }
}

export class Portals {
  constructor(scene, uniforms) {
    this.scene = scene;
    this.uniforms = uniforms;
    this.pairs = [];
    this.fx = null;
    this.audio = null;
    this._v = new THREE.Vector3();
  }

  /** Open a linked pair. life in seconds (Infinity = permanent). */
  open(aPos, aYaw, bPos, bYaw, { life = 12, colA, colB, owner = null, oneWay = false } = {}) {
    const a = new Portal(this.scene, this.uniforms, colA, colB);
    const b = new Portal(this.scene, this.uniforms, colA, colB);
    a.place(aPos, aYaw); b.place(bPos, bYaw);
    const pair = { a, b, life, age: 0, owner, oneWay, closing: false };
    this.pairs.push(pair);
    this.audio?.play('portalOpen', { at: aPos });
    this.audio?.play('portalOpen', { at: bPos, vol: 0.6 });
    for (const p of [a, b]) this.fx?.ring(p.pos.clone().setY(p.pos.y + 1.9), p.colB, 0.3, 3, 0.5, p.forward);
    return pair;
  }

  closeAll(owner = undefined) {
    for (const p of this.pairs) if (owner === undefined || p.owner === owner) p.closing = true;
  }

  update(dt) {
    for (let i = this.pairs.length - 1; i >= 0; i--) {
      const p = this.pairs[i];
      p.age += dt;
      if (p.age > p.life) p.closing = true;
      const target = p.closing ? 0 : 1;
      const o = p.a.open + Math.sign(target - p.a.open) * Math.min(Math.abs(target - p.a.open), dt * 4);
      p.a.set(o); p.b.set(o);
      if (p.closing && o <= 0.001) { p.a.dispose(); p.b.dispose(); this.pairs.splice(i, 1); continue; }
      if (this.fx && Math.random() < 0.5) for (const q of [p.a, p.b]) {
        const ang = Math.random() * Math.PI * 2;
        const lp = new THREE.Vector3(Math.cos(ang) * 1.25, 1.9 + Math.sin(ang) * 1.9, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), q.yaw).add(q.pos);
        this.fx.trail(lp, q.colB, 0.25, 0.4);
      }
    }
  }

  /**
   * Teleport check for a body. body: { pos, vel, yaw, portalCd, radius }.
   * Returns { from, to, dyaw } when it passes through a portal.
   */
  check(body) {
    if (body.portalCd > 0) return null;
    for (const p of this.pairs) {
      if (p.a.open < 0.6) continue;
      for (const [from, to] of p.oneWay ? [[p.a, p.b]] : [[p.a, p.b], [p.b, p.a]]) {
        const dx = body.pos.x - from.pos.x, dz = body.pos.z - from.pos.z;
        const c = Math.cos(from.yaw), s = Math.sin(from.yaw);
        const lx = dx * c - dz * s; // across the portal
        const lz = dx * s + dz * c; // along its facing
        const ly = body.pos.y - from.pos.y;
        if (Math.abs(lx) < 1.25 && Math.abs(lz) < 0.9 && ly > -1 && ly < 3.2) {
          const dyaw = to.yaw - from.yaw + Math.PI;
          // rotate velocity through the pair
          const vx = body.vel.x, vz = body.vel.z;
          const cc = Math.cos(dyaw), ss = Math.sin(dyaw);
          body.vel.x = vx * cc + vz * ss; body.vel.z = -vx * ss + vz * cc;
          const out = to.forward;
          body.pos.set(to.pos.x + out.x * 1.6, to.pos.y + Math.max(0, ly), to.pos.z + out.z * 1.6);
          body.yaw = (body.yaw || 0) + dyaw;
          body.portalCd = 0.8;
          this.audio?.play('portalEnter', { at: to.pos });
          this.fx?.burst(to.pos.clone().setY(to.pos.y + 1.6), 24, to.colB, { speed: 7, size: 0.4 });
          return { from, to, dyaw, pair: p };
        }
      }
    }
    return null;
  }

  clear() { for (const p of this.pairs) { p.a.dispose(); p.b.dispose(); } this.pairs = []; }
}
