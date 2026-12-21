import * as THREE from 'three';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';
import { makeHandMesh } from '../entities/temple-enemies.js';
import { rng, rand } from '../core/util.js';

/**
 * The Ancient Temple (Chapter 5): the original resting place of the Devil's
 * Hand, an original location in this non-canon continuity. A pocket zone built
 * far to the north of the district, like the other two. From south to north:
 *   the Sun Court (Brady's camp, the gate home) → the Hall of Glyphs (dark: a
 *   flashlight beam reveals hidden glyphs that open the Glyph Door, and hidden
 *   doors to side chambers) → the Mirror Gallery (turn mirrors to carry a beam
 *   of sunlight to the Sun Seal) → the Guardian Court (stone guardians wake) →
 *   the Sanctum of the Hand (the altar and the boss arena).
 * Four hidden chambers and six Temple Relics reward looking closely.
 */
export const TP = { x: 0, z: -420, top: 16 };
const KILL_Y = TP.top - 10;
export const GATE_CITY_TP = new THREE.Vector3(-48, 0, -48);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(TP.x + x, y, TP.z + z);
const T = TP.top;

export const ROOMS = [
  { id: 'court', name: 'The Sun Court', x0: -22, x1: 22, z0: 62, z1: 104 },
  { id: 'hall', name: 'The Hall of Glyphs', x0: -18, x1: 18, z0: 22, z1: 61, dark: true },
  { id: 'c1', name: 'A Hidden Chamber', x0: -30, x1: -19, z0: 30, z1: 44, dark: true, small: true },
  { id: 'c2', name: 'A Hidden Chamber', x0: 19, x1: 30, z0: 40, z1: 54, dark: true, small: true },
  { id: 'gallery', name: 'The Mirror Gallery', x0: -26, x1: 26, z0: -22, z1: 21 },
  { id: 'c3', name: 'A Hidden Chamber', x0: 27, x1: 36, z0: -6, z1: 6, dark: true, small: true },
  { id: 'guard', name: 'The Guardian Court', x0: -30, x1: 30, z0: -62, z1: -23 },
  { id: 'c4', name: 'A Hidden Chamber', x0: -40, x1: -31, z0: -48, z1: -38, dark: true, small: true },
  { id: 'sanctum', name: 'The Sanctum of the Hand', x0: -28, x1: 28, z0: -118, z1: -63 },
];
// walls: relative x0 x1 z0 z1 (height 8). Gaps are doors and hidden doors (below).
const WALLS = [
  [-23, 23, 104, 105], [-23, -22, 61, 104], [22, 23, 61, 104], [-23, -4, 61, 62], [4, 23, 61, 62],
  [-19, -18, 22, 34], [-19, -18, 40, 61], [18, 19, 22, 44], [18, 19, 50, 61],
  [-31, -30, 29, 45], [-31, -19, 29, 30], [-31, -19, 44, 45],
  [30, 31, 39, 55], [19, 31, 39, 40], [19, 31, 54, 55],
  [-27, -4, 21, 22], [4, 27, 21, 22],
  [-27, -26, -22, 21], [26, 27, -22, -3], [26, 27, 3, 21],
  [36, 37, -7, 7], [27, 37, -7, -6], [27, 37, 6, 7],
  [-31, -4, -23, -22], [4, 31, -23, -22],
  [-31, -30, -62, -46], [-31, -30, -40, -23], [30, 31, -62, -23],
  [-41, -40, -49, -37], [-41, -31, -49, -48], [-41, -31, -38, -37],
  [-31, -5, -63, -62], [5, 31, -63, -62],
  [-29, -28, -119, -63], [28, 29, -119, -63], [-29, 29, -119, -118],
];
const WALL_H = 8;
const DOORS = [
  { id: 'glyph', name: 'The Glyph Door', x0: -4, x1: 4, z0: 21, z1: 22, style: 'glyph' },
  { id: 'sun', name: 'The Sun Door', x0: -4, x1: 4, z0: -23, z1: -22, style: 'sun' },
  { id: 'court', name: 'The Sanctum Gate', x0: -5, x1: 5, z0: -63, z1: -62, style: 'gate' },
];
// hidden doors: a wall block with a hidden glyph on its room side (nx: which way the glyph faces)
const HIDDEN = [
  { id: 'h1', x0: -19, x1: -18, z0: 34, z1: 40, gx: -17.94, gz: 37, nx: 1, nz: 0, room: 'hall', chamber: 'c1' },
  { id: 'h2', x0: 18, x1: 19, z0: 44, z1: 50, gx: 17.94, gz: 47, nx: -1, nz: 0, room: 'hall', chamber: 'c2' },
  { id: 'h3', x0: 26, x1: 27, z0: -3, z1: 3, gx: 25.94, gz: 0, nx: -1, nz: 0, room: 'gallery', chamber: 'c3' },
  { id: 'h4', x0: -31, x1: -30, z0: -46, z1: -40, gx: -29.94, gz: -43, nx: 1, nz: 0, room: 'guard', chamber: 'c4' },
];
// the three Sun Glyphs that open the Glyph Door
const SUN_GLYPHS = [
  { id: 's1', gx: -17.94, gz: 52, nx: 1, nz: 0, room: 'hall' },
  { id: 's2', gx: 17.94, gz: 30, nx: -1, nz: 0, room: 'hall' },
  { id: 's3', gx: 12, gz: 60.94, nx: 0, nz: -1, room: 'hall' },
];
// Mirror Gallery: sunlight enters through a slit in the west wall and travels east.
// Directions: 0 north (−z), 1 east (+x), 2 south (+z), 3 west (−x).
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const BEAM_SRC = { x: -25.6, z: 8, dir: 1 };
const MIRRORS = [{ x: -8, z: 8, dir: 1 }, { x: -8, z: -10, dir: 2 }, { x: 10, z: -10, dir: 3 }, { x: 10, z: 8, dir: 2 }];
const SEAL = { x: 10, z: -21.6 };
const GALLERY = { x0: -25.6, x1: 25.6, z0: -21.6, z1: 20.6 };
// Temple Relics (collectible): relative x, height above the floor, z
const RELICS = [[-26, 1.1, 37], [26, 1.1, 47], [33, 1.1, 0], [-37, 1.1, -43], [16, 5.4, 70], [0, 1.1, -115]];
// stepping stones up to the relic on the broken column in the Sun Court
const STUMPS = [[12, 66, 1.4], [16, 66, 2.8], [16, 70, 4.2]];
const PILLARS = [[-10, 32], [10, 32], [-10, 50], [10, 50], [-14, -6], [14, 6]];
const STATUES = [[-20, -30, 0.6], [20, -30, -0.6], [-20, -54, 2.5], [20, -54, -2.5]];
// where people stand
const SPOTS = { camp: [-10, 82], fire: [-12, 78], hall: [-6, 56], gallery: [-18, 14], court: [-6, -27], sanctum: [-6, -70], altar: [0, -106], arena: [0, -88] };
const BRADY_SPOTS = { camp: [-12, 80.5, 2.6, 'sit'], hall: [-5, 56, Math.PI, 'idle'], gallery: [-20, 15, 1.6, 'relaxed'], court: [-8, -25, Math.PI, 'idle'], sanctum: [-6, -70, Math.PI, 'idle'], altar: [0, -102.6, Math.PI, 'idle'] };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function wrapTex(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
function stoneTexture(seed, base = '#b8916a', alt = '#a8815c', line = '#6a4a30', bricks = true) {
  return canvasTex(128, 128, (x) => {
    const R = rng(seed);
    x.fillStyle = base; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) { x.fillStyle = R() < 0.5 ? alt : base; const s = 2 + R() * 6; x.fillRect(R() * 128, R() * 128, s, s); }
    x.strokeStyle = line; x.globalAlpha = 0.5; x.lineWidth = 2;
    if (bricks) {
      for (let r = 0; r < 4; r++) {
        x.beginPath(); x.moveTo(0, r * 32); x.lineTo(128, r * 32); x.stroke();
        for (let c = 0; c < 3; c++) { const bx = c * 48 + (r % 2) * 24; x.beginPath(); x.moveTo(bx, r * 32); x.lineTo(bx, r * 32 + 32); x.stroke(); }
      }
    } else {
      for (let k = 0; k <= 128; k += 64) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 128); x.moveTo(0, k); x.lineTo(128, k); x.stroke(); }
    }
  });
}
/** A sun glyph (or, for hidden doors, an open hand) carved in light. */
function glyphTexture(kind) {
  return canvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#ffd890'; c.fillStyle = '#ffd890'; c.lineWidth = 6; c.lineCap = 'round';
    if (kind === 'sun') {
      c.beginPath(); c.arc(64, 64, 22, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.moveTo(64 + Math.cos(a) * 32, 64 + Math.sin(a) * 32); c.lineTo(64 + Math.cos(a) * (i % 2 ? 44 : 54), 64 + Math.sin(a) * (i % 2 ? 44 : 54)); c.stroke(); }
      c.beginPath(); c.arc(64, 64, 7, 0, Math.PI * 2); c.fill();
    } else {
      // an open hand inside a doorway arch
      c.beginPath(); c.moveTo(24, 118); c.lineTo(24, 40); c.arc(64, 40, 40, Math.PI, 0); c.lineTo(104, 118); c.stroke();
      c.lineWidth = 5;
      c.beginPath(); c.moveTo(48, 100); c.lineTo(48, 70); c.lineTo(80, 70); c.lineTo(80, 100); c.closePath(); c.stroke();
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(50 + i * 9.5, 70); c.lineTo(50 + i * 9.5, 46 + Math.abs(i - 1.5) * 4); c.stroke(); }
      c.beginPath(); c.moveTo(48, 84); c.lineTo(36, 72); c.stroke();
    }
  });
}
function label(text, color = '#ffe0a8', scale = 1) {
  const tex = canvasTex(256, 48, (c, w, h) => {
    c.fillStyle = 'rgba(30,16,8,0.55)'; c.fillRect(0, 0, w, h);
    c.font = 'bold 22px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = color; c.fillText(text, w / 2, h / 2 + 1);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(3.2 * scale, 0.6 * scale, 1);
  return s;
}

export class Temple {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.doors = {};
    this.hidden = {};
    this.glyphs = {};
    this.mirrors = [];
    this.beamSegs = [];
    this.flames = [];
    this.decor = [];
    this.npcs = {};
    this.npcState = {};
    this.statues = [];
    this.lantern = false;
    this.lastSafe = W(0, T, 96);
    this.dark = 0;
    this.build();
    this.buildGates();
    this.addItems();
    this.resetState();
  }

  get inside() { return this.zone === 'temple'; }

  // ---------------------------------------------------------------- construction
  build() {
    const g = this.g, grp = this.group;
    // the mesa everything stands on
    const fx0 = -42, fx1 = 38, fz0 = -120, fz1 = 106;
    const fw = fx1 - fx0, fd = fz1 - fz0;
    const floorMat = new THREE.MeshStandardMaterial({ map: wrapTex(stoneTexture(501, '#c8a47a', '#bc9a70', '#7a5a3a', false), fw / 6, fd / 6), roughness: 0.95 });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x8a6448, roughness: 1, flatShading: true });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(fw, 6, fd), [sideMat, sideMat, floorMat, sideMat, sideMat, sideMat]);
    floor.position.set(TP.x + (fx0 + fx1) / 2, T - 3, TP.z + (fz0 + fz1) / 2);
    floor.receiveShadow = true;
    grp.add(floor);
    g.col.add({ minX: TP.x + fx0, maxX: TP.x + fx1, minY: T - 6, maxY: T, minZ: TP.z + fz0, maxZ: TP.z + fz1, tp: true });
    // walls
    const wallTex = stoneTexture(502);
    this.wallMats = [];
    const wallMat = (len) => {
      const m = new THREE.MeshStandardMaterial({ map: wrapTex(wallTex.clone(), Math.max(1, Math.round(len / 4)), 2), roughness: 0.9 });
      this.wallMats.push(m);
      return m;
    };
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd8b088, roughness: 0.85 });
    this.capMat = capMat;
    for (const [x0, x1, z0, z1] of WALLS) this.wall(x0, x1, z0, z1, WALL_H, wallMat(Math.max(x1 - x0, z1 - z0)), capMat);
    // doors
    const doorTex = stoneTexture(503, '#9a7656', '#8a6a4c', '#4a3020');
    for (const D of DOORS) {
      const w = D.x1 - D.x0, d = D.z1 - D.z0, h = 7;
      const mats = new THREE.MeshStandardMaterial({ map: wrapTex(doorTex.clone(), 2, 2), roughness: 0.8, emissive: D.style === 'sun' ? 0x3a2000 : 0x000000, emissiveIntensity: 0.6 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d + 0.2), mats);
      mesh.position.set(TP.x + (D.x0 + D.x1) / 2, T + h / 2, TP.z + (D.z0 + D.z1) / 2);
      mesh.castShadow = true;
      grp.add(mesh);
      // an emblem on both faces
      const emb = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: glyphTexture(D.style === 'gate' ? 'hand' : 'sun'), transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      emb.position.set(0, 0.6, 0);
      mesh.add(emb);
      const box = g.col.add({ minX: TP.x + D.x0, maxX: TP.x + D.x1, minY: T, maxY: T + h, minZ: TP.z + D.z0 - 0.1, maxZ: TP.z + D.z1 + 0.1, tp: true });
      this.doors[D.id] = { ...D, mesh, emb, box, h, open: false, k: 0 };
    }
    // hidden doors (a block of wall with a faint glyph)
    const hidMat = wallMat(6);
    for (const H of HIDDEN) {
      const w = H.x1 - H.x0, d = H.z1 - H.z0;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), hidMat);
      mesh.position.set(TP.x + (H.x0 + H.x1) / 2, T + WALL_H / 2, TP.z + (H.z0 + H.z1) / 2);
      mesh.castShadow = true; mesh.receiveShadow = true;
      grp.add(mesh);
      const box = g.col.add({ minX: TP.x + H.x0, maxX: TP.x + H.x1, minY: T, maxY: T + WALL_H, minZ: TP.z + H.z0, maxZ: TP.z + H.z1, tp: true });
      const gl = this.makeGlyph('hand', H);
      this.hidden[H.id] = { ...H, mesh, box, open: false, glyph: gl };
    }
    for (const S of SUN_GLYPHS) this.makeGlyph('sun', S);
    this.buildCourt();
    this.buildHall();
    this.buildGallery();
    this.buildGuardianCourt();
    this.buildSanctum();
    this.buildSky();
    this.buildLantern();
  }

  /** A wall box: mesh + collider. */
  wall(x0, x1, z0, z1, h, mat, capMat) {
    const w = x1 - x0, d = z1 - z0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(TP.x + (x0 + x1) / 2, T + h / 2, TP.z + (z0 + z1) / 2);
    m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
    if (capMat) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.4, d + 0.3), capMat);
      cap.position.set(m.position.x, T + h + 0.2, m.position.z);
      this.group.add(cap);
    }
    return this.g.col.add({ minX: TP.x + x0, maxX: TP.x + x1, minY: T, maxY: T + h + 0.4, minZ: TP.z + z0, maxZ: TP.z + z1, tp: true });
  }

  /** A glyph on a wall face. Hidden until a flashlight beam rests on it. */
  makeGlyph(kind, G) {
    const mat = new THREE.MeshBasicMaterial({ map: kind === 'sun' ? (this._sunTex ||= glyphTexture('sun')) : (this._handTex ||= glyphTexture('hand')), transparent: true, opacity: 0.04, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), mat);
    m.position.copy(W(G.gx, T + 2.2, G.gz));
    m.rotation.y = Math.atan2(G.nx, G.nz);
    this.group.add(m);
    const gl = { id: G.id, kind, mesh: m, mat, pos: m.position.clone(), n: V(G.nx, 0, G.nz), room: G.room, lit: 0, on: false };
    this.glyphs[G.id] = gl;
    return gl;
  }

  addTorch(x, z, y = 3.2, wallN = null) {
    const grp = this.group;
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.8 }));
    holder.position.copy(W(x, T + y, z));
    grp.add(holder);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
    flame.position.copy(W(x, T + y + 0.5, z));
    grp.add(flame);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.copy(flame.position);
    grp.add(glow);
    this.flames.push({ flame, glow, ph: Math.random() * 6 });
  }

  buildCourt() {
    const g = this.g, grp = this.group;
    const stone = new THREE.MeshStandardMaterial({ color: 0xc09a70, roughness: 0.9, flatShading: true });
    this.stoneMat = stone;
    const add = (geo, mat, x, y, z, rot) => { const m = new THREE.Mesh(geo, mat); m.position.copy(W(x, y, z)); if (rot) m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
    // broken columns around the court; three of them are climbable stumps
    for (const [x, z] of [[-18, 96], [18, 96], [-18, 76], [18, 82], [-6, 66], [6, 66]]) {
      const h = 2 + ((x * 7 + z) % 4 + 4) % 4 * 1.3;
      add(new THREE.CylinderGeometry(0.8, 0.9, h, 10), stone, x, T + h / 2, z);
      g.col.add({ minX: TP.x + x - 0.75, maxX: TP.x + x + 0.75, minY: T, maxY: T + h, minZ: TP.z + z - 0.75, maxZ: TP.z + z + 0.75, tp: true });
    }
    for (const [x, z, h] of STUMPS) {
      add(new THREE.CylinderGeometry(0.95, 1.05, h, 10), stone, x, T + h / 2, z);
      g.col.add({ minX: TP.x + x - 0.9, maxX: TP.x + x + 0.9, minY: T, maxY: T + h, minZ: TP.z + z - 0.9, maxZ: TP.z + z + 0.9, tp: true });
    }
    // a fallen column across the court
    add(new THREE.CylinderGeometry(0.8, 0.8, 9, 10), stone, 6, T + 0.8, 88, [0, 0, Math.PI / 2]);
    g.col.add({ minX: TP.x + 1.5, maxX: TP.x + 10.5, minY: T, maxY: T + 1.6, minZ: TP.z + 87.2, maxZ: TP.z + 88.8, tp: true });
    // Brady's camp: a tent, a fire, a backpack, a folding table with maps
    const canvas = new THREE.MeshStandardMaterial({ color: 0x5a6a3a, roughness: 0.95, side: THREE.DoubleSide });
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.4, 4, 1, true), canvas);
    tent.position.copy(W(-16, T + 1.2, 86)); tent.rotation.y = Math.PI / 4;
    grp.add(tent);
    g.col.add({ minX: TP.x - 17.6, maxX: TP.x - 14.4, minY: T, maxY: T + 2.2, minZ: TP.z + 84.4, maxZ: TP.z + 87.6, tp: true });
    const logs = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 1 });
    for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), logs, -12 + Math.cos(i * 1.6) * 0.3, T + 0.12, 78 + Math.sin(i * 1.6) * 0.3, [Math.PI / 2, i * 0.8, 0]);
    this.fire = W(-12, T + 0.3, 78);
    const fireFlame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 7), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
    fireFlame.position.copy(this.fire).setY(T + 0.55);
    grp.add(fireFlame);
    this.flames.push({ flame: fireFlame, glow: null, ph: 0, big: true });
    const pack = add(new THREE.BoxGeometry(0.6, 0.8, 0.4), new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.9 }), -14.5, T + 0.4, 80.5, [0, 0.4, 0]);
    pack.castShadow = true;
    const table = add(new THREE.BoxGeometry(1.6, 0.08, 0.9), new THREE.MeshStandardMaterial({ color: 0x7a5a3a }), -8, T + 0.85, 84);
    for (const sx of [-0.7, 0.7]) for (const sz of [-0.35, 0.35]) add(new THREE.BoxGeometry(0.06, 0.85, 0.06), table.material, -8 + sx, T + 0.42, 84 + sz);
    const map = add(new THREE.PlaneGeometry(1.2, 0.7), new THREE.MeshBasicMaterial({ map: canvasTex(64, 40, (c) => { c.fillStyle = '#e8d8b0'; c.fillRect(0, 0, 64, 40); c.strokeStyle = '#7a4a2a'; c.lineWidth = 1; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(Math.random() * 64, Math.random() * 40); c.lineTo(Math.random() * 64, Math.random() * 40); c.stroke(); } c.fillStyle = '#c03020'; c.beginPath(); c.arc(40, 14, 3, 0, 6.3); c.fill(); }) }), -8, T + 0.9, 84, [-Math.PI / 2, 0, 0.2]);
    map.castShadow = false;
    this.journalPos = W(-8, T, 84);
    this.addTorch(-4.6, 61.2 - 0.6, 3.2); this.addTorch(4.6, 61.2 - 0.6, 3.2);
  }

  buildHall() {
    const g = this.g, grp = this.group;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.copy(W(x, y, z)); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
    const pillarMat = new THREE.MeshStandardMaterial({ map: wrapTex(stoneTexture(504, '#a88460', '#987656', '#5a3a24'), 1, 3), roughness: 0.9 });
    for (const [x, z] of PILLARS.slice(0, 4)) {
      add(new THREE.BoxGeometry(1.6, WALL_H, 1.6), pillarMat, x, T + WALL_H / 2, z);
      g.col.add({ minX: TP.x + x - 0.8, maxX: TP.x + x + 0.8, minY: T, maxY: T + WALL_H, minZ: TP.z + z - 0.8, maxZ: TP.z + z + 0.8, tp: true });
    }
    // a carved frieze of hands along the top of the hall walls
    const friezeMat = new THREE.MeshBasicMaterial({ map: wrapTex(canvasTex(128, 32, (c) => { c.fillStyle = '#5a3a22'; c.fillRect(0, 0, 128, 32); c.strokeStyle = '#d8a870'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { const x = 16 + i * 32; c.strokeRect(x - 8, 10, 16, 14); for (let f = 0; f < 4; f++) { c.beginPath(); c.moveTo(x - 6 + f * 4, 10); c.lineTo(x - 6 + f * 4, 3); c.stroke(); } } }), 8, 1) });
    for (const [x, z, ry, len] of [[-17.9, 41.5, Math.PI / 2, 38], [17.9, 41.5, -Math.PI / 2, 38]]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.9), friezeMat);
      f.position.copy(W(x, T + 6.6, z)); f.rotation.y = ry;
      grp.add(f);
    }
    this.addTorch(-17.4, 26, 3.2); this.addTorch(17.4, 56, 3.2);
    for (const [x, z] of [[-26, 42], [26, 41.5], [34, 5], [-38, -39]]) this.addTorch(x, z, 2.6);
    // chambers: a carved inscription on each back wall
    this.inscriptions = [[-29.9, 37, 1, 0], [29.9, 47, -1, 0], [35.9, 0, -1, 0], [-39.9, -43, 1, 0]].map(([x, z, nx, nz]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), new THREE.MeshStandardMaterial({ map: canvasTex(96, 64, (c) => { c.fillStyle = '#6a4a30'; c.fillRect(0, 0, 96, 64); c.fillStyle = '#e8c890'; for (let r = 0; r < 5; r++) for (let k = 0; k < 9; k++) if (Math.random() < 0.8) c.fillRect(8 + k * 9, 8 + r * 11, 5, 6); }), roughness: 0.9, emissive: 0x2a1408, emissiveIntensity: 0.6 }));
      m.position.copy(W(x, T + 2, z)); m.rotation.y = Math.atan2(nx, nz);
      grp.add(m);
      return W(x + nx * 1.6, T, z + nz * 1.6);
    });
  }

  buildGallery() {
    const g = this.g, grp = this.group;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.copy(W(x, y, z)); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
    // the slit the sunlight comes through
    add(new THREE.BoxGeometry(0.3, 1.2, 1.4), new THREE.MeshBasicMaterial({ color: 0xffe8b0 }), -26.05, T + 1.4, BEAM_SRC.z);
    const pillarMat = new THREE.MeshStandardMaterial({ map: wrapTex(stoneTexture(505, '#b89068', '#a88060', '#6a4a30'), 1, 3), roughness: 0.9 });
    for (const [x, z] of PILLARS.slice(4)) {
      add(new THREE.BoxGeometry(1.4, WALL_H, 1.4), pillarMat, x, T + WALL_H / 2, z);
      g.col.add({ minX: TP.x + x - 0.7, maxX: TP.x + x + 0.7, minY: T, maxY: T + WALL_H, minZ: TP.z + z - 0.7, maxZ: TP.z + z + 0.7, tp: true });
    }
    // mirrors: a bronze plate on a pedestal, with an arrow of light showing where it sends the sun
    const bronze = new THREE.MeshStandardMaterial({ color: 0xd8a858, roughness: 0.2, metalness: 0.9, emissive: 0x3a2008, emissiveIntensity: 0.4 });
    const ped = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.9 });
    const arrowGeo = new THREE.ConeGeometry(0.22, 0.6, 3); arrowGeo.rotateX(Math.PI / 2); arrowGeo.translate(0, 0, 0.9);
    MIRRORS.forEach((M, i) => {
      const root = new THREE.Group();
      root.position.copy(W(M.x, T, M.z));
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.0, 8), ped); base.position.y = 0.5; base.castShadow = true;
      const pivot = new THREE.Group(); pivot.position.y = 1.4;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.08), bronze);
      const arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.85 }));
      pivot.add(plate, arrow);
      root.add(base, pivot);
      grp.add(root);
      g.col.add({ minX: TP.x + M.x - 0.5, maxX: TP.x + M.x + 0.5, minY: T, maxY: T + 1.0, minZ: TP.z + M.z - 0.5, maxZ: TP.z + M.z + 0.5, tp: true });
      this.mirrors.push({ i, x: M.x, z: M.z, dir: M.dir, root, pivot, plate, arrow, turnT: 0, yaw: 0 });
    });
    // the Sun Seal on the north wall
    const sealMat = new THREE.MeshBasicMaterial({ map: glyphTexture('sun'), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff });
    const seal = new THREE.Mesh(new THREE.CircleGeometry(1.4, 24), sealMat);
    seal.position.copy(W(SEAL.x, T + 1.4, -21.9));
    grp.add(seal);
    const sealRim = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.7, 24), new THREE.MeshStandardMaterial({ color: 0xc89a4a, metalness: 0.8, roughness: 0.3 }));
    sealRim.position.copy(seal.position).setZ(seal.position.z + 0.01);
    grp.add(sealRim);
    this.seal = { mesh: seal, mat: sealMat, charge: 0, lit: false, solved: false };
    // beam segments (pooled)
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending });
    this.beamMat = beamMat;
    for (let i = 0; i < 8; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), beamMat);
      b.visible = false;
      grp.add(b);
      this.beamSegs.push(b);
    }
    const lab = label('Turn the mirrors to carry the sun to the seal', '#ffe0a8', 1.3);
    lab.position.copy(W(-16, T + 4.6, 19.4));
    grp.add(lab);
    this.galleryLabel = lab;
  }

  buildGuardianCourt() {
    const grp = this.group;
    // sleeping guardians on plinths (the story wakes two of them)
    const plinth = new THREE.MeshStandardMaterial({ color: 0x9a7a5a, roughness: 0.9 });
    for (const [x, z, yaw] of STATUES) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 2.4), plinth);
      p.position.copy(W(x, T + 0.25, z)); p.receiveShadow = true;
      grp.add(p);
      this.g.col.add({ minX: TP.x + x - 1.2, maxX: TP.x + x + 1.2, minY: T, maxY: T + 0.5, minZ: TP.z + z - 1.2, maxZ: TP.z + z + 1.2, tp: true });
      const r = new Rig(CHARACTER_LOOKS.guardian);
      r.root.position.copy(W(x, T + 0.5, z)); r.root.rotation.y = yaw;
      r.pose(P.block(), 100); r.update(0.5);
      grp.add(r.root);
      this.statues.push({ rig: r, x, z, yaw, awake: false });
    }
    for (const [x, z] of [[-29.4, -30], [29.4, -30], [-29.4, -56], [29.4, -56]]) this.addTorch(x, z, 3);
  }

  buildSanctum() {
    const g = this.g, grp = this.group;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.copy(W(x, y, z)); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
    const A = SPOTS.arena;
    // a ring of pillars marks the arena (decor only: the fight is bounded by the circle)
    const pm = new THREE.MeshStandardMaterial({ color: 0xa07a58, roughness: 0.85, flatShading: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      if (Math.abs(Math.sin(a)) > 0.97 && Math.cos(a) < 0) continue;
      const x = A[0] + Math.sin(a) * 25.2, z = A[1] + Math.cos(a) * 25.2;
      if (z > -64 || z < -117 || Math.abs(x) > 27) continue;
      add(new THREE.CylinderGeometry(0.9, 1.1, 9, 8), pm, x, T + 4.5, z);
    }
    // the floor ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(22.6, 23.2, 64), new THREE.MeshBasicMaterial({ color: 0xc8501a, transparent: true, opacity: 0.45, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(W(A[0], T + 0.03, A[1]));
    grp.add(ring);
    this.arenaRing = ring;
    // the altar: a stepped dais
    const al = SPOTS.altar;
    const dais = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.8 });
    add(new THREE.BoxGeometry(7, 0.6, 5), dais, al[0], T + 0.3, al[1]);
    add(new THREE.BoxGeometry(4.6, 0.6, 3.2), dais, al[0], T + 0.9, al[1]);
    add(new THREE.BoxGeometry(1.6, 1.2, 1.6), new THREE.MeshStandardMaterial({ color: 0x5a2a1a, roughness: 0.6, emissive: 0x3a0804, emissiveIntensity: 0.6 }), al[0], T + 1.8, al[1]);
    g.col.add({ minX: TP.x + al[0] - 3.5, maxX: TP.x + al[0] + 3.5, minY: T, maxY: T + 0.6, minZ: TP.z + al[1] - 2.5, maxZ: TP.z + al[1] + 2.5, tp: true });
    g.col.add({ minX: TP.x + al[0] - 2.3, maxX: TP.x + al[0] + 2.3, minY: T, maxY: T + 1.2, minZ: TP.z + al[1] - 1.6, maxZ: TP.z + al[1] + 1.6, tp: true });
    g.col.add({ minX: TP.x + al[0] - 0.8, maxX: TP.x + al[0] + 0.8, minY: T, maxY: T + 2.4, minZ: TP.z + al[1] - 0.8, maxZ: TP.z + al[1] + 0.8, tp: true });
    // the Devil's Hand, hovering over the altar
    const hand = makeHandMesh(1.6);
    hand.rotation.x = -0.4;
    hand.position.copy(W(al[0], T + 3.6, al[1]));
    grp.add(hand);
    this.altarHand = hand;
    const chains = new THREE.MeshStandardMaterial({ color: 0x6a5a4a, metalness: 0.7, roughness: 0.5 });
    this.chains = [];
    for (const [cx, cz] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) {
      const len = Math.hypot(cx, cz, 2.4);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 5), chains);
      c.position.copy(W(al[0] + cx / 2, T + 2.4, al[1] + cz / 2));
      c.lookAt(W(al[0], T + 3.6, al[1]));
      c.rotateX(Math.PI / 2);
      grp.add(c);
      this.chains.push(c);
    }
    for (const [x, z] of [[-27.4, -70], [27.4, -70], [-27.4, -110], [27.4, -110]]) this.addTorch(x, z, 3.4);
  }

  buildSky() {
    const grp = this.group;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false,
      uniforms: { uTime: this.g.uniforms.uTime, uDark: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime, uDark; varying vec3 vP;
        void main(){
          vec3 d = normalize(vP);
          vec3 top = vec3(0.16, 0.14, 0.32), hor = vec3(0.98, 0.58, 0.30), bot = vec3(0.30, 0.16, 0.10);
          vec3 c = d.y > 0.0 ? mix(hor, top, pow(d.y, 0.55)) : mix(hor, bot, pow(-d.y, 0.4));
          // a low, huge sun in the west
          vec3 sd = normalize(vec3(-0.9, 0.12, -0.3));
          float s = max(0.0, dot(d, sd));
          c += vec3(1.0, 0.7, 0.4) * (pow(s, 700.0) * 2.0 + pow(s, 12.0) * 0.35);
          // faint stars overhead
          float st = fract(sin(dot(floor(d.xz * 220.0 + d.y * 13.0), vec2(12.9898, 78.233))) * 43758.5453);
          c += vec3(1.0) * step(0.997, st) * smoothstep(0.45, 0.9, d.y) * 0.6;
          c *= 1.0 - uDark * 0.25;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 20), mat);
    dome.position.set(TP.x, T, TP.z);
    dome.frustumCulled = false;
    grp.add(dome);
    this.skyMat = mat;
    // mesas and dunes on the horizon
    const R = rng(909);
    const mesa = new THREE.MeshStandardMaterial({ color: 0xa8603a, roughness: 1, flatShading: true });
    const dune = new THREE.MeshStandardMaterial({ color: 0xc8925a, roughness: 1, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + R() * 0.2, r = R.range(170, 240);
      const h = R.range(20, 60);
      const geo = i % 2 ? new THREE.CylinderGeometry(R.range(14, 26), R.range(26, 40), h, 7) : new THREE.ConeGeometry(R.range(30, 55), h * 0.5, 6);
      const m = new THREE.Mesh(geo, i % 2 ? mesa : dune);
      m.position.set(TP.x + Math.cos(a) * r, T - 30 + (i % 2 ? h / 2 : h * 0.25), TP.z + Math.sin(a) * r);
      grp.add(m);
    }
    // a desert floor far below the mesa
    const sand = new THREE.Mesh(new THREE.CircleGeometry(300, 32), dune);
    sand.rotation.x = -Math.PI / 2; sand.position.set(TP.x, T - 30, TP.z);
    grp.add(sand);
  }

  /** The flashlight beam (Brady's, borrowed): a cone that follows the camera's aim. */
  buildLantern() {
    const geo = new THREE.ConeGeometry(2.4, 14, 18, 1, true);
    geo.translate(0, -7, 0); geo.rotateX(-Math.PI / 2); // apex at the origin, opening along +z
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(geo, mat);
    cone.visible = false;
    cone.frustumCulled = false;
    this.g.scene.add(cone);
    this.cone = cone;
    this.coneMat = mat;
  }

  buildGates() {
    const g = this.g;
    const make = (glow = 0xffb060) => {
      const grp = new THREE.Group();
      const stone = new THREE.MeshStandardMaterial({ color: 0xb08a62, roughness: 0.85, flatShading: true });
      for (const sx of [-1.9, 1.9]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5, 0.8), stone); p.position.set(sx, 2.5, 0); p.castShadow = true; grp.add(p); }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5, 0.8, 1), stone); lintel.position.y = 5.3; lintel.castShadow = true; grp.add(lintel);
      const sunTex = glyphTexture('sun');
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(3, 4.6), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill.position.y = 2.4;
      const emb = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      emb.position.set(0, 5.3, 0.52);
      grp.add(fill, emb);
      grp.userData.fill = fill;
      return grp;
    };
    this.cityGate = make();
    this.cityGate.position.copy(GATE_CITY_TP);
    this.cityGate.rotation.y = Math.PI / 4;
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.tpGate = make(0x9ad0ff);
    this.tpGate.position.copy(W(0, T, 101));
    this.group.add(this.tpGate);
  }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'templeGateCity', kind: 'terminal', pos: GATE_CITY_TP.clone(), radius: 3, repeat: true, prompt: 'Step through the temple gate',
      active: () => !!g.unlocks.temple && !this.inside && !g.lab.inside && !g.fractured.inside && !g.forgotten.inside && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('temple') });
    s.add({ id: 'templeGateHome', kind: 'terminal', pos: W(0, T, 100), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    // mirrors: turn with G (an energy blast turns them too)
    this.mirrors.forEach((M, i) => {
      s.add({ id: 'mirror' + i, kind: 'terminal', pos: W(M.x, T, M.z), radius: 2.4, repeat: true, prompt: 'Turn the mirror',
        active: () => this.inside && !this.seal.solved, onUse: () => this.turnMirror(i) });
    });
    // inscriptions in the hidden chambers
    this.inscriptions.forEach((p, k) => {
      s.add({ id: 'inscription' + k, kind: 'terminal', pos: p, radius: 2.6, repeat: true, prompt: 'Read the inscription',
        active: () => this.inside && !g.director.active && this.hidden['h' + (k + 1)].open, onUse: () => this.readInscription(k) });
    });
    s.add({ id: 'journal', kind: 'secret', pos: this.journalPos.clone(), radius: 2.4, prompt: 'Read Brady\'s journal', active: () => this.inside });
    // Temple Relics
    const relicTex = canvasTex(32, 32, (c) => { c.fillStyle = '#3a1a0a'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#ffc860'; c.beginPath(); c.arc(16, 16, 9, 0, 6.3); c.fill(); c.fillStyle = '#3a1a0a'; c.beginPath(); c.arc(16, 16, 4, 0, 6.3); c.fill(); });
    RELICS.forEach(([x, y, z], i) => {
      const m = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), new THREE.MeshStandardMaterial({ map: relicTex, metalness: 0.7, roughness: 0.3, emissive: 0xffa040, emissiveIntensity: 0.4 }));
      disc.rotation.x = Math.PI / 2;
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 6), new THREE.MeshBasicMaterial({ color: 0xffc860, side: THREE.DoubleSide }));
      m.add(disc, halo);
      m.position.copy(W(x, T + y, z));
      s.add({ id: 'relic' + i, kind: 'memory', pos: m.position.clone(), radius: 1.5, auto: true, mesh: m, bob: true, active: () => this.inside, onUse: () => this.collectRelic(i) });
    });
  }

  // ---------------------------------------------------------------- characters
  ensureNpcs() {
    if (this.npcs.brady) return;
    const r = new Rig(CHARACTER_LOOKS.brady);
    r.root.visible = false;
    this.group.add(r.root);
    this.npcs.brady = { rig: r, pose: 'idle', ph: Math.random() * 6 };
  }
  /** Brady stands somewhere: 'camp' | 'hall' | 'gallery' | 'court' | 'sanctum' | 'hidden'. */
  placeNpc(id, where) {
    this.ensureNpcs();
    const n = this.npcs[id];
    this.npcState[id] = where;
    const s = BRADY_SPOTS[where];
    n.rig.root.visible = !!s;
    if (!s) return;
    n.rig.root.position.copy(W(s[0], T, s[1]));
    n.rig.root.rotation.y = s[2];
    n.pose = s[3];
    this.posePeople(0, true);
  }
  npcPos(id) { return this.npcs[id]?.rig.root.position.clone(); }
  /** Brady in Battle City (the chapter's opening scene only). */
  showCityBrady(pos, yaw) {
    if (!this.cityBrady) { this.cityBrady = new Rig(CHARACTER_LOOKS.brady); this.g.scene.add(this.cityBrady.root); }
    const r = this.cityBrady;
    r.root.visible = true;
    r.root.position.set(pos.x, this.g.col.groundHeight(pos.x, pos.z, 2, 0.4), pos.z);
    r.root.rotation.y = yaw;
    this.cityBradyPose = 'idle';
    r.pose(P.idle(0), 100); r.update(0.5);
    return r;
  }
  hideCityBrady() { if (this.cityBrady) this.cityBrady.root.visible = false; }

  // ---------------------------------------------------------------- queries
  roomAt(x, z, pad = 0) {
    const rx = x - TP.x, rz = z - TP.z;
    for (const R of ROOMS) if (rx >= R.x0 - pad && rx <= R.x1 + pad && rz >= R.z0 - pad && rz <= R.z1 + pad) return R;
    return null;
  }
  room(id) { return ROOMS.find((r) => r.id === id); }
  spot(name) { const s = SPOTS[name]; return W(s[0], T, s[1]); }
  door(id) { return this.doors[id]; }
  /** A random standing spot in a room, near `near` if given. */
  spotIn(id, near = null, rMin = 0, rMax = 99) {
    const R = this.room(id);
    for (let k = 0; k < 40; k++) {
      const x = TP.x + rand(R.x0 + 2, R.x1 - 2), z = TP.z + rand(R.z0 + 2, R.z1 - 2);
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      const y = this.g.col.groundHeight(x, z, T + 0.5, 0.6);
      if (Math.abs(y - T) < 0.05) return V(x, y, z);
    }
    return W((R.x0 + R.x1) / 2, T, (R.z0 + R.z1) / 2);
  }
  arena(inset = 0) { return { x: TP.x + SPOTS.arena[0], z: TP.z + SPOTS.arena[1], r: 23 - inset }; }
  zoneBound() { return { x: TP.x - 2, z: TP.z - 7, r: 124 }; }
  get relicsFound() { return RELICS.filter((_, k) => this.g.secrets.found.has('relic' + k)).length; }
  get chambersFound() { return Object.values(this.hidden).filter((h) => h.open).length; }
  get sunGlyphsLit() { return SUN_GLYPHS.filter((S) => this.glyphs[S.id].on).length; }

  // ---------------------------------------------------------------- glyphs + hidden doors
  revealGlyph(id, { quiet = false } = {}) {
    const G = this.glyphs[id];
    if (!G || G.on) return false;
    G.on = true; G.lit = 1;
    G.mat.opacity = 1;
    const g = this.g;
    if (this.hidden[id]) { this.openHidden(id, { quiet }); return true; }
    if (quiet) return true;
    g.fx.burst(G.pos, 24, 0xffd890, { speed: 5, size: 0.3 });
    g.fx.flash(G.pos, 0xffd890, 0.4, 2.4, 0.3);
    g.audio.play('triangle', { at: G.pos, pitch: 0.8 + this.sunGlyphsLit * 0.1 });
    g.popup(`Sun Glyph ${this.sunGlyphsLit}/3`, 'perfect');
    g.events.emit('glyph', id);
    g.mission?.event('glyph');
    if (this.sunGlyphsLit >= 3) this.openDoor('glyph');
    return true;
  }
  openHidden(id, { quiet = false } = {}) {
    const H = this.hidden[id];
    if (!H || H.open) return;
    H.open = true;
    H.box.disabled = true;
    H.glyph.on = true; H.glyph.mat.opacity = 1;
    if (quiet) { H.mesh.visible = false; H.glyph.mesh.visible = false; return; }
    const g = this.g;
    H.crumbleT = 0.9;
    const c = H.mesh.position.clone();
    g.fx.debrisBurst?.(c, 24, 0xb8916a, V(H.nx, 0.3, H.nz));
    g.fx.dust(c.clone().setY(T), 1.6, 0xb8916a);
    g.audio.play('crumble', { at: c, pitch: 0.8 });
    g.shake(0.25, c);
    g.popup('A hidden chamber opens', 'perfect');
    g.profile.stat('hiddenChambers');
    g.events.emit('hiddenRoom', id);
    g.mission?.event('hiddenRoom');
    if (this.chambersFound >= HIDDEN.length) g.unlock('chambers');
  }
  readInscription(k) {
    const g = this.g;
    this.read = this.read || new Set();
    this.read.add(k);
    g.talk(g.templeLines?.inscriptions?.[k] || []);
    g.audio.play('ui_click', { pitch: 0.8 });
    if (this.read.size >= HIDDEN.length) g.unlock('inscriptions');
  }
  collectRelic(i) {
    const g = this.g;
    g.audio.play('pickup', { pitch: 0.9 });
    const n = this.relicsFound;
    g.popup(`Temple Relic ${n}/${RELICS.length}`, 'perfect');
    g.profile.stat('relics');
    if (g.shardsOn) g.upgrades.add(12, 'Temple Relic');
    if (n >= RELICS.length) { g.unlock('relics'); g.talk([['colton', 'Six sun coins. Whoever built this place really liked the sun.']]); }
  }

  /** Flashlight: glyphs light up while the beam rests on them. */
  updateLantern(dt) {
    const g = this.g, pl = g.player, cam = g.engine.camera;
    const on = this.inside && this.lantern && pl.alive && !g.director.active;
    this.cone.visible = on;
    if (!on) return;
    const dir = cam.getWorldDirection(V(0, 0, 0));
    const hand = pl.rig?.handPos ? pl.rig.handPos('R') : pl.center;
    this.cone.position.copy(hand);
    this.cone.lookAt(hand.clone().add(dir));
    this.coneMat.opacity = 0.05 + this.dark * 0.07;
    const room = this.roomAt(pl.pos.x, pl.pos.z)?.id;
    const cp = cam.position;
    for (const G of Object.values(this.glyphs)) {
      if (G.on) continue;
      let hit = false;
      if (room === G.room) {
        const v = G.pos.clone().sub(cp);
        const d = v.length();
        if (d < 18 && v.dot(G.n) < 0) {
          v.divideScalar(d);
          const ang = Math.acos(Math.max(-1, Math.min(1, v.dot(dir))));
          hit = ang < 0.14 + 1.2 / d;
        }
      }
      G.lit = Math.max(0, Math.min(1, G.lit + (hit ? dt * 1.3 : -dt * 0.6)));
      G.mat.opacity = 0.04 + G.lit * 0.7 + (hit ? 0.06 * Math.sin(g.time * 20) : 0);
      if (G.lit >= 1) this.revealGlyph(G.id);
    }
  }

  // ---------------------------------------------------------------- doors
  openDoor(id, { quiet = false } = {}) {
    const D = this.doors[id];
    if (!D || D.open) return;
    D.open = true;
    D.box.disabled = true;
    if (quiet) { D.k = 1; this.syncDoor(D); return; }
    const g = this.g;
    g.audio.play('rumble', { at: D.mesh.position, vol: 0.8, dur: 2 });
    g.audio.play('crumble', { at: D.mesh.position, pitch: 0.6 });
    g.shake(0.3, D.mesh.position);
    g.popup(`${D.name} opens`, 'perfect');
    g.events.emit('doorOpen', id);
    g.mission?.event('door_' + id);
  }
  closeDoor(id) { const D = this.doors[id]; if (!D) return; D.open = false; D.box.disabled = false; D.k = 0; this.syncDoor(D); }
  syncDoor(D) { D.mesh.position.y = T + D.h / 2 - D.k * (D.h + 0.2); D.mesh.visible = D.k < 0.999; }

  // ---------------------------------------------------------------- the mirror puzzle
  turnMirror(i, { quiet = false } = {}) {
    const M = this.mirrors[i];
    if (!M || this.seal.solved) return;
    M.dir = (M.dir + 1) % 4;
    M.turnT = 0.35;
    if (!quiet) {
      this.g.audio.play('crumble', { at: M.root.position, pitch: 1.8, vol: 0.4 });
      this.g.events.emit('mirrorTurned', i);
      this.g.mission?.event('mirror');
    }
    this.traceBeam();
  }
  /** Follow the sunlight from the slit through the mirrors. Sets seal.lit. */
  traceBeam() {
    let x = BEAM_SRC.x, z = BEAM_SRC.z, d = BEAM_SRC.dir, from = -1;
    const pts = [[x, z]];
    let hitSeal = false;
    for (let n = 0; n < 7; n++) {
      const [dx, dz] = DIRS[d];
      let best = null, bestT = Infinity;
      this.mirrors.forEach((M, k) => {
        if (k === from) return;
        const t = dx ? (M.x - x) * dx : (M.z - z) * dz;
        const off = dx ? Math.abs(M.z - z) : Math.abs(M.x - x);
        if (t > 0.3 && off < 0.6 && t < bestT) { bestT = t; best = M; }
      });
      // the seal
      const ts = dx ? (SEAL.x - x) * dx : (SEAL.z - z) * dz;
      const offS = dx ? Math.abs(SEAL.z - z) : Math.abs(SEAL.x - x);
      if (ts > 0.3 && offS < 0.8 && ts < bestT) { pts.push([SEAL.x, SEAL.z]); hitSeal = true; break; }
      if (!best) {
        // the far wall
        const tx = dx > 0 ? GALLERY.x1 - x : dx < 0 ? x - GALLERY.x0 : Infinity;
        const tz = dz > 0 ? GALLERY.z1 - z : dz < 0 ? z - GALLERY.z0 : Infinity;
        const t = Math.min(tx, tz);
        pts.push([x + dx * t, z + dz * t]);
        break;
      }
      pts.push([best.x, best.z]);
      x = best.x; z = best.z; from = best.i;
      // a mirror cannot send the light straight back
      if (best.dir === (d + 2) % 4) break;
      d = best.dir;
    }
    this.beamPts = pts;
    this.seal.lit = hitSeal;
    // place the beam segments
    this.beamSegs.forEach((b, k) => {
      const a = pts[k], c = pts[k + 1];
      if (!a || !c) { b.visible = false; return; }
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      b.visible = len > 0.05;
      b.position.copy(W((a[0] + c[0]) / 2, T + 1.4, (a[1] + c[1]) / 2));
      b.scale.set(Math.abs(c[0] - a[0]) > 0.01 ? len : 0.16, 0.16, Math.abs(c[1] - a[1]) > 0.01 ? len : 0.16);
    });
  }
  get beamPath() { return this.beamPts || []; }
  solveSeal({ quiet = false } = {}) {
    if (this.seal.solved) return;
    this.seal.solved = true;
    this.seal.charge = 1;
    this.galleryLabel.visible = false;
    this.openDoor('sun', { quiet });
    if (quiet) return;
    const g = this.g, p = this.seal.mesh.position;
    g.fx.flash(p, 0xffe0a0, 1, 6, 0.5);
    g.fx.burst(p, 50, 0xffd890, { speed: 9, size: 0.4 });
    g.audio.play('fragment', { at: p });
    g.events.emit('sunSeal');
    g.mission?.event('sunSeal');
    g.unlock('sunseal');
  }
  /** Set the mirrors to the solution (save restore and free roam). */
  solveMirrors() {
    const want = [0, 1, 0, 2];
    this.mirrors.forEach((M, i) => { M.dir = want[i]; });
    this.traceBeam();
  }
  updateMirrors(dt) {
    const g = this.g;
    for (const M of this.mirrors) {
      const target = Math.atan2(DIRS[M.dir][0], DIRS[M.dir][1]);
      let dy = target - M.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      M.yaw += dy * Math.min(1, dt * 10);
      M.pivot.rotation.y = M.yaw;
      M.plate.rotation.y = -Math.PI / 4;
      M.arrow.material.opacity = this.seal.solved ? 0.3 : 0.6 + 0.3 * Math.sin(g.time * 4 + M.i);
    }
    // an energy blast turns a mirror it hits
    if (!this.seal.solved) for (const p of g.projectiles.list) {
      if (p.team !== 'hero' || p.life <= 0) continue;
      for (const M of this.mirrors) {
        if (Math.hypot(p.pos.x - (TP.x + M.x), p.pos.z - (TP.z + M.z)) < 0.9 && p.pos.y > T + 0.6 && p.pos.y < T + 2.4) { p.life = 0; this.turnMirror(M.i); }
      }
    }
    this.beamMat.opacity = 0.55 + 0.2 * Math.sin(g.time * 6);
    const S = this.seal;
    if (!S.solved) {
      S.charge = Math.max(0, Math.min(1, S.charge + (S.lit ? dt / 1.6 : -dt)));
      S.mat.opacity = 0.35 + S.charge * 0.65;
      if (S.lit && Math.random() < dt * 20) g.fx.burst(S.mesh.position, 1, 0xffe0a0, { speed: 3, size: 0.3 });
      if (S.charge >= 1) this.solveSeal();
    } else S.mat.opacity = 0.85 + 0.15 * Math.sin(g.time * 3);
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
    const inside = to === 'temple';
    if (inside) {
      if (g.fractured.inside) g.fractured.setZone('city');
      if (g.forgotten.inside) g.forgotten.setZone('city');
      if (g.spored?.inside) g.spored.setZone('city');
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
    g.atmo.temple = inside ? 1 : 0;
    g.atmo.inTemple = inside;
    if (inside) g.atmo.rift = g.atmo.riftTarget = 0;
    g.col.floor = inside ? -400 : 0;
    g.col.edgeGuard = inside;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (!inside) { this.cone.visible = false; g.atmo.templeDark = 0; this.dark = 0; }
    if (move) {
      const p = inside ? W(0, T, 96) : GATE_CITY_TP.clone().add(V(2.8, 0, 2.8));
      this.placeHeroes(p, inside ? Math.PI : Math.PI * 0.25);
    }
    if (inside) this.lastSafe = W(0, T, 96);
    g.events.emit('zone', to);
  }

  placeHeroes(p, yaw) {
    const g = this.g, pl = g.player, c = g.companion;
    pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
    if (c.enabled) { c.pos.copy(p).add(V(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
    g.camera.yaw = yaw; g.camera.snap();
  }

  /** Fall recovery (only reachable by blinking over a wall). */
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
        g.popup('Fell off the mesa — back to solid ground', 'warn');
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
    this.cityGate.visible = !!g.unlocks.temple && !this.inside && !g.fractured.inside && !g.forgotten.inside && !g.lab.inside && !g.spored?.inside && !g.shorts?.inside && !g.afterlife?.inside && !g.convergence?.inside && !g.lostsave?.inside && !g.ascent?.inside && !g.zeropoint?.inside;
    if (this.cityGate.visible) { this.cityGate.userData.fill.material.opacity = 0.4 + 0.15 * Math.sin(t * 2); if (Math.random() < dt * 5) g.fx.aura(GATE_CITY_TP, 1.6, 0xffb060, 1, { h: 4.6, rise: 0.6 }); }
    if (this.cityBrady?.root.visible) { const r = this.cityBrady; r.pose((P[this.cityBradyPose] || P.idle)(t), 8); r.update(dt); }
    if (!this.inside) { g.atmo.temple = 0; return; }
    const pl = g.player;
    this.updateFalls();
    if (pl.alive && pl.grounded && Math.abs(pl.pos.y - T) < 0.3 && this.roomAt(pl.pos.x, pl.pos.z, -1)) this.lastSafe.copy(pl.pos);
    // darkness inside the hall and the hidden chambers
    const R = this.roomAt(pl.pos.x, pl.pos.z);
    const want = R?.dark ? 1 : 0;
    this.dark += (want - this.dark) * Math.min(1, dt * 2.5);
    g.atmo.templeDark = this.dark;
    this.skyMat.uniforms.uDark.value = this.dark;
    this.updateLantern(dt);
    this.updateMirrors(dt);
    for (const D of Object.values(this.doors)) {
      const want2 = D.open ? 1 : 0;
      if (D.k !== want2) {
        D.k += Math.sign(want2 - D.k) * Math.min(Math.abs(want2 - D.k), dt / 1.8);
        this.syncDoor(D);
        if (D.open && Math.random() < dt * 14) g.fx.dust(D.mesh.position.clone().setY(T), 0.6, 0xb8916a);
      }
    }
    for (const H of Object.values(this.hidden)) {
      if (H.crumbleT > 0) {
        H.crumbleT -= dt;
        H.mesh.position.y -= dt * 9;
        if (H.crumbleT <= 0) { H.mesh.visible = false; H.glyph.mesh.visible = false; }
      }
    }
    for (const [i, f] of this.flames.entries()) {
      const k = 0.8 + 0.25 * Math.sin(t * 11 + f.ph + i) + 0.1 * Math.sin(t * 23 + i);
      f.flame.scale.set(1, k * (f.big ? 1.3 : 1), 1);
      if (f.glow) f.glow.material.opacity = 0.18 + 0.12 * k * (0.5 + this.dark);
    }
    if (Math.random() < dt * 5) g.fx.aura(this.fire, 0.5, Math.random() < 0.5 ? 0xffa040 : 0xffd080, 1, { h: 0.8, rise: 1.4, size: 0.6 });
    // the Hand on the altar breathes; its eye follows the player
    if (this.handOnAltar) {
      const H = this.altarHand;
      H.position.y = T + 3.6 + Math.sin(t * 1.3) * 0.15;
      H.userData.curl(0.35 + 0.25 * Math.sin(t * 0.7));
      H.rotation.y = Math.atan2(pl.pos.x - H.position.x, pl.pos.z - H.position.z) * 0.3;
      if (Math.random() < dt * 4) g.fx.aura(H.position.clone().setY(T + 2.6), 0.6, 0xff3a2a, 1, { h: 1.6, rise: 0.8 });
    }
    this.tpGate.userData.fill.material.opacity = 0.35 + 0.15 * Math.sin(t * 2);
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
  /** Two of the sleeping statues in the Guardian Court come alive: returns their spots. */
  wakeStatues(n = 2) {
    const out = [];
    for (const S of this.statues) {
      if (out.length >= n) break;
      if (S.awake) continue;
      S.awake = true;
      S.rig.root.visible = false;
      out.push(W(S.x, T + 0.6, S.z));
    }
    return out;
  }
  sleepStatues() { for (const S of this.statues) { S.awake = false; S.rig.root.visible = true; } }
  setHandOnAltar(on) { this.handOnAltar = on; this.altarHand.visible = on; for (const c of this.chains) c.visible = on; }

  // ---------------------------------------------------------------- save
  resetState() {
    for (const D of Object.values(this.doors)) this.closeDoor(D.id);
    for (const H of Object.values(this.hidden)) {
      H.open = false; H.box.disabled = false; H.crumbleT = 0;
      H.mesh.visible = true; H.mesh.position.y = T + WALL_H / 2;
      H.glyph.mesh.visible = true;
    }
    for (const G of Object.values(this.glyphs)) { G.on = false; G.lit = 0; G.mat.opacity = 0.04; }
    MIRRORS.forEach((M, i) => { this.mirrors[i].dir = M.dir; });
    this.seal.solved = false; this.seal.charge = 0; this.seal.lit = false;
    this.galleryLabel.visible = true;
    this.traceBeam();
    this.locked = false;
    this.lantern = false;
    this.read = new Set();
    this.sleepStatues();
    this.setHandOnAltar(true);
    this.hideCityBrady();
    this.altarHand.scale.setScalar(1.6);
    this.altarHand.position.copy(W(SPOTS.altar[0], T + 3.6, SPOTS.altar[1]));
    if (this.npcs.brady) this.placeNpc('brady', 'hidden');
    this.npcState = {};
    this.dark = 0;
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 5). */
  restoreAll() {
    for (const S of SUN_GLYPHS) this.revealGlyph(S.id, { quiet: true });
    this.openDoor('glyph', { quiet: true });
    this.solveMirrors();
    this.solveSeal({ quiet: true });
    this.openDoor('court', { quiet: true });
    this.lantern = true;
    this.setHandOnAltar(false);
    this.placeNpc('brady', 'camp');
  }
  /** Story placement for the start of Chapter 5. */
  storyStart() {
    this.placeNpc('brady', 'camp');
    this.setHandOnAltar(true);
  }
  serialize() {
    return {
      zone: this.zone,
      doors: Object.values(this.doors).filter((d) => d.open).map((d) => d.id),
      glyphs: Object.values(this.glyphs).filter((G) => G.on).map((G) => G.id),
      mirrors: this.mirrors.map((M) => M.dir),
      seal: this.seal.solved,
      lantern: this.lantern,
      hand: this.handOnAltar,
      read: [...(this.read || [])],
      npcs: { ...this.npcState },
    };
  }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    for (const id of d.glyphs || []) this.revealGlyph(id, { quiet: true });
    (d.mirrors || []).forEach((dir, i) => { if (this.mirrors[i]) this.mirrors[i].dir = dir; });
    this.traceBeam();
    if (d.seal) this.solveSeal({ quiet: true });
    for (const id of d.doors || []) this.openDoor(id, { quiet: true });
    this.lantern = !!d.lantern;
    this.setHandOnAltar(d.hand !== false);
    this.read = new Set(d.read || []);
    for (const [id, where] of Object.entries(d.npcs || {})) this.placeNpc(id, where);
  }
}

export { KILL_Y as TP_KILL_Y, W as tpPos, SPOTS as TP_SPOTS, RELICS as TP_RELICS, HIDDEN as TP_HIDDEN, MIRRORS as TP_MIRRORS };
