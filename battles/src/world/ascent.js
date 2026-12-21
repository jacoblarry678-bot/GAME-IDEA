import * as THREE from 'three';
import { rand } from '../core/util.js';
import { Rig, P, CHARACTER_LOOKS } from '../entities/rig.js';

/**
 * The Ascent (Chapter 11): the twelve Omnipotent God Levels, built as a climb
 * of floating white tiers high above Battle City. An original location in this
 * non-canon continuity.
 *
 *   The Threshold (the landing: camp, a Level Well, the way home)
 *     → stairs → The Third Level  (LEVEL GATE III)
 *     → stairs → The Sixth Level  (LEVEL GATE VI)
 *     → stairs → The Ninth Level  (LEVEL GATE IX, under a Cap Field)
 *     → stairs → The Twelfth Level (LEVEL GATE XII)
 *     → stairs → The Summit, where the thirteenth level should be.
 *
 * A Level Gate reads Colton from anywhere on its tier: it opens when he is in
 * the Omnipotent God form at that level or higher. The Ascent is where the
 * levels come from, so here the form drains half as fast and climbs twice as
 * fast. Level Wells refill energy and the transformation charge between
 * fights. Fall off a tier and you come back where you last stood.
 */
export const AS = { x: 0, z: 0, y: 420 };
const Y0 = AS.y;
export const GATE_CITY_AS = new THREE.Vector3(96, 0, 48);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = (x, y, z) => new THREE.Vector3(AS.x + x, Y0 + y, AS.z + z);
const GOLD = 0xffd98a, WHITE = 0xf6f4ec, PALE = 0xdfe6ff, RED = 0xff6a5a;
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const TIERS = [
  { id: 'threshold', name: 'The Threshold', x0: -14, x1: 14, z0: 48, z1: 78, y: 0 },
  { id: 'tier3', name: 'The Third Level', x0: -14, x1: 14, z0: 6, z1: 32, y: 8 },
  { id: 'tier6', name: 'The Sixth Level', x0: -56, x1: -30, z0: 4, z1: 32, y: 16 },
  { id: 'tier9', name: 'The Ninth Level', x0: -58, x1: -28, z0: -42, z1: -12, y: 24 },
  { id: 'tier12', name: 'The Twelfth Level', x0: -12, x1: 14, z0: -42, z1: -14, y: 32 },
];
const SUMMIT = { x: 0, z: -82, r: 22, y: 40 };
// stairs between tiers: start point on the lower tier's edge, direction, length, rise
const STAIRS = [
  { x: 0, z: 48, dir: 'n', len: 16, y0: 0, y1: 8 },
  { x: -14, z: 20, dir: 'w', len: 16, y0: 8, y1: 16 },
  { x: -42, z: 4, dir: 'n', len: 16, y0: 16, y1: 24 },
  { x: -28, z: -28, dir: 'e', len: 16, y0: 24, y1: 32 },
  { x: 0, z: -42, dir: 'n', len: 18, y0: 32, y1: 40 },
];
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
// Level Gates: the stairs they block, the level they need, the tier that is read
const GATES = [
  { stair: 1, need: 3, tier: 1 },
  { stair: 2, need: 6, tier: 2 },
  { stair: 3, need: 9, tier: 3 },
  { stair: 4, need: 12, tier: 4 },
];
const WELLS = [[-8, 0, 58], [9, 8, 12], [-51, 16, 27], [-53, 24, -37], [9, 32, -19]];
// Halo Fragments (collectibles): x, y above the floor, z
const HALOS = [[-12, 1.2, 76], [12, 9.2, 8], [-54, 17.2, 6], [-56, 25.2, -40], [12, 33.2, -40], [19, 41.2, -88]];
const CAP_FIELD = { x: -43, z: -27, r: 11 };
const LEDGE = { x: 0, y: -9, z: 88, w: 7, d: 6 }; // Level 0, under the Threshold
const SPOTS = {
  landing: [0, 0, 70], gate: [0, 0, 76], camp: [8, 0, 70], fire: [7, 0, 65], wren: [-6, 0, 68],
  tier1: [0, 8, 19], tier2: [-43, 16, 18], tier3: [-43, 24, -27], tier4: [1, 32, -28],
  summit: [SUMMIT.x, SUMMIT.y, SUMMIT.z], boss: [SUMMIT.x, SUMMIT.y, SUMMIT.z - 10], heroes: [SUMMIT.x, SUMMIT.y, SUMMIT.z + 14], pylon: [CAP_FIELD.x, 24, CAP_FIELD.z],
  ledge: [LEDGE.x, LEDGE.y, LEDGE.z],
};
const BOUND = { x: -18, z: -6, r: 104 };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function wrap(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; }
const MARBLE = canvasTex(128, 128, (x, w, h) => {
  x.fillStyle = '#f2efe6'; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(200,190,160,0.5)'; x.lineWidth = 1;
  for (let k = 0; k < 14; k++) { x.beginPath(); let px = rand(0, w), py = rand(0, h); x.moveTo(px, py); for (let s = 0; s < 5; s++) { px += rand(-20, 20); py += rand(-20, 20); x.lineTo(px, py); } x.stroke(); }
  x.strokeStyle = 'rgba(255,217,138,0.7)'; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, h - 2);
});

export class Ascent {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.zone = 'city';
    this.gates = GATES.map((G, i) => ({ ...G, i, open: false, hold: 0, shown: null }));
    this.wells = WELLS.map(([x, y, z], i) => ({ i, pos: W(x, y, z), cd: 0 }));
    this.lastSafe = this.spot('landing');
    this.build();
    this.buildGates();
    this.addItems();
    this.resetState();
  }

  get inside() { return this.zone === 'ascent'; }

  // ---------------------------------------------------------------- construction
  build() {
    this.marble = new THREE.MeshStandardMaterial({ map: wrap(MARBLE, 4, 4), color: 0xc4c0d4, roughness: 0.55, metalness: 0.05 });
    this.trim = new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.7 });
    this.under = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.8, flatShading: true });
    for (const T of TIERS) this.buildTier(T);
    for (const S of STAIRS) this.buildStairs(S);
    this.buildSummit();
    this.buildLevelGates();
    this.buildWells();
    this.buildSky();
    this.buildCamp();
    this.buildLedge();
    this.buildField();
  }

  /** A floating tier: a marble slab with gold trim and a stone keel under it. */
  buildTier(T) {
    const g = this.g, w = T.x1 - T.x0, d = T.z1 - T.z0, cx = (T.x0 + T.x1) / 2, cz = (T.z0 + T.z1) / 2;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), this.marble);
    slab.position.copy(W(cx, T.y - 0.6, cz)); slab.receiveShadow = true;
    this.group.add(slab);
    g.col.add({ minX: AS.x + T.x0, maxX: AS.x + T.x1, minY: Y0 + T.y - 1.2, maxY: Y0 + T.y, minZ: AS.z + T.z0, maxZ: AS.z + T.z1 });
    for (const [x, z, sw, sd] of [[cx, T.z0, w, 0.3], [cx, T.z1, w, 0.3], [T.x0, cz, 0.3, d], [T.x1, cz, 0.3, d]]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.18, sd), this.trim);
      t.position.copy(W(x, T.y + 0.02, z));
      this.group.add(t);
    }
    const keel = new THREE.Mesh(new THREE.ConeGeometry(Math.min(w, d) * 0.55, 9, 4), this.under);
    keel.rotation.x = Math.PI; keel.rotation.y = Math.PI / 4;
    keel.position.copy(W(cx, T.y - 5.7, cz));
    this.group.add(keel);
    // a big roman numeral inlaid in the floor
    const n = { tier3: 'III', tier6: 'VI', tier9: 'IX', tier12: 'XII', threshold: '0' }[T.id];
    const tex = canvasTex(256, 128, (x, cw, ch) => { x.clearRect(0, 0, cw, ch); x.font = 'bold 110px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(214,180,100,0.55)'; x.fillText(n, cw / 2, ch / 2 + 6); });
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    lab.rotation.x = -Math.PI / 2; lab.position.copy(W(cx, T.y + 0.03, cz));
    this.group.add(lab);
  }

  /** Floating steps: half a metre of rise each. */
  buildStairs(S) {
    const g = this.g, [dx, dz] = DIRS[S.dir];
    const n = Math.round((S.y1 - S.y0) / 0.5), step = S.len / n;
    S.boxes = [];
    for (let k = 0; k < n; k++) {
      const top = S.y0 + (k + 1) * 0.5;
      const a = k * step, b = (k + 1) * step;
      const cx = S.x + dx * (a + b) / 2, cz = S.z + dz * (a + b) / 2;
      const sx = dx ? step : 4, sz = dz ? step : 4;
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.5, sz), k % 4 === 3 ? this.trim : this.marble);
      m.position.copy(W(cx, top - 0.25, cz));
      this.group.add(m);
      S.boxes.push(g.col.add({ minX: AS.x + cx - sx / 2, maxX: AS.x + cx + sx / 2, minY: Y0 + top - 0.5, maxY: Y0 + top, minZ: AS.z + cz - sz / 2, maxZ: AS.z + cz + sz / 2 }));
    }
  }

  /** The Summit: a round platform in rings, a ceiling overhead, and an outline where Level 13 should be. */
  buildSummit() {
    const g = this.g, grp = this.group, S = SUMMIT;
    const ringTex = wrap(MARBLE.clone(), 6, 6); ringTex.needsUpdate = true;
    this.arenaRings = [];
    const radii = [0, 14, 18, S.r];
    for (let k = 0; k < radii.length - 1; k++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(radii[k] + 0.001, radii[k + 1], 56), new THREE.MeshStandardMaterial({ map: ringTex, roughness: 0.5, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.position.copy(W(S.x, S.y + 0.02 + k * 0.001, S.z));
      grp.add(m);
      this.arenaRings.push(m);
    }
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(S.r, S.r * 0.4, 6, 40, 1, true), this.under);
    disc.position.copy(W(S.x, S.y - 3, S.z));
    grp.add(disc);
    // collision is made of boxes: the round floor is laid as strips
    for (let z = -S.r; z < S.r; z += 2) {
      const zc = Math.min(Math.abs(z), Math.abs(z + 2)), hw = Math.sqrt(Math.max(0, S.r * S.r - zc * zc));
      g.col.add({ minX: AS.x + S.x - hw, maxX: AS.x + S.x + hw, minY: Y0 + S.y - 1.5, maxY: Y0 + S.y, minZ: AS.z + S.z + z, maxZ: AS.z + S.z + z + 2 });
    }
    const edge = new THREE.Mesh(new THREE.TorusGeometry(S.r, 0.18, 6, 72), this.trim);
    edge.rotation.x = Math.PI / 2; edge.position.copy(W(S.x, S.y + 0.05, S.z));
    grp.add(edge);
    // twelve pillars around the edge, one per level, each topped by a triangle
    this.pillars = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + Math.PI / 12;
      const x = S.x + Math.cos(a) * (S.r - 1.4), z = S.z + Math.sin(a) * (S.r - 1.4);
      if (z > S.z + S.r - 4 && Math.abs(x - S.x) < 4) continue; // the stairs arrive from the south
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 6, 8), this.marble);
      p.position.copy(W(x, S.y + 3, z));
      const tri = new THREE.Mesh(new THREE.CircleGeometry(0.7, 3), new THREE.MeshBasicMaterial({ color: WHITE, side: THREE.DoubleSide }));
      tri.position.copy(W(x, S.y + 7, z)); tri.rotation.z = Math.PI / 2;
      grp.add(p, tri);
      g.col.add({ minX: AS.x + x - 0.5, maxX: AS.x + x + 0.5, minY: Y0 + S.y, maxY: Y0 + S.y + 6, minZ: AS.z + z - 0.5, maxZ: AS.z + z + 0.5 });
      this.pillars.push(tri);
    }
    // the thirteenth: only an outline
    const pts = [0, 1, 2].map((i) => { const a = Math.PI / 2 + (i / 3) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * 13, Math.sin(a) * 13, 0); });
    const outlineMat = new THREE.LineDashedMaterial({ color: WHITE, dashSize: 1.2, gapSize: 0.8, transparent: true, opacity: 0.9, fog: false });
    const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), outlineMat);
    outline.computeLineDistances();
    outline.position.copy(W(S.x, S.y + 26, S.z - 8));
    grp.add(outline);
    this.thirteenth = outline;
    const tex = canvasTex(256, 128, (x, w, h) => { x.font = 'bold 96px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.setLineDash([10, 8]); x.strokeText('XIII', w / 2, h / 2 + 4); });
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    lab.position.copy(W(S.x, S.y + 24.5, S.z - 8));
    grp.add(lab);
    this.thirteenthLabel = lab;
    // the ceiling: a pale gold plane overhead that comes down in the last phase
    const ceil = new THREE.Mesh(new THREE.CircleGeometry(34, 48), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    ceil.rotation.x = Math.PI / 2;
    grp.add(ceil);
    const ceilGrid = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CircleGeometry(34, 12)), new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.6, fog: false }));
    ceilGrid.rotation.x = Math.PI / 2;
    grp.add(ceilGrid);
    this.ceiling = [ceil, ceilGrid];
    this.setCeiling(30);
  }
  /** The ceiling's height above the summit floor. */
  setCeiling(h) {
    this.ceilingH = h;
    for (const m of this.ceiling) m.position.copy(W(SUMMIT.x, SUMMIT.y + h, SUMMIT.z));
  }

  /** Level Gates: a gold triangle over the stairs with a sealed face until it reads the right level. */
  buildLevelGates() {
    const g = this.g;
    for (const G of this.gates) {
      const S = STAIRS[G.stair], [dx, dz] = DIRS[S.dir];
      const y = S.y0;
      const grp = new THREE.Group();
      grp.position.copy(W(S.x - dx * 0.5, y, S.z - dz * 0.5));
      grp.rotation.y = Math.atan2(dx, dz);
      const bar = (len, ang, px, py) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, len, 0.4), this.trim); b.position.set(px, py, 0); b.rotation.z = ang; grp.add(b); };
      // an equilateral arch: two legs and a lintel triangle
      const s = 9, h = s * Math.sqrt(3) / 2;
      bar(s, Math.PI / 6, -s / 4, h / 2);
      bar(s, -Math.PI / 6, s / 4, h / 2);
      bar(s, Math.PI / 2, 0, 0.2);
      const shape = new THREE.Shape([new THREE.Vector2(-s / 2 + 0.4, 0.3), new THREE.Vector2(s / 2 - 0.4, 0.3), new THREE.Vector2(0, h - 0.6)]);
      const fill = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { uTime: g.uniforms.uTime, uCol: { value: new THREE.Color(GOLD) } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uTime; uniform vec3 uCol; varying vec2 vP; void main(){ float s = 0.5 + 0.5 * sin(vP.y * 3.0 - uTime * 2.5); float tri = step(0.92, fract(vP.x * 0.6 + vP.y * 0.35 + uTime * 0.1)); gl_FragColor = vec4(uCol, 0.22 + 0.16 * s + 0.25 * tri); }',
      }));
      grp.add(fill);
      // the level meter over the arch
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      sign.position.set(0, h + 1.6, 0);
      grp.add(sign);
      this.group.add(grp);
      // the seal (one metre deep, on the tier side of the stairs) and side walls along the first steps
      const px = -dz, pz = dx; // perpendicular
      const boxOf = (pts, y1) => g.col.add({ minX: AS.x + Math.min(...pts.map((q) => q[0])), maxX: AS.x + Math.max(...pts.map((q) => q[0])), minY: Y0 + y, maxY: Y0 + y1, minZ: AS.z + Math.min(...pts.map((q) => q[1])), maxZ: AS.z + Math.max(...pts.map((q) => q[1])) });
      const seal = boxOf([[S.x + px * 3, S.z + pz * 3], [S.x - px * 3, S.z - pz * 3], [S.x - dx + px * 3, S.z - dz + pz * 3], [S.x - dx - px * 3, S.z - dz - pz * 3]], y + 8);
      const walls = [-1, 1].map((sd) => {
        const wx = S.x + px * 2.3 * sd, wz = S.z + pz * 2.3 * sd;
        return boxOf([[wx + px * 0.15, wz + pz * 0.15], [wx - px * 0.15, wz - pz * 0.15], [wx + dx * 5 + px * 0.15, wz + dz * 5 + pz * 0.15], [wx + dx * 5 - px * 0.15, wz + dz * 5 - pz * 0.15]], y + 6);
      });
      Object.assign(G, { grp, fill, sign, cv, tex, seal, walls, h, pos: W(S.x - dx * 2, y, S.z - dz * 2) });
      this.drawGate(G);
    }
  }
  drawGate(G, lvl = null) {
    const key = `${G.open}|${lvl}`;
    if (G.shown === key) return;
    G.shown = key;
    const x = G.cv.getContext('2d'), w = 256, h = 128;
    x.clearRect(0, 0, w, h);
    x.fillStyle = 'rgba(20,18,10,0.55)'; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 54px serif'; x.fillStyle = G.open ? '#ffffff' : '#ffd98a';
    x.fillText(NUMERALS[G.need - 1], w / 2, 44);
    x.font = 'bold 22px monospace';
    if (G.open) { x.fillStyle = '#ffffff'; x.fillText('OPEN', w / 2, 100); }
    else if (lvl == null) { x.fillStyle = '#ffd98a'; x.fillText(`NEEDS LEVEL ${G.need}`, w / 2, 100); }
    else { x.fillStyle = lvl >= G.need ? '#ffffff' : '#ff9a8a'; x.fillText(`LEVEL ${lvl} / ${G.need}`, w / 2, 100); }
    G.tex.needsUpdate = true;
  }

  buildWells() {
    for (const w of this.wells) {
      const grp = new THREE.Group();
      grp.position.copy(w.pos);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.8, 16), this.marble);
      basin.position.y = 0.4;
      const liq = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      liq.rotation.x = -Math.PI / 2; liq.position.y = 0.82;
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 14, 16, 1, true), beamMat);
      beam.position.y = 7.8;
      grp.add(basin, liq, beam);
      this.group.add(grp);
      this.g.col.add({ minX: w.pos.x - 1.2, maxX: w.pos.x + 1.2, minY: w.pos.y, maxY: w.pos.y + 0.8, minZ: w.pos.z - 1.2, maxZ: w.pos.z + 1.2 });
      Object.assign(w, { liq, beam, beamMat });
    }
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false,
      uniforms: { uTime: this.g.uniforms.uTime },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime; varying vec3 vP;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          vec3 d = normalize(vP);
          // above the ceiling of the sky: a pale gold-lavender horizon under a deep blue zenith
          float h = d.y;
          vec3 c = mix(vec3(0.66, 0.6, 0.74), vec3(0.36, 0.4, 0.7), smoothstep(0.0, 0.3, h));
          c = mix(c, vec3(0.1, 0.13, 0.36), smoothstep(0.45, 1.0, h));
          // a sea of cloud below
          if (h < 0.02) {
            vec2 q = d.xz / max(0.04, -h + 0.04) * 0.6 + vec2(uTime * 0.01, 0.0);
            float cl = n2(q) * 0.6 + n2(q * 2.3) * 0.3 + n2(q * 5.1) * 0.1;
            vec3 cloud = mix(vec3(0.84, 0.82, 0.9), vec3(1.0, 0.98, 0.94), smoothstep(0.35, 0.75, cl));
            c = mix(c, cloud, smoothstep(0.02, -0.06, h));
          }
          // faint rings of triangles: the levels, all the way up
          float rings = step(0.985, fract(h * 12.0 + 0.5)) * smoothstep(0.05, 0.3, h) * 0.18;
          c += vec3(1.0, 0.85, 0.5) * rings;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(390, 32, 20), mat);
    dome.position.copy(W(BOUND.x, 10, BOUND.z));
    dome.frustumCulled = false;
    this.group.add(dome);
    // twelve great triangles turning slowly far out, one per level
    this.farTris = new THREE.Group();
    this.farTris.position.copy(W(BOUND.x, 20, BOUND.z));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const pts = [0, 1, 2].map((i) => { const b = Math.PI / 2 + (i / 3) * Math.PI * 2; return new THREE.Vector3(Math.cos(b) * 14, Math.sin(b) * 14, 0); });
      const t = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.45, fog: false }));
      t.position.set(Math.cos(a) * 230, -10 + k * 6, Math.sin(a) * 230);
      t.lookAt(0, t.position.y, 0);
      this.farTris.add(t);
    }
    this.group.add(this.farTris);
  }

  buildCamp() {
    const grp = new THREE.Group();
    grp.position.copy(this.spot('fire'));
    const logs = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 1 });
    for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), logs); l.rotation.z = Math.PI / 2; l.rotation.y = k * 1.05; l.position.y = 0.1; grp.add(l); }
    const fl = new THREE.MeshBasicMaterial({ color: 0xffd090, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    this.campFlames = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.28 - i * 0.06, 0.9 - i * 0.15, 6), fl); m.position.y = 0.5; m.position.x = (i - 1) * 0.12; grp.add(m); return m; });
    this.light = new THREE.PointLight(0xffc070, 0, 14);
    this.light.position.y = 1.3;
    grp.add(this.light);
    grp.visible = false;
    this.group.add(grp);
    this.camp = grp;
  }

  /** Level 0: a small ledge under the Threshold, with a lift back up. */
  buildLedge() {
    const g = this.g, L = LEDGE;
    const m = new THREE.Mesh(new THREE.BoxGeometry(L.w, 0.8, L.d), this.marble);
    m.position.copy(W(L.x, L.y - 0.4, L.z));
    this.group.add(m);
    g.col.add({ minX: AS.x + L.x - L.w / 2, maxX: AS.x + L.x + L.w / 2, minY: Y0 + L.y - 0.8, maxY: Y0 + L.y, minZ: AS.z + L.z - L.d / 2, maxZ: AS.z + L.z + L.d / 2 });
    const tex = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#3a3426'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffd98a'; x.font = 'bold 40px serif'; x.textAlign = 'center'; x.fillText('LEVEL 0', w / 2, 52); x.font = '20px serif'; x.fillText('everyone starts here', w / 2, 96); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshBasicMaterial({ map: tex }));
    sign.position.copy(W(L.x - 1.6, L.y + 1.2, L.z + 2.4)); sign.rotation.y = Math.PI;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 0.12), this.trim);
    post.position.copy(W(L.x - 1.6, L.y + 0.6, L.z + 2.45));
    this.group.add(sign, post);
    const lift = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.1, 24), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    lift.rotation.x = -Math.PI / 2; lift.position.copy(W(L.x + 1.8, L.y + 0.03, L.z - 1));
    this.group.add(lift);
    this.liftRing = lift;
  }

  /** The Cap Field around the Ninth Level's pylon. */
  buildField() {
    const F = CAP_FIELD;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(F.r, F.r, 7, 40, 1, true), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(W(F.x, 24 + 3.5, F.z));
    const ring = new THREE.Mesh(new THREE.RingGeometry(F.r - 0.25, F.r, 56), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(W(F.x, 24.04, F.z));
    this.group.add(m, ring);
    this.fieldMeshes = [m, ring];
  }

  buildGates() {
    const g = this.g;
    const make = (h) => {
      const grp = new THREE.Group();
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, h, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff4d8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = h / 2;
      const tri = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.6, 3), new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide }));
      tri.rotation.x = -Math.PI / 2; tri.position.y = 0.06;
      grp.add(beam, tri);
      grp.userData.beam = beam;
      return grp;
    };
    this.cityGate = make(90);
    this.cityGate.position.copy(GATE_CITY_AS);
    this.cityGate.visible = false;
    g.scene.add(this.cityGate);
    this.asGate = make(10);
    this.asGate.position.copy(this.spot('gate'));
    this.group.add(this.asGate);
  }

  others() { const g = this.g; return g.lab.inside || g.fractured.inside || g.forgotten.inside || g.temple?.inside || g.spored?.inside || g.shorts?.inside || g.afterlife?.inside || g.convergence?.inside || g.lostsave?.inside || g.zeropoint?.inside; }

  addItems() {
    const g = this.g, s = g.secrets;
    s.add({ id: 'asGateCity', kind: 'terminal', pos: GATE_CITY_AS.clone(), radius: 3, repeat: true, prompt: 'Step into the beam of light',
      active: () => !!g.unlocks.ascent && !this.inside && !this.others() && !!g.mode && g.mode !== 'sandbox', onUse: () => this.travel('ascent') });
    s.add({ id: 'asGateHome', kind: 'terminal', pos: this.spot('gate'), radius: 3, repeat: true, prompt: 'Return to Battle City',
      active: () => this.inside && !this.locked, onUse: () => this.travel('city') });
    this.wells.forEach((w) => {
      s.add({ id: 'asWell' + w.i, kind: 'terminal', pos: w.pos.clone().setY(w.pos.y + 1), radius: 2.8, repeat: true, prompt: 'Drink from the Level Well',
        active: () => this.inside, onUse: () => this.useWell(w.i) });
    });
    s.add({ id: 'levelzero', kind: 'secret', pos: W(LEDGE.x - 1.6, LEDGE.y + 1, LEDGE.z + 1.8), radius: 2.4, prompt: 'Read the sign', active: () => this.inside });
    s.add({ id: 'asLift', kind: 'terminal', pos: W(LEDGE.x + 1.8, LEDGE.y + 1, LEDGE.z - 1), radius: 1.8, repeat: true, prompt: 'Ride the light back up',
      active: () => this.inside, onUse: () => this.liftUp() });
    // free roam after Chapter 11: Wren at the Threshold camp
    s.add({ id: 'asWren', kind: 'terminal', pos: this.spot('wren').setY(Y0 + 1), radius: 2.8, repeat: true, prompt: 'Talk to Wren',
      active: () => this.inside && !!this.wrenFig?.root.visible, onUse: () => this.onWren?.() });
    HALOS.forEach(([x, y, z], i) => {
      const m = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.07, 8, 24), new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.3 }));
      const tri = new THREE.Mesh(new THREE.CircleGeometry(0.22, 3), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      tri.rotation.z = Math.PI / 2;
      m.add(ring, tri);
      m.position.copy(W(x, y, z));
      s.add({ id: 'asHalo' + i, kind: 'memory', pos: m.position.clone(), radius: 1.6, auto: true, mesh: m, bob: true,
        active: () => this.inside, onUse: () => this.collectHalo(i) });
    });
  }

  // ---------------------------------------------------------------- queries
  spot(name) { const s = SPOTS[name]; return W(s[0], s[1], s[2]); }
  tier(i) { return TIERS[i]; }
  gateNeed(i) { return GATES[i].need; }
  get gatesOpen() { return this.gates.filter((G) => G.open).length; }
  get halosFound() { return HALOS.filter((_, i) => this.g.secrets.found.has('asHalo' + i)).length; }
  arena(inset = 0) { return { x: AS.x + SUMMIT.x, z: AS.z + SUMMIT.z, r: SUMMIT.r - inset }; }
  zoneBound() { return { x: AS.x + BOUND.x, z: AS.z + BOUND.z, r: BOUND.r }; }
  get summitY() { return Y0 + SUMMIT.y; }
  /** The tier (index) a point stands on, or -1 (stairs, summit, the void). */
  tierAt(p) {
    for (let i = 0; i < TIERS.length; i++) {
      const T = TIERS[i];
      if (p.x >= AS.x + T.x0 - 0.5 && p.x <= AS.x + T.x1 + 0.5 && p.z >= AS.z + T.z0 - 0.5 && p.z <= AS.z + T.z1 + 0.5 && Math.abs(p.y - (Y0 + T.y)) < 3.5) return i;
    }
    return -1;
  }
  onSummit(p) { return Math.hypot(p.x - AS.x - SUMMIT.x, p.z - AS.z - SUMMIT.z) < SUMMIT.r + 1 && Math.abs(p.y - (Y0 + SUMMIT.y)) < 4; }
  areaAt(p) {
    if (this.onSummit(p)) return { id: 'summit', name: 'The Summit' };
    if (p.y < Y0 - 3 && Math.hypot(p.x - AS.x - LEDGE.x, p.z - AS.z - LEDGE.z) < 8) return { id: 'ledge', name: 'Level 0' };
    const i = this.tierAt(p);
    if (i >= 0) return { id: TIERS[i].id, name: TIERS[i].name };
    return { id: 'stairs', name: 'The Ascent' };
  }
  /** A free point on tier i between rMin and rMax from `near`. */
  spotOn(i, near = null, rMin = 0, rMax = 99) {
    const T = TIERS[i];
    for (let k = 0; k < 60; k++) {
      const x = AS.x + rand(T.x0 + 2, T.x1 - 2), z = AS.z + rand(T.z0 + 2, T.z1 - 2);
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      if (this.wells.some((w) => Math.hypot(w.pos.x - x, w.pos.z - z) < 2.2)) continue;
      return V(x, Y0 + T.y, z);
    }
    return W((T.x0 + T.x1) / 2, T.y, (T.z0 + T.z1) / 2);
  }
  /** A free point on the Summit. */
  spotArena(near = null, rMin = 0, rMax = 99) {
    const A = this.arena(3);
    for (let k = 0; k < 60; k++) {
      const a = rand(0, Math.PI * 2), r = rand(2, A.r);
      const x = A.x + Math.cos(a) * r, z = A.z + Math.sin(a) * r;
      if (near) { const d = Math.hypot(x - near.x, z - near.z); if (d < rMin || d > rMax) continue; }
      return V(x, Y0 + SUMMIT.y, z);
    }
    return V(A.x, Y0 + SUMMIT.y, A.z + 6);
  }
  /** The Cap Field: inside it, while the pylon stands, Omnipotent God cannot climb past Level 6. */
  inField(p) { return !!this.pylon?.alive && Math.hypot(p.x - AS.x - CAP_FIELD.x, p.z - AS.z - CAP_FIELD.z) < CAP_FIELD.r && Math.abs(p.y - (Y0 + 24)) < 4; }

  // ---------------------------------------------------------------- interactions
  useWell(i) {
    const g = this.g, w = this.wells[i], pl = g.player;
    if (w.cd > 0) { g.popup(`The well is still filling (${Math.ceil(w.cd)}s)`, 'warn'); g.audio.play('ui_deny'); return; }
    if (g.inCombat) { g.popup('The well is still while you fight', 'warn'); g.audio.play('ui_deny'); return; }
    w.cd = 20;
    pl.energy = pl.maxEnergy;
    if (!pl.transformed) pl.charge = 100;
    pl.hp = Math.min(pl.maxHp, pl.hp + pl.maxHp * 0.25);
    pl.exhausted = 0;
    g.audio.play('levelup', { pitch: 1.3 });
    g.fx.ring(w.pos.clone().setY(w.pos.y + 0.9), 0xffffff, 0.5, 4, 0.6);
    g.fx.burst(pl.center, 30, GOLD, { speed: 5, size: 0.35, tri: true });
    g.popup(pl.transformed ? 'LEVEL WELL — energy refilled' : 'LEVEL WELL — energy and transformation charge full', 'perfect');
    g.profile.stat('wellsUsed');
    g.events.emit('wellUsed', i);
  }
  liftUp() {
    const g = this.g;
    g.audio.play('portalEnter', { pitch: 1.5 });
    g.fx.burst(g.player.center, 30, GOLD, { speed: 6, size: 0.35, tri: true });
    this.placeHeroes(this.spot('landing'), Math.PI);
    this.lastSafe = this.spot('landing');
  }
  collectHalo(i) {
    const g = this.g;
    g.audio.play('pickup', { pitch: 1.2 });
    g.popup(`Halo Fragment (${this.halosFound}/6)`, 'perfect');
    g.profile.stat('haloFragments');
    if (g.shardsOn) g.upgrades.add(25, 'Halo Fragment');
    if (this.halosFound >= HALOS.length) g.unlock('halos');
  }

  /** A gate opens (and every lower gate with it: you are past them). */
  openGate(i, quiet = false) {
    const g = this.g;
    for (let k = 0; k <= i; k++) {
      const G = this.gates[k];
      if (G.open) continue;
      G.open = true;
      G.seal.disabled = true;
      for (const w of G.walls) w.disabled = true;
      G.fill.visible = false;
      this.drawGate(G);
      if (!quiet) {
        const c = G.grp.position.clone().setY(G.grp.position.y + G.h / 2);
        g.fx.flash(c, GOLD, 0.6, 9, 0.5);
        g.fx.burst(c, 70, WHITE, { speed: 10, size: 0.45, tri: true });
        g.audio.play('achievement', { pitch: 0.9 + k * 0.1 });
        g.popup(`LEVEL GATE ${NUMERALS[G.need - 1]} OPENS`, 'perfect');
        g.profile.stat('levelGates');
        g.events.emit('gateOpened', k);
      }
    }
  }
  /** The gate of tier i reads Colton's level. */
  readGates(dt) {
    const g = this.g, pl = g.player;
    const ti = this.tierAt(pl.pos);
    for (const G of this.gates) {
      if (G.open) continue;
      const here = ti === G.tier;
      const omni = pl.kit !== 'isaiah' && pl.form === 'omnigod';
      this.drawGate(G, here && omni ? pl.omniLevel : null);
      if (!here || !this.gatesOn || g.director.active) { G.hold = 0; continue; }
      if (!omni) {
        if (g.time > (this._nagT || 0)) {
          this._nagT = g.time + 9;
          g.popup(pl.kit === 'isaiah' ? `LEVEL GATE ${NUMERALS[G.need - 1]} — only Colton can open it` : `LEVEL GATE ${NUMERALS[G.need - 1]} — needs Omnipotent God at Level ${G.need}`, 'info');
        }
        continue;
      }
      if (pl.omniLevel < G.need) { G.hold = 0; continue; }
      G.hold += dt;
      if (Math.random() < 0.5) g.fx.beam(G.grp.position.clone().setY(G.grp.position.y + G.h * 0.6), pl.center, 0.06, GOLD, 0.15);
      if (G.hold >= 0.8) this.openGate(G.i);
    }
  }

  /** A friend for cutscenes (Wren at the camp). */
  showFigure(pos, look, key = 'wren') {
    const r = new Rig(CHARACTER_LOOKS[key]);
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
    g.glitch(0.3);
    g.audio.play('portalEnter', { pitch: to === 'city' ? 1.2 : 1.5 });
    g.ui.fade?.(0.35, () => this.setZone(to, { move: true }));
    if (!g.ui.fade) this.setZone(to, { move: true });
  }

  setZone(to, { move = false } = {}) {
    const g = this.g;
    const inside = to === 'ascent';
    if (inside) {
      for (const z of ['fractured', 'forgotten', 'temple', 'spored', 'shorts', 'afterlife', 'convergence', 'lostsave', 'zeropoint']) if (g[z]?.inside) g[z].setZone('city');
    }
    this.zone = to;
    this.group.visible = inside;
    g.city.group.visible = !inside;
    if (g.props.group) g.props.group.visible = !inside;
    g.ground.visible = !inside;
    g.barrier.visible = !inside;
    g.atmo.ascent = inside ? 1 : 0;
    g.atmo.inAscent = inside;
    if (inside) g.atmo.rift = g.atmo.riftTarget = 0;
    g.col.floor = inside ? 0 : 0;
    g.col.edgeGuard = inside;
    g.col.bound = inside ? 1000 : 118;
    g.col.extraBound = inside ? this.zoneBound() : null;
    g.portals.closeAll?.('player');
    if (move) {
      const p = inside ? this.spot('landing') : GATE_CITY_AS.clone().add(V(-3, 0, -3));
      this.placeHeroes(p, inside ? Math.PI : Math.PI * 1.25);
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
        g.popup('Fell from the Ascent — back where you stood', 'warn');
        g.events.emit('fell');
      } else if (a.pos.y < Y0 - 12) {
        if (a === g.companion) { a.warpTo?.(pl); a.pos.y = Math.max(a.pos.y, pl.pos.y); }
        else if (a.isBoss || a.isBossPart) { const A = this.arena(4); a.pos.set(A.x + rand(-4, 4), Y0 + SUMMIT.y, A.z + rand(-4, 4)); a.vel.set(0, 0, 0); }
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
    this.cityGate.visible = !!g.unlocks.ascent && !this.inside && !this.others();
    if (this.cityGate.visible) { this.cityGate.userData.beam.material.opacity = 0.28 + 0.1 * Math.sin(t * 2); if (Math.random() < dt * 3) g.fx.aura(GATE_CITY_AS, 1.4, GOLD, 1, { h: 6, rise: 2 }); }
    if (!this.inside) { g.atmo.ascent = 0; return; }
    this.updateFalls();
    this.readGates(dt);
    for (const w of this.wells) {
      if (w.cd > 0) w.cd -= dt;
      const ready = w.cd <= 0;
      w.beamMat.opacity = ready ? 0.3 + 0.08 * Math.sin(t * 3 + w.i) : 0.06;
      w.liq.material.color.set(ready ? 0xffffff : 0x8a8478);
    }
    this.farTris.rotation.y += dt * 0.01;
    this.thirteenth.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(t * 0.9));
    this.thirteenthLabel.material.opacity = this.thirteenth.material.opacity;
    for (let k = 0; k < this.pillars.length; k++) this.pillars[k].rotation.y = t * 0.6 + k;
    for (const m of this.fieldMeshes) m.visible = !!this.pylon?.alive;
    if (this.pylon?.alive) this.fieldMeshes[0].material.opacity = 0.1 + 0.05 * Math.sin(t * 4);
    this.liftRing.rotation.z += dt;
    const wren = this.wrenOn && !g.boss;
    if (wren && !this.wrenFig) { this.wrenFig = this.showFigure(this.spot('wren'), this.spot('fire')); this.wrenFig.pose(P.sit(), 1); this.wrenFig.update(0.016); }
    if (this.wrenFig) this.wrenFig.root.visible = !!wren;
    this.camp.visible = !!this.campOn;
    if (this.campOn) { this.campFlames.forEach((m, i) => { m.scale.y = 1 + Math.sin(t * 9 + i * 2) * 0.2; }); this.light.intensity = 3 + Math.sin(t * 7) * 0.6; }
  }

  // ---------------------------------------------------------------- save
  resetState() {
    for (const G of this.gates) {
      G.open = false; G.hold = 0; G.shown = null;
      if (G.seal) { G.seal.disabled = false; for (const w of G.walls) w.disabled = false; G.fill.visible = true; this.drawGate(G); }
    }
    for (const w of this.wells) w.cd = 0;
    this.gatesOn = false;
    this.locked = false;
    this.campOn = false;
    this.wrenOn = false;
    this.summitBroken = false;
    this.setCeiling(30);
    this.thirteenth.visible = this.thirteenthLabel.visible = true;
    for (const m of this.arenaRings) m.visible = true;
    if (this.pylon && !this.pylon.removeMe) { this.pylon.alive = false; this.pylon.removeMe = true; }
    this.pylon = null;
    this.onWren = null;
    if (this.zone !== 'city') this.setZone('city');
  }
  /** Everything as the story leaves it (free roam after Chapter 11). */
  restoreAll() {
    this.openGate(this.gates.length - 1, true);
    this.gatesOn = true;
    this.campOn = true;
    this.wrenOn = true;
    // shattering the ceiling (Chapter 11) leaves only the empty outline overhead
    this.summitBroken = this.g.profile?.data.choices?.ch11 === 'shatter';
    this.ceiling.forEach((m) => { m.visible = !this.summitBroken; });
  }
  serialize() { return { zone: this.zone, gates: this.gates.filter((G) => G.open).map((G) => G.i), on: !!this.gatesOn, camp: !!this.campOn, wren: !!this.wrenOn }; }
  deserialize(d) {
    this.resetState();
    if (!d) return;
    const top = Math.max(-1, ...(d.gates || []));
    if (top >= 0) this.openGate(top, true);
    this.gatesOn = !!d.on;
    this.campOn = !!d.camp;
    this.wrenOn = !!d.wren;
  }
}

export { W as asPos, SPOTS as AS_SPOTS, HALOS as AS_HALOS, TIERS as AS_TIERS, CAP_FIELD as AS_CAP_FIELD, NUMERALS };
