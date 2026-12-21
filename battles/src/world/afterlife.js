import * as THREE from 'three';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';
import { rand } from '../core/util.js';

/**
 * The Gaming Afterlife (Chapter 8): where games go when nobody plays them any
 * more, an original location in this non-canon continuity. A pocket zone far
 * to the north-west of the district. Every platform floats over an endless
 * blue void full of glowing triangles. From south to north:
 *   the Respawn Point (the triangle gate home, later the camp) → the Menu (the
 *   hub), with the Hall of Saves to the west (over a bridge of phase tiles that
 *   swap every few seconds) and the Continue Screen to the east → a climb of
 *   floating steps to the Lost Level → the Memory Core (three sockets) → the
 *   Throne of Triangles (the boss arena).
 * Fall into the void and you come back at the last solid platform you stood on.
 */
export const AF = { x: -420, z: -420, top: 30 };
const T = AF.top;
const KILL_Y = T - 22;
export const GATE_CITY_AF = new THREE.Vector3(-96, 0, 48);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(AF.x + x, y, AF.z + z);
const R_ZONE = 124;
const BLUE = 0x38b6ff, PINK = 0xff6ad8, WHITE = 0xf4f8ff;

// static platforms: id, name, centre x z, width, depth, height offset
const PLATS = [
  { id: 'spawn', name: 'The Respawn Point', x: 0, z: 92, w: 28, d: 28 },
  { id: 'hub', name: 'The Menu', x: 0, z: 30, w: 22, d: 22 },
  { id: 'saves', name: 'The Hall of Saves', x: -55.5, z: 30, w: 24, d: 26 },
  { id: 'cont', name: 'The Continue Screen', x: 56, z: 30, w: 24, d: 26 },
  { id: 'lost', name: 'The Lost Level', x: 0, z: -12, w: 16, d: 16, y: 3 },
  { id: 'core', name: 'The Memory Core', x: 0, z: -44, w: 22, d: 16 },
  { id: 'throne', name: 'The Throne of Triangles', x: 0, z: -92, w: 42, d: 42 },
  // walkways (named after where they lead)
  { id: 'walkS', name: 'The Menu', x: 0, z: 59.5, w: 5, d: 37.4, walk: true },
  { id: 'walkE', name: 'The Continue Screen', x: 28, z: 30, w: 34, d: 4, walk: true },
  { id: 'walkC', name: 'The Memory Core', x: 0, z: -28, w: 5, d: 16, walk: true, y: 1.5 },
  { id: 'walkT', name: 'The Throne of Triangles', x: 0, z: -61.5, w: 6, d: 19, walk: true },
  // the climb from the Menu up to the Lost Level
  { id: 'step1', name: 'The Lost Level', x: -3, z: 15, w: 3.4, d: 3.4, y: 0.9, step: true },
  { id: 'step2', name: 'The Lost Level', x: 2, z: 10.5, w: 3.4, d: 3.4, y: 1.8, step: true },
  { id: 'step3', name: 'The Lost Level', x: -2, z: 6, w: 3.4, d: 3.4, y: 2.6, step: true },
  { id: 'step4', name: 'The Lost Level', x: 2.5, z: 1.5, w: 3.4, d: 3.4, y: 3, step: true },
  // hidden ledges (each has a bounce pad back up)
  { id: 'ledgeGO', name: 'A Game Over Screen', x: 69, z: 50, w: 10, d: 8, y: -9, hidden: true },
  { id: 'ledgeUnder', name: 'Under the Respawn Point', x: -6, z: 113, w: 8, d: 6, y: -7, hidden: true },
];
// phase tiles across to the Hall of Saves: set A and set B swap every PHASE seconds
const PHASE = 4;
const PHASE_TILES = Array.from({ length: 8 }, (_, i) => ({ x: -13.5 - i * 4, z: 30, set: i % 2 ? 'B' : 'A' }));
// the Memory Core sockets and the door to the Throne
const CORE = { x: 0, z: -46 };
const DOOR = { x0: -3, x1: 3, z0: -53, z1: -52, h: 6 };
// memory fragments: x, height above the platform, z, platform; the first three are the story's
const MEMS = [
  { x: -62, y: 1.4, z: 22, plat: 'saves', title: 'SAVE 01 — The Arcade' },
  { x: 62, y: 1.4, z: 22, plat: 'cont', title: 'CONTINUE? — The Promise' },
  { x: 0, y: 1.4, z: -16, plat: 'lost', title: 'LEVEL ?? — The Last Day' },
  { x: 71, y: 1.4, z: 50, plat: 'ledgeGO', title: 'GAME OVER — The Rain', hidden: true },
  { x: -8, y: 1.4, z: 112, plat: 'ledgeUnder', title: 'NEW GAME — The First Time', hidden: true },
];
// Lost Lives (1-UP collectibles): x, height above the platform, z
const LIVES = [[11, 1.2, 103], [-9, 3.6, 30], [-64, 1.2, 40], [64, 1.2, 40], [-25, 1.2, 30], [6, 1.2, -8]];
// bounce pads on the hidden ledges: where they are and where they throw you
const PADS = [{ x: 72, z: 52, plat: 'ledgeGO', to: [62, 38], flight: 1.25 }, { x: -4, z: 114, plat: 'ledgeUnder', to: [-4, 100], flight: 1.4 }];
// floor triangles in the arena that shelter you from the Reality Rewrite
const SAFE = [[-11, -84], [11, -84], [0, -104]];
const SPOTS = { gate: [0, 104], camp: [6, 92], fire: [4, 88], spawn: [0, 96], hub: [0, 30], saves: [-56, 30], cont: [56, 30], sign: [56, 20], lost: [0, -12], core: [0, -44], arena: [0, -92], throne: [0, -108], memSaves: [-62, 22], memCont: [62, 22], memLost: [0, -16] };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function gridTex(line = '#38b6ff', base = '#0a1630') {
  return canvasTex(64, 64, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = line; x.globalAlpha = 0.55; x.lineWidth = 2; x.strokeRect(1, 1, 62, 62);
    x.globalAlpha = 0.25; x.beginPath(); x.moveTo(32, 10); x.lineTo(52, 50); x.lineTo(12, 50); x.closePath(); x.stroke();
  });
}
function wrap(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
const TRI = new THREE.CircleGeometry(1, 3);

export class Afterlife {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.plats = {};
    this.tiles = [];
    this.ghosts = {};
    this.lastSafe = W(0, T, 96);
    this.build();
    this.buildGates();
    this.addItems();
    this.resetState();
  }

  get inside() { return this.zone === 'afterlife'; }

  // ---------------------------------------------------------------- construction
  build() {
    const g = this.g, grp = this.group;
    const side = new THREE.MeshStandardMaterial({ color: 0x0a1428, roughness: 0.4, metalness: 0.3, emissive: 0x08204a, emissiveIntensity: 0.5 });
    const edgeMat = new THREE.LineBasicMaterial({ color: BLUE });
    for (const p of PLATS) {
      const top = T + (p.y || 0);
      const th = p.step ? 1.2 : p.walk ? 1.6 : 3;
      const topMat = new THREE.MeshStandardMaterial({ map: wrap(gridTex(p.hidden ? '#8a6aff' : '#38b6ff'), p.w / 4, p.d / 4), roughness: 0.35, metalness: 0.2, emissive: 0x0a2050, emissiveIntensity: 0.35 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, th, p.d), [side, side, topMat, side, side, side]);
      m.position.copy(W(p.x, top - th / 2, p.z));
      m.receiveShadow = true;
      grp.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edgeMat);
      m.add(e);
      // a glowing triangle hanging under every big platform
      if (!p.step && !p.walk) {
        const tri = new THREE.Mesh(TRI, new THREE.MeshBasicMaterial({ color: p.hidden ? 0x8a6aff : BLUE, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
        tri.scale.setScalar(Math.min(p.w, p.d) * 0.32);
        tri.rotation.x = -Math.PI / 2;
        tri.position.copy(W(p.x, top - th - 2.5, p.z));
        grp.add(tri);
      }
      const box = g.col.add({ minX: AF.x + p.x - p.w / 2, maxX: AF.x + p.x + p.w / 2, minY: top - th, maxY: top, minZ: AF.z + p.z - p.d / 2, maxZ: AF.z + p.z + p.d / 2, tp: true });
      this.plats[p.id] = { ...p, top, mesh: m, box };
    }
    // phase tiles
    for (const tdef of PHASE_TILES) {
      const col = tdef.set === 'A' ? BLUE : PINK;
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.7, transparent: true, opacity: 0.85, roughness: 0.3 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.8, 3.8), mat);
      m.position.copy(W(tdef.x, T - 0.4, tdef.z));
      grp.add(m);
      const box = g.col.add({ minX: AF.x + tdef.x - 1.9, maxX: AF.x + tdef.x + 1.9, minY: T - 0.8, maxY: T, minZ: AF.z + tdef.z - 1.9, maxZ: AF.z + tdef.z + 1.9, tp: true });
      this.tiles.push({ ...tdef, mesh: m, mat, box });
    }
    this.buildCore();
    this.buildThrone();
    this.buildSign();
    this.buildSky();
    this.buildDecor();
    this.buildPads();
    this.buildCamp();
  }

  buildCore() {
    const g = this.g, grp = this.group;
    const c = W(CORE.x, T, CORE.z);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), new THREE.MeshStandardMaterial({ color: 0x9ad8ff, emissive: BLUE, emissiveIntensity: 0.6, transparent: true, opacity: 0.8, roughness: 0.1 }));
    crystal.position.copy(c).setY(T + 4);
    crystal.scale.y = 1.5;
    grp.add(crystal);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 1, 3), new THREE.MeshStandardMaterial({ color: 0x14244a, emissive: 0x0a2a6a, emissiveIntensity: 0.5 }));
    base.position.copy(c).setY(T + 0.5);
    grp.add(base);
    g.col.add({ minX: c.x - 2.4, maxX: c.x + 2.4, minY: T, maxY: T + 1, minZ: c.z - 2.4, maxZ: c.z + 2.4, tp: true });
    this.sockets = [0, 1, 2].map((i) => {
      const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
      const m = new THREE.Mesh(TRI, new THREE.MeshBasicMaterial({ color: 0x2a3a5a, side: THREE.DoubleSide }));
      m.scale.setScalar(0.6);
      m.position.copy(c).add(V(Math.cos(a) * 2.6, 3, Math.sin(a) * 2.6));
      grp.add(m);
      return m;
    });
    this.core = { crystal, base, pos: c, open: false };
    // the door to the Throne: a wall of white triangles
    const dm = new THREE.Mesh(new THREE.BoxGeometry(DOOR.x1 - DOOR.x0, DOOR.h, DOOR.z1 - DOOR.z0), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.55, depthWrite: false }));
    dm.position.copy(W((DOOR.x0 + DOOR.x1) / 2, T + DOOR.h / 2, (DOOR.z0 + DOOR.z1) / 2));
    grp.add(dm);
    const box = g.col.add({ minX: AF.x + DOOR.x0, maxX: AF.x + DOOR.x1, minY: T, maxY: T + DOOR.h, minZ: AF.z + DOOR.z0, maxZ: AF.z + DOOR.z1, tp: true });
    this.door = { mesh: dm, box, open: false, k: 0 };
  }

  buildThrone() {
    const grp = this.group, A = this.arena(0);
    // a ring of white triangles standing around the arena edge
    const mat = new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      const m = new THREE.Mesh(TRI, mat);
      m.scale.setScalar(2.2);
      m.position.set(A.x + Math.cos(a) * (A.r + 1.5), T + 3.5, A.z + Math.sin(a) * (A.r + 1.5));
      m.rotation.y = -a + Math.PI / 2;
      m.rotation.z = Math.PI / 2;
      grp.add(m);
    }
    const throne = new THREE.Mesh(new THREE.BoxGeometry(5, 7, 2), new THREE.MeshStandardMaterial({ color: 0xe8ecf8, emissive: 0x6a7aa0, emissiveIntensity: 0.4 }));
    throne.position.copy(W(SPOTS.throne[0], T + 3.5, SPOTS.throne[1] - 3));
    grp.add(throne);
    this.safe = SAFE.map(([x, z]) => {
      const m = new THREE.Mesh(TRI, new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      m.scale.setScalar(2.4);
      m.rotation.x = -Math.PI / 2;
      m.position.copy(W(x, T + 0.06, z));
      grp.add(m);
      return { mesh: m, pos: W(x, T, z) };
    });
  }

  buildSign() {
    const grp = this.group;
    this.signCanvas = document.createElement('canvas'); this.signCanvas.width = 512; this.signCanvas.height = 256;
    this.signTex = new THREE.CanvasTexture(this.signCanvas); this.signTex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshBasicMaterial({ map: this.signTex, transparent: true }));
    s.position.copy(W(SPOTS.sign[0], T + 5, SPOTS.sign[1] - 4));
    grp.add(s);
    this.sign = s;
    this.drawSign(9);
    // the hub's floating MENU letters
    const menu = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(512, 120, (x, w, h) => {
      x.fillStyle = '#bfe8ff'; x.font = 'bold 74px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = '#38b6ff'; x.shadowBlur = 18; x.fillText('▶ MENU', w / 2, h / 2);
    }) }));
    menu.position.copy(W(0, T + 7, 22));
    grp.add(menu);
    this.menuSign = menu;
  }
  drawSign(n, mode = 'count') {
    const x = this.signCanvas.getContext('2d'), w = 512, h = 256;
    x.clearRect(0, 0, w, h);
    x.fillStyle = 'rgba(4,10,28,0.85)'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#38b6ff'; x.lineWidth = 6; x.strokeRect(4, 4, w - 8, h - 8);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#e8f4ff'; x.font = 'bold 64px monospace';
    if (mode === 'yes') { x.fillText('CONTINUING…', w / 2, h / 2); }
    else {
      x.fillText('CONTINUE?', w / 2, 86);
      x.fillStyle = '#38b6ff'; x.font = 'bold 90px monospace'; x.fillText(String(n), w / 2, 184);
    }
    this.signTex.needsUpdate = true;
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false,
      uniforms: { uTime: this.g.uniforms.uTime },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vP);
          vec3 c = mix(vec3(0.02, 0.05, 0.14), vec3(0.01, 0.02, 0.06), smoothstep(-0.2, 0.8, d.y));
          c += vec3(0.05, 0.25, 0.6) * pow(1.0 - abs(d.y), 6.0) * 0.6;
          // drifting pixel stars
          vec2 q = vec2(atan(d.z, d.x) * 40.0, d.y * 40.0);
          vec2 cell = floor(q);
          float r = h(cell);
          if (r > 0.985) c += vec3(0.6, 0.85, 1.0) * (0.5 + 0.5 * sin(uTime * 2.0 + r * 40.0));
          // a slow lattice of faint triangles
          vec2 g = vec2(atan(d.z, d.x) * 6.0 + uTime * 0.02, d.y * 6.0);
          vec2 f = fract(g) - 0.5;
          float tri = max(abs(f.x) * 0.866 + f.y * 0.5, -f.y) - 0.3;
          if (abs(tri) < 0.012) c += vec3(0.1, 0.4, 0.8) * 0.5;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(360, 32, 20), mat);
    dome.position.set(AF.x, T, AF.z);
    dome.frustumCulled = false;
    this.group.add(dome);
  }

  buildDecor() {
    // glowing blue triangles drifting in the void around everything
    const mats = [BLUE, 0x6ad0ff, 0x8a6aff].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.drift = [];
    for (let i = 0; i < 46; i++) {
      const m = new THREE.Mesh(TRI, mats[i % 3]);
      const a = rand(0, Math.PI * 2), r = rand(20, 115);
      m.position.copy(W(Math.cos(a) * r, T + rand(-30, 25), Math.sin(a) * r));
      m.scale.setScalar(rand(0.6, 2.6));
      m.rotation.set(rand(0, 6), rand(0, 6), 0);
      this.group.add(m);
      this.drift.push({ m, sp: rand(0.2, 0.7), y0: m.position.y, ph: rand(0, 6) });
    }
  }

  buildCamp() {
    const grp = new THREE.Group();
    const s = SPOTS.fire;
    grp.position.copy(W(s[0], T, s[1]));
    const mat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    this.campFlames = [0, 1, 2].map((i) => { const m = new THREE.Mesh(TRI, mat); m.scale.setScalar(0.5 + i * 0.12); m.position.y = 0.6 + i * 0.1; m.rotation.y = i * 1.05; grp.add(m); return m; });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 4, 3), new THREE.MeshStandardMaterial({ color: 0x14244a, emissive: 0x0a2a6a, emissiveIntensity: 0.6 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.1;
    grp.add(ring);
    this.light = new THREE.PointLight(BLUE, 0, 12);
    this.light.position.y = 1.2;
    grp.add(this.light);
    grp.visible = false;
    this.group.add(grp);
    this.camp = grp;
  }

  buildPads() {
    this.pads = PADS.map((p) => {
      const top = this.plats[p.plat].top;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.3, 3), new THREE.MeshStandardMaterial({ color: 0x8a6aff, emissive: 0x8a6aff, emissiveIntensity: 1 }));
      m.position.copy(W(p.x, top + 0.15, p.z));
      this.group.add(m);
      return { ...p, mesh: m, pos: W(p.x, top, p.z), cd: 0 };
    });
  }

  buildGates() {
    const g = this.g;
    const make = () => {
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.22, 6, 3), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, emissive: BLUE, emissiveIntensity: 1.6 }));
      frame.rotation.z = Math.PI / 2;
      frame.position.y = 2.4;
      const fill = new THREE.Mesh(TRI, new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill.scale.setScalar(2.4);
      fill.rotation.z = Math.PI / 2;
      fill.position.y = 2.4;
      grp.add(frame, fill);
      grp.userData.fill = fill;
      grp.userData.frame = frame;
      return grp;
    };
    this.cityGate = make();
    this.cityGate.position.copy(GATE_CITY_AF);
    this.cityGate.rotation.y = Math.PI / 4;
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.afGate = make();
    this.afGate.position.copy(W(SPOTS.gate[0], T, SPOTS.gate[1]));
    this.group.add(this.afGate);
  }

  others() { const g = this.g; return g.lab.inside || g.fractured.inside || g.forgotten.inside || g.temple?.inside || g.spored?.inside || g.shorts?.inside || g.convergence?.inside || g.lostsave?.inside || g.ascent?.inside || g.zeropoint?.inside; }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'afterGateCity', kind: 'terminal', pos: GATE_CITY_AF.clone(), radius: 3, repeat: true, prompt: 'Step through the triangle gate',
      active: () => !!g.unlocks.afterlife && !this.inside && !this.others() && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('afterlife') });
    s.add({ id: 'afterGateHome', kind: 'terminal', pos: W(SPOTS.gate[0], T, SPOTS.gate[1] - 1), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    s.add({ id: 'continueSign', kind: 'terminal', pos: W(SPOTS.sign[0], T, SPOTS.sign[1]), radius: 3, repeat: true, prompt: 'Press CONTINUE',
      active: () => this.inside && !g.inCombat && !(this.contT > 0), onUse: () => this.pressContinue() });
    s.add({ id: 'coreSockets', kind: 'terminal', pos: W(CORE.x, T, CORE.z + 4), radius: 3.4, repeat: true,
      prompt: () => (this.storyMems >= 3 ? 'Place the memory fragments in the Core' : `The Memory Core — ${this.storyMems}/3 memory fragments`),
      active: () => this.inside && !this.core.open, onUse: () => this.useCore() });
    s.add({ id: 'gameover', kind: 'secret', pos: W(66, this.plats.ledgeGO.top, 47), radius: 2.6, prompt: 'Read the GAME OVER screen', active: () => this.inside });
    // memory fragments
    MEMS.forEach((M, i) => {
      const m = new THREE.Group();
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), new THREE.MeshBasicMaterial({ color: M.hidden ? 0xc8b0ff : 0xbfe8ff }));
      shard.scale.y = 1.6;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.65, 3), new THREE.MeshBasicMaterial({ color: BLUE, side: THREE.DoubleSide }));
      m.add(shard, ring);
      m.position.copy(W(M.x, this.plats[M.plat].top + M.y, M.z));
      s.add({ id: 'afMem' + i, kind: 'memory', pos: m.position.clone(), radius: 1.8, auto: true, mesh: m, bob: true,
        active: () => this.inside && !g.inCombat && !g.director.active, onUse: () => this.collectMemory(i) });
    });
    // Lost Lives
    const lifeTex = canvasTex(48, 48, (c) => {
      c.fillStyle = '#4cff8a'; c.beginPath(); c.moveTo(24, 42); c.bezierCurveTo(2, 26, 6, 6, 24, 16); c.bezierCurveTo(42, 6, 46, 26, 24, 42); c.fill();
      c.fillStyle = '#0a2a14'; c.font = 'bold 13px monospace'; c.textAlign = 'center'; c.fillText('1UP', 24, 29);
    });
    LIVES.forEach(([x, y, z], i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: lifeTex, transparent: true, side: THREE.DoubleSide }));
      const plat = this.platAt(AF.x + x, AF.z + z) || this.plats.hub;
      m.position.copy(W(x, (i === 1 ? T : plat.top) + y, z));
      s.add({ id: 'afLife' + i, kind: 'memory', pos: m.position.clone(), radius: 1.5, auto: true, mesh: m, bob: true,
        active: () => this.inside, onUse: () => this.collectLife(i) });
    });
    // a high floating triangle over the Menu holds one of the Lost Lives
    const perch = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.4, 3), new THREE.MeshStandardMaterial({ color: BLUE, emissive: BLUE, emissiveIntensity: 0.8 }));
    perch.position.copy(W(-9, T + 2.2, 30));
    this.group.add(perch);
    g.col.add({ minX: AF.x - 10.1, maxX: AF.x - 7.9, minY: T + 2, maxY: T + 2.4, minZ: AF.z + 28.9, maxZ: AF.z + 31.1, tp: true });
  }

  // ---------------------------------------------------------------- memory ghosts
  ensureGhosts() {
    if (this.ghosts.colton) return;
    for (const [id, look, col] of [['colton', 'colton', 0x8fd0ff], ['friend', 'faceless', 0xe8ecff], ['isaiah', 'isaiah', 0xffc27a], ['omni', 'omniColton', 0xffffff]]) {
      const r = new Rig(CHARACTER_LOOKS[look]);
      r.ghostify(col, 0.42);
      r.root.visible = false;
      this.group.add(r.root);
      this.ghosts[id] = { rig: r, pose: 'idle', ph: Math.random() * 6 };
    }
  }
  /** Place a memory ghost: [x, z, yaw, pose] in zone coordinates (or hide it with null). */
  placeGhost(id, spec) {
    this.ensureGhosts();
    const n = this.ghosts[id];
    n.rig.root.visible = !!spec;
    if (!spec) return;
    const plat = this.platAt(AF.x + spec[0], AF.z + spec[1]);
    n.rig.root.position.copy(W(spec[0], plat ? plat.top : T, spec[1]));
    n.rig.root.rotation.y = spec[2];
    n.pose = spec[3] || 'idle';
    n.rig.pose((P[n.pose] || P.idle)(0), 100); n.rig.update(0.5);
  }
  hideGhosts() { for (const id of Object.keys(this.ghosts)) this.placeGhost(id, null); }
  ghostPos(id) { return this.ghosts[id]?.rig.root.position.clone(); }

  // ---------------------------------------------------------------- queries
  platAt(x, z, pad = 0) {
    const rx = x - AF.x, rz = z - AF.z;
    for (const p of Object.values(this.plats)) if (Math.abs(rx - p.x) <= p.w / 2 + pad && Math.abs(rz - p.z) <= p.d / 2 + pad) return p;
    return null;
  }
  tileAt(x, z) { const rx = x - AF.x, rz = z - AF.z; return this.tiles.find((t) => Math.abs(rx - t.x) <= 2 && Math.abs(rz - t.z) <= 2) || null; }
  areaAt(x, z) {
    const p = this.platAt(x, z);
    if (p) return { id: p.walk || p.step ? p.id : p.id, name: p.name };
    if (this.tileAt(x, z)) return { id: 'phase', name: 'The Phase Bridge' };
    return null;
  }
  spot(name) { const s = SPOTS[name]; const p = this.platAt(AF.x + s[0], AF.z + s[1]); return W(s[0], p ? p.top : T, s[1]); }
  plat(id) { return this.plats[id]; }
  spotOn(id, near = null, rMin = 0, rMax = 99) {
    const p = this.plats[id];
    for (let k = 0; k < 50; k++) {
      const x = AF.x + p.x + rand(-1, 1) * (p.w / 2 - 2), z = AF.z + p.z + rand(-1, 1) * (p.d / 2 - 2);
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      const y = this.g.col.groundHeight(x, z, p.top + 0.5, 0.5);
      if (Math.abs(y - p.top) < 0.05) return V(x, y, z);
    }
    return W(p.x, p.top, p.z);
  }
  arena(inset = 0) { return { x: AF.x + SPOTS.arena[0], z: AF.z + SPOTS.arena[1], r: 20 - inset }; }
  zoneBound() { return { x: AF.x, z: AF.z, r: R_ZONE }; }
  safeAt(pos) { return this.safe.some((s) => Math.hypot(pos.x - s.pos.x, pos.z - s.pos.z) < 2.3 && Math.abs(pos.y - s.pos.y) < 1.5); }
  setSafeGlow(on) { for (const s of this.safe) s.mesh.material.opacity = on ? 0.8 : 0.35; this.safeGlow = on; }
  get memsFound() { return MEMS.filter((_, i) => this.g.secrets.found.has('afMem' + i)).length; }
  get storyMems() { return [0, 1, 2].filter((i) => this.g.secrets.found.has('afMem' + i)).length; }
  get livesFound() { return LIVES.filter((_, i) => this.g.secrets.found.has('afLife' + i)).length; }
  memTitle(i) { return MEMS[i].title; }

  // ---------------------------------------------------------------- interactions
  collectMemory(i) {
    const g = this.g;
    g.audio.play('fragment', { pitch: 1.3 });
    g.glitch(0.4);
    g.popup(`Memory fragment — ${MEMS[i].title}`, 'perfect');
    g.profile.stat('memoriesFound');
    if (g.shardsOn) g.upgrades.add(MEMS[i].hidden ? 30 : 15, 'Memory fragment');
    g.events.emit('memory', i);
    if (this.memsFound >= MEMS.length) g.unlock('memories_all');
    if (i < 3) this.syncSockets();
    // the story plays the replay as a cutscene; in free roam it is a few lines
    if (g.mission?.chapter === 8 && g.mission.S?.on?.memory) g.mission.event('memory', i);
    else g.replayMemory?.(i);
  }
  collectLife(i) {
    const g = this.g;
    g.audio.play('levelup', { pitch: 1.6 });
    const n = this.livesFound;
    g.popup(`Lost Life ${n}/${LIVES.length}  1UP`, 'perfect');
    g.player.hp = g.player.maxHp;
    g.profile.stat('livesFound');
    if (g.shardsOn) g.upgrades.add(10, 'Lost Life');
    if (n >= LIVES.length) { g.unlock('lives'); g.talk([['isaiah', 'Six extra lives. Somebody, somewhere, really needed these.']]); }
  }
  pressContinue() {
    const g = this.g;
    this.contT = 3;
    this.drawSign(0, 'yes');
    g.audio.play('achievement', { pitch: 1.4 });
    g.player.hp = Math.min(g.player.maxHp, g.player.hp + g.player.maxHp * 0.25);
    g.fx.burst(this.sign.position.clone(), 40, BLUE, { speed: 6, size: 0.3, tri: true });
    g.unlock('continue_yes');
  }
  useCore() {
    const g = this.g;
    if (this.storyMems < 3) { g.popup(`The Core needs three memory fragments (${this.storyMems}/3)`, 'warn'); g.audio.play('ui_deny'); return; }
    if (g.mission?.chapter === 8 && g.mission.step !== 'complete') { g.mission.event('coreUse'); return; }
    this.openCore();
  }
  syncSockets() { this.sockets.forEach((m, i) => { const on = this.g.secrets.found.has('afMem' + i) || this.core.open; m.material.color.set(on ? 0xbfe8ff : 0x2a3a5a); }); }
  openCore({ quiet = false } = {}) {
    const g = this.g;
    this.core.open = true;
    this.door.open = true;
    this.door.box.disabled = true;
    if (quiet) { this.door.k = 1; this.syncDoor(); }
    this.syncSockets();
    this.core.crystal.material.emissive.set(WHITE);
    if (!quiet) { g.audio.play('portalOpen', { pitch: 0.7 }); g.fx.burst(this.core.crystal.position.clone(), 80, BLUE, { speed: 10, size: 0.4, tri: true }); }
  }
  closeCore() {
    this.core.open = false;
    this.door.open = false; this.door.k = 0; this.door.box.disabled = false;
    this.syncDoor();
    this.core.crystal.material.emissive.set(BLUE);
    this.syncSockets();
  }
  syncDoor() { const D = this.door; D.mesh.visible = D.k < 0.99; D.mesh.scale.y = Math.max(0.01, 1 - D.k); D.mesh.position.y = T + DOOR.h / 2 * (1 - D.k); }

  // ---------------------------------------------------------------- zone switching
  travel(to) {
    const g = this.g;
    if (g.inCombat && to === 'city') { g.popup('Not while fighting', 'warn'); g.audio.play('ui_deny'); return; }
    g.glitch(0.4);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.2 : 0.7 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'afterlife';
    if (inside) {
      if (g.fractured.inside) g.fractured.setZone('city');
      if (g.forgotten.inside) g.forgotten.setZone('city');
      if (g.temple?.inside) g.temple.setZone('city');
      if (g.spored?.inside) g.spored.setZone('city');
      if (g.shorts?.inside) g.shorts.setZone('city');
      if (g.convergence?.inside) g.convergence.setZone('city');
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
    g.atmo.afterlife = inside ? 1 : 0;
    g.atmo.inAfterlife = inside;
    if (inside) g.atmo.rift = g.atmo.riftTarget = 0;
    g.col.floor = inside ? -400 : 0;
    g.col.edgeGuard = inside;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (move) {
      const p = inside ? W(0, T, 98) : GATE_CITY_AF.clone().add(V(2.8, 0, -2.8));
      this.placeHeroes(p, inside ? Math.PI : Math.PI * 0.75);
    }
    if (inside) { this.lastSafe = W(0, T, 98); this.noFall = true; }
    g.events.emit('zone', to);
  }

  placeHeroes(p, yaw) {
    const g = this.g, pl = g.player, c = g.companion;
    pl.pos.copy(p); pl.vel.set(0, 0, 0); pl.yaw = yaw;
    if (c.enabled) { c.pos.copy(p).add(V(1.6, 0, 1.2)); c.vel.set(0, 0, 0); c.yaw = yaw; }
    g.camera.yaw = yaw; g.camera.snap();
  }

  /** The void: heroes come back to the last solid platform (a little hurt); enemies are erased. */
  updateFalls() {
    const g = this.g;
    for (const a of g.actors) {
      if (!a.alive || a.pos.y > KILL_Y) continue;
      if (a === g.player) {
        a.pos.copy(this.lastSafe); a.vel.set(0, 0, 0); a.iframes = 1.2;
        if (a.action?.kind !== 'transform') a.action = null;
        a.setState('idle');
        a.hp = Math.max(1, a.hp - Math.round(a.maxHp * 0.08));
        g.camera.snap();
        g.glitch(0.6); g.audio.play('portalEnter', { pitch: 1.4 });
        g.popup('Fell into the void — respawned', 'warn');
        this.noFall = false;
        g.events.emit('fell');
      } else if (a === g.companion) {
        a.warpTo?.(g.player);
        a.pos.y = Math.max(a.pos.y, g.player.pos.y);
      } else if (a.isBoss || a.isElite) {
        const A = this.arena(4);
        a.pos.set(A.x + rand(-6, 6), T, A.z + rand(-6, 6)); a.vel.set(0, 0, 0);
      } else if (a.team === 'enemy') {
        a.voided = true;
        a.hp = 0;
        g.fx.burst(a.center, 20, BLUE, { speed: 6, tri: true });
        a.die?.({ dmg: 0, attacker: g.player, type: 'void' });
        a.removeMe = true;
        g.profile.stat('voidKills');
        g.events.emit('voidKill', a);
      }
    }
  }

  /** Swap the phase tiles: set A for PHASE seconds, then set B. They flicker for the last second. */
  updatePhase(dt) {
    const g = this.g;
    this.phaseT = (this.phaseT + dt) % (PHASE * 2);
    const on = this.phaseT < PHASE ? 'A' : 'B';
    const left = PHASE - (this.phaseT % PHASE);
    const warn = left < 1;
    for (const tl of this.tiles) {
      const solid = tl.set === on || (left > PHASE - 0.25);
      tl.box.disabled = !solid;
      tl.mesh.visible = solid;
      if (solid) tl.mat.opacity = warn && tl.set === on ? (Math.sin(g.time * 30) > 0 ? 0.85 : 0.2) : 0.85;
    }
    if (on !== this.phaseOn) {
      this.phaseOn = on;
      if (this.inside && g.player.pos.distanceTo(W(-30, T, 30)) < 30) g.audio.play('blip', { pitch: on === 'A' ? 1.2 : 0.9, vol: 0.35 });
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, t = g.time;
    this.cityGate.visible = !!g.unlocks.afterlife && !this.inside && !this.others();
    if (this.cityGate.visible) {
      this.cityGate.userData.fill.material.opacity = 0.25 + 0.15 * Math.sin(t * 2);
      this.cityGate.userData.frame.rotation.x = Math.sin(t) * 0.1;
      if (Math.random() < dt * 4) g.fx.aura(GATE_CITY_AF, 1.4, BLUE, 1, { h: 4.6, rise: 0.6 });
    }
    if (!this.inside) { g.atmo.afterlife = 0; return; }
    const pl = g.player;
    this.updatePhase(dt);
    this.updateFalls();
    // only solid ground counts as safe: not the phase tiles, not the hidden ledges
    if (pl.alive && pl.grounded) {
      const p = this.platAt(pl.pos.x, pl.pos.z, -0.6);
      if (p && !p.hidden && Math.abs(pl.pos.y - p.top) < 0.3) this.lastSafe.copy(pl.pos);
      if (p?.id === 'saves' && this.noFall && this.crossedFrom === 'hub') { this.crossedFrom = null; g.unlock('phase_walk'); }
      if (p?.id === 'hub') { this.crossedFrom = 'hub'; this.noFall = true; }
    }
    // bounce pads
    for (const pd of this.pads) {
      pd.cd -= dt;
      pd.mesh.rotation.y += dt * 2;
      if (pd.cd > 0 || !pl.alive || !pl.grounded) continue;
      if (Math.hypot(pl.pos.x - pd.pos.x, pl.pos.z - pd.pos.z) < 1.3 && Math.abs(pl.pos.y - pd.pos.y) < 0.6) {
        pd.cd = 1;
        const to = W(pd.to[0], T, pd.to[1]);
        const dir = V(to.x - pl.pos.x, 0, to.z - pl.pos.z);
        const flight = pd.flight;
        pl.vel.set(dir.x / flight, 24, dir.z / flight);
        pl.grounded = false;
        g.audio.play('jump', { pitch: 0.7 });
        g.fx.ring(pd.pos.clone().setY(pd.pos.y + 0.2), 0x8a6aff, 0.3, 3, 0.4);
      }
    }
    // the Continue sign counts down when nobody presses it
    if (this.contT > 0) { this.contT -= dt; if (this.contT <= 0) this.drawSign(9); }
    else {
      const n = 9 - Math.floor(t % 10);
      if (n !== this._signN) { this._signN = n; this.drawSign(n); }
    }
    for (const d of this.drift) { d.m.rotation.y += dt * d.sp; d.m.position.y = d.y0 + Math.sin(t * d.sp + d.ph) * 1.5; }
    this.core.crystal.rotation.y += dt * (this.core.open ? 1.2 : 0.4);
    if (this.door.open && this.door.k < 1) { this.door.k = Math.min(1, this.door.k + dt / 1.2); this.syncDoor(); }
    this.menuSign.material.opacity = 0.75 + 0.25 * Math.sin(t * 3);
    this.afGate.userData.fill.material.opacity = 0.25 + 0.15 * Math.sin(t * 2);
    if (this.safeGlow) for (const s of this.safe) s.mesh.material.opacity = 0.55 + 0.3 * Math.sin(t * 8);
    this.camp.visible = !!this.campOn;
    if (this.campOn) { this.campFlames.forEach((m, i) => { m.rotation.y += dt * (1 + i); m.scale.y = (0.5 + i * 0.12) * (1 + Math.sin(t * 6 + i) * 0.15); }); this.light.intensity = 3 + Math.sin(t * 7) * 0.6; }
    this.poseGhosts(dt);
  }

  poseGhosts(dt) {
    const t = this.g.time;
    for (const n of Object.values(this.ghosts)) {
      if (!n.rig.root.visible) continue;
      n.rig.pose((P[n.pose] || P.idle)(t + n.ph), 8);
      n.rig.update(dt);
    }
  }

  // ---------------------------------------------------------------- save
  resetState() {
    this.closeCore();
    this.locked = false;
    this.phaseT = 0; this.phaseOn = null;
    this.contT = 0;
    this.noFall = true; this.crossedFrom = null;
    this.setSafeGlow(false);
    this.hideGhosts();
    this.campOn = false;
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 8). */
  restoreAll() { this.openCore({ quiet: true }); this.campOn = true; }
  storyStart() {}
  serialize() { return { zone: this.zone, core: this.core.open }; }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    if (d.core) this.openCore({ quiet: true });
    this.syncSockets();
  }
}

export { KILL_Y as AF_KILL_Y, W as afPos, SPOTS as AF_SPOTS, MEMS as AF_MEMS, LIVES as AF_LIVES, PHASE_TILES as AF_TILES };
