import * as THREE from 'three';
import { rand } from '../core/util.js';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';

/**
 * The Convergence (Chapter 9): where the worlds collided, an original location
 * in this non-canon continuity. A pocket zone far to the south-east of the
 * district. One round battlefield, cut into six wedge-shaped FRONTS — a slice
 * of every world Colton has been to, still at war with each other — around
 * the Collision Point, where the Zero Point fragments were pulled together.
 *
 * Each front has a Reality Anchor. Hold its ring with nobody hostile inside
 * it and the front is captured: the slice stops fighting, and its champion
 * (if your earlier choices made them a friend) joins the alliance. Three
 * captured fronts open the barrier around the Collision Point.
 */
export const CV = { x: 420, z: -420, floor: 8 };
const F0 = CV.floor;
export const GATE_CITY_CV = new THREE.Vector3(96, 0, -48);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(CV.x + x, y, CV.z + z);
const R_ZONE = 98;
const R_CORE = 22; // the barrier around the Collision Point
const ANCHOR_R = 60; // distance of each anchor from the centre
const RING = 7; // capture ring radius
const CAPTURE_TIME = 14; // seconds of uncontested holding
const GOLD = 0xffd98a, WHITE = 0xf8f4ff;
const deg = (d) => (d * Math.PI) / 180;
const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];

/**
 * The six fronts, clockwise from the east. `natives` are that world's enemies
 * (their own faction); `champion` is who can join the alliance there, and the
 * earlier choice that decides it.
 */
export const FRONTS = [
  { id: 'fractured', name: 'The Fractured Front', world: 'the Fractured Multiverse', ang: 0, color: 0xa060ff, ground: ['#1a1430', '#a060ff'], natives: ['wraith', 'wraith', 'glitchling'], champion: 'raylee', need: (c) => c.raylee !== 'absorb' },
  { id: 'forgotten', name: 'The Forgotten Front', world: 'the Forgotten Dimension', ang: 60, color: 0xc8ccd8, ground: ['#3a3c44', '#d8dce4'], natives: ['sandsoldier', 'sandsoldier', 'null'], champion: 'king', need: (c) => c.king === 'ally' },
  { id: 'temple', name: 'The Temple Front', world: 'the Ancient Temple', ang: 120, color: 0xffb04a, ground: ['#4a3a24', '#ffcf7a'], natives: ['guardian', 'glitchling', 'glitchling'], champion: 'brady', need: (c) => c.hand !== 'bind' },
  { id: 'spored', name: 'The Spored Front', world: 'the Spored Universe', ang: 180, color: 0x7aff6a, ground: ['#16261a', '#7aff6a'], natives: ['sporeling', 'sporeling', 'capKnight'], champion: 'queen', need: (c) => c.queen === 'cure' },
  { id: 'shorts', name: 'The Cartoon Front', world: 'the Animated Shorts Universe', ang: 240, color: 0xffd23a, ground: ['#e8c040', '#1a1a1a'], natives: ['windupBot', 'windupBot', 'windupBot'], champion: 'gavin', need: (c) => c.ch7 !== 'exile' },
  { id: 'afterlife', name: 'The Afterlife Front', world: 'the Gaming Afterlife', ang: 300, color: 0x38b6ff, ground: ['#071a3a', '#38b6ff'], natives: ['respawner', 'respawner', 'wisp'], champion: 'omni', need: (c) => c.ch8 === 'remember' },
];
export const CHAMPIONS = {
  raylee: { name: 'Raylee', look: 'raylee', why: 'You restored her in Chapter 2' },
  king: { name: 'The Storm Sand King', look: 'sandKing', why: 'You allied with him in Chapter 4' },
  brady: { name: 'Brady', look: 'brady', why: 'You freed him from the Hand in Chapter 5' },
  queen: { name: 'The Fungus Queen', look: 'fungusQueen', why: 'You cured her in Chapter 6' },
  gavin: { name: 'Gavin', look: 'gavin', why: 'He stayed on the team in Chapter 7' },
  omni: { name: 'Alternate Omnipotent Colton', look: 'omniColton', why: 'You remembered in Chapter 8' },
};
// a Reality Shard on every front, a little off the anchor
const SHARDS = FRONTS.map((f, i) => { const [x, z] = polar(deg(f.ang + 14), 84); return { x, z, front: i }; });
const SPOTS = { gate: [0, 90], landing: [0, 84], camp: [6, 80], fire: [3, 76], core: [0, 0], arena: [0, 0], spire: [0, -4], table: polar(deg(270), 90) };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function wrap(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
const TRI = new THREE.CircleGeometry(1, 3);

/** A ground texture for each front, drawn in code. */
function frontTex(f) {
  const [base, line] = f.ground;
  return canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    x.strokeStyle = line;
    if (f.id === 'fractured') { x.globalAlpha = 0.5; x.lineWidth = 2; for (let k = 0; k < 7; k++) { x.beginPath(); x.moveTo(rand(0, w), rand(0, h)); x.lineTo(rand(0, w), rand(0, h)); x.lineTo(rand(0, w), rand(0, h)); x.stroke(); } }
    else if (f.id === 'forgotten') { x.globalAlpha = 0.35; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) { x.fillStyle = '#4a4c56'; x.fillRect(i * 16, j * 16, 16, 16); } x.globalAlpha = 0.6; x.lineWidth = 1; x.strokeRect(0.5, 0.5, w - 1, h - 1); }
    else if (f.id === 'temple') { x.globalAlpha = 0.45; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 32); x.lineTo(w, i * 32); x.stroke(); x.beginPath(); x.moveTo(i * 32 + (i % 2) * 16, 0); x.lineTo(i * 32 + (i % 2) * 16, h); x.stroke(); } }
    else if (f.id === 'spored') { x.globalAlpha = 0.4; x.fillStyle = line; for (let k = 0; k < 30; k++) { x.beginPath(); x.arc(rand(0, w), rand(0, h), rand(1, 3), 0, 7); x.fill(); } }
    else if (f.id === 'shorts') { x.globalAlpha = 0.8; x.lineWidth = 4; x.strokeRect(2, 2, w - 4, h - 4); x.lineWidth = 2; x.beginPath(); x.arc(64, 64, 22, 0, 7); x.stroke(); }
    else { x.globalAlpha = 0.5; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, h - 2); x.beginPath(); x.moveTo(64, 24); x.lineTo(100, 96); x.lineTo(28, 96); x.closePath(); x.stroke(); }
  });
}

export class Convergence {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.fronts = FRONTS.map((f, i) => ({ ...f, i, state: 'war', progress: 0, contested: false, anchor: null }));
    this.covers = [];
    this.build();
    this.buildGates();
    this.addItems();
    this.resetState();
  }

  get inside() { return this.zone === 'convergence'; }

  // ---------------------------------------------------------------- construction
  build() {
    const g = this.g, grp = this.group;
    // the battlefield: a dark disc, then a wedge of each world on top
    const base = new THREE.Mesh(new THREE.CircleGeometry(112, 72), new THREE.MeshStandardMaterial({ color: 0x1a1622, roughness: 0.9 }));
    base.rotation.x = -Math.PI / 2; base.position.copy(W(0, F0 - 0.02, 0)); base.receiveShadow = true;
    grp.add(base);
    for (const f of this.fronts) {
      const a0 = deg(f.ang - 30);
      const geo = new THREE.RingGeometry(R_CORE + 1, 104, 24, 4, a0, deg(60));
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: wrap(frontTex(f), 10, 10), roughness: 0.85, emissive: f.color, emissiveIntensity: 0.05 }));
      // RingGeometry lies in XY; turn it flat so +y in the ring becomes +z in the world
      m.rotation.x = Math.PI / 2; m.scale.y = 1;
      m.position.copy(W(0, F0, 0));
      m.receiveShadow = true;
      grp.add(m);
      f.groundMat = m.material;
      this.buildDecor(f);
      this.buildAnchor(f);
    }
    // the seams where two worlds meet: flickering walls of light (you can walk through them)
    this.seams = [];
    for (let i = 0; i < 6; i++) {
      const a = deg(30 + i * 60);
      const seam = new THREE.Mesh(new THREE.PlaneGeometry(78, 9), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      const [x, z] = polar(a, R_CORE + 2 + 39);
      seam.position.copy(W(x, F0 + 4.5, z));
      seam.rotation.y = -a;
      grp.add(seam);
      this.seams.push(seam);
    }
    this.buildCore();
    this.buildSky();
    this.buildCamp();
    this.buildTable();
  }

  /** Each front gets a few pieces of its world, some solid enough to hide behind. */
  buildDecor(f) {
    const g = this.g, grp = this.group;
    const solid = (x, z, w, d, h, mat, geo = null, yOff = 0) => {
      const m = new THREE.Mesh(geo || new THREE.BoxGeometry(w, h, d), mat);
      m.position.copy(W(x, F0 + h / 2 + yOff, z));
      m.castShadow = true;
      grp.add(m);
      this.covers.push(g.col.add({ minX: CV.x + x - w / 2, maxX: CV.x + x + w / 2, minY: F0, maxY: F0 + h + yOff, minZ: CV.z + z - d / 2, maxZ: CV.z + z + d / 2 }));
      return m;
    };
    const spots = [];
    for (let k = 0; k < 7; k++) {
      const a = deg(f.ang + rand(-22, 22)), r = rand(34, 92);
      const [x, z] = polar(a, r);
      // keep the anchor ring, the shard and the landing clear
      const [ax, az] = polar(deg(f.ang), ANCHOR_R);
      if (Math.hypot(x - ax, z - az) < RING + 4) continue;
      if (Math.hypot(x - SPOTS.landing[0], z - SPOTS.landing[1]) < 14) continue;
      spots.push([x, z]);
    }
    const col = new THREE.Color(f.color);
    if (f.id === 'fractured') {
      const rock = new THREE.MeshStandardMaterial({ color: 0x2a2440, roughness: 0.8, emissive: 0x3a1a6a, emissiveIntensity: 0.3, flatShading: true });
      for (const [x, z] of spots.slice(0, 4)) solid(x, z, 2.2, 2.2, rand(3, 6), rock, new THREE.CylinderGeometry(0.9, 1.3, 1, 5));
      // floating islands of broken time over the front
      for (let k = 0; k < 5; k++) { const [x, z] = polar(deg(f.ang + rand(-25, 25)), rand(40, 90)); const m = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(2, 4), 0), rock); m.position.copy(W(x, F0 + rand(12, 22), z)); m.scale.y = 0.5; grp.add(m); }
    } else if (f.id === 'forgotten') {
      const box = new THREE.MeshStandardMaterial({ color: 0xb8bcc8, roughness: 0.9 });
      for (const [x, z] of spots.slice(0, 5)) { const m = solid(x, z, rand(2, 4), rand(2, 4), rand(2, 4), box); m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x404450 }))); }
    } else if (f.id === 'temple') {
      const stone = new THREE.MeshStandardMaterial({ color: 0xb89a6a, roughness: 0.9 });
      for (const [x, z] of spots.slice(0, 5)) solid(x, z, 1.6, 1.6, rand(4, 7), stone, new THREE.CylinderGeometry(0.75, 0.85, 1, 10));
    } else if (f.id === 'spored') {
      const stem = new THREE.MeshStandardMaterial({ color: 0xd8d0b8, roughness: 0.8 });
      const cap = new THREE.MeshStandardMaterial({ color: 0x4a8a3a, roughness: 0.6, emissive: 0x2a6a1a, emissiveIntensity: 0.4 });
      for (const [x, z] of spots.slice(0, 5)) {
        const h = rand(4, 8);
        solid(x, z, 1.2, 1.2, h, stem, new THREE.CylinderGeometry(0.5, 0.7, 1, 8));
        const c = new THREE.Mesh(new THREE.SphereGeometry(rand(2.5, 3.5), 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), cap);
        c.position.copy(W(x, F0 + h - 0.2, z)); c.scale.y = 0.55; grp.add(c);
      }
    } else if (f.id === 'shorts') {
      const qTex = canvasTex(64, 64, (x) => { x.fillStyle = '#ffb83a'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#111'; x.lineWidth = 6; x.strokeRect(3, 3, 58, 58); x.fillStyle = '#111'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.fillText('?', 32, 48); });
      const bm = new THREE.MeshToonMaterial({ map: qTex });
      for (const [x, z] of spots.slice(0, 5)) { const s = rand(2, 3); solid(x, z, s, s, s, bm); }
    } else {
      const tm = new THREE.MeshStandardMaterial({ color: 0x0c1a3a, emissive: 0x38b6ff, emissiveIntensity: 0.4, roughness: 0.4 });
      for (const [x, z] of spots.slice(0, 4)) solid(x, z, 3, 3, 1.2, tm);
      for (let k = 0; k < 8; k++) { const [x, z] = polar(deg(f.ang + rand(-25, 25)), rand(30, 95)); const m = new THREE.Mesh(TRI, new THREE.MeshBasicMaterial({ color: 0x38b6ff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })); m.position.copy(W(x, F0 + rand(6, 18), z)); m.scale.setScalar(rand(1, 2.5)); m.rotation.set(rand(0, 6), rand(0, 6), 0); grp.add(m); }
    }
    // a banner of the front's colour on a pole by the anchor
    const [bx, bz] = polar(deg(f.ang + 9), ANCHOR_R + 4);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    pole.position.copy(W(bx, F0 + 3, bz)); grp.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, emissive: col, emissiveIntensity: 0.3 }));
    flag.position.set(1.1, 2.3, 0); pole.add(flag);
    f.flag = flag;
  }

  buildAnchor(f) {
    const g = this.g;
    const [x, z] = polar(deg(f.ang), ANCHOR_R);
    const grp = new THREE.Group();
    grp.position.copy(W(x, F0, z));
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x15121c, emissive: f.color, emissiveIntensity: 1.2, roughness: 0.3, metalness: 0.5 });
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.9, 5.4, 6), coreMat);
    pylon.position.y = 2.7;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), new THREE.MeshBasicMaterial({ color: f.color }));
    gem.position.y = 6.4;
    const ringMat = new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(RING - 0.35, RING, 48), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
    // the capture fill: a disc that grows with the progress
    const fillMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(RING - 0.4, 48), fillMat);
    fill.rotation.x = -Math.PI / 2; fill.position.y = 0.05; fill.scale.setScalar(0.001);
    grp.add(pylon, gem, ring, fill);
    this.group.add(grp);
    g.col.add({ minX: CV.x + x - 0.7, maxX: CV.x + x + 0.7, minY: F0, maxY: F0 + 5.4, minZ: CV.z + z - 0.7, maxZ: CV.z + z + 0.7 });
    f.anchor = { pos: W(x, F0, z), grp, coreMat, gem, ringMat, fill, fillMat };
  }

  buildCore() {
    const grp = this.group;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R_CORE + 1, 64), new THREE.MeshStandardMaterial({ color: 0x2a2632, roughness: 0.5, metalness: 0.3, emissive: 0x3a3048, emissiveIntensity: 0.4 }));
    disc.rotation.x = -Math.PI / 2; disc.position.copy(W(0, F0 + 0.01, 0));
    grp.add(disc);
    const lines = new THREE.Mesh(new THREE.RingGeometry(R_CORE - 0.4, R_CORE + 0.6, 64), new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide }));
    lines.rotation.x = -Math.PI / 2; lines.position.copy(W(0, F0 + 0.03, 0));
    grp.add(lines);
    // the Convergence Spire: every fragment pulled into one crystal
    const sp = new THREE.Group();
    sp.position.copy(W(SPOTS.spire[0], F0, SPOTS.spire[1]));
    const cr = new THREE.Mesh(new THREE.ConeGeometry(1.4, 9, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xd8c8ff, emissiveIntensity: 1.1, roughness: 0.1, metalness: 0.2, flatShading: true }));
    cr.position.y = 6.5;
    const crB = cr.clone(); crB.rotation.x = Math.PI; crB.position.y = 2.6; crB.scale.set(0.8, 0.35, 0.8);
    sp.add(cr, crB);
    this.spireRings = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(2.4 + i * 0.9, 0.08, 6, 48), new THREE.MeshBasicMaterial({ color: [0xa060ff, GOLD, 0x38b6ff][i] }));
      r.position.y = 6 + i * 0.6;
      sp.add(r);
      this.spireRings.push(r);
    }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 220, 8, 1, true), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
    beam.position.y = 110;
    sp.add(beam);
    grp.add(sp);
    this.spire = sp;
    this.spireCrystal = cr;
    this.g.col.add({ minX: CV.x - 1.2, maxX: CV.x + 1.2, minY: F0, maxY: F0 + 11, minZ: CV.z + SPOTS.spire[1] - 1.2, maxZ: CV.z + SPOTS.spire[1] + 1.2 });
    // the barrier: a wall of white light while fewer than three fronts are held
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R_CORE, R_CORE, 12, 64, 1, true), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    wall.position.copy(W(0, F0 + 6, 0));
    grp.add(wall);
    this.barrier = wall;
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
          float a = atan(d.z, d.x);
          // six skies, one per front, bleeding into each other
          float s = (a / 6.2831853 + 0.5) * 6.0 + sin(d.y * 6.0 + uTime * 0.2) * 0.15;
          float k = fract(s); float i = floor(s);
          vec3 cols[6];
          cols[0] = vec3(0.30, 0.18, 0.55); cols[1] = vec3(0.55, 0.56, 0.60); cols[2] = vec3(0.70, 0.48, 0.22);
          cols[3] = vec3(0.16, 0.42, 0.20); cols[4] = vec3(0.65, 0.80, 0.95); cols[5] = vec3(0.04, 0.12, 0.32);
          int ii = int(mod(i, 6.0)); int jj = int(mod(i + 1.0, 6.0));
          vec3 c0 = cols[0]; vec3 c1 = cols[1];
          for (int n = 0; n < 6; n++) { if (n == ii) c0 = cols[n]; if (n == jj) c1 = cols[n]; }
          vec3 c = mix(c0, c1, smoothstep(0.75, 1.0, k));
          c *= mix(1.0, 0.35, smoothstep(0.0, 0.9, d.y));
          // the crack: a white seam straight up from the Collision Point
          float crack = smoothstep(0.985, 1.0, d.y) + exp(-abs(d.x * 30.0 + sin(d.y * 20.0 + uTime) * 0.4)) * smoothstep(0.2, 0.9, d.y) * 0.4;
          c += vec3(1.0, 0.95, 0.9) * crack;
          // seams between the skies
          c += vec3(1.0) * exp(-abs(k - 0.98) * 120.0) * 0.25 * smoothstep(-0.1, 0.6, d.y);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), mat);
    dome.position.set(CV.x, F0, CV.z);
    dome.frustumCulled = false;
    this.group.add(dome);
  }

  buildCamp() {
    const grp = new THREE.Group();
    const s = SPOTS.fire;
    grp.position.copy(W(s[0], F0, s[1]));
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

  /** The ceasefire table in a seam nobody fights over (the secret). */
  buildTable() {
    const [x, z] = SPOTS.table;
    const grp = new THREE.Group();
    grp.position.copy(W(x, F0, z));
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 1.2), wood); top.position.y = 0.8;
    grp.add(top);
    for (const [lx, lz] of [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), wood); l.position.set(lx, 0.4, lz); grp.add(l); }
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshBasicMaterial({ color: 0xf4efe0, side: THREE.DoubleSide }));
    paper.rotation.x = -Math.PI / 2; paper.position.y = 0.86; grp.add(paper);
    for (const sx of [-1.8, 1.8]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.6), wood); c.position.set(sx, 0.45, 0); grp.add(c); }
    this.group.add(grp);
    this.table = grp;
  }

  buildGates() {
    const g = this.g;
    const make = () => {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: GOLD, emissiveIntensity: 1.4 }));
      ring.position.y = 2.6;
      const fill = new THREE.Mesh(new THREE.CircleGeometry(2.25, 6), new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { uTime: g.uniforms.uTime },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uTime; varying vec2 vU;
          void main(){ vec2 p = vU - 0.5; float a = atan(p.y, p.x); float s = floor((a / 6.2831853 + 0.5) * 6.0 + uTime * 0.3);
            vec3 c = mod(s, 3.0) < 1.0 ? vec3(0.63, 0.38, 1.0) : mod(s, 3.0) < 2.0 ? vec3(1.0, 0.85, 0.54) : vec3(0.22, 0.71, 1.0);
            gl_FragColor = vec4(c, 0.45 + 0.2 * sin(uTime * 3.0 + length(p) * 20.0)); }`,
      }));
      fill.position.y = 2.6;
      grp.add(ring, fill);
      grp.userData.ring = ring;
      return grp;
    };
    this.cityGate = make();
    this.cityGate.position.copy(GATE_CITY_CV);
    this.cityGate.rotation.y = Math.PI / 4;
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.cvGate = make();
    this.cvGate.position.copy(W(SPOTS.gate[0], F0, SPOTS.gate[1]));
    this.group.add(this.cvGate);
  }

  others() { const g = this.g; return g.lab.inside || g.fractured.inside || g.forgotten.inside || g.temple?.inside || g.spored?.inside || g.shorts?.inside || g.afterlife?.inside || g.lostsave?.inside || g.ascent?.inside || g.zeropoint?.inside; }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'cvGateCity', kind: 'terminal', pos: GATE_CITY_CV.clone(), radius: 3, repeat: true, prompt: 'Step through the convergence gate',
      active: () => !!g.unlocks.convergence && !this.inside && !this.others() && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('convergence') });
    s.add({ id: 'cvGateHome', kind: 'terminal', pos: W(SPOTS.gate[0], F0, SPOTS.gate[1] - 1), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    s.add({ id: 'ceasefire', kind: 'secret', pos: W(SPOTS.table[0], F0 + 1, SPOTS.table[1]), radius: 2.6, prompt: 'Read the ceasefire', active: () => this.inside });
    // Reality Shards: one on every front
    SHARDS.forEach((S, i) => {
      const f = FRONTS[S.front];
      const m = new THREE.Group();
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshBasicMaterial({ color: f.color }));
      gem.scale.y = 1.5;
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.65, 6), new THREE.MeshBasicMaterial({ color: WHITE, side: THREE.DoubleSide }));
      m.add(gem, halo);
      m.position.copy(W(S.x, F0 + 1.4, S.z));
      s.add({ id: 'cvShard' + i, kind: 'memory', pos: m.position.clone(), radius: 1.6, auto: true, mesh: m, bob: true,
        active: () => this.inside, onUse: () => this.collectShard(i) });
    });
  }

  // ---------------------------------------------------------------- queries
  front(i) { return this.fronts[i]; }
  frontById(id) { return this.fronts.find((f) => f.id === id); }
  /** Which front a point is on (null on the Collision Point or outside). */
  frontAt(x, z) {
    const rx = x - CV.x, rz = z - CV.z, r = Math.hypot(rx, rz);
    if (r < R_CORE + 1 || r > 104) return null;
    let a = (Math.atan2(rz, rx) * 180) / Math.PI;
    a = (a + 360 + 30) % 360;
    return this.fronts[Math.floor(a / 60) % 6];
  }
  areaAt(x, z) {
    const r = Math.hypot(x - CV.x, z - CV.z);
    if (r < R_CORE + 1) return { id: 'core', name: 'The Collision Point' };
    const f = this.frontAt(x, z);
    return f ? { id: f.id, name: f.name } : null;
  }
  spot(name) { const s = SPOTS[name]; return W(s[0], F0, s[1]); }
  anchorPos(i) { return this.fronts[i].anchor.pos.clone(); }
  /** A free point on a front, optionally between rMin and rMax from `near`. */
  spotOn(i, near = null, rMin = 0, rMax = 99) {
    const f = this.fronts[i];
    for (let k = 0; k < 60; k++) {
      const [x, z] = polar(deg(f.ang + rand(-24, 24)), rand(30, 92));
      if (near) { const d = Math.hypot(CV.x + x - near.x, CV.z + z - near.z); if (d < rMin || d > rMax) continue; }
      const y = this.g.col.groundHeight(CV.x + x, CV.z + z, F0 + 0.5, 0.6);
      if (Math.abs(y - F0) < 0.05) return V(CV.x + x, F0, CV.z + z);
    }
    return f.anchor.pos.clone();
  }
  /** A free point on the Collision Point. */
  spotCore(near = null, rMin = 0, rMax = 99) {
    for (let k = 0; k < 60; k++) {
      const a = rand(0, Math.PI * 2), r = rand(4, R_CORE - 3);
      const x = CV.x + Math.cos(a) * r, z = CV.z + Math.sin(a) * r;
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      if (Math.abs(this.g.col.groundHeight(x, z, F0 + 0.5, 0.6) - F0) < 0.05) return V(x, F0, z);
    }
    return W(0, F0, 8);
  }
  arena(inset = 0) { return { x: CV.x, z: CV.z, r: 20 - inset }; }
  zoneBound() { return { x: CV.x, z: CV.z, r: R_ZONE }; }
  get captured() { return this.fronts.filter((f) => f.state === 'held').length; }
  get shardsFound() { return SHARDS.filter((_, i) => this.g.secrets.found.has('cvShard' + i)).length; }
  inRing(i, pos) { const A = this.fronts[i].anchor.pos; return Math.hypot(pos.x - A.x, pos.z - A.z) < RING; }
  /** Whoever stands in the ring: heroes (and allies) against anyone hostile. */
  ringCount(i) {
    const A = this.fronts[i].anchor.pos;
    let heroes = 0, foes = 0;
    for (const a of this.g.actors) {
      if (!a.alive || a.isTri || a.isBossPart || a.untargetable) continue;
      if (Math.hypot(a.pos.x - A.x, a.pos.z - A.z) > RING) continue;
      if (a.team === 'hero') heroes++; else if (a.team === 'enemy') foes++;
    }
    return { heroes, foes };
  }
  /** Did the alliance earn this front's champion? */
  championOf(i, choices) { const f = this.fronts[i]; return f.need(choices || {}) ? f.champion : null; }

  // ---------------------------------------------------------------- interactions
  collectShard(i) {
    const g = this.g;
    g.audio.play('fragment', { pitch: 1.1 });
    g.popup(`Reality Shard — ${FRONTS[SHARDS[i].front].world} (${this.shardsFound}/6)`, 'perfect');
    g.profile.stat('realityShards');
    if (g.shardsOn) g.upgrades.add(20, 'Reality Shard');
    if (this.shardsFound >= SHARDS.length) g.unlock('reality_shards');
  }

  /**
   * Hold a front's ring: progress only while a hero is inside and nobody
   * hostile is. Returns true the frame the front is captured.
   */
  tickCapture(i, dt) {
    const f = this.fronts[i];
    if (f.state === 'held') return false;
    const { heroes, foes } = this.ringCount(i);
    f.contested = heroes > 0 && foes > 0;
    if (heroes > 0 && foes === 0) f.progress = Math.min(1, f.progress + dt / CAPTURE_TIME);
    else if (heroes === 0) f.progress = Math.max(0, f.progress - dt / (CAPTURE_TIME * 3));
    if (f.progress >= 1) { this.setHeld(i); return true; }
    return false;
  }
  setHeld(i, quiet = false) {
    const g = this.g, f = this.fronts[i];
    f.state = 'held'; f.progress = 1; f.contested = false;
    f.anchor.coreMat.emissive.set(GOLD);
    f.anchor.gem.material.color.set(WHITE);
    f.anchor.ringMat.color.set(GOLD);
    f.flag.material.color.set(GOLD); f.flag.material.emissive.set(GOLD);
    f.groundMat.emissiveIntensity = 0.16;
    this.syncFill(f);
    if (!quiet) {
      g.audio.play('achievement', { pitch: 0.9 });
      g.fx.ring(f.anchor.pos.clone().setY(F0 + 0.2), GOLD, 1, RING * 2.4, 0.9);
      g.fx.burst(f.anchor.pos.clone().setY(F0 + 6), 80, GOLD, { speed: 10, size: 0.45, tri: true });
      g.flash(0xfff2d0, 0.35);
      g.profile.stat('frontsCaptured');
      g.events.emit('frontCaptured', i);
    }
    this.syncBarrier();
  }
  syncFill(f) { const k = Math.max(0.001, f.progress); f.anchor.fill.scale.setScalar(k); f.anchor.fillMat.opacity = f.state === 'held' ? 0.18 : 0.25 + (f.contested ? 0.2 * Math.sin(this.g.time * 20) : 0); f.anchor.fillMat.color.set(f.contested ? 0xff4a4a : GOLD); }
  get barrierOpen() { return !this.coreLocked; }
  syncBarrier() { this.barrier.visible = !!this.coreLocked; }
  openCore() { this.coreLocked = false; this.syncBarrier(); }

  /** PLAYER_UNKNOWN takes the fused fragments: the spire goes dark. */
  drainSpire() { this.spireDrained = true; this.syncSpire(); }
  syncSpire() {
    const off = !!this.spireDrained;
    this.spireCrystal.material.emissiveIntensity = off ? 0.08 : 1.1;
    this.spireCrystal.material.color.set(off ? 0x6a6a74 : 0xffffff);
    this.spire.children.forEach((c) => { if (c.geometry?.type === 'CylinderGeometry') c.visible = !off; });
    for (const r of this.spireRings) r.visible = !off;
  }
  /** A featureless, ghostly figure for the ending (who it is stays unrevealed). */
  showUnknown(pos, look) {
    const r = new Rig(CHARACTER_LOOKS.faceless);
    r.ghostify(0xc8ccd8, 0.5);
    r.root.position.copy(pos);
    r.root.rotation.y = Math.atan2(look.x - pos.x, look.z - pos.z);
    r.pose(P.idle(0), 1); r.update(0.016);
    this.group.add(r.root);
    return r.root;
  }

  // ---------------------------------------------------------------- zone switching
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.glitch(0.5);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.2 : 0.6 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'convergence';
    if (inside) {
      if (g.fractured.inside) g.fractured.setZone('city');
      if (g.forgotten.inside) g.forgotten.setZone('city');
      if (g.temple?.inside) g.temple.setZone('city');
      if (g.spored?.inside) g.spored.setZone('city');
      if (g.shorts?.inside) g.shorts.setZone('city');
      if (g.afterlife?.inside) g.afterlife.setZone('city');
      if (g.lostsave?.inside) g.lostsave.setZone('city');
      if (g.ascent?.inside) g.ascent.setZone('city');
      if (g.zeropoint?.inside) g.zeropoint.setZone('city');
    }
    this.zone = to;
    this.group.visible = inside;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.ground.visible = !inside;
    g.barrier.visible = !inside;
    g.atmo.convergence = inside ? 1 : 0;
    g.atmo.inConvergence = inside;
    if (inside) g.atmo.rift = g.atmo.riftTarget = 0;
    g.col.floor = inside ? F0 : 0;
    g.col.edgeGuard = false;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (move) {
      const p = inside ? this.spot('landing') : GATE_CITY_CV.clone().add(V(-2.8, 0, 2.8));
      this.placeHeroes(p, inside ? Math.PI : -Math.PI * 0.25);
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
    this.cityGate.visible = !!g.unlocks.convergence && !this.inside && !this.others();
    if (this.cityGate.visible) {
      this.cityGate.userData.ring.rotation.z += dt * 0.6;
      if (Math.random() < dt * 4) g.fx.aura(GATE_CITY_CV, 1.4, GOLD, 1, { h: 4.8, rise: 0.6 });
    }
    // friendly Variants from a free-roam skirmish (Prime recruited) only stay for a while
    for (const a of g.actors) if (a.ttl != null && a.alive) { a.ttl -= dt; if (a.ttl <= 0 || !this.inside) { a.alive = false; a.removeMe = true; g.fx.burst(a.center, 16, 0xff5a2a, { speed: 4, size: 0.3, tri: true }); } }
    if (!this.inside) { g.atmo.convergence = 0; return; }
    // the barrier keeps everyone out of the Collision Point while it stands
    if (this.coreLocked) {
      for (const a of [g.player, g.companion]) {
        if (!a?.alive) continue;
        const rx = a.pos.x - CV.x, rz = a.pos.z - CV.z, r = Math.hypot(rx, rz);
        if (r < R_CORE + 0.6 && r > 0.01) { a.pos.x = CV.x + (rx / r) * (R_CORE + 0.6); a.pos.z = CV.z + (rz / r) * (R_CORE + 0.6); if (a === g.player && (!this._barrierTip || t - this._barrierTip > 5)) { this._barrierTip = t; g.popup(`The barrier holds — capture ${Math.max(0, 3 - this.captured)} more front${3 - this.captured === 1 ? '' : 's'}`, 'warn'); } }
      }
      this.barrier.material.opacity = 0.14 + 0.06 * Math.sin(t * 3);
    }
    for (const f of this.fronts) {
      f.anchor.gem.rotation.y += dt * (f.state === 'held' ? 0.6 : 2);
      f.anchor.gem.position.y = 6.4 + Math.sin(t * 2 + f.i) * 0.2;
      if (f.state !== 'held') { f.anchor.ringMat.opacity = 0.4 + 0.2 * Math.sin(t * 4 + f.i); this.syncFill(f); }
      f.flag.rotation.y = Math.sin(t * 2 + f.i) * 0.3;
    }
    this.seams.forEach((s, i) => { s.material.opacity = 0.08 + 0.06 * Math.abs(Math.sin(t * 7 + i * 1.7)); });
    this.spireRings.forEach((r, i) => { r.rotation.x = t * (0.5 + i * 0.3); r.rotation.y = t * (0.7 - i * 0.2); });
    this.spireCrystal.rotation.y += dt * 0.4;
    this.camp.visible = !!this.campOn;
    if (this.campOn) { this.campFlames.forEach((m, i) => { m.scale.y = 1 + Math.sin(t * 9 + i * 2) * 0.2; }); this.light.intensity = 3 + Math.sin(t * 7) * 0.6; }
  }

  // ---------------------------------------------------------------- save
  resetState() {
    for (const f of this.fronts) {
      f.state = 'war'; f.progress = 0; f.contested = false;
      f.anchor.coreMat.emissive.set(f.color);
      f.anchor.gem.material.color.set(f.color);
      f.anchor.ringMat.color.set(f.color);
      f.flag.material.color.set(f.color); f.flag.material.emissive.set(f.color);
      f.groundMat.emissiveIntensity = 0.05;
      this.syncFill(f);
    }
    this.coreLocked = true;
    this.syncBarrier();
    this.spireDrained = false;
    this.syncSpire();
    this.locked = false;
    this.campOn = false;
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 9). */
  restoreAll() { for (const f of this.fronts) if (f.state !== 'held') this.setHeld(f.i, true); this.openCore(); this.campOn = true; this.spireDrained = true; this.syncSpire(); }
  serialize() { return { zone: this.zone, held: this.fronts.filter((f) => f.state === 'held').map((f) => f.i), progress: this.fronts.map((f) => +f.progress.toFixed(3)), core: !this.coreLocked, drained: !!this.spireDrained, camp: !!this.campOn }; }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    for (const i of d.held || []) this.setHeld(i, true);
    (d.progress || []).forEach((p, i) => { if (this.fronts[i].state !== 'held') this.fronts[i].progress = Math.min(0.95, p || 0); });
    if (d.core) this.openCore();
    if (d.drained) { this.spireDrained = true; this.syncSpire(); }
    this.campOn = !!d.camp;
  }
}

export { W as cvPos, SPOTS as CV_SPOTS, SHARDS as CV_SHARDS, RING as CV_RING, CAPTURE_TIME as CV_CAPTURE_TIME, R_CORE as CV_R_CORE };
