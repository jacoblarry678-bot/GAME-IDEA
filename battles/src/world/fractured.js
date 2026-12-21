import * as THREE from 'three';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from '../entities/rig.js';
import { rng, rand } from '../core/util.js';

/**
 * The Fractured Multiverse (Chapter 3): pieces of destroyed timelines hanging
 * in the void, reached through a rift gate in Battle City Plaza. Like the
 * underground facility it is a pocket level built far from the district; while
 * you are here the city is hidden, the ground plane drops away (falling off an
 * island costs health and puts you back on solid ground) and AI walkers stop at
 * ledges. Bridges come back as Timeline Locks are stabilised; some of them
 * phase in and out of existence.
 */
export const FR = { x: 420, z: 0, top: 20 };
const KILL_Y = FR.top - 14;
export const GATE_CITY = new THREE.Vector3(0, 0, -16);

// islands: relative centre, size, theme (top height defaults to FR.top)
const ISLANDS = [
  { id: 'landing', x: 0, z: 76, w: 20, d: 16, theme: 'street' },
  { id: 'frozen', x: 0, z: 44, w: 26, d: 24, theme: 'frost' },
  { id: 'burnt', x: -40, z: 44, w: 26, d: 26, theme: 'burnt' },
  { id: 'hollow', x: -40, z: 0, w: 26, d: 24, theme: 'hollow' },
  { id: 'hub', x: 0, z: 0, w: 10, d: 10, theme: 'stone' },
  { id: 'rift', x: 36, z: 0, w: 26, d: 26, theme: 'rift' },
  { id: 'zero', x: 0, z: -48, w: 46, d: 46, theme: 'zero' },
  // optional: a lower ledge off the frozen island, stepping stones and a quiet island
  { id: 'under', x: 24, z: 50, w: 8, d: 8, theme: 'frost', y: FR.top - 7, small: true },
  { id: 'step1', x: -58, z: 62, w: 3, d: 3, theme: 'stone', y: FR.top + 1, small: true },
  { id: 'step2', x: -63, z: 66, w: 3, d: 3, theme: 'stone', y: FR.top + 2, small: true },
  { id: 'step3', x: -68, z: 70, w: 3, d: 3, theme: 'stone', y: FR.top + 3, small: true },
  { id: 'quiet', x: -76, z: 77, w: 9, d: 9, theme: 'grass', y: FR.top + 3, small: true },
];
// bridges: rectangle in relative coords; `phase` = phases in and out; `start` = exists from the start
const BRIDGES = [
  { id: 'lf', x0: -2, x1: 2, z0: 56, z1: 68, start: true },
  { id: 'fb', x0: -27, x1: -13, z0: 42, z1: 46, phase: true },
  { id: 'bh', x0: -42, x1: -38, z0: 12, z1: 31 },
  { id: 'hs', x0: -27, x1: -5, z0: -2, z1: 2 },
  { id: 'sr', x0: 5, x1: 23, z0: -2, z1: 2, phase: true },
  { id: 'sz', x0: -2, x1: 2, z0: -25, z1: -5 },
];
// Timeline Locks: hold the circle to rewind the island into place
const LOCKS = [
  { id: 'lock1', x: 0, z: 40, island: 'frozen' },
  { id: 'lock2', x: 36, z: -6, island: 'rift' },
];
const MEMORIES = [[6, 1.2, 80], [-7, 4.6, 38], [-47, 2.2, 50], [-33, 1.2, -7], [44, 5.2, 6], [24, 1.2, 50]];
const SPRINGS = [{ x: 24, z: 47.5, to: [0, 44] }];
const TEX = {
  street: ['#24262c', '#2e3038', '#e0c040'], frost: ['#6a7a8c', '#8aa0b4', '#cfe8ff'], burnt: ['#1a1210', '#2a1a14', '#ff5a1a'],
  hollow: ['#9a9aa0', '#b0b0b6', '#e8e8ec'], stone: ['#3a2e48', '#4a3a5a', '#a070ff'], rift: ['#1e1028', '#2a1838', '#d04cff'],
  zero: ['#0c0c14', '#16161e', '#6ad8ff'], grass: ['#2a5a2a', '#3a7a34', '#bfe8a0'],
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(FR.x + x, y, FR.z + z);

function topTexture(theme, seed) {
  const [base, alt, line] = TEX[theme];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const R = rng(seed);
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) { x.fillStyle = R() < 0.5 ? alt : base; const s = 2 + R() * 6; x.fillRect(R() * 128, R() * 128, s, s); }
  x.strokeStyle = line; x.globalAlpha = theme === 'street' ? 0.9 : 0.55; x.lineWidth = theme === 'street' ? 4 : 1.5;
  if (theme === 'street') { for (let y = 8; y < 128; y += 32) { x.beginPath(); x.moveTo(62, y); x.lineTo(62, y + 16); x.stroke(); } }
  else for (let k = 0; k < 5; k++) { x.beginPath(); let px = R() * 128, py = R() * 128; x.moveTo(px, py); for (let s = 0; s < 6; s++) { px += (R() - 0.5) * 40; py += (R() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Fractured {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.islands = {};
    this.bridges = {};
    this.locks = {};
    this.locked = false; // the return gate is sealed during story fights
    this.ghosts = [];
    this.spin = [];
    this.lastSafe = W(0, FR.top, 74);
    this.build();
    this.buildGates();
    this.addItems();
  }

  get inside() { return this.zone === 'fractured'; }

  // ---------------------------------------------------------------- construction
  build() {
    const g = this.g, grp = this.group;
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x241c30, roughness: 0.95, flatShading: true, emissive: 0x1a0830, emissiveIntensity: 0.35 });
    this.rockMat = rockMat;
    const coneGeo = new THREE.ConeGeometry(1, 1, 6, 1);
    ISLANDS.forEach((I, n) => {
      const y = I.y ?? FR.top;
      const tex = topTexture(I.theme, 30 + n);
      tex.repeat.set(I.w / 6, I.d / 6);
      const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05, emissive: I.theme === 'burnt' ? 0x3a0e04 : I.theme === 'rift' ? 0x1a0628 : 0x000000, emissiveIntensity: 0.6 });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(I.w, 3, I.d), [rockMat, rockMat, topMat, rockMat, rockMat, rockMat]);
      slab.position.set(FR.x + I.x, y - 1.5, FR.z + I.z);
      slab.receiveShadow = true; slab.castShadow = true;
      grp.add(slab);
      const box = g.col.add({ minX: FR.x + I.x - I.w / 2, maxX: FR.x + I.x + I.w / 2, minY: y - 3, maxY: y, minZ: FR.z + I.z - I.d / 2, maxZ: FR.z + I.z + I.d / 2, fr: true });
      // rocky underside: hanging cones
      const R = rng(80 + n);
      const cones = I.small ? 2 : Math.round((I.w * I.d) / 70);
      for (let k = 0; k < cones; k++) {
        const c = new THREE.Mesh(coneGeo, rockMat);
        const r = Math.min(I.w, I.d) * (I.small ? 0.4 : R.range(0.15, 0.32));
        const h = I.small ? R.range(3, 6) : R.range(5, 16);
        c.scale.set(r, h, r);
        c.rotation.x = Math.PI;
        c.position.set(FR.x + I.x + R.range(-0.35, 0.35) * I.w, y - 3 - h / 2 + 0.2, FR.z + I.z + R.range(-0.35, 0.35) * I.d);
        grp.add(c);
      }
      // glowing edge trim so the drop is readable
      const trimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(TEX[I.theme][2]).multiplyScalar(0.8) });
      for (const [w, d, ox, oz] of [[I.w, 0.12, 0, -I.d / 2], [I.w, 0.12, 0, I.d / 2], [0.12, I.d, -I.w / 2, 0], [0.12, I.d, I.w / 2, 0]]) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.1, d + 0.1), trimMat);
        t.position.set(FR.x + I.x + ox, y - 0.02, FR.z + I.z + oz);
        grp.add(t);
      }
      this.islands[I.id] = { ...I, y, box, cx: FR.x + I.x, cz: FR.z + I.z };
    });
    // bridges
    const solidMat = new THREE.MeshStandardMaterial({ color: 0x3a3448, roughness: 0.6, metalness: 0.3, emissive: 0x6a5cff, emissiveIntensity: 0.25 });
    for (const B of BRIDGES) {
      const w = B.x1 - B.x0, d = B.z1 - B.z0;
      const mat = B.phase ? new THREE.MeshStandardMaterial({ color: 0x5ad8ff, emissive: 0x3aa8ff, emissiveIntensity: 1.2, transparent: true, opacity: 0.75, roughness: 0.3 }) : solidMat;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), mat);
      m.position.set(FR.x + (B.x0 + B.x1) / 2, FR.top - 0.3, FR.z + (B.z0 + B.z1) / 2);
      m.receiveShadow = true;
      grp.add(m);
      const box = g.col.add({ minX: FR.x + B.x0, maxX: FR.x + B.x1, minY: FR.top - 0.6, maxY: FR.top, minZ: FR.z + B.z0, maxZ: FR.z + B.z1, fr: true, bridge: true });
      this.bridges[B.id] = { ...B, mesh: m, mat, box, on: false, solid: false, t: 0 };
    }
    this.buildSetPieces();
    this.buildLocks();
    this.buildVoid();
  }

  /** Environmental storytelling on each island. */
  buildSetPieces() {
    const grp = this.group, I = this.islands;
    const T = FR.top;
    const add = (geo, mat, x, y, z, rot) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rot) m.rotation.set(...rot); m.castShadow = true; grp.add(m); return m; };
    const metal = new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.5, metalness: 0.6 });
    // landing: a piece of Battle City street — lamp posts, a bus stop sign
    const L = I.landing;
    for (const sx of [-7, 7]) {
      add(new THREE.CylinderGeometry(0.12, 0.15, 5, 8), metal, L.cx + sx, T + 2.5, L.cz + 5);
      add(new THREE.BoxGeometry(1.1, 0.2, 0.4), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0xffe0a0, emissiveIntensity: 1.4 }), L.cx + sx * 0.92, T + 5, L.cz + 5);
    }
    const sign = add(new THREE.BoxGeometry(1.4, 0.9, 0.08), new THREE.MeshStandardMaterial({ color: 0x2a5aa8, emissive: 0x2a5aa8, emissiveIntensity: 0.3 }), L.cx - 5, T + 2.6, L.cz - 4, [0, 0.5, 0.25]);
    add(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), metal, L.cx - 5, T + 1.2, L.cz - 4);
    this.spin.push({ m: sign, ax: 'z', sp: 0.05 });
    // frozen moment: an explosion stopped mid-blast, debris hanging in the air,
    // and two time-ghosts of a fight from a timeline that did not make it
    const F = I.frozen;
    const fire = new THREE.Group();
    const fireMats = [0xffb040, 0xff6a1a, 0xfff0c0].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }));
    const R = rng(7);
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(R.range(0.4, 1.4), 0), fireMats[i % 3]);
      const a = R() * Math.PI * 2, e = R.range(-0.2, 1.2), r = R.range(0.5, 3.4);
      s.position.set(Math.cos(a) * r * Math.cos(e), 2.4 + Math.sin(e) * r, Math.sin(a) * r * Math.cos(e));
      fire.add(s);
    }
    for (let i = 0; i < 14; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(R.range(0.3, 0.9), R.range(0.3, 0.9), R.range(0.3, 0.9)), metal);
      const a = R() * Math.PI * 2, r = R.range(3.5, 7);
      d.position.set(Math.cos(a) * r, R.range(1, 6), Math.sin(a) * r);
      d.rotation.set(R() * 3, R() * 3, R() * 3);
      fire.add(d);
    }
    fire.position.set(F.cx + 7, T, F.cz + 5);
    grp.add(fire);
    this.frozenFire = fire;
    // a frozen car mid-flip (with a memory shard on its roof)
    const car = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.9, 4), new THREE.MeshStandardMaterial({ color: 0x8a2a2a, roughness: 0.5, metalness: 0.4 }));
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 2), new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.3, metalness: 0.6 }));
    cab.position.y = 0.8;
    car.add(body, cab);
    car.position.set(F.cx - 7, T + 3.2, F.cz - 6);
    car.rotation.set(0.4, 0.3, 0.15);
    grp.add(car);
    this.g.col.add({ minX: F.cx - 8.2, maxX: F.cx - 5.8, minY: T + 2.6, maxY: T + 3.4, minZ: F.cz - 8, maxZ: F.cz - 4, fr: true });
    // stepping blocks up to the car
    for (const [dx, dz, h] of [[-3, -2, 1.1], [-5, -3, 2.2]]) {
      add(new THREE.BoxGeometry(1.6, h, 1.6), metal, F.cx + dx, T + h / 2, F.cz + dz);
      this.g.col.add({ minX: F.cx + dx - 0.8, maxX: F.cx + dx + 0.8, minY: T, maxY: T + h, minZ: F.cz + dz - 0.8, maxZ: F.cz + dz + 0.8, fr: true });
    }
    // time-ghosts: Colton and Isaiah from a lost timeline, looping their last second
    for (const [look, dx, dz, yaw, col] of [['colton', -2, 8, 0.6, 0x8fd0ff], ['isaiah', 1.5, 9.5, -2.2, 0xffc27a]]) {
      const r = new Rig(CHARACTER_LOOKS[look]);
      r.ghostify(col, 0.32);
      r.root.position.set(F.cx + dx, T, F.cz + dz);
      r.root.rotation.y = yaw;
      grp.add(r.root);
      this.ghosts.push({ rig: r, anim: look === 'colton' ? 'cross' : 'heavySwing', ph: Math.random() });
    }
    // burnt timeline: scorched wrecks and a melted signpost
    const B = I.burnt;
    const char = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 1, emissive: 0xff3a0a, emissiveIntensity: 0.25 });
    for (const [dx, dz, ry] of [[-7, 6, 0.3], [6, -7, 1.2], [8, 7, -0.4]]) {
      add(new THREE.BoxGeometry(2, 1.1, 4), char, B.cx + dx, T + 0.55, B.cz + dz, [0, ry, 0]);
      this.g.col.add({ minX: B.cx + dx - 1.6, maxX: B.cx + dx + 1.6, minY: T, maxY: T + 1.1, minZ: B.cz + dz - 1.6, maxZ: B.cz + dz + 1.6, fr: true });
    }
    this.embers = [W(-40, T, 44), W(-47, T, 50), W(-34, T, 37)];
    // hollow timeline: everyone is still here, and nobody is home
    const H = I.hollow;
    for (let i = 0; i < 6; i++) {
      const r = new Rig(CHARACTER_LOOKS.hollowCitizen);
      const a = (i / 6) * Math.PI * 2 + 0.3;
      r.root.position.set(H.cx + Math.cos(a) * 9, T, H.cz + Math.sin(a) * 8);
      r.root.rotation.y = a + Math.PI / 2 + (i % 2 ? 0.4 : -0.3);
      r.pose(P.relaxed(i), 100); r.update(0.016);
      grp.add(r.root);
      this.ghosts.push({ rig: r, still: true });
    }
    // rift island: standing portal rings that never close
    const S = I.rift;
    this.riftRings = [];
    for (const [dx, dz, ry] of [[-8, 8, 0.4], [8, 7, -0.6], [8, -8, 2.2]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.12, 8, 30), new THREE.MeshBasicMaterial({ color: 0xd04cff }));
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.4, 24), new THREE.MeshBasicMaterial({ color: 0x5a1a8a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      const gp = new THREE.Group(); gp.add(ring, disc);
      gp.position.set(S.cx + dx, T + 1.9, S.cz + dz); gp.rotation.y = ry;
      grp.add(gp);
      this.riftRings.push(gp);
    }
    // a ledge above one ring holds a memory shard (reach it with a double jump or a portal)
    add(new THREE.BoxGeometry(2.4, 0.5, 2.4), metal, S.cx + 8, T + 3.75, S.cz + 6);
    this.g.col.add({ minX: S.cx + 6.8, maxX: S.cx + 9.2, minY: T + 3.5, maxY: T + 4, minZ: S.cz + 4.8, maxZ: S.cz + 7.2, fr: true });
    add(new THREE.BoxGeometry(1.6, 2, 1.6), metal, S.cx + 4.5, T + 1, S.cz + 4);
    this.g.col.add({ minX: S.cx + 3.7, maxX: S.cx + 5.3, minY: T, maxY: T + 2, minZ: S.cz + 3.2, maxZ: S.cz + 4.8, fr: true });
    // the Zero Point: a broken clock face hanging over the arena, and four pillars
    const Z = I.zero;
    const clock = new THREE.Group();
    const face = new THREE.Mesh(new THREE.RingGeometry(9, 10, 48, 1, 0, Math.PI * 1.7), new THREE.MeshBasicMaterial({ color: 0x6ad8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
    const handA = new THREE.Mesh(new THREE.BoxGeometry(0.4, 8, 0.2), new THREE.MeshBasicMaterial({ color: 0xbff4ff }));
    handA.geometry.translate(0, 4, 0);
    const handB = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.5, 0.2), new THREE.MeshBasicMaterial({ color: 0xff4f8a }));
    handB.geometry.translate(0, 2.75, 0);
    clock.add(face, handA, handB);
    clock.position.set(Z.cx, T + 26, Z.cz - 30);
    grp.add(clock);
    this.clock = { g: clock, a: handA, b: handB };
    const pil = new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: 0.4, metalness: 0.6, emissive: 0x6ad8ff, emissiveIntensity: 0.15 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      add(new THREE.BoxGeometry(1.6, 7, 1.6), pil, Z.cx + sx * 19, T + 3.5, Z.cz + sz * 19);
      this.g.col.add({ minX: Z.cx + sx * 19 - 0.8, maxX: Z.cx + sx * 19 + 0.8, minY: T, maxY: T + 7, minZ: Z.cz + sz * 19 - 0.8, maxZ: Z.cz + sz * 19 + 0.8, fr: true });
    }
    // the quiet island: one bench, two cups, nobody fighting
    const Q = I.quiet;
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.8 });
    const qy = Q.y;
    add(new THREE.BoxGeometry(2.4, 0.12, 0.6), wood, Q.cx, qy + 0.5, Q.cz);
    add(new THREE.BoxGeometry(2.4, 0.5, 0.1), wood, Q.cx, qy + 0.85, Q.cz - 0.3);
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.1, 0.5, 0.5), metal, Q.cx + sx * 1.1, qy + 0.25, Q.cz);
    for (const sx of [-0.4, 0.5]) add(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xf0f0f0 }), Q.cx + sx, qy + 0.63, Q.cz + 0.1);
    const tree = add(new THREE.ConeGeometry(1.3, 3.2, 7), new THREE.MeshStandardMaterial({ color: 0x2a6a2a, roughness: 0.9 }), Q.cx + 2.8, qy + 2.4, Q.cz - 2.6);
    add(new THREE.CylinderGeometry(0.18, 0.22, 1, 6), wood, Q.cx + 2.8, qy + 0.5, Q.cz - 2.6);
    tree.castShadow = true;
    // rift springs
    this.springs = SPRINGS.map((s) => {
      const isl = Object.values(I).find((x) => Math.abs(x.cx - (FR.x + s.x)) <= x.w / 2 && Math.abs(x.cz - (FR.z + s.z)) <= x.d / 2);
      const y = isl?.y ?? T;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.25, 20), new THREE.MeshStandardMaterial({ color: 0x1a1a24, emissive: 0x6ad8ff, emissiveIntensity: 1.4 }));
      pad.position.set(FR.x + s.x, y + 0.12, FR.z + s.z);
      grp.add(pad);
      return { pos: V(FR.x + s.x, y, FR.z + s.z), to: V(FR.x + s.to[0], T, FR.z + s.to[1]), pad, cd: 0 };
    });
  }

  buildLocks() {
    for (const Lk of LOCKS) {
      const isl = this.islands[Lk.island];
      const p = W(Lk.x, isl.y, Lk.z);
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.5, metalness: 0.6 }));
      base.position.y = 0.25;
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.85 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 8, 40), ringMat);
      ring.position.y = 2.6;
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), ringMat);
      hand.geometry.translate(0, 0.45, 0);
      hand.position.y = 2.6;
      const zone = new THREE.Mesh(new THREE.RingGeometry(4.6, 5, 64), new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      zone.rotation.x = -Math.PI / 2; zone.position.y = 0.05;
      const fill = new THREE.Mesh(new THREE.CircleGeometry(4.6, 64, 0, 0.001), new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
      fill.rotation.x = -Math.PI / 2; fill.position.y = 0.06;
      grp.add(base, ring, hand, zone, fill);
      grp.position.copy(p);
      this.group.add(grp);
      this.g.col.add({ minX: p.x - 1.2, maxX: p.x + 1.2, minY: p.y, maxY: p.y + 0.5, minZ: p.z - 1.2, maxZ: p.z + 1.2, fr: true });
      this.locks[Lk.id] = { ...Lk, pos: p, r: 5, grp, ring, hand, zone, fill, ringMat, progress: 0, active: false, done: false };
    }
  }

  /** Distant debris orbiting the zone. */
  buildVoid() {
    const R = rng(303);
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const triGeo = new THREE.CircleGeometry(1, 3);
    const triMat = new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, fog: false });
    this.debris = [];
    for (let i = 0; i < 60; i++) {
      const tri = i % 4 === 0;
      const m = new THREE.Mesh(tri ? triGeo : geo, tri ? triMat : this.rockMat);
      const a = R() * Math.PI * 2, r = R.range(130, 260);
      m.scale.setScalar(tri ? R.range(3, 10) : R.range(3, 14));
      const y = R.range(-60, 90);
      m.position.set(FR.x + Math.cos(a) * r, y, FR.z + Math.sin(a) * r);
      m.userData = { a, r, y, sp: R.range(0.004, 0.02) * (R() < 0.5 ? -1 : 1), rot: R.range(0.05, 0.3) };
      this.group.add(m);
      this.debris.push(m);
    }
    // an upside-down slice of a city block drifting overhead: a timeline that fell
    const blk = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2a2e3a, roughness: 0.8, emissive: 0xffd080, emissiveIntensity: 0.05 });
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(6, R.range(8, 18), 6), wallMat); b.position.set(i * 7 - 10, -b.geometry.parameters.height / 2, R.range(-3, 3)); blk.add(b); }
    blk.position.set(FR.x - 60, FR.top + 70, FR.z - 110);
    blk.rotation.set(0.2, 0.5, Math.PI - 0.15);
    this.group.add(blk);
    this.fallenBlock = blk;
  }

  buildGates() {
    const g = this.g;
    const make = (col) => {
      const grp = new THREE.Group();
      const shards = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
      for (let i = 0; i < 12; i++) {
        const t = new THREE.Mesh(new THREE.CircleGeometry(0.5 + (i % 3) * 0.2, 3), shards);
        const a = (i / 12) * Math.PI * 2;
        t.position.set(Math.cos(a) * 2.2, 2.6 + Math.sin(a) * 2.6, 0);
        t.rotation.z = a;
        grp.add(t);
      }
      const disc = new THREE.Mesh(new THREE.CircleGeometry(2, 32), new THREE.MeshBasicMaterial({ color: 0x14052a, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      disc.scale.set(1, 1.25, 1); disc.position.y = 2.6;
      const swirl = new THREE.Mesh(new THREE.RingGeometry(0.4, 1.9, 5, 1), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      swirl.scale.set(1, 1.25, 1); swirl.position.set(0, 2.6, 0.02);
      grp.add(disc, swirl);
      grp.userData.swirl = swirl;
      return grp;
    };
    this.cityGate = make(0xb04cff);
    this.cityGate.position.copy(GATE_CITY);
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.frGate = make(0x6ad8ff);
    this.frGate.position.copy(W(0, FR.top, 82));
    this.group.add(this.frGate);
  }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'riftGateCity', kind: 'terminal', pos: GATE_CITY.clone(), radius: 3, repeat: true, prompt: 'Step through the rift gate',
      active: () => !!g.unlocks.fractured && !this.inside && !g.lab.inside && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('fractured') });
    s.add({ id: 'riftGateFr', kind: 'terminal', pos: W(0, FR.top, 81), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    const Q = this.islands.quiet;
    s.add({ id: 'quiet', kind: 'secret', pos: V(Q.cx, Q.y, Q.cz + 0.6), radius: 2.2, prompt: 'Sit on the bench', active: () => this.inside });
    MEMORIES.forEach(([x, y, z], i) => {
      const m = new THREE.Group();
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: 0xbff4ff }));
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 6, 20), new THREE.MeshBasicMaterial({ color: 0x6ad8ff }));
      m.add(core, halo);
      const isl = this.islandAt(FR.x + x, FR.z + z);
      const base = (isl?.y ?? FR.top);
      m.position.set(FR.x + x, base + y, FR.z + z);
      s.add({ id: 'mem' + i, kind: 'memory', pos: m.position.clone(), radius: 1.5, auto: true, mesh: m, bob: true, onUse: () => this.collectMemory(i) });
    });
  }

  // ---------------------------------------------------------------- queries
  islandAt(x, z, pad = 0) {
    for (const I of Object.values(this.islands)) if (Math.abs(x - I.cx) <= I.w / 2 + pad && Math.abs(z - I.cz) <= I.d / 2 + pad) return I;
    return null;
  }
  island(id) { return this.islands[id]; }
  centre(id) { const I = this.islands[id]; return V(I.cx, I.y, I.cz); }
  /** A random standing spot on an island, near `near` if given. */
  spotOn(id, near = null, rMin = 0, rMax = 99) {
    const I = this.islands[id];
    for (let k = 0; k < 40; k++) {
      const x = I.cx + rand(-1, 1) * (I.w / 2 - 2.5), z = I.cz + rand(-1, 1) * (I.d / 2 - 2.5);
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      const y = this.g.col.groundHeight(x, z, I.y + 0.5, 0.5);
      if (Math.abs(y - I.y) < 0.05) return V(x, y, z);
    }
    return V(I.cx, I.y, I.cz);
  }
  /** Arena cylinder inscribed in an island (keeps fights from falling off). */
  /** The cylinder that keeps everything inside the zone. */
  zoneBound() { return { x: FR.x, z: FR.z, r: 125 }; }
  arena(id, inset = 1) { const I = this.islands[id]; return { x: I.cx, z: I.cz, r: Math.min(I.w, I.d) / 2 - inset }; }

  // ---------------------------------------------------------------- bridges + locks
  setBridge(id, on, { quiet = false } = {}) {
    const b = this.bridges[id];
    if (!b || b.on === on) return;
    b.on = on;
    if (!on) { b.mesh.visible = false; b.box.disabled = true; return; }
    b.t = 0;
    if (quiet) return;
    const g = this.g;
    const c = b.mesh.position.clone();
    g.fx.burst(c, 40, 0x6ad8ff, { speed: 8, size: 0.4, tri: true });
    g.fx.flash(c, 0x6ad8ff, 0.5, 6, 0.4);
    g.audio.play('portalOpen', { at: c, pitch: 1.3, vol: 0.6 });
  }
  activateLock(id, on = true) { const L = this.locks[id]; if (L && !L.done) { L.active = on; if (!on) L.progress = 0; } }
  completeLock(id, { quiet = false } = {}) {
    const L = this.locks[id];
    if (!L) return;
    L.done = true; L.active = false; L.progress = 1;
    L.ringMat.color.set(0xbff4ff);
    L.zone.visible = false; L.fill.visible = false;
    if (quiet) return;
    const g = this.g;
    g.fx.ring(L.pos.clone().setY(L.pos.y + 0.2), 0x6ad8ff, 1, 22, 1.2);
    g.fx.flash(L.pos.clone().setY(L.pos.y + 2.6), 0xbff4ff, 1, 10, 0.6);
    g.audio.play('fragment'); g.audio.play('portalEnter', { pitch: 0.7 });
    g.glitch(0.6);
  }

  collectMemory(i) {
    const g = this.g;
    g.audio.play('pickup', { pitch: 1.4 });
    const n = MEMORIES.filter((_, k) => g.secrets.found.has('mem' + k)).length;
    g.popup(`Memory Shard ${n}/${MEMORIES.length}`, 'perfect');
    g.profile.stat('memoryShards');
    if (g.shardsOn) g.upgrades.add(10, 'Memory Shard');
    if (n >= MEMORIES.length) { g.unlock('memories'); g.talk([['colton', 'That\'s all of them. Every one is a second from a world that\'s gone.']]); }
  }
  get memoriesFound() { return MEMORIES.filter((_, k) => this.g.secrets.found.has('mem' + k)).length; }

  // ---------------------------------------------------------------- zone switching
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.glitch(0.8);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.1 : 0.7 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'fractured';
    if (inside && g.forgotten?.inside) g.forgotten.setZone('city');
    if (inside && g.temple?.inside) g.temple.setZone('city');
    if (inside && g.spored?.inside) g.spored.setZone('city');
    if (inside && g.shorts?.inside) g.shorts.setZone('city');
    if (inside && g.afterlife?.inside) g.afterlife.setZone('city');
    if (inside && g.convergence?.inside) g.convergence.setZone('city');
    if (inside && g.lostsave?.inside) g.lostsave.setZone('city');
    if (inside && g.ascent?.inside) g.ascent.setZone('city');
    if (inside && g.zeropoint?.inside) g.zeropoint.setZone('city');
    this.zone = to;
    this.group.visible = inside;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.ground.visible = !inside;
    g.barrier.visible = !inside;
    g.atmo.riftTarget = inside ? 1 : 0;
    if (inside) g.atmo.rift = Math.max(g.atmo.rift, 0.6);
    g.atmo.voidGroup.visible = false;
    g.atmo.inFractured = inside;
    g.col.floor = inside ? -400 : 0;
    g.col.edgeGuard = inside;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (move) {
      const p = inside ? W(0, FR.top, 76) : GATE_CITY.clone().add(V(0, 0, 4));
      this.placeHeroes(p, inside ? Math.PI : 0);
    }
    if (inside) this.lastSafe = W(0, FR.top, 76);
    g.events.emit('zone', to);
  }

  placeHeroes(p, yaw) {
    const g = this.g, pl = g.player, c = g.companion;
    pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
    if (c.enabled) { c.pos.copy(p).add(V(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
    g.camera.yaw = yaw; g.camera.snap();
  }

  /** Fall recovery: heroes come back to solid ground a little hurt, enemies are gone. */
  updateFalls() {
    const g = this.g;
    for (const a of g.actors) {
      if (!a.alive || a.pos.y > KILL_Y) continue;
      if (a === g.player) {
        const p = this.lastSafe.clone();
        a.pos.copy(p); a.vel.set(0, 0, 0); a.iframes = 1.2;
        if (a.action?.kind !== 'transform') a.action = null;
        a.setState('idle');
        a.hp = Math.max(1, a.hp - Math.round(a.maxHp * 0.1));
        g.camera.snap();
        g.glitch(0.8); g.audio.play('portalEnter', { pitch: 1.3 });
        g.popup('Fell into the void — pulled back', 'warn');
        g.events.emit('fell');
      } else if (a === g.companion) {
        a.warpTo?.(g.player);
        a.pos.y = Math.max(a.pos.y, g.player.pos.y);
      } else if (a.isBoss || a.isElite) {
        const isl = this.islandAt(a.pos.x, a.pos.z, 30) || this.islands.zero;
        const p = this.spotOn(isl.id);
        a.pos.copy(p); a.vel.set(0, 0, 0);
      } else if (a.team === 'enemy') {
        a.hp = 0;
        g.fx.burst(a.center, 20, 0x6ad8ff, { speed: 6, tri: true });
        a.die?.({ dmg: 0, attacker: g.player });
        a.removeMe = true;
        g.profile.stat('voidKills');
        g.events.emit('voidKill', a);
      }
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, t = g.time;
    this.cityGate.visible = !!g.unlocks.fractured && !this.inside && !g.temple?.inside && !g.forgotten?.inside && !g.spored?.inside && !g.shorts?.inside && !g.afterlife?.inside && !g.convergence?.inside && !g.lostsave?.inside && !g.ascent?.inside && !g.zeropoint?.inside;
    if (this.cityGate.visible) { this.cityGate.userData.swirl.rotation.z -= dt * 1.5; if (Math.random() < dt * 6) g.fx.aura(GATE_CITY, 1.8, 0xb04cff, 1, { h: 5, rise: 1 }); }
    if (!this.inside) return;
    const pl = g.player;
    this.updateFalls();
    if (pl.alive && pl.grounded) {
      const I = this.islandAt(pl.pos.x, pl.pos.z);
      if (I && Math.abs(pl.pos.y - I.y) < 0.3 && Math.abs(pl.pos.x - I.cx) < I.w / 2 - 1 && Math.abs(pl.pos.z - I.cz) < I.d / 2 - 1) this.lastSafe.copy(pl.pos);
    }
    // the companion cannot jump gaps: it catches up through a small rift
    const c = g.companion;
    if (c.enabled && c.alive && !c.downed && !c.scripted && pl.alive) {
      const a = this.islandAt(c.pos.x, c.pos.z), b = this.islandAt(pl.pos.x, pl.pos.z);
      const far = Math.hypot(c.pos.x - pl.pos.x, c.pos.z - pl.pos.z) > 9;
      this.strandT = a !== b && b && pl.grounded && far ? (this.strandT || 0) + dt : 0;
      if (this.strandT > 1.6) { this.strandT = 0; c.warpTo?.(pl); }
    }
    // phasing bridges: solid 3.4 s, flicker 0.8 s, gone 1.2 s
    for (const b of Object.values(this.bridges)) {
      if (!b.on) continue;
      b.mesh.visible = true;
      if (!b.phase) { b.box.disabled = false; continue; }
      b.t = (b.t + dt) % 5.4;
      const solid = b.t < 4.2;
      b.box.disabled = !solid;
      b.mat.opacity = b.t < 3.4 ? 0.75 : solid ? (Math.sin(t * 40) > 0 ? 0.6 : 0.15) : 0.06;
      b.mat.emissiveIntensity = solid ? 1.2 : 0.2;
      if (solid !== b.solid) { b.solid = solid; if (solid) g.audio.play('blip', { at: b.mesh.position, pitch: 1.6, vol: 0.3 }); }
    }
    // Timeline Locks: stand in the circle (either hero) to rewind the island into place
    for (const L of Object.values(this.locks)) {
      L.ring.rotation.y += dt * (L.active ? 2.4 : 0.4);
      L.hand.rotation.z -= dt * (L.active ? 6 : 0.6) * (L.done ? 0.2 : 1);
      L.zone.visible = L.active; L.fill.visible = L.active;
      if (!L.active || L.done) continue;
      const inside = [g.player, g.companion].some((h) => h?.alive && h.rig?.root.visible && Math.hypot(h.pos.x - L.pos.x, h.pos.z - L.pos.z) < L.r && Math.abs(h.pos.y - L.pos.y) < 3);
      const contested = g.actors.some((e) => e.team === 'enemy' && e.alive && !e.isAnchor && Math.hypot(e.pos.x - L.pos.x, e.pos.z - L.pos.z) < L.r);
      const rate = inside ? (contested ? 0.35 : 1) : -0.25;
      L.progress = Math.min(1, Math.max(0, L.progress + (dt / (L.dur || 20)) * rate));
      L.inside = inside; L.contested = contested;
      if (Math.abs(L.progress - (L.drawn ?? -1)) > 0.01) {
        L.drawn = L.progress;
        L.fill.geometry.dispose();
        L.fill.geometry = new THREE.CircleGeometry(4.6, 48, Math.PI / 2, Math.PI * 2 * Math.max(0.001, L.progress));
      }
      if (inside && Math.random() < dt * 10) g.fx.aura(L.pos, 4.4, 0x6ad8ff, 1, { h: 3, rise: 2 });
      if (L.progress >= 1) { this.completeLock(L.id); g.mission?.event('lockDone', L.id); g.events.emit('lockDone', L.id); }
    }
    // rift springs
    for (const s of this.springs) {
      s.cd -= dt;
      s.pad.material.emissiveIntensity = 1 + Math.sin(t * 6) * 0.5;
      if (s.cd <= 0 && pl.alive && pl.grounded && Math.hypot(pl.pos.x - s.pos.x, pl.pos.z - s.pos.z) < 1.3 && Math.abs(pl.pos.y - s.pos.y) < 0.6) {
        s.cd = 1;
        const to = V(s.to.x - s.pos.x, 0, s.to.z - s.pos.z).normalize();
        pl.vel.set(to.x * 9, 21, to.z * 9); pl.grounded = false; pl.jumps = 1;
        g.fx.ring(s.pos.clone().setY(s.pos.y + 0.2), 0x6ad8ff, 0.5, 4, 0.5);
        g.audio.play('portalOpen', { at: s.pos, pitch: 1.8, vol: 0.5 });
      }
    }
    // set pieces
    this.frozenFire.rotation.y += dt * 0.03;
    const breathe = 1 + Math.sin(t * 0.7) * 0.03;
    this.frozenFire.scale.setScalar(breathe);
    for (const gh of this.ghosts) {
      if (gh.still) continue;
      gh.ph = (gh.ph + dt * 0.35) % 1;
      gh.rig.pose(sampleAnim(ANIMS[gh.anim], gh.ph), 30);
      gh.rig.update(dt);
      gh.rig.ghostMat.opacity = 0.18 + 0.16 * Math.abs(Math.sin(t * 1.3 + gh.ph * 6));
    }
    for (const s of this.spin) s.m.rotation[s.ax] += dt * s.sp;
    for (const r of this.riftRings) { r.children[1].rotation.z += dt * 2; r.children[0].rotation.z -= dt * 0.5; }
    this.clock.a.rotation.z -= dt * 0.25; this.clock.b.rotation.z += dt * 0.9;
    this.clock.g.rotation.y = Math.sin(t * 0.1) * 0.2;
    for (const d of this.debris) {
      const u = d.userData, a = u.a + t * u.sp;
      d.position.set(FR.x + Math.cos(a) * u.r, u.y + Math.sin(t * 0.3 + u.a * 3) * 3, FR.z + Math.sin(a) * u.r);
      d.rotation.x += dt * u.rot; d.rotation.y += dt * u.rot * 0.7;
    }
    this.fallenBlock.rotation.y += dt * 0.01;
    if (Math.random() < dt * 5) g.fx.aura(this.embers[Math.floor(Math.random() * this.embers.length)], 6, Math.random() < 0.6 ? 0xff6a1a : 0xffb040, 1, { h: 1, rise: 2.5 });
  }

  // ---------------------------------------------------------------- save
  resetState() {
    for (const b of Object.values(this.bridges)) { b.on = false; b.mesh.visible = false; b.box.disabled = true; b.t = 0; }
    for (const L of Object.values(this.locks)) { L.done = false; L.active = false; L.progress = 0; L.ringMat.color.set(0x6ad8ff); }
    for (const B of BRIDGES) if (B.start) this.setBridge(B.id, true, { quiet: true });
    this.locked = false;
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Restore everything the story would have restored (free roam after Chapter 3). */
  restoreAll() {
    for (const id of Object.keys(this.bridges)) this.setBridge(id, true, { quiet: true });
    for (const id of Object.keys(this.locks)) this.completeLock(id, { quiet: true });
  }
  serialize() {
    return { zone: this.zone, bridges: Object.values(this.bridges).filter((b) => b.on).map((b) => b.id), locks: Object.values(this.locks).filter((l) => l.done).map((l) => l.id) };
  }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    for (const id of d.bridges || []) this.setBridge(id, true, { quiet: true });
    for (const id of d.locks || []) this.completeLock(id, { quiet: true });
  }
}

export { KILL_Y, W as frPos };
