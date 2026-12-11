// People: a smooth, properly proportioned human body built from lofted
// sections (torso, limbs) and shaped ellipsoids (head, hands, shoes), with
// clothing regions, hair styles and a face. The body is split into
// segments on a joint rig so it can be animated live (the player) or baked
// into poses for crowds drawn with instancing.
//
// Each vertex carries a region (skin, shirt, sleeves, pants, shoes, hair
// styles, hats, face details, accessories) that the shader colors per
// person, and a delta that morphs the body from a broader to a slimmer,
// curvier build. Faces have lidded eyes with colored irises, a shaped nose
// and lips; hands have fingers; shoes have soles and laces; clothes have
// collars, hems and belts. Styles hidden on one person (a skirt, a bun, a
// Santa hat, sunglasses, a backpack) collapse to nothing in the shader.
import * as THREE from 'three';
import { CHRISTMAS } from '../season.js';

export const R = {
  SKIN: 0, SHIRT: 1, SLEEVE: 2, PANTS: 3, LEGWEAR: 4, SHOES: 5,
  HAIR: 6, HAIR_LONG: 7, HAIR_TAIL: 8, HAT: 9, DARK: 10, WHITE: 11, LIPS: 12, BRIM: 13,
  BADGE: 14, HANDLE: 15, BRISTLES: 16,
  IRIS: 17, SOLE: 18, COLLAR: 19, BELT: 20, SKIRT: 21, THIGH: 22, PACK: 23, STRAP: 24,
  GLASSES: 25, BUN: 26, CURLS: 27, BOB: 28, QUIFF: 29, BEANIE: 30, POM: 31, SANTA: 32, FUR: 33,
  LASH: 34, BEARD: 35, BROW: 36, LACE: 37, UPSLEEVE: 38, NONE: 63,
};

// ---------------------------------------------------------------- rig
// Joint rest positions (figure space: feet at y=0, facing -Z) for a body
// build f (0 broad .. 1 slim/curvy).
export const JOINTS = ['hips', 'spine', 'neck', 'shoulderL', 'elbowL', 'shoulderR', 'elbowR', 'hipL', 'kneeL', 'hipR', 'kneeR'];
export const PARENT = {
  hips: null, spine: 'hips', neck: 'spine',
  shoulderL: 'spine', elbowL: 'shoulderL', shoulderR: 'spine', elbowR: 'shoulderR',
  hipL: 'hips', kneeL: 'hipL', hipR: 'hips', kneeR: 'hipR',
};
export function jointRest(f) {
  const sx = 0.71 - 0.06 * f;
  return {
    hips: [0, 2.82, 0],
    spine: [0, 3.18, 0],
    neck: [0, 4.5, 0],
    shoulderL: [-sx, 4.34, 0.02],
    elbowL: [-sx - 0.05, 3.5, 0.05],
    shoulderR: [sx, 4.34, 0.02],
    elbowR: [sx + 0.05, 3.5, 0.05],
    hipL: [-0.27, 2.7, 0],
    kneeL: [-0.25, 1.5, -0.03],
    hipR: [0.27, 2.7, 0],
    kneeR: [0.25, 1.5, -0.03],
  };
}
export const WRIST_DROP = 0.78; // elbow to wrist
export const ANKLE_DROP = 1.2; // knee to ankle
const HEAD_C = [0, 5.06, -0.02]; // head center (figure space)

// --------------------------------------------------------- geometry kit
class Mesh {
  constructor() { this.pos = []; this.idx = []; this.reg = []; this.headFrom = Infinity; }
  get n() { return this.pos.length / 3; }
  vert(x, y, z, r) { this.pos.push(x, y, z); this.reg.push(r); return this.n - 1; }
}

// superellipse ring point
function ring(w, d, a, p = 2.4) {
  const c = Math.cos(a), s = Math.sin(a);
  const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / p) * w;
  const z = Math.sign(s) * Math.pow(Math.abs(s), 2 / p) * d;
  return [x, z];
}

// Loft through horizontal-ish sections along an axis from a to b.
// sections: [{t (0..1 along), w, d, cx, cz, p}] ; region(t, angle)
// flip: faces point inward (the inside of a skirt); inset: how far the
// caps bulge past the end rings.
function loft(m, a, b, sections, seg, region, { capStart = true, capEnd = true, flip = false, inset = 0.04 } = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const axis = B.clone().sub(A);
  const len = axis.length();
  axis.normalize();
  // frame: x = world X projected, z perpendicular
  let X = new THREE.Vector3(1, 0, 0);
  if (Math.abs(axis.dot(X)) > 0.9) X = new THREE.Vector3(0, 0, 1);
  X.sub(axis.clone().multiplyScalar(X.dot(axis))).normalize();
  const Z = new THREE.Vector3().crossVectors(X, axis).normalize();
  const rings = [];
  for (const s of sections) {
    const c = A.clone().addScaledVector(axis, s.t * len).addScaledVector(X, s.cx || 0).addScaledVector(Z, s.cz || 0);
    const r = [];
    for (let k = 0; k < seg; k++) {
      const ang = (k / seg) * Math.PI * 2;
      const [x, z] = ring(s.w, s.d, ang, s.p || 2.2);
      const p = c.clone().addScaledVector(X, x).addScaledVector(Z, z);
      r.push(m.vert(p.x, p.y, p.z, region(s.t, ang)));
    }
    rings.push({ r, c, t: s.t });
  }
  const tri = (a0, a1, a2) => (flip ? m.idx.push(a0, a2, a1) : m.idx.push(a0, a1, a2));
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < seg; k++) {
      const a0 = rings[i].r[k], a1 = rings[i].r[(k + 1) % seg], b0 = rings[i + 1].r[k], b1 = rings[i + 1].r[(k + 1) % seg];
      tri(a0, b0, a1); tri(a1, b0, b1);
    }
  }
  const cap = (rg, rev, ins) => {
    const c = rg.c.clone().addScaledVector(axis, ins);
    const ci = m.vert(c.x, c.y, c.z, region(rg.t, 0));
    for (let k = 0; k < seg; k++) {
      const a0 = rg.r[k], a1 = rg.r[(k + 1) % seg];
      if (rev) tri(ci, a1, a0); else tri(ci, a0, a1);
    }
  };
  if (capStart) cap(rings[0], false, -inset);
  if (capEnd) cap(rings[rings.length - 1], true, inset);
}

// Ellipsoid with an optional per-vertex deform(x, y, z) -> [x, y, z];
// p > 2 makes it boxier (a superellipsoid).
function ellipsoid(m, c, r, seg, region, deform = null, p = 2) {
  const rows = Math.max(4, Math.round(seg * 0.6));
  const start = m.n;
  const e = 2 / p;
  const sp = (v) => (p === 2 ? v : Math.sign(v) * Math.pow(Math.abs(v), e));
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const phi = v * Math.PI;
    for (let k = 0; k < seg; k++) {
      const th = (k / seg) * Math.PI * 2;
      let x = sp(Math.sin(phi) * Math.cos(th)), y = sp(Math.cos(phi)), z = sp(Math.sin(phi) * Math.sin(th));
      x *= r[0]; y *= r[1]; z *= r[2];
      if (deform) [x, y, z] = deform(x, y, z);
      m.vert(c[0] + x, c[1] + y, c[2] + z, region(x, y, z));
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < seg; k++) {
      const a0 = start + j * seg + k, a1 = start + j * seg + ((k + 1) % seg);
      const b0 = a0 + seg, b1 = a1 + seg;
      m.idx.push(a0, a1, b0, a1, b1, b0);
    }
  }
}

// piecewise-linear lookup of loft sections (w, d, cz) at t
function sectionAt(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t < t) i++;
  const a = keys[i], b = keys[i + 1];
  const k = THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
  const L = (u, v) => (u || 0) + ((v || 0) - (u || 0)) * k;
  return { t, w: L(a.w, b.w), d: L(a.d, b.d), cz: L(a.cz, b.cz) };
}

const sstep = THREE.MathUtils.smoothstep;

// ------------------------------------------------------------- segments
// Tessellation per level of detail: 0 far crowd, 1 near crowd, 2 close up
// (F: face features, fing: finger ring segments, 0 = mitten hands)
const LOD = [
  { S: 8, L: 5, head: 8, cap: 9, face: false, part: 5, hair: 6, F: 0, fing: 0 },
  { S: 13, L: 8, head: 13, cap: 15, face: true, part: 6, hair: 9, F: 6, fing: 4 },
  { S: 20, L: 12, head: 22, cap: 26, face: true, part: 9, hair: 14, F: 9, fing: 6 },
];

// Geometry for each body segment in figure rest space, keyed by the joint
// it hangs from.
function segments(f, detail) {
  const J = jointRest(f);
  const Q = LOD[detail];
  const S = Q.S; // around the torso
  const L = Q.L; // around limbs
  const F = Q.F; // face details
  const out = {};
  const lerp = (a, b) => a + (b - a) * f;

  // pelvis: hips to waist, in pants, with a belt; a skirt over it
  {
    const m = new Mesh();
    const keys = [
      { t: 0, w: 0.26, d: 0.2 },
      { t: 0.12, w: lerp(0.44, 0.46), d: lerp(0.28, 0.3) },
      { t: 0.45, w: lerp(0.49, 0.54), d: lerp(0.31, 0.33), cz: 0.01 },
      { t: 0.75, w: lerp(0.47, 0.45), d: lerp(0.29, 0.28) },
      { t: 1, w: lerp(0.44, 0.38), d: lerp(0.28, 0.25) },
    ];
    const belt = (t, grow) => { const s = sectionAt(keys, t); s.w += grow; s.d += grow; return s; };
    loft(m, [0, 2.5, 0], [0, 3.24, 0], [
      keys[0], keys[1], keys[2], belt(0.69, 0), belt(0.7, 0.016), belt(0.79, 0.016), belt(0.8, 0), keys[4],
    ], S, (t) => (t > 0.695 && t < 0.795 ? R.BELT : R.PANTS));
    // skirt (both faces, so it reads from below too)
    const top = sectionAt(keys, 0.84);
    const sk = (g) => [
      { t: 0, w: top.w + 0.02 - g, d: top.d + 0.02 - g },
      { t: 0.3, w: lerp(0.56, 0.6) - g, d: lerp(0.38, 0.4) - g, cz: 0.01 },
      { t: 1, w: lerp(0.7, 0.72) - g, d: lerp(0.54, 0.55) - g, cz: 0.02, p: 2.0 },
    ];
    loft(m, [0, 3.12, 0], [0, 2.16, 0], sk(0), S, () => R.SKIRT, { capStart: false, capEnd: false });
    loft(m, [0, 3.12, 0], [0, 2.16, 0], sk(0.012), S, () => R.SKIRT, { capStart: false, capEnd: false, flip: true });
    out.hips = m;
  }
  // chest: waist to neck, with a hem, a collar, a name badge (staff) and
  // a backpack
  {
    const m = new Mesh();
    loft(m, [0, 3.09, 0], [0, 4.6, 0], [
      { t: 0, w: lerp(0.49, 0.455), d: lerp(0.315, 0.29) },
      { t: 0.035, w: lerp(0.465, 0.41), d: lerp(0.3, 0.27) },
      { t: 0.2, w: lerp(0.46, 0.4), d: lerp(0.29, 0.27) },
      { t: 0.45, w: lerp(0.53, 0.47), d: lerp(0.32, 0.36), cz: lerp(-0.01, -0.05) },
      { t: 0.66, w: lerp(0.6, 0.5), d: lerp(0.32, 0.31), cz: lerp(0, -0.02) },
      { t: 0.82, w: lerp(0.6, 0.5), d: lerp(0.27, 0.25) },
      { t: 0.9, w: lerp(0.52, 0.44), d: 0.24 },
      { t: 0.96, w: lerp(0.32, 0.27), d: 0.18 },
      { t: 1, w: 0.16, d: 0.14 },
    ], S, () => R.SHIRT);
    // crew-neck collar hugging the neck
    loft(m, [0, 4.5, 0.015], [0, 4.63, 0.0], [
      { t: 0, w: lerp(0.24, 0.215), d: lerp(0.2, 0.185) },
      { t: 0.5, w: lerp(0.2, 0.18), d: lerp(0.18, 0.165) },
      { t: 1, w: lerp(0.168, 0.148), d: lerp(0.158, 0.142) },
    ], L, () => R.COLLAR, { capStart: false, capEnd: false });
    // name badge on the left of the chest (shown on staff)
    ellipsoid(m, [-0.21, 3.98, lerp(-0.325, -0.4)], [0.12, 0.065, 0.025], 6, () => R.BADGE);
    // backpack, and its straps over the shoulders
    ellipsoid(m, [0, 3.93, lerp(0.455, 0.45)], [0.32, 0.4, 0.15], Q.part + 2, () => R.PACK, (x, y, z) => [x, y, z * (y > 0 ? 1 - (y / 0.4) * 0.25 : 1)], 3);
    if (detail) ellipsoid(m, [0, 3.72, lerp(0.6, 0.595)], [0.2, 0.13, 0.05], Q.part, () => R.STRAP, null, 3);
    if (detail) {
      for (const sx of [-1, 1]) {
        ellipsoid(m, [sx * 0.24, 4.12, lerp(-0.325, -0.34)], [0.048, 0.33, 0.024], Q.part, () => R.STRAP, (x, y, z) => [x, y, z + Math.max(0, y) * 0.33], 3);
        ellipsoid(m, [sx * 0.25, 4.545, 0.0], [0.05, 0.035, 0.2], Q.part, () => R.STRAP, null, 3);
      }
    }
    out.spine = m;
  }
  // head and neck, face, hair, hats
  {
    const m = new Mesh();
    const hc = HEAD_C;
    loft(m, [0, 4.42, 0.02], [0, 4.86, 0.0], [
      { t: 0, w: lerp(0.15, 0.125), d: lerp(0.15, 0.125) },
      { t: 1, w: lerp(0.135, 0.115), d: lerp(0.135, 0.115) },
    ], L, () => R.SKIN, { capStart: false, capEnd: false });
    m.headFrom = m.n; // everything from here on is the head
    const hr = [lerp(0.3, 0.285), 0.37, lerp(0.34, 0.325)];
    const jaw = (x, y, z) => {
      if (y < 0) {
        const t = Math.min(1, -y / hr[1]);
        x *= 1 - 0.28 * t * t;
        z = z * (1 - 0.22 * t) - 0.03 * t;
      }
      return [x, y, z];
    };
    // depth of the face surface (z from the head center) at (x, y)
    const faceZ = (x, y) => {
      const t = y < 0 ? Math.min(1, -y / hr[1]) : 0;
      const q = 1 - (x / (hr[0] * (1 - 0.28 * t * t))) ** 2 - (y / hr[1]) ** 2;
      return -hr[2] * Math.sqrt(Math.max(0, q)) * (1 - 0.22 * t) - 0.03 * t;
    };
    const P = (x, y, dz = 0) => [hc[0] + x, hc[1] + y, hc[2] + faceZ(x, y) + dz];
    ellipsoid(m, hc, hr, Q.head, () => R.SKIN, jaw);
    if (Q.face) {
      // ears, tilted back a little
      for (const sx of [-1, 1]) ellipsoid(m, [sx * hr[0] * 0.97, hc[1] - 0.01, hc[2] + 0.03], [0.042, 0.088, 0.058], F, () => R.SKIN, (x, y, z) => [x * (z < 0 ? 0.8 : 1), y, z + y * 0.22]);
      // nose: bridge, tip and the wings either side
      ellipsoid(m, P(0, -0.015, 0.012), [0.025, 0.068, 0.03], F, () => R.SKIN);
      ellipsoid(m, P(0, -0.074, -0.016), [0.034, 0.03, 0.03], F, () => R.SKIN);
      for (const sx of [-1, 1]) ellipsoid(m, P(sx * 0.03, -0.088, 0.0), [0.021, 0.02, 0.022], F, () => R.SKIN);
      // eyes: the white, a colored iris, the pupil (and a glint up close),
      // under a lid; lashes (shown on curvier builds) and brows
      for (const sx of [-1, 1]) {
        const ex = sx * lerp(0.105, 0.1), ey = 0.035;
        const E = (dx, dy, dz) => { const p = P(ex, ey, dz); p[0] += dx; p[1] += dy; return p; };
        ellipsoid(m, E(0, 0, 0.012), [0.052, 0.032, 0.024], F, () => R.WHITE);
        ellipsoid(m, E(0, -0.002, -0.006), [0.027, 0.027, 0.009], F, () => R.IRIS);
        ellipsoid(m, E(0, -0.002, -0.0115), [0.012, 0.012, 0.005], F, () => R.DARK);
        if (detail === 2) ellipsoid(m, E(-0.009, 0.009, -0.0165), [0.0055, 0.0055, 0.002], 5, () => R.WHITE);
        ellipsoid(m, E(0, 0.018, 0.003), [0.058, 0.03, 0.027], F, () => R.SKIN, (x, y, z) => [x, Math.max(y, -0.004), z]);
        ellipsoid(m, E(sx * 0.006, 0.014, -0.02), [0.058, 0.0065, 0.011], F, () => R.LASH, (x, y, z) => [x, y + Math.max(0, x * sx) * 0.22, z]);
        ellipsoid(m, P(ex * 1.04, ey + 0.09, 0.006), [0.068, 0.016, 0.022], F, () => R.BROW, (x, y, z) => [x, y - (x / 0.068) ** 2 * 0.012 + x * sx * 0.06, z]);
      }
      // lips, smiling a little at the corners
      const smile = (w) => (x, y, z) => [x, y + (x / w) ** 2 * 0.01, z + (x / w) ** 2 * 0.012];
      ellipsoid(m, P(0, -0.152, 0.004), [0.066, 0.014, 0.02], F, () => R.LIPS, smile(0.066));
      ellipsoid(m, P(0, -0.177, 0.002), [0.058, 0.016, 0.022], F, () => R.LIPS, smile(0.058));
      // mustache (with a beard)
      ellipsoid(m, P(0, -0.127, -0.004), [0.07, 0.016, 0.02], F, () => R.BEARD, (x, y, z) => [x, y - (x / 0.07) ** 2 * 0.02, z + (x / 0.07) ** 2 * 0.012]);
      // sunglasses: lenses, bridge and arms back to the ears
      const gy = 0.045;
      const lz = (x) => faceZ(x, 0.035) - 0.042;
      for (const sx of [-1, 1]) {
        const ex = sx * lerp(0.105, 0.1);
        ellipsoid(m, [hc[0] + ex + sx * 0.006, hc[1] + 0.033, hc[2] + lz(ex)], [0.074, 0.052, 0.012], F, () => R.GLASSES, (x, y, z) => [x, y * (x * sx > 0 ? 0.85 : 1) + (y > 0 ? 0 : x * sx * 0.08), z], 2.4);
        const hinge = [hc[0] + sx * hr[0] * 0.9, hc[1] + gy, hc[2] - hr[2] * 0.77];
        const lensEdge = [hc[0] + ex + sx * 0.074, hc[1] + gy, hc[2] + lz(ex) + 0.006];
        const ear = [hc[0] + sx * hr[0] * 1.02, hc[1] + gy - 0.01, hc[2] + 0.0];
        loft(m, lensEdge, hinge, [{ t: 0, w: 0.012, d: 0.01 }, { t: 1, w: 0.012, d: 0.01 }], 4, () => R.GLASSES, { inset: 0.005 });
        loft(m, hinge, ear, [{ t: 0, w: 0.01, d: 0.01 }, { t: 1, w: 0.01, d: 0.01 }], 4, () => R.GLASSES, { inset: 0.005 });
      }
      ellipsoid(m, [hc[0], hc[1] + gy + 0.005, hc[2] + Math.min(lz(0.03), faceZ(0, gy) - 0.03) - 0.006], [0.04, 0.008, 0.008], 5, () => R.GLASSES);
    }
    // hair cap: points outside the hairline sink below the scalp
    const capR = [hr[0] * 1.07, hr[1] * 1.06, hr[2] * 1.08];
    ellipsoid(m, [hc[0], hc[1] + 0.02, hc[2] + 0.01], capR, Q.cap, () => R.HAIR, (x, y, z) => {
      const front = Math.max(0, -z / capR[2]); // 1 at the forehead
      const line = (-0.05 + front * 0.2 - Math.max(0, z / capR[2]) * 0.22) * capR[1] / 0.37;
      const inside = 0.86 + 0.14 * sstep(y, line - 0.03, line + 0.03);
      return jaw(x * inside, y * inside, z * inside);
    });
    // beard: a shell round the jaw, up to the ears at the sides
    const bR = [hr[0] * 1.05, hr[1] * 1.035, hr[2] * 1.06];
    ellipsoid(m, hc, bR, Q.cap, () => R.BEARD, (x, y, z) => {
      const nx = Math.abs(x) / bR[0], ny = y / bR[1], nz = z / bR[2];
      const line = -0.5 + sstep(nx, 0.3, 0.75) * 0.5;
      let b = 1 - sstep(ny, line - 0.06, line + 0.06);
      b *= 1 - sstep(nz, 0.05, 0.4);
      const k = 0.86 + 0.14 * b;
      return jaw(x * k, y * k, z * k);
    });
    // long hair down the back, ponytail
    ellipsoid(m, [0, hc[1] - 0.26, hc[2] + 0.17], [hr[0] * 1.05, 0.5, 0.17], Q.hair, () => R.HAIR_LONG, (x, y, z) => [x * (1 - Math.max(0, -y) * 0.3), y, z + Math.max(0, -y) * 0.06]);
    ellipsoid(m, [0, hc[1] - 0.12, hc[2] + 0.42], [0.09, 0.27, 0.09], Q.part, () => R.HAIR_TAIL, (x, y, z) => [x, y, z + Math.max(0, -y) * 0.25]);
    // bun on top
    ellipsoid(m, [0, hc[1] + 0.35, hc[2] + 0.19], [0.14, 0.12, 0.14], Q.part + 1, () => R.BUN);
    // curls: a big lumpy shell above the hairline
    {
      const cR = [hr[0] * 1.3, hr[1] * 1.18, hr[2] * 1.26];
      const lumps = Q.cap >= 12 ? 0.06 : 0;
      ellipsoid(m, [hc[0], hc[1] + 0.07, hc[2] + 0.04], cR, Q.cap, () => R.CURLS, (x, y, z) => {
        const ny = y / cR[1], front = Math.max(0, -z / cR[2]), back = Math.max(0, z / cR[2]);
        const line = -0.25 + 0.5 * front - 0.2 * back;
        const inside = sstep(ny, line - 0.08, line + 0.08);
        const th = Math.atan2(z, x), ph = Math.acos(THREE.MathUtils.clamp(ny, -1, 1));
        const k = (0.74 + 0.26 * inside) * (1 + lumps * inside * Math.sin(th * 7) * Math.sin(ph * 6));
        return [x * k, y * k, z * k];
      });
    }
    // bob: chin length, cut straight, a fringe over the forehead
    {
      const oR = [hr[0] * 1.17, hr[1] * 1.1, hr[2] * 1.14];
      ellipsoid(m, [hc[0], hc[1] + 0.01, hc[2] + 0.03], oR, Q.cap, () => R.BOB, (x, y, z) => {
        const ny = y / oR[1], nz = z / oR[2];
        const face = sstep(-nz, 0.25, 0.55) * (1 - sstep(ny, 0.05, 0.25));
        const k = 1 - 0.35 * face;
        return [x * k * (1 + 0.06 * Math.max(0, -ny)), Math.max(y * k, -0.3), z * k];
      });
    }
    // quiff: swept up at the front
    ellipsoid(m, [hc[0], hc[1] + 0.3, hc[2] - 0.12], [0.21, 0.11, 0.2], Q.part + 2, () => R.QUIFF, (x, y, z) => [x * (1 - Math.max(0, y) * 1.5), y - z * 0.35, z]);
    // cap with a brim
    const hatR = [hr[0] * 1.13, hr[1] * 1.08, hr[2] * 1.12];
    ellipsoid(m, [hc[0], hc[1] + 0.04, hc[2] + 0.01], hatR, Q.hair, () => R.HAT, (x, y, z) => {
      const k = y < 0.06 ? 0.8 : 1;
      return [x * k, Math.max(y, 0.04) * (y < 0.06 ? 0.8 : 1), z * k];
    });
    ellipsoid(m, [0, hc[1] + 0.08, hc[2] - hr[2] - 0.1], [0.24, 0.025, 0.2], Q.hair, () => R.BRIM);
    // knit beanie: low at the back, a folded cuff and a pom-pom
    {
      const bn = [hr[0] * 1.12, hr[1] * 1.1, hr[2] * 1.12];
      const c = [hc[0], hc[1] + 0.04, hc[2] + 0.01];
      ellipsoid(m, c, bn, Q.hair, () => R.BEANIE, (x, y, z) => [x, Math.max(y, -z * 0.25), z]);
      const n = new THREE.Vector3(0, 1, 0.25).normalize();
      loft(m, c, [c[0], c[1] + n.y * 0.11, c[2] + n.z * 0.11], [
        { t: 0, w: bn[0] * 1.04, d: bn[2] * 1.04 }, { t: 1, w: bn[0] * 1.02, d: bn[2] * 1.02 },
      ], Q.hair, () => R.BEANIE, { capStart: false, capEnd: false });
      ellipsoid(m, [c[0], c[1] + bn[1] + 0.04, c[2] + 0.03], [0.075, 0.075, 0.075], Q.part, () => R.POM);
    }
    // Santa hat (and elf hats): fur band, a cone flopping back, a pom-pom
    {
      const n = new THREE.Vector3(0, 1, 0.25).normalize();
      const b0 = [hc[0], hc[1] + 0.05, hc[2] + 0.01];
      const b1 = [b0[0], b0[1] + n.y * 0.13, b0[2] + n.z * 0.13];
      loft(m, b0, b1, [
        { t: 0, w: hr[0] * 1.17, d: hr[2] * 1.17 }, { t: 0.5, w: hr[0] * 1.2, d: hr[2] * 1.2 }, { t: 1, w: hr[0] * 1.16, d: hr[2] * 1.16 },
      ], Q.hair, () => R.FUR, { capStart: false, capEnd: false });
      const tip0 = [0, hc[1] + 0.46, hc[2] + 0.08], tip1 = [0.05, hc[1] + 0.36, hc[2] + 0.5];
      loft(m, b1, tip0, [
        { t: 0, w: hr[0] * 1.1, d: hr[2] * 1.1 }, { t: 0.4, w: 0.28, d: 0.3 }, { t: 1, w: 0.14, d: 0.14 },
      ], Q.hair, () => R.SANTA, { capStart: false, capEnd: false });
      loft(m, tip0, tip1, [{ t: 0, w: 0.14, d: 0.14 }, { t: 1, w: 0.035, d: 0.035 }], Q.part + 1, () => R.SANTA, { capStart: false, inset: 0.02 });
      ellipsoid(m, [tip1[0], tip1[1] - 0.04, tip1[2] + 0.04], [0.075, 0.075, 0.075], Q.part, () => R.FUR);
    }
    out.neck = m;
  }
  // arms
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? -1 : 1;
    const sh = J[`shoulder${side}`], el = J[`elbow${side}`];
    const wr = [el[0] + sx * 0.02, el[1] - WRIST_DROP, el[2] - 0.02];
    const up = new Mesh();
    ellipsoid(up, [sh[0] - sx * 0.035, sh[1] - 0.035, sh[2]], [lerp(0.172, 0.148), 0.155, lerp(0.168, 0.143)], L + 1, () => R.UPSLEEVE);
    loft(up, sh, el, [
      { t: 0, w: lerp(0.17, 0.145), d: lerp(0.17, 0.145) },
      { t: 0.44, w: lerp(0.16, 0.13), d: lerp(0.15, 0.13) },
      { t: 0.445, w: lerp(0.158, 0.128), d: lerp(0.149, 0.129) },
      { t: 1, w: lerp(0.125, 0.11), d: lerp(0.125, 0.11) },
    ], L, (t) => (t < 0.442 ? R.UPSLEEVE : R.SLEEVE));
    out[`shoulder${side}`] = up;
    const lo = new Mesh();
    if (detail) ellipsoid(lo, el, [0.12, 0.12, 0.12], Q.part, () => R.SLEEVE);
    loft(lo, el, wr, [
      { t: 0, w: lerp(0.12, 0.105), d: lerp(0.12, 0.105) },
      { t: 0.35, w: lerp(0.125, 0.105), d: lerp(0.11, 0.095) },
      { t: 1, w: lerp(0.085, 0.072), d: lerp(0.07, 0.06) },
    ], L, () => R.SLEEVE);
    if (!Q.fing) {
      // far away: palm and fingers in one, plus a thumb
      ellipsoid(lo, [wr[0], wr[1] - 0.16, wr[2]], [lerp(0.07, 0.06), 0.18, lerp(0.1, 0.085)], Q.part + 1, () => R.SKIN, (x, y, z) => [x * (y < 0 ? 0.8 : 1), y, z]);
    } else {
      // palm (facing the thigh), four fingers curling in a little, a thumb
      const pw = lerp(1, 0.88);
      ellipsoid(lo, [wr[0], wr[1] - 0.12, wr[2]], [0.046 * pw, 0.11, 0.088 * pw], Q.part + 1, () => R.SKIN, (x, y, z) => [x * (1 - Math.max(0, -y) * 2.5), y, z]);
      const fingers = [[-0.06, 0.15, 0.02], [-0.021, 0.168, 0.021], [0.019, 0.158, 0.02], [0.058, 0.125, 0.017]];
      for (const [fz, len, rad] of fingers) {
        const base = [wr[0], wr[1] - 0.2, wr[2] + fz * pw];
        const mid = [base[0] - sx * 0.012, base[1] - len * 0.55, base[2] - fz * 0.05];
        const tip = [mid[0] - sx * 0.035, mid[1] - len * 0.42, mid[2]];
        loft(lo, base, mid, [{ t: 0, w: rad * pw, d: rad * 1.1 * pw }, { t: 1, w: rad * 0.92 * pw, d: rad * pw }], Q.fing, () => R.SKIN, { capStart: false, capEnd: false });
        loft(lo, mid, tip, [{ t: 0, w: rad * 0.92 * pw, d: rad * pw }, { t: 1, w: rad * 0.8 * pw, d: rad * 0.85 * pw }], Q.fing, () => R.SKIN, { capStart: false, inset: rad * 0.9 });
      }
      loft(lo, [wr[0] - sx * 0.02, wr[1] - 0.06, wr[2] - 0.065 * pw], [wr[0] - sx * 0.055, wr[1] - 0.2, wr[2] - 0.1 * pw], [
        { t: 0, w: 0.028 * pw, d: 0.03 * pw }, { t: 1, w: 0.02 * pw, d: 0.021 * pw },
      ], Q.fing, () => R.SKIN, { inset: 0.018 });
    }
    out[`elbow${side}`] = lo;
  }
  // legs
  for (const side of ['L', 'R']) {
    const hp = J[`hip${side}`], kn = J[`knee${side}`];
    const an = [kn[0], kn[1] - ANKLE_DROP, kn[2] + 0.05];
    const th = new Mesh();
    loft(th, [hp[0] * 0.9, hp[1] + 0.16, hp[2]], kn, [
      { t: 0, w: lerp(0.28, 0.3), d: lerp(0.28, 0.29) },
      { t: 0.35, w: lerp(0.26, 0.27), d: lerp(0.25, 0.26) },
      { t: 0.6, w: 0.228, d: 0.226 },
      { t: 0.605, w: 0.227, d: 0.225 },
      { t: 0.8, w: 0.2, d: 0.2 },
      { t: 1, w: 0.18, d: 0.185 },
    ], L, (t) => (t < 0.602 ? R.THIGH : R.LEGWEAR));
    out[`hip${side}`] = th;
    const sh = new Mesh();
    if (detail) ellipsoid(sh, kn, [0.18, 0.18, 0.18], Q.part, () => R.LEGWEAR);
    loft(sh, kn, an, [
      { t: 0, w: 0.175, d: 0.18 },
      { t: 0.3, w: lerp(0.19, 0.175), d: lerp(0.2, 0.19), cz: 0.03 },
      { t: 0.75, w: 0.13, d: 0.13 },
      { t: 1, w: 0.1, d: 0.11 },
    ], L, () => R.LEGWEAR);
    // shoe: a rubber sole, the upper with a low toe box, and laces
    ellipsoid(sh, [an[0], 0.052, an[2] - 0.13], [0.158, 0.07, 0.372], Q.part + 2, () => R.SOLE, (x, y, z) => [x * (z < 0 ? 1 : 0.92), THREE.MathUtils.clamp(y, -0.052, 0.04), z], 2.6);
    ellipsoid(sh, [an[0], 0.2, an[2] - 0.12], [0.145, 0.16, 0.345], Q.part + 2, () => R.SHOES, (x, y, z) => [x * (z < 0 ? 1 : 0.9), Math.max(y, -0.11) * (z < -0.08 && y > 0 ? 0.62 + 0.38 * sstep(z, -0.3, -0.08) : 1), z]);
    if (detail) ellipsoid(sh, [an[0], 0.335, an[2] - 0.21], [0.062, 0.03, 0.13], Q.part, () => R.LACE, (x, y, z) => [x, y + z * 0.4, z]);
    out[`knee${side}`] = sh;
  }
  // convert to joint-local coordinates (keeping the rest position too)
  for (const [joint, m] of Object.entries(out)) {
    const o = J[joint];
    m.body = m.pos.slice();
    for (let i = 0; i < m.pos.length; i += 3) {
      m.pos[i] -= o[0]; m.pos[i + 1] -= o[1]; m.pos[i + 2] -= o[2];
    }
  }
  return out;
}

// Both builds share topology, so the slim build is stored as a delta.
// aBody: the rest position (for clothing patterns); aHead: the head's
// center for head vertices (w = 1), so children's heads can be scaled up.
const segCache = new Map();
export function bodySegments(detail = 2) {
  if (segCache.has(detail)) return segCache.get(detail);
  const a = segments(0, detail), b = segments(1, detail);
  const restA = jointRest(0);
  const out = {};
  for (const joint of Object.keys(a)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a[joint].pos, 3));
    g.setIndex(a[joint].idx);
    g.computeVertexNormals();
    const delta = new Float32Array(a[joint].pos.length);
    for (let i = 0; i < delta.length; i++) delta[i] = b[joint].pos[i] - a[joint].pos[i];
    g.setAttribute('aDelta', new THREE.BufferAttribute(delta, 3));
    g.setAttribute('aRegion', new THREE.Float32BufferAttribute(a[joint].reg, 1));
    g.setAttribute('aBody', new THREE.Float32BufferAttribute(a[joint].body, 3));
    const head = new Float32Array(a[joint].n * 4);
    const o = restA[joint];
    for (let i = a[joint].headFrom; i < a[joint].n; i++) head.set([HEAD_C[0] - o[0], HEAD_C[1] - o[1], HEAD_C[2] - o[2], 1], i * 4);
    g.setAttribute('aHead', new THREE.BufferAttribute(head, 4));
    out[joint] = g;
  }
  // joint offsets (relative to parents) for both builds
  const restB = jointRest(1);
  const offsets = {};
  for (const j of JOINTS) {
    const p = PARENT[j];
    const oa = restA[j].map((v, i) => v - (p ? restA[p][i] : 0));
    const ob = restB[j].map((v, i) => v - (p ? restB[p][i] : 0));
    offsets[j] = { a: oa, d: ob.map((v, i) => v - oa[i]) };
  }
  const res = { geos: out, offsets };
  segCache.set(detail, res);
  return res;
}

// ---------------------------------------------------------------- poses
// A pose: joint rotations [x, y, z] (radians) and the hips' offset and
// rotation. Figures face -Z; +x on a hip/shoulder swings the limb forward.
function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
function bump(phi, center, width) {
  const d = wrap(phi - center) / width;
  return Math.abs(d) < 1 ? Math.cos(d * Math.PI / 2) ** 2 : 0;
}

export function poseWalk(phi, run = 0) {
  const A = 0.5 + 0.3 * run;
  const legs = {};
  for (const [side, off] of [['L', 0], ['R', Math.PI]]) {
    const p = phi + off;
    legs[`hip${side}`] = [A * Math.sin(p) + 0.06 * run, 0, 0];
    legs[`knee${side}`] = [-(0.1 + (1.05 + 0.75 * run) * bump(p, -0.95, 1.25) + 0.15 * bump(p, 1.9, 0.9)), 0, 0];
  }
  const s = Math.sin(phi);
  const arm = 0.36 + 0.3 * run;
  return {
    hips: { pos: [0, 0, 0], rot: [-0.04 - 0.12 * run, -0.08 * s, 0.03 * Math.cos(phi)] },
    spine: [0.02 + 0.03 * run, 0.1 * s, -0.02 * Math.cos(phi)],
    neck: [0.03 + 0.08 * run, -0.03 * s, 0],
    shoulderL: [-arm * s, 0, -0.07],
    elbowL: [0.25 + 1.0 * run + 0.18 * Math.max(0, -s), 0, 0],
    shoulderR: [arm * s, 0, 0.07],
    elbowR: [0.25 + 1.0 * run + 0.18 * Math.max(0, s), 0, 0],
    ...legs,
    ground: true,
  };
}

export function poseIdle(kind = 0, t = 0) {
  const breathe = Math.sin(t * 1.6) * 0.012;
  const base = {
    hips: { pos: [0, 0, 0], rot: [0, 0, 0.03] },
    spine: [breathe, 0, -0.02],
    neck: [0.02, 0, 0.02],
    shoulderL: [0.04, 0, -0.07], elbowL: [0.18, 0, 0],
    shoulderR: [0.04, 0, 0.07], elbowR: [0.18, 0, 0],
    hipL: [0.02, 0, -0.03], kneeL: [-0.04, 0, 0],
    hipR: [-0.04, 0, 0.01], kneeR: [-0.14, 0, 0],
    ground: true,
  };
  if (kind === 1) {
    // checking a phone
    Object.assign(base, { neck: [-0.38, 0, 0], shoulderR: [0.45, 0, 0.12], elbowR: [1.65, -0.5, 0], shoulderL: [0.25, 0, -0.08], elbowL: [1.3, 0.5, 0] });
  } else if (kind === 2) {
    // hands on hips
    Object.assign(base, { shoulderL: [-0.15, 0, -0.55], elbowL: [1.5, 0.9, 0], shoulderR: [-0.15, 0, 0.55], elbowR: [1.5, -0.9, 0], hipL: [0.05, 0, -0.08], hipR: [0, 0, 0.06], kneeR: [-0.06, 0, 0] });
  } else if (kind === 3) {
    // looking around, arms folded behind
    Object.assign(base, { neck: [-0.08, 0.45, 0], shoulderL: [-0.3, 0, -0.1], elbowL: [0.5, 0, 0], shoulderR: [-0.3, 0, 0.1], elbowR: [0.5, 0, 0] });
  }
  return base;
}

export function poseCheer(t = 0) {
  const wave = Math.sin(t * 7) * 0.25;
  return {
    hips: { pos: [0, 0, 0], rot: [0, 0, 0] },
    spine: [-0.04, 0, 0], neck: [0.18, 0, 0],
    shoulderL: [0.1, 0, -2.6 + wave], elbowL: [0.35, 0, 0],
    shoulderR: [0.1, 0, 2.6 - wave], elbowR: [0.35, 0, 0],
    hipL: [0, 0, -0.06], kneeL: [-0.05, 0, 0], hipR: [0, 0, 0.06], kneeR: [-0.05, 0, 0],
    ground: true,
  };
}

// Seated: the hip joint sits SEAT_HIPS below the seat point rides use, so
// the thighs rest on the seat cushion.
export const SEAT_HIPS = -0.95;
export function poseSit(cheer = false) {
  return {
    hips: { pos: [0, SEAT_HIPS - 2.82, 0.15], rot: [0.08, 0, 0], abs: true },
    spine: [-0.1, 0, 0], neck: [0.02, 0, 0],
    shoulderL: cheer ? [0.2, 0, -2.5] : [0.55, 0, -0.12], elbowL: cheer ? [0.3, 0, 0] : [0.75, 0, 0],
    shoulderR: cheer ? [0.2, 0, 2.5] : [0.55, 0, 0.12], elbowR: cheer ? [0.3, 0, 0] : [0.75, 0, 0],
    hipL: [1.5, 0, -0.06], kneeL: [-1.45, 0, 0],
    hipR: [1.5, 0, 0.06], kneeR: [-1.45, 0, 0],
  };
}

export function poseJump(fall = 0) {
  return {
    hips: { pos: [0, 0, 0], rot: [-0.05, 0, 0] },
    spine: [0.05, 0, 0], neck: [-0.05, 0, 0],
    shoulderL: [0.4 - fall * 0.9, 0, -0.35 - fall * 0.5], elbowL: [0.6, 0, 0],
    shoulderR: [0.4 - fall * 0.9, 0, 0.35 + fall * 0.5], elbowR: [0.6, 0, 0],
    hipL: [0.9 - fall * 0.5, 0, -0.05], kneeL: [-1.1 + fall * 0.6, 0, 0],
    hipR: [0.2, 0, 0.05], kneeR: [-0.5, 0, 0],
  };
}

// ------------------------------------------------------------ staff poses
const stand = () => ({
  hips: { pos: [0, 0, 0], rot: [0, 0, 0] },
  spine: [0, 0, 0], neck: [0, 0, 0],
  shoulderL: [0.04, 0, -0.07], elbowL: [0.15, 0, 0],
  shoulderR: [0.04, 0, 0.07], elbowR: [0.15, 0, 0],
  hipL: [0, 0, -0.03], kneeL: [-0.03, 0, 0], hipR: [0, 0, 0.03], kneeR: [-0.03, 0, 0],
  ground: true,
});

// hands resting on a control console
export function poseOperate() {
  return { ...stand(), neck: [-0.28, 0, 0], shoulderL: [0.62, 0, -0.14], elbowL: [0.9, 0, 0], shoulderR: [0.62, 0, 0.14], elbowR: [0.9, 0, 0] };
}

// reaching for the dispatch button, eyes on the train
export function poseDispatch() {
  return { ...stand(), neck: [-0.05, 0.25, 0], shoulderL: [0.62, 0, -0.14], elbowL: [0.9, 0, 0], shoulderR: [0.9, 0, 0.05], elbowR: [0.45, 0, 0] };
}

// bending over a car to push a lap bar down
export function poseCheck() {
  return {
    ...stand(),
    hips: { pos: [0, 0, 0], rot: [-0.18, 0, 0] },
    spine: [-0.5, 0, 0], neck: [0.25, 0, 0],
    shoulderL: [1.15, 0, -0.1], elbowL: [0.25, 0, 0],
    shoulderR: [1.15, 0, 0.1], elbowR: [0.25, 0, 0],
    hipL: [0.25, 0, -0.04], kneeL: [-0.3, 0, 0], hipR: [0.25, 0, 0.04], kneeR: [-0.3, 0, 0],
  };
}

// thumbs up to the operator
export function poseThumbs() {
  return { ...stand(), neck: [0.05, 0, 0], shoulderR: [1.35, 0, 0.15], elbowR: [1.35, 0, 0] };
}

// waving (two frames)
export function poseWave(k) {
  return { ...stand(), neck: [0.08, 0, 0], shoulderR: [0.25, 0, 2.3], elbowR: [0.25 + 0.6 * k, 0, 0] };
}

// sweeping with a broom (frames swing the broom side to side)
export function poseSweep(phase) {
  const s = Math.sin(phase);
  return {
    ...stand(),
    hips: { pos: [0, 0, 0], rot: [-0.08, -0.12 * s, 0] },
    spine: [-0.18, 0.3 * s, 0], neck: [-0.35, -0.2 * s, 0],
    shoulderL: [0.6, 0, -0.12], elbowL: [0.55, 0, 0],
    shoulderR: [0.3, 0, 0.18], elbowR: [0.7, 0, 0],
    hipL: [0.08, 0, -0.06], kneeL: [-0.15, 0, 0], hipR: [0.08, 0, 0.06], kneeR: [-0.15, 0, 0],
    broom: true,
  };
}

// Blend two poses (same joints) by k.
export function blendPose(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const out = { ground: a.ground && b.ground };
  for (const j of JOINTS) {
    if (j === 'hips') {
      out.hips = {
        pos: a.hips.pos.map((v, i) => v + (b.hips.pos[i] - v) * k),
        rot: a.hips.rot.map((v, i) => v + (b.hips.rot[i] - v) * k),
        abs: a.hips.abs,
      };
    } else {
      out[j] = a[j].map((v, i) => v + (b[j][i] - v) * k);
    }
  }
  return out;
}

// ------------------------------------------------------------ matrices
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();

// World (figure-space) matrix for every joint of a pose; f = build.
export function poseMatrices(pose, f, offsets, out = {}) {
  for (const j of JOINTS) {
    const o = offsets[j];
    _p.set(o.a[0] + o.d[0] * f, o.a[1] + o.d[1] * f, o.a[2] + o.d[2] * f);
    let rot;
    if (j === 'hips') {
      const h = pose.hips;
      if (h.abs) _p.set(h.pos[0], h.pos[1] + o.a[1] + o.d[1] * f, h.pos[2]);
      else _p.add(_one.set(h.pos[0], h.pos[1], h.pos[2]));
      _one.set(1, 1, 1);
      rot = h.rot;
    } else rot = pose[j];
    _e.set(rot[0], rot[1], rot[2], 'YXZ');
    _q.setFromEuler(_e);
    const m = (out[j] ||= new THREE.Matrix4());
    m.compose(_p, _q, _one);
    const parent = PARENT[j];
    if (parent) m.premultiply(out[parent]);
  }
  if (pose.ground) {
    // plant the lower foot on the ground
    const ankleY = (side) => {
      const v = new THREE.Vector3(0, -ANKLE_DROP, 0.05).applyMatrix4(out[`knee${side}`]);
      return v.y;
    };
    const low = Math.min(ankleY('L'), ankleY('R'));
    const lift = new THREE.Matrix4().makeTranslation(0, 0.3 - low, 0);
    for (const j of JOINTS) out[j].premultiply(lift);
  }
  return out;
}

// Bake a pose into one geometry (position, normal, aRegion, aDelta, aBody,
// aHead). Seated poses drop the skirt (the thighs would poke through).
export function bakePose(pose, detail = 2) {
  const { geos, offsets } = bodySegments(detail);
  const mA = poseMatrices(pose, 0, offsets, {});
  const mB = poseMatrices(pose, 1, offsets, {});
  const pos = [], nrm = [], reg = [], del = [], idx = [], body = [], head = [];
  const v = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), h = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const seated = !!pose.hips?.abs;
  for (const [joint, g] of Object.entries(geos)) {
    const base = pos.length / 3;
    const pa = g.getAttribute('position'), na = g.getAttribute('normal'), da = g.getAttribute('aDelta'), ra = g.getAttribute('aRegion');
    const ba = g.getAttribute('aBody'), ha = g.getAttribute('aHead');
    nm.getNormalMatrix(mA[joint]);
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(mA[joint]);
      w.fromBufferAttribute(pa, i).add(n.fromBufferAttribute(da, i)).applyMatrix4(mB[joint]);
      pos.push(v.x, v.y, v.z);
      del.push(w.x - v.x, w.y - v.y, w.z - v.z);
      n.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
      nrm.push(n.x, n.y, n.z);
      const r = ra.getX(i);
      reg.push(seated && r === R.SKIRT ? R.NONE : r);
      body.push(ba.getX(i), ba.getY(i), ba.getZ(i));
      if (ha.getW(i) > 0.5) {
        h.set(ha.getX(i), ha.getY(i), ha.getZ(i)).applyMatrix4(mA[joint]);
        head.push(h.x, h.y, h.z, 1);
      } else head.push(0, 0, 0, 0);
    }
    const ia = g.index.array;
    for (let i = 0; i < ia.length; i++) idx.push(ia[i] + base);
  }
  if (pose.broom) {
    // a push broom held in both hands, its head on the ground in front
    const hand = new THREE.Vector3(0.02, -WRIST_DROP - 0.17, -0.02).applyMatrix4(mA.elbowR);
    const bottom = new THREE.Vector3(hand.x - 0.5, 0.18, hand.z - 1.7);
    const dir = hand.clone().sub(bottom).normalize();
    const top = hand.clone().addScaledVector(dir, 1.0);
    const len = top.distanceTo(bottom);
    const handle = new THREE.CylinderGeometry(0.055, 0.055, len, 6, 1, true);
    handle.translate(0, len / 2, 0);
    handle.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)));
    handle.translate(bottom.x, bottom.y, bottom.z);
    const bh = new THREE.BoxGeometry(1.3, 0.3, 0.32);
    const yaw = Math.atan2(dir.x, dir.z);
    bh.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw));
    bh.translate(bottom.x, 0.15, bottom.z);
    for (const [gi, region] of [[handle, R.HANDLE], [bh, R.BRISTLES]]) {
      const pa = gi.getAttribute('position'), na = gi.getAttribute('normal');
      const base = pos.length / 3;
      for (let i = 0; i < pa.count; i++) {
        pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
        nrm.push(na.getX(i), na.getY(i), na.getZ(i));
        del.push(0, 0, 0);
        reg.push(region);
        body.push(0, 0, 0);
        head.push(0, 0, 0, 0);
      }
      const ia = gi.index.array;
      for (let i = 0; i < ia.length; i++) idx.push(ia[i] + base);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('aRegion', new THREE.Float32BufferAttribute(reg, 1));
  out.setAttribute('aDelta', new THREE.Float32BufferAttribute(del, 3));
  out.setAttribute('aBody', new THREE.Float32BufferAttribute(body, 3));
  out.setAttribute('aHead', new THREE.Float32BufferAttribute(head, 4));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

// ------------------------------------------------------------- outfits
// Colors are packed as 0xRRGGBB integers in floats (exact up to 2^24).
const SKIN_TONES = [0xf3d2bd, 0xe8b996, 0xd29e78, 0xb07a55, 0x8a5a3c, 0x62402b, 0xf0c8a8, 0xc58c64];
const HAIR_COLORS = [0x1d1612, 0x2e2018, 0x4a3020, 0x6b4a2e, 0x9a6f42, 0xc9a46a, 0x8c8a86, 0x3a2416, 0xa04a24];
const SHIRTS = [0xd8433b, 0x2f6fbf, 0xf2f2ee, 0x1f2a38, 0x3c8c5a, 0xf0b429, 0x8a4fb0, 0xe57b2f, 0x6fb7d9, 0xc93d6e, 0x9aa3ad, 0x2a2a2e, 0xf4a6b8, 0x587a3a];
const ACCENTS = [0xf2f2ee, 0x1f2a38, 0xf0b429, 0xd8433b, 0x2f6fbf, 0x2a2a2e, 0x3c8c5a, 0xe57b2f, 0x8a4fb0, 0x6fb7d9];
const PANTS = [0x2b3a55, 0x3b4f7a, 0x1e1e22, 0x6b6b70, 0xc2b28c, 0x4a3b2c, 0x8f9aa6, 0x2f4a6b];
const SHOES = [0xf5f5f2, 0x1d1d20, 0x6b4a32, 0x9a9da3, 0xd14a3c, 0x2f5fa8];
const HATS = [0xd8433b, 0x1f2a38, 0xf0b429, 0x2f6fbf, 0xf2f2ee, 0x3c8c5a];
const EYES = [0x3a2616, 0x4e3220, 0x2a1c12, 0x6a4a2a, 0x3f6e8e, 0x5a8a5a, 0x7a8a96, 0x5e6a3a];
const SANTA_RED = 0xc8102e;

export function hashSeed(seed) {
  let h = Math.imul((seed | 0) ^ 0x9e3779b9, 2654435761) >>> 0;
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const pick = (list, r) => list[Math.floor(r() * list.length) % list.length];

// Hair styles: 0 short, 1 long, 2 ponytail, 3 buzz cut, 4 bun, 5 curls,
// 6 bob, 7 quiff. Hats: hatType 0 cap, 1 knit beanie, 2 Santa hat (any
// color: green makes an elf hat). Patterns: 0 plain, 1 stripes, 2 a chest
// logo, 3 two-tone (sleeves and collar in the accent color).
export function outfit(seed) {
  const r = hashSeed(seed);
  const fem = r() < 0.5 ? 1 : 0;
  const child = r() < 0.18;
  const h = r();
  const hairStyle = fem
    ? (h < 0.3 ? 1 : h < 0.46 ? 2 : h < 0.6 ? 6 : h < 0.72 ? 4 : h < 0.84 ? 5 : 0)
    : (h < 0.52 ? 0 : h < 0.64 ? 3 : h < 0.8 ? 7 : h < 0.9 ? 5 : 0);
  const shirt = pick(SHIRTS, r);
  let accent = pick(ACCENTS, r);
  if (accent === shirt) accent = shirt === 0xf2f2ee ? 0x1f2a38 : 0xf2f2ee;
  const p = r();
  const pattern = p < 0.55 ? 0 : p < 0.72 ? 1 : p < 0.86 ? 2 : 3;
  // hats: holiday season brings out Santa hats and beanies
  const hh = r();
  let hatOn = 0, hatType = 0;
  if (CHRISTMAS) {
    if (hh < 0.16) { hatOn = 1; hatType = 2; } else if (hh < 0.3) { hatOn = 1; hatType = 1; } else if (hh < 0.4) hatOn = 1;
  } else if (hh < 0.2) hatOn = 1; else if (hh < 0.23) { hatOn = 1; hatType = 1; }
  const o = {
    skin: pick(SKIN_TONES, r),
    shirt,
    accent,
    pants: pick(PANTS, r),
    hair: pick(HAIR_COLORS, r),
    shoes: pick(SHOES, r),
    hat: pick(HATS, r),
    eyes: pick(EYES, r),
    // (winter: more long sleeves and long pants)
    sleeves: r() < (CHRISTMAS ? 0.6 : 0.3) ? 1 : 0,
    longPants: r() < (CHRISTMAS ? 0.72 : 0.55) ? 1 : 0,
    hairStyle,
    hatOn,
    hatType,
    pattern,
    skirt: fem && r() < 0.3 ? 1 : 0,
    backpack: r() < 0.15 ? 1 : 0,
    glasses: r() < 0.1 ? 1 : 0,
    beard: !fem && !child && r() < 0.24 ? 1 : 0,
    fem: fem * (0.75 + r() * 0.25),
    height: child ? 0.62 + r() * 0.14 : (fem ? 0.93 : 0.98) + r() * 0.1,
    width: (0.94 + r() * 0.14) * (child ? 0.9 : 1),
    // children's heads are bigger for their size
    headScale: child ? 1.17 : 1,
  };
  if (hatType === 2) o.hat = SANTA_RED;
  return o;
}

// Pack an outfit into the three per-instance vec4s the shader reads.
export function packOutfit(o, outA = [0, 0, 0, 0], outB = [0, 0, 0, 0], outC = [0, 0, 0, 0]) {
  const hs = o.hairStyle | 0;
  outA[0] = o.skin ?? 0xe8b996; outA[1] = o.shirt ?? 0x2f6fbf; outA[2] = o.pants ?? 0x2b3a55; outA[3] = o.hair ?? 0x2e2018;
  outB[0] = o.shoes ?? 0x1d1d20; outB[1] = o.hat ?? 0x1f2a38;
  outB[2] = (o.sleeves ? 1 : 0) + 2 * (o.longPants ? 1 : 0) + 4 * (hs & 3) + 16 * (o.hatOn ? 1 : 0) + 32 * (o.staff ? 1 : 0);
  outB[3] = o.fem || 0;
  outC[0] = o.accent ?? 0xf2f2ee; outC[1] = o.eyes ?? 0x3a2616;
  outC[2] = (hs & 7) + 8 * ((o.pattern | 0) & 3) + 32 * (o.skirt ? 1 : 0) + 64 * (o.backpack ? 1 : 0) + 128 * (o.glasses ? 1 : 0)
    + 256 * ((o.hatType | 0) & 3) + 1024 * (o.beard ? 1 : 0);
  outC[3] = o.headScale || 1;
  return [outA, outB, outC];
}

// ------------------------------------------------------------ material
// The per-person styling, shared by the body's material and its shadow:
// morph the build, scale children's heads, collapse hidden styles, and
// work out each region's color and roughness.
const STYLE_PARS = /* glsl */`
  attribute float aRegion;
  attribute vec3 aDelta;
  attribute vec3 aBody;
  attribute vec4 aHead;
  attribute vec4 iColA;
  attribute vec4 iColB;
  attribute vec4 iColC;
  vec3 unpackRGB(float c) {
    vec3 v = vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0;
    return pow(v, vec3(2.2));
  }`;
const STYLE = /* glsl */`
  float style = iColB.z;
  float sleeves = mod(style, 2.0);
  float longPants = mod(floor(style / 2.0), 2.0);
  float hat = mod(floor(style / 16.0), 2.0);
  float staff = mod(floor(style / 32.0), 2.0);
  float bits = iColC.z;
  float hair = mod(bits, 8.0);
  float pattern = mod(floor(bits / 8.0), 4.0);
  float skirt = mod(floor(bits / 32.0), 2.0);
  float pack = mod(floor(bits / 64.0), 2.0);
  float glasses = mod(floor(bits / 128.0), 2.0);
  float hatType = mod(floor(bits / 256.0), 4.0);
  float beard = mod(floor(bits / 1024.0), 2.0);
  float cap = hat * (1.0 - step(0.5, hatType));
  float knit = hat * (1.0 - step(0.5, abs(hatType - 1.0)));
  float santa = hat * (1.0 - step(0.5, abs(hatType - 2.0)));
  transformed += aDelta * iColB.w;
  int r = int(aRegion + 0.5);
  vec3 skin = unpackRGB(iColA.x);
  vec3 shirt = unpackRGB(iColA.y);
  vec3 pants = unpackRGB(iColA.z);
  vec3 hairC = unpackRGB(iColA.w);
  vec3 hatC = unpackRGB(iColB.y);
  vec3 shoes = unpackRGB(iColB.x);
  vec3 accent = unpackRGB(iColC.x);
  float twoTone = step(2.5, pattern);
  float stripes = 1.0 - step(0.5, abs(pattern - 1.0));
  vec3 sleeveC = mix(shirt, accent, twoTone);
  vec3 c = skin;
  float rough = 0.5;
  float hide = 0.0;
  float isSkin = 0.0;
  float pat = 0.0;
  if (r == 0) { isSkin = 1.0; }
  else if (r == 1) { c = shirt; rough = 0.85; pat = pattern < 2.5 ? pattern : 0.0; }
  else if (r == 38) { c = sleeveC; rough = 0.85; pat = stripes; }
  else if (r == 2) { if (sleeves > 0.5) { c = sleeveC; rough = 0.85; pat = stripes; } else isSkin = 1.0; }
  else if (r == 19) { c = mix(shirt * 0.72, accent, twoTone); rough = 0.85; }
  else if (r == 3) { c = pants; rough = 0.88; }
  else if (r == 21) { c = pants; rough = 0.85; hide = 1.0 - skirt; }
  else if (r == 22 || r == 4) {
    float covered = r == 22 ? 1.0 : longPants;
    if (skirt > 0.5) { if (longPants > 0.5) { c = pants * 0.3; rough = 0.5; } else isSkin = 1.0; }
    else if (covered > 0.5) { c = pants; rough = 0.88; }
    else isSkin = 1.0;
  }
  else if (r == 20) { c = vec3(0.075, 0.055, 0.04); rough = 0.45; }
  else if (r == 5) { c = shoes; rough = 0.6; }
  else if (r == 18) { c = staff > 0.5 ? shoes * 0.35 : vec3(0.86, 0.85, 0.82); rough = 0.8; }
  else if (r == 37) { c = staff > 0.5 ? shoes : vec3(0.92); rough = 0.9; }
  else if (r == 6) { c = hairC; rough = 0.7; if (abs(hair - 3.0) < 0.5) c = mix(skin, hairC, 0.45); }
  else if (r == 7) { c = hairC; rough = 0.7; hide = (abs(hair - 1.0) < 0.5 && cap < 0.5) ? 0.0 : 1.0; }
  else if (r == 8) { c = hairC; rough = 0.7; hide = abs(hair - 2.0) < 0.5 ? 0.0 : 1.0; }
  else if (r == 26) { c = hairC; rough = 0.7; hide = (abs(hair - 4.0) < 0.5 && hat < 0.5) ? 0.0 : 1.0; }
  else if (r == 27) { c = hairC; rough = 0.95; hide = (abs(hair - 5.0) < 0.5 && hat < 0.5) ? 0.0 : 1.0; }
  else if (r == 28) {
    c = hairC; rough = 0.7; hide = abs(hair - 6.0) < 0.5 ? 0.0 : 1.0;
    if (hat > 0.5) transformed = aHead.xyz + (transformed - aHead.xyz) * 0.93;
  }
  else if (r == 29) { c = hairC; rough = 0.7; hide = (abs(hair - 7.0) < 0.5 && hat < 0.5) ? 0.0 : 1.0; }
  else if (r == 35) { c = hairC * 0.92; rough = 0.95; hide = 1.0 - beard; }
  else if (r == 36) { c = hairC * 0.8; rough = 0.8; }
  else if (r == 9 || r == 13) { c = hatC; rough = 0.8; hide = 1.0 - cap; }
  else if (r == 30) { c = hatC; rough = 0.95; hide = 1.0 - knit; }
  else if (r == 32) { c = hatC; rough = 0.9; hide = 1.0 - santa; }
  else if (r == 33) { c = vec3(0.93); rough = 1.0; hide = 1.0 - santa; }
  else if (r == 31) { c = santa > 0.5 ? vec3(0.93) : accent; rough = 1.0; hide = 1.0 - knit - santa; }
  else if (r == 10) { c = vec3(0.02, 0.016, 0.014); rough = 0.2; }
  else if (r == 11) { c = vec3(0.86); rough = 0.15; }
  else if (r == 17) { c = unpackRGB(iColC.y); rough = 0.15; }
  else if (r == 12) { c = skin * vec3(0.8, 0.52, 0.52); rough = 0.42; isSkin = 1.0; }
  else if (r == 34) { c = vec3(0.03, 0.022, 0.02); rough = 0.6; hide = iColB.w > 0.5 ? 0.0 : 1.0; }
  else if (r == 25) { c = vec3(0.015); rough = 0.06; hide = 1.0 - glasses; }
  else if (r == 23) { c = accent; rough = 0.75; hide = 1.0 - pack; }
  else if (r == 24) { c = accent * 0.4; rough = 0.7; hide = 1.0 - pack; }
  else if (r == 14) { c = vec3(0.86, 0.86, 0.84); rough = 0.4; hide = staff > 0.5 ? 0.0 : 1.0; }
  else if (r == 15) { c = vec3(0.32, 0.2, 0.1); rough = 0.6; }
  else if (r == 16) { c = vec3(0.62, 0.48, 0.22); rough = 0.95; }
  else if (r == 63) { hide = 1.0; }
  float headScale = iColC.w > 0.01 ? iColC.w : 1.0;
  if (aHead.w > 0.5) transformed = aHead.xyz + (transformed - aHead.xyz) * headScale;
  if (hide > 0.5) transformed = vec3(0.0);`;

// Shared material: colors each region from the person's packed outfit,
// draws stripes and chest logos, warms the skin where light wraps round
// it, and adds a soft rim of sky light round each silhouette.
let sharedMaterial = null;
export function humanMaterial() {
  if (sharedMaterial) return sharedMaterial;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, envMapIntensity: 0.65 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${STYLE_PARS}
        varying vec3 vTint;
        varying float vRough;
        varying float vSkin;
        varying float vPat;
        varying vec3 vAccent;
        varying vec3 vBody;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          ${STYLE}
          vTint = c;
          vRough = rough;
          vSkin = isSkin;
          vPat = pat;
          vAccent = accent;
          vBody = aBody;
        }`);
    // the sun's light, wrapped round skin (and through shadows as usual)
    const lfb = THREE.ShaderChunk.lights_fragment_begin;
    const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
    const d0 = lfb.indexOf('getDirectionalLightInfo');
    const d1 = d0 >= 0 ? lfb.indexOf(call, d0) : -1;
    const lights = d1 >= 0 ? `${lfb.slice(0, d1 + call.length)}\n\t\thumanScatter( directLight, geometryNormal, material, reflectedLight );${lfb.slice(d1 + call.length)}` : lfb;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTint;
        varying float vRough;
        varying float vSkin;
        varying float vPat;
        varying vec3 vAccent;
        varying vec3 vBody;`)
      .replace('void main() {', `void humanScatter( IncidentLight L, vec3 n, PhysicalMaterial mat, inout ReflectedLight rl ) {
          if ( vSkin < 0.5 ) return;
          float nl = dot( n, L.direction );
          float wrap = max( 0.0, ( nl + 0.5 ) / 1.5 ) - max( nl, 0.0 ) * 0.85;
          rl.directDiffuse += max( wrap, 0.0 ) * L.color * BRDF_Lambert( mat.diffuseColor ) * vec3( 0.55, 0.2, 0.1 );
        }
        void main() {`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec3 tint = vTint;
        if ( vPat > 0.5 && vPat < 1.5 ) {
          // stripes (blurred out where they'd shimmer)
          float y = vBody.y * 2.6;
          float w = fwidth( y );
          float s = smoothstep( 0.5 - w, 0.5 + w, abs( fract( y ) - 0.5 ) * 2.0 );
          tint = mix( tint, vAccent, mix( s, 0.5, clamp( w * 1.2, 0.0, 1.0 ) ) );
        } else if ( vPat > 1.5 && vPat < 2.5 ) {
          // a round logo on the chest
          float d = length( vec2( vBody.x, vBody.y - 3.95 ) );
          float w = fwidth( d ) + 0.002;
          float disc = 1.0 - smoothstep( 0.17 - w, 0.17 + w, d );
          float ring = smoothstep( 0.1 - w, 0.1 + w, d ) - smoothstep( 0.125 - w, 0.125 + w, d );
          tint = mix( tint, vAccent, clamp( disc - ring, 0.0, 1.0 ) * smoothstep( -0.14, -0.22, vBody.z ) );
        }
        vec4 diffuseColor = vec4( diffuse * tint, opacity );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vRough;')
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        {
          float rim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
          reflectedLight.indirectDiffuse += rim * ( irradiance + iblIrradiance ) * BRDF_Lambert( material.diffuseColor ) * 0.9;
        }`);
  };
  m.customProgramCacheKey = () => 'human2';
  sharedMaterial = m;
  return m;
}

// The shadow casters: the same shape as drawn (hidden styles cast none).
let depthMaterial = null;
export function humanDepthMaterial() {
  if (depthMaterial) return depthMaterial;
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${STYLE_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{\n${STYLE}\n}`);
  };
  m.customProgramCacheKey = () => 'humanDepth';
  depthMaterial = m;
  return m;
}

// Set up a mesh drawn with the human material: its shadow material, and a
// mark so ambient occlusion (which can't see the hidden styles) skips it.
export function humanMesh(geo, count) {
  const mesh = new THREE.InstancedMesh(geo, humanMaterial(), count);
  mesh.customDepthMaterial = humanDepthMaterial();
  mesh.userData.human = true;
  return mesh;
}

// Per-instance outfit attributes for a geometry (shares the body buffers).
export function withOutfitAttributes(base, count) {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'aRegion', 'aDelta', 'aBody', 'aHead']) g.setAttribute(name, base.getAttribute(name));
  g.setIndex(base.index);
  g.boundingSphere = base.boundingSphere;
  for (const name of ['iColA', 'iColB', 'iColC']) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
  }
  return g;
}

// One person as an ordinary object (riders, performers): an instanced
// mesh of one, so it shares the crowd's material.
export function singleFigure(baseGeo, look) {
  const g = withOutfitAttributes(baseGeo, 1);
  const [A, B, C] = packOutfit(look);
  g.getAttribute('iColA').array.set(A);
  g.getAttribute('iColB').array.set(B);
  g.getAttribute('iColC').array.set(C);
  const mesh = humanMesh(g, 1);
  mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(look.width, look.height, look.width));
  mesh.castShadow = true;
  // (culled like any mesh: its bounds come from its one instance, set once)
  return mesh;
}
