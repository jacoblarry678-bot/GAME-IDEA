/**
 * Static-ish collision world made of axis-aligned boxes (building columns,
 * large props). Boxes can shrink at runtime when buildings are destroyed.
 * A uniform spatial hash keeps ground and push-out queries cheap.
 */
const CELL = 6;

export class CollisionWorld {
  constructor(bound = 118) {
    this.boxes = [];
    this.hash = new Map();
    this.bound = bound; // district edge (the reality barrier)
    this.extraBound = null; // optional arena cylinder {x,z,r}
    this.floor = 0; // implicit ground plane; the Fractured Multiverse drops it into the void
    this.edgeGuard = false; // AI walkers stop at ledges (floating islands)
  }

  key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }

  add(box) {
    box.id = this.boxes.length;
    this.boxes.push(box);
    const x0 = Math.floor(box.minX / CELL), x1 = Math.floor(box.maxX / CELL);
    const z0 = Math.floor(box.minZ / CELL), z1 = Math.floor(box.maxZ / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = this.key(ix, iz);
      if (!this.hash.has(k)) this.hash.set(k, []);
      this.hash.get(k).push(box);
    }
    return box;
  }

  near(x, z, r) {
    const out = new Set();
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const list = this.hash.get(this.key(ix, iz));
      if (list) for (const b of list) out.add(b);
    }
    return out;
  }

  /** Highest walkable surface under (x,z) at or below y+step. */
  groundHeight(x, z, y, r = 0.4, step = 0.6) {
    let g = this.floor;
    for (const b of this.near(x, z, r)) {
      if (b.maxY <= 0.01 || b.disabled) continue;
      if (x + r < b.minX || x - r > b.maxX || z + r < b.minZ || z - r > b.maxZ) continue;
      if (b.maxY <= y + step && b.maxY > g) g = b.maxY;
    }
    return g;
  }

  /** Lowest ceiling above y (for head bumps). */
  ceiling(x, z, y, r = 0.4) {
    let c = Infinity;
    for (const b of this.near(x, z, r)) {
      if (b.disabled || b.minY <= y) continue;
      if (x + r < b.minX || x - r > b.maxX || z + r < b.minZ || z - r > b.maxZ) continue;
      if (b.minY < c) c = b.minY;
    }
    return c;
  }

  /** Push a vertical cylinder out of boxes. Mutates pos; returns true if it hit a wall. */
  resolve(pos, r, h, step = 0.6) {
    let hit = false;
    for (const b of this.near(pos.x, pos.z, r + 1)) {
      if (b.disabled || b.maxY <= 0.01) continue;
      if (pos.y + step >= b.maxY || pos.y + h <= b.minY) continue;
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      let dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      hit = true;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = r - d;
        pos.x += (dx / d) * push; pos.z += (dz / d) * push;
      } else {
        // centre inside the box: push out along the shallowest axis
        const opts = [[b.minX - r - pos.x, 0], [b.maxX + r - pos.x, 0], [0, b.minZ - r - pos.z], [0, b.maxZ + r - pos.z]];
        opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
        pos.x += opts[0][0]; pos.z += opts[0][1];
      }
    }
    // district barrier
    const B = this.bound - r;
    if (pos.x > B) { pos.x = B; hit = true; } else if (pos.x < -B) { pos.x = -B; hit = true; }
    if (pos.z > B) { pos.z = B; hit = true; } else if (pos.z < -B) { pos.z = -B; hit = true; }
    const eb = this.extraBound;
    if (eb) {
      const dx = pos.x - eb.x, dz = pos.z - eb.z, d = Math.hypot(dx, dz);
      if (d > eb.r - r) { const k = (eb.r - r) / d; pos.x = eb.x + dx * k; pos.z = eb.z + dz * k; hit = true; }
    }
    return hit;
  }

  /** Ray vs boxes and ground plane. Returns {t, point, normal, box} or null. */
  raycast(o, d, maxT = 200, ignoreGround = false) {
    let best = null;
    if (!ignoreGround && d.y < -1e-6) {
      const t = (this.floor - o.y) / d.y;
      if (t > 0 && t < maxT) best = { t, nx: 0, ny: 1, nz: 0, box: null };
    }
    const ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9);
    for (const b of this.boxes) {
      if (b.disabled || b.maxY <= 0.01) continue;
      let t1 = (b.minX - o.x) * ix, t2 = (b.maxX - o.x) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
      let ax = t1 < t2 ? -1 : 1, nAxis = 0, nSign = ax;
      t1 = (b.minY - o.y) * iy; t2 = (b.maxY - o.y) * iy;
      let ymin = Math.min(t1, t2);
      if (ymin > tmin) { tmin = ymin; nAxis = 1; nSign = t1 < t2 ? -1 : 1; }
      tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (b.minZ - o.z) * iz; t2 = (b.maxZ - o.z) * iz;
      let zmin = Math.min(t1, t2);
      if (zmin > tmin) { tmin = zmin; nAxis = 2; nSign = t1 < t2 ? -1 : 1; }
      tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmax < Math.max(tmin, 0) || tmin > maxT) continue;
      const t = tmin < 0 ? 0 : tmin;
      if (!best || t < best.t) best = { t, nx: nAxis === 0 ? nSign : 0, ny: nAxis === 1 ? nSign : 0, nz: nAxis === 2 ? nSign : 0, box: b };
    }
    if (best) best.point = { x: o.x + d.x * best.t, y: o.y + d.y * best.t, z: o.z + d.z * best.t };
    return best;
  }

  /** True if the segment between a and b is blocked by a box. */
  blocked(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return false;
    const hit = this.raycast(a, { x: dx / len, y: dy / len, z: dz / len }, len, true);
    return !!hit && hit.t < len - 0.2;
  }
}
