// The island: terrain, props, building pieces, collision and ray casts.
// No rendering code here, so whole matches can run in Node.
export const SIZE = 480, HALF = SIZE / 2, STEP = 2, GN = SIZE / STEP + 1;
export const CELL = 4, LV = 3, CN = SIZE / CELL;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // north, east, south, west
export const PIECE_HP = 140, PIECE_COST = 10, STEP_UP = 0.75, BODY_H = 1.75, BODY_R = 0.4;

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const ck = (cx, cz) => cx * 1000 + cz;
const vk = (gx, gz, lv) => (gx * 256 + gz) * 128 + lv + 16;
export const cellOf = v => Math.floor((v + HALF) / CELL);
export const cellMin = c => c * CELL - HALF;

const PLACES = ['Kelp Row', 'Bellwether', 'Old Cannery', 'Gullhouse', 'Tarpaper', 'Saltpan', 'Lampwick', 'Drydock', 'Wicket Farm', 'Netmender’s'];
const PAINT = [0xe9d8b4, 0xd9694a, 0x5fa39a, 0xe2ad45, 0xb9c7bd, 0x8f5a6b];

export class World {
  constructor(seed) {
    this.seed = seed; this.rand = rng(seed);
    this.h = new Float32Array(GN * GN);
    this.pieces = new Map(); this.cells = new Map(); this.verts = new Map();
    this.props = []; this.propCells = new Map();
    this.chests = []; this.lootSpots = []; this.places = [];
    this.events = []; this.nextId = 1;
    this.makeTerrain(); this.makePlaces(); this.makeProps(); this.findHighs();
    this.events.length = 0;
  }

  // ---------- terrain ----------
  makeTerrain() {
    const R = this.rand, tab = Float32Array.from({ length: 4096 }, () => R());
    const at = (x, y) => tab[((x & 63) * 64 + (y & 63))];
    const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
      return lerp(lerp(at(xi, yi), at(xi + 1, yi), u), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), v) * 2 - 1; };
    const fbm = (x, y) => noise(x, y) * .6 + noise(x * 2.1 + 9, y * 2.1 + 5) * .28 + noise(x * 4.3 + 3, y * 4.3 + 21) * .12;
    const a = R() * 6.283, r = 25 + R() * 55, b = a + 1.8 + R() * 2.2;
    const sx = Math.round(Math.cos(a) * r / 4) * 4, sz = Math.round(Math.sin(a) * r / 4) * 4;
    const qx = Math.cos(b) * 105, qz = Math.sin(b) * 105;
    this.summit = { x: sx, z: sz, y: 0 };
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = i * STEP - HALF, z = j * STEP - HALF;
      const rr = Math.hypot(x, z) / 222 + fbm(x / 70, z / 70) * .2;
      const m = 1 - smooth(.55, 1, rr);
      let h = -9 + m * 17 + fbm(x / 48 + 7, z / 48) * 7 * m;
      h += 40 * Math.pow(1 - clamp(Math.hypot(x - sx, z - sz) / 135, 0, 1), 1.35) * m;
      h += 19 * (1 - smooth(0, 72, Math.hypot(x - qx, z - qz))) * m;
      // Terraces line up with building levels, so structures sit flush.
      if (h > 0) { const l = h / LV, f = Math.floor(l); h = LV * (f + smooth(.5, 1, l - f)); }
      this.h[j * GN + i] = h;
    }
    const top = Math.round(this.height(sx, sz) / LV) * LV;
    this.flatten(sx, sz, 13, 24, top); this.summit.y = top;
  }
  flatten(x, z, r0, r1, y) {
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const d = Math.hypot(i * STEP - HALF - x, j * STEP - HALF - z);
      if (d < r1) { const k = j * GN + i; this.h[k] = lerp(y, this.h[k], smooth(r0, r1, d)); }
    }
  }
  height(x, z) {
    const u = (x + HALF) / STEP, v = (z + HALF) / STEP;
    if (u < 0 || v < 0 || u >= GN - 1 || v >= GN - 1) return -9;
    const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * GN + i, h = this.h;
    return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + GN] * (1 - f) + h[k + GN + 1] * f) * g;
  }
  findHighs() {
    this.highs = [];
    for (let x = -220; x <= 220; x += 8) for (let z = -220; z <= 220; z += 8) { const y = this.height(x, z); if (y > 1.5) this.highs.push({ x, z, y }); }
  }

  // ---------- places ----------
  makePlaces() {
    const R = this.rand, names = [...PLACES].sort(() => R() - .5);
    for (let n = 0, tries = 0; n < 9 && tries < 6000; tries++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * 195, x = Math.round(Math.cos(a) * d / 4) * 4, z = Math.round(Math.sin(a) * d / 4) * 4;
      const h = this.height(x, z), gap = tries < 3000 ? 72 : 52;
      if (h < 2.5 || Math.hypot(x - this.summit.x, z - this.summit.z) < 46 || this.places.some(p => Math.hypot(p.x - x, p.z - z) < gap)) continue;
      const lv = Math.round(h / LV);
      this.flatten(x, z, 25, 38, lv * LV - .1);
      this.places.push({ name: names[n++], x, z, lv });
    }
    this.places.forEach((p, i) => {
      const cx = cellOf(p.x + 1), cz = cellOf(p.z + 1), col = () => PAINT[R() * PAINT.length | 0];
      const kind = i % 3;
      if (kind === 0) { // a row of gabled houses
        this.house(cx - 5, cz - 4, p.lv, 3, 2, 2, col(), true); this.house(cx + 1, cz - 4, p.lv, 4, 2, 1, col(), true);
        this.house(cx - 4, cz + 1, p.lv, 3, 2, 1, col(), true); this.house(cx + 1, cz + 1, p.lv, 3, 3, 2, col(), false);
      } else if (kind === 1) { // big shed and a watch tower
        this.house(cx - 5, cz - 3, p.lv, 6, 4, 2, col(), false); this.house(cx + 3, cz - 2, p.lv, 2, 2, 4, 0xe9d8b4, false);
        this.house(cx - 2, cz + 3, p.lv, 3, 2, 1, col(), true);
      } else { // scattered yard with a fence
        this.house(cx - 4, cz - 4, p.lv, 4, 3, 2, col(), false); this.house(cx + 2, cz + 1, p.lv, 3, 2, 2, col(), true);
        for (let k = 0; k < 4; k++) if (k !== 1) this.addPiece('wall', cx - 4 + k, cz + 2, p.lv, 0, 0x9a7550, 90);
        this.lootSpots.push({ x: p.x - 9, z: p.z + 11, y: 0 });
      }
    });
    // A small open pavilion marks the summit.
    const { x, z, y } = this.summit, cx = cellOf(x), cz = cellOf(z), l = Math.round(y / LV);
    for (const [i, j] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) this.addPiece('floor', cx + i, cz + j, l + 1, 0, 0xd9694a, 160);
    for (const [i, j, r] of [[-1, -1, 0], [0, 1, 0], [-1, 0, 1], [1, -1, 1]]) this.addPiece('door', cx + i, cz + j, l, r, 0xe9d8b4, 160);
    this.addChest(x + 1, y, z + 1);
  }
  house(cx, cz, lv, w, d, floors, paint, gable) {
    const R = this.rand, y = lv * LV, doorSide = R() * 4 | 0;
    // Skip a building that would hang over the edge of its pad.
    for (const [i, j] of [[0, 0], [w, 0], [0, d], [w, d]]) if (this.height(cellMin(cx + i), cellMin(cz + j)) < y - 1.2) return;
    const wood = 0xa8794e, free = [];
    for (let f = 0; f < floors; f++) {
      const L = lv + f, last = f === floors - 1;
      const rx = w > 2 ? 1 : 0, rz = f % 2 ? d - 1 : 0;       // stair cell on this storey
      const px = rx, pz = (f - 1) % 2 ? d - 1 : 0;             // stairwell left open from below
      for (let i = 0; i < w; i++) {
        const mid = i === (w >> 1);
        this.addPiece(f === 0 && doorSide % 2 === 0 && mid ? 'door' : R() < .55 ? 'window' : 'wall', cx + i, cz, L, 0, paint, 160);
        this.addPiece(f === 0 && mid ? 'door' : R() < .55 ? 'window' : 'wall', cx + i, cz + d, L, 0, paint, 160);
      }
      for (let j = 0; j < d; j++) {
        this.addPiece(f === 0 && doorSide % 2 && j === 0 ? 'door' : R() < .4 ? 'window' : 'wall', cx, cz + j, L, 1, paint, 160);
        this.addPiece(R() < .4 ? 'window' : 'wall', cx + w, cz + j, L, 1, paint, 160);
      }
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
        if (!(f > 0 && i === px && j === pz)) this.addPiece('floor', cx + i, cz + j, L, 0, wood, 160);
        if (!(i === rx && j === rz) && !(f > 0 && i === px && j === pz)) free.push([cx + i, cz + j, L]);
        if (last) {
          if (gable && d === 2) this.addPiece('ramp', cx + i, cz + j, L + 1, j ? 0 : 2, 0x7c4a43, 160);
          else if (!(i === rx && j === rz && w > 2)) this.addPiece('floor', cx + i, cz + j, L + 1, 0, 0x7c4a43, 160);
        }
      }
      if (!last || (!gable && w > 2)) this.addPiece('ramp', cx + rx, cz + rz, L, 1, wood, 160);
    }
    const n = Math.max(1, Math.round(w * d * floors / 7));
    for (let k = 0; k < n + 2 && free.length; k++) {
      const [a, b, L] = free.splice(R() * free.length | 0, 1)[0], x = cellMin(a) + 1.1 + R() * 1.8, z = cellMin(b) + 1.1 + R() * 1.8;
      k < n ? this.addChest(x, L * LV, z) : this.lootSpots.push({ x, z, y: L * LV });
    }
  }
  addChest(x, y, z, special = false) { const c = { id: this.nextId++, x, y, z, open: false, special, rot: this.rand() * 6.28, fall: 0 }; this.chests.push(c); return c; }

  // ---------- trees and rocks ----------
  makeProps() {
    const R = this.rand;
    const put = (kind, n, minD) => {
      for (let t = 0, c = 0; c < n && t < n * 30; t++) {
        const x = (R() - .5) * 440, z = (R() - .5) * 440, y = this.height(x, z);
        if (y < 1.2 || Math.abs(this.height(x + 1.5, z) - y) > 1.2 || Math.hypot(x - this.summit.x, z - this.summit.z) < 12) continue;
        if (this.places.some(p => Math.hypot(p.x - x, p.z - z) < 29) || this.near(this.propCells, x, z).some(p => Math.hypot(p.x - x, p.z - z) < minD)) continue;
        const s = .8 + R() * .5;
        const p = { id: this.nextId++, kind, x, y: y - .15, z, s, rot: R() * 6.28, tint: R(), r: kind === 'tree' ? .38 * s : 1.35 * s, h: kind === 'tree' ? 6.5 * s : 1.9 * s, hp: kind === 'tree' ? 100 : 150 };
        this.props.push(p); this.register(this.propCells, p, x - p.r, x + p.r, z - p.r, z + p.r); c++;
      }
    };
    put('tree', 420, 4.5); put('rock', 110, 6);
    for (let c = 0, t = 0; c < 26 && t < 900; t++) { // trunks out in the wild
      const x = (R() - .5) * 420, z = (R() - .5) * 420, y = this.height(x, z);
      if (y > 1.5 && !this.blocked(x, y, z, 1)) { this.addChest(x, y, z); c++; }
    }
    for (let c = 0, t = 0; c < 60 && t < 900; t++) {
      const x = (R() - .5) * 420, z = (R() - .5) * 420, y = this.height(x, z);
      if (y > 1.5 && !this.blocked(x, y, z, .8)) { this.lootSpots.push({ x, y, z }); c++; }
    }
    for (const s of this.lootSpots) if (!s.y) s.y = this.height(s.x, s.z);
  }
  register(map, o, x0, x1, z0, z1) {
    o.cellKeys = [];
    for (let a = cellOf(x0); a <= cellOf(x1); a++) for (let b = cellOf(z0); b <= cellOf(z1); b++) {
      const k = ck(a, b); if (!map.has(k)) map.set(k, []); map.get(k).push(o); o.cellKeys.push(k);
    }
  }
  unregister(map, o) { for (const k of o.cellKeys) { const l = map.get(k), i = l.indexOf(o); if (i >= 0) l.splice(i, 1); } }
  near(map, x, z) { const out = [], a = cellOf(x), b = cellOf(z); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const l = map.get(ck(i, j)); if (l) out.push(...l); } return out; }
  removeProp(p) { p.dead = true; this.unregister(this.propCells, p); this.events.push({ t: 'prop', prop: p }); }

  // ---------- building pieces ----------
  static key(type, cx, cz, lv, rot) { return type === 'floor' ? `f${cx},${cz},${lv}` : type === 'ramp' ? `r${cx},${cz},${lv}` : `w${cx},${cz},${lv},${rot}`; }
  corners(p) {
    const { cx: x, cz: z, lv: l } = p;
    if (p.type === 'floor') return [[x, z, l], [x + 1, z, l], [x, z + 1, l], [x + 1, z + 1, l]];
    if (p.type === 'ramp') { const u = (dx, dz) => l + ((p.rot === 0 && !dz) || (p.rot === 2 && dz) || (p.rot === 1 && dx) || (p.rot === 3 && !dx) ? 1 : 0);
      return [[x, z, u(0, 0)], [x + 1, z, u(1, 0)], [x, z + 1, u(0, 1)], [x + 1, z + 1, u(1, 1)]]; }
    const [a, b] = p.rot ? [0, 1] : [1, 0];
    return [[x, z, l], [x + a, z + b, l], [x, z, l + 1], [x + a, z + b, l + 1]];
  }
  isGrounded(p) {
    return this.corners(p).some(([x, z, l]) => l * LV <= this.height(cellMin(x), cellMin(z)) + .5);
  }
  canPlace(type, cx, cz, lv, rot) {
    if (cx < 1 || cz < 1 || cx >= CN - 1 || cz >= CN - 1 || lv < -1 || lv > 60 || this.pieces.has(World.key(type, cx, cz, lv, rot))) return false;
    const p = { type, cx, cz, lv, rot }; 
    if (type !== 'floor') { // refuse pieces that would be buried
      const mx = cellMin(cx) + (type === 'ramp' || !rot ? 2 : 0), mz = cellMin(cz) + (type === 'ramp' || rot ? 2 : 0);
      if (this.height(mx, mz) > (lv + 1) * LV - .4) return false;
    }
    return this.isGrounded(p) || this.corners(p).some(c => this.verts.get(vk(...c))?.size);
  }
  addPiece(type, cx, cz, lv, rot, color, hp, owner = null) {
    const key = World.key(type, cx, cz, lv, rot); if (this.pieces.has(key)) return null;
    const p = { id: this.nextId++, key, type, cx, cz, lv, rot, color, hp: owner ? hp * .45 : hp, max: hp, owner };
    p.grounded = this.isGrounded(p);
    this.pieces.set(key, p);
    const x = cellMin(cx), z = cellMin(cz), wall = type !== 'floor' && type !== 'ramp';
    this.register(this.cells, p, x + (wall && rot ? -.2 : .01), x + (wall && rot ? .2 : 3.99), z + (wall && !rot ? -.2 : .01), z + (wall && !rot ? .2 : 3.99));
    for (const c of this.corners(p)) { const k = vk(...c); if (!this.verts.has(k)) this.verts.set(k, new Set()); this.verts.get(k).add(p); }
    this.events.push({ t: 'place', piece: p }); return p;
  }
  drop(p) {
    if (!this.pieces.delete(p.key)) return;
    this.unregister(this.cells, p); for (const c of this.corners(p)) this.verts.get(vk(...c)).delete(p);
    this.events.push({ t: 'break', piece: p });
  }
  neighbours(p) { const s = new Set(); for (const c of this.corners(p)) for (const q of this.verts.get(vk(...c)) || []) if (q !== p) s.add(q); return s; }
  removePiece(p) {
    const around = this.neighbours(p); this.drop(p);
    const safe = new Set();
    for (const n of around) { // whatever no longer reaches the ground falls
      if (safe.has(n) || !this.pieces.has(n.key)) continue;
      const seen = new Set([n]), stack = [n]; let ok = false;
      while (stack.length) { const q = stack.pop(); if (q.grounded || safe.has(q)) { ok = true; break; } for (const m of this.neighbours(q)) if (!seen.has(m)) { seen.add(m); stack.push(m); } }
      if (ok) for (const q of seen) safe.add(q); else for (const q of seen) this.drop(q);
    }
  }
  damagePiece(p, dmg) { if (!this.pieces.has(p.key)) return; p.hp -= dmg; if (p.hp <= 0) this.removePiece(p); else this.events.push({ t: 'piecehp', piece: p }); }
  rampY(p, x, z) {
    const u = (x - cellMin(p.cx)) / CELL, v = (z - cellMin(p.cz)) / CELL;
    return p.lv * LV + LV * clamp(p.rot === 0 ? 1 - v : p.rot === 1 ? u : p.rot === 2 ? v : 1 - u, 0, 1);
  }

  // ---------- movement queries ----------
  ground(x, z, y, step = STEP_UP) {
    let g = this.height(x, z); this.lastRamp = null;
    const l = this.cells.get(ck(cellOf(x), cellOf(z)));
    if (l) for (const p of l) {
      const s = p.type === 'floor' ? p.lv * LV : p.type === 'ramp' ? this.rampY(p, x, z) : -99;
      if (s <= y + step && s > g) { g = s; this.lastRamp = p.type === 'ramp' ? p : null; }
    }
    return g;
  }
  ceiling(x, z, y) { // lowest slab crossing the body above step height
    let c = Infinity; const l = this.cells.get(ck(cellOf(x), cellOf(z)));
    if (l) for (const p of l) { const s = p.type === 'floor' ? p.lv * LV : p.type === 'ramp' ? this.rampY(p, x, z) : -99; if (s > y + STEP_UP && s < c) c = s; }
    return c;
  }
  blocked(x, y, z, r = BODY_R) {
    const y1 = y + BODY_H;
    for (let a = cellOf(x - r); a <= cellOf(x + r); a++) for (let b = cellOf(z - r); b <= cellOf(z + r); b++) {
      const l = this.cells.get(ck(a, b));
      if (l) for (const p of l) {
        const b0 = p.lv * LV;
        if (p.type === 'floor' || p.type === 'ramp') {
          if (cellOf(x) !== p.cx || cellOf(z) !== p.cz) continue;
          const s = p.type === 'floor' ? b0 : this.rampY(p, x, z);
          if (s > y + STEP_UP && s - .15 < y1) return p;
          continue;
        }
        if (y + .3 >= b0 + LV || y1 <= b0) continue;
        const t = (p.rot ? z - cellMin(p.cz) : x - cellMin(p.cx)), d = Math.abs(p.rot ? x - cellMin(p.cx) : z - cellMin(p.cz));
        if (d >= r + .1 || t < -r || t > CELL + r) continue;
        if (p.type === 'door' && y - b0 > -.7 && y - b0 < .65 && Math.abs(t - 2) < .82 - r * .6) continue;
        return p;
      }
      const q = this.propCells.get(ck(a, b));
      if (q) for (const p of q) if (y < p.y + p.h && y1 > p.y && (p.x - x) ** 2 + (p.z - z) ** 2 < (r + p.r) ** 2) return p;
    }
    return null;
  }

  // ---------- ray cast (unit direction) ----------
  ray(ox, oy, oz, dx, dy, dz, max) {
    let best = max, hit = null;
    let cx = cellOf(ox), cz = cellOf(oz); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const ix = dx ? 1 / dx : 1e9, iz = dz ? 1 / dz : 1e9, iy = dy ? 1 / dy : 1e9;
    let tx = dx ? (cellMin(cx + (sx > 0 ? 1 : 0)) - ox) * ix : Infinity, tz = dz ? (cellMin(cz + (sz > 0 ? 1 : 0)) - oz) * iz : Infinity;
    const test = (t, o) => { if (t > .01 && t < best) { best = t; hit = o; } };
    for (let guard = 0; guard < 400; guard++) {
      const k = ck(cx, cz), l = this.cells.get(k);
      if (l) for (const p of l) {
        const b0 = p.lv * LV, x0 = cellMin(p.cx), z0 = cellMin(p.cz);
        if (p.type === 'floor') { const t = (b0 - oy) * iy, x = ox + dx * t - x0, z = oz + dz * t - z0; if (x >= 0 && x <= 4 && z >= 0 && z <= 4) test(t, p); }
        else if (p.type === 'ramp') { // plane y = b0 + 3*u
          const [ux, uz] = DIRS[p.rot], g = LV / CELL, base = b0 + (p.rot === 0 || p.rot === 3 ? LV : 0);
          const den = dy - g * (ux * dx + uz * dz); if (Math.abs(den) < 1e-6) continue;
          const t = (base + g * (ux * (ox - x0) + uz * (oz - z0)) - oy) / den, x = ox + dx * t - x0, z = oz + dz * t - z0;
          if (x >= 0 && x <= 4 && z >= 0 && z <= 4) test(t, p);
        } else {
          const t = p.rot ? (x0 - ox) * ix : (z0 - oz) * iz, s = p.rot ? oz + dz * t - z0 : ox + dx * t - x0, y = oy + dy * t - b0;
          if (s < 0 || s > 4 || y < 0 || y > LV) continue;
          if (p.type === 'door' && Math.abs(s - 2) < .8 && y < 2.4) continue;
          if (p.type === 'window' && Math.abs(s - 2) < .8 && y > 1 && y < 2.1) continue;
          test(t, p);
        }
      }
      const q = this.propCells.get(k);
      if (q) for (const p of q) { // trunks and boulders as upright cylinders
        const ex = ox - p.x, ez = oz - p.z, a = dx * dx + dz * dz, b = ex * dx + ez * dz, c = ex * ex + ez * ez - p.r * p.r, D = b * b - a * c;
        if (D < 0 || a < 1e-9) continue; const t = (-b - Math.sqrt(D)) / a, y = oy + dy * t; if (y > p.y && y < p.y + p.h) test(t, p);
      }
      const tn = Math.min(tx, tz); if (tn > best) break;
      if (tx < tz) { cx += sx; tx += CELL * Math.abs(ix); } else { cz += sz; tz += CELL * Math.abs(iz); }
      if (cx < 0 || cz < 0 || cx >= CN || cz >= CN) break;
    }
    for (let t = 0, prev = 0, g = 0; t < best && g < 600; g++) { // terrain
      const d = oy + dy * t - this.height(ox + dx * t, oz + dz * t);
      if (d < 0) { let a = prev, b = t; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (oy + dy * m < this.height(ox + dx * m, oz + dz * m)) b = m; else a = m; } if (b < best) { best = b; hit = 'ground'; } break; }
      prev = t; t += clamp(d * .5, .35, 12);
    }
    return { t: best, obj: hit };
  }
}
