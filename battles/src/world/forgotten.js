import * as THREE from 'three';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from '../entities/rig.js';
import { rng, rand } from '../core/util.js';
import { FD_MEMORIES } from '../data/story4.js';

/**
 * The Forgotten Dimension (Chapter 4): an unfinished reality where deleted
 * timelines end up. Like the Fractured Multiverse it is a pocket level built far
 * from the district (here to the west); slabs of half-built world hang over a
 * grid void. Large parts of it were never rendered: draft bridges, stairs,
 * shelters and save nodes are only wireframes until a hero's energy blast passes
 * through them. Rendered drafts fade back after a while unless they are
 * permanent (save nodes) or someone is standing on them.
 */
export const FD = { x: -420, z: 0, top: 12 }; // surfaces must sit above y 0 (the collision world ignores boxes that do not)
const KILL_Y = FD.top - 10;
export const GATE_CITY_FD = new THREE.Vector3(-48, 0, 48);

// slabs: relative rectangles (top at FD.top unless y is given)
const SLABS = [
  { id: 'edge', name: 'The Loading Edge', x0: -14, x1: 14, z0: 72, z1: 98, theme: 'edge' },
  { id: 'draft', name: 'The Draft District', x0: -40, x1: 40, z0: 0, z1: 58, theme: 'draft' },
  { id: 'archive', name: 'The Memory Archive', x0: -96, x1: -54, z0: 0, z1: 48, theme: 'archive' },
  { id: 'camp', name: 'Jluws and Chaos\'s Camp', x0: -96, x1: -58, z0: -52, z1: -14, theme: 'camp' },
  { id: 'desert', name: 'The Deleted Desert', x0: -44, x1: 44, z0: -100, z1: -14, theme: 'sand' },
  { id: 'todo', name: 'TODO', x0: -120, x1: -110, z0: 30, z1: 40, theme: 'todo', small: true },
];
// draft objects: rendered by energy. kind bridge | block | shelter | node
const DRAFTS = [
  { id: 'b1', kind: 'bridge', x0: -3, x1: 3, z0: 57, z1: 73 },
  { id: 'b2', kind: 'bridge', x0: -55, x1: -39, z0: 22, z1: 28 },
  { id: 'b3', kind: 'bridge', x0: -80, x1: -74, z0: -15, z1: 1 },
  { id: 'b4', kind: 'bridge', x0: -59, x1: -43, z0: -34, z1: -28 },
  { id: 'b5', kind: 'bridge', x0: -3, x1: 3, z0: -15, z1: 1, locked: true }, // the shortcut home, after the King
  { id: 'b6', kind: 'bridge', x0: -111, x1: -95, z0: 33, z1: 37 }, // to the TODO slab
  // draft stairs up to a rooftop in the Draft District
  { id: 's1', kind: 'block', group: 'stairs', x0: 20, x1: 23, z0: 30, z1: 33, top: 1.6 },
  { id: 's2', kind: 'block', group: 'stairs', x0: 20, x1: 23, z0: 26, z1: 29, top: 3.2 },
  { id: 's3', kind: 'block', group: 'stairs', x0: 20, x1: 23, z0: 22, z1: 25, top: 4.8 },
  // Spencer's save nodes (stay rendered)
  { id: 'n1', kind: 'node', x0: -23, x1: -21, z0: 45, z1: 47, top: 3, perm: true },
  { id: 'n2', kind: 'node', x0: 15, x1: 17, z0: 41, z1: 43, top: 3, perm: true },
  { id: 'n3', kind: 'node', x0: 13, x1: 15, z0: 7, z1: 9, top: 3, perm: true },
  // Sandfall shelters around the King's arena
  { id: 'sh1', kind: 'shelter', x0: -2.5, x1: 2.5, z0: -42.5, z1: -37.5, top: 3.4, dur: 26 },
  { id: 'sh2', kind: 'shelter', x0: -18.1, x1: -13.1, z0: -69.5, z1: -64.5, top: 3.4, dur: 26 },
  { id: 'sh3', kind: 'shelter', x0: 13.1, x1: 18.1, z0: -69.5, z1: -64.5, top: 3.4, dur: 26 },
];
const RENDER_DUR = 15;
// grey-box buildings in the Draft District: x, z, w, d, h, label
const BUILDINGS = [
  [-28, 49, 10, 8, 7, 'BLDG_02 (placeholder)'], [-30, 8, 12, 10, 9, 'TODO: windows'], [-16, 52, 6, 6, 4, 'kiosk_final_v2'],
  [30, 26, 12, 14, 6.4, 'shop_A — no interior'], [28, 50, 10, 10, 11, 'BLDG_07'], [26, 6, 10, 8, 5, 'bus_stop (unfinished)'],
];
// abandoned memory screens: relative x, z, yaw and the ghosts that replay in front of them
const SCREENS = [
  { id: 'shop', x: -12, z: 16, yaw: Math.PI / 2, ghosts: [['bryar', 3.5, 0, -Math.PI / 2, 'relaxed'], ['colton', 6, 0.6, Math.PI / 2, 'idle']], props: 'counter' },
  { id: 'party', x: -62, z: 40, yaw: -Math.PI / 2, ghosts: [['colton', -4, -1.6, 0.3, 'victory'], ['isaiah', -6, 1.4, 2.6, 'idle'], ['spencer', -2.6, 1.6, -2.2, 'relaxed'], ['boadie', -6.4, -1.5, 0.9, 'idle']], props: 'table' },
  { id: 'training', x: -90, z: 12, yaw: Math.PI / 2, ghosts: [['paisley', 4, -1.5, 0.9, 'cross'], ['spencer', 6.6, 0.8, -2.2, 'palm'], ['boadie', 4.6, 2.2, 2.6, 'block']] },
  { id: 'deletion', x: -92, z: -46, yaw: Math.PI / 4, ghosts: [['hollowCitizen', 3, 2.6, 0.6, 'relaxed'], ['hollowCitizen', 4.6, 4, 2.4, 'idle'], ['hollowCitizen', 2, 4.4, 1.2, 'relaxed']], wave: true },
  { id: 'faceless', x: -115, z: 37.5, yaw: 0, ghosts: [['faceless', 0, 2.4, Math.PI, 'idle']] },
];
// Lost Save Files (this world's collectible): relative x, height above the surface, z
const SAVES = [[30, 7.6, 26], [12, 1.2, 96], [-93, 1.2, 2], [-89, 1.2, -21], [2, 3.6, -96], [-112.5, 1.2, 32]];
// Paisley's archive: four plinths (one Paisley is real)
const MIRAGES = [[-84, 34], [-66, 34], [-84, 14], [-66, 14]];
const MIRAGE_NAMES = ['Paisley (1)', 'Paisley_copy', 'paisley_FINAL_v2'];
// where people stand: Spencer's cage, Boadie's ward, the camp fire
const SPOTS = { cage: [0, 28], ward: [-34, -28], fire: [-77, -33], king: [0, -58] };
const CAMP_SEATS = { jluws: [-80, -31, 2.2], chaos: [-74, -31, -2.2], spencer: [-77, -29.5, Math.PI], paisley: [-79.5, -35.5, 0.6], boadie: [-74.5, -35.5, -0.6] };
const TEX = {
  edge: ['#d4d8e0', '#c4c8d2', '#8a9ab8'], draft: ['#b8bcc6', '#aeb2bc', '#7a8aa8'], archive: ['#5a5466', '#4e4a5a', '#b09aff'],
  camp: ['#6a5e4e', '#5e5444', '#ffb060'], sand: ['#c8a868', '#bc9a5a', '#e8c888'], todo: ['#ff00ff', '#000000', '#ffffff'],
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(FD.x + x, y, FD.z + z);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function topTexture(theme, seed) {
  const [base, alt, line] = TEX[theme];
  return canvasTex(128, 128, (x) => {
    const R = rng(seed);
    if (theme === 'todo') {
      // the classic missing-texture checkerboard
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? base : alt; x.fillRect(i * 16, j * 16, 16, 16); }
      return;
    }
    x.fillStyle = base; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 200; i++) { x.fillStyle = R() < 0.5 ? alt : base; const s = 2 + R() * 5; x.fillRect(R() * 128, R() * 128, s, s); }
    x.strokeStyle = line; x.globalAlpha = theme === 'sand' ? 0.35 : 0.6; x.lineWidth = 1;
    if (theme === 'sand') {
      for (let k = 0; k < 8; k++) { x.beginPath(); const y0 = R() * 128; x.moveTo(0, y0); for (let s = 0; s <= 8; s++) x.lineTo(s * 16, y0 + Math.sin(s * 0.9 + k) * 4); x.stroke(); }
    } else {
      // a level-editor grid
      for (let k = 0; k <= 128; k += 32) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 128); x.moveTo(0, k); x.lineTo(128, k); x.stroke(); }
    }
  });
}
function wrapTex(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
/** A floating text label (always faces the camera). */
function label(text, color = '#cfe0ff', scale = 1, bg = 'rgba(10,14,24,0.55)') {
  const tex = canvasTex(256, 48, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.font = 'bold 22px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = color; c.fillText(text, w / 2, h / 2 + 1);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(3.2 * scale, 0.6 * scale, 1);
  return s;
}

export class Forgotten {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.slabs = {};
    this.drafts = {};
    this.locked = false;
    this.storm = 0;
    this.npcs = {};
    this.npcState = {};
    this.viewed = new Set();
    this.mirage = { on: false, solved: false, real: 2, broken: new Set(), rigs: [], labels: [] };
    this.screens = [];
    this.playing = null;
    this.decor = [];
    this.lastSafe = W(0, FD.top, 88);
    this.build();
    this.buildGates();
    this.addItems();
    this.resetState();
  }

  get inside() { return this.zone === 'forgotten'; }

  // ---------------------------------------------------------------- construction
  build() {
    const g = this.g, grp = this.group;
    const underMat = new THREE.MeshStandardMaterial({ color: 0x8a90a0, roughness: 0.9, flatShading: true });
    this.underMat = underMat;
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x5a7aa8, transparent: true, opacity: 0.6 });
    this.edgeMat = edgeMat;
    SLABS.forEach((S, n) => {
      const w = S.x1 - S.x0, d = S.z1 - S.z0, cx = FD.x + (S.x0 + S.x1) / 2, cz = FD.z + (S.z0 + S.z1) / 2;
      const y = S.y ?? FD.top;
      const tex = wrapTex(topTexture(S.theme, 400 + n), w / 8, d / 8);
      const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: S.theme === 'sand' ? 1 : 0.85, emissive: S.theme === 'todo' ? 0x401040 : 0x000000, emissiveIntensity: 0.4 });
      const slabGeo = new THREE.BoxGeometry(w, 2, d);
      const slab = new THREE.Mesh(slabGeo, [underMat, underMat, topMat, underMat, underMat, underMat]);
      slab.position.set(cx, y - 1, cz);
      slab.receiveShadow = true;
      grp.add(slab);
      // unfinished underside: the slab is drawn as a wireframe below its top
      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 6, d)), edgeMat);
      wire.position.set(cx, y - 5, cz);
      grp.add(wire);
      const box = g.col.add({ minX: cx - w / 2, maxX: cx + w / 2, minY: y - 2, maxY: y, minZ: cz - d / 2, maxZ: cz + d / 2, fd: true });
      this.slabs[S.id] = { ...S, y, box, cx, cz, w, d };
    });
    this.buildDrafts();
    this.buildSetPieces();
    this.buildSky();
  }

  buildDrafts() {
    const g = this.g, grp = this.group;
    const wireMat = new THREE.LineBasicMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.9 });
    const fillMat = new THREE.MeshBasicMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.07, depthWrite: false });
    const bridgeTex = wrapTex(canvasTex(64, 64, (c) => { c.fillStyle = '#7a8090'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#6a7080'; for (let y = 0; y < 64; y += 16) c.fillRect(0, y, 64, 2); c.fillStyle = '#9ad0ff'; c.fillRect(0, 0, 2, 64); c.fillRect(62, 0, 2, 64); }), 1, 4);
    for (const D of DRAFTS) {
      const w = D.x1 - D.x0, d = D.z1 - D.z0;
      const top = D.top ?? FD.top;
      const h = D.kind === 'bridge' ? 0.6 : D.kind === 'shelter' ? 0.25 : top;
      const cy = D.kind === 'bridge' ? -0.3 : D.kind === 'shelter' ? top : top / 2; // relative to the slab surface
      const cx = FD.x + (D.x0 + D.x1) / 2, cz = FD.z + (D.z0 + D.z1) / 2;
      const wire = new THREE.Group();
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), wireMat.clone());
      outline.position.set(0, cy, 0);
      const fill = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), fillMat);
      fill.position.set(0, cy, 0);
      wire.add(outline, fill);
      let solidMat;
      if (D.kind === 'bridge') solidMat = new THREE.MeshStandardMaterial({ map: bridgeTex.clone(), roughness: 0.7, metalness: 0.1, transparent: true, opacity: 1 });
      else if (D.kind === 'node') solidMat = new THREE.MeshStandardMaterial({ color: 0x1a2a30, roughness: 0.4, metalness: 0.5, emissive: 0x3affd8, emissiveIntensity: 0.35, transparent: true });
      else if (D.kind === 'shelter') solidMat = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.9, emissive: 0x9ad0ff, emissiveIntensity: 0.12, transparent: true, side: THREE.DoubleSide });
      else solidMat = new THREE.MeshStandardMaterial({ color: 0xa8b0c0, roughness: 0.7, emissive: 0x9ad0ff, emissiveIntensity: 0.08, transparent: true });
      if (D.kind === 'bridge') solidMat.map.repeat.set(1, d > w ? d / 3 : 1);
      const solid = new THREE.Group();
      const main = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solidMat);
      main.position.y = cy;
      main.castShadow = D.kind !== 'bridge'; main.receiveShadow = true;
      solid.add(main);
      if (D.kind === 'shelter' || D.kind === 'node') {
        // shelter posts / the save icon on a node
        if (D.kind === 'shelter') {
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, top, 0.25), solidMat);
            post.position.set(sx * (w / 2 - 0.3), top / 2, sz * (d / 2 - 0.3));
            solid.add(post);
            const wp = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.25, top, 0.25)), outline.material);
            wp.position.copy(post.position);
            wire.add(wp);
          }
        } else {
          const icon = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial({ color: 0x3affd8 }));
          icon.position.y = top + 0.8;
          solid.add(icon);
          solid.userData.icon = icon;
        }
      }
      const root = new THREE.Group();
      root.position.set(cx, FD.top, cz);
      root.add(wire, solid);
      solid.visible = false;
      grp.add(root);
      let box = null;
      if (D.kind === 'bridge') box = g.col.add({ minX: FD.x + D.x0, maxX: FD.x + D.x1, minY: FD.top - 0.6, maxY: FD.top, minZ: FD.z + D.z0, maxZ: FD.z + D.z1, fd: true, bridge: true });
      else if (D.kind === 'block' || D.kind === 'node') box = g.col.add({ minX: FD.x + D.x0, maxX: FD.x + D.x1, minY: FD.top, maxY: FD.top + top, minZ: FD.z + D.z0, maxZ: FD.z + D.z1, fd: true });
      if (box) box.disabled = true;
      this.drafts[D.id] = { ...D, w, d, cx, cz, top, root, wire, outline, solid, main, solidMat, box, on: false, r: 0, t: 0, locked: !!D.locked, perm: !!D.perm, longAxis: d > w ? 'z' : 'x' };
    }
  }

  /** Environmental storytelling: a world somebody stopped building. */
  buildSetPieces() {
    const g = this.g, grp = this.group, T = FD.top;
    const add = (geo, mat, x, y, z, rot) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rot) m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
    const solid = (x0, x1, y0, y1, z0, z1) => g.col.add({ minX: FD.x + x0, maxX: FD.x + x1, minY: y0, maxY: y1, minZ: FD.z + z0, maxZ: FD.z + z1, fd: true });
    const grey = new THREE.MeshStandardMaterial({ color: 0xb4b8c2, roughness: 0.85 });
    const checker = new THREE.MeshStandardMaterial({ map: wrapTex(topTexture('todo', 1), 2, 2), roughness: 0.8, emissive: 0x200820, emissiveIntensity: 0.5 });
    // --- the Loading Edge: a platform with a progress bar stuck at 99%
    const barBack = add(new THREE.BoxGeometry(8, 0.8, 0.2), new THREE.MeshStandardMaterial({ color: 0x20242e }), FD.x, T + 3.2, FD.z + 76.5);
    const barFill = add(new THREE.BoxGeometry(7.6 * 0.99, 0.5, 0.22), new THREE.MeshBasicMaterial({ color: 0x5aa8ff }), FD.x - 7.6 * 0.005, T + 3.2, FD.z + 76.5);
    barBack.castShadow = barFill.castShadow = false;
    this.loadBar = barFill;
    for (const sx of [-3.8, 3.8]) add(new THREE.BoxGeometry(0.2, 3, 0.2), grey, FD.x + sx, T + 1.5, FD.z + 76.5);
    const l99 = label('LOADING… 99%', '#9ad0ff', 1.1); l99.position.set(FD.x, T + 4.3, FD.z + 76.5); grp.add(l99);
    // --- the Draft District: grey boxes, missing textures, labels where details should be
    BUILDINGS.forEach(([x, z, w, d, h, text], i) => {
      const mats = [grey, grey, grey, grey, grey, grey];
      if (i % 2 === 0) mats[4] = checker; // one face never got its texture
      const b = add(new THREE.BoxGeometry(w, h, d), mats, FD.x + x, T + h / 2, FD.z + z);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), this.edgeMat);
      e.position.copy(b.position); grp.add(e);
      solid(x - w / 2, x + w / 2, T, T + h, z - d / 2, z + d / 2);
      const l = label(text, '#cfe0ff', 0.9); l.position.set(FD.x + x, T + h + 1.1, FD.z + z); grp.add(l);
    });
    // NPC spawn markers: pink capsules where people were supposed to be
    const spawnMat = new THREE.MeshBasicMaterial({ color: 0xff5ad8, wireframe: true, transparent: true, opacity: 0.6 });
    const capGeo = new THREE.CapsuleGeometry(0.35, 1.1, 3, 8);
    for (const [x, z] of [[-8, 40], [9, 47], [-4, 6], [8, 18], [-22, 30], [34, 40]]) {
      const m = add(capGeo, spawnMat, FD.x + x, T + 0.9, FD.z + z); m.castShadow = false;
      if (x === -8) { const l = label('NPC_SPAWN_03', '#ff9ae8', 0.7); l.position.set(FD.x + x, T + 2.3, FD.z + z); grp.add(l); }
      this.decor.push({ m, bob: true, y: T + 0.9, ph: x * 0.3 });
    }
    // Spencer's corrupted save: a glitching cube cage in the middle of the district
    const [cgx, cgz] = SPOTS.cage;
    const cage = new THREE.Group();
    const cageEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3, 3.4, 3)), new THREE.LineBasicMaterial({ color: 0xff4a8a }));
    cageEdges.position.y = 1.7;
    const cageFill = new THREE.Mesh(new THREE.BoxGeometry(3, 3.4, 3), new THREE.MeshBasicMaterial({ color: 0xff4a8a, transparent: true, opacity: 0.12, depthWrite: false }));
    cageFill.position.y = 1.7;
    cage.add(cageEdges, cageFill);
    this.glitchBits = [];
    for (let i = 0; i < 10; i++) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(rand(0.3, 0.9), rand(0.1, 0.3)), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x3affd8 : 0xff4a8a, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
      cage.add(q); this.glitchBits.push(q);
    }
    const cl = label('save_spencer.dat — CORRUPTED', '#ff9aba', 1); cl.position.y = 4.2; cage.add(cl);
    cage.position.copy(W(cgx, T, cgz));
    grp.add(cage);
    this.cage = cage;
    this.cageBox = solid(cgx - 1.5, cgx + 1.5, T, T + 3.4, cgz - 1.5, cgz + 1.5);
    // --- the Memory Archive: shelves of tapes and Paisley's plinths
    const shelfMat = new THREE.MeshStandardMaterial({ map: canvasTex(64, 64, (c) => { c.fillStyle = '#2a2634'; c.fillRect(0, 0, 64, 64); const R = rng(9); for (let y = 2; y < 64; y += 10) for (let x = 2; x < 62; x += 5) { c.fillStyle = ['#b09aff', '#6a5aa8', '#e8e4ff', '#4a4060'][Math.floor(R() * 4)]; c.fillRect(x, y, 3, 7); } }), roughness: 0.8 });
    for (const [x, z, len] of [[-90, 24, 30], [-60, 24, 14]]) {
      add(new THREE.BoxGeometry(1.4, 3, len), shelfMat, FD.x + x, T + 1.5, FD.z + z);
      solid(x - 0.7, x + 0.7, T, T + 3, z - len / 2, z + len / 2);
    }
    for (const [x, z] of [[-75, 44], [-75, 4]]) {
      add(new THREE.BoxGeometry(14, 3, 1.4), shelfMat, FD.x + x, T + 1.5, FD.z + z);
      solid(x - 7, x + 7, T, T + 3, z - 0.7, z + 0.7);
    }
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x3a3448, roughness: 0.5, metalness: 0.3, emissive: 0xff7ad8, emissiveIntensity: 0.12 });
    for (const [x, z] of MIRAGES) { add(new THREE.CylinderGeometry(1.2, 1.4, 0.4, 16), plinthMat, FD.x + x, T + 0.2, FD.z + z); solid(x - 1.2, x + 1.2, T, T + 0.4, z - 1.2, z + 1.2); }
    // --- the camp: a fire, two tents, logs and the names scratched into a stone
    const [fx, fz] = SPOTS.fire;
    add(new THREE.CylinderGeometry(1.1, 1.3, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 1 }), FD.x + fx, T + 0.15, FD.z + fz);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85 });
    this.flames = [];
    for (let i = 0; i < 3; i++) { const f = add(new THREE.ConeGeometry(0.35 - i * 0.08, 1.2 - i * 0.2, 6), flameMat, FD.x + fx + (i - 1) * 0.25, T + 0.8, FD.z + fz + (i % 2) * 0.2); f.castShadow = false; this.flames.push(f); }
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.9 });
    for (const [dx, dz, ry] of [[0, 3.6, 0], [0, -3.6, 0], [3.6, 0, Math.PI / 2], [-3.6, 0, Math.PI / 2]]) add(new THREE.CylinderGeometry(0.28, 0.28, 2.6, 8), wood, FD.x + fx + dx, T + 0.28, FD.z + fz + dz, [0, ry, Math.PI / 2]);
    const tentMat = [new THREE.MeshStandardMaterial({ color: 0x3a4a8a, roughness: 0.9, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0x8a2a3a, roughness: 0.9, side: THREE.DoubleSide })];
    for (const [x, z, ry, m] of [[-89, -21, 0.3, 0], [-65, -21, -0.4, 1]]) {
      const tent = add(new THREE.ConeGeometry(2.6, 3, 4, 1, true), tentMat[m], FD.x + x, T + 1.5, FD.z + z, [0, ry + Math.PI / 4, 0]);
      tent.castShadow = true;
    }
    const nameStone = add(new THREE.BoxGeometry(3.2, 1.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x8a8a90, roughness: 0.8 }), FD.x - 77, T + 0.8, FD.z - 44);
    solid(-78.6, -75.4, T, T + 1.6, -44.25, -43.75);
    const names = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.4), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(256, 120, (c) => {
      c.strokeStyle = '#2a2a30'; c.lineWidth = 3; c.font = 'bold 30px monospace'; c.fillStyle = '#2a2a30';
      for (let k = 0; k < 3; k++) { const y = 30 + k * 34; c.globalAlpha = 0.35 + k * 0.3; c.fillText('JLUWS', 10 + k * 6, y); c.fillText('CHAOS', 136 - k * 4, y); if (k < 2) { c.beginPath(); c.moveTo(6 + k * 6, y - 10); c.lineTo(110 + k * 6, y - 8); c.moveTo(132, y - 9); c.lineTo(240, y - 11); c.stroke(); } }
    }) }));
    names.position.set(nameStone.position.x, nameStone.position.y, nameStone.position.z + 0.26);
    grp.add(names);
    // --- the Deleted Desert: dunes, sunken pillars, a buried sign and the King's throne
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xc8a868, roughness: 1 });
    const R = rng(44);
    for (let i = 0; i < 14; i++) {
      const x = R.range(-40, 40), z = R.range(-96, -18);
      if (Math.hypot(x - SPOTS.king[0], z - SPOTS.king[1]) < 31 || Math.hypot(x - SPOTS.ward[0], z - SPOTS.ward[1]) < 9) continue;
      const dune = add(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), sandMat, FD.x + x, T - 0.05, FD.z + z);
      dune.scale.set(R.range(3, 7), R.range(0.6, 1.4), R.range(2.5, 5)); dune.rotation.y = R() * 3; dune.castShadow = false;
    }
    const stone = new THREE.MeshStandardMaterial({ color: 0xb09060, roughness: 0.9, flatShading: true });
    for (const [x, z, h, tilt] of [[-36, -80, 5, 0.2], [36, -84, 7, -0.15], [34, -24, 4, 0.3], [-20, -94, 6, 0]]) {
      add(new THREE.CylinderGeometry(0.9, 1.1, h, 8), stone, FD.x + x, T + h / 2 - 0.4, FD.z + z, [tilt, 0, tilt * 0.6]);
      solid(x - 0.9, x + 0.9, T, T + h * 0.9, z - 0.9, z + 0.9);
    }
    const sign = add(new THREE.BoxGeometry(3, 1.2, 0.12), new THREE.MeshStandardMaterial({ map: canvasTex(128, 48, (c) => { c.fillStyle = '#2a6a3a'; c.fillRect(0, 0, 128, 48); c.fillStyle = '#fff'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.fillText('BATTLE CITY  12', 64, 22); c.font = '10px sans-serif'; c.fillText('(deleted)', 64, 38); }) }), FD.x + 30, T + 1, FD.z - 40, [0.25, -0.5, 0.18]);
    sign.castShadow = true;
    // throne: three steps and a high seat facing the arena
    for (let k = 0; k < 3; k++) { add(new THREE.BoxGeometry(10 - k * 2.4, 1.2, 4 - k * 0.6), stone, FD.x, T + 0.6 + k * 1.2, FD.z - 95 - k * 0.3); solid(-(10 - k * 2.4) / 2, (10 - k * 2.4) / 2, T, T + 1.2 * (k + 1), -95 - k * 0.3 - (2 - k * 0.3), -95 - k * 0.3 + (2 - k * 0.3)); }
    add(new THREE.BoxGeometry(2.4, 5, 0.6), stone, FD.x, T + 6, FD.z - 97);
    // the giant hourglass over the arena (it turns in the King's last phase)
    const hg = new THREE.Group();
    const glass = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
    const sandIn = new THREE.MeshBasicMaterial({ color: 0xffc860 });
    const topC = new THREE.Mesh(new THREE.ConeGeometry(4, 6, 12, 1, true), glass); topC.position.y = 3; topC.rotation.x = Math.PI;
    const botC = new THREE.Mesh(new THREE.ConeGeometry(4, 6, 12, 1, true), glass); botC.position.y = -3;
    const sandTop = new THREE.Mesh(new THREE.ConeGeometry(3, 4, 12), sandIn); sandTop.position.y = 2.2; sandTop.rotation.x = Math.PI;
    const sandBot = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.4, 12), sandIn); sandBot.position.y = -4.6;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x6a4a24, metalness: 0.6, roughness: 0.4, emissive: 0xffc040, emissiveIntensity: 0.15 });
    for (const y of [6.2, -6.2]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.4, 16), frameMat); d.position.y = y; hg.add(d); }
    hg.add(topC, botC, sandTop, sandBot);
    hg.position.copy(W(SPOTS.king[0], T + 24, SPOTS.king[1]));
    grp.add(hg);
    this.hourglass = { g: hg, top: sandTop, bot: sandBot, fill: 0 };
    // the TODO slab: a note pinned to nothing
    const note = add(new THREE.PlaneGeometry(2.2, 1.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: canvasTex(200, 110, (c) => { c.fillStyle = '#fff6a8'; c.fillRect(0, 0, 200, 110); c.fillStyle = '#2a2a2a'; c.font = 'bold 20px monospace'; c.fillText('// TODO:', 14, 36); c.fillText('finish this', 14, 64); c.fillText('world', 14, 90); }) }), FD.x - 112, T + 1.8, FD.z + 39.4, [0, Math.PI, 0]);
    note.castShadow = false;
    // memory screens
    const frameM = new THREE.MeshStandardMaterial({ color: 0x1a1c24, roughness: 0.4, metalness: 0.5 });
    SCREENS.forEach((S, i) => {
      const data = FD_MEMORIES.find((m) => m.id === S.id);
      const scr = new THREE.Group();
      const back = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 0.15), frameM);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.8), new THREE.MeshBasicMaterial({ map: this.screenTexture(data.title, i) }));
      face.position.z = 0.08;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 0.16), frameM); leg.position.y = -1.8;
      scr.add(back, face, leg);
      scr.position.copy(W(S.x, T + 2.6, S.z));
      scr.rotation.y = S.yaw;
      grp.add(scr);
      if (S.props === 'counter') { add(new THREE.BoxGeometry(1, 1.1, 3), grey, FD.x + S.x + 4.6, T + 0.55, FD.z + S.z); solid(S.x + 4.1, S.x + 5.1, T, T + 1.1, S.z - 1.5, S.z + 1.5); }
      if (S.props === 'table') { add(new THREE.CylinderGeometry(1.2, 1.2, 0.9, 14), grey, FD.x + S.x - 4.4, T + 0.45, FD.z + S.z); add(new THREE.CylinderGeometry(0.4, 0.45, 0.4, 10), new THREE.MeshStandardMaterial({ color: 0xffe0f0, emissive: 0xff9ae8, emissiveIntensity: 0.2 }), FD.x + S.x - 4.4, T + 1.1, FD.z + S.z); solid(S.x - 5.6, S.x - 3.2, T, T + 0.9, S.z - 1.2, S.z + 1.2); }
      this.screens.push({ ...S, data, face, scr, rigs: null, i });
    });
  }

  screenTexture(title, seed) {
    return canvasTex(256, 148, (c, w, h) => {
      const R = rng(700 + seed);
      c.fillStyle = '#0c1018'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(154,208,255,${0.03 + R() * 0.05})`; c.fillRect(0, y, w, 1); }
      c.fillStyle = 'rgba(154,208,255,0.18)';
      for (let k = 0; k < 4; k++) { const x = 40 + k * 46 + R() * 10; c.beginPath(); c.arc(x, 78, 10, 0, Math.PI * 2); c.fill(); c.fillRect(x - 8, 88, 16, 30); }
      c.fillStyle = '#9ad0ff'; c.font = 'bold 13px monospace'; c.fillText(title, 10, 20);
      c.fillStyle = '#ff6a9a'; c.fillText('▶ PRESS G TO REPLAY', 10, h - 12);
    });
  }

  buildSky() {
    const grp = this.group;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false,
      uniforms: { uStorm: { value: 0 }, uTime: this.g.uniforms.uTime },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uStorm, uTime; varying vec3 vP;
        void main(){
          vec3 d = normalize(vP);
          vec3 top = vec3(0.74, 0.79, 0.87), hor = vec3(0.90, 0.92, 0.95), bot = vec3(0.16, 0.18, 0.24);
          vec3 c = d.y > 0.0 ? mix(hor, top, pow(d.y, 0.6)) : mix(hor, bot, pow(-d.y, 0.45));
          vec2 uv = vec2(atan(d.z, d.x) * 7.6394, asin(clamp(d.y, -1.0, 1.0)) * 7.6394);
          vec2 q = abs(fract(uv) - 0.5) / fwidth(uv);
          float line = 1.0 - clamp(min(q.x, q.y) - 0.5, 0.0, 1.0);
          float scan = 0.5 + 0.5 * sin(uv.y * 0.6 - uTime * 0.6);
          c = mix(c, vec3(0.42, 0.55, 0.78), line * (0.35 + 0.15 * scan) * (1.0 - smoothstep(0.6, 1.0, abs(d.y))));
          c = mix(c, vec3(0.78, 0.6, 0.36), uStorm * 0.75);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 20), mat);
    dome.position.set(FD.x - 30, FD.top, FD.z);
    dome.frustumCulled = false;
    grp.add(dome);
    this.skyMat = mat;
    // unfinished terrain on the horizon and drifting wireframe shapes
    const R = rng(808);
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x8a9ab8, wireframe: true, transparent: true, opacity: 0.35, fog: false });
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x9aa2b2, roughness: 1, flatShading: true });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + R() * 0.2, r = R.range(190, 240);
      const h = R.range(25, 70);
      const hill = new THREE.Mesh(new THREE.ConeGeometry(R.range(25, 45), h, 5), i % 3 ? hillMat : ghostMat);
      hill.position.set(FD.x - 30 + Math.cos(a) * r, FD.top - 40 + h / 2, FD.z + Math.sin(a) * r);
      grp.add(hill);
    }
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), ghostMat);
      const a = R() * Math.PI * 2, r = R.range(140, 180);
      m.scale.setScalar(R.range(4, 12));
      m.userData = { a, r, y: FD.top + R.range(-30, 50), sp: R.range(0.004, 0.012) * (R() < 0.5 ? -1 : 1) };
      grp.add(m);
      this.decor.push({ m, orbit: true });
    }
  }

  buildGates() {
    const g = this.g;
    const make = () => {
      const grp = new THREE.Group();
      const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.4, 4.6, 0.4)), new THREE.LineBasicMaterial({ color: 0x9ad0ff }));
      frame.position.y = 2.3;
      const gridTex = wrapTex(canvasTex(64, 64, (c) => { c.fillStyle = '#dfe6f2'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#7a9ac8'; c.lineWidth = 2; c.strokeRect(0, 0, 64, 64); }), 3, 4);
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.4), new THREE.MeshBasicMaterial({ map: gridTex, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
      fill.position.y = 2.3;
      const l = label('LOADING…', '#9ad0ff', 0.9); l.position.y = 5.2;
      grp.add(frame, fill, l);
      grp.userData.tex = gridTex;
      return grp;
    };
    this.cityGate = make();
    this.cityGate.position.copy(GATE_CITY_FD);
    this.cityGate.rotation.y = -Math.PI / 4;
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.fdGate = make();
    this.fdGate.position.copy(W(0, FD.top, 96));
    this.group.add(this.fdGate);
  }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'draftGateCity', kind: 'terminal', pos: GATE_CITY_FD.clone(), radius: 3, repeat: true, prompt: 'Step through the draft gate',
      active: () => !!g.unlocks.forgotten && !this.inside && !g.lab.inside && !g.fractured.inside && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('forgotten') });
    s.add({ id: 'draftGateFd', kind: 'terminal', pos: W(0, FD.top, 95), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    s.add({ id: 'todo', kind: 'secret', pos: W(-112, FD.top, 38.6), radius: 2.4, prompt: 'Read the note', active: () => this.inside });
    // memory screens (replayable)
    for (const S of this.screens) {
      s.add({ id: 'fdmem_' + S.id, kind: 'terminal', pos: W(S.x, FD.top, S.z), radius: 3, repeat: true, prompt: `Replay ${S.data.title}`,
        active: () => this.inside && !this.playing && !g.inCombat, onUse: () => this.playMemory(S) });
    }
    // Lost Save Files
    const diskTex = canvasTex(32, 32, (c) => { c.fillStyle = '#2a4a8a'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#d8d8e0'; c.fillRect(7, 0, 18, 11); c.fillStyle = '#f4f4f4'; c.fillRect(5, 16, 22, 14); c.fillStyle = '#2a4a8a'; c.fillRect(19, 2, 4, 7); });
    SAVES.forEach(([x, y, z], i) => {
      const m = new THREE.Group();
      const disk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.06), new THREE.MeshBasicMaterial({ map: diskTex }));
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0x9ad0ff, side: THREE.DoubleSide }));
      m.add(disk, halo);
      m.position.copy(W(x, FD.top + y, z));
      s.add({ id: 'fdsave' + i, kind: 'memory', pos: m.position.clone(), radius: 1.5, auto: true, mesh: m, bob: true, active: () => this.inside, onUse: () => this.collectSave(i) });
    });
    // Paisley's mirages: interact with each figure
    MIRAGES.forEach(([x, z], k) => {
      s.add({ id: 'mirage' + k, kind: 'terminal', pos: W(x, FD.top + 0.4, z), radius: 2.6, repeat: true, prompt: 'Talk to Paisley',
        active: () => this.inside && this.mirage.on && !this.mirage.solved && !this.mirage.broken.has(k), onUse: () => this.pickMirage(k) });
    });
  }

  // ---------------------------------------------------------------- characters
  /** Story NPCs are plain rigs posed in the world (not actors: nothing can hurt them). */
  ensureNpcs() {
    if (this.npcs.spencer) return;
    for (const id of ['spencer', 'paisley', 'boadie', 'jluws', 'chaos']) {
      const r = new Rig(CHARACTER_LOOKS[id]);
      r.root.visible = false;
      this.group.add(r.root);
      this.npcs[id] = { rig: r, pose: 'idle', ph: Math.random() * 6 };
    }
    for (let k = 0; k < 3; k++) {
      const r = new Rig(CHARACTER_LOOKS.paisley);
      r.root.visible = false;
      this.group.add(r.root);
      this.mirage.rigs.push(r);
    }
    MIRAGES.forEach(() => { const l = label('', '#ff9ae8', 0.8); l.visible = false; this.group.add(l); this.mirage.labels.push(l); });
    // Boadie's ward dome
    const ward = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7affa0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ward.position.copy(W(SPOTS.ward[0], FD.top, SPOTS.ward[1]));
    ward.visible = false;
    this.group.add(ward);
    this.wardDome = ward;
  }

  /** Put a story NPC somewhere: 'cage' | 'archive' | 'ward' | 'camp' | 'hidden'. */
  placeNpc(id, where) {
    this.ensureNpcs();
    const n = this.npcs[id];
    this.npcState[id] = where;
    const r = n.rig;
    r.root.visible = where !== 'hidden';
    let p = null, yaw = 0, pose = 'idle';
    if (where === 'camp') { const s = CAMP_SEATS[id]; p = W(s[0], FD.top, s[1]); yaw = s[2]; pose = 'sit'; }
    else if (where === 'cage') { p = W(SPOTS.cage[0], FD.top, SPOTS.cage[1]); yaw = 0; pose = 'down'; }
    else if (where === 'archive') { const [x, z] = MIRAGES[this.mirage.real]; p = W(x, FD.top + 0.4, z); yaw = Math.atan2(-(x + 75), -(z - 24)); pose = 'idle'; }
    else if (where === 'ward') { p = W(SPOTS.ward[0], FD.top, SPOTS.ward[1]); yaw = Math.PI / 2; pose = 'cast'; }
    if (p) { r.root.position.copy(p); r.root.rotation.y = yaw; }
    n.pose = pose;
    this.posePeople(0, true);
    if (id === 'paisley') this.layoutMirages();
  }
  npcPos(id) { return this.npcs[id]?.rig.root.position.clone(); }

  layoutMirages() {
    const M = this.mirage;
    let fake = 0;
    MIRAGES.forEach(([x, z], k) => {
      const lbl = M.labels[k];
      const showing = this.npcState.paisley === 'archive' && !M.solved;
      if (k === M.real) {
        lbl.visible = showing;
        if (showing) this.setLabel(lbl, 'Paisley');
        lbl.position.copy(W(x, FD.top + 3, z));
        return;
      }
      const r = M.rigs[fake];
      const broken = M.broken.has(k);
      r.root.visible = showing && !broken;
      r.root.position.copy(W(x, FD.top + 0.4, z));
      r.root.rotation.y = Math.atan2(-(x + 75), -(z - 24));
      lbl.visible = showing && !broken;
      if (lbl.visible) this.setLabel(lbl, MIRAGE_NAMES[fake]);
      lbl.position.copy(W(x, FD.top + 3, z));
      r.userData = { k };
      fake++;
    });
  }
  setLabel(sprite, text) {
    if (sprite.userData.text === text) return;
    sprite.userData.text = text;
    sprite.material.map?.dispose();
    sprite.material.map = canvasTex(256, 48, (c, w, h) => { c.fillStyle = 'rgba(30,10,30,0.6)'; c.fillRect(0, 0, w, h); c.font = 'bold 22px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb0f0'; c.fillText(text, w / 2, h / 2 + 1); });
    sprite.material.needsUpdate = true;
  }

  /** Paisley's puzzle: talking to (or shooting) a copy breaks it; the real one is rescued. */
  pickMirage(k) {
    const g = this.g, M = this.mirage;
    if (!M.on || M.solved || M.broken.has(k)) return;
    if (k === M.real) {
      M.solved = true;
      M.on = false;
      this.layoutMirages();
      g.fx.burst(W(MIRAGES[k][0], FD.top + 1.4, MIRAGES[k][1]), 30, 0xff9ae8, { speed: 6, tri: true });
      g.audio.play('fragment');
      g.mission?.event('paisleyFound');
      g.events.emit('paisleyFound');
      return;
    }
    M.broken.add(k);
    const p = W(MIRAGES[k][0], FD.top + 1.2, MIRAGES[k][1]);
    g.fx.burst(p, 40, 0xff7ad8, { speed: 9, tri: true });
    g.fx.flash(p, 0xff7ad8, 0.6, 6, 0.3);
    g.audio.play('glitch', { at: p });
    g.glitch(0.5);
    this.layoutMirages();
    this.lastMirage = p;
    g.mission?.event('mirageBroken');
  }

  // ---------------------------------------------------------------- memories
  playMemory(S) {
    const g = this.g;
    if (this.playing) return;
    if (!S.rigs) {
      S.rigs = S.ghosts.map(([look, dx, dz, yaw, anim]) => {
        const r = new Rig(CHARACTER_LOOKS[look]);
        r.ghostify(look === 'faceless' ? 0xffffff : 0x9ad0ff, 0.3);
        // ghosts stand in front of the screen, in its local frame
        const c = Math.cos(S.yaw), s = Math.sin(S.yaw);
        r.root.position.copy(W(S.x + dx * c + dz * s, FD.top, S.z - dx * s + dz * c));
        r.root.rotation.y = S.yaw + yaw;
        r.root.visible = false;
        this.group.add(r.root);
        return { rig: r, anim, ph: Math.random() };
      });
    }
    for (const gh of S.rigs) gh.rig.root.visible = true;
    this.playing = { S, t: 0, dur: 11 };
    g.audio.play('portalOpen', { pitch: 1.6, vol: 0.5 });
    g.glitch(0.4);
    if (S.wave) g.fx.ring(W(S.x, FD.top + 0.2, S.z), 0xffffff, 0.5, 18, 2.5);
    g.talk(S.data.lines);
    const first = !this.viewed.has(S.id);
    this.viewed.add(S.id);
    if (first) {
      g.popup(`Abandoned Memory ${this.viewed.size}/${SCREENS.length}`, 'perfect');
      g.events.emit('fdMemory', S.id);
      if (this.viewed.size >= SCREENS.length) g.unlock('memories_fd');
    }
  }
  get memoriesViewed() { return this.viewed.size; }

  collectSave(i) {
    const g = this.g;
    g.audio.play('pickup', { pitch: 1.2 });
    const n = SAVES.filter((_, k) => g.secrets.found.has('fdsave' + k)).length;
    g.popup(`Lost Save File ${n}/${SAVES.length}`, 'perfect');
    g.profile.stat('saveFiles');
    if (g.shardsOn) g.upgrades.add(10, 'Lost Save File');
    if (n >= SAVES.length) { g.unlock('savefiles'); g.talk([['isaiah', 'Six save files. Six little worlds somebody wanted to keep.']]); }
  }
  get savesFound() { return SAVES.filter((_, k) => this.g.secrets.found.has('fdsave' + k)).length; }

  // ---------------------------------------------------------------- queries
  slabAt(x, z, pad = 0) {
    for (const S of Object.values(this.slabs)) if (Math.abs(x - S.cx) <= S.w / 2 + pad && Math.abs(z - S.cz) <= S.d / 2 + pad) return S;
    return null;
  }
  slab(id) { return this.slabs[id]; }
  centre(id) { const S = this.slabs[id]; return V(S.cx, S.y, S.cz); }
  spot(name) { const s = SPOTS[name]; return W(s[0], FD.top, s[1]); }
  draft(id) { return this.drafts[id]; }
  /** A random standing spot on a slab, near `near` if given. */
  spotOn(id, near = null, rMin = 0, rMax = 99) {
    const S = this.slabs[id];
    for (let k = 0; k < 40; k++) {
      const x = S.cx + rand(-1, 1) * (S.w / 2 - 3), z = S.cz + rand(-1, 1) * (S.d / 2 - 3);
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      const y = this.g.col.groundHeight(x, z, S.y + 0.5, 0.5);
      if (Math.abs(y - S.y) < 0.05) return V(x, y, z);
    }
    return V(S.cx, S.y, S.cz);
  }
  /** The King's arena inside the Deleted Desert. */
  arena(inset = 0) { return { x: FD.x + SPOTS.king[0], z: FD.z + SPOTS.king[1], r: 28 - inset }; }
  zoneBound() { return { x: FD.x - 38, z: FD.z - 1, r: 134 }; }

  // ---------------------------------------------------------------- drafts
  /** Render a draft object (energy hit). Rendering one stair renders the whole flight. */
  render(id, { quiet = false, perm = false } = {}) {
    const D = this.drafts[id];
    if (!D || D.locked) return false;
    const group = D.group ? Object.values(this.drafts).filter((x) => x.group === D.group) : [D];
    let any = false;
    for (const d of group) {
      const fresh = !d.on;
      d.on = true;
      d.t = d.dur ?? RENDER_DUR;
      if (perm) d.perm = true;
      if (quiet) d.r = 1;
      if (fresh) any = true;
    }
    if (!any) return false;
    if (quiet) { this.syncDraft(D); return true; }
    const g = this.g;
    const c = V(D.cx, FD.top + (D.kind === 'bridge' ? 0 : D.top / 2), D.cz);
    g.fx.burst(c, 36, 0x9ad0ff, { speed: 7, size: 0.35, tri: true });
    g.fx.flash(c, 0xcfe8ff, 0.5, 5, 0.35);
    g.audio.play('portalOpen', { at: c, pitch: 1.5, vol: 0.55 });
    this.lastRendered = id;
    g.profile.stat('rendered');
    g.events.emit('render', id);
    g.mission?.event('render');
    if (D.kind === 'node') g.mission?.event('node');
    return true;
  }
  unrender(id) {
    const D = this.drafts[id];
    if (!D || !D.on || D.perm) return;
    D.on = false;
    this.g.audio.play('revert', { at: D.root.position, pitch: 1.6, vol: 0.3 });
  }
  unlockDraft(id, on = true) { const D = this.drafts[id]; if (D) { D.locked = !on; this.syncDraft(D); } }
  syncDraft(D) {
    D.root.visible = !D.locked;
    D.solid.visible = D.r > 0.01;
    D.wire.visible = !D.on || D.r < 0.99;
    const s = Math.max(0.001, D.r);
    if (D.kind === 'bridge') D.main.scale.set(D.longAxis === 'x' ? s : 1, 1, D.longAxis === 'z' ? s : 1);
    else D.solid.scale.set(1, s, 1);
    if (D.box) D.box.disabled = D.locked || D.r < 0.6;
  }
  heroOn(D, pad = 0.8) {
    const g = this.g;
    return [g.player, g.companion].some((h) => h?.alive && h.enabled !== false && h.pos.x > FD.x + D.x0 - pad && h.pos.x < FD.x + D.x1 + pad && h.pos.z > FD.z + D.z0 - pad && h.pos.z < FD.z + D.z1 + pad && h.pos.y > FD.top - 4 && h.pos.y < FD.top + (D.top || 0) + 3);
  }
  /**
   * Aim assist for energy blasts: the unrendered draft most in line with `dir`
   * (within 30° and 40 m) and the point to aim at, a little inside its outline,
   * so a shot fired at a low bridge does not hit the floor first.
   */
  aimDraft(from, dir) {
    if (!this.inside) return null;
    const flat = Math.hypot(dir.x, dir.z) || 1;
    const fx = dir.x / flat, fz = dir.z / flat;
    let best = null, bestA = 0.52;
    for (const D of Object.values(this.drafts)) {
      if (D.on || D.locked) continue;
      const x0 = FD.x + D.x0, x1 = FD.x + D.x1, z0 = FD.z + D.z0, z1 = FD.z + D.z1;
      const ix = Math.min(1.5, (x1 - x0) / 2), iz = Math.min(1.5, (z1 - z0) / 2);
      const px = Math.min(Math.max(from.x, x0 + ix), x1 - ix), pz = Math.min(Math.max(from.z, z0 + iz), z1 - iz);
      const dx = px - from.x, dz = pz - from.z, d = Math.hypot(dx, dz);
      if (d > 40 || d < 0.5) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      if (ang >= bestA) continue;
      bestA = ang;
      const py = FD.top + (D.kind === 'bridge' ? 0.6 : D.kind === 'shelter' ? D.top * 0.6 : D.top * 0.5);
      best = { D, point: V(px, py, pz) };
    }
    return best;
  }
  /** Is this point under a rendered Sandfall shelter? */
  sheltered(p) {
    for (const D of Object.values(this.drafts)) {
      if (D.kind !== 'shelter' || !D.on || D.r < 0.6) continue;
      if (p.x > FD.x + D.x0 - 0.4 && p.x < FD.x + D.x1 + 0.4 && p.z > FD.z + D.z0 - 0.4 && p.z < FD.z + D.z1 + 0.4 && p.y < FD.top + D.top) return true;
    }
    return false;
  }

  updateDrafts(dt) {
    const g = this.g, t = g.time, pl = g.player;
    // hero energy shots render whatever outline they pass through
    for (const p of g.projectiles.list) {
      if (p.team !== 'hero') continue;
      for (const D of Object.values(this.drafts)) {
        if (D.on || D.locked) continue;
        const pad = 0.9;
        const yTop = D.kind === 'bridge' ? FD.top + 5 : FD.top + D.top + 2;
        const yBot = D.kind === 'bridge' ? FD.top - 3 : FD.top - 1;
        if (p.pos.x > FD.x + D.x0 - pad && p.pos.x < FD.x + D.x1 + pad && p.pos.z > FD.z + D.z0 - pad && p.pos.z < FD.z + D.z1 + pad && p.pos.y > yBot && p.pos.y < yTop) this.render(D.id);
      }
      // a shot through a Paisley copy breaks it (or finds her)
      if (this.mirage.on && !this.mirage.solved) {
        MIRAGES.forEach(([x, z], k) => {
          if (this.mirage.broken.has(k) || this.mirage.solved) return;
          if (Math.hypot(p.pos.x - (FD.x + x), p.pos.z - (FD.z + z)) < 1 && p.pos.y > FD.top && p.pos.y < FD.top + 2.6) { p.life = 0; this.pickMirage(k); }
        });
      }
    }
    for (const D of Object.values(this.drafts)) {
      if (D.locked) { if (D.root.visible) this.syncDraft(D); continue; }
      const want = D.on ? 1 : 0;
      if (D.r !== want) { D.r += Math.sign(want - D.r) * Math.min(Math.abs(want - D.r), dt * (D.on ? 2.6 : 1.8)); this.syncDraft(D); }
      if (D.on && !D.perm) {
        D.t -= dt;
        if (D.t <= 0) {
          if (this.heroOn(D)) D.t = 0.4;
          else this.unrender(D.id);
        }
        const flick = D.t < 3 && D.t > 0;
        D.solidMat.opacity = flick ? (Math.sin(t * 30) > 0 ? 0.95 : 0.4) : 1;
      }
      if (!D.on) {
        // outlines pulse brighter when a hero is close, to read as "shoot me"
        const near = Math.hypot(pl.pos.x - D.cx, pl.pos.z - D.cz) < 16;
        D.outline.material.opacity = near ? 0.55 + 0.45 * Math.abs(Math.sin(t * 3)) : 0.5;
      }
      if (D.kind === 'node' && D.on && D.solid.userData.icon) D.solid.userData.icon.rotation.y += dt * 2;
    }
  }

  // ---------------------------------------------------------------- zone switching
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.glitch(0.6);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.2 : 0.85 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'forgotten';
    if (inside && g.fractured.inside) g.fractured.setZone('city');
    if (inside && g.temple?.inside) g.temple.setZone('city');
    if (inside && g.spored?.inside) g.spored.setZone('city');
    if (inside && g.shorts?.inside) g.shorts.setZone('city');
    if (inside && g.afterlife?.inside) g.afterlife.setZone('city');
    if (inside && g.convergence?.inside) g.convergence.setZone('city');
    if (inside && g.lostsave?.inside) g.lostsave.setZone('city');
    if (inside && g.ascent?.inside) g.ascent.setZone('city');
    if (inside && g.zeropoint?.inside) g.zeropoint.setZone('city');
    this.zone = to;
    if (inside) this.ensureNpcs();
    this.group.visible = inside;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.ground.visible = !inside;
    g.barrier.visible = !inside;
    g.atmo.draftTarget = inside ? 1 : 0;
    if (inside) { g.atmo.draft = 1; g.atmo.rift = g.atmo.riftTarget = 0; }
    else g.atmo.draft = 0;
    g.atmo.inForgotten = inside;
    g.col.floor = inside ? -400 : 0;
    g.col.edgeGuard = inside;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    if (!inside) this.setStorm(0, true);
    g.portals.closeAll?.('player');
    if (move) {
      const p = inside ? W(0, FD.top, 88) : GATE_CITY_FD.clone().add(V(2.8, 0, -2.8));
      this.placeHeroes(p, inside ? Math.PI : -Math.PI * 0.75);
    }
    if (inside) this.lastSafe = W(0, FD.top, 88);
    g.events.emit('zone', to);
  }

  placeHeroes(p, yaw) {
    const g = this.g, pl = g.player, c = g.companion;
    pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
    if (c.enabled) { c.pos.copy(p).add(V(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
    g.camera.yaw = yaw; g.camera.snap();
  }

  /** The Sand King's storm: 0 clear .. 1 blinding. */
  setStorm(v, instant = false) {
    this.stormTarget = v;
    if (instant) this.storm = v;
  }

  /** Fall recovery: heroes come back to solid ground a little hurt, enemies are deleted. */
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
        g.glitch(0.8); g.audio.play('portalEnter', { pitch: 1.3 });
        g.popup('Fell out of the world — reloaded', 'warn');
        g.events.emit('fell');
      } else if (a === g.companion) {
        a.warpTo?.(g.player);
        a.pos.y = Math.max(a.pos.y, g.player.pos.y);
      } else if (a.isBoss || a.isElite) {
        const A = this.arena(4);
        a.pos.set(A.x + rand(-6, 6), FD.top, A.z + rand(-6, 6)); a.vel.set(0, 0, 0);
      } else if (a.team === 'enemy') {
        a.hp = 0;
        g.fx.burst(a.center, 20, 0x9ad0ff, { speed: 6, tri: true });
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
    this.cityGate.visible = !!g.unlocks.forgotten && !this.inside && !g.fractured.inside && !g.lab.inside && !g.temple?.inside && !g.spored?.inside && !g.shorts?.inside && !g.afterlife?.inside && !g.convergence?.inside && !g.lostsave?.inside && !g.ascent?.inside && !g.zeropoint?.inside;
    if (this.cityGate.visible) { this.cityGate.userData.tex.offset.y -= dt * 0.3; if (Math.random() < dt * 5) g.fx.aura(GATE_CITY_FD, 1.6, 0x9ad0ff, 1, { h: 4.4, rise: 0.6 }); }
    // storm level eases toward its target (also tints the sky dome)
    this.stormTarget ??= 0;
    if (this.storm !== this.stormTarget) this.storm += Math.sign(this.stormTarget - this.storm) * Math.min(Math.abs(this.stormTarget - this.storm), dt * 0.6);
    g.atmo.storm = this.inside ? this.storm : 0;
    if (!this.inside) return;
    this.skyMat.uniforms.uStorm.value = this.storm;
    const pl = g.player;
    this.updateFalls();
    if (pl.alive && pl.grounded) {
      const S = this.slabAt(pl.pos.x, pl.pos.z);
      if (S && Math.abs(pl.pos.y - S.y) < 0.3 && Math.abs(pl.pos.x - S.cx) < S.w / 2 - 1 && Math.abs(pl.pos.z - S.cz) < S.d / 2 - 1) this.lastSafe.copy(pl.pos);
    }
    // the companion cannot render bridges: it catches up through a small rift
    const c = g.companion;
    if (c.enabled && c.alive && !c.downed && !c.scripted && pl.alive) {
      const a = this.slabAt(c.pos.x, c.pos.z), b = this.slabAt(pl.pos.x, pl.pos.z);
      const far = Math.hypot(c.pos.x - pl.pos.x, c.pos.z - pl.pos.z) > 9;
      this.strandT = a !== b && b && pl.grounded && far ? (this.strandT || 0) + dt : 0;
      if (this.strandT > 1.6) { this.strandT = 0; c.warpTo?.(pl); }
    }
    this.updateDrafts(dt);
    this.posePeople(dt);
    // memory replays
    if (this.playing) {
      const P0 = this.playing;
      P0.t += dt;
      for (const gh of P0.S.rigs) {
        gh.ph = (gh.ph + dt * 0.3) % 1;
        const A = ANIMS[gh.anim];
        gh.rig.pose(A ? sampleAnim(A, gh.ph) : P[gh.anim]?.(t) || P.idle(t), 20);
        gh.rig.update(dt);
        const fade = Math.min(1, P0.t / 0.8, (P0.dur - P0.t) / 1.2);
        gh.rig.ghostMat.opacity = Math.max(0, fade) * (0.22 + 0.1 * Math.sin(t * 6 + gh.ph * 9));
      }
      if (P0.S.wave && P0.t > 6 && !P0.waved) { P0.waved = true; g.fx.ring(W(P0.S.x, FD.top + 0.3, P0.S.z), 0xffffff, 0.5, 26, 1.6); g.audio.play('glitch', { vol: 0.5 }); }
      if (P0.t >= P0.dur) { for (const gh of P0.S.rigs) gh.rig.root.visible = false; this.playing = null; }
    }
    // set pieces
    for (const q of this.glitchBits) {
      if (Math.random() < dt * 6) { q.position.set(rand(-1.6, 1.6), rand(0.2, 3.4), rand(-1.6, 1.6)); q.rotation.y = rand(0, 3); }
    }
    this.cage.visible = this.cageClosed;
    if (this.cageBox) this.cageBox.disabled = !this.cageClosed;
    for (const [i, f] of this.flames.entries()) f.scale.set(1, 0.8 + 0.25 * Math.sin(t * 9 + i * 2), 1);
    if (Math.random() < dt * 6) g.fx.aura(this.spot('fire'), 0.6, Math.random() < 0.5 ? 0xffa040 : 0xffd080, 1, { h: 0.8, rise: 1.4, size: 0.6 });
    for (const d of this.decor) {
      if (d.bob) d.m.position.y = d.y + Math.sin(t * 1.4 + d.ph) * 0.15;
      else if (d.orbit) { const u = d.m.userData, a = u.a + t * u.sp; d.m.position.set(FD.x - 30 + Math.cos(a) * u.r, u.y + Math.sin(t * 0.3 + u.a) * 4, FD.z + Math.sin(a) * u.r); d.m.rotation.x += dt * 0.1; d.m.rotation.y += dt * 0.07; }
    }
    this.fdGate.userData.tex.offset.y -= dt * 0.3;
    this.loadBar.material.color.setHSL(0.58, 0.8, 0.55 + 0.15 * Math.sin(t * 4));
    const H = this.hourglass;
    H.g.rotation.y += dt * 0.08;
    H.top.scale.setScalar(Math.max(0.05, 1 - H.fill));
    H.bot.scale.setScalar(Math.max(0.05, 0.3 + H.fill * 0.7));
    if (this.wardDome?.visible) this.wardDome.material.opacity = 0.12 + 0.06 * Math.sin(t * 3);
    // sand on the wind while the storm is up
    if (this.storm > 0.15 && pl.alive) {
      const n = Math.random() < dt * 30 * this.storm ? 1 : 0;
      for (let i = 0; i < n; i++) g.fx.trail(pl.pos.clone().add(V(rand(-10, 10), rand(0.3, 4), rand(-10, 10))), 0xd8b070, 0.5, 0.6);
    }
  }

  posePeople(dt, force = false) {
    const g = this.g, t = g.time, pl = g.player;
    for (const [id, n] of Object.entries(this.npcs)) {
      const r = n.rig;
      if (!r.root.visible) continue;
      if (!force && r.root.position.distanceToSquared(pl.pos) > 70 * 70) continue;
      const pose = P[n.pose] ? P[n.pose](t + n.ph) : P.idle(t + n.ph);
      r.pose(pose, force ? 100 : 8);
      r.update(force ? 0.5 : dt);
      if (id === 'spencer' && this.npcState.spencer === 'cage') r.root.position.y = FD.top + Math.sin(t * 2) * 0.05;
    }
    const M = this.mirage;
    for (const r of M.rigs) {
      if (!r.root.visible) continue;
      r.pose(P.idle(t + (r.userData?.k || 0)), force ? 100 : 8);
      r.update(force ? 0.5 : dt);
      // copies shimmer a touch, like the real one does when it is nervous
      r.root.position.x += Math.sin(t * 17 + (r.userData?.k || 0)) * 0.002;
    }
  }

  // ---------------------------------------------------------------- story hooks
  openCage() { this.cageClosed = false; const p = this.spot('cage').setY(FD.top + 1.6); this.g.fx.burst(p, 50, 0x3affd8, { speed: 9, tri: true }); this.g.fx.flash(p, 0x3affd8, 1, 8, 0.4); }
  setWard(on) { this.ensureNpcs(); this.wardDome.visible = on; }
  get nodesDone() { return ['n1', 'n2', 'n3'].filter((id) => this.drafts[id].on).length; }
  setMirage(on) { this.ensureNpcs(); this.mirage.on = on; if (on) this.placeNpc('paisley', 'archive'); this.layoutMirages(); }

  // ---------------------------------------------------------------- save
  resetState() {
    for (const D of Object.values(this.drafts)) { D.on = false; D.r = 0; D.t = 0; D.locked = !!DRAFTS.find((x) => x.id === D.id).locked; D.perm = !!DRAFTS.find((x) => x.id === D.id).perm; D.solidMat.opacity = 1; this.syncDraft(D); }
    this.locked = false;
    if (this.post) { this.post.alive = false; this.post.removeMe = true; this.post = null; }
    this.cageClosed = true;
    this.viewed = new Set();
    this.mirage.on = false; this.mirage.solved = false; this.mirage.broken = new Set(); this.mirage.real = 2;
    if (this.playing) { for (const gh of this.playing.S.rigs) gh.rig.root.visible = false; this.playing = null; }
    this.storm = this.stormTarget = 0;
    this.hourglass.fill = 0;
    if (this.npcs.spencer) {
      for (const id of Object.keys(this.npcs)) this.placeNpc(id, 'hidden');
      this.wardDome.visible = false;
      this.layoutMirages();
    }
    this.npcState = {};
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 4). */
  restoreAll() {
    for (const id of ['n1', 'n2', 'n3']) this.render(id, { quiet: true, perm: true });
    this.unlockDraft('b5');
    this.cageClosed = false;
    this.mirage.solved = true;
    for (const id of ['spencer', 'paisley', 'boadie', 'jluws', 'chaos']) this.placeNpc(id, 'camp');
  }
  /** Story NPC placement for the start of Chapter 4. */
  storyStart() {
    this.placeNpc('spencer', 'cage');
    this.placeNpc('jluws', 'camp');
    this.placeNpc('chaos', 'camp');
    this.placeNpc('paisley', 'hidden');
    this.placeNpc('boadie', 'hidden');
    this.mirage.real = Math.floor(Math.random() * 4);
  }
  serialize() {
    return {
      zone: this.zone,
      perm: Object.values(this.drafts).filter((d) => d.perm && d.on).map((d) => d.id),
      unlocked: Object.values(this.drafts).filter((d) => !d.locked && DRAFTS.find((x) => x.id === d.id).locked).map((d) => d.id),
      viewed: [...this.viewed],
      cage: !!this.cageClosed,
      mirage: { real: this.mirage.real, solved: this.mirage.solved, broken: [...this.mirage.broken] },
      npcs: { ...this.npcState },
    };
  }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    for (const id of d.perm || []) this.render(id, { quiet: true, perm: true });
    for (const id of d.unlocked || []) this.unlockDraft(id);
    this.viewed = new Set(d.viewed || []);
    this.cageClosed = d.cage !== false;
    if (d.mirage) { this.mirage.real = d.mirage.real ?? 2; this.mirage.solved = !!d.mirage.solved; this.mirage.broken = new Set(d.mirage.broken || []); }
    for (const [id, where] of Object.entries(d.npcs || {})) this.placeNpc(id, where);
  }
}

export { KILL_Y as FD_KILL_Y, W as fdPos };
