import * as THREE from 'three';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';
import { GRAVITY } from '../entities/actor.js';
import { rng, rand } from '../core/util.js';
import { spawnShorts, boxTexture } from '../entities/shorts-enemies.js';

/**
 * The Animated Shorts Universe (Chapter 7): a hand-drawn cartoon world, an
 * original location in this non-canon continuity. A pocket zone far to the
 * south-west of the district, like the others. From south to north:
 *   the Title Card (the painted door home, later the camp) → Main Street,
 *   with the Box Lot to the west (mystery boxes, some of them mimics) and
 *   Bryar's Repair Shop and Mason's Hill to the east → the front of Ezra
 *   Industries (a keycard door) → the Lobby (security screens) → the Factory
 *   Floor (a conveyor belt into the Box Press) → the Soundstage (the boss
 *   arena, with a giant prize wheel and a buzzer).
 * Everything is flat-shaded with ink outlines. Fall from high enough and you
 * squash flat instead of getting hurt.
 */
export const SH = { x: -420, z: 420, top: 10 };
const T = SH.top;
const KILL_Y = T - 10;
export const GATE_CITY_SH = new THREE.Vector3(48, 0, 48);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(SH.x + x, y, SH.z + z);
const R_ZONE = 116;

export const AREAS = [
  { id: 'title', name: 'The Title Card', x0: -40, x1: 36, z0: 66, z1: 120 },
  { id: 'hill', name: 'Mason\'s Hill', x0: 36, x1: 120, z0: 50, z1: 120 },
  { id: 'street', name: 'Main Street', x0: -18, x1: 18, z0: 10, z1: 66 },
  { id: 'lot', name: 'The Box Lot', x0: -120, x1: -18, z0: 10, z1: 120 },
  { id: 'shop', name: 'Bryar\'s Repair Shop', x0: 18, x1: 120, z0: 10, z1: 50 },
  { id: 'lobby', name: 'Ezra Industries — Lobby', x0: -120, x1: 120, z0: -20, z1: 8 },
  { id: 'factory', name: 'Ezra Industries — Factory Floor', x0: -120, x1: 120, z0: -60, z1: -22 },
  { id: 'stage', name: 'The Soundstage', x0: -120, x1: 120, z0: -120, z1: -62 },
];
// walls (x0 x1 z0 z1 height): the Ezra Industries front, the lobby wall, the soundstage wall
const WALLS = [[-120, -3, 8, 10, 9], [3, 120, 8, 10, 9], [-120, -5, -22, -20, 9], [5, 120, -22, -20, 9], [-120, -7, -62, -60, 10], [7, 120, -62, -60, 10]];
const DOORS = { front: { x0: -3, x1: 3, z0: 8, z1: 10, h: 7, color: 0x4a8aff }, stage: { x0: -7, x1: 7, z0: -62, z1: -60, h: 9, color: 0xd84a5a } };
// street buildings (x0 x1 z0 z1 height colour)
const BUILDINGS = [
  [-30, -14, 50, 64, 9, '#ff9a6a', 'DINER'], [-30, -14, 12, 30, 11, '#7ad0ff', 'HOTEL'],
  [14, 30, 48, 62, 10, '#b88aff', 'BOXES & CO.'], [14, 30, 12, 26, 8, '#ffd04a', 'BANK'],
  [-60, -40, -2, 6, 6, '#c8c8d8', ''], [40, 60, -2, 6, 6, '#c8c8d8', ''],
];
const SHOP = [46, 64, 18, 32, 7];
const HILL = { x: 60, z: 80, tiers: [[11, 1.2], [7.5, 2.4], [4, 3.6]] };
const COUCH = [60, 80];
// the Box Lot: mystery boxes, three of them mimics; the keycard is in the third real box you open
const LOT_BOXES = [[-36, 22], [-48, 24], [-60, 22], [-72, 30], [-38, 40], [-52, 42], [-66, 46], [-46, 58]];
const MIMICS = new Set([1, 4, 6]);
const BOX_GIFTS = ['shards', 'snack', 'confetti', 'spring', 'shards'];
// Bryar's Overdue Notices (collectible): x, height above the floor, z
const NOTICES = [[52, 1.1, 38], [72, 1.1, 14], [-54, 1.1, 66], [56, 4.7, 77], [-44, 1.1, -8], [44, 1.1, -44]];
// the conveyor belt and its three STOP buttons
const BELT = { x0: -46, x1: 48, z: -40, y: 0.8 };
const STOPS = [[30, -46], [0, -46], [-30, -46]];
const PRESS = [-52, -40];
const SPOTS = { title: [0, 100], camp: [-12, 94], fire: [-14, 89], street: [0, 40], lot: [-40, 34], shop: [44, 36], hill: [60, 80], door: [0, 14], lobby: [0, -4], screens: [0, -16], factory: [0, -32], belt: [48, -40], press: PRESS, stageDoor: [0, -58], arena: [0, -88], wheel: [0, -112], buzzer: [0, -73], reel: [-34, -78] };
const GAVIN_SPOTS = { title: [6, 94, Math.PI, 'idle'], street: [5, 30, Math.PI, 'idle'], lot: [-30, 30, -Math.PI / 2, 'idle'], door: [5, 16, Math.PI, 'idle'], lobby: [6, -6, Math.PI, 'idle'], factory: [8, -30, Math.PI, 'idle'], stage: [8, -66, Math.PI, 'idle'], press: [-39, -35, -Math.PI / 2, 'idle'], camp: [-10, 92, 2.6, 'sit'] };
const FAKE_SPOTS = { press: [-48, -34, Math.PI / 2, 'idle'], stage: [0, -92, 0, 'idle'] };

const SEGS = [
  { id: 'barrage', label: 'BOX BARRAGE', color: '#ff7a3a' },
  { id: 'stun', label: 'STUN!', color: '#3aff9a' },
  { id: 'anvils', label: 'ANVILS', color: '#7a8aff' },
  { id: 'chickens', label: 'CHICKENS', color: '#ffe04a' },
  { id: 'oops', label: 'OOPS!', color: '#3aff9a' },
  { id: 'spring', label: 'SPRING PUNCH', color: '#ff5ad8' },
  { id: 'shell', label: 'SHELL GAME', color: '#5ad0ff' },
  { id: 'encore', label: 'ENCORE', color: '#ff3a4a' },
];
export const WHEEL_SEGS = SEGS;

// ------------------------------------------------------------------ toon materials
let _grad = null;
function gradMap() {
  if (_grad) return _grad;
  _grad = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  _grad.minFilter = _grad.magFilter = THREE.NearestFilter;
  _grad.needsUpdate = true;
  return _grad;
}
const INK = new THREE.MeshBasicMaterial({ color: 0x141018, side: THREE.BackSide });
function toon(color, map = null) { return new THREE.MeshToonMaterial({ color: map ? 0xffffff : color, map, gradientMap: gradMap() }); }
/** Add an ink outline to a mesh: a slightly bigger back-faced copy (absolute thickness for boxes). */
function inkBox(m, w, h, d, t = 0.14) { const o = new THREE.Mesh(m.geometry, INK); o.scale.set(1 + t / w, 1 + t / h, 1 + t / d); m.add(o); return m; }
function inkAll(m, k = 0.06) { const o = new THREE.Mesh(m.geometry, INK); o.scale.setScalar(1 + k); m.add(o); return m; }

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function wrapTex(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
function grassTexture(seed) {
  return canvasTex(128, 128, (x) => {
    const R = rng(seed);
    x.fillStyle = '#8ad46a'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#5aa84a'; x.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const px = R() * 128, py = R() * 128; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 3, py - 6); x.moveTo(px + 5, py); x.lineTo(px + 6, py - 5); x.stroke(); }
  });
}
function buildingTexture(color, sign) {
  return canvasTex(128, 128, (x) => {
    x.fillStyle = color; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#141018'; x.lineWidth = 3;
    for (const [wx, wy] of [[14, 14], [54, 14], [94, 14], [14, 54], [94, 54]]) {
      x.fillStyle = '#c8f0ff'; x.beginPath(); x.roundRect(wx, wy, 22, 26, 5); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(wx + 11, wy); x.lineTo(wx + 11, wy + 26); x.stroke();
    }
    x.fillStyle = '#6a3a2a'; x.beginPath(); x.roundRect(50, 86, 28, 42, 6); x.fill(); x.stroke();
    if (sign) { x.fillStyle = '#fff6e0'; x.fillRect(30, 64, 68, 16); x.strokeRect(30, 64, 68, 16); x.fillStyle = '#141018'; x.font = 'bold 11px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(sign, 64, 72); }
  });
}
function label(text, color = '#141018', bg = 'rgba(255,248,230,0.92)', scale = 1) {
  const tex = canvasTex(256, 48, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#141018'; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
    c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = color; c.fillText(text, w / 2, h / 2 + 1);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(3.4 * scale, 0.64 * scale, 1);
  return s;
}

export class Shorts {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.npcs = {};
    this.npcState = {};
    this.doors = {};
    this.boxes = [];
    this.lastSafe = W(0, T, 100);
    this.build();
    this.buildGates();
    this.addItems();
    this.resetState();
  }

  get inside() { return this.zone === 'shorts'; }

  // ---------------------------------------------------------------- construction
  build() {
    const g = this.g, grp = this.group;
    const fw = 240, fd = 240;
    const floorMat = toon(0xffffff, wrapTex(grassTexture(701), fw / 8, fd / 8));
    const sideMat = toon(0x5aa84a);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(fw, 8, fd), [sideMat, sideMat, floorMat, sideMat, sideMat, sideMat]);
    floor.position.set(SH.x, T - 4, SH.z);
    floor.receiveShadow = true;
    grp.add(floor);
    g.col.add({ minX: SH.x - 120, maxX: SH.x + 120, minY: T - 8, maxY: T, minZ: SH.z - 120, maxZ: SH.z + 120, tp: true });
    // painted floors: the road, the lobby tiles, the factory, the stage boards
    const road = canvasTex(64, 64, (x) => { x.fillStyle = '#6a74a8'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#ffe04a'; x.fillRect(29, 6, 6, 22); x.fillRect(29, 38, 6, 22); });
    const tiles = canvasTex(64, 64, (x) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#e8d8c0' : '#fff6e8'; x.fillRect(i * 32, j * 32, 32, 32); } });
    const steel = canvasTex(64, 64, (x) => { x.fillStyle = '#a8b0c0'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#7a8498'; x.lineWidth = 2; x.strokeRect(1, 1, 62, 62); x.fillStyle = '#7a8498'; for (const [a, b] of [[6, 6], [58, 6], [6, 58], [58, 58]]) { x.beginPath(); x.arc(a, b, 2.5, 0, 6.3); x.fill(); } });
    const boards = canvasTex(64, 64, (x) => { x.fillStyle = '#c8884a'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#8a5a2a'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0, i * 16 + 1); x.lineTo(64, i * 16 + 1); x.stroke(); x.beginPath(); x.moveTo((i * 23) % 64, i * 16); x.lineTo((i * 23) % 64, i * 16 + 16); x.stroke(); } });
    const plane = (tex, x0, x1, z0, z1, rx, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), toon(0xffffff, wrapTex(tex, rx, ry)));
      m.rotation.x = -Math.PI / 2; m.position.copy(W((x0 + x1) / 2, T + 0.02, (z0 + z1) / 2));
      m.receiveShadow = true;
      grp.add(m);
    };
    plane(road, -8, 8, 10, 112, 1, 12);
    plane(tiles, -100, 100, -20, 8, 50, 7);
    plane(steel, -100, 100, -60, -22, 40, 8);
    plane(boards, -60, 60, -115, -62, 20, 9);
    // walls with doors in them
    const wallTex = canvasTex(64, 64, (x) => { x.fillStyle = '#d8d0e8'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#a89ab8'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0, i * 16); x.lineTo(64, i * 16); x.stroke(); } });
    for (const [x0, x1, z0, z1, h] of WALLS) {
      const w = x1 - x0, d = z1 - z0;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(0xffffff, wrapTex(wallTex.clone(), w / 8, h / 8)));
      m.position.copy(W((x0 + x1) / 2, T + h / 2, (z0 + z1) / 2));
      m.castShadow = true; m.receiveShadow = true;
      inkBox(m, w, h, d);
      grp.add(m);
      g.col.add({ minX: SH.x + x0, maxX: SH.x + x1, minY: T, maxY: T + h + 0.4, minZ: SH.z + z0, maxZ: SH.z + z1, tp: true });
    }
    for (const [id, D] of Object.entries(DOORS)) {
      const w = D.x1 - D.x0, d = D.z1 - D.z0;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, D.h, d), toon(D.color));
      inkBox(m, w, D.h, d);
      m.position.copy(W((D.x0 + D.x1) / 2, T + D.h / 2, (D.z0 + D.z1) / 2));
      grp.add(m);
      const box = g.col.add({ minX: SH.x + D.x0, maxX: SH.x + D.x1, minY: T, maxY: T + D.h, minZ: SH.z + D.z0, maxZ: SH.z + D.z1, tp: true });
      this.doors[id] = { mesh: m, box, open: false, k: 0, h: D.h };
    }
    // the Ezra Industries sign over the front door
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.6), new THREE.MeshBasicMaterial({ map: canvasTex(512, 84, (x, w, h) => {
      x.fillStyle = '#2a1a4a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffe04a'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
      x.fillStyle = '#ffe04a'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EZRA INDUSTRIES', w / 2, 34);
      x.fillStyle = '#c8b0ff'; x.font = 'bold 18px sans-serif'; x.fillText('— ANIMATED DIVISION · WE MAKE THE BOXES —', w / 2, 66);
    }) }));
    sign.position.copy(W(0, T + 11.2, 10.4));
    grp.add(sign);
    this.buildStreet();
    this.buildLot();
    this.buildShop();
    this.buildHill();
    this.buildLobby();
    this.buildFactory();
    this.buildStage();
    this.buildTitle();
    this.buildSky();
  }

  buildStreet() {
    const g = this.g, grp = this.group;
    for (const [x0, x1, z0, z1, h, color, sign] of BUILDINGS) {
      const w = x1 - x0, d = z1 - z0;
      const tex = buildingTexture(color, sign);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(0xffffff, wrapTex(tex, Math.max(1, Math.round(w / 12)), 1)));
      m.position.copy(W((x0 + x1) / 2, T + h / 2, (z0 + z1) / 2));
      m.rotation.y = (x0 + z0) % 2 ? 0.02 : -0.02;
      m.castShadow = true; m.receiveShadow = true;
      inkBox(m, w, h, d);
      grp.add(m);
      g.col.add({ minX: SH.x + x0, maxX: SH.x + x1, minY: T, maxY: T + h, minZ: SH.z + z0, maxZ: SH.z + z1, tp: true });
      // a crooked cartoon roof
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.62, h * 0.45, 4), toon(0xd84a3a));
      roof.rotation.y = Math.PI / 4 + 0.06; roof.position.copy(W((x0 + x1) / 2, T + h + h * 0.22, (z0 + z1) / 2));
      inkAll(roof, 0.04);
      grp.add(roof);
    }
    // lamp posts with round bulbs
    const post = toon(0x3a3a5a), bulb = new THREE.MeshBasicMaterial({ color: 0xfff6b0 });
    for (const z of [20, 40, 60, 80]) for (const x of [-10, 10]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 4.4, 6), post); p.position.copy(W(x, T + 2.2, z)); inkAll(p, 0.3); grp.add(p);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), bulb); b.position.copy(W(x, T + 4.6, z)); inkAll(b, 0.12); grp.add(b);
    }
    // round cartoon trees on the edges
    const R = rng(703);
    const trunk = toon(0x8a5a3a), leaf = toon(0x4ac85a);
    for (let i = 0; i < 46; i++) {
      const a = R() * Math.PI * 2, r = R.range(96, 112);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z < 12) continue;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 3, 6), trunk); tr.position.copy(W(x, T + 1.5, z)); inkAll(tr, 0.15); grp.add(tr);
      const lf = new THREE.Mesh(new THREE.SphereGeometry(R.range(2.2, 3.4), 10, 8), leaf); lf.position.copy(W(x, T + 4.4, z)); inkAll(lf, 0.06); grp.add(lf);
    }
  }

  buildLot() {
    const grp = this.group;
    // a picket fence round the lot (decoration), with a sign
    const picket = toon(0xfff6e8);
    for (let z = 14; z < 66; z += 1.4) { if (z > 30 && z < 50) continue; const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.3, 0.12), picket); p.position.copy(W(-31, T + 0.65, z)); grp.add(p); }
    const lab = label('THE BOX LOT — open at your own risk', '#7a3ac8');
    lab.position.copy(W(-30, T + 2.6, 40));
    grp.add(lab);
    this.lotSign = lab;
    const mat = toon(0xffffff, boxTexture());
    LOT_BOXES.forEach(([x, z], i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), mat);
      m.position.copy(W(x, T + 0.6, z)); m.rotation.y = (i * 0.7) % 1.2;
      inkBox(m, 1.2, 1.2, 1.2, 0.12);
      grp.add(m);
      this.boxes.push({ i, x, z, mesh: m, mimic: MIMICS.has(i), open: false, pos: W(x, T, z) });
    });
  }

  buildShop() {
    const g = this.g, grp = this.group;
    const [x0, x1, z0, z1, h] = SHOP, w = x1 - x0, d = z1 - z0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(0xffffff, wrapTex(buildingTexture('#9ad0a0', 'BRYAR\'S REPAIRS'), 1, 1)));
    m.position.copy(W((x0 + x1) / 2, T + h / 2, (z0 + z1) / 2));
    inkBox(m, w, h, d);
    grp.add(m);
    g.col.add({ minX: SH.x + x0, maxX: SH.x + x1, minY: T, maxY: T + h, minZ: SH.z + z0, maxZ: SH.z + z1, tp: true });
    const lab = label('CLOSED (UNPAID)', '#d83a3a');
    lab.position.copy(W((x0 + x1) / 2, T + h + 1, z1 + 0.6));
    grp.add(lab);
    // bills taped to everything
    const bill = new THREE.MeshBasicMaterial({ map: canvasTex(32, 40, (x) => { x.fillStyle = '#fff8e0'; x.fillRect(0, 0, 32, 40); x.fillStyle = '#d83a3a'; x.font = 'bold 9px sans-serif'; x.fillText('OVERDUE', 2, 12); x.fillStyle = '#888'; for (let i = 0; i < 4; i++) x.fillRect(3, 18 + i * 5, 26, 2); }), side: THREE.DoubleSide });
    const R = rng(707);
    for (let i = 0; i < 14; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.75), bill);
      p.position.copy(W(R.range(x0 + 1, x1 - 1), T + R.range(0.8, h - 1), z1 + 0.05)); p.rotation.z = R.range(-0.4, 0.4);
      grp.add(p);
    }
  }

  buildHill() {
    const g = this.g, grp = this.group;
    const grass = toon(0x6ac85a), dirt = toon(0xb8884a);
    for (const [half, top] of HILL.tiers) {
      const s = half * 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, 1.2, s), [dirt, dirt, grass, dirt, dirt, dirt]);
      m.position.copy(W(HILL.x, T + top - 0.6, HILL.z));
      inkBox(m, s, 1.2, s, 0.12);
      grp.add(m);
      g.col.add({ minX: SH.x + HILL.x - half, maxX: SH.x + HILL.x + half, minY: T, maxY: T + top, minZ: SH.z + HILL.z - half, maxZ: SH.z + HILL.z + half, tp: true });
    }
    // Mason's couch (the cartoon one): it cannot be destroyed, but you are welcome to try
    const c = new THREE.Group();
    const fab = toon(0x8a3a3a), cush = toon(0xc85a4a);
    const add = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); inkBox(b, w, h, d, 0.1); c.add(b); return b; };
    add(2.6, 0.5, 1.1, 0, 0.35, 0, fab); add(2.6, 0.8, 0.3, 0, 0.9, -0.42, fab); add(0.3, 0.7, 1.1, -1.3, 0.6, 0, fab); add(0.3, 0.7, 1.1, 1.3, 0.6, 0, fab);
    add(1.15, 0.2, 0.8, -0.6, 0.7, 0.08, cush); add(1.15, 0.2, 0.8, 0.6, 0.7, 0.08, cush);
    c.position.copy(W(COUCH[0], T + 3.6, COUCH[1]));
    c.rotation.y = Math.PI * 0.85;
    grp.add(c);
    this.couch = { grp: c, hits: 0, wobble: 0, pos: W(COUCH[0], T + 4.2, COUCH[1]) };
    g.col.add({ minX: SH.x + COUCH[0] - 1.2, maxX: SH.x + COUCH[0] + 1.2, minY: T + 3.6, maxY: T + 4.3, minZ: SH.z + COUCH[1] - 1.2, maxZ: SH.z + COUCH[1] + 1.2, tp: true });
  }

  buildLobby() {
    const g = this.g, grp = this.group;
    // a reception desk and the wall of security screens
    const desk = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, 1.6), toon(0x7a3ac8));
    desk.position.copy(W(0, T + 0.6, -10)); inkBox(desk, 8, 1.2, 1.6); grp.add(desk);
    g.col.add({ minX: SH.x - 4, maxX: SH.x + 4, minY: T, maxY: T + 1.2, minZ: SH.z - 10.8, maxZ: SH.z - 9.2, tp: true });
    this.screenCanvas = document.createElement('canvas'); this.screenCanvas.width = 256; this.screenCanvas.height = 128;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas); this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: this.screenTex }));
    scr.position.copy(W(0, T + 4.6, -19.9));
    const frame = new THREE.Mesh(new THREE.BoxGeometry(10.6, 5.6, 0.3), toon(0x2a2a3a)); frame.position.copy(W(0, T + 4.6, -20.1));
    grp.add(frame, scr);
    this.drawScreen('idle');
    // potted plants and a "you are here" map
    for (const x of [-14, 14]) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.45, 0.9, 8), toon(0xd8784a)); pot.position.copy(W(x, T + 0.45, -6)); inkAll(pot, 0.08); grp.add(pot); const pl = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), toon(0x4ac85a)); pl.position.copy(W(x, T + 1.7, -6)); inkAll(pl, 0.06); grp.add(pl); }
  }
  /** The lobby's security screens: 'idle', 'footage' (a purple-jacketed figure at the vault), 'faceless'. */
  drawScreen(mode, t = 0) {
    const x = this.screenCanvas.getContext('2d'), w = 256, h = 128;
    x.fillStyle = mode === 'faceless' ? '#e8e8f0' : '#0a1a14'; x.fillRect(0, 0, w, h);
    x.fillStyle = mode === 'faceless' ? '#141018' : '#6aff9a'; x.font = 'bold 12px monospace';
    if (mode === 'idle') { x.fillText('SECURITY — ALL CLEAR', 8, 18); x.fillText('VAULT CAM 3 · LOBBY CAM 1', 8, 34); x.strokeStyle = '#2a6a4a'; for (let i = 0; i < 4; i++) x.strokeRect(10 + i * 60, 50, 50, 60); }
    else if (mode === 'footage') {
      x.fillText('VAULT CAM 3 — LAST NIGHT 02:14', 8, 16);
      x.fillStyle = '#2a4a3a'; x.fillRect(150, 30, 70, 84); x.fillStyle = '#6aff9a'; x.fillText('VAULT', 165, 72);
      const fx = 40 + (t % 1) * 80;
      x.fillStyle = '#8a3aff'; x.fillRect(fx, 60, 18, 30); x.fillStyle = '#e8a878'; x.beginPath(); x.arc(fx + 9, 52, 8, 0, 6.3); x.fill();
      x.fillStyle = '#5a3018'; x.fillRect(fx + 3, 40, 12, 6); x.fillStyle = '#ff3a3a'; x.fillRect(fx, 90, 8, 5); x.fillRect(fx + 10, 90, 8, 5);
      x.fillStyle = '#7a3ac8'; x.fillRect(fx + 18, 66, 12, 12);
      if ((t * 2) % 1 < 0.5) { x.fillStyle = '#ff3a3a'; x.beginPath(); x.arc(w - 14, 14, 5, 0, 6.3); x.fill(); }
    } else { x.font = 'bold 22px monospace'; x.textAlign = 'center'; x.fillText('PLAYER_UNKNOWN', w / 2, h / 2 - 6); x.font = '12px monospace'; x.fillText('is watching', w / 2, h / 2 + 16); x.textAlign = 'left'; }
    this.screenTex.needsUpdate = true;
    this.screenMode = mode;
  }

  buildFactory() {
    const g = this.g, grp = this.group;
    // the conveyor belt
    const len = BELT.x1 - BELT.x0;
    this.beltTex = wrapTex(canvasTex(64, 32, (x) => { x.fillStyle = '#3a3a4a'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#5a5a6a'; for (let i = 0; i < 4; i++) x.fillRect(i * 16, 0, 6, 32); }), len / 4, 1);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(len, BELT.y, 3), [toon(0x2a2a3a), toon(0x2a2a3a), toon(0xffffff, this.beltTex), toon(0x2a2a3a), toon(0x2a2a3a), toon(0x2a2a3a)]);
    belt.position.copy(W((BELT.x0 + BELT.x1) / 2, T + BELT.y / 2, BELT.z));
    inkBox(belt, len, BELT.y, 3);
    grp.add(belt);
    g.col.add({ minX: SH.x + BELT.x0, maxX: SH.x + BELT.x1, minY: T, maxY: T + BELT.y, minZ: SH.z + BELT.z - 1.5, maxZ: SH.z + BELT.z + 1.5, tp: true });
    // the Box Press at the end of the belt
    const pressBody = new THREE.Mesh(new THREE.BoxGeometry(8, 9, 6), toon(0x7a3ac8));
    pressBody.position.copy(W(PRESS[0] - 1, T + 4.5, PRESS[1])); inkBox(pressBody, 8, 9, 6); grp.add(pressBody);
    g.col.add({ minX: SH.x + PRESS[0] - 5, maxX: SH.x + PRESS[0] + 3, minY: T, maxY: T + 9, minZ: SH.z + PRESS[1] - 3, maxZ: SH.z + PRESS[1] + 3, tp: true });
    const ram = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 3.4), toon(0xc8c8d8));
    ram.position.copy(W(PRESS[0] + 4.6, T + 5, PRESS[1])); inkBox(ram, 3.4, 1.2, 3.4); grp.add(ram);
    this.ram = ram;
    const plab = label('THE BOX PRESS — it copies anything', '#7a3ac8');
    plab.position.copy(W(PRESS[0], T + 10.6, PRESS[1] + 3)); grp.add(plab);
    // STOP buttons on posts next to the belt
    this.stops = STOPS.map(([x, z]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.6, 8), toon(0xffe04a)); post.position.copy(W(x, T + 0.8, z)); inkAll(post, 0.12); grp.add(post);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.35, 14), toon(0xff3a3a)); btn.position.copy(W(x, T + 1.75, z)); inkAll(btn, 0.08); grp.add(btn);
      const lab = label('STOP', '#ff3a3a', 'rgba(255,248,230,0.92)', 0.5); lab.position.copy(W(x, T + 2.6, z)); grp.add(lab);
      return { x, z, btn, pos: W(x, T + 1.6, z), hit: false, lab };
    });
    // the box Gavin rides in (story), and the claw rail overhead
    const gb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), toon(0xffffff, boxTexture()));
    inkBox(gb, 1.6, 1.6, 1.6);
    gb.visible = false;
    grp.add(gb);
    this.gavinBox = gb;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.4, 0.4), toon(0x5a5a6a)); rail.position.copy(W((BELT.x0 + BELT.x1) / 2, T + 8, BELT.z)); grp.add(rail);
    // crates and machinery round the edges
    const R = rng(709);
    for (let i = 0; i < 16; i++) {
      const x = R.range(-80, 80), z = R.range(-58, -24);
      if (Math.abs(z - BELT.z) < 8 || Math.abs(x) < 8 || Math.hypot(x, z) > 100) continue;
      const s = R.range(1.4, 2.6);
      const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), toon(0xffffff, boxTexture()));
      c.position.copy(W(x, T + s / 2, z)); c.rotation.y = R() * 0.8; inkBox(c, s, s, s, 0.12); grp.add(c);
      g.col.add({ minX: SH.x + x - s * 0.45, maxX: SH.x + x + s * 0.45, minY: T, maxY: T + s, minZ: SH.z + z - s * 0.45, maxZ: SH.z + z + s * 0.45, tp: true });
    }
  }

  buildStage() {
    const g = this.g, grp = this.group, A = SPOTS.arena;
    // the stage floor ring and footlights
    const ring = new THREE.Mesh(new THREE.RingGeometry(19.4, 20, 64), new THREE.MeshBasicMaterial({ color: 0xffe04a, transparent: true, opacity: 0.7, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(W(A[0], T + 0.04, A[1])); grp.add(ring);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff5ad8 : 0xffe04a }));
      b.position.copy(W(A[0] + Math.sin(a) * 20.6, T + 0.3, A[1] + Math.cos(a) * 20.6));
      grp.add(b);
    }
    // curtains at the back
    const curt = toon(0xc82a3a);
    for (let i = 0; i < 12; i++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 16, 8, 1, true), curt);
      c.position.copy(W(-33 + i * 6, T + 8, -116)); grp.add(c);
    }
    // the prize wheel
    const segTex = canvasTex(512, 512, (x, w, h) => {
      const cx = w / 2, cy = h / 2, r = w / 2 - 6;
      SEGS.forEach((s, i) => {
        const a0 = (i / SEGS.length) * Math.PI * 2, a1 = ((i + 1) / SEGS.length) * Math.PI * 2;
        x.fillStyle = s.color; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, r, -a0, -a1, true); x.closePath(); x.fill();
        x.strokeStyle = '#141018'; x.lineWidth = 6; x.stroke();
        const am = (a0 + a1) / 2;
        x.save(); x.translate(cx + Math.cos(am) * r * 0.6, cy - Math.sin(am) * r * 0.6); x.rotate(-am);
        x.fillStyle = '#141018'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.label, 0, 0); x.restore();
      });
      x.fillStyle = '#fff6e8'; x.beginPath(); x.arc(cx, cy, 34, 0, 6.3); x.fill(); x.strokeStyle = '#141018'; x.lineWidth = 6; x.stroke();
    });
    const wheel = new THREE.Mesh(new THREE.CircleGeometry(7, 64), new THREE.MeshBasicMaterial({ map: segTex }));
    const wp = W(SPOTS.wheel[0], T + 9, SPOTS.wheel[1]);
    wheel.position.copy(wp);
    grp.add(wheel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(7.1, 0.35, 8, 48), toon(0xffe04a)); rim.position.copy(wp); inkAll(rim, 0.05); grp.add(rim);
    const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 3), toon(0xff3a3a)); pointer.rotation.z = Math.PI; pointer.position.copy(wp).add(V(0, 7.6, 0.3)); inkAll(pointer, 0.08); grp.add(pointer);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 9, 1.2), toon(0x5a5a6a)); stand.position.copy(wp).add(V(0, -4.5, -0.8)); grp.add(stand);
    const wlab = label('SPIN THE WHEEL!', '#c82a3a', 'rgba(255,248,230,0.92)', 1.4); wlab.position.copy(wp).add(V(0, 9.8, 0)); grp.add(wlab);
    this.wheel = { mesh: wheel, pos: wp, rot: 0, vel: 0, spinning: false, onStop: null, flash: 0 };
    // the buzzer: stop the wheel where it is
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.1, 10), toon(0x2a2a3a)); pod.position.copy(W(SPOTS.buzzer[0], T + 0.55, SPOTS.buzzer[1])); inkAll(pod, 0.08); grp.add(pod);
    const bz = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshToonMaterial({ color: 0xff3a3a, emissive: 0x5a0000, gradientMap: gradMap() })); bz.position.copy(W(SPOTS.buzzer[0], T + 1.1, SPOTS.buzzer[1])); inkAll(bz, 0.08); grp.add(bz);
    const blab = label('BUZZER — stops the wheel', '#c82a3a', 'rgba(255,248,230,0.92)', 0.8); blab.position.copy(W(SPOTS.buzzer[0], T + 2.4, SPOTS.buzzer[1])); grp.add(blab);
    this.buzzer = { mesh: bz, pos: W(SPOTS.buzzer[0], T + 1, SPOTS.buzzer[1]), lab: blab, cd: 0 };
    g.col.add({ minX: SH.x + SPOTS.buzzer[0] - 0.7, maxX: SH.x + SPOTS.buzzer[0] + 0.7, minY: T, maxY: T + 1.2, minZ: SH.z + SPOTS.buzzer[1] - 0.7, maxZ: SH.z + SPOTS.buzzer[1] + 0.7, tp: true });
    // spotlights
    for (const sx of [-1, 1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(5, 18, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
      cone.position.copy(W(sx * 10, T + 9, -86)); cone.rotation.z = sx * 0.35;
      grp.add(cone);
    }
    // the blooper reel (a secret) in the wings
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.2, 16), toon(0x2a2a3a)); reel.rotation.x = Math.PI / 2; reel.position.copy(W(SPOTS.reel[0], T + 0.8, SPOTS.reel[1])); inkAll(reel, 0.1); grp.add(reel);
    this.reelPos = W(SPOTS.reel[0], T, SPOTS.reel[1]);
  }

  buildTitle() {
    const grp = this.group;
    // the title card: a big ringed sign in the plaza
    const tex = canvasTex(512, 256, (x, w, h) => {
      x.fillStyle = '#fff6e8'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#ffe04a'; x.beginPath(); x.arc(w / 2, h / 2, 120, 0, 6.3); x.fill();
      x.strokeStyle = '#141018'; x.lineWidth = 8; x.stroke();
      x.fillStyle = '#7a3ac8'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('THE BATTLES', w / 2, 86); x.fillStyle = '#141018'; x.font = 'italic 20px sans-serif'; x.fillText('in', w / 2, 120);
      x.fillStyle = '#d83a3a'; x.font = 'bold 44px sans-serif'; x.fillText('“BOX OFFICE”', w / 2, 162);
    });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    card.position.copy(W(-24, T + 5, 84)); card.rotation.y = Math.PI * 0.2;
    grp.add(card);
    for (const sx of [-4.6, 4.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 6, 6), toon(0x3a3a5a)); p.position.copy(card.position).add(V(sx * Math.cos(Math.PI * 0.2), -2, -sx * Math.sin(Math.PI * 0.2))); grp.add(p); }
    // Gavin's camp for the ending: a picnic blanket and a stack of boxes
    const blanket = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ map: canvasTex(32, 32, (x) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#d83a3a' : '#fff6e8'; x.fillRect(i * 8, j * 8, 8, 8); } }) }));
    blanket.rotation.x = -Math.PI / 2; blanket.position.copy(W(-12, T + 0.03, 92)); grp.add(blanket);
    this.fire = W(SPOTS.fire[0], T + 0.3, SPOTS.fire[1]);
    const mat = toon(0xffffff, boxTexture());
    for (const [x, y, z, r] of [[-16, 0.4, 94, 0.2], [-15.2, 0.4, 94.6, -0.3], [-15.6, 1.2, 94.3, 0.5]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), mat); b.position.copy(W(x, T + y, z)); b.rotation.y = r; inkBox(b, 0.8, 0.8, 0.8, 0.08); grp.add(b);
    }
  }

  buildSky() {
    const grp = this.group;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false,
      uniforms: { uTime: this.g.uniforms.uTime },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vP);
          vec3 c = mix(vec3(0.70, 0.90, 1.0), vec3(0.22, 0.58, 1.0), smoothstep(0.0, 0.7, d.y));
          if (d.y < 0.0) c = vec3(0.45, 0.78, 0.40);
          // fat cartoon clouds with ink edges
          vec2 q = vec2(atan(d.z, d.x) * 3.0 + uTime * 0.01, d.y * 7.0);
          vec2 cell = floor(q); vec2 f = fract(q) - 0.5;
          float r = h(cell);
          if (r > 0.5 && d.y > 0.06 && d.y < 0.55) {
            float k = length(f * vec2(0.8, 1.7)) - (0.26 + 0.1 * r);
            float k2 = length((f - vec2(0.16, 0.06)) * vec2(1.0, 1.9)) - (0.18 + 0.06 * r);
            float m = min(k, k2);
            if (m < 0.0) c = vec3(1.0);
            else if (m < 0.025) c = vec3(0.08, 0.06, 0.1);
          }
          // a round yellow sun with an outline
          vec3 sd = normalize(vec3(-0.4, 0.55, -0.7));
          float su = dot(d, sd);
          if (su > 0.993) c = vec3(1.0, 0.88, 0.3); else if (su > 0.9915) c = vec3(0.08, 0.06, 0.1);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(340, 32, 20), mat);
    dome.position.set(SH.x, T, SH.z);
    dome.frustumCulled = false;
    grp.add(dome);
  }

  buildGates() {
    const g = this.g;
    // a painted door: a cartoon tunnel drawn on a wall that you can walk into
    const make = () => {
      const grp = new THREE.Group();
      const tex = canvasTex(128, 160, (x, w, h) => {
        x.fillStyle = '#fff6e8'; x.fillRect(0, 0, w, h);
        x.fillStyle = '#141018'; x.beginPath(); x.ellipse(w / 2, h * 0.62, 50, 60, 0, Math.PI, 0); x.lineTo(w / 2 + 50, h); x.lineTo(w / 2 - 50, h); x.fill();
        x.fillStyle = '#2a1a4a'; x.beginPath(); x.ellipse(w / 2, h * 0.66, 34, 44, 0, Math.PI, 0); x.lineTo(w / 2 + 34, h); x.lineTo(w / 2 - 34, h); x.fill();
        x.strokeStyle = '#ffe04a'; x.lineWidth = 3; for (let i = 0; i < 3; i++) { x.beginPath(); x.ellipse(w / 2, h * 0.72, 10 + i * 8, 14 + i * 10, 0, Math.PI, 0); x.stroke(); }
        x.fillStyle = '#7a3ac8'; x.font = 'bold 14px sans-serif'; x.textAlign = 'center'; x.fillText('THIS WAY →', w / 2, 22);
      });
      const board = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.8, 0.3), [toon(0x8a5a3a), toon(0x8a5a3a), toon(0x8a5a3a), toon(0x8a5a3a), new THREE.MeshBasicMaterial({ map: tex }), toon(0x8a5a3a)]);
      board.position.y = 2.9;
      inkBox(board, 4.6, 5.8, 0.3, 0.1);
      grp.add(board);
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 3.6), new THREE.MeshBasicMaterial({ color: 0xb04cff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill.position.set(0, 2, 0.2);
      grp.add(fill);
      grp.userData.fill = fill;
      return grp;
    };
    this.cityGate = make();
    this.cityGate.position.copy(GATE_CITY_SH);
    this.cityGate.rotation.y = -Math.PI * 0.75;
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.shGate = make();
    this.shGate.position.copy(W(0, T, 116));
    this.shGate.rotation.y = Math.PI;
    this.group.add(this.shGate);
  }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'shortsGateCity', kind: 'terminal', pos: GATE_CITY_SH.clone(), radius: 3, repeat: true, prompt: 'Step through the painted door',
      active: () => !!g.unlocks.shorts && !this.inside && !g.lab.inside && !g.fractured.inside && !g.forgotten.inside && !g.temple?.inside && !g.spored?.inside && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('shorts') });
    s.add({ id: 'shortsGateHome', kind: 'terminal', pos: W(0, T, 115), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    for (const B of this.boxes) {
      s.add({ id: 'lotBox' + B.i, kind: 'terminal', pos: B.pos.clone(), radius: 2.2, repeat: true, prompt: 'Open the mystery box',
        active: () => this.inside && !B.open, onUse: () => this.openBox(B) });
    }
    s.add({ id: 'frontDoor', kind: 'terminal', pos: W(0, T, 12), radius: 3, repeat: true,
      prompt: () => (this.keycard ? 'Swipe the Ezra Industries keycard' : 'Locked — needs an Ezra Industries keycard'),
      active: () => this.inside && !this.doors.front.open, onUse: () => this.useFrontDoor() });
    s.add({ id: 'buzzer', kind: 'terminal', pos: this.buzzer.pos.clone(), radius: 2.4, repeat: true, prompt: 'Hit the buzzer',
      active: () => this.inside && this.wheel.spinning, onUse: () => this.pressBuzzer() });
    s.add({ id: 'reel', kind: 'secret', pos: this.reelPos.clone(), radius: 2.2, prompt: 'Watch the blooper reel', active: () => this.inside && this.doors.stage.open && !g.bossFight, onUse: () => this.playReel() });
    s.add({ id: 'couchSit', kind: 'terminal', pos: this.couch.pos.clone(), radius: 2.4, repeat: true, prompt: 'Sit on the couch', active: () => this.inside && !g.inCombat, onUse: () => this.sitCouch() });
    const noteTex = canvasTex(32, 40, (c) => { c.fillStyle = '#fff8e0'; c.fillRect(0, 0, 32, 40); c.strokeStyle = '#d83a3a'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, 29, 37); c.fillStyle = '#d83a3a'; c.font = 'bold 9px sans-serif'; c.fillText('PAY', 8, 14); c.fillText('NOW', 7, 26); });
    NOTICES.forEach(([x, y, z], i) => {
      const m = new THREE.Group();
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshBasicMaterial({ map: noteTex, side: THREE.DoubleSide }));
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffe04a, side: THREE.DoubleSide }));
      m.add(page, halo);
      m.position.copy(W(x, T + y, z));
      s.add({ id: 'notice' + i, kind: 'memory', pos: m.position.clone(), radius: 1.5, auto: true, mesh: m, bob: true,
        active: () => this.inside && (i !== 5 || this.doors.front.open), onUse: () => this.collectNotice(i) });
    });
  }

  // ---------------------------------------------------------------- characters
  ensureNpcs() {
    if (this.npcs.gavin) return;
    for (const [id, look] of [['gavin', 'gavin'], ['fake', 'gavinFake']]) {
      const r = new Rig(CHARACTER_LOOKS[look]);
      r.root.visible = false;
      this.group.add(r.root);
      this.npcs[id] = { rig: r, pose: 'idle', ph: Math.random() * 6 };
    }
  }
  /** Gavin: title | street | lot | door | lobby | factory | stage | camp | hidden. The counterfeit: press | stage | hidden. */
  placeNpc(id, where) {
    this.ensureNpcs();
    const n = this.npcs[id];
    this.npcState[id] = where;
    const s = (id === 'fake' ? FAKE_SPOTS : GAVIN_SPOTS)[where];
    n.rig.root.visible = !!s;
    if (!s) return;
    n.rig.root.position.copy(W(s[0], T, s[1]));
    n.rig.root.rotation.y = s[2];
    n.pose = s[3];
    this.posePeople(0, true);
  }
  npcPos(id) { return this.npcs[id]?.rig.root.position.clone(); }
  /** Gavin standing in Battle City for the Chapter 7 opening. */
  showCityGavin(pos, yaw) {
    if (!this.cityGavin) { this.cityGavin = { rig: new Rig(CHARACTER_LOOKS.gavin), pose: 'idle', ph: 1 }; this.g.scene.add(this.cityGavin.rig.root); }
    const r = this.cityGavin.rig;
    r.root.visible = true;
    r.root.position.set(pos.x, this.g.col.groundHeight(pos.x, pos.z, 2, 0.4), pos.z);
    r.root.rotation.y = yaw;
    this.cityGavin.pose = 'idle';
    r.pose(P.idle(0), 100); r.update(0.5);
    return this.cityGavin;
  }
  hideCityGavin() { if (this.cityGavin) this.cityGavin.rig.root.visible = false; }

  // ---------------------------------------------------------------- queries
  areaAt(x, z) {
    const rx = x - SH.x, rz = z - SH.z;
    for (const A of AREAS) if (rx >= A.x0 && rx <= A.x1 && rz >= A.z0 && rz <= A.z1) return A;
    return null;
  }
  area(id) { return AREAS.find((a) => a.id === id); }
  spot(name) { const s = SPOTS[name]; return W(s[0], T, s[1]); }
  spotIn(id, near = null, rMin = 0, rMax = 99) {
    const A = this.area(id);
    for (let k = 0; k < 60; k++) {
      const x = SH.x + rand(Math.max(A.x0, -110) + 2, Math.min(A.x1, 110) - 2), z = SH.z + rand(Math.max(A.z0, -112) + 2, Math.min(A.z1, 112) - 2);
      if (Math.hypot(x - SH.x, z - SH.z) > R_ZONE - 4) continue;
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      const y = this.g.col.groundHeight(x, z, T + 0.5, 0.6);
      if (Math.abs(y - T) < 0.05) return V(x, y, z);
    }
    return near ? near.clone() : W((A.x0 + A.x1) / 2, T, (A.z0 + A.z1) / 2);
  }
  arena(inset = 0) { return { x: SH.x + SPOTS.arena[0], z: SH.z + SPOTS.arena[1], r: 20 - inset }; }
  zoneBound() { return { x: SH.x, z: SH.z, r: R_ZONE }; }
  get noticesFound() { return NOTICES.filter((_, k) => this.g.secrets.found.has('notice' + k)).length; }
  get boxesOpened() { return this.boxes.filter((B) => B.open).length; }
  get realOpened() { return this.boxes.filter((B) => B.open && !B.mimic).length; }
  get stopsHit() { return this.stops.filter((s) => s.hit).length; }
  beltPos(k) { return W(BELT.x1 - (BELT.x1 - BELT.x0) * k, T + BELT.y + 0.8, BELT.z); }

  // ---------------------------------------------------------------- the Box Lot
  openBox(B) {
    const g = this.g;
    if (B.open) return;
    B.open = true;
    B.mesh.visible = false;
    g.audio.play('pickup', { pitch: 0.7 });
    g.profile.stat('boxesOpened');
    g.events.emit('boxOpened', B);
    const p = B.pos.clone().setY(T + 0.8);
    if (B.mimic) {
      const e = spawnShorts(g, 'mimic', B.pos, { encounter: true });
      e.reveal?.();
      g.mission?.event('mimic');
      return;
    }
    g.fx.burst(p, 40, 0xff5ad8, { speed: 7, size: 0.35, tri: true });
    g.fx.burst(p, 30, 0x9aff3a, { speed: 5, size: 0.3 });
    const n = this.realOpened;
    if (n === 3 && !this.keycard) {
      this.keycard = true;
      g.popup('An Ezra Industries keycard!', 'perfect');
      g.audio.play('fragment', { pitch: 1.4 });
      g.events.emit('keycard');
      g.mission?.event('keycard');
      return;
    }
    const gift = BOX_GIFTS[B.i % BOX_GIFTS.length];
    const pl = g.player;
    if (gift === 'shards') { if (g.shardsOn) g.upgrades.add(15, 'Mystery box'); g.popup('Glitch Shards!', 'perfect'); }
    else if (gift === 'snack') { pl.hp = Math.min(pl.maxHp, pl.hp + pl.maxHp * 0.25); g.popup('A snack — health restored', 'perfect'); }
    else if (gift === 'confetti') { g.popup('Confetti!', 'info'); g.fx.burst(p, 80, 0xffe04a, { speed: 10, size: 0.3, up: 1 }); }
    else if (gift === 'spring') { pl.vel.y = 16; pl.grounded = false; g.popup('BOING', 'info'); g.audio.play('dodge', { pitch: 0.5 }); }
  }
  /** Shut every lot box again (free roam visits). */
  restockBoxes() { for (const B of this.boxes) { B.open = false; B.mesh.visible = true; } }

  useFrontDoor() {
    const g = this.g;
    if (!this.keycard) { g.popup('Locked. A keycard is in one of the boxes in the Box Lot, west of Main Street.', 'warn'); g.audio.play('ui_deny'); return; }
    this.openDoor('front');
    g.mission?.event('frontDoor');
  }
  openDoor(id, { quiet = false } = {}) {
    const D = this.doors[id];
    if (D.open) return;
    D.open = true;
    D.box.disabled = true;
    if (quiet) { D.k = 1; this.syncDoor(D); return; }
    const g = this.g;
    g.audio.play('portalOpen', { at: D.mesh.position, pitch: 1.4 });
    g.audio.play('rumble', { at: D.mesh.position, vol: 0.5, dur: 1 });
    g.popup(id === 'front' ? 'The Ezra Industries door slides open' : 'The soundstage doors open', 'perfect');
    g.events.emit('door', id);
  }
  closeDoor(id) { const D = this.doors[id]; D.open = false; D.box.disabled = false; D.k = 0; this.syncDoor(D); }
  syncDoor(D) { D.mesh.position.y = T + D.h / 2 + D.k * (D.h + 0.5); D.mesh.visible = D.k < 0.999; }

  // ---------------------------------------------------------------- the conveyor (Gavin in a box)
  /** Start the belt with Gavin boxed at the far end. `dur` is how long the trip to the press takes. */
  startBelt(dur = 46) {
    this.belt = { k: 0, dur, running: true, done: null };
    for (const s of this.stops) { s.hit = false; s.btn.material.color.set(0xff3a3a); s.btn.position.y = T + 1.75; }
    this.gavinBox.visible = true;
    this.gavinBox.position.copy(this.beltPos(0));
    this.placeNpc('gavin', 'hidden');
  }
  stopBelt(result) {
    const g = this.g, B = this.belt;
    if (!B || B.done) return;
    B.running = false;
    B.done = result;
    const p = this.gavinBox.position.clone();
    this.gavinBox.visible = false;
    g.fx.burst(p, 60, 0xff5ad8, { speed: 9, size: 0.4, tri: true });
    g.audio.play(result === 'saved' ? 'pickup' : 'heavyHit', { at: p, pitch: result === 'saved' ? 0.8 : 0.5 });
    if (result === 'squashed') { this.ramT = 0.6; g.shake(0.4, p); }
    g.events.emit(result === 'saved' ? 'beltSaved' : 'beltSquashed');
    g.mission?.event(result === 'saved' ? 'beltSaved' : 'beltSquashed');
  }
  hitStop(s) {
    const g = this.g;
    if (s.hit || !this.belt?.running) return;
    s.hit = true;
    s.btn.material.color.set(0x5a5a6a);
    s.btn.position.y = T + 1.6;
    g.audio.play('block', { at: s.pos, pitch: 1.6 });
    g.fx.burst(s.pos, 16, 0xff3a3a, { speed: 5, size: 0.3 });
    const n = this.stopsHit;
    g.popup(n < 3 ? `STOP button ${n}/3 — the belt slows down` : 'ALL STOP — the belt grinds to a halt', 'perfect');
    if (n >= 3) this.stopBelt('saved');
  }

  // ---------------------------------------------------------------- the prize wheel
  spinWheel(speed = 3.4, onStop = null) {
    const Wh = this.wheel;
    Wh.vel = speed;
    Wh.spinning = true;
    Wh.onStop = onStop;
    Wh.friction = speed / rand(5.5, 7);
    this.g.audio.play('charge', { at: Wh.pos, pitch: 1.6, vol: 0.5 });
    this.g.events.emit('wheelSpin');
  }
  /** The segment under the pointer (top of the wheel). */
  wheelSegment() {
    const n = SEGS.length, step = (Math.PI * 2) / n;
    let th = Math.PI / 2 - this.wheel.rot;
    th = ((th % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return SEGS[Math.floor(th / step) % n];
  }
  stopWheel(buzzed = false) {
    const Wh = this.wheel, g = this.g;
    if (!Wh.spinning) return;
    Wh.spinning = false;
    Wh.vel = 0;
    Wh.flash = 1.2;
    const seg = this.wheelSegment();
    g.audio.play(buzzed ? 'heavyHit' : 'blip', { at: Wh.pos, pitch: buzzed ? 1.4 : 0.8 });
    g.popup(`THE WHEEL SAYS: ${seg.label}`, seg.id === 'stun' || seg.id === 'oops' ? 'perfect' : 'warn');
    g.events.emit('wheelStop', { seg: seg.id, buzzed });
    const cb = Wh.onStop; Wh.onStop = null;
    cb?.(seg, buzzed);
  }
  pressBuzzer() {
    const g = this.g, B = this.buzzer;
    if (!this.wheel.spinning || B.cd > 0) return;
    B.cd = 0.5;
    B.mesh.position.y = T + 0.95;
    g.fx.ring(B.pos.clone(), 0xff3a3a, 0.3, 2.4, 0.3);
    g.profile.stat('buzzes');
    this.stopWheel(true);
  }

  // ---------------------------------------------------------------- strikes (melee and blasts) and shots
  /** A melee strike or blast landed at `p` (radius r). */
  onStrike(p, r, attacker) {
    if (!this.inside || attacker?.team !== 'hero') return;
    const C = this.couch;
    if (p.distanceTo(C.pos) < r + 1.4) this.hitCouch();
    for (const s of this.stops) if (!s.hit && p.distanceTo(s.pos) < r + 0.9) this.hitStop(s);
    if (this.wheel.spinning && p.distanceTo(this.buzzer.pos) < r + 0.7) this.pressBuzzer();
  }
  onImpact(p) {
    if (!this.inside || p.team !== 'hero') return;
    this.onStrike(p.pos, 0.8 + (p.explode || 0) * 0.4, p.owner || { team: 'hero' });
  }
  hitCouch() {
    const g = this.g, C = this.couch;
    if (C.cd > g.time) return;
    C.cd = g.time + 0.12;
    C.hits++;
    C.wobble = 1;
    g.profile.stat('couchHits');
    g.audio.play('block', { at: C.pos, pitch: 0.5 + Math.random() * 0.3, vol: 0.5 });
    if (C.hits === 1 || C.hits % 10 === 0) g.popup(C.hits >= 50 ? 'The couch is fine.' : `The couch is fine. (${C.hits})`, 'info');
    if (C.hits >= 50) g.unlock('still_fine');
  }
  sitCouch() {
    const g = this.g, pl = g.player;
    pl.hp = pl.maxHp;
    g.audio.play('land', { pitch: 0.6 });
    g.popup('You sit on the couch. Everything is fine. Health restored.', 'perfect');
    g.talk([['isaiah', 'Don\'t get comfortable. That couch has survived worse than us.']]);
  }
  playReel() {
    const g = this.g;
    g.talk([
      ['game', 'Blooper reel. Take 1.'],
      ['gavin', 'And THEN the box explodes and — wait, that\'s the wrong box. That\'s my lunch.'],
      ['game', 'Take 14.'],
      ['colton', 'I am Colton. I have Maximum Pow— who put a chicken on set?'],
      ['game', 'Take 31.'],
      ['isaiah', 'If the couch breaks the take, we use the couch take.'],
      ['game', 'The couch did not break. The take was used.'],
    ]);
  }

  collectNotice(i) {
    const g = this.g;
    g.audio.play('pickup', { pitch: 1.2 });
    const n = this.noticesFound;
    g.popup(`Overdue Notice ${n}/${NOTICES.length}`, 'perfect');
    g.profile.stat('overdueNotices');
    if (g.shardsOn) g.upgrades.add(12, 'Overdue Notice (paid it for him)');
    if (n >= NOTICES.length) { g.unlock('notices'); g.talk([['isaiah', 'Six overdue notices. All Bryar\'s. In a cartoon. How?']]); }
  }

  // ---------------------------------------------------------------- zone switching
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.glitch(0.3);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.2 : 0.8 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'shorts';
    if (inside) {
      if (g.fractured.inside) g.fractured.setZone('city');
      if (g.forgotten.inside) g.forgotten.setZone('city');
      if (g.temple?.inside) g.temple.setZone('city');
      if (g.spored?.inside) g.spored.setZone('city');
      if (g.afterlife?.inside) g.afterlife.setZone('city');
      if (g.convergence?.inside) g.convergence.setZone('city');
      if (g.lostsave?.inside) g.lostsave.setZone('city');
      if (g.ascent?.inside) g.ascent.setZone('city');
      if (g.zeropoint?.inside) g.zeropoint.setZone('city');
      this.ensureNpcs();
      if (g.mode === 'freeroam' && this.zone !== 'shorts') this.restockBoxes();
    }
    this.zone = to;
    this.group.visible = inside;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.ground.visible = !inside;
    g.barrier.visible = !inside;
    g.atmo.shorts = inside ? 1 : 0;
    g.atmo.inShorts = inside;
    if (inside) g.atmo.rift = g.atmo.riftTarget = 0;
    g.col.floor = inside ? -400 : 0;
    g.col.edgeGuard = inside;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (move) {
      const p = inside ? W(0, T, 104) : GATE_CITY_SH.clone().add(V(-2.8, 0, -2.8));
      this.placeHeroes(p, inside ? Math.PI : Math.PI * 1.25);
    }
    if (inside) this.lastSafe = W(0, T, 104);
    g.events.emit('zone', to);
  }

  placeHeroes(p, yaw) {
    const g = this.g, pl = g.player, c = g.companion;
    pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
    if (c.enabled) { c.pos.copy(p).add(V(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
    g.camera.yaw = yaw; g.camera.snap();
  }

  updateFalls() {
    const g = this.g;
    for (const a of g.actors) {
      if (!a.alive || a.pos.y > KILL_Y) continue;
      if (a === g.player) {
        a.pos.copy(this.lastSafe); a.vel.set(0, 0, 0); a.iframes = 1.2;
        if (a.action?.kind !== 'transform') a.action = null;
        a.setState('idle');
        g.camera.snap();
        g.audio.play('portalEnter', { pitch: 1.3 });
        g.popup('Fell off the edge of the drawing', 'warn');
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

  /** Cartoon physics: land hard and you squash flat for a moment instead of getting hurt. */
  updateSquash(dt) {
    const g = this.g, pl = g.player;
    const vy = pl.vel.y;
    if (pl.grounded && !this._wasGrounded && this._lastVy < -17 && pl.alive && !g.director.active) {
      this.squashT = 0.5;
      g.audio.play('land', { at: pl.pos, pitch: 0.5 });
      g.fx.ring(pl.pos.clone().setY(pl.pos.y + 0.1), 0xffffff, 0.3, 2.4, 0.3);
      g.profile.stat('squashed');
      g.events.emit('squash');
      if (!g._squashTip) { g._squashTip = true; g.popup('SQUASH! Cartoon physics: falls only flatten you here', 'info'); }
    }
    this._wasGrounded = pl.grounded;
    this._lastVy = vy;
    const r = pl.rig?.root;
    if (!r) return;
    if (this.squashT > 0) {
      this.squashT -= dt;
      const k = Math.max(0, this.squashT) / 0.5;
      const s = pl.rig.scale || 1;
      const y = 1 - Math.sin(k * Math.PI) * 0.55, xz = 1 + Math.sin(k * Math.PI) * 0.35;
      r.scale.set(s * xz, s * y, s * xz);
      if (this.squashT <= 0) r.scale.setScalar(s);
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, t = g.time;
    this.cityGate.visible = !!g.unlocks.shorts && !this.inside && !g.fractured.inside && !g.forgotten.inside && !g.temple?.inside && !g.spored?.inside && !g.lab.inside && !g.afterlife?.inside && !g.convergence?.inside && !g.lostsave?.inside && !g.ascent?.inside && !g.zeropoint?.inside;
    if (this.cityGate.visible) { this.cityGate.userData.fill.material.opacity = 0.2 + 0.15 * Math.sin(t * 2); if (Math.random() < dt * 4) g.fx.aura(GATE_CITY_SH, 1.4, 0xb04cff, 1, { h: 4, rise: 0.6 }); }
    if (this.cityGavin?.rig.root.visible) { const c = this.cityGavin; c.rig.pose((P[c.pose] || P.idle)(t + c.ph), 8); c.rig.update(dt); }
    if (!this.inside) { g.atmo.shorts = 0; return; }
    const pl = g.player;
    this.updateFalls();
    this.updateSquash(dt);
    if (pl.alive && pl.grounded && Math.abs(pl.pos.y - T) < 0.3 && this.areaAt(pl.pos.x, pl.pos.z)) this.lastSafe.copy(pl.pos);
    // hero shots reaching the stop buttons, the couch or the buzzer
    for (const p of g.projectiles.list) {
      if (p.team !== 'hero' || p.life <= 0) continue;
      for (const s of this.stops) if (!s.hit && p.pos.distanceTo(s.pos) < 1) { this.hitStop(s); p.life = 0; }
      if (p.life > 0 && p.pos.distanceTo(this.couch.pos) < 1.6) { this.hitCouch(); p.life = 0; }
      if (p.life > 0 && this.wheel.spinning && p.pos.distanceTo(this.buzzer.pos) < 1) { this.pressBuzzer(); p.life = 0; }
    }
    for (const D of Object.values(this.doors)) if (D.open && D.k < 1) { D.k = Math.min(1, D.k + dt / 1.2); this.syncDoor(D); }
    // the belt
    const B = this.belt;
    if (B?.running) {
      const slow = 1 - this.stopsHit * 0.22;
      B.k = Math.min(1, B.k + (dt / B.dur) * slow);
      this.beltTex.offset.x += dt * 0.6 * slow;
      this.gavinBox.position.copy(this.beltPos(B.k));
      this.gavinBox.rotation.y = Math.sin(t * 3) * 0.05;
      if (Math.random() < dt * 3) g.audio.play('blip', { at: this.gavinBox.position, pitch: 0.7, vol: 0.2, minGap: 300 });
      if (B.k >= 1) this.stopBelt('squashed');
    }
    // the press ram slams now and then
    this.ramT = (this.ramT ?? 0) - dt;
    const slam = this.ramT > 0 ? 1 : Math.max(0, Math.sin(t * 1.4)) ** 8;
    this.ram.position.y = T + 5 - slam * 3.4;
    // the prize wheel
    const Wh = this.wheel;
    if (Wh.spinning) {
      Wh.rot += Wh.vel * dt;
      Wh.vel = Math.max(0, Wh.vel - Wh.friction * dt);
      const seg = this.wheelSegment();
      if (seg !== this._lastSeg) { this._lastSeg = seg; g.audio.play('ui_click', { at: Wh.pos, pitch: 1.6, vol: 0.35, minGap: 40 }); }
      if (Wh.vel <= 0.02) this.stopWheel(false);
    }
    Wh.mesh.rotation.z = Wh.rot;
    if (Wh.flash > 0) { Wh.flash -= dt; Wh.mesh.material.color.setScalar(Wh.flash > 0 && Math.sin(t * 30) > 0 ? 1.4 : 1); }
    const Bz = this.buzzer;
    if (Bz.cd > 0) { Bz.cd -= dt; if (Bz.cd <= 0) Bz.mesh.position.y = T + 1.1; }
    Bz.mesh.material.emissive.setHex(Wh.spinning && Math.sin(t * 12) > 0 ? 0xff2a2a : 0x5a0000);
    Bz.lab.visible = Wh.spinning;
    // the couch wobbles when hit, and is fine
    const C = this.couch;
    if (C.wobble > 0) { C.wobble = Math.max(0, C.wobble - dt * 3); C.grp.rotation.z = Math.sin(t * 40) * 0.05 * C.wobble; C.grp.scale.y = 1 - C.wobble * 0.1; }
    // lot boxes: a gentle bob so the mimics' breathing is the tell
    for (const b of this.boxes) {
      if (b.open) continue;
      if (b.mimic) { const k = 1 + Math.sin(t * 2.4 + b.i) * 0.04; b.mesh.scale.set(k, 1 / k, k); }
    }
    if (this.screenMode === 'footage') this.drawScreen('footage', t * 0.4);
    this.shGate.userData.fill.material.opacity = 0.2 + 0.15 * Math.sin(t * 2);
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

  // ---------------------------------------------------------------- save
  resetState() {
    for (const id of Object.keys(this.doors)) this.closeDoor(id);
    this.restockBoxes();
    this.keycard = false;
    this.belt = null;
    if (this.gavinBox) this.gavinBox.visible = false;
    for (const s of this.stops || []) { s.hit = false; s.btn.material.color.set(0xff3a3a); s.btn.position.y = T + 1.75; }
    this.wheel.spinning = false; this.wheel.vel = 0; this.wheel.onStop = null;
    this.couch.hits = 0;
    this.drawScreen('idle');
    this.locked = false;
    this.squashT = 0;
    for (const id of Object.keys(this.npcs)) this.placeNpc(id, 'hidden');
    this.npcState = {};
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 7). */
  restoreAll(choices = {}) {
    this.keycard = true;
    this.openDoor('front', { quiet: true });
    this.openDoor('stage', { quiet: true });
    if (choices.ch7 !== 'exile') this.placeNpc('gavin', 'camp');
  }
  storyStart() {}
  serialize() {
    return {
      zone: this.zone,
      keycard: this.keycard,
      boxes: this.boxes.filter((B) => B.open).map((B) => B.i),
      doors: Object.entries(this.doors).filter(([, D]) => D.open).map(([id]) => id),
      npcs: { ...this.npcState },
    };
  }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    this.keycard = !!d.keycard;
    for (const i of d.boxes || []) { const B = this.boxes[i]; if (B && !B.mimic) { B.open = true; B.mesh.visible = false; } }
    for (const id of d.doors || []) if (this.doors[id]) this.openDoor(id, { quiet: true });
    for (const [id, where] of Object.entries(d.npcs || {})) this.placeNpc(id, where);
  }
}

export { KILL_Y as SH_KILL_Y, W as shPos, SPOTS as SH_SPOTS, LOT_BOXES as SH_LOT_BOXES, NOTICES as SH_NOTICES, STOPS as SH_STOPS };
