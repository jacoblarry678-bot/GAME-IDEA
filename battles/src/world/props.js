import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROADS, ROAD_W, BLOCK_CENTERS, SPECIAL_BLOCKS, isPlazaBlock } from './layout.js';
import { rng, clamp } from '../core/util.js';

/**
 * Street furniture and vehicles. Each prop type is one or two InstancedMeshes;
 * individual props can fall over, shatter, slide when struck, or explode.
 */
function part(geo, color, m) {
  const g = geo.toNonIndexed();
  g.applyMatrix4(m);
  const c = new THREE.Color(color);
  const arr = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < arr.length; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const M = (x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const CONE = new THREE.ConeGeometry(0.5, 1, 8);

const TYPES = {
  lamp: {
    hp: 30, mode: 'fall', box: [0.18, 6, 0.18], mass: 1,
    parts: () => [mergeGeometries([part(CYL, 0x2a2d35, M(0, 3, 0, 0.2, 6, 0.2)), part(BOX, 0x2a2d35, M(0, 5.9, 0.7, 0.12, 0.12, 1.5)), part(BOX, 0x33363f, M(0, 0.15, 0, 0.45, 0.3, 0.45))])],
    glow: () => mergeGeometries([part(BOX, 0xffffff, M(0, 5.78, 1.35, 0.4, 0.12, 0.7))]), glowColor: 0xcfe0ff,
  },
  tree: {
    hp: 55, mode: 'fall', box: [0.35, 3, 0.35], mass: 2,
    parts: () => [mergeGeometries([part(CYL, 0x4a3426, M(0, 1.5, 0, 0.45, 3, 0.45)), part(CONE, 0x1f4a2c, M(0, 4.2, 0, 4, 4, 4)), part(CONE, 0x275a34, M(0, 6, 0, 3, 3.2, 3))])],
  },
  bench: {
    hp: 22, mode: 'shatter', box: [1, 0.9, 0.35], debris: 0x6a4a32,
    parts: () => [mergeGeometries([part(BOX, 0x6a4a32, M(0, 0.5, 0, 2, 0.1, 0.6)), part(BOX, 0x6a4a32, M(0, 0.85, -0.28, 2, 0.5, 0.08)), part(BOX, 0x2a2a2a, M(-0.85, 0.25, 0, 0.08, 0.5, 0.55)), part(BOX, 0x2a2a2a, M(0.85, 0.25, 0, 0.08, 0.5, 0.55))])],
  },
  bin: {
    hp: 10, mode: 'shatter', box: [0.35, 1, 0.35], debris: 0x3a5a44,
    parts: () => [mergeGeometries([part(CYL, 0x2f4a3a, M(0, 0.5, 0, 0.7, 1, 0.7)), part(CYL, 0x1f2a24, M(0, 1.02, 0, 0.75, 0.06, 0.75))])],
  },
  hydrant: {
    hp: 15, mode: 'shatter', water: true, box: [0.2, 0.8, 0.2], debris: 0xb02a2a,
    parts: () => [mergeGeometries([part(CYL, 0xb8302c, M(0, 0.4, 0, 0.35, 0.8, 0.35)), part(CYL, 0xb8302c, M(0, 0.55, 0, 0.18, 0.18, 0.6, 0, Math.PI / 2)), part(CONE, 0xb8302c, M(0, 0.9, 0, 0.36, 0.2, 0.36))])],
  },
  crate: {
    hp: 25, mode: 'shatter', box: [0.8, 1.6, 0.8], debris: 0x8a6a40,
    parts: () => [mergeGeometries([part(BOX, 0x8a6a40, M(0, 0.8, 0, 1.6, 1.6, 1.6)), part(BOX, 0x5a4428, M(0, 0.8, 0.81, 1.5, 0.15, 0.02)), part(BOX, 0x5a4428, M(0, 0.8, -0.81, 1.5, 0.15, 0.02))])],
  },
  barrier: {
    hp: 70, mode: 'shatter', box: [1.5, 0.9, 0.35], debris: 0x9a9a96,
    parts: () => [mergeGeometries([part(BOX, 0x9a9a96, M(0, 0.25, 0, 3, 0.5, 0.7)), part(BOX, 0x9a9a96, M(0, 0.7, 0, 3, 0.45, 0.35)), part(BOX, 0xd8b020, M(0, 0.7, 0.18, 2.6, 0.15, 0.01))])],
  },
  car: {
    hp: 80, mode: 'explode', box: [1.05, 1.5, 2.25], mass: 4, tinted: true, debris: 0x555a66,
    parts: () => [mergeGeometries([
      part(BOX, 0xffffff, M(0, 0.75, 0, 2.0, 0.75, 4.4)),
      part(BOX, 0xffffff, M(0, 1.35, -0.2, 1.8, 0.6, 2.2)),
      part(BOX, 0x10141c, M(0, 1.36, -0.2, 1.84, 0.45, 2.0)),
      ...[[-0.95, 1.4], [0.95, 1.4], [-0.95, -1.4], [0.95, -1.4]].map(([x, z]) => part(CYL, 0x111111, M(x, 0.38, z, 0.75, 0.3, 0.75, 0, 0, Math.PI / 2))),
    ])],
    glow: () => mergeGeometries([part(BOX, 0xffffff, M(-0.65, 0.85, 2.21, 0.4, 0.18, 0.02)), part(BOX, 0xffffff, M(0.65, 0.85, 2.21, 0.4, 0.18, 0.02)), part(BOX, 0xff2020, M(-0.7, 0.85, -2.21, 0.35, 0.15, 0.02)), part(BOX, 0xff2020, M(0.7, 0.85, -2.21, 0.35, 0.15, 0.02))]), glowColor: 0xffffff,
  },
};
const CAR_COLORS = [0x2b4a8a, 0x8a1e2a, 0xd8d8d8, 0x1d1d22, 0x3a6a5a, 0xc89a2a, 0x5a3a8a, 0x6a6e76];

export class Props {
  constructor(scene, collision) {
    this.scene = scene;
    this.col = collision;
    this.fx = null;
    this.audio = null;
    this.onExplode = null; // (pos, radius, damage) => void
    this.items = [];
    this.meshes = {};
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 });
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.place();
    this.buildMeshes();
    this.snapshotHomes();
  }

  add(type, x, z, yaw = 0, extra = {}) {
    const it = { id: this.items.length, type, def: TYPES[type], x, y: 0, z, yaw, hp: TYPES[type].hp, state: 'ok', fall: 0, fallDir: 0, vx: 0, vz: 0, ...extra };
    const [hx, hy, hz] = it.def.box;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ex = Math.abs(c * hx) + Math.abs(s * hz), ez = Math.abs(s * hx) + Math.abs(c * hz);
    it.box = this.col.add({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, minY: 0, maxY: hy, prop: it.id });
    it.ex = ex; it.ez = ez;
    this.items.push(it);
    return it;
  }

  place() {
    const R = rng(2024);
    // streetlights + bins + hydrants along every kerb
    for (const bx of BLOCK_CENTERS) for (const bz of BLOCK_CENTERS) {
      const plaza = isPlazaBlock(bx, bz);
      const sp = SPECIAL_BLOCKS[`${bx},${bz}`];
      if (plaza) continue;
      for (const side of [0, 1, 2, 3]) {
        for (const t of [-10, 10]) {
          const nx = side === 0 ? 0 : side === 1 ? 0 : side === 2 ? -1 : 1;
          const nz = side === 0 ? -1 : side === 1 ? 1 : 0;
          const x = bx + nx * 16 + (nz ? t : 0), z = bz + nz * 16 + (nx ? t : 0);
          this.add('lamp', x, z, Math.atan2(nx, nz));
        }
        if (R() < 0.5) {
          const nx = side === 2 ? -1 : side === 3 ? 1 : 0, nz = side === 0 ? -1 : side === 1 ? 1 : 0;
          const t = R.range(-6, 6);
          this.add(R() < 0.7 ? 'bin' : 'hydrant', bx + nx * 16 + (nz ? t : 0), bz + nz * 16 + (nx ? t : 0));
        }
      }
      if (sp === 'park') {
        for (let i = 0; i < 14; i++) {
          let x = bx + R.range(-13, 13), z = bz + R.range(-13, 13);
          if (Math.abs(x - bx) < 3 || Math.abs(z - bz) < 3) continue;
          this.add('tree', x, z, R() * 6);
        }
        this.add('bench', bx + 5, bz - 2.6, 0); this.add('bench', bx - 5, bz + 2.6, Math.PI);
      }
      if (sp === 'construction') {
        for (let i = 0; i < 12; i++) this.add('crate', bx + R.range(-12, 12), bz + R.range(-2, 12), R() * 0.4);
        for (let i = 0; i < 5; i++) this.add('barrier', bx - 14 + i * 3.1, bz - 15.5, 0);
      }
    }
    // plaza furniture: benches on the rings, barriers left from the evacuation
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      this.add('bench', Math.cos(a) * 30, Math.sin(a) * 30, -a + Math.PI / 2);
      if (k % 2) this.add('bin', Math.cos(a + 0.12) * 31, Math.sin(a + 0.12) * 31);
    }
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; this.add('tree', Math.cos(a) * 38, Math.sin(a) * 38, a); }
    // parked + abandoned cars along the roads
    for (const r of ROADS) {
      for (let t = -110; t <= 110; t += 9) {
        if (Math.abs(t) < 44 && Math.abs(r) < 44) continue;
        if (ROADS.some((q) => Math.abs(q - t) < 10)) continue; // keep intersections clear
        if (R() > 0.32) continue;
        const lane = (R() < 0.5 ? -1 : 1) * (ROAD_W / 2 - 1.6);
        const abandoned = R() < 0.25;
        const color = R.pick(CAR_COLORS);
        if (R() < 0.5) this.add('car', t + R.range(-1, 1), r + lane, (lane > 0 ? Math.PI / 2 : -Math.PI / 2) + (abandoned ? R.range(-0.7, 0.7) : 0), { color });
        else this.add('car', r + lane, t + R.range(-1, 1), (lane > 0 ? 0 : Math.PI) + (abandoned ? R.range(-0.7, 0.7) : 0), { color });
      }
    }
    // keep the scripted spots clear
    const clear = [[10, 97, 6], [34, 96, 8], [48, 30, 7], [48, 48, 9]];
    this.items = this.items.filter((it) => {
      const bad = clear.some(([x, z, r]) => Math.hypot(it.x - x, it.z - z) < r);
      if (bad) it.box.disabled = true;
      return !bad;
    });
    this.items.forEach((it, i) => (it.id = i));
  }

  buildMeshes() {
    const byType = {};
    for (const it of this.items) (byType[it.type] ||= []).push(it);
    for (const [type, list] of Object.entries(byType)) {
      const def = TYPES[type];
      const [geo] = def.parts();
      const mesh = new THREE.InstancedMesh(geo, this.mat, list.length);
      mesh.castShadow = type === 'car' || type === 'tree' || type === 'crate';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      let glow = null;
      if (def.glow) {
        glow = new THREE.InstancedMesh(def.glow(), this.glowMat, list.length);
        glow.frustumCulled = false;
        this.scene.add(glow);
      }
      list.forEach((it, i) => {
        it.mesh = mesh; it.glow = glow; it.slot = i;
        if (def.tinted) mesh.setColorAt(i, new THREE.Color(it.color || 0x888888));
        if (glow) glow.setColorAt(i, new THREE.Color(def.glowColor || 0xffffff));
        this.writeMatrix(it);
      });
      this.scene.add(mesh);
      this.meshes[type] = { mesh, glow };
    }
  }

  writeMatrix(it) {
    if (it.state === 'gone') this._m.makeScale(0, 0, 0);
    else {
      this._q.setFromEuler(new THREE.Euler(0, it.yaw, 0));
      if (it.fall > 0) {
        const axis = new THREE.Vector3(Math.cos(it.fallDir), 0, -Math.sin(it.fallDir));
        this._q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, it.fall));
      }
      this._m.compose(this._v.set(it.x, it.y, it.z), this._q, this._s.set(1, 1, 1));
    }
    it.mesh.setMatrixAt(it.slot, this._m);
    it.mesh.instanceMatrix.needsUpdate = true;
    if (it.glow) { if (it.state !== 'ok') this._m.makeScale(0, 0, 0); it.glow.setMatrixAt(it.slot, this._m); it.glow.instanceMatrix.needsUpdate = true; }
  }

  syncBox(it) {
    const b = it.box;
    b.minX = it.x - it.ex; b.maxX = it.x + it.ex; b.minZ = it.z - it.ez; b.maxZ = it.z + it.ez;
  }

  /** Area damage. dir = horizontal push direction (unit) or null. Returns props hit. */
  damageSphere(p, r, power, dir = null, opts = {}) {
    let hits = 0;
    this.onSphere?.(p, r, power);
    for (const it of this.items) {
      if (it.state === 'gone' || it.state === 'fallen' || it.state === 'wreck') continue;
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      if (d > r + Math.max(it.ex, it.ez) || Math.abs(p.y - (it.y + 1)) > r + 3) continue;
      hits++;
      const k = 1 - clamp(d / (r + 1), 0, 0.7);
      it.hp -= power * k;
      // knockback for vehicles
      if (it.def.mass && it.type === 'car' && power > 15) {
        const dx = dir ? dir.x : (it.x - p.x) / (d || 1), dz = dir ? dir.z : (it.z - p.z) / (d || 1);
        const imp = (power / it.def.mass) * 0.6 * k;
        it.vx += dx * imp; it.vz += dz * imp;
        it.spin = (Math.random() - 0.5) * imp * 0.4;
        it.state = 'sliding';
      }
      if (it.hp <= 0) this.destroy(it, dir || { x: (it.x - p.x) / (d || 1), z: (it.z - p.z) / (d || 1) }, opts);
    }
    return hits;
  }

  destroy(it, dir) {
    const def = it.def;
    const at = new THREE.Vector3(it.x, it.y + 0.8, it.z);
    if (def.mode === 'fall') {
      it.state = 'falling';
      it.fallDir = Math.atan2(dir.x, dir.z);
      it.fallV = 0;
      it.box.disabled = true;
      this.audio?.play('crumble', { at, vol: 0.7, pitch: 0.7 });
      this.fx?.burst(at.clone().setY(it.type === 'lamp' ? 5.8 : 4), 14, it.type === 'lamp' ? 0xcfe0ff : 0x3a7a3a, { speed: 5, size: 0.3 });
    } else if (def.mode === 'shatter') {
      it.state = 'gone';
      it.box.disabled = true;
      this.fx?.debrisBurst(at, 5, new THREE.Color(def.debris || 0x777777), dir);
      this.audio?.play('crumble', { at, vol: 0.8, pitch: 1.4 });
      if (def.water) it.water = 6;
    } else if (def.mode === 'explode') {
      it.state = 'wreck';
      it.mesh.setColorAt(it.slot, new THREE.Color(0x1a1714));
      it.mesh.instanceColor.needsUpdate = true;
      it.smoke = 8;
      this.fx?.flash(at, 0xffa040, 1, 5, 0.45);
      this.fx?.burst(at, 40, 0xff8a30, { speed: 14, size: 0.6, up: 0.6 });
      this.fx?.debrisBurst(at, 6, new THREE.Color(it.color || 0x666666), dir);
      this.fx?.light(at, 0xff8a40, 60, 0.6, 30);
      this.fx?.ring(at.clone().setY(0.2), 0xff9a50, 1, 9, 0.5);
      this.audio?.play('explosion', { at, vol: 1.1, size: 1 });
      this.fx?.shake?.(0.35, at);
      this.onExplode?.(at, 5, 30);
    }
    this.writeMatrix(it);
    this.onDestroyed?.(it);
  }

  update(dt) {
    for (const it of this.items) {
      if (it.state === 'falling') {
        it.fallV += dt * 5;
        it.fall = Math.min(Math.PI / 2, it.fall + it.fallV * dt);
        if (it.fall >= Math.PI / 2) {
          it.state = 'fallen';
          const tip = new THREE.Vector3(it.x + Math.sin(it.fallDir) * 4, 0.3, it.z + Math.cos(it.fallDir) * 4);
          this.fx?.dust(tip, 0.8);
          this.audio?.play('land', { at: tip, vol: 0.8 });
        }
        this.writeMatrix(it);
      } else if (it.state === 'sliding' || (it.state === 'wreck' && (Math.abs(it.vx) + Math.abs(it.vz) > 0.05))) {
        it.x += it.vx * dt; it.z += it.vz * dt;
        it.yaw += (it.spin || 0) * dt;
        const k = Math.exp(-dt * 2.2);
        it.vx *= k; it.vz *= k; if (it.spin) it.spin *= k;
        // collide against buildings (ignore our own box)
        it.box.disabled = true;
        const p = { x: it.x, y: 0, z: it.z };
        if (this.col.resolve(p, Math.max(it.ex, it.ez) * 0.8, 1.4, 0.2)) { it.vx *= -0.3; it.vz *= -0.3; }
        it.x = p.x; it.z = p.z;
        it.box.disabled = false;
        this.syncBox(it);
        if (it.state === 'sliding' && Math.abs(it.vx) + Math.abs(it.vz) < 0.05) it.state = 'ok';
        this.writeMatrix(it);
      }
      if (it.water > 0) {
        it.water -= dt;
        if (this.fx && Math.random() < 0.8) this.fx.glow.spawn(it.x, 0.5, it.z, (Math.random() - 0.5) * 2, 9 + Math.random() * 3, (Math.random() - 0.5) * 2, new THREE.Color(0x9fd0ff), 0.6, 0.35, 1.1, { grav: 18, drag: 0.3 });
      }
      if (it.smoke > 0) {
        it.smoke -= dt;
        if (this.fx && Math.random() < 0.25) this.fx.smokePuff({ x: it.x, y: 1.4, z: it.z }, 0x1c1c20, 1, 1.6);
      }
    }
  }

  serialize() { return this.items.filter((it) => it.state !== 'ok' && it.state !== 'sliding').map((it) => it.id); }

  deserialize(ids) {
    this.restore();
    for (const id of ids || []) {
      const it = this.items[id];
      if (!it) continue;
      if (it.def.mode === 'fall') { it.state = 'fallen'; it.fall = Math.PI / 2; it.fallDir = 0; it.box.disabled = true; }
      else if (it.def.mode === 'explode') { it.state = 'wreck'; it.mesh.setColorAt(it.slot, new THREE.Color(0x1a1714)); it.mesh.instanceColor.needsUpdate = true; }
      else { it.state = 'gone'; it.box.disabled = true; }
      this.writeMatrix(it);
    }
  }

  restore() {
    for (const it of this.items) {
      it.hp = it.def.hp; it.state = 'ok'; it.fall = 0; it.vx = it.vz = 0; it.water = 0; it.smoke = 0;
      if (it.home) { it.x = it.home.x; it.z = it.home.z; it.yaw = it.home.yaw; }
      it.box.disabled = false;
      this.syncBox(it);
      if (it.def.tinted) { it.mesh.setColorAt(it.slot, new THREE.Color(it.color || 0x888888)); it.mesh.instanceColor.needsUpdate = true; }
      this.writeMatrix(it);
    }
  }

  snapshotHomes() { for (const it of this.items) it.home = { x: it.x, z: it.z, yaw: it.yaw }; }
}
