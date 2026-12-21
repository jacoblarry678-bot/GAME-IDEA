import * as THREE from 'three';
import { rand } from '../core/util.js';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';
import { FRONTS } from './convergence.js';

/**
 * The Zero Point (Chapter 12): where every fragment came from, and where every
 * world is now falling. An original location in this non-canon continuity.
 *
 *   The Landing (south: the camp, the white door home)
 *     → a long bridge → The Core (a round white floor under ZERO, the sphere
 *       every world is falling into)
 *     → six bridges → six Rift islands, one per world that already collided
 *       (the Fractured Multiverse, the Forgotten Dimension, the Ancient Temple,
 *       the Spored Universe, the Animated Shorts Universe, the Gaming
 *       Afterlife). Each rift pours its world into ZERO until its Rift Heart
 *       is broken.
 *
 * Three closed rifts wake the Core. Every rift closed is one more world that
 * stops falling — and, if Colton earned it, one more friend who comes through.
 * Fall off and you come back where you last stood.
 */
export const ZP = { x: 0, z: -900, y: 60 };
const Y0 = ZP.y;
export const GATE_CITY_ZP = new THREE.Vector3(-96, 0, -48);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(ZP.x + x, Y0 + y, ZP.z + z);
const WHITE = 0xf4f6ff, INK = 0x0b0b14, PALE = 0xc8d0ea;
const deg = (d) => (d * Math.PI) / 180;

const CORE_R = 24;
const RIFT_R = 62, ISLE_R = 10;
const LAND = { x: 0, z: 80, r: 12 };
const LEDGE = { x: 0, y: -8, z: 97, w: 7, d: 5 }; // SAVE 01, under the Landing
/** One rift per world that already collided (the Convergence fronts), clockwise from the north-east. */
const RIFTS = FRONTS.map((f, i) => {
  const a = deg(30 + 60 * i);
  return { id: f.id, i, world: f.world, color: f.color, ground: f.ground, natives: f.natives, champion: f.champion, need: f.need, a, x: Math.sin(a) * RIFT_R, z: -Math.cos(a) * RIFT_R };
});
const SPOTS = {
  landing: [0, 0, 74], gate: [0, 0, 87], camp: [7, 0, 76], fire: [5, 0, 72], wren: [-6, 0, 73],
  core: [0, 0, 0], heroes: [0, 0, 15], boss: [0, 0, -8], ledge: [LEDGE.x, LEDGE.y, LEDGE.z],
};
// Keepsakes (collectibles): one on every rift island, on the side away from the bridge
const KEEPS = RIFTS.map((r) => [Math.sin(r.a) * (RIFT_R + 6.5) + Math.cos(r.a) * 3, 1.2, -Math.cos(r.a) * (RIFT_R + 6.5) + Math.sin(r.a) * 3]);
const KEEP_NAMES = ['a broken second', 'a draft of a face', 'a lantern wick', 'a Lumen seed', 'a ticket stub', 'a white triangle'];
const BOUND = { x: 0, z: 10, r: 100 };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function wrap(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
/** White paper with a faint ink grid: a world that has not been drawn yet. */
const PAPER = canvasTex(128, 128, (x, w, h) => {
  x.fillStyle = '#e6e8f0'; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(20,20,40,0.22)'; x.lineWidth = 1;
  for (let k = 0; k <= 8; k++) { x.beginPath(); x.moveTo(k * 16, 0); x.lineTo(k * 16, h); x.stroke(); x.beginPath(); x.moveTo(0, k * 16); x.lineTo(w, k * 16); x.stroke(); }
  x.strokeStyle = 'rgba(20,20,40,0.5)'; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, h - 2);
});

export class ZeroPoint {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.rifts = RIFTS.map((r) => ({ ...r, closed: false, heart: null }));
    this.lastSafe = this.spot('landing');
    this.friendFigs = [];
    this.build();
    this.addItems();
    this.resetState();
  }

  get inside() { return this.zone === 'zeropoint'; }

  // ---------------------------------------------------------------- construction
  build() {
    this.paper = new THREE.MeshStandardMaterial({ map: wrap(PAPER, 6, 6), roughness: 0.7, metalness: 0 });
    this.ink = new THREE.MeshStandardMaterial({ color: 0x1a1a26, roughness: 0.6 });
    this.rim = new THREE.MeshStandardMaterial({ color: WHITE, emissive: WHITE, emissiveIntensity: 0.6, roughness: 0.4 });
    this.under = new THREE.MeshStandardMaterial({ color: 0x2a2a3a, roughness: 0.9, flatShading: true });
    this.buildCore();
    this.buildLanding();
    for (const r of this.rifts) this.buildIsland(r);
    this.buildSky();
    this.buildZero();
    this.buildCamp();
    this.buildLedge();
    this.buildDoors();
  }

  /** A round floor (collision is boxes, so it is laid as strips). */
  disc(cx, cz, r, y, mat, keel = true) {
    const g = this.g;
    const top = new THREE.Mesh(new THREE.CircleGeometry(r, 48), mat);
    top.rotation.x = -Math.PI / 2; top.position.copy(W(cx, y + 0.01, cz)); top.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.2, 48, 1, true), this.ink);
    side.position.copy(W(cx, y - 0.6, cz));
    const edge = new THREE.Mesh(new THREE.TorusGeometry(r, 0.12, 4, 64), this.rim);
    edge.rotation.x = Math.PI / 2; edge.position.copy(W(cx, y + 0.04, cz));
    this.group.add(top, side, edge);
    if (keel) {
      const k = new THREE.Mesh(new THREE.ConeGeometry(r * 0.7, r * 0.9, 6), this.under);
      k.rotation.x = Math.PI; k.position.copy(W(cx, y - 1.2 - r * 0.45, cz));
      this.group.add(k);
    }
    for (let z = -r; z < r; z += 2) {
      const zc = Math.min(Math.abs(z), Math.abs(z + 2)), hw = Math.sqrt(Math.max(0, r * r - zc * zc));
      g.col.add({ minX: ZP.x + cx - hw, maxX: ZP.x + cx + hw, minY: Y0 + y - 1.2, maxY: Y0 + y, minZ: ZP.z + cz + z, maxZ: ZP.z + cz + z + 2 });
    }
    return top;
  }
  /** A straight bridge between two points (collision: overlapping squares along it). */
  bridge(ax, az, bx, bz, w = 4) {
    const g = this.g, dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, len), this.paper);
    m.position.copy(W((ax + bx) / 2, -0.4, (az + bz) / 2)); m.rotation.y = Math.atan2(dx, dz);
    this.group.add(m);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, len), this.rim);
      rail.position.copy(W((ax + bx) / 2 + (dz / len) * s * (w / 2), 0.05, (az + bz) / 2 - (dx / len) * s * (w / 2))); rail.rotation.y = m.rotation.y;
      this.group.add(rail);
    }
    const n = Math.ceil(len / 0.9);
    for (let k = 0; k <= n; k++) {
      const x = ax + (dx * k) / n, z = az + (dz * k) / n, h = w / 2;
      g.col.add({ minX: ZP.x + x - h, maxX: ZP.x + x + h, minY: Y0 - 0.8, maxY: Y0, minZ: ZP.z + z - h, maxZ: ZP.z + z + h });
    }
  }

  buildCore() {
    const coreMat = new THREE.MeshStandardMaterial({ map: wrap(PAPER.clone(), 10, 10), roughness: 0.6 });
    coreMat.map.needsUpdate = true;
    this.coreFloor = this.disc(0, 0, CORE_R, 0, coreMat);
    // a big zero inlaid in the floor, and the ring where you step in
    const zero = new THREE.Mesh(new THREE.TorusGeometry(7, 0.35, 4, 64), new THREE.MeshBasicMaterial({ color: 0x14141e }));
    zero.rotation.x = Math.PI / 2; zero.scale.set(0.72, 1, 1); zero.position.copy(W(0, 0.05, 0));
    this.group.add(zero);
    this.stepRing = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.8, 48), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    this.stepRing.rotation.x = -Math.PI / 2; this.stepRing.position.copy(W(0, 0.07, 0));
    this.group.add(this.stepRing);
  }

  buildLanding() {
    this.disc(LAND.x, LAND.z, LAND.r, 0, this.paper);
    this.bridge(0, CORE_R - 1, 0, LAND.z - LAND.r + 1, 5);
  }

  buildIsland(r) {
    const groundTex = canvasTex(128, 128, (x, w, h) => {
      x.fillStyle = r.ground[0]; x.fillRect(0, 0, w, h);
      x.strokeStyle = r.ground[1]; x.globalAlpha = 0.45; x.lineWidth = 2;
      for (let k = 0; k < 9; k++) { x.beginPath(); x.moveTo(rand(0, w), rand(0, h)); x.lineTo(rand(0, w), rand(0, h)); x.stroke(); }
      x.globalAlpha = 1; x.strokeRect(2, 2, w - 4, h - 4);
    });
    const mat = new THREE.MeshStandardMaterial({ map: wrap(groundTex, 3, 3), roughness: 0.8 });
    this.disc(r.x, r.z, ISLE_R, 0, mat);
    const c = Math.cos(r.a), s = Math.sin(r.a);
    this.bridge(s * (CORE_R - 1), -c * (CORE_R - 1), s * (RIFT_R - ISLE_R + 1), -c * (RIFT_R - ISLE_R + 1), 4);
    // the rift: a torn ring standing at the far side of the island, its world pouring through
    const grp = new THREE.Group();
    grp.position.copy(W(s * (RIFT_R + 5.5), 4.2, -c * (RIFT_R + 5.5)));
    grp.rotation.y = -r.a;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.28, 6, 7), new THREE.MeshBasicMaterial({ color: r.color }));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(3.2, 7), new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    grp.add(ring, fill);
    this.group.add(grp);
    r.portal = grp; r.ring = ring; r.fill = fill;
    // pieces of the world, streaming out of the rift toward ZERO
    r.bits = [];
    const bitMat = new THREE.MeshStandardMaterial({ color: r.color, emissive: r.color, emissiveIntensity: 0.4, flatShading: true });
    for (let k = 0; k < 7; k++) {
      const b = new THREE.Mesh(k % 2 ? new THREE.BoxGeometry(0.9, 0.9, 0.9) : new THREE.TetrahedronGeometry(0.7), bitMat);
      b.userData.t = k / 7;
      this.group.add(b);
      r.bits.push(b);
    }
    r.from = W(s * (RIFT_R + 5.5), 4.2, -c * (RIFT_R + 5.5));
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false, depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime; varying vec3 vP;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main(){
          vec3 d = normalize(vP);
          // ink black, with thin white lines of latitude: the inside of a zero
          vec3 c = vec3(0.025, 0.025, 0.045) + vec3(0.05, 0.05, 0.09) * (1.0 - abs(d.y));
          float lat = step(0.992, fract(d.y * 9.0 + 0.5)) * 0.35;
          float lon = step(0.996, fract(atan(d.z, d.x) * 4.0 / 3.14159 + uTime * 0.004)) * 0.2 * (1.0 - abs(d.y));
          c += vec3(0.85, 0.88, 1.0) * (lat + lon);
          vec2 q = floor(d.xz * 260.0 / max(0.2, abs(d.y) + 0.2));
          c += vec3(1.0) * step(0.997, h21(q)) * 0.7;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.skyMat = mat;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), mat);
    dome.position.copy(W(0, 0, 0));
    dome.frustumCulled = false;
    this.group.add(dome);
  }

  /** ZERO: a black sphere with a white edge, hanging over the Core. */
  buildZero() {
    const grp = new THREE.Group();
    grp.position.copy(W(0, 19, 0));
    this.zeroBody = new THREE.Mesh(new THREE.SphereGeometry(6, 40, 28), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    this.zeroRimMat = new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.45, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const rim = new THREE.Mesh(new THREE.SphereGeometry(6.6, 40, 28), this.zeroRimMat);
    this.zeroRings = [0, 1, 2].map((k) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(8.5 + k * 1.6, 0.06, 4, 96), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.7 }));
      m.rotation.x = Math.PI / 2 + (k - 1) * 0.35; grp.add(m); return m;
    });
    grp.add(this.zeroBody, rim);
    this.group.add(grp);
    this.zero = grp;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 19, 24, 1, true), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.beam.position.copy(W(0, 9.5, 0));
    this.group.add(this.beam);
  }

  buildCamp() {
    const grp = new THREE.Group();
    grp.position.copy(this.spot('fire'));
    const logs = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 1 });
    for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), logs); l.rotation.z = Math.PI / 2; l.rotation.y = k * 1.05; l.position.y = 0.1; grp.add(l); }
    const fl = new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    this.campFlames = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.28 - i * 0.06, 0.9 - i * 0.15, 6), fl); m.position.y = 0.5; m.position.x = (i - 1) * 0.12; grp.add(m); return m; });
    this.light = new THREE.PointLight(0xffd0a0, 0, 16);
    this.light.position.y = 1.3;
    grp.add(this.light);
    grp.visible = false;
    this.group.add(grp);
    this.camp = grp;
  }

  /** SAVE 01: a ledge under the Landing with the first save file on a pedestal. */
  buildLedge() {
    const g = this.g, L = LEDGE;
    const m = new THREE.Mesh(new THREE.BoxGeometry(L.w, 0.8, L.d), this.paper);
    m.position.copy(W(L.x, L.y - 0.4, L.z));
    this.group.add(m);
    g.col.add({ minX: ZP.x + L.x - L.w / 2, maxX: ZP.x + L.x + L.w / 2, minY: Y0 + L.y - 0.8, maxY: Y0 + L.y, minZ: ZP.z + L.z - L.d / 2, maxZ: ZP.z + L.z + L.d / 2 });
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1, 0.6), this.ink);
    ped.position.copy(W(L.x - 1.6, L.y + 0.5, L.z + 0.8));
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.36), new THREE.MeshStandardMaterial({ color: WHITE, emissive: WHITE, emissiveIntensity: 0.5 }));
    card.position.copy(W(L.x - 1.6, L.y + 1.04, L.z + 0.8));
    this.group.add(ped, card);
    this.liftRing = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.1, 24), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    this.liftRing.rotation.x = -Math.PI / 2; this.liftRing.position.copy(W(L.x + 1.8, L.y + 0.03, L.z - 0.6));
    this.group.add(this.liftRing);
  }

  /** The white door in Battle City (far north-west road) and its twin on the Landing. */
  buildDoors() {
    const g = this.g;
    const make = () => {
      const grp = new THREE.Group();
      const frame = new THREE.MeshStandardMaterial({ color: WHITE, emissive: WHITE, emissiveIntensity: 0.5 });
      for (const x of [-1.4, 1.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.2, 0.25), frame); p.position.set(x, 2.1, 0); grp.add(p); }
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.25, 0.25), frame); top.position.y = 4.2; grp.add(top);
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 4.0), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }));
      fill.position.y = 2.05; grp.add(fill);
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 4.2), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      edge.position.set(0, 2.1, -0.02); grp.add(edge);
      grp.userData.edge = edge;
      return grp;
    };
    this.cityGate = make();
    this.cityGate.position.copy(GATE_CITY_ZP);
    this.cityGate.rotation.y = Math.PI / 4;
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.homeGate = make();
    this.homeGate.position.copy(this.spot('gate'));
    this.group.add(this.homeGate);
  }

  others() { const g = this.g; return g.lab.inside || g.fractured.inside || g.forgotten.inside || g.temple?.inside || g.spored?.inside || g.shorts?.inside || g.afterlife?.inside || g.convergence?.inside || g.lostsave?.inside || g.ascent?.inside; }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'zpGateCity', kind: 'terminal', pos: GATE_CITY_ZP.clone(), radius: 3, repeat: true, prompt: 'Step through the white door',
      active: () => !!g.unlocks.zeropoint && !this.inside && !this.others() && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('zeropoint') });
    s.add({ id: 'zpGateHome', kind: 'terminal', pos: this.spot('gate'), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    s.add({ id: 'firstsave', kind: 'secret', pos: W(LEDGE.x - 1.6, LEDGE.y + 1, LEDGE.z + 0.8), radius: 2.4, prompt: 'Read the save file', active: () => this.inside });
    s.add({ id: 'zpLift', kind: 'terminal', pos: W(LEDGE.x + 1.8, LEDGE.y + 1, LEDGE.z - 0.6), radius: 1.8, repeat: true, prompt: 'Ride the light back up',
      active: () => this.inside, onUse: () => this.liftUp() });
    s.add({ id: 'zpWren', kind: 'terminal', pos: this.spot('wren').setY(Y0 + 1), radius: 2.8, repeat: true, prompt: 'Talk to Wren',
      active: () => this.inside && !!this.wrenFig?.root.visible, onUse: () => this.onWren?.() });
    KEEPS.forEach(([x, y, z], i) => {
      const m = new THREE.Group();
      const c = RIFTS[i].color;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshStandardMaterial({ color: WHITE, emissive: c, emissiveIntensity: 0.9, flatShading: true }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.04, 4, 24), new THREE.MeshBasicMaterial({ color: c }));
      m.add(gem, ring);
      m.position.copy(W(x, y, z));
      s.add({ id: 'zpKeep' + i, kind: 'memory', pos: m.position.clone(), radius: 1.6, auto: true, mesh: m, bob: true,
        active: () => this.inside, onUse: () => this.collectKeep(i) });
    });
  }

  // ---------------------------------------------------------------- queries
  spot(name) {
    const m = /^rift(\d)$/.exec(name);
    if (m) { const r = RIFTS[+m[1]]; return W(r.x, 0, r.z); }
    const s = SPOTS[name]; return W(s[0], s[1], s[2]);
  }
  /** Where to stand to fight at rift i: on its island, on the bridge side. */
  riftFront(i) { const r = RIFTS[i]; return W(Math.sin(r.a) * (RIFT_R - 6), 0, -Math.cos(r.a) * (RIFT_R - 6)); }
  heartPos(i) { const r = RIFTS[i]; return W(Math.sin(r.a) * (RIFT_R + 2), 0, -Math.cos(r.a) * (RIFT_R + 2)); }
  get floorY() { return Y0; }
  get riftsClosed() { return this.rifts.filter((r) => r.closed).length; }
  get keepsFound() { return KEEPS.filter((_, i) => this.g.secrets.found.has('zpKeep' + i)).length; }
  arena(inset = 0) { return { x: ZP.x, z: ZP.z, r: CORE_R - inset }; }
  zoneBound() { return { x: ZP.x + BOUND.x, z: ZP.z + BOUND.z, r: BOUND.r }; }
  islandAt(p) {
    if (Math.abs(p.y - Y0) > 4) return -1;
    for (const r of RIFTS) if (Math.hypot(p.x - ZP.x - r.x, p.z - ZP.z - r.z) < ISLE_R + 1) return r.i;
    return -1;
  }
  onCore(p) { return Math.hypot(p.x - ZP.x, p.z - ZP.z) < CORE_R + 0.5 && Math.abs(p.y - Y0) < 4; }
  atCentre(p) { return Math.hypot(p.x - ZP.x, p.z - ZP.z) < 4 && Math.abs(p.y - Y0) < 3; }
  areaAt(p) {
    const i = this.islandAt(p);
    if (i >= 0) return { id: 'rift' + i, name: `The ${RIFTS[i].world.replace(/^the /, '')} Rift` };
    if (this.onCore(p)) return { id: 'core', name: 'The Core' };
    if (p.y < Y0 - 3 && Math.hypot(p.x - ZP.x - LEDGE.x, p.z - ZP.z - LEDGE.z) < 8) return { id: 'ledge', name: 'SAVE 01' };
    if (Math.hypot(p.x - ZP.x - LAND.x, p.z - ZP.z - LAND.z) < LAND.r + 1) return { id: 'landing', name: 'The Landing' };
    return { id: 'bridge', name: 'The Zero Point' };
  }
  /** A free point on rift island i between rMin and rMax from `near`. */
  spotOn(i, near = null, rMin = 0, rMax = 99) {
    const r = RIFTS[i];
    for (let k = 0; k < 60; k++) {
      const a = rand(0, Math.PI * 2), d = rand(1, ISLE_R - 2);
      const x = ZP.x + r.x + Math.cos(a) * d, z = ZP.z + r.z + Math.sin(a) * d;
      if (near) { const e = Math.hypot(x - near.x, z - near.z); if (e < rMin || e > rMax) continue; }
      return V(x, Y0, z);
    }
    return W(r.x, 0, r.z);
  }
  /** A free point on the Core. */
  spotCore(near = null, rMin = 0, rMax = 99) {
    for (let k = 0; k < 60; k++) {
      const a = rand(0, Math.PI * 2), d = rand(2, CORE_R - 3);
      const x = ZP.x + Math.cos(a) * d, z = ZP.z + Math.sin(a) * d;
      if (near) { const e = Math.hypot(x - near.x, z - near.z); if (e < rMin || e > rMax) continue; }
      return V(x, Y0, z);
    }
    return W(0, 0, 6);
  }
  /** The friend who can come through rift i (if the earlier choice allows it). */
  friendOf(i, choices) { const r = RIFTS[i]; return r.need(choices || {}) ? r.champion : null; }

  // ---------------------------------------------------------------- interactions
  closeRift(i, quiet = false) {
    const g = this.g, r = this.rifts[i];
    if (r.closed) return;
    r.closed = true;
    this.drawRift(r);
    if (quiet) return;
    g.fx.flash(r.from, r.color, 0.7, 10, 0.5);
    g.fx.burst(r.from, 80, WHITE, { speed: 11, size: 0.45, tri: true });
    g.audio.play('achievement', { pitch: 0.8 + i * 0.06 });
    g.popup(`THE RIFT TO ${r.world.toUpperCase()} CLOSES (${this.riftsClosed}/6)`, 'perfect');
    g.profile.stat('riftsClosed');
    g.events.emit('riftClosed', i);
  }
  drawRift(r) {
    const s = r.closed ? 0.12 : 1;
    r.portal.scale.setScalar(s);
    r.ring.material.color.set(r.closed ? WHITE : r.color);
    r.fill.material.opacity = r.closed ? 0.9 : 0.55;
    for (const b of r.bits) b.visible = !r.closed;
  }
  collectKeep(i) {
    const g = this.g;
    g.audio.play('pickup', { pitch: 1.1 });
    g.popup(`Keepsake — ${KEEP_NAMES[i]} (${this.keepsFound}/6)`, 'perfect');
    g.profile.stat('keepsakes');
    if (g.shardsOn) g.upgrades.add(30, 'Keepsake');
    if (this.keepsFound >= KEEPS.length) g.unlock('keepsakes');
  }
  liftUp() {
    const g = this.g;
    g.audio.play('portalEnter', { pitch: 1.5 });
    g.fx.burst(g.player.center, 30, WHITE, { speed: 6, size: 0.35, tri: true });
    this.placeHeroes(this.spot('landing'), Math.PI);
    this.lastSafe = this.spot('landing');
  }
  /** The Core wakes once three rifts are closed (a white beam marks where to step in). */
  wakeCore() { this.coreAwake = true; }
  /** A friend for cutscenes and the camp. */
  showFigure(pos, look, key = 'wren') {
    const r = new Rig(CHARACTER_LOOKS[key]);
    r.root.position.copy(pos);
    r.root.rotation.y = Math.atan2(look.x - pos.x, look.z - pos.z);
    r.pose(P.idle(0), 1); r.update(0.016);
    this.group.add(r.root);
    return r;
  }
  /** Friends around the fire after the end (who sits there depends on the choices). */
  setFriends(ids) {
    for (const f of this.friendFigs) f.dispose();
    this.friendFigs = [];
    const LOOK = { raylee: 'raylee', king: 'sandKing', brady: 'brady', queen: 'fungusQueen', gavin: 'gavin', omni: 'omniColton', prime: 'variantPrime' };
    const fire = this.spot('fire');
    ids.filter((id) => LOOK[id] && CHARACTER_LOOKS[LOOK[id]]).forEach((id, k, arr) => {
      const a = Math.PI * 0.15 + (k / Math.max(1, arr.length)) * Math.PI * 1.3;
      const p = fire.clone().add(V(Math.cos(a) * 3.4, 0, Math.sin(a) * 3.4));
      const r = this.showFigure(p, fire, LOOK[id]);
      r.pose(P.idle(k), 1); r.update(0.016);
      this.friendFigs.push(r);
    });
  }

  // ---------------------------------------------------------------- zone switching
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.glitch(0.3);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.2 : 0.7 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'zeropoint';
    if (inside) {
      for (const z of ['fractured', 'forgotten', 'temple', 'spored', 'shorts', 'afterlife', 'convergence', 'lostsave', 'ascent']) if (g[z]?.inside) g[z].setZone('city');
    }
    this.zone = to;
    this.group.visible = inside;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.ground.visible = !inside;
    g.barrier.visible = !inside;
    g.atmo.zeropoint = inside ? 1 : 0;
    g.atmo.inZeroPoint = inside;
    if (inside) g.atmo.rift = g.atmo.riftTarget = 0;
    g.col.floor = 0;
    g.col.edgeGuard = inside;
    g.col.bound = inside ? 1200 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (move) {
      const p = inside ? this.spot('landing') : GATE_CITY_ZP.clone().add(V(3, 0, 3));
      this.placeHeroes(p, inside ? Math.PI : Math.PI * 0.25);
    }
    if (inside) this.lastSafe = this.spot('landing');
    g.events.emit('zone', to);
  }

  placeHeroes(p, yaw) {
    const g = this.g, pl = g.player, c = g.companion;
    pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
    if (c.enabled) { c.pos.copy(p).add(V(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
    g.camera.yaw = yaw; g.camera.snap();
  }

  /** Falling: heroes come back where they last stood (a little hurt); enemies are gone. */
  updateFalls() {
    const g = this.g, pl = g.player;
    if (pl.alive && pl.grounded && !pl.action && Math.abs(pl.vel.y) < 0.5) {
      const onSomething = g.col.groundHeight(pl.pos.x, pl.pos.z, pl.pos.y + 0.3, 0.2) > pl.pos.y - 0.3;
      if (onSomething) this.lastSafe.copy(pl.pos);
    }
    for (const a of g.actors) {
      if (!a.alive) continue;
      if (a === pl) {
        if (a.pos.y > this.lastSafe.y - 15) continue;
        a.pos.copy(this.lastSafe); a.vel.set(0, 0, 0); a.iframes = 1.2;
        if (a.action?.kind !== 'transform') a.action = null;
        a.setState('idle');
        a.hp = Math.max(1, a.hp - Math.round(a.maxHp * 0.06));
        g.camera.snap();
        g.glitch(0.4); g.audio.play('portalEnter', { pitch: 1.5 });
        g.popup('Fell toward ZERO — back where you stood', 'warn');
        g.events.emit('fell');
      } else if (a.pos.y < Y0 - 14) {
        if (a === g.companion) { a.warpTo?.(pl); a.pos.y = Math.max(a.pos.y, pl.pos.y); }
        else if (a.isAlly) { a.pos.copy(pl.pos).add(V(rand(-2, 2), 0, rand(-2, 2))); a.vel.set(0, 0, 0); }
        else if (a.isBoss || a.isBossPart) { a.pos.copy(W(rand(-4, 4), 0, rand(-12, -4))); a.vel.set(0, 0, 0); }
        else if (a.team === 'enemy') {
          a.hp = 0;
          a.die?.({ dmg: 0, attacker: pl, type: 'void' });
          a.removeMe = true;
          g.profile.stat('voidKills');
        }
      }
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, t = g.time;
    this.cityGate.visible = !!g.unlocks.zeropoint && !this.inside && !this.others();
    if (this.cityGate.visible) { this.cityGate.userData.edge.material.opacity = 0.25 + 0.15 * Math.sin(t * 2.4); if (Math.random() < dt * 2) g.fx.aura(GATE_CITY_ZP, 1.4, WHITE, 1, { h: 4.4, rise: 1 }); }
    if (!this.inside) { g.atmo.zeropoint = 0; return; }
    this.updateFalls();
    this.skyMat.uniforms.uTime.value = t;
    const calm = this.stilled;
    this.zero.rotation.y += dt * (calm ? 0.05 : 0.2);
    this.zeroRings.forEach((m, k) => { m.rotation.z += dt * (0.2 + k * 0.1) * (k % 2 ? -1 : 1); });
    this.zeroBody.material.color.set(calm ? 0xf4f6ff : 0x000000);
    this.zeroRimMat.opacity = calm ? 0.2 : 0.35 + 0.15 * Math.sin(t * (this.coreAwake ? 4 : 1.4));
    this.zero.visible = !this.hideZero;
    const step = this.coreAwake && !calm && !g.boss;
    this.beam.material.opacity = step ? 0.18 + 0.08 * Math.sin(t * 3) : 0;
    this.stepRing.material.opacity = step ? 0.6 + 0.3 * Math.sin(t * 3) : 0;
    // every open rift pours its world into ZERO
    const to = this.zero.position;
    for (const r of this.rifts) {
      if (r.closed) continue;
      r.portal.rotation.z += dt * 0.6;
      for (const b of r.bits) {
        b.userData.t = (b.userData.t + dt * 0.06) % 1;
        const k = b.userData.t;
        b.position.lerpVectors(r.from, to, k);
        b.position.y += Math.sin(k * Math.PI) * 6;
        b.scale.setScalar(1 - k * 0.8);
        b.rotation.x += dt * 1.3; b.rotation.y += dt;
      }
    }
    this.liftRing.rotation.z += dt;
    const wren = this.wrenOn && !g.boss;
    if (wren && !this.wrenFig) { this.wrenFig = this.showFigure(this.spot('wren'), this.spot('fire')); this.wrenFig.pose(P.sit(), 1); this.wrenFig.update(0.016); }
    if (this.wrenFig) this.wrenFig.root.visible = !!wren;
    for (const f of this.friendFigs) f.root.visible = !g.boss;
    this.camp.visible = !!this.campOn;
    if (this.campOn) { this.campFlames.forEach((m, i) => { m.scale.y = 1 + Math.sin(t * 9 + i * 2) * 0.2; }); this.light.intensity = 3 + Math.sin(t * 7) * 0.6; }
  }

  // ---------------------------------------------------------------- save
  resetState() {
    for (const r of this.rifts) {
      r.closed = false; r.told = false;
      if (r.heart && !r.heart.removeMe) { r.heart.alive = false; r.heart.removeMe = true; }
      r.heart = null;
      if (r.portal) this.drawRift(r);
    }
    this.locked = false;
    this.campOn = false;
    this.wrenOn = false;
    this.coreAwake = false;
    this.stilled = false;
    this.hideZero = false;
    this.setFriends([]);
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 12). */
  restoreAll(friends = []) {
    for (const r of this.rifts) { r.closed = true; this.drawRift(r); }
    this.coreAwake = true;
    this.stilled = true;
    this.campOn = true;
    this.wrenOn = true;
    this.setFriends(friends);
  }
  serialize() { return { zone: this.zone, rifts: this.rifts.filter((r) => r.closed).map((r) => r.i), awake: !!this.coreAwake, still: !!this.stilled, camp: !!this.campOn, wren: !!this.wrenOn }; }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    for (const i of d.rifts || []) this.closeRift(i, true);
    this.coreAwake = !!d.awake;
    this.stilled = !!d.still;
    this.campOn = !!d.camp;
    this.wrenOn = !!d.wren;
  }
}

export { W as zpPos, SPOTS as ZP_SPOTS, RIFTS as ZP_RIFTS, KEEPS as ZP_KEEPS, CORE_R as ZP_CORE_R };
