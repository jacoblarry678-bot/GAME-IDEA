import * as THREE from 'three';
import { rand } from '../core/util.js';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';
import { LINES10 } from '../data/story10.js';

/**
 * The Lost Save (Chapter 10): SAVE 00, the world from Colton's erased memories,
 * an original location in this non-canon continuity. A small arcade town at
 * sunset that was deleted on "the Last Day" and is being loaded back, piece by
 * piece, from someone else's memory. A pocket zone far to the south of the
 * district.
 *
 * Main Street runs north from the title plaza. Three SAVE BEACONS load the
 * town: one in the Highscore arcade (west), one on a rooftop (east, reached by
 * stairs that only load in two-player mode: one hero on the 1P pad, the other
 * on the 2P pad — switch with C and the hero you leave behind holds the pad),
 * and one on Rain Street (north-west), where it is always raining. Loading all
 * three opens the bridge north to the Last Day, a round plaza at the edge of
 * the save, where the Forgotten Player waits.
 */
export const LS = { x: 0, z: 470, floor: 0 };
const F0 = LS.floor;
export const GATE_CITY_LS = new THREE.Vector3(-48, 0, 96);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(LS.x + x, y, LS.z + z);
const GOLD = 0xffd98a, TEAL = 0x5affd8, PINK = 0xff7aa8, SUN = 0xff8a5a;
const ROOF_H = 6;
const WALL_Z = -54; // the loading wall in front of the bridge
const ARENA = { x: 0, z: -96, r: 20 };
const BOUND = { x: 0, z: -14, r: 106 };

/** Town blocks: [x, z, w, d, h, group (the beacon that loads it), sign]. */
const BLOCKS = [
  [-16, 42, 8, 10, 2.4, 0, 'TOKENS'], [-18, 26, 10, 8, 5, 0, 'PIZZA'], [-16, -14, 8, 10, 6, 0, null], [-17, 58, 8, 8, 4, 0, 'VIDEO'],
  [18, 42, 8, 10, 4, 1, 'COMICS'], [20, 28, 10, 6, 3, 1, null], [18, -26, 8, 8, 5, 1, '24H'], [17, 58, 8, 8, 5, 1, 'ARCADE →'],
  [-38, -44, 8, 16, 7, 2, null], [-11, -44, 6, 16, 5, 2, 'LAUNDRY'], [16, -44, 10, 10, 6, 2, 'BOOKS'], [-30, -26, 10, 6, 4, 2, null],
];
const HALL = { x0: -44, x1: -24, z0: -2, z1: 14, h: 4, door: [3, 9] }; // the Highscore arcade (open roof)
const ROOF = { x0: 26, x1: 42, z0: -12, z1: 4 }; // the rooftop building
const STEPS = Array.from({ length: 12 }, (_, i) => ({ x0: 22.5, x1: 26, z0: 16 - i, z1: 17 - i, h: (i + 1) * 0.5 }));
STEPS.push({ x0: 22.5, x1: 26, z0: -2, z1: 5, h: ROOF_H }); // the landing beside the roof
const PADS = [[12, 20], [12, -18]]; // 1P, 2P
const BEACONS = [
  { id: 'arcade', name: 'the Highscore arcade', x: -34, z: 6, y: 0 },
  { id: 'rooftop', name: 'the rooftop', x: 34, z: -4, y: ROOF_H },
  { id: 'rain', name: 'Rain Street', x: -24, z: -44, y: 0 },
];
const TOKENS = [[-16, 2.4, 42], [39, ROOF_H, -9], [-42, 0, 11], [-28, 0, -50], [3, 0, -66], [-12, 0, 86]];
const SPOTS = { gate: [0, 88], landing: [0, 80], camp: [7, 76], fire: [5, 72], street: [0, 30], arena: [ARENA.x, ARENA.z], boss: [ARENA.x, ARENA.z - 8], bridge: [0, -62], cabinet: [-42.4, 6], rain: [-24, -44], roof: [34, -4] };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function wrap(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }

/** The look of something the save has not loaded yet: a missing-texture grid. */
const UNLOADED_TEX = canvasTex(64, 64, (x, w, h) => {
  x.fillStyle = '#10141c'; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#5affd8'; x.globalAlpha = 0.55; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, h - 2);
  x.globalAlpha = 0.25; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
});
function facadeTex(base, lit) {
  return canvasTex(64, 64, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      x.fillStyle = Math.random() < 0.45 ? lit : '#1a1620';
      x.fillRect(4 + c * 15, 6 + r * 15, 9, 8);
    }
  });
}
function signTex(text, col) {
  return canvasTex(256, 64, (x, w, h) => {
    x.fillStyle = '#0c0a12'; x.fillRect(0, 0, w, h);
    x.strokeStyle = col; x.lineWidth = 4; x.strokeRect(4, 4, w - 8, h - 8);
    x.fillStyle = col; x.font = 'bold 36px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = col; x.shadowBlur = 12;
    x.fillText(text, w / 2, h / 2 + 2);
  });
}

export class LostSave {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.blocks = [];
    this.beacons = BEACONS.map((b, i) => ({ ...b, i, on: false }));
    this.pads = PADS.map(([x, z], i) => ({ i, pos: W(x, F0, z), on: false }));
    this.stairBoxes = [];
    this.build();
    this.buildGates();
    this.addItems();
    game.events.on('switch', () => this.onSwitch());
    this.resetState();
  }

  get inside() { return this.zone === 'lostsave'; }

  // ---------------------------------------------------------------- construction
  build() {
    const g = this.g, grp = this.group;
    // pavement, then Main Street
    const pave = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#3a3440'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2a2430'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 16); x.lineTo(w, i * 16); x.stroke(); x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, h); x.stroke(); } });
    const base = new THREE.Mesh(new THREE.CircleGeometry(BOUND.r + 6, 64), new THREE.MeshStandardMaterial({ map: wrap(pave, 60, 60), roughness: 0.9 }));
    base.rotation.x = -Math.PI / 2; base.position.copy(W(BOUND.x, F0 - 0.02, BOUND.z)); base.receiveShadow = true;
    grp.add(base);
    const roadTex = canvasTex(64, 128, (x, w, h) => { x.fillStyle = '#24222a'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd98a'; x.fillRect(w / 2 - 2, 10, 4, 40); x.fillRect(w / 2 - 2, 74, 4, 40); });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(12, 132), new THREE.MeshStandardMaterial({ map: wrap(roadTex, 1, 14), roughness: 0.85 }));
    road.rotation.x = -Math.PI / 2; road.position.copy(W(0, F0 + 0.01, 12));
    grp.add(road);
    const rain = new THREE.Mesh(new THREE.PlaneGeometry(10, 34), new THREE.MeshStandardMaterial({ color: 0x1a2030, roughness: 0.15, metalness: 0.4 }));
    rain.rotation.x = -Math.PI / 2; rain.position.copy(W(-24, F0 + 0.015, -44));
    grp.add(rain);
    // the unloaded north: nothing but a grid
    const voidTex = canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#08080e'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2a4a5a'; x.lineWidth = 1; x.strokeRect(0.5, 0.5, w - 1, h - 1); });
    const vd = new THREE.Mesh(new THREE.PlaneGeometry(240, 70), new THREE.MeshBasicMaterial({ map: wrap(voidTex, 60, 18) }));
    vd.rotation.x = -Math.PI / 2; vd.position.copy(W(0, F0 + 0.005, WALL_Z - 35));
    grp.add(vd);
    for (const B of BLOCKS) this.buildBlock(...B);
    this.buildHall();
    this.buildRoof();
    this.buildPads();
    for (const b of this.beacons) this.buildBeacon(b);
    this.buildRain();
    this.buildNorth();
    this.buildSky();
    this.buildTitle();
    this.buildCamp();
  }

  /** A building that is either unloaded (a grid) or loaded (windows and a sign). */
  buildBlock(x, z, w, d, h, group, sign) {
    const g = this.g;
    const cols = [['#4a3a5a', '#ffd98a'], ['#3a4a5a', '#9ae8ff'], ['#5a3a3a', '#ffb07a']][group];
    const loaded = new THREE.MeshStandardMaterial({ map: wrap(facadeTex(cols[0], cols[1]), Math.max(1, w / 4), Math.max(1, h / 3)), roughness: 0.8, emissive: new THREE.Color(cols[1]), emissiveIntensity: 0.04 });
    const unloaded = new THREE.MeshBasicMaterial({ map: wrap(UNLOADED_TEX.clone(), Math.max(1, w / 2), Math.max(1, h / 2)), transparent: true, opacity: 0.7 });
    unloaded.map.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), unloaded);
    m.position.copy(W(x, F0 + h / 2, z));
    m.castShadow = true;
    this.group.add(m);
    g.col.add({ minX: LS.x + x - w / 2, maxX: LS.x + x + w / 2, minY: F0, maxY: F0 + h, minZ: LS.z + z - d / 2, maxZ: LS.z + z + d / 2 });
    let s = null;
    if (sign) {
      s = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: signTex(sign, cols[1]) }));
      // face Main Street
      const side = x < 0 ? 1 : -1;
      s.position.copy(W(x + side * (w / 2 + 0.06), F0 + Math.min(h - 0.6, 3.2), z));
      s.rotation.y = side * Math.PI / 2;
      s.visible = false;
      this.group.add(s);
    }
    this.blocks.push({ mesh: m, loaded, unloaded, sign: s, group });
  }

  /** The Highscore arcade: four walls, rows of cabinets, the high score machine at the back. */
  buildHall() {
    const g = this.g, H = HALL;
    const wall = new THREE.MeshStandardMaterial({ color: 0x2a2236, roughness: 0.8 });
    const box = (x0, x1, z0, z1, h, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), mat);
      m.position.copy(W((x0 + x1) / 2, F0 + h / 2, (z0 + z1) / 2));
      this.group.add(m);
      g.col.add({ minX: LS.x + x0, maxX: LS.x + x1, minY: F0, maxY: F0 + h, minZ: LS.z + z0, maxZ: LS.z + z1 });
      return m;
    };
    box(H.x0, H.x1, H.z0 - 0.5, H.z0, H.h, wall);
    box(H.x0, H.x1, H.z1, H.z1 + 0.5, H.h, wall);
    box(H.x0 - 0.5, H.x0, H.z0, H.z1, H.h, wall);
    box(H.x1, H.x1 + 0.5, H.z0, H.door[0], H.h, wall);
    box(H.x1, H.x1 + 0.5, H.door[1], H.z1, H.h, wall);
    // a neon arch over the door
    const arch = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.4), new THREE.MeshBasicMaterial({ map: signTex('HIGHSCORE', '#ff7aa8') }));
    arch.position.copy(W(H.x1 + 0.6, F0 + H.h + 0.9, (H.door[0] + H.door[1]) / 2)); arch.rotation.y = Math.PI / 2;
    this.group.add(arch);
    // cabinets: two rows
    const screens = [0x5affd8, 0xff7aa8, 0xffd98a, 0x9a8aff];
    for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) {
      const cx = H.x0 + 4 + k * 3.6, cz = r ? H.z1 - 1.6 : H.z0 + 1.6;
      const cab = box(cx - 0.6, cx + 0.6, cz - 0.5, cz + 0.5, 1.9, new THREE.MeshStandardMaterial({ color: 0x1a1824, roughness: 0.6 }));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), new THREE.MeshBasicMaterial({ color: screens[(k + r) % 4] }));
      scr.position.set(0, 0.35, r ? -0.51 : 0.51); scr.rotation.y = r ? Math.PI : 0;
      cab.add(scr);
    }
    // the high score machine
    const hs = box(H.x0 + 0.6, H.x0 + 1.6, 4.6, 7.4, 2.3, new THREE.MeshStandardMaterial({ color: 0x14101c, roughness: 0.5, emissive: 0x3a1430, emissiveIntensity: 0.4 }));
    this.scoreCanvas = document.createElement('canvas'); this.scoreCanvas.width = 256; this.scoreCanvas.height = 192;
    this.scoreTex = new THREE.CanvasTexture(this.scoreCanvas); this.scoreTex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.65), new THREE.MeshBasicMaterial({ map: this.scoreTex }));
    scr.position.set(0.52, 0.35, 0); scr.rotation.y = Math.PI / 2;
    hs.add(scr);
    this.drawScores(false);
  }
  /** The high score table: row two is erased until the reveal. */
  drawScores(revealed) {
    const x = this.scoreCanvas.getContext('2d'), w = 256, h = 192;
    x.fillStyle = '#05040a'; x.fillRect(0, 0, w, h);
    x.font = 'bold 20px monospace'; x.textBaseline = 'top';
    x.fillStyle = '#ffd98a'; x.fillText('HIGH SCORES', 56, 10);
    const rows = [['1', 'COL', '999 990'], ['2', revealed ? 'WRN' : '???', revealed ? '999 980' : 'ERASED'], ['3', 'ISA', '412 300'], ['4', 'GAV', '000 010']];
    rows.forEach(([n, a, s], i) => { x.fillStyle = i === 1 ? (revealed ? '#5affd8' : '#ff4a6a') : '#e8e8f0'; x.fillText(`${n}. ${a}  ${s}`, 22, 46 + i * 34); });
    this.scoreTex.needsUpdate = true;
  }

  /** The rooftop building and the stairs that only load in two-player mode. */
  buildRoof() {
    const g = this.g, R = ROOF;
    const mat = new THREE.MeshStandardMaterial({ map: wrap(facadeTex('#3a4a5a', '#9ae8ff'), 4, 2), roughness: 0.8 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(R.x1 - R.x0, ROOF_H, R.z1 - R.z0), mat);
    m.position.copy(W((R.x0 + R.x1) / 2, F0 + ROOF_H / 2, (R.z0 + R.z1) / 2));
    m.castShadow = true;
    this.group.add(m);
    g.col.add({ minX: LS.x + R.x0, maxX: LS.x + R.x1, minY: F0, maxY: F0 + ROOF_H, minZ: LS.z + R.z0, maxZ: LS.z + R.z1 });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(R.x1 - R.x0, R.z1 - R.z0), new THREE.MeshStandardMaterial({ color: 0x2a2a34, roughness: 0.9 }));
    top.rotation.x = -Math.PI / 2; top.position.copy(W((R.x0 + R.x1) / 2, F0 + ROOF_H + 0.01, (R.z0 + R.z1) / 2));
    this.group.add(top);
    this.stairOn = new THREE.MeshStandardMaterial({ color: 0x6a5a7a, roughness: 0.7, emissive: TEAL, emissiveIntensity: 0.08 });
    this.stairOff = new THREE.MeshBasicMaterial({ map: UNLOADED_TEX, transparent: true, opacity: 0.35, depthWrite: false });
    this.stairMeshes = STEPS.map((S) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(S.x1 - S.x0, 0.5, S.z1 - S.z0), this.stairOff);
      s.position.copy(W((S.x0 + S.x1) / 2, F0 + S.h - 0.25, (S.z0 + S.z1) / 2));
      this.group.add(s);
      const b = g.col.add({ minX: LS.x + S.x0, maxX: LS.x + S.x1, minY: F0, maxY: F0 + S.h, minZ: LS.z + S.z0, maxZ: LS.z + S.z1 });
      b.disabled = true;
      this.stairBoxes.push(b);
      return s;
    });
  }

  buildPads() {
    this.pads.forEach((p, i) => {
      const col = i ? PINK : 0x5aa8ff;
      const tex = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#0c0a14'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.strokeStyle = i ? '#ff7aa8' : '#5aa8ff'; x.lineWidth = 8; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke(); x.fillStyle = x.strokeStyle; x.font = 'bold 54px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i ? '2P' : '1P', 64, 68); });
      const m = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      m.rotation.x = -Math.PI / 2; m.position.copy(p.pos).setY(F0 + 0.03);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.8, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.copy(p.pos).setY(F0 + 0.04);
      this.group.add(m, ring);
      p.ring = ring;
    });
  }

  buildBeacon(b) {
    const grp = new THREE.Group();
    grp.position.copy(W(b.x, F0 + b.y, b.z));
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1a1824, emissive: 0x5a5a6a, emissiveIntensity: 0.4, roughness: 0.4, metalness: 0.4 });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 2.2, 8), baseMat);
    pillar.position.y = 1.1;
    // the save icon: a square with a corner cut and a triangle on it
    const icon = new THREE.Group();
    const iconMat = new THREE.MeshBasicMaterial({ color: 0x8a8a96 });
    const sq = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.16), iconMat);
    const tri = new THREE.Mesh(new THREE.CircleGeometry(0.32, 3), new THREE.MeshBasicMaterial({ color: 0x14121c, side: THREE.DoubleSide }));
    tri.position.z = 0.09; tri.rotation.z = Math.PI / 2;
    const tri2 = tri.clone(); tri2.position.z = -0.09;
    icon.add(sq, tri, tri2);
    icon.position.y = 3.2;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x8a8a96, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.9, 40), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
    grp.add(pillar, icon, ring);
    this.group.add(grp);
    if (b.y === 0) this.g.col.add({ minX: LS.x + b.x - 0.5, maxX: LS.x + b.x + 0.5, minY: F0, maxY: F0 + 2.2, minZ: LS.z + b.z - 0.5, maxZ: LS.z + b.z + 0.5 });
    Object.assign(b, { grp, icon, iconMat, baseMat, ringMat });
  }

  /** Rain Street: it is always raining here (it was raining the day they lost). */
  buildRain() {
    const n = 420, pos = new Float32Array(n * 2 * 3), seg = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = LS.x + rand(-30, -18), z = LS.z + rand(-60, -28), y = rand(0, 14);
      pos.set([x, y, z, x, y, z], i * 6); seg[i * 2] = 0; seg[i * 2 + 1] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('seg', new THREE.BufferAttribute(seg, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: this.g.uniforms.uTime },
      vertexShader: 'attribute float seg; uniform float uTime; void main(){ vec3 p = position; p.y = mod(p.y - uTime * 16.0, 14.0) + seg * 0.7; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'void main(){ gl_FragColor = vec4(0.7, 0.8, 1.0, 0.45); }',
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    this.group.add(lines);
  }

  /** The loading wall, the bridge and the Last Day. */
  buildNorth() {
    const g = this.g, grp = this.group;
    // the wall: two solid halves and a gate that opens when the save has loaded
    const wallMat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      uniforms: { uTime: g.uniforms.uTime },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime; varying vec2 vU; void main(){ float s = step(0.5, fract(vU.y * 40.0 - uTime * 2.0)); gl_FragColor = vec4(0.35, 1.0, 0.85, 0.12 + 0.1 * s); }',
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(220, 9), wallMat);
    wall.position.copy(W(0, F0 + 4.5, WALL_Z));
    grp.add(wall);
    this.wall = wall;
    g.col.add({ minX: LS.x - 118, maxX: LS.x - 4, minY: F0, maxY: F0 + 9, minZ: LS.z + WALL_Z - 0.4, maxZ: LS.z + WALL_Z + 0.4 });
    g.col.add({ minX: LS.x + 4, maxX: LS.x + 118, minY: F0, maxY: F0 + 9, minZ: LS.z + WALL_Z - 0.4, maxZ: LS.z + WALL_Z + 0.4 });
    this.gateBox = g.col.add({ minX: LS.x - 4, maxX: LS.x + 4, minY: F0, maxY: F0 + 9, minZ: LS.z + WALL_Z - 0.4, maxZ: LS.z + WALL_Z + 0.4 });
    this.gateMesh = new THREE.Mesh(new THREE.PlaneGeometry(8, 9), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
    this.gateMesh.position.copy(W(0, F0 + 4.5, WALL_Z + 0.05));
    grp.add(this.gateMesh);
    // LOADING sign over the gate
    this.loadCanvas = document.createElement('canvas'); this.loadCanvas.width = 512; this.loadCanvas.height = 96;
    this.loadTex = new THREE.CanvasTexture(this.loadCanvas); this.loadTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), new THREE.MeshBasicMaterial({ map: this.loadTex, transparent: true }));
    sign.position.copy(W(0, F0 + 10.5, WALL_Z + 0.2));
    grp.add(sign);
    // the bridge: railings on both sides
    const bridge = new THREE.Mesh(new THREE.PlaneGeometry(8, 24), new THREE.MeshStandardMaterial({ color: 0x4a4250, roughness: 0.8 }));
    bridge.rotation.x = -Math.PI / 2; bridge.position.copy(W(0, F0 + 0.02, WALL_Z - 12));
    grp.add(bridge);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x8a8296, roughness: 0.5, metalness: 0.5 });
    for (const sx of [-4.2, 4.2]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 24), railMat);
      r.position.copy(W(sx, F0 + 0.55, WALL_Z - 12));
      grp.add(r);
      g.col.add({ minX: LS.x + sx - 0.3, maxX: LS.x + sx + 0.3, minY: F0, maxY: F0 + 3, minZ: LS.z + WALL_Z - 24, maxZ: LS.z + WALL_Z });
    }
    // the Last Day: a round plaza ringed by shards of the edge of the save
    const plazaTex = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#4a4252'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2a2430'; x.lineWidth = 2; for (let k = 0; k < 10; k++) { x.beginPath(); let px = rand(0, w), py = rand(0, h); x.moveTo(px, py); for (let s = 0; s < 4; s++) { px += rand(-30, 30); py += rand(-30, 30); x.lineTo(px, py); } x.stroke(); } });
    // the plaza is built from rings so that the outer ones can fall away in the last phase
    this.arenaRings = [];
    const radii = [0, 12, 16, 20, 23];
    for (let k = 0; k < radii.length - 1; k++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(radii[k] + 0.001, radii[k + 1], 48), new THREE.MeshStandardMaterial({ map: wrap(plazaTex.clone(), 4, 4), roughness: 0.85, side: THREE.DoubleSide }));
      m.material.map.needsUpdate = true;
      m.rotation.x = -Math.PI / 2; m.position.copy(W(ARENA.x, F0 + 0.03 + k * 0.001, ARENA.z));
      grp.add(m);
      this.arenaRings.push(m);
    }
    const shardMat = new THREE.MeshStandardMaterial({ color: 0xe8f0ff, emissive: TEAL, emissiveIntensity: 0.5, roughness: 0.2, flatShading: true });
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      const x = ARENA.x + Math.cos(a) * 24, z = ARENA.z + Math.sin(a) * 24;
      if (Math.abs(x) < 4.5 && z > ARENA.z) continue; // the bridge comes in from the south
      const h = rand(1.6, 4.5);
      const s = new THREE.Mesh(new THREE.ConeGeometry(1.2, h, 4), shardMat);
      s.position.copy(W(x, F0 + h / 2, z)); s.rotation.y = rand(0, 3);
      grp.add(s);
      g.col.add({ minX: LS.x + x - 1.2, maxX: LS.x + x + 1.2, minY: F0, maxY: F0 + h, minZ: LS.z + z - 1.2, maxZ: LS.z + z + 1.2 });
    }
    // a bench and a lamp: it happened here
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 });
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.6), wood); seat.position.y = 0.5;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.08), wood); back.position.set(0, 0.8, -0.28);
    bench.add(seat, back);
    bench.position.copy(W(ARENA.x - 9, F0, ARENA.z - 12)); bench.rotation.y = 0.5;
    grp.add(bench);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.5, 6), railMat);
    lamp.position.copy(W(ARENA.x + 10, F0 + 2.25, ARENA.z - 11));
    grp.add(lamp);
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false,
      uniforms: { uTime: this.g.uniforms.uTime },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime; varying vec3 vP;
        void main(){
          vec3 d = normalize(vP);
          // an arcade sunset: purple overhead, pink and orange at the horizon
          float h = clamp(d.y, -0.2, 1.0);
          vec3 c = mix(vec3(1.0, 0.55, 0.36), vec3(0.55, 0.22, 0.45), smoothstep(0.0, 0.25, h));
          c = mix(c, vec3(0.10, 0.06, 0.20), smoothstep(0.2, 0.8, h));
          // a striped sun in the north, sinking
          vec2 sp = vec2(atan(d.x, -d.z), d.y - 0.08);
          float sr = length(sp * vec2(1.0, 1.4));
          float stripes = step(0.45, fract((d.y - 0.02) * 60.0)) + step(0.1, d.y);
          c = mix(c, vec3(1.0, 0.82, 0.45), smoothstep(0.24, 0.22, sr) * clamp(stripes, 0.0, 1.0));
          // the save is still loading: a faint grid of squares across the sky
          vec2 g = fract(vec2(atan(d.z, d.x) * 12.0, d.y * 24.0) + vec2(0.0, uTime * 0.02));
          c += vec3(0.35, 1.0, 0.85) * 0.05 * (step(0.96, g.x) + step(0.96, g.y)) * smoothstep(0.05, 0.6, h);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), mat);
    dome.position.set(LS.x, F0, LS.z);
    dome.frustumCulled = false;
    this.group.add(dome);
  }

  /** The title plaza: PRESS START over the way in. */
  buildTitle() {
    const tex = canvasTex(512, 160, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.font = 'bold 64px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = '#5affd8'; x.shadowBlur = 18; x.fillStyle = '#e8fff8'; x.fillText('SAVE 00', w / 2, 52);
      x.font = 'bold 34px monospace'; x.shadowColor = '#ff7aa8'; x.fillStyle = '#ffd0e0'; x.fillText('PRESS START — 2 PLAYERS', w / 2, 118);
    });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    s.position.copy(W(0, F0 + 7, 64));
    this.group.add(s);
    this.title = s;
  }

  buildCamp() {
    const grp = new THREE.Group();
    grp.position.copy(W(SPOTS.fire[0], F0, SPOTS.fire[1]));
    const logs = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 1 });
    for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), logs); l.rotation.z = Math.PI / 2; l.rotation.y = k * 1.05; l.position.y = 0.1; grp.add(l); }
    const fl = new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    this.campFlames = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.28 - i * 0.06, 0.9 - i * 0.15, 6), fl); m.position.y = 0.5; m.position.x = (i - 1) * 0.12; grp.add(m); return m; });
    this.light = new THREE.PointLight(0xffb060, 0, 14);
    this.light.position.y = 1.3;
    grp.add(this.light);
    grp.visible = false;
    this.group.add(grp);
    this.camp = grp;
  }

  buildGates() {
    const g = this.g;
    const make = () => {
      const grp = new THREE.Group();
      // a pixel door: a square frame of blocks with a sunset inside
      const frame = new THREE.MeshStandardMaterial({ color: 0x1a1824, emissive: TEAL, emissiveIntensity: 1.2 });
      for (let k = 0; k < 6; k++) {
        for (const [x, y] of [[-2.2, k * 0.9 + 0.45], [2.2, k * 0.9 + 0.45]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), frame); b.position.set(x, y, 0); grp.add(b); }
      }
      for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), frame); b.position.set(-2.2 + k * 0.88, 5.4, 0); grp.add(b); }
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 5.0), new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { uTime: g.uniforms.uTime },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uTime; varying vec2 vU;
          void main(){ vec2 p = floor(vU * vec2(12.0, 16.0)) / vec2(12.0, 16.0);
            vec3 c = mix(vec3(1.0, 0.55, 0.36), vec3(0.2, 0.08, 0.3), p.y);
            float sun = step(length((p - vec2(0.5, 0.35)) * vec2(1.0, 1.3)), 0.18);
            c = mix(c, vec3(1.0, 0.85, 0.5), sun);
            gl_FragColor = vec4(c, 0.7 + 0.15 * sin(uTime * 3.0 + p.y * 12.0)); }`,
      }));
      fill.position.y = 2.75;
      grp.add(fill);
      grp.userData.fill = fill;
      return grp;
    };
    this.cityGate = make();
    this.cityGate.position.copy(GATE_CITY_LS);
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.lsGate = make();
    this.lsGate.position.copy(W(SPOTS.gate[0], F0, SPOTS.gate[1]));
    this.group.add(this.lsGate);
  }

  others() { const g = this.g; return g.lab.inside || g.fractured.inside || g.forgotten.inside || g.temple?.inside || g.spored?.inside || g.shorts?.inside || g.afterlife?.inside || g.convergence?.inside || g.ascent?.inside || g.zeropoint?.inside; }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'lsGateCity', kind: 'terminal', pos: GATE_CITY_LS.clone(), radius: 3, repeat: true, prompt: 'Step through the pixel door',
      active: () => !!g.unlocks.lostsave && !this.inside && !this.others() && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('lostsave') });
    s.add({ id: 'lsGateHome', kind: 'terminal', pos: W(SPOTS.gate[0], F0, SPOTS.gate[1] - 1), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    this.beacons.forEach((b, i) => {
      s.add({ id: 'lsBeacon' + i, kind: 'terminal', pos: W(b.x, F0 + b.y + 1, b.z), radius: 3.2, repeat: true, prompt: 'Load this part of the save',
        active: () => this.inside && !b.on && this.beaconsOpen, onUse: () => this.useBeacon(i) });
    });
    s.add({ id: 'highscore', kind: 'secret', pos: W(SPOTS.cabinet[0] + 1.6, F0 + 1, SPOTS.cabinet[1]), radius: 2.4, prompt: 'Read the high score table', active: () => this.inside && this.revealed });
    // free roam after Chapter 10: Wren waits on the bench at the Last Day plaza
    s.add({ id: 'wrenBench', kind: 'terminal', pos: W(ARENA.x - 8.6, F0 + 1, ARENA.z - 11.4), radius: 3, repeat: true, prompt: 'Talk to Wren',
      active: () => this.inside && !!this.wrenFig?.root.visible, onUse: () => {
        const ch = (g.mode === 'story' ? g.choices?.ch10 : g.profile.data.choices?.ch10) || 'promise';
        const L = LINES10.wrenBench[ch] || LINES10.wrenBench.promise;
        g.talk([L[(this._wrenN = ((this._wrenN || 0) + 1) % L.length)]]);
      } });
    // Lost Tokens: six arcade tokens from the last day, scattered around the town
    TOKENS.forEach(([x, y, z], i) => {
      const m = new THREE.Group();
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 20), new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.5, metalness: 0.8, roughness: 0.3 }));
      coin.rotation.x = Math.PI / 2;
      const star = new THREE.Mesh(new THREE.CircleGeometry(0.2, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      star.position.z = 0.05;
      m.add(coin, star);
      m.position.copy(W(x, F0 + y + 1.2, z));
      s.add({ id: 'lsToken' + i, kind: 'memory', pos: m.position.clone(), radius: 1.6, auto: true, mesh: m, bob: true,
        active: () => this.inside, onUse: () => this.collectToken(i) });
    });
  }

  // ---------------------------------------------------------------- queries
  spot(name) { const s = SPOTS[name]; return W(s[0], F0, s[1]); }
  beaconPos(i) { const b = this.beacons[i]; return W(b.x, F0 + b.y, b.z); }
  get loaded() { return this.beacons.filter((b) => b.on).length; }
  get loadPct() { return 25 + this.loaded * 25; }
  get tokensFound() { return TOKENS.filter((_, i) => this.g.secrets.found.has('lsToken' + i)).length; }
  arena(inset = 0) { return { x: LS.x + ARENA.x, z: LS.z + ARENA.z, r: this.arenaR - inset }; }
  zoneBound() { return { x: LS.x + BOUND.x, z: LS.z + BOUND.z, r: BOUND.r }; }
  inArenaArea(p) { return p.z < LS.z + WALL_Z - 2; }
  areaAt(x, z) {
    const rx = x - LS.x, rz = z - LS.z;
    if (rz < WALL_Z - 22) return { id: 'lastday', name: 'The Last Day' };
    if (rz < WALL_Z) return { id: 'bridge', name: 'The Bridge' };
    if (rx > HALL.x0 - 1 && rx < HALL.x1 + 1 && rz > HALL.z0 - 1 && rz < HALL.z1 + 1) return { id: 'arcade', name: 'The Highscore Arcade' };
    if (rx > ROOF.x0 - 4 && rx < ROOF.x1 + 2 && rz > ROOF.z0 - 2 && rz < 20) return { id: 'rooftop', name: 'The Rooftop' };
    if (rx < -14 && rz < -28) return { id: 'rain', name: 'Rain Street' };
    if (rz > 60) return { id: 'title', name: 'The Title Plaza' };
    return { id: 'main', name: 'Main Street' };
  }
  /** A free point on the ground between rMin and rMax from `near` (south of the wall). */
  spotNear(near, rMin = 4, rMax = 14, { y = null } = {}) {
    for (let k = 0; k < 60; k++) {
      const a = rand(0, Math.PI * 2), r = rand(rMin, rMax);
      const x = near.x + Math.cos(a) * r, z = near.z + Math.sin(a) * r;
      if (z < LS.z + WALL_Z + 1.5 && near.z > LS.z + WALL_Z) continue;
      if (Math.hypot(x - LS.x - BOUND.x, z - LS.z - BOUND.z) > BOUND.r - 3) continue;
      const top = y ?? F0;
      const gy = this.g.col.groundHeight(x, z, top + 0.5, 0.6);
      if (Math.abs(gy - top) < 0.05) return V(x, top, z);
    }
    return near.clone();
  }
  /** A free point on the Last Day plaza. */
  spotArena(near = null, rMin = 0, rMax = 99) {
    const A = this.arena(2);
    for (let k = 0; k < 60; k++) {
      const a = rand(0, Math.PI * 2), r = rand(3, A.r);
      const x = A.x + Math.cos(a) * r, z = A.z + Math.sin(a) * r;
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      return V(x, F0, z);
    }
    return V(A.x, F0, A.z + 6);
  }

  // ---------------------------------------------------------------- interactions
  useBeacon(i) {
    const g = this.g;
    if (g.inCombat) { g.popup('Not while fighting — clear the area first', 'warn'); g.audio.play('ui_deny'); return; }
    const why = this.canLoad?.(i);
    if (why) { g.popup(why, 'warn'); g.audio.play('ui_deny'); return; }
    this.loadBeacon(i);
  }
  loadBeacon(i, quiet = false) {
    const g = this.g, b = this.beacons[i];
    if (b.on) return;
    b.on = true;
    b.iconMat.color.set(GOLD); b.baseMat.emissive.set(GOLD); b.ringMat.color.set(GOLD);
    for (const B of this.blocks) if (B.group === i) this.setBlockLoaded(B, true);
    this.drawLoading();
    if (!quiet) {
      g.audio.play('achievement', { pitch: 1.2 });
      g.fx.ring(this.beaconPos(i).setY(F0 + b.y + 0.2), GOLD, 1, 7, 0.8);
      g.fx.burst(this.beaconPos(i).setY(F0 + b.y + 3), 60, GOLD, { speed: 9, size: 0.4 });
      g.flash(0xfff2d0, 0.3);
      g.popup(`LOADING ${this.loadPct}% — ${b.name} loaded`, 'perfect');
      g.profile.stat('beaconsLoaded');
      g.events.emit('beaconLoaded', i);
    }
  }
  setBlockLoaded(B, on) {
    B.mesh.material = on ? B.loaded : B.unloaded;
    if (B.sign) B.sign.visible = on;
  }
  drawLoading() {
    const x = this.loadCanvas.getContext('2d'), w = 512, h = 96;
    x.clearRect(0, 0, w, h);
    const pct = this.loadPct, done = pct >= 100;
    x.fillStyle = 'rgba(8,8,14,0.8)'; x.fillRect(0, 0, w, h);
    x.font = 'bold 34px monospace'; x.textBaseline = 'middle'; x.fillStyle = done ? '#ffd98a' : '#5affd8';
    x.fillText(done ? 'LOADED — CONTINUE' : `LOADING ${pct}%`, 18, 30);
    x.strokeStyle = '#5affd8'; x.strokeRect(18, 58, w - 36, 22);
    x.fillStyle = done ? '#ffd98a' : '#5affd8'; x.fillRect(21, 61, (w - 42) * pct / 100, 16);
    this.loadTex.needsUpdate = true;
  }
  /** Three beacons: the gate onto the bridge opens. */
  openBridge() { this.bridgeOpen = true; this.gateBox.disabled = true; this.gateMesh.visible = false; }

  /** Two-player stairs: one hero on each pad and the stairs load (for good). */
  setStairs(on, quiet = false) {
    const g = this.g;
    this.stairsLoaded = on;
    for (const b of this.stairBoxes) b.disabled = !on;
    for (const m of this.stairMeshes) m.material = on ? this.stairOn : this.stairOff;
    if (on && !quiet) {
      g.audio.play('portalOpen', { pitch: 1.3 });
      for (const m of this.stairMeshes) g.fx.burst(m.position.clone(), 6, TEAL, { speed: 3, size: 0.3 });
      g.popup('2 PLAYERS — the stairs load', 'perfect');
      g.events.emit('stairsLoaded');
    }
  }
  /** Whoever stands on pad i (the hero you control, or the partner holding it). */
  padHolder(i) {
    const g = this.g, P0 = this.pads[i].pos;
    for (const a of [g.player, g.companion]) {
      if (!a?.alive || (a !== g.player && !a.enabled)) continue;
      if (Math.hypot(a.pos.x - P0.x, a.pos.z - P0.z) < 1.7 && Math.abs(a.pos.y - F0) < 0.6) return a;
    }
    return null;
  }
  /** After a switch, the partner left standing on a pad keeps holding it. */
  onSwitch() {
    const g = this.g;
    if (!this.inside || this.stairsLoaded) return;
    const c = g.companion;
    for (const p of this.pads) {
      if (Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 1.8) {
        c.scripted = { to: p.pos.clone(), speed: 3, face: g.player.pos.clone(), padHold: p.i };
        g.popup(`${c.name} holds the ${p.i ? '2P' : '1P'} pad`, 'perfect');
        if (!this._padTip) { this._padTip = true; g.ui.hint(`${c.name} will stay on the pad. Walk ${g.player.name} to the other pad.`, 7); }
        return;
      }
    }
  }
  releaseHold() { const c = this.g.companion; if (c?.scripted?.padHold != null) c.scripted = null; }

  collectToken(i) {
    const g = this.g;
    g.audio.play('pickup', { pitch: 1.4 });
    g.popup(`Lost Token (${this.tokensFound}/6)`, 'perfect');
    g.profile.stat('lostTokens');
    if (g.shardsOn) g.upgrades.add(20, 'Lost Token');
    if (this.tokensFound >= TOKENS.length) g.unlock('lost_tokens');
  }

  /** The reveal: row two of the high score table loads. */
  reveal() { this.revealed = true; this.drawScores(true); }
  /** In the last phase the outer rings of the plaza fall away. */
  breakArena(n) {
    const g = this.g;
    this.arenaBroken = n;
    this.arenaRings.forEach((m, k) => { m.visible = k < this.arenaRings.length - n; });
    this.arenaR = [20, 17, 14][Math.min(2, n)];
    if (g.boss?.kind === 'player2' && g.bossFight) g.col.extraBound = this.arena(0);
  }
  /** A faceless figure (before the reveal) or the friend (after) for cutscenes. */
  showFigure(pos, look, { faceless = true } = {}) {
    const r = new Rig(CHARACTER_LOOKS[faceless ? 'forgottenPlayer' : 'wren']);
    if (faceless) r.ghostify?.(0xe8f0ff, 0.75);
    r.root.position.copy(pos);
    r.root.rotation.y = Math.atan2(look.x - pos.x, look.z - pos.z);
    r.pose(P.idle(0), 1); r.update(0.016);
    this.group.add(r.root);
    return r;
  }

  // ---------------------------------------------------------------- zone switching
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.glitch(0.4);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.2 : 0.8 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'lostsave';
    if (inside) {
      for (const z of ['fractured', 'forgotten', 'temple', 'spored', 'shorts', 'afterlife', 'convergence', 'ascent', 'zeropoint']) if (g[z]?.inside) g[z].setZone('city');
    } else this.releaseHold();
    this.zone = to;
    this.group.visible = inside;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.ground.visible = !inside;
    g.barrier.visible = !inside;
    g.atmo.lostsave = inside ? 1 : 0;
    g.atmo.inLostSave = inside;
    if (inside) g.atmo.rift = g.atmo.riftTarget = 0;
    g.col.floor = inside ? F0 : 0;
    g.col.edgeGuard = false;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (move) {
      const p = inside ? this.spot('landing') : GATE_CITY_LS.clone().add(V(0, 0, -3));
      this.placeHeroes(p, Math.PI);
    }
    g.events.emit('zone', to);
  }

  placeHeroes(p, yaw) {
    const g = this.g, pl = g.player, c = g.companion;
    pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
    if (c.enabled) { c.pos.copy(p).add(V(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
    g.camera.yaw = yaw; g.camera.snap();
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, t = g.time;
    this.cityGate.visible = !!g.unlocks.lostsave && !this.inside && !this.others();
    if (this.cityGate.visible && Math.random() < dt * 3) g.fx.aura(GATE_CITY_LS, 1.4, TEAL, 1, { h: 5.4, rise: 0.6 });
    if (!this.inside) { g.atmo.lostsave = 0; return; }
    for (const b of this.beacons) {
      b.icon.rotation.y += dt * (b.on ? 0.8 : 2.2);
      b.icon.position.y = 3.2 + Math.sin(t * 2 + b.i) * 0.15;
      if (!b.on) b.ringMat.opacity = 0.3 + 0.2 * Math.sin(t * 4 + b.i);
    }
    // the two-player pads
    if (!this.stairsLoaded) {
      const h0 = this.padHolder(0), h1 = this.padHolder(1);
      this.pads[0].ring.material.opacity = h0 ? 0.95 : 0.35 + 0.15 * Math.sin(t * 5);
      this.pads[1].ring.material.opacity = h1 ? 0.95 : 0.35 + 0.15 * Math.sin(t * 5 + 1);
      if (h0 && h1 && h0 !== h1) { this.setStairs(true); this.releaseHold(); }
      // a partner left too far behind gives up the pad
      const c = g.companion;
      if (c?.scripted?.padHold != null && c.pos.distanceTo(g.player.pos) > 60) { this.releaseHold(); g.popup(`${c.name} left the pad to catch up`, 'warn'); }
    } else for (const p of this.pads) p.ring.material.opacity = 0.2;
    for (const B of this.blocks) if (B.mesh.material === B.unloaded) B.unloaded.opacity = 0.55 + 0.15 * Math.sin(t * 3 + B.mesh.position.x);
    this.title.material.opacity = 0.75 + 0.25 * Math.abs(Math.sin(t * 1.5));
    const wren = this.revealed && !g.boss && (g.mode === 'freeroam' || g.mission?.step === 'complete');
    if (wren && !this.wrenFig) { this.wrenFig = this.showFigure(W(ARENA.x - 8.6, F0, ARENA.z - 11.4), W(ARENA.x, F0, ARENA.z + 14), { faceless: false }); this.wrenFig.pose(P.sit(), 1); this.wrenFig.update(0.016); }
    if (this.wrenFig) this.wrenFig.root.visible = wren;
    this.camp.visible = !!this.campOn;
    if (this.campOn) { this.campFlames.forEach((m, i) => { m.scale.y = 1 + Math.sin(t * 9 + i * 2) * 0.2; }); this.light.intensity = 3 + Math.sin(t * 7) * 0.6; }
  }

  // ---------------------------------------------------------------- save
  resetState() {
    for (const b of this.beacons) { b.on = false; if (b.iconMat) { b.iconMat.color.set(0x8a8a96); b.baseMat.emissive.set(0x5a5a6a); b.ringMat.color.set(0x8a8a96); } }
    for (const B of this.blocks) this.setBlockLoaded(B, false);
    this.setStairs(false, true);
    this.bridgeOpen = false; this.gateBox.disabled = false; this.gateMesh.visible = true;
    this.revealed = false; this.drawScores(false);
    this.arenaR = ARENA.r; this.arenaBroken = 0;
    for (const m of this.arenaRings) m.visible = true;
    this.beaconsOpen = false;
    this.canLoad = null;
    this.locked = false;
    this.campOn = false;
    this.drawLoading();
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 10). */
  restoreAll() {
    for (let i = 0; i < this.beacons.length; i++) this.loadBeacon(i, true);
    this.setStairs(true, true); this.openBridge(); this.reveal();
    this.beaconsOpen = true; this.campOn = true;
    // taking the fragments back (Chapter 10) leaves the plaza's outer ring unloaded in free roam
    this.breakArena(this.g.mode === 'freeroam' && this.g.profile?.data.choices?.ch10 === 'stop' ? 1 : 0);
  }
  serialize() { return { zone: this.zone, beacons: this.beacons.filter((b) => b.on).map((b) => b.i), stairs: !!this.stairsLoaded, bridge: !!this.bridgeOpen, revealed: !!this.revealed, open: !!this.beaconsOpen, camp: !!this.campOn }; }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    for (const i of d.beacons || []) this.loadBeacon(i, true);
    if (d.stairs) this.setStairs(true, true);
    if (d.bridge) this.openBridge();
    if (d.revealed) this.reveal();
    this.beaconsOpen = !!d.open;
    this.campOn = !!d.camp;
  }
}

export { W as lsPos, SPOTS as LS_SPOTS, TOKENS as LS_TOKENS, PADS as LS_PADS, WALL_Z as LS_WALL_Z };
