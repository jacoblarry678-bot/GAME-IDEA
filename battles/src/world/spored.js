import * as THREE from 'three';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';
import { GRAVITY } from '../entities/actor.js';
import { rng, rand } from '../core/util.js';

/**
 * The Spored Universe (Chapter 6): an abandoned world consumed by enormous
 * fungal structures, an original location in this non-canon continuity. A
 * pocket zone far to the south-east of the district, like the others. From
 * south to north:
 *   the Landing (the spore gate home, later Gavin's camp) → the Sporewood
 *   (giant mushroom stalks, drifting spore clouds) → a wall of mycelium that
 *   only fire burns (energy attacks) → the Rotfield, with the Cocoon Hollow to
 *   the west and the Canopy to the east (bounce caps throw you up to shelf
 *   fungi; three Root Locks up there hold the Root Gate shut) → the Queen's
 *   Garden (the boss arena and her throne).
 * Spores: standing in a cloud fills a spore meter; at the top you are
 * Overgrown (slowed, losing health) until it drains. Lumen Springs wash
 * spores off; energy burns clouds away for a while.
 */
export const SP = { x: 420, z: 420, top: 10 };
const T = SP.top;
const KILL_Y = T - 10;
export const GATE_CITY_SP = new THREE.Vector3(48, 0, -48);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(SP.x + x, y, SP.z + z);

export const AREAS = [
  { id: 'landing', name: 'The Landing', x0: -40, x1: 40, z0: 66, z1: 100 },
  { id: 'wood', name: 'The Sporewood', x0: -100, x1: 100, z0: 20, z1: 100 },
  { id: 'mid', name: 'The Rotfield', x0: -9, x1: 9, z0: -44, z1: 16 },
  { id: 'hollow', name: 'The Cocoon Hollow', x0: -100, x1: -9, z0: -44, z1: 16 },
  { id: 'canopy', name: 'The Canopy', x0: 9, x1: 100, z0: -44, z1: 16 },
  { id: 'garden', name: 'The Queen\'s Garden', x0: -100, x1: 100, z0: -100, z1: -48 },
];
// fungal ridges that split the world (x0 x1 z0 z1 height); the gaps hold the mycelium wall and the Root Gate
const RIDGES = [[-100, -6, 16, 20, 11], [6, 100, 16, 20, 11], [-100, -7, -48, -44, 11], [7, 100, -48, -44, 11]];
const RIDGE_H = 11;
const ROOT_GATE = { x0: -7, x1: 7, z0: -47.5, z1: -44.5, h: 9 };
// shelf fungi you can stand on (x, z, height above the floor, radius)
const SHELVES = { s1: [30, -8, 7, 4.2], s2: [52, -24, 11, 4.2], s3: [16, -30, 9, 3.8], s4: [-52, 54, 8, 3.6] };
// bounce caps on the floor and the shelf each one throws you to
const CAPS = [[22, 1, 's1'], [44, -12, 's2'], [26, -22, 's3'], [-42, 62, 's4']];
// things only fire burns: the mycelium wall, the three Root Locks, three husks with a Lumen Seed inside
const BURN = [
  { id: 'w1', kind: 'wall', x0: -6, x1: 6, z0: 16.5, z1: 19.5, h: 9, hits: 3 },
  { id: 'r1', kind: 'lock', shelf: 's1', hits: 2 },
  { id: 'r2', kind: 'lock', shelf: 's2', hits: 2 },
  { id: 'r3', kind: 'lock', shelf: 's3', hits: 2 },
  { id: 'k1', kind: 'husk', x: -58, z: 40, hits: 2, seed: 1 },
  { id: 'k2', kind: 'husk', x: 62, z: 30, hits: 2, seed: 2 },
  { id: 'k3', kind: 'husk', x: -72, z: -30, hits: 2, seed: 3 },
];
// Lumen Springs (wash spores off, heal a little)
const SPRINGS = [[10, 76], [-22, 40], [-20, 2], [34, -20], [-15, -68], [15, -68]];
const SPRING_R = 2.6;
// spore clouds that hang in the air (x, z, radius); energy burns them for a while
const CLOUDS = [[-10, 50, 5], [12, 36, 5], [4, 58, 4], [-30, 6, 5], [40, -2, 4.5], [-54, -14, 4.5], [56, 48, 5], [-60, 76, 4.5]];
// Lumen Seeds (collectible): x, height above the floor, z
const SEEDS = [[-30, 1.1, 92], [-58, 1.1, 40], [62, 1.1, 30], [-72, 1.1, -30], [-52, 9.2, 54], [44, 1.1, -78]];
// where things are
const COCOON = [-44, -16];
const ROOTS = [0.3, 2.4, 4.4].map((a) => [COCOON[0] + Math.cos(a) * 9, COCOON[1] + Math.sin(a) * 9]);
const SPOTS = { landing: [0, 88], camp: [-10, 82], fire: [-12, 77], wood: [0, 40], wall: [0, 25], hollow: [-36, -4], cocoon: COCOON, canopy: [22, -2], gate: [0, -38], garden: [0, -54], arena: [0, -74], throne: [0, -94], stash: [-86, 6] };
const GAVIN_SPOTS = { cocoon: [COCOON[0], COCOON[1], 0.4, 'down'], camp: [-12, 80, 2.6, 'sit'], hollow: [-38, -9, 0.6, 'idle'], canopy: [16, 4, -0.8, 'idle'], gate: [-6, -38, Math.PI, 'idle'], garden: [-8, -52, Math.PI, 'idle'] };
const QUEEN_SPOTS = { throne: [0, -92, 0, 'relaxed'] };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function wrapTex(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
/** Mossy, root-veined ground. */
function groundTexture(seed) {
  return canvasTex(128, 128, (x) => {
    const R = rng(seed);
    x.fillStyle = '#2a3424'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 320; i++) { x.fillStyle = ['#34402a', '#26301f', '#3c4630', '#2e2a22'][Math.floor(R() * 4)]; const s = 2 + R() * 7; x.fillRect(R() * 128, R() * 128, s, s); }
    x.strokeStyle = '#8affb0'; x.globalAlpha = 0.18; x.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) { x.beginPath(); let px = R() * 128, py = R() * 128; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (R() - 0.5) * 36; py += (R() - 0.5) * 36; x.lineTo(px, py); } x.stroke(); }
  });
}
function ridgeTexture(seed) {
  return canvasTex(128, 128, (x) => {
    const R = rng(seed);
    x.fillStyle = '#3a2e3a'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 200; i++) { x.fillStyle = R() < 0.5 ? '#4a3a4a' : '#2a2230'; x.beginPath(); x.arc(R() * 128, R() * 128, 2 + R() * 8, 0, 6.3); x.fill(); }
    x.fillStyle = '#b0ff9a'; x.globalAlpha = 0.35;
    for (let i = 0; i < 30; i++) { x.beginPath(); x.arc(R() * 128, R() * 128, 1 + R() * 1.5, 0, 6.3); x.fill(); }
  });
}
function label(text, color = '#c8ffb0', scale = 1) {
  const tex = canvasTex(256, 48, (c, w, h) => {
    c.fillStyle = 'rgba(10,20,12,0.55)'; c.fillRect(0, 0, w, h);
    c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = color; c.fillText(text, w / 2, h / 2 + 1);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(3.2 * scale, 0.6 * scale, 1);
  return s;
}

export class Spored {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.burn = {};
    this.caps = [];
    this.springs = [];
    this.clouds = [];
    this.npcs = {};
    this.npcState = {};
    this.spore = 0;
    this.overgrown = false;
    this.healed = false;
    this.gateOpen = false;
    this.cocoonOpen = false;
    this.rootsCut = 0;
    this.lastSafe = W(0, T, 88);
    this.build();
    this.buildGates();
    this.addItems();
    this.resetState();
  }

  get inside() { return this.zone === 'spored'; }

  // ---------------------------------------------------------------- construction
  build() {
    const g = this.g, grp = this.group;
    const fw = 200, fd = 200;
    const floorMat = new THREE.MeshStandardMaterial({ map: wrapTex(groundTexture(601), fw / 8, fd / 8), roughness: 1 });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x1e2418, roughness: 1, flatShading: true });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(fw, 8, fd), [sideMat, sideMat, floorMat, sideMat, sideMat, sideMat]);
    floor.position.set(SP.x, T - 4, SP.z);
    floor.receiveShadow = true;
    grp.add(floor);
    g.col.add({ minX: SP.x - 100, maxX: SP.x + 100, minY: T - 8, maxY: T, minZ: SP.z - 100, maxZ: SP.z + 100, tp: true });
    // the ridges: lumpy fungal walls
    const rMat = new THREE.MeshStandardMaterial({ map: wrapTex(ridgeTexture(602), 12, 1.5), roughness: 0.95 });
    const lumpMat = new THREE.MeshStandardMaterial({ color: 0x4a3a4c, roughness: 0.9, flatShading: true });
    const R = rng(603);
    for (const [x0, x1, z0, z1, h] of RIDGES) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), rMat);
      m.position.copy(W((x0 + x1) / 2, T + h / 2, (z0 + z1) / 2));
      m.castShadow = true; m.receiveShadow = true;
      grp.add(m);
      g.col.add({ minX: SP.x + x0, maxX: SP.x + x1, minY: T, maxY: T + h + 0.4, minZ: SP.z + z0, maxZ: SP.z + z1, tp: true });
      for (let x = x0 + 3; x < x1 - 2; x += R.range(5, 9)) {
        const r = R.range(2, 3.6);
        const b = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), lumpMat);
        b.position.copy(W(x, T + h - R.range(0, 2), (z0 + z1) / 2 + R.range(-1.5, 1.5)));
        b.scale.y = R.range(0.6, 1.1);
        grp.add(b);
      }
    }
    // the Root Gate (closed until the three Root Locks burn)
    const G = ROOT_GATE;
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x4a2a3a, roughness: 0.8, emissive: 0x3a0a2a, emissiveIntensity: 0.6, flatShading: true });
    const gate = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const root = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, G.h + 1, 6), gateMat);
      root.position.set(G.x0 + 1 + i * 2, G.h / 2, (G.z0 + G.z1) / 2);
      root.rotation.z = (i % 2 ? 1 : -1) * 0.12;
      gate.add(root);
    }
    gate.position.set(SP.x, T, SP.z);
    grp.add(gate);
    this.rootGate = { mesh: gate, box: g.col.add({ minX: SP.x + G.x0, maxX: SP.x + G.x1, minY: T, maxY: T + G.h, minZ: SP.z + G.z0, maxZ: SP.z + G.z1, tp: true }), k: 0 };
    this.buildForest();
    this.buildShelves();
    this.buildBurnables();
    this.buildSprings();
    this.buildClouds();
    this.buildHollow();
    this.buildGarden();
    this.buildCamp();
    this.buildSky();
  }

  /** A giant mushroom: stalk + cap. Returns the cap mesh. */
  mushroom(x, z, h, r, color, { collide = true, glow = 0x000000 } = {}) {
    const grp = this.group;
    const stalkMat = this._stalk ||= new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.9 });
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.18, r * 0.26, h, 8), stalkMat);
    stalk.position.copy(W(x, T + h / 2, z));
    stalk.castShadow = true;
    grp.add(stalk);
    const capMat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, emissive: glow, emissiveIntensity: 0.5 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
    cap.scale.y = 0.55;
    cap.position.copy(W(x, T + h - r * 0.1, z));
    cap.castShadow = true;
    grp.add(cap);
    // glowing gills underneath
    const gills = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 14), this._gills ||= new THREE.MeshBasicMaterial({ color: 0x9affc0, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    gills.rotation.x = Math.PI / 2;
    gills.position.copy(W(x, T + h - r * 0.12, z));
    grp.add(gills);
    if (collide) { const s = r * 0.2; this.g.col.add({ minX: SP.x + x - s, maxX: SP.x + x + s, minY: T, maxY: T + h, minZ: SP.z + z - s, maxZ: SP.z + z + s, tp: true }); }
    return cap;
  }

  buildForest() {
    const R = rng(611);
    const colors = [0xb84a3a, 0x8a4ab8, 0xd8a03a, 0x3a8ab8, 0xc85a8a];
    const keepOut = (x, z) => {
      if (Math.abs(x) < 10 && z > -50) return true; // the main path
      if (z > 14 && z < 22) return true;
      if (z > -50 && z < -42) return true;
      if (Math.hypot(x - COCOON[0], z - COCOON[1]) < 15) return true;
      if (z < -48 && Math.hypot(x - SPOTS.arena[0], z - SPOTS.arena[1]) < 28) return true;
      if (Math.abs(x + 10) < 14 && z > 70) return true; // the camp
      for (const s of Object.values(SHELVES)) if (Math.hypot(x - s[0], z - s[1]) < s[3] + 3) return true;
      for (const c of CAPS) if (Math.hypot(x - c[0], z - c[1]) < 5) return true;
      for (const B of BURN) if (B.x != null && Math.hypot(x - B.x, z - B.z) < 5) return true;
      for (const s of SPRINGS) if (Math.hypot(x - s[0], z - s[1]) < 5) return true;
      for (const s of SEEDS) if (Math.hypot(x - s[0], z - s[2]) < 3) return true;
      return Math.hypot(x, z) > 94;
    };
    let n = 0;
    for (let k = 0; k < 400 && n < 70; k++) {
      const x = R.range(-92, 92), z = R.range(-96, 96);
      if (keepOut(x, z)) continue;
      const big = R() < 0.35;
      const h = big ? R.range(14, 26) : R.range(4, 9);
      const r = big ? R.range(5, 9) : R.range(1.6, 3.2);
      this.mushroom(x, z, h, r, colors[Math.floor(R() * colors.length)], { glow: big ? 0x000000 : 0x2a0a1a });
      n++;
    }
    // tall stalks in the Sporewood frame the path
    for (const [x, z] of [[-14, 30], [16, 48], [-16, 62], [14, 72], [-24, 22], [26, 24]]) this.mushroom(x, z, R.range(18, 24), R.range(6, 8), 0x8a4ab8);
    // giant mushrooms beyond the edge, for the skyline
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + R() * 0.2, r = R.range(112, 150);
      this.mushroom(Math.cos(a) * r, Math.sin(a) * r, R.range(40, 80), R.range(18, 34), colors[i % colors.length], { collide: false, glow: 0x1a0a1a });
    }
  }

  buildShelves() {
    const g = this.g, grp = this.group;
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0xc8905a, roughness: 0.8, flatShading: true });
    const topMat = new THREE.MeshStandardMaterial({ color: 0xe0b078, roughness: 0.85 });
    this.shelves = {};
    for (const [id, [x, z, h, r]] of Object.entries(SHELVES)) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, h, 8), this._stalk);
      stalk.position.copy(W(x, T + h / 2, z));
      grp.add(stalk);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, 0.8, 16), [shelfMat, topMat, shelfMat]);
      disc.position.copy(W(x, T + h - 0.4, z));
      disc.castShadow = true; disc.receiveShadow = true;
      grp.add(disc);
      const s = r * 0.72;
      g.col.add({ minX: SP.x + x - s, maxX: SP.x + x + s, minY: T + h - 0.8, maxY: T + h, minZ: SP.z + z - s, maxZ: SP.z + z + s, tp: true });
      g.col.add({ minX: SP.x + x - 0.7, maxX: SP.x + x + 0.7, minY: T, maxY: T + h - 0.8, minZ: SP.z + z - 0.7, maxZ: SP.z + z + 0.7, tp: true });
      this.shelves[id] = { x, z, h, r, top: W(x, T + h, z) };
    }
    // bounce caps: a springy red cap level with the floor
    const capMat = new THREE.MeshStandardMaterial({ color: 0xff5a5a, roughness: 0.5, emissive: 0x5a0a0a, emissiveIntensity: 0.6 });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd0d0, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
    for (const [x, z, to] of CAPS) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
      m.scale.y = 0.3;
      m.position.copy(W(x, T, z));
      grp.add(m);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.0, 24), ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.copy(W(x, T + 0.04, z));
      grp.add(ring);
      this.caps.push({ x, z, to, mesh: m, cd: 0, squash: 0 });
    }
  }

  buildBurnables() {
    const g = this.g, grp = this.group;
    const myc = canvasTex(128, 128, (c) => { const R = rng(621); c.fillStyle = '#d8d0c0'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#a89a88'; c.lineWidth = 2; for (let i = 0; i < 60; i++) { c.beginPath(); c.moveTo(R() * 128, R() * 128); c.bezierCurveTo(R() * 128, R() * 128, R() * 128, R() * 128, R() * 128, R() * 128); c.stroke(); } });
    for (const B0 of BURN) {
      const B = { ...B0, burn: 0, burned: false, flashT: 0 };
      let mesh, box = null;
      const mat = new THREE.MeshStandardMaterial({ map: B.kind === 'wall' ? wrapTex(myc.clone(), 3, 2) : null, color: B.kind === 'lock' ? 0x8a2a5a : 0xe0d8c8, roughness: 0.8, emissive: B.kind === 'lock' ? 0xff3aa0 : 0x3a2a1a, emissiveIntensity: B.kind === 'lock' ? 0.9 : 0.3, flatShading: B.kind !== 'wall' });
      if (B.kind === 'wall') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(B.x1 - B.x0, B.h, B.z1 - B.z0), mat);
        B.cx = (B.x0 + B.x1) / 2; B.cz = (B.z0 + B.z1) / 2; B.cy = T + B.h / 2;
        mesh.position.copy(W(B.cx, B.cy, B.cz));
        box = g.col.add({ minX: SP.x + B.x0, maxX: SP.x + B.x1, minY: T, maxY: T + B.h, minZ: SP.z + B.z0, maxZ: SP.z + B.z1, tp: true });
        B.half = V((B.x1 - B.x0) / 2, B.h / 2, (B.z1 - B.z0) / 2);
        const lab = label('Mycelium — fire (energy) burns it', '#ffd0a0', 1.1);
        lab.position.copy(W(B.cx, T + B.h + 1.2, B.cz + 2));
        grp.add(lab);
        B.label = lab;
      } else if (B.kind === 'lock') {
        const S = SHELVES[B.shelf];
        B.cx = S[0] + 0.6; B.cz = S[1] - 0.6; B.cy = T + S[2] + 1.2;
        mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), mat);
        mesh.position.copy(W(B.cx, B.cy, B.cz));
        B.half = V(1.2, 1.2, 1.2);
        // a root from the lock down towards the gate
        const rootMat = new THREE.MeshStandardMaterial({ color: 0x5a2a3a, roughness: 0.9 });
        const from = W(B.cx, B.cy, B.cz), to = W(0, T + 4, -45);
        const len = from.distanceTo(to);
        const root = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, len, 5), rootMat);
        root.position.copy(from).lerp(to, 0.5);
        root.lookAt(to); root.rotateX(Math.PI / 2);
        grp.add(root);
        B.root = root;
      } else {
        B.cx = B.x; B.cz = B.z; B.cy = T + 1.2;
        mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), mat);
        mesh.scale.set(1, 0.85, 1);
        mesh.position.copy(W(B.cx, B.cy, B.cz));
        box = g.col.add({ minX: SP.x + B.x - 1.2, maxX: SP.x + B.x + 1.2, minY: T, maxY: T + 2.4, minZ: SP.z + B.z - 1.2, maxZ: SP.z + B.z + 1.2, tp: true });
        B.half = V(1.4, 1.3, 1.4);
      }
      mesh.castShadow = true;
      grp.add(mesh);
      B.mesh = mesh; B.mat = mat; B.box = box; B.base = mat.emissive.getHex();
      B.pos = W(B.cx, B.cy, B.cz);
      this.burn[B.id] = B;
    }
  }

  buildSprings() {
    const grp = this.group;
    const poolMat = new THREE.MeshBasicMaterial({ color: 0x7affe0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3a4a3a, roughness: 0.9, flatShading: true });
    for (const [x, z] of SPRINGS) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(SPRING_R, 24), poolMat);
      pool.rotation.x = -Math.PI / 2; pool.position.copy(W(x, T + 0.05, z));
      grp.add(pool);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(SPRING_R, 0.25, 5, 20), rimMat);
      rim.rotation.x = Math.PI / 2; rim.position.copy(W(x, T + 0.08, z));
      grp.add(rim);
      // a cluster of glowing flowers
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), new THREE.MeshBasicMaterial({ color: 0xbfffe8 }));
        f.position.copy(W(x + Math.cos(a) * (SPRING_R + 0.5), T + 0.6, z + Math.sin(a) * (SPRING_R + 0.5)));
        grp.add(f);
      }
      this.springs.push({ x, z, pos: W(x, T, z), pool });
    }
    this.poolMat = poolMat;
  }

  buildClouds() {
    this.cloudMat = new THREE.MeshBasicMaterial({ color: 0xb8e070, transparent: true, opacity: 0.2, depthWrite: false });
    this.cloudGeo = new THREE.SphereGeometry(1, 14, 8);
    this.staticClouds = CLOUDS.map(([x, z, r]) => this.makeCloud(W(x, T + r * 0.45, z), r, Infinity, { fixed: true }));
  }
  makeCloud(pos, r, life, { fixed = false, owner = null, strength = 1 } = {}) {
    const m = new THREE.Mesh(this.cloudGeo, this.cloudMat.clone());
    m.scale.set(r, r * 0.55, r);
    m.position.copy(pos);
    this.group.add(m);
    const c = { pos: pos.clone(), r, life, max: life, mesh: m, fixed, owner, strength, burntT: 0, ph: Math.random() * 6 };
    this.clouds.push(c);
    return c;
  }

  buildHollow() {
    const grp = this.group;
    // the cocoon: a pale, veined pod with Gavin's silhouette inside
    const podMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.6, transparent: true, opacity: 0.72, emissive: 0x6a3a2a, emissiveIntensity: 0.35 });
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), podMat);
    pod.scale.set(1, 1.5, 1);
    pod.position.copy(W(COCOON[0], T + 2.2, COCOON[1]));
    grp.add(pod);
    this.cocoon = { mesh: pod, mat: podMat, open: false, burstT: 0 };
    this.g.col.add({ minX: SP.x + COCOON[0] - 1.3, maxX: SP.x + COCOON[0] + 1.3, minY: T, maxY: T + 4, minZ: SP.z + COCOON[1] - 1.3, maxZ: SP.z + COCOON[1] + 1.3, tp: true });
    // feeder roots from the cocoon to where the tendrils rise
    const rootMat = new THREE.MeshStandardMaterial({ color: 0x6a3a4a, roughness: 0.9 });
    this.feeders = ROOTS.map(([x, z]) => {
      const from = W(COCOON[0], T + 0.3, COCOON[1]), to = W(x, T + 0.3, z);
      const len = from.distanceTo(to);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, len, 5), rootMat);
      r.position.copy(from).lerp(to, 0.5); r.lookAt(to); r.rotateX(Math.PI / 2);
      grp.add(r);
      return r;
    });
  }

  buildGarden() {
    const grp = this.group, A = SPOTS.arena;
    // a ring of pink caps marks the arena
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const x = A[0] + Math.sin(a) * 25.5, z = A[1] + Math.cos(a) * 25.5;
      if (z > -49) continue;
      this.mushroom(x, z, 5 + (i % 3) * 2, 2.6, 0xd85aa0, { collide: false, glow: 0x5a0a3a });
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(22.6, 23.2, 64), new THREE.MeshBasicMaterial({ color: 0xff7ad8, transparent: true, opacity: 0.4, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(W(A[0], T + 0.03, A[1]));
    grp.add(ring);
    // the throne: a cluster of shelf caps
    const th = SPOTS.throne;
    const tm = new THREE.MeshStandardMaterial({ color: 0x8a3a6a, roughness: 0.7, emissive: 0x3a0a2a, emissiveIntensity: 0.5, flatShading: true });
    for (const [dx, dy, dz, r] of [[0, 1.2, 0, 3.2], [-2.6, 2.6, 1, 1.8], [2.6, 2.6, 1, 1.8], [0, 4.4, -1, 2.4]]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.7, 0.8, 12), tm);
      c.position.copy(W(th[0] + dx, T + dy, th[1] + dz));
      c.castShadow = true;
      grp.add(c);
    }
    this.g.col.add({ minX: SP.x + th[0] - 3, maxX: SP.x + th[0] + 3, minY: T, maxY: T + 1.6, minZ: SP.z + th[1] - 3, maxZ: SP.z + th[1] + 3, tp: true });
    // the heart of the garden: a pulsing spore heart over the throne (what the ending decides about)
    const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1), new THREE.MeshStandardMaterial({ color: 0xff5ab0, emissive: 0xff2a8a, emissiveIntensity: 1.2, roughness: 0.3, flatShading: true }));
    heart.position.copy(W(th[0], T + 7, th[1]));
    grp.add(heart);
    this.heart = heart;
  }

  buildCamp() {
    const grp = this.group;
    // Gavin's camp at the Landing: a lean-to, a fire, a stack of mystery boxes
    const tarp = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshStandardMaterial({ color: 0x6a3a9a, roughness: 0.9, side: THREE.DoubleSide }));
    tarp.position.copy(W(-16, T + 1.2, 84)); tarp.rotation.set(-0.6, 0.5, 0);
    grp.add(tarp);
    this.fire = W(-12, T + 0.3, 77);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 7), new THREE.MeshBasicMaterial({ color: 0x9aff6a }));
    fl.position.copy(this.fire).setY(T + 0.55);
    grp.add(fl);
    this.flame = fl;
    const boxTex = canvasTex(32, 32, (c) => { c.fillStyle = '#5a2a8a'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#9aff3a'; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.fillText('?', 16, 24); });
    const bm = new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.7 });
    for (const [x, y, z, r] of [[-17, 0.4, 80, 0.2], [-16.2, 0.4, 80.6, -0.3], [-16.6, 1.2, 80.3, 0.5]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), bm);
      b.position.copy(W(x, T + y, z)); b.rotation.y = r;
      grp.add(b);
    }
    this.boxTex = boxTex;
    // Gavin's hidden stash (a secret) behind the Hollow
    const st = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bm);
    st.position.copy(W(SPOTS.stash[0], T + 0.5, SPOTS.stash[1])); st.rotation.y = 0.7;
    grp.add(st);
    this.stashPos = W(SPOTS.stash[0], T, SPOTS.stash[1]);
  }

  buildSky() {
    const grp = this.group;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false,
      uniforms: { uTime: this.g.uniforms.uTime, uHeal: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime, uHeal; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vP);
          vec3 top = mix(vec3(0.05, 0.10, 0.08), vec3(0.20, 0.32, 0.46), uHeal);
          vec3 hor = mix(vec3(0.32, 0.46, 0.22), vec3(0.86, 0.72, 0.52), uHeal);
          vec3 bot = vec3(0.08, 0.10, 0.06);
          vec3 c = d.y > 0.0 ? mix(hor, top, pow(d.y, 0.5)) : mix(hor, bot, pow(-d.y, 0.4));
          // drifting spore motes in the sky
          vec2 g = floor(vec2(atan(d.z, d.x) * 60.0 + uTime * 0.3, d.y * 50.0 - uTime * 0.2));
          float s = step(0.985, h(g));
          c += vec3(0.7, 1.0, 0.5) * s * (1.0 - uHeal * 0.7) * smoothstep(-0.1, 0.4, d.y) * 0.6;
          // a pale, sick sun
          vec3 sd = normalize(vec3(0.4, 0.35, -0.8));
          float su = max(0.0, dot(d, sd));
          c += mix(vec3(0.6, 0.9, 0.4), vec3(1.0, 0.85, 0.6), uHeal) * (pow(su, 300.0) * 1.2 + pow(su, 8.0) * 0.2);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(330, 32, 20), mat);
    dome.position.set(SP.x, T, SP.z);
    dome.frustumCulled = false;
    grp.add(dome);
    this.skyMat = mat;
  }

  buildGates() {
    const g = this.g;
    const make = (glow = 0x9aff6a) => {
      const grp = new THREE.Group();
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.9 });
      for (const sx of [-1.9, 1.9]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 5, 8), stalkMat); p.position.set(sx, 2.5, 0); p.castShadow = true; grp.add(p); }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb84a3a, roughness: 0.7, emissive: 0x3a0a0a, emissiveIntensity: 0.4 }));
      cap.scale.y = 0.45; cap.position.y = 5;
      grp.add(cap);
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.6), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill.position.y = 2.4;
      grp.add(fill);
      grp.userData.fill = fill;
      return grp;
    };
    this.cityGate = make();
    this.cityGate.position.copy(GATE_CITY_SP);
    this.cityGate.rotation.y = -Math.PI / 4;
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.spGate = make(0x9ad0ff);
    this.spGate.position.copy(W(0, T, 97));
    this.group.add(this.spGate);
  }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'sporeGateCity', kind: 'terminal', pos: GATE_CITY_SP.clone(), radius: 3, repeat: true, prompt: 'Step through the spore gate',
      active: () => !!g.unlocks.spored && !this.inside && !g.lab.inside && !g.fractured.inside && !g.forgotten.inside && !g.temple?.inside && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('spored') });
    s.add({ id: 'sporeGateHome', kind: 'terminal', pos: W(0, T, 96), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    s.add({ id: 'stash', kind: 'secret', pos: this.stashPos.clone(), radius: 2.4, prompt: 'Open the mystery box', active: () => this.inside });
    const seedTex = canvasTex(32, 32, (c) => { c.fillStyle = '#0a2a1a'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#9affd0'; c.beginPath(); c.ellipse(16, 16, 7, 11, 0, 0, 6.3); c.fill(); });
    SEEDS.forEach(([x, y, z], i) => {
      const m = new THREE.Group();
      const seed = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshStandardMaterial({ map: seedTex, emissive: 0x3affa0, emissiveIntensity: 0.8, roughness: 0.3 }));
      seed.scale.set(0.8, 1.2, 0.8);
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.52, 12), new THREE.MeshBasicMaterial({ color: 0x9affd0, side: THREE.DoubleSide }));
      m.add(seed, halo);
      m.position.copy(W(x, T + y, z));
      const husk = BURN.find((B) => B.seed === i);
      s.add({ id: 'seed' + i, kind: 'memory', pos: m.position.clone(), radius: 1.5, auto: true, mesh: m, bob: true,
        active: () => this.inside && (!husk || this.burn[husk.id].burned), onUse: () => this.collectSeed(i) });
    });
  }

  // ---------------------------------------------------------------- characters
  ensureNpcs() {
    if (this.npcs.gavin) return;
    for (const [id, look] of [['gavin', 'gavin'], ['queen', 'fungusQueen']]) {
      const r = new Rig(CHARACTER_LOOKS[look]);
      r.root.visible = false;
      this.group.add(r.root);
      this.npcs[id] = { rig: r, pose: 'idle', ph: Math.random() * 6 };
    }
  }
  /** Gavin: 'cocoon' | 'camp' | 'hollow' | 'canopy' | 'gate' | 'garden' | 'hidden'. The Queen: 'throne' | 'hidden'. */
  placeNpc(id, where) {
    this.ensureNpcs();
    const n = this.npcs[id];
    this.npcState[id] = where;
    const s = (id === 'queen' ? QUEEN_SPOTS : GAVIN_SPOTS)[where];
    n.rig.root.visible = !!s;
    if (!s) return;
    n.rig.root.position.copy(W(s[0], T + (where === 'cocoon' ? 1.2 : where === 'throne' ? 1.6 : 0), s[1]));
    n.rig.root.rotation.y = s[2];
    n.pose = s[3];
    this.posePeople(0, true);
  }
  npcPos(id) { return this.npcs[id]?.rig.root.position.clone(); }

  // ---------------------------------------------------------------- queries
  areaAt(x, z) {
    const rx = x - SP.x, rz = z - SP.z;
    for (const A of AREAS) if (rx >= A.x0 && rx <= A.x1 && rz >= A.z0 && rz <= A.z1) return A;
    return null;
  }
  area(id) { return AREAS.find((a) => a.id === id); }
  spot(name) { const s = SPOTS[name]; return W(s[0], T, s[1]); }
  shelf(id) { return this.shelves[id]; }
  /** A random standing spot in an area, near `near` if given. */
  spotIn(id, near = null, rMin = 0, rMax = 99) {
    const A = this.area(id);
    for (let k = 0; k < 50; k++) {
      const x = SP.x + rand(Math.max(A.x0, -90) + 2, Math.min(A.x1, 90) - 2), z = SP.z + rand(Math.max(A.z0, -94) + 2, Math.min(A.z1, 94) - 2);
      if (Math.hypot(x - SP.x, z - SP.z) > 92) continue;
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      const y = this.g.col.groundHeight(x, z, T + 0.5, 0.6);
      if (Math.abs(y - T) < 0.05) return V(x, y, z);
    }
    return near ? near.clone() : W((A.x0 + A.x1) / 2, T, (A.z0 + A.z1) / 2);
  }
  arena(inset = 0) { return { x: SP.x + SPOTS.arena[0], z: SP.z + SPOTS.arena[1], r: 23 - inset }; }
  arenaSprings() { return this.springs.filter((s) => s.z < -48); }
  zoneBound() { return { x: SP.x, z: SP.z, r: 95 }; }
  inSpring(p, pad = 0) { return this.springs.some((s) => Math.hypot(p.x - s.pos.x, p.z - s.pos.z) < SPRING_R + pad && Math.abs(p.y - T) < 1.5); }
  get seedsFound() { return SEEDS.filter((_, k) => this.g.secrets.found.has('seed' + k)).length; }
  get locksBurned() { return ['r1', 'r2', 'r3'].filter((id) => this.burn[id].burned).length; }
  get husksBurned() { return ['k1', 'k2', 'k3'].filter((id) => this.burn[id].burned).length; }
  get immune() { return !!this.g.unlocks.sporeImmune; }
  rootSpots() { return ROOTS.map(([x, z]) => W(x, T, z)); }

  // ---------------------------------------------------------------- burning
  /** An energy shot (or blast) that ends near something burnable sets it alight. */
  onImpact(p) {
    if (!this.inside || p.team !== 'hero') return;
    const r = 1 + (p.explode || 0) * 0.5;
    for (const B of Object.values(this.burn)) {
      if (B.burned || p._burned?.has(B.id)) continue;
      if (this.distToBurn(B, p.pos) <= r) this.hitBurn(B, p);
    }
    this.burnCloudsNear(p.pos, 1.5 + (p.explode || 0));
  }
  distToBurn(B, q) {
    const dx = Math.max(0, Math.abs(q.x - B.pos.x) - B.half.x), dy = Math.max(0, Math.abs(q.y - B.pos.y) - B.half.y), dz = Math.max(0, Math.abs(q.z - B.pos.z) - B.half.z);
    return Math.hypot(dx, dy, dz);
  }
  hitBurn(B, p = null) {
    const g = this.g;
    if (B.burned) return;
    if (p) { p._burned ||= new Set(); p._burned.add(B.id); }
    B.burn = Math.min(1, B.burn + 1 / B.hits + 0.001);
    B.flashT = 0.3;
    g.fx.burst(B.pos, 20, 0xffa040, { speed: 6, size: 0.4, up: 0.6 });
    g.fx.flash(B.pos, 0xff8a30, 0.3, 2.4, 0.25);
    g.audio.play('explosion', { at: B.pos, vol: 0.35, size: 0.3, minGap: 80 });
    if (B.burn >= 1) this.burnDone(B);
    else g.popup(B.kind === 'wall' ? `Mycelium burning ${Math.round(B.burn * 100)}%` : B.kind === 'lock' ? 'The Root Lock smoulders — hit it again' : 'The husk smoulders — once more', 'info');
  }
  burnDone(B, { quiet = false } = {}) {
    const g = this.g;
    B.burned = true; B.burn = 1;
    if (B.box) B.box.disabled = true;
    if (B.label) B.label.visible = false;
    if (B.root) B.root.visible = false;
    if (quiet) { B.mesh.visible = false; B.shrinkT = 0; }
    else {
      B.shrinkT = 1;
      g.fx.burst(B.pos, 60, 0xff9a40, { speed: 10, size: 0.5, up: 0.8 });
      g.fx.flash(B.pos, 0xffb060, 0.8, 5, 0.4);
      g.fx.dust(B.pos.clone().setY(T), 1.4, 0x3a2a20);
      g.audio.play('explosion', { at: B.pos, size: 0.8 });
      g.audio.play('crumble', { at: B.pos, pitch: 1.3 });
      g.profile.stat('fungusBurned');
      g.events.emit('burned', B.id);
      g.mission?.event('burned');
    }
    if (B.kind === 'wall' && !quiet) g.popup('The mycelium burns away', 'perfect');
    if (B.kind === 'husk' && !quiet) g.popup('A Lumen Seed was inside', 'perfect');
    if (B.kind === 'lock') {
      if (!quiet) g.popup(`Root Lock burned ${this.locksBurned}/3`, 'perfect');
      if (this.locksBurned >= 3) this.openGate({ quiet });
    }
  }
  openGate({ quiet = false } = {}) {
    if (this.gateOpen) return;
    this.gateOpen = true;
    this.rootGate.box.disabled = true;
    if (quiet) { this.rootGate.k = 1; this.syncGate(); return; }
    const g = this.g, p = W(0, T + 3, -46);
    g.audio.play('rumble', { at: p, vol: 0.9, dur: 2 });
    g.audio.play('crumble', { at: p, pitch: 0.7 });
    g.shake(0.35, p);
    g.popup('The Root Gate withers open', 'perfect');
    g.unlock('rootgate');
    g.events.emit('rootGate');
    g.mission?.event('rootGate');
  }
  closeGate() { this.gateOpen = false; this.rootGate.box.disabled = false; this.rootGate.k = 0; this.syncGate(); }
  syncGate() { const G = this.rootGate; G.mesh.position.y = T - G.k * (ROOT_GATE.h + 1); G.mesh.visible = G.k < 0.999; }
  /** Aim assist for energy blasts: the unburned thing most in line with `dir` (within 30° and 40 m). */
  aimBurn(from, dir) {
    if (!this.inside) return null;
    const flat = Math.hypot(dir.x, dir.z) || 1;
    const fx = dir.x / flat, fz = dir.z / flat;
    let best = null, bestA = 0.52;
    for (const B of Object.values(this.burn)) {
      if (B.burned) continue;
      const px = Math.min(Math.max(from.x, B.pos.x - B.half.x * 0.6), B.pos.x + B.half.x * 0.6), pz = Math.min(Math.max(from.z, B.pos.z - B.half.z * 0.6), B.pos.z + B.half.z * 0.6);
      const dx = px - from.x, dz = pz - from.z, d = Math.hypot(dx, dz);
      if (d > 40 || d < 0.3) continue;
      if (B.kind === 'lock' && Math.abs(B.pos.y - from.y) > 6) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      if (ang >= bestA) continue;
      bestA = ang;
      best = { B, point: V(px, Math.min(B.pos.y, from.y + 1.5) * 0 + B.pos.y, pz) };
    }
    return best;
  }

  // ---------------------------------------------------------------- spores
  addCloud(pos, r = 3, life = 6, opts = {}) {
    if (!this.inside && !opts.anywhere) return null;
    // reuse a dead cloud mesh if there is one
    const free = this.clouds.find((c) => !c.fixed && c.life <= 0 && !c.mesh.visible);
    if (free) {
      free.pos.copy(pos); free.r = r; free.life = free.max = life; free.owner = opts.owner || null; free.strength = opts.strength ?? 1;
      free.mesh.visible = true; free.mesh.position.copy(pos); free.mesh.scale.set(r, r * 0.55, r);
      return free;
    }
    return this.makeCloud(pos, r, life, opts);
  }
  burnCloudsNear(p, r) {
    for (const c of this.clouds) {
      if (!c.mesh.visible || c.burntT > 0) continue;
      if (Math.hypot(p.x - c.pos.x, p.z - c.pos.z) > c.r + r || Math.abs(p.y - c.pos.y) > c.r + 2) continue;
      this.g.fx.burst(c.pos, 24, 0xffc060, { speed: 6, size: 0.45 });
      if (c.fixed) { c.burntT = 25; c.mesh.visible = false; }
      else { c.life = 0; c.mesh.visible = false; }
      this.g.profile.stat('cloudsBurned');
      this.g.events.emit('cloudBurned');
    }
  }
  inCloud(p) {
    for (const c of this.clouds) {
      if (!c.mesh.visible || c.burntT > 0) continue;
      if (Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < c.r && p.y < c.pos.y + c.r * 0.55 + 0.5 && p.y > c.pos.y - c.r * 0.55 - 2) return c;
    }
    return null;
  }
  /** Spores from an attack (spitters, the Queen). */
  addSpore(n) {
    if (this.immune) return;
    this.spore = Math.min(100, this.spore + n);
  }
  clearSpore() { this.spore = 0; this.overgrown = false; }

  updateSpores(dt) {
    const g = this.g, pl = g.player;
    for (const c of this.clouds) {
      if (c.fixed) {
        if (c.burntT > 0) { c.burntT -= dt; if (c.burntT <= 0 && !this.healed) { c.burntT = 0; c.mesh.visible = true; } }
      } else if (c.life > 0) {
        c.life -= dt;
        if (c.life <= 0) c.mesh.visible = false;
      }
      if (!c.mesh.visible) continue;
      const k = c.fixed ? 1 : Math.min(1, c.life / 1.2);
      c.mesh.material.opacity = (0.16 + 0.06 * Math.sin(g.time * 1.4 + c.ph)) * k;
      c.mesh.rotation.y += dt * 0.2;
      if (Math.random() < dt * 4 * c.r * 0.3) g.fx.aura(c.pos.clone().setY(c.pos.y - c.r * 0.3), c.r * 0.8, 0xc8ff8a, 1, { h: c.r * 0.6, rise: 0.4, size: 0.5 });
    }
    if (this.immune) { this.spore = 0; this.overgrown = false; g.spore = null; return; }
    let rate = -5;
    const cloud = pl.alive ? this.inCloud(pl.pos) : null;
    const warded = g.assists?.ward && g.assists.wardCovers?.(pl.pos);
    if (cloud && !warded) rate = 22 * (cloud.strength || 1);
    if (pl.alive && this.inSpring(pl.pos)) {
      if (this.spore > 15 && !this._washed) { this._washed = true; g.events.emit('springWash'); }
      rate = -70;
      pl.hp = Math.min(pl.maxHp, pl.hp + pl.maxHp * 0.05 * dt);
      if (Math.random() < dt * 8) g.fx.aura(pl.pos, 0.6, 0x7affe0, 1, { h: 1.8, rise: 1.2 });
    }
    else this._washed = false;
    const was = this.spore;
    this.spore = Math.max(0, Math.min(100, this.spore + rate * dt));
    if (this.spore >= 100 && !this.overgrown) {
      this.overgrown = true;
      g.popup('OVERGROWN — find a Lumen Spring, or get out of the spores', 'warn');
      g.audio.play('glitch', { pitch: 0.5, vol: 0.6 });
      g.profile.stat('overgrown');
      g.events.emit('overgrown');
    }
    if (this.overgrown && this.spore <= 50) { this.overgrown = false; g.popup('The spores clear', 'info'); }
    if (this.overgrown && pl.alive && !g.director.active) {
      pl.slowT = Math.max(pl.slowT || 0, 0.2);
      pl.hp = Math.max(1, pl.hp - pl.maxHp * 0.03 * dt);
      if (Math.random() < dt * 10) g.fx.aura(pl.pos, 0.6, 0xb8e070, 1, { h: 1.8, rise: 0.6 });
    }
    if (was < 40 && this.spore >= 40 && (!g._sporeTip || g.time - g._sporeTip > 20)) { g._sporeTip = g.time; g.popup('Spores building up — leave the cloud, or burn it with energy', 'warn'); }
    g.spore = this.inside ? this.spore : null;
  }

  // ---------------------------------------------------------------- the cocoon
  /** One of the three feeder roots was cut (by the tendril actors in the story). */
  onRootCut() {
    const g = this.g;
    this.rootsCut++;
    const f = this.feeders[this.rootsCut - 1];
    if (f) f.visible = false;
    g.popup(`Feeder root cut ${this.rootsCut}/3`, 'perfect');
    g.mission?.event('rootCut');
    if (this.rootsCut >= 3) this.openCocoon();
  }
  openCocoon({ quiet = false } = {}) {
    if (this.cocoon.open) return;
    this.cocoon.open = true;
    for (const f of this.feeders) f.visible = false;
    this.rootsCut = 3;
    if (quiet) { this.cocoon.mesh.visible = false; return; }
    const g = this.g, p = this.cocoon.mesh.position;
    this.cocoon.burstT = 0.6;
    g.fx.burst(p, 60, 0xe8dcc8, { speed: 9, size: 0.45 });
    g.fx.flash(p, 0xc8ffb0, 0.6, 4, 0.4);
    g.audio.play('crumble', { at: p, pitch: 1.4 });
    g.events.emit('cocoonOpen');
    g.mission?.event('cocoon');
  }

  collectSeed(i) {
    const g = this.g;
    g.audio.play('pickup', { pitch: 1.1 });
    const n = this.seedsFound;
    g.popup(`Lumen Seed ${n}/${SEEDS.length}`, 'perfect');
    g.profile.stat('lumenSeeds');
    if (g.shardsOn) g.upgrades.add(12, 'Lumen Seed');
    if (n >= SEEDS.length) { g.unlock('seeds'); g.talk([['isaiah', 'Six seeds. They glow brighter when they are together.']]); }
  }

  // ---------------------------------------------------------------- bounce caps
  updateCaps(dt) {
    const g = this.g, pl = g.player;
    for (const C of this.caps) {
      C.cd = Math.max(0, C.cd - dt);
      if (C.squash > 0) { C.squash -= dt * 3; C.mesh.scale.y = 0.3 * (1 - Math.max(0, C.squash) * 0.5); }
      if (C.cd > 0 || !pl.alive || pl.locked || g.director.active) continue;
      const p = W(C.x, T, C.z);
      if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) > 1.7 || pl.pos.y > T + 0.6 || pl.vel.y > 0.5) continue;
      this.launch(pl, this.shelves[C.to]);
      if (g.companion?.enabled && g.companion.alive) this.launch(g.companion, this.shelves[C.to], 1.4);
      C.cd = 1; C.squash = 1;
      g.audio.play('dodge', { at: p, pitch: 0.6 });
      g.audio.play('land', { at: p, pitch: 1.6 });
      g.fx.ring(p.clone().setY(T + 0.2), 0xff8a8a, 0.4, 3, 0.35);
      g.events.emit('bounce');
    }
  }
  /** Throw an actor along an arc that lands on a shelf. */
  launch(a, S, off = 0) {
    const to = S.top.clone().add(V(off, 0, off * 0.5));
    const dy = to.y - a.pos.y;
    const apex = Math.max(dy, 0) + 2.6;
    const vy = Math.sqrt(2 * GRAVITY * apex);
    const tUp = vy / GRAVITY, tDown = Math.sqrt(2 * Math.max(0.1, apex - dy) / GRAVITY);
    const t = tUp + tDown;
    a.vel.set((to.x - a.pos.x) / t, vy, (to.z - a.pos.z) / t);
    a.grounded = false;
    a.launchT = t + 0.3; a.launchAge = 0;
    a.jumps = 2;
    if (a.state === 'idle' || a.setState) a.yaw = Math.atan2(to.x - a.pos.x, to.z - a.pos.z);
  }

  // ---------------------------------------------------------------- zone switching
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.glitch(0.3);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.2 : 0.6 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'spored';
    if (inside) {
      if (g.fractured.inside) g.fractured.setZone('city');
      if (g.forgotten.inside) g.forgotten.setZone('city');
      if (g.temple?.inside) g.temple.setZone('city');
      if (g.shorts?.inside) g.shorts.setZone('city');
      if (g.afterlife?.inside) g.afterlife.setZone('city');
      if (g.convergence?.inside) g.convergence.setZone('city');
      if (g.lostsave?.inside) g.lostsave.setZone('city');
      if (g.ascent?.inside) g.ascent.setZone('city');
      if (g.zeropoint?.inside) g.zeropoint.setZone('city');
      this.ensureNpcs();
    }
    this.zone = to;
    this.group.visible = inside;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.ground.visible = !inside;
    g.barrier.visible = !inside;
    g.atmo.spored = inside ? 1 : 0;
    g.atmo.inSpored = inside;
    g.atmo.sporeHeal = this.healed ? 1 : 0;
    if (inside) g.atmo.rift = g.atmo.riftTarget = 0;
    g.col.floor = inside ? -400 : 0;
    g.col.edgeGuard = inside;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (!inside) { g.spore = null; this.spore = 0; this.overgrown = false; }
    if (move) {
      const p = inside ? W(0, T, 90) : GATE_CITY_SP.clone().add(V(-2.8, 0, 2.8));
      this.placeHeroes(p, inside ? Math.PI : -Math.PI * 0.25 + Math.PI);
    }
    if (inside) this.lastSafe = W(0, T, 90);
    g.events.emit('zone', to);
  }

  placeHeroes(p, yaw) {
    const g = this.g, pl = g.player, c = g.companion;
    pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
    if (c.enabled) { c.pos.copy(p).add(V(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
    g.camera.yaw = yaw; g.camera.snap();
  }

  /** Fall recovery (only reachable by blinking over a ridge or off the edge). */
  updateFalls() {
    const g = this.g;
    for (const a of g.actors) {
      if (!a.alive || a.pos.y > KILL_Y) continue;
      if (a === g.player) {
        a.pos.copy(this.lastSafe); a.vel.set(0, 0, 0); a.iframes = 1.2;
        if (a.action?.kind !== 'transform') a.action = null;
        a.setState('idle');
        a.hp = Math.max(1, a.hp - Math.round(a.maxHp * 0.1));
        g.camera.snap();
        g.audio.play('portalEnter', { pitch: 1.3 });
        g.popup('Fell off the world — back to solid ground', 'warn');
        g.events.emit('fell');
      } else if (a === g.companion) {
        a.warpTo?.(g.player);
        a.pos.y = Math.max(a.pos.y, g.player.pos.y);
      } else if (a.isBoss || a.isElite) {
        const A = this.arena(4);
        a.pos.set(A.x + rand(-6, 6), T, A.z + rand(-6, 6)); a.vel.set(0, 0, 0);
      } else if (a.team === 'enemy') {
        a.hp = 0; a.alive = false; a.removeMe = true;
      }
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, t = g.time;
    this.cityGate.visible = !!g.unlocks.spored && !this.inside && !g.fractured.inside && !g.forgotten.inside && !g.temple?.inside && !g.lab.inside && !g.shorts?.inside && !g.afterlife?.inside && !g.convergence?.inside && !g.lostsave?.inside && !g.ascent?.inside && !g.zeropoint?.inside;
    if (this.cityGate.visible) { this.cityGate.userData.fill.material.opacity = 0.35 + 0.15 * Math.sin(t * 2); if (Math.random() < dt * 5) g.fx.aura(GATE_CITY_SP, 1.6, 0x9aff6a, 1, { h: 4.6, rise: 0.6 }); }
    if (!this.inside) { g.atmo.spored = 0; if (g.spore != null && !this.inside) g.spore = null; return; }
    const pl = g.player;
    this.updateFalls();
    if (pl.alive && pl.grounded && Math.abs(pl.pos.y - T) < 0.3 && this.areaAt(pl.pos.x, pl.pos.z) && !this.inSpring(pl.pos, 1) && !this.inCloud(pl.pos)) this.lastSafe.copy(pl.pos);
    // hero energy shots passing through something burnable (locks have no collider)
    for (const p of g.projectiles.list) {
      if (p.team !== 'hero' || p.life <= 0) continue;
      for (const B of Object.values(this.burn)) {
        if (B.burned || B.box || p._burned?.has(B.id)) continue;
        if (this.distToBurn(B, p.pos) < 0.6) { this.hitBurn(B, p); p.life = 0; }
      }
      this.burnCloudsNear(p.pos, 0.4);
    }
    for (const B of Object.values(this.burn)) {
      if (B.flashT > 0) { B.flashT -= dt; B.mat.emissive.setHex(B.flashT > 0 ? 0xff7a20 : B.base); }
      if (!B.burned && B.burn > 0) { B.mat.emissiveIntensity = 0.4 + B.burn * 1.2; if (Math.random() < dt * 8 * B.burn) g.fx.aura(B.pos.clone().setY(B.pos.y - B.half.y), Math.max(B.half.x, B.half.z), 0xff8a30, 1, { h: B.half.y * 2, rise: 1.5 }); }
      if (B.kind === 'lock' && !B.burned) B.mesh.rotation.y += dt * 0.8;
      if (B.shrinkT > 0) {
        B.shrinkT -= dt;
        const k = Math.max(0, B.shrinkT);
        B.mesh.scale.set(k, B.kind === 'wall' ? k : k * 0.85, k);
        if (B.shrinkT <= 0) B.mesh.visible = false;
      }
    }
    if (this.gateOpen && this.rootGate.k < 1) { this.rootGate.k = Math.min(1, this.rootGate.k + dt / 1.8); this.syncGate(); if (Math.random() < dt * 14) g.fx.dust(W(rand(-6, 6), T, -46), 0.6, 0x3a2a30); }
    if (this.cocoon.burstT > 0) {
      this.cocoon.burstT -= dt;
      this.cocoon.mesh.scale.multiplyScalar(1 + dt * 2);
      this.cocoon.mat.opacity = Math.max(0, this.cocoon.burstT);
      if (this.cocoon.burstT <= 0) this.cocoon.mesh.visible = false;
    } else if (!this.cocoon.open) {
      const k = 1 + Math.sin(t * 2.2) * 0.04;
      this.cocoon.mesh.scale.set(k, 1.5 * k, k);
    }
    this.updateCaps(dt);
    this.updateSpores(dt);
    for (const s of this.springs) s.pool.material.opacity = 0.45 + 0.12 * Math.sin(t * 2 + s.x);
    this.flame.scale.set(1, 0.85 + 0.25 * Math.sin(t * 11), 1);
    if (Math.random() < dt * 4) g.fx.aura(this.fire, 0.5, 0x9aff6a, 1, { h: 0.8, rise: 1.4, size: 0.6 });
    this.heart.visible = !this.heartGone;
    if (this.heart.visible) { this.heart.rotation.y += dt * 0.6; this.heart.scale.setScalar(1 + Math.sin(t * 3) * 0.08); }
    // ambient spores drift around you
    if (!this.healed && Math.random() < dt * 6) g.fx.aura(pl.pos.clone().add(V(rand(-8, 8), 0, rand(-8, 8))), 1.5, 0xc8ff8a, 1, { h: 4, rise: 0.3, size: 0.4 });
    g.atmo.sporeHeal += ((this.healed ? 1 : 0) - g.atmo.sporeHeal) * Math.min(1, dt * 0.5);
    this.skyMat.uniforms.uHeal.value = g.atmo.sporeHeal;
    this.spGate.userData.fill.material.opacity = 0.35 + 0.15 * Math.sin(t * 2);
    this.posePeople(dt);
  }

  posePeople(dt, force = false) {
    const g = this.g, t = g.time, pl = g.player;
    for (const n of Object.values(this.npcs)) {
      const r = n.rig;
      if (!r.root.visible) continue;
      if (!force && r.root.position.distanceToSquared(pl.pos) > 70 * 70) continue;
      const pose = P[n.pose] ? P[n.pose](t + n.ph) : P.idle(t + n.ph);
      r.pose(pose, force ? 100 : 8);
      r.update(force ? 0.5 : dt);
    }
  }

  // ---------------------------------------------------------------- story hooks
  /** The ending: 'cure' heals the world (no more spores, the Queen at her throne); 'burn' destroys the heart. */
  applyEnding(choice) {
    if (choice === 'cure') {
      this.healed = true;
      for (const c of this.clouds) { c.mesh.visible = false; if (!c.fixed) c.life = 0; else c.burntT = 0; }
      this.placeNpc('queen', 'throne');
      this.heartGone = false;
      this.heart.material.color.set(0x9affc0); this.heart.material.emissive.set(0x3aff9a);
    } else if (choice === 'burn') {
      this.heartGone = true;
      this.placeNpc('queen', 'hidden');
    }
  }

  // ---------------------------------------------------------------- save
  resetState() {
    for (const B of Object.values(this.burn)) {
      B.burned = false; B.burn = 0; B.shrinkT = 0; B.flashT = 0;
      B.mesh.visible = true; B.mesh.scale.set(1, B.kind === 'husk' ? 0.85 : 1, 1);
      B.mat.emissive.setHex(B.base); B.mat.emissiveIntensity = B.kind === 'lock' ? 0.9 : 0.3;
      if (B.box) B.box.disabled = false;
      if (B.label) B.label.visible = true;
      if (B.root) B.root.visible = true;
    }
    this.closeGate();
    this.cocoon.open = false; this.cocoon.burstT = 0; this.cocoon.mesh.visible = true; this.cocoon.mat.opacity = 0.72; this.cocoon.mesh.scale.set(1, 1.5, 1);
    for (const f of this.feeders) f.visible = true;
    this.rootsCut = 0;
    for (const c of this.clouds) { if (c.fixed) { c.burntT = 0; c.mesh.visible = true; } else { c.life = 0; c.mesh.visible = false; } }
    this.healed = false; this.heartGone = false;
    this.heart.material.color.set(0xff5ab0); this.heart.material.emissive.set(0xff2a8a);
    this.clearSpore();
    this.locked = false;
    for (const id of Object.keys(this.npcs)) this.placeNpc(id, 'hidden');
    this.npcState = {};
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 6). */
  restoreAll(ending = null) {
    this.burnDone(this.burn.w1, { quiet: true });
    for (const id of ['r1', 'r2', 'r3']) if (!this.burn[id].burned) this.burnDone(this.burn[id], { quiet: true });
    this.openGate({ quiet: true });
    this.openCocoon({ quiet: true });
    this.placeNpc('gavin', 'camp');
    if (ending) this.applyEnding(ending);
  }
  /** Story placement for the start of Chapter 6. */
  storyStart() {
    this.placeNpc('gavin', 'cocoon');
  }
  serialize() {
    return {
      zone: this.zone,
      burned: Object.values(this.burn).filter((B) => B.burned).map((B) => B.id),
      gate: this.gateOpen,
      cocoon: this.cocoon.open,
      roots: this.rootsCut,
      healed: this.healed,
      heartGone: this.heartGone,
      npcs: { ...this.npcState },
    };
  }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    for (const id of d.burned || []) if (this.burn[id]) this.burnDone(this.burn[id], { quiet: true });
    if (d.gate) this.openGate({ quiet: true });
    if (d.cocoon) this.openCocoon({ quiet: true });
    else { this.rootsCut = d.roots || 0; this.feeders.forEach((f, i) => { f.visible = i >= this.rootsCut; }); }
    if (d.healed) this.applyEnding('cure');
    else if (d.heartGone) this.applyEnding('burn');
    for (const [id, where] of Object.entries(d.npcs || {})) this.placeNpc(id, where);
  }
}

export { KILL_Y as SP_KILL_Y, W as spPos, SPOTS as SP_SPOTS, SEEDS as SP_SEEDS, SPRINGS as SP_SPRINGS, CAPS as SP_CAPS, SHELVES as SP_SHELVES, ROOTS as SP_ROOTS };
