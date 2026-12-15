import * as THREE from 'three';
import { CELL, FLOOR_H, ROADS, ROAD_W, BLOCK_CENTERS, LOT, BOUND, SEED, SPECIAL_BLOCKS, isPlazaBlock } from './layout.js';
import { rng, clamp } from '../core/util.js';

const BLOCK_HP = 100;
const TINTS = [0x6b6f7a, 0x4d5361, 0x7a7266, 0x5c6670, 0x8a8c92, 0x3f4656, 0x6e6359, 0x56606b];

/** Building material: procedural windows, storefront neon on the ground floor, dark roofs. */
export function makeBuildingMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.05 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uniforms.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vObjN; varying vec3 vObjP; varying float vSeed; varying float vFloorY;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObjN = normal; vObjP = position;
        #ifdef USE_INSTANCING
          vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #else
          vec4 ip = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        vSeed = fract(sin(dot(floor(ip.xz / 9.0), vec2(12.9898, 78.233))) * 43758.5453);
        vFloorY = ip.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight;
        varying vec3 vObjN; varying vec3 vObjP; varying float vSeed; varying float vFloorY;
        float bh(float n){ return fract(sin(n) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vObjN);
        float isRoof = step(0.5, an.y);
        vec2 fuv = (an.x > 0.5 ? vec2(vObjP.z, vObjP.y) : vec2(vObjP.x, vObjP.y)) + 0.5;
        float ground = 1.0 - step(2.5, vFloorY);
        vec2 wc = vec2(fuv.x * 2.0, fuv.y);
        vec2 wf = fract(wc);
        float win = step(0.16, wf.x) * step(wf.x, 0.84) * step(0.3, fuv.y) * step(fuv.y, 0.84);
        float shop = step(0.05, fuv.x) * step(fuv.x, 0.95) * step(0.08, fuv.y) * step(fuv.y, 0.74);
        win = mix(win, shop, ground) * (1.0 - isRoof);
        float wid = floor(wc.x) + floor(vFloorY) * 7.0 + dot(floor(vObjP * 1.999 + 0.5), vec3(13.0, 0.0, 29.0)) + vSeed * 91.0;
        float lit = step(bh(wid * 1.37 + vSeed * 17.0), 0.38) + ground;
        vec3 glass = vec3(0.035, 0.05, 0.085);
        diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.42 + vec3(0.015), isRoof);
        float band = (1.0 - step(0.07, fuv.y)) * (1.0 - isRoof);
        diffuseColor.rgb *= 1.0 - band * 0.4;
        float edge = (1.0 - isRoof) * (step(fuv.x, 0.02) + step(0.98, fuv.x));
        diffuseColor.rgb *= 1.0 - edge * 0.25;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.12, win);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.7, win);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 warm = mix(vec3(1.0, 0.74, 0.42), vec3(0.62, 0.78, 1.0), step(0.55, bh(wid * 3.1)));
        vec3 neon = mix(vec3(0.15, 0.45, 1.0), vec3(0.62, 0.25, 1.0), step(0.5, vSeed));
        float flick = 0.85 + 0.15 * step(0.5, bh(wid * 5.7));
        totalEmissiveRadiance += win * min(lit, 1.0) * mix(warm * 1.25 * flick, neon * 2.4, ground) * mix(0.04, 1.0, uNight);`);
  };
  mat.customProgramCacheKey = () => 'battles-building-v1';
  return mat;
}

export class City {
  constructor(scene, collision, uniforms) {
    this.scene = scene;
    this.col = collision;
    this.uniforms = uniforms;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.buildings = [];
    this.falling = [];
    this.restoring = [];
    this.attach = new Map(); // block index -> [{mesh, i}]
    this.fx = null;
    this.onImpact = null; // (pos, radius) -> void   (falling chunks hurting actors)
    this.onBlockDestroyed = null;
    this.destroyedCount = 0;
    this.material = makeBuildingMaterial(uniforms);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this.build();
  }

  build() {
    const R = rng(SEED);
    const plans = [];
    for (const bx of BLOCK_CENTERS) for (const bz of BLOCK_CENTERS) {
      if (isPlazaBlock(bx, bz)) continue;
      plans.push(...this.planBlock(bx, bz, SPECIAL_BLOCKS[`${bx},${bz}`], rng(SEED + bx * 31 + bz * 7)));
    }
    let total = 0;
    for (const p of plans) total += p.w * p.d * p.floors;
    this.count = total;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.mesh = new THREE.InstancedMesh(geo, this.material, total);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.hp = new Float32Array(total);
    this.alive = new Uint8Array(total);
    this.owner = new Int16Array(total);
    this.cellOf = new Int16Array(total * 3);
    this.baseMatrix = new Float32Array(total * 16);
    const color = new THREE.Color();
    let idx = 0;
    for (const p of plans) {
      const b = { ...p, id: this.buildings.length, start: idx, cols: [] };
      b.pitchX = (p.w * CELL - 1.2) / p.w;
      b.pitchZ = (p.d * CELL - 1.2) / p.d;
      b.ox = p.x0 + 0.6; b.oz = p.z0 + 0.6;
      b.index = (f, cx, cz) => b.start + (f * b.d + cz) * b.w + cx;
      color.setHex(p.tint);
      for (let f = 0; f < p.floors; f++) for (let cz = 0; cz < p.d; cz++) for (let cx = 0; cx < p.w; cx++) {
        const i = idx++;
        this._v.set(b.ox + (cx + 0.5) * b.pitchX, (f + 0.5) * FLOOR_H, b.oz + (cz + 0.5) * b.pitchZ);
        this._s.set(b.pitchX * 0.999, FLOOR_H * 0.999, b.pitchZ * 0.999);
        this._m.compose(this._v, this._q.identity(), this._s);
        this.mesh.setMatrixAt(i, this._m);
        this._m.toArray(this.baseMatrix, i * 16);
        this.mesh.setColorAt(i, color);
        this.hp[i] = f === 0 ? BLOCK_HP * 1.4 : BLOCK_HP;
        this.alive[i] = 1;
        this.owner[i] = b.id;
        this.cellOf[i * 3] = f; this.cellOf[i * 3 + 1] = cx; this.cellOf[i * 3 + 2] = cz;
      }
      for (let cz = 0; cz < p.d; cz++) for (let cx = 0; cx < p.w; cx++) {
        const box = this.col.add({
          minX: b.ox + cx * b.pitchX, maxX: b.ox + (cx + 1) * b.pitchX,
          minZ: b.oz + cz * b.pitchZ, maxZ: b.oz + (cz + 1) * b.pitchZ,
          minY: 0, maxY: p.floors * FLOOR_H, building: b.id, cx, cz,
        });
        b.cols.push(box);
      }
      b.top = p.floors;
      this.buildings.push(b);
    }
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.computeBoundingSphere();
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.tintBase = new Float32Array(this.mesh.instanceColor.array);
    this.buildRoofProps(R);
    this.buildSkyline(R);
    this.byName = {};
    for (const b of this.buildings) if (b.tag) this.byName[b.tag] = b;
  }

  /** Split a 6×6-cell lot into buildings. */
  planBlock(bx, bz, special, R) {
    const x0 = bx - LOT / 2, z0 = bz - LOT / 2;
    const out = [];
    const nearPlaza = Math.abs(bx) <= 72 && Math.abs(bz) <= 72 && (Math.abs(bx) === 24 || Math.abs(bz) === 24);
    const add = (cx, cz, w, d, floors, tag) => out.push({ x0: x0 + cx * CELL, z0: z0 + cz * CELL, w, d, floors, tint: tag === 'signal' ? 0x4f6a73 : R.pick(TINTS), tag });
    if (special === 'signal') { add(1, 1, 4, 4, 7, 'signal'); return out; }
    if (special === 'park') return out;
    if (special === 'construction') { add(0, 0, 3, 2, 2, 'site1'); add(4, 3, 2, 3, 3, 'site2'); return out; }
    if (special === 'tower') { add(1, 1, 4, 4, 18, 'tower'); add(0, 0, 1, 6, 3); add(5, 0, 1, 6, 4); return out; }
    if (special && special.startsWith('anchor')) {
      // a 3×3 building on the plaza-facing side of the lot, 5 floors, plus fillers
      const dir = special.slice(6); // W, N, S
      const cx = dir === 'W' ? 3 : 1.5, cz = dir === 'N' ? 3 : dir === 'S' ? 0 : 1.5;
      add(Math.floor(cx), Math.floor(cz), 3, 3, 5, special);
      if (dir === 'W') { add(0, 0, 3, 3, R.int(6, 11)); add(0, 3, 3, 3, R.int(3, 8)); }
      if (dir === 'N') { add(0, 0, 3, 3, R.int(6, 12)); add(3, 0, 3, 3, R.int(4, 9)); }
      if (dir === 'S') { add(0, 3, 3, 3, R.int(5, 10)); add(3, 3, 3, 3, R.int(3, 7)); }
      return out;
    }
    const splitsX = R.pick([[3, 3], [2, 4], [4, 2], [6], [2, 2, 2]]);
    const splitsZ = R.pick([[3, 3], [2, 4], [4, 2], [6]]);
    let cz = 0;
    for (const d of splitsZ) {
      let cx = 0;
      for (const w of splitsX) {
        if (R() < 0.12 && out.length) { cx += w; continue; } // occasional gap / courtyard
        const tall = R() < 0.15;
        const floors = tall ? R.int(11, 16) : nearPlaza ? R.int(4, 10) : R.int(3, 9);
        add(cx, cz, w, d, floors);
        cx += w;
      }
      cz += d;
    }
    return out;
  }

  buildRoofProps(R) {
    const ac = new THREE.BoxGeometry(1, 1, 1);
    const tank = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    const mats = {
      ac: new THREE.MeshStandardMaterial({ color: 0x8a8f99, roughness: 0.6, metalness: 0.4 }),
      tank: new THREE.MeshStandardMaterial({ color: 0x5a4a3c, roughness: 0.9 }),
      neon: new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 2.2 }),
    };
    const items = { ac: [], tank: [], neon: [] };
    for (const b of this.buildings) {
      if (b.tag === 'signal' || b.tag?.startsWith('anchor') || b.tag === 'tower') continue;
      const n = R.int(0, 3);
      for (let k = 0; k < n; k++) {
        const cx = R.int(0, b.w - 1), cz = R.int(0, b.d - 1);
        const top = b.index(b.floors - 1, cx, cz);
        const x = b.ox + (cx + R.range(0.3, 0.7)) * b.pitchX, z = b.oz + (cz + R.range(0.3, 0.7)) * b.pitchZ;
        const y = b.floors * FLOOR_H;
        if (R() < 0.6) items.ac.push({ top, x, y: y + 0.6, z, sx: R.range(1.4, 2.6), sy: 1.2, sz: R.range(1.2, 2) });
        else items.tank.push({ top, x, y: y + 1.6, z, sx: 2.4, sy: 3.2, sz: 2.4 });
      }
      if (b.floors >= 4 && R() < 0.45) {
        // vertical neon sign on a plaza/road-facing side
        const side = R.int(0, 3), f = R.int(1, Math.min(4, b.floors - 2));
        const cx = side < 2 ? R.int(0, b.w - 1) : side === 2 ? 0 : b.w - 1;
        const cz = side >= 2 ? R.int(0, b.d - 1) : side === 0 ? 0 : b.d - 1;
        const blk = b.index(f, cx, cz);
        let x = b.ox + (cx + 0.5) * b.pitchX, z = b.oz + (cz + 0.5) * b.pitchZ;
        let sx = 0.35, sz = 0.35;
        if (side === 0) { z = b.oz - 0.25; sx = 0.6; } else if (side === 1) { z = b.oz + b.d * b.pitchZ + 0.25; sx = 0.6; } else if (side === 2) { x = b.ox - 0.25; sz = 0.6; } else { x = b.ox + b.w * b.pitchX + 0.25; sz = 0.6; }
        items.neon.push({ top: blk, x, y: (f + 1) * FLOOR_H, z, sx, sy: FLOOR_H * 1.6, sz, color: R.pick([0x3b82ff, 0x9b5cff, 0x22d3ee, 0xff4fd8]) });
      }
    }
    const make = (geo, mat, list, key) => {
      if (!list.length) return;
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      m.castShadow = key !== 'neon';
      const c = new THREE.Color();
      list.forEach((it, i) => {
        this._m.compose(this._v.set(it.x, it.y, it.z), this._q.identity(), this._s.set(it.sx, it.sy, it.sz));
        m.setMatrixAt(i, this._m);
        if (it.color) m.setColorAt(i, c.setHex(it.color));
        if (!this.attach.has(it.top)) this.attach.set(it.top, []);
        this.attach.get(it.top).push({ mesh: m, i, matrix: this._m.clone() });
      });
      if (key === 'neon') { mat.vertexColors = false; }
      m.frustumCulled = false;
      this.group.add(m);
    };
    make(ac, mats.ac, items.ac, 'ac');
    make(tank, mats.tank, items.tank, 'tank');
    if (items.neon.length) {
      // per-instance colour drives the neon emissive
      mats.neon.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          #ifdef USE_INSTANCING_COLOR
            totalEmissiveRadiance *= vColor;
          #endif`);
      };
      make(ac, mats.neon, items.neon, 'neon');
    }
  }

  buildSkyline(R) {
    // Distant city ring: same window shader, no collision, never destroyed.
    const list = [];
    for (let i = 0; i < 170; i++) {
      const a = R() * Math.PI * 2, r = R.range(150, 330);
      const w = R.range(14, 34), d = R.range(14, 34), h = R.range(20, 150) * (r < 200 ? 0.7 : 1);
      list.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, w, d, h });
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const m = new THREE.InstancedMesh(geo, this.material, list.length * 1);
    const c = new THREE.Color();
    list.forEach((b, i) => {
      // stretched blocks: windows scale with the box, which reads fine at distance
      this._m.compose(this._v.set(b.x, b.h / 2, b.z), this._q.identity(), this._s.set(b.w, b.h, b.d));
      m.setMatrixAt(i, this._m);
      m.setColorAt(i, c.setHex(R.pick(TINTS)).multiplyScalar(0.55));
    });
    m.frustumCulled = false;
    this.skyline = m;
    this.group.add(m);
  }

  // ------------------------------------------------------------------ destruction
  blockPos(i, out = this._v) {
    const a = this.baseMatrix;
    return out.set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]);
  }

  /** Damage every block whose centre is within `radius` of p. Returns blocks destroyed. */
  damageSphere(p, radius, power, opts = {}) {
    let destroyed = 0;
    const touched = new Set();
    const r2 = (radius + 2.6) ** 2;
    for (const b of this.buildings) {
      // cheap reject on the building's AABB
      const bx1 = b.ox + b.w * b.pitchX, bz1 = b.oz + b.d * b.pitchZ;
      const cx = clamp(p.x, b.ox, bx1), cz = clamp(p.z, b.oz, bz1), cy = clamp(p.y, 0, b.top * FLOOR_H);
      if ((p.x - cx) ** 2 + (p.z - cz) ** 2 + (p.y - cy) ** 2 > (radius + 0.5) ** 2) continue;
      for (let i = b.start; i < b.start + b.w * b.d * b.floors; i++) {
        if (!this.alive[i]) continue;
        const bp = this.blockPos(i, this._v);
        const d2 = (bp.x - p.x) ** 2 + (bp.y - p.y) ** 2 + (bp.z - p.z) ** 2;
        if (d2 > r2) continue;
        const fall = 1 - Math.min(1, Math.sqrt(d2) / (radius + 2.6)) * 0.6;
        this.hp[i] -= power * fall;
        touched.add(b);
        if (this.hp[i] <= 0) { this.destroyBlock(i, opts.dir); destroyed++; }
        else this.tintDamage(i);
      }
    }
    for (const b of touched) this.updateSupport(b);
    if (destroyed || touched.size) this.mesh.instanceMatrix.needsUpdate = true;
    return destroyed;
  }

  tintDamage(i) {
    const k = 0.45 + 0.55 * clamp(this.hp[i] / BLOCK_HP, 0, 1);
    const a = this.mesh.instanceColor.array;
    a[i * 3] = this.tintBase[i * 3] * k * 1.05; a[i * 3 + 1] = this.tintBase[i * 3 + 1] * k * 0.95; a[i * 3 + 2] = this.tintBase[i * 3 + 2] * k * 0.9;
    this.mesh.instanceColor.needsUpdate = true;
  }

  hideAttachments(i) {
    const list = this.attach.get(i);
    if (!list) return;
    for (const it of list) {
      this._m.makeScale(0, 0, 0);
      it.mesh.setMatrixAt(it.i, this._m);
      it.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  destroyBlock(i, dir) {
    this.alive[i] = 0;
    this.hp[i] = 0;
    this.destroyedCount++;
    this.setScale(i, 0);
    this.hideAttachments(i);
    const p = this.blockPos(i, new THREE.Vector3());
    const tint = new THREE.Color(this.tintBase[i * 3], this.tintBase[i * 3 + 1], this.tintBase[i * 3 + 2]);
    this.fx?.debrisBurst(p, 7, tint, dir);
    this.fx?.dust(p, 2.2);
    this.onBlockDestroyed?.(p);
  }

  setScale(i, s) {
    this._m.fromArray(this.baseMatrix, i * 16);
    if (s !== 1) {
      this._m.decompose(this._v, this._q, this._s);
      this._s.multiplyScalar(s);
      this._m.compose(this._v, this._q, this._s);
    }
    this.mesh.setMatrixAt(i, this._m);
  }

  /** Recompute structural support for one building; unsupported blocks start falling. */
  updateSupport(b) {
    const W = b.w, D = b.d;
    let prev = null;
    let failedAt = -1;
    const fallingNow = [];
    for (let f = 0; f < b.floors; f++) {
      const sup = new Uint8Array(W * D);
      let n = 0;
      for (let cz = 0; cz < D; cz++) for (let cx = 0; cx < W; cx++) {
        const i = b.index(f, cx, cz);
        if (!this.alive[i] || this.isFalling(i)) continue;
        if (failedAt >= 0) { fallingNow.push(i); continue; }
        if (f === 0 || prev[cz * W + cx]) { sup[cz * W + cx] = 2; n++; }
      }
      if (failedAt < 0) {
        // one cell of cantilever from a grounded neighbour
        for (let cz = 0; cz < D; cz++) for (let cx = 0; cx < W; cx++) {
          const i = b.index(f, cx, cz);
          if (!this.alive[i] || sup[cz * W + cx]) continue;
          const nb = (x, z) => x >= 0 && z >= 0 && x < W && z < D && sup[z * W + x] === 2;
          if (nb(cx - 1, cz) || nb(cx + 1, cz) || nb(cx, cz - 1) || nb(cx, cz + 1)) { sup[cz * W + cx] = 1; n++; }
          else if (!this.isFalling(i)) fallingNow.push(i);
        }
        if (f > 0 && n < Math.ceil(W * D * 0.4)) {
          failedAt = f;
          for (let cz = 0; cz < D; cz++) for (let cx = 0; cx < W; cx++) {
            const i = b.index(f, cx, cz);
            if (this.alive[i] && sup[cz * W + cx] && !this.isFalling(i)) fallingNow.push(i);
          }
        }
      }
      prev = sup;
    }
    if (fallingNow.length) this.startFalling(fallingNow, b);
    this.updateColumns(b);
  }

  isFalling(i) { return this._fallSet?.has(i); }

  startFalling(list, b) {
    this._fallSet ||= new Set();
    const uniq = [...new Set(list)];
    for (const i of uniq) {
      if (this._fallSet.has(i)) continue;
      this._fallSet.add(i);
      this.alive[i] = 0;
      this.hideAttachments(i);
      const p = this.blockPos(i, new THREE.Vector3());
      this.falling.push({
        i, p, v: new THREE.Vector3((Math.random() - 0.5) * 1.5, 0, (Math.random() - 0.5) * 1.5),
        rot: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8), ang: new THREE.Vector3(), delay: Math.random() * 0.25 + this.cellOf[i * 3] * 0.02,
      });
    }
    if (uniq.length > 6) {
      const c = new THREE.Vector3(b.ox + b.w * b.pitchX / 2, b.top * FLOOR_H / 2, b.oz + b.d * b.pitchZ / 2);
      this.fx?.audio?.play('rumble', { at: c, vol: 1.2, dur: 3 });
      this.fx?.shake?.(0.5, c);
    }
  }

  updateColumns(b) {
    let top = 0;
    for (let cz = 0; cz < b.d; cz++) for (let cx = 0; cx < b.w; cx++) {
      let t = 0;
      for (let f = b.floors - 1; f >= 0; f--) if (this.alive[b.index(f, cx, cz)]) { t = f + 1; break; }
      const box = b.cols[cz * b.w + cx];
      box.maxY = t * FLOOR_H;
      box.disabled = t === 0;
      top = Math.max(top, t);
    }
    b.top = top;
  }

  update(dt) {
    if (this.falling.length) {
      const g = 22;
      for (let k = this.falling.length - 1; k >= 0; k--) {
        const f = this.falling[k];
        if (f.delay > 0) { f.delay -= dt; continue; }
        f.v.y -= g * dt;
        f.p.addScaledVector(f.v, dt);
        f.ang.addScaledVector(f.rot, dt);
        const ground = this.col.groundHeight(f.p.x, f.p.z, f.p.y, 0.5, 0);
        if (f.p.y - FLOOR_H * 0.45 <= ground) {
          // impact: shatter
          this.setScale(f.i, 0);
          this._fallSet.delete(f.i);
          this.destroyedCount++;
          const tint = new THREE.Color(this.tintBase[f.i * 3], this.tintBase[f.i * 3 + 1], this.tintBase[f.i * 3 + 2]);
          this.fx?.debrisBurst(f.p, 5, tint);
          this.fx?.dust(f.p, 3);
          if (Math.random() < 0.3) this.fx?.audio?.play('crumble', { at: f.p, vol: 0.9, minGap: 60 });
          this.onImpact?.(f.p, 3.2);
          this.falling.splice(k, 1);
          continue;
        }
        this._m.fromArray(this.baseMatrix, f.i * 16);
        this._m.decompose(this._v, this._q, this._s);
        this._q.setFromEuler(new THREE.Euler(f.ang.x, 0, f.ang.z));
        this._m.compose(f.p, this._q, this._s);
        this.mesh.setMatrixAt(f.i, this._m);
      }
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.restoring.length) {
      this.restoreT += dt;
      let any = false;
      for (const r of this.restoring) {
        if (r.done) continue;
        const t = clamp((this.restoreT - r.delay) / 0.45, 0, 1);
        if (t <= 0) { any = true; continue; }
        this.setScale(r.i, t < 1 ? 0.2 + 0.8 * t : 1);
        if (t >= 1) r.done = true; else any = true;
      }
      this.mesh.instanceMatrix.needsUpdate = true;
      if (!any) this.restoring = [];
    }
  }

  /** Zero Point restoration: rebuild every block, sweeping outward from `from`. */
  restore(from) {
    this.falling = [];
    this._fallSet?.clear();
    this.restoring = [];
    this.restoreT = 0;
    for (let i = 0; i < this.count; i++) {
      const wasDead = !this.alive[i];
      this.alive[i] = 1;
      this.hp[i] = this.cellOf[i * 3] === 0 ? BLOCK_HP * 1.4 : BLOCK_HP;
      if (wasDead) {
        const p = this.blockPos(i);
        const d = from ? Math.hypot(p.x - from.x, p.z - from.z) : 0;
        this.restoring.push({ i, delay: d / 60 + p.y / 120 });
        this.setScale(i, 0);
      }
    }
    this.mesh.instanceColor.array.set(this.tintBase);
    this.mesh.instanceColor.needsUpdate = true;
    for (const [, list] of this.attach) for (const it of list) { it.mesh.setMatrixAt(it.i, it.matrix); it.mesh.instanceMatrix.needsUpdate = true; }
    for (const b of this.buildings) this.updateColumns(b);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.destroyedCount = 0;
  }

  /** Rebuild everything immediately (new session). */
  resetInstant() {
    this.restore();
    this.restoring = [];
    for (let i = 0; i < this.count; i++) this.setScale(i, 1);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Destroyed blocks as a base64 bitset (fits easily in a save). */
  serialize() {
    const bytes = new Uint8Array(Math.ceil(this.count / 8));
    for (let i = 0; i < this.count; i++) if (!this.alive[i] || this._fallSet?.has(i)) bytes[i >> 3] |= 1 << (i & 7);
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  }

  deserialize(str) {
    if (!str) return;
    let bin;
    try { bin = atob(str); } catch { return; }
    this.restore();
    this.restoring = [];
    for (let i = 0; i < this.count; i++) {
      const dead = (bin.charCodeAt(i >> 3) >> (i & 7)) & 1;
      if (dead) { this.alive[i] = 0; this.hp[i] = 0; this.setScale(i, 0); this.hideAttachments(i); }
      else this.setScale(i, 1);
    }
    for (const b of this.buildings) this.updateColumns(b);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Roof centre of a tagged building (for objectives). */
  roofOf(tag) {
    const b = this.byName[tag];
    if (!b) return null;
    return new THREE.Vector3(b.ox + b.w * b.pitchX / 2, b.top * FLOOR_H, b.oz + b.d * b.pitchZ / 2);
  }
}

/** Painted ground: asphalt, lane lines, sidewalks, plaza mosaic, park lawn, construction dirt. */
export function makeGround(gfx) {
  const S = 2048, W = 240;
  const px = (x) => ((x + W / 2) / W) * S;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const em = document.createElement('canvas'); em.width = em.height = 1024;
  const g = cv.getContext('2d'), e = em.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, 1024, 1024);
  const epx = (x) => px(x) / 2;
  g.fillStyle = '#1a1c23'; g.fillRect(0, 0, S, S);
  // asphalt speckle
  const R = rng(77);
  for (let i = 0; i < 26000; i++) { const v = 22 + R() * 18; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(R() * S, R() * S, 2, 2); }
  const blockRect = (bx, bz, size, fill) => { g.fillStyle = fill; g.fillRect(px(bx - size / 2), px(bz - size / 2), (size / W) * S, (size / W) * S); };
  for (const bx of BLOCK_CENTERS) for (const bz of BLOCK_CENTERS) {
    if (isPlazaBlock(bx, bz)) continue;
    const sp = SPECIAL_BLOCKS[`${bx},${bz}`];
    blockRect(bx, bz, 34, '#3b3e48');
    // sidewalk tiles
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1;
    for (let t = -17; t <= 17; t += 2) {
      g.beginPath(); g.moveTo(px(bx + t), px(bz - 17)); g.lineTo(px(bx + t), px(bz + 17)); g.stroke();
      g.beginPath(); g.moveTo(px(bx - 17), px(bz + t)); g.lineTo(px(bx + 17), px(bz + t)); g.stroke();
    }
    // kerb
    g.strokeStyle = '#6a6d78'; g.lineWidth = 3; g.strokeRect(px(bx - 17), px(bz - 17), (34 / W) * S, (34 / W) * S);
    if (sp === 'park') {
      blockRect(bx, bz, 30, '#1d3322');
      for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${40 + R() * 30},${80 + R() * 50},${40 + R() * 20},0.5)`; g.fillRect(px(bx - 15 + R() * 30), px(bz - 15 + R() * 30), 3, 3); }
      g.fillStyle = '#4a4a50'; g.fillRect(px(bx - 1.5), px(bz - 15), (3 / W) * S, (30 / W) * S); g.fillRect(px(bx - 15), px(bz - 1.5), (30 / W) * S, (3 / W) * S);
    } else if (sp === 'construction') {
      blockRect(bx, bz, 30, '#3a3027');
      for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${70 + R() * 40},${55 + R() * 30},${40 + R() * 20},0.6)`; g.fillRect(px(bx - 15 + R() * 30), px(bz - 15 + R() * 30), 3, 3); }
    } else {
      blockRect(bx, bz, 30, '#2a2c33');
    }
  }
  // plaza: central 82 m square, tiled, with the triangle emblem
  g.fillStyle = '#262833'; g.fillRect(px(-41), px(-41), (82 / W) * S, (82 / W) * S);
  g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 2;
  for (let t = -40; t <= 40; t += 4) {
    g.beginPath(); g.moveTo(px(t), px(-41)); g.lineTo(px(t), px(41)); g.stroke();
    g.beginPath(); g.moveTo(px(-41), px(t)); g.lineTo(px(41), px(t)); g.stroke();
  }
  // concentric rings + emblem (also into the emissive map)
  const tri = (ctx, map, r, rot, width, col) => {
    ctx.strokeStyle = col; ctx.lineWidth = width; ctx.beginPath();
    for (let k = 0; k <= 3; k++) { const a = rot + (k * Math.PI * 2) / 3 - Math.PI / 2; const x = map(Math.cos(a) * r), y = map(Math.sin(a) * r); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  };
  g.strokeStyle = '#3a3d52'; g.lineWidth = 10;
  for (const r of [14, 26, 36]) { g.beginPath(); g.arc(px(0), px(0), (r / W) * S, 0, Math.PI * 2); g.stroke(); }
  tri(g, px, 22, 0, 12, '#33395a');
  tri(e, epx, 22, 0, 5, '#3b6cff');
  tri(e, epx, 11, Math.PI, 4, '#9b5cff');
  e.strokeStyle = '#2440a0'; e.lineWidth = 3; e.beginPath(); e.arc(epx(0), epx(0), (36 / W) * 1024, 0, Math.PI * 2); e.stroke();
  // road markings
  g.setLineDash([(3 / W) * S, (3 / W) * S]);
  g.strokeStyle = '#c9c39a'; g.lineWidth = 3;
  for (const r of ROADS) {
    const plazaGap = (a, b, fixed, horiz) => {
      g.beginPath();
      if (horiz) { g.moveTo(px(a), px(fixed)); g.lineTo(px(b), px(fixed)); } else { g.moveTo(px(fixed), px(a)); g.lineTo(px(fixed), px(b)); }
      g.stroke();
    };
    if (r === 0) { plazaGap(-120, -41, r, true); plazaGap(41, 120, r, true); plazaGap(-120, -41, r, false); plazaGap(41, 120, r, false); }
    else { plazaGap(-120, 120, r, true); plazaGap(-120, 120, r, false); }
  }
  g.setLineDash([]);
  // crosswalks at every intersection
  g.fillStyle = 'rgba(220,220,225,0.55)';
  for (const rx of ROADS) for (const rz of ROADS) {
    if (Math.abs(rx) < 41 && Math.abs(rz) < 41) continue;
    for (const s of [-1, 1]) for (let k = -5; k <= 5; k += 1.4) {
      g.fillRect(px(rx + k), px(rz + s * (ROAD_W / 2 + 0.5)), (0.7 / W) * S, (1.8 / W) * S);
      g.fillRect(px(rx + s * (ROAD_W / 2 + 0.5)), px(rz + k), (1.8 / W) * S, (0.7 / W) * S);
    }
  }
  // edge reflectors on the emissive map, faint
  e.fillStyle = '#1b2f6a';
  for (const r of ROADS) for (let t = -118; t < 118; t += 6) {
    if (Math.abs(t) < 41 && Math.abs(r) < 41) continue;
    e.fillRect(epx(t), epx(r + ROAD_W / 2 - 0.3), 2, 2); e.fillRect(epx(r + ROAD_W / 2 - 0.3), epx(t), 2, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const etex = new THREE.CanvasTexture(em);
  etex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: etex, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.86, metalness: 0.0 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, W), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  // outer ground beyond the district
  const outer = new THREE.Mesh(new THREE.RingGeometry(120, 900, 48, 1), new THREE.MeshStandardMaterial({ color: 0x14151b, roughness: 0.95 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02;
  const grp = new THREE.Group(); grp.add(mesh, outer);
  grp.userData.mat = mat;
  void gfx;
  return grp;
}

/** The reality barrier at the district edge: shimmering wall of triangles. */
export function makeBarrier(uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, uNear: { value: new THREE.Vector3() } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uNear; varying vec2 vUv; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        vec2 p = vec2(vUv.x * 120.0, vUv.y * 30.0);
        vec2 cell = floor(p); vec2 f = fract(p);
        float tri = step(f.x, f.y) ;
        float id = h(cell + tri);
        float pulse = 0.5 + 0.5 * sin(uTime * 2.0 + id * 30.0 + vUv.y * 8.0);
        float edge = smoothstep(0.08, 0.0, min(min(f.x, f.y), abs(f.x - f.y)));
        float fade = smoothstep(1.0, 0.0, vUv.y) * 0.9;
        float near = smoothstep(26.0, 4.0, distance(vW.xz, uNear.xz));
        vec3 col = mix(vec3(0.2, 0.35, 1.0), vec3(0.6, 0.25, 1.0), id);
        float a = (edge * 0.5 + step(0.93, id) * pulse * 0.35) * fade * (0.18 + near * 0.9);
        gl_FragColor = vec4(col * a, a);
      }`,
  });
  const g = new THREE.Group();
  const H = 70, L = BOUND * 2;
  for (let k = 0; k < 4; k++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L, H), mat);
    const a = (k * Math.PI) / 2;
    m.position.set(Math.sin(a) * BOUND, H / 2, Math.cos(a) * BOUND);
    m.rotation.y = a;
    g.add(m);
  }
  g.userData.mat = mat;
  return g;
}
