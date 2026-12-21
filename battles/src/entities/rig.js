import * as THREE from 'three';
import { damp, lerp } from '../core/util.js';

/**
 * Procedural humanoid rig built from primitives, animated by blending toward
 * target poses each frame. Every character (heroes, enemies, the boss) uses
 * this, with a spec for proportions, palette, hair and extra parts.
 *
 * Conventions: the character faces +Z. Shoulder/hip X < 0 swings a limb
 * forward; elbow X < 0 bends the forearm forward; knee X > 0 bends back.
 */
const JOINTS = ['body', 'hips', 'spine', 'chest', 'neck', 'shL', 'elL', 'shR', 'elR', 'hipL', 'knL', 'hipR', 'knR'];
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!opts.unique && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.7, metalness: opts.metal ?? 0.05, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 1, flatShading: !!opts.flat });
  if (!opts.unique) matCache.set(key, m);
  return m;
}
const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 8);

export class Rig {
  constructor(spec = {}) {
    this.spec = spec;
    const S = spec;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.j = {};
    this.meshes = [];
    this.glowMats = [];
    this.flashMats = [];
    const skin = mat(S.skin ?? 0xc99a78, { rough: 0.6 });
    const top = mat(S.top ?? 0x1c2a44, { rough: 0.8 });
    const pants = mat(S.pants ?? 0x23262e, { rough: 0.85 });
    const shoes = mat(S.shoes ?? 0xe6e6e6, { rough: 0.5 });
    const accentColor = new THREE.Color(S.accent ?? 0x3fa0ff);
    this.accentMat = mat(accentColor.getHex(), { emissive: accentColor.getHex(), ei: 0.8, unique: true, rough: 0.4 });
    this.eyeMat = mat(0x111111, { emissive: S.eye ?? 0x9fd8ff, ei: 0.5, unique: true });
    this.glowMats.push(this.accentMat, this.eyeMat);
    const sh = S.build?.shoulders ?? 1, tw = S.build?.torso ?? 1, lw = S.build?.limbs ?? 1;

    const add = (parent, geo, material, x = 0, y = 0, z = 0, opts = {}) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z);
      if (opts.rot) m.rotation.set(...opts.rot);
      if (opts.scale) m.scale.set(...opts.scale);
      m.castShadow = true;
      parent.add(m);
      this.meshes.push(m);
      return m;
    };
    const joint = (name, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); this.j[name] = g; return g; };

    // pelvis + torso
    const hips = joint('hips', this.body, 0, 0.95, 0);
    add(hips, new THREE.BoxGeometry(0.34 * tw, 0.2, 0.22), pants, 0, 0, 0);
    const spine = joint('spine', hips, 0, 0.08, 0);
    add(spine, new THREE.BoxGeometry(0.36 * tw, 0.34, 0.22), S.shirt != null ? mat(S.shirt) : top, 0, 0.17, 0);
    const chest = joint('chest', spine, 0, 0.3, 0);
    // jacket / chest block, slightly wider at the shoulders
    add(chest, new THREE.BoxGeometry(0.46 * sh * tw, 0.34, 0.26), top, 0, 0.12, 0);
    if (S.openJacket) {
      add(chest, new THREE.BoxGeometry(0.12, 0.34, 0.02), mat(S.shirt ?? 0x2a2a2a), 0, 0.12, 0.135);
    }
    // accent trim (energy lines)
    add(chest, new THREE.BoxGeometry(0.02, 0.3, 0.02), this.accentMat, 0.1 * sh, 0.12, 0.135);
    add(chest, new THREE.BoxGeometry(0.02, 0.3, 0.02), this.accentMat, -0.1 * sh, 0.12, 0.135);
    add(hips, new THREE.BoxGeometry(0.36 * tw, 0.03, 0.235), this.accentMat, 0, 0.09, 0);
    if (S.hood) add(chest, new THREE.TorusGeometry(0.13, 0.05, 6, 12), top, 0, 0.3, -0.09, { rot: [Math.PI / 2.4, 0, 0] });

    // head
    const neck = joint('neck', chest, 0, 0.3, 0);
    add(neck, cap(0.055, 0.06), skin, 0, 0.04, 0);
    const head = new THREE.Group(); head.position.y = 0.17; neck.add(head); this.head = head;
    if (S.headShape === 'tri') {
      add(head, new THREE.ConeGeometry(0.16, 0.34, 3), mat(S.skin ?? 0x1a1424, { flat: true, rough: 0.4 }), 0, 0.02, 0, { rot: [0, Math.PI, 0] });
      add(head, new THREE.BoxGeometry(0.16, 0.025, 0.02), this.eyeMat, 0, 0.02, 0.085);
    } else if (S.headShape === 'box') {
      // a tin-toy box head with round eyes and an antenna (the Animated Shorts' wind-up bots, Chapter 7)
      add(head, new THREE.BoxGeometry(0.28, 0.24, 0.24), mat(S.skin ?? 0xb8c0c8, { rough: 0.35, metal: 0.5, flat: true }), 0, 0.02, 0);
      for (const ex of [0.065, -0.065]) add(head, new THREE.CylinderGeometry(0.04, 0.04, 0.02, 10), this.eyeMat, ex, 0.03, 0.125, { rot: [Math.PI / 2, 0, 0] });
      add(head, new THREE.BoxGeometry(0.14, 0.02, 0.01), mat(0x1a1a1a), 0, -0.05, 0.122);
      add(head, new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5), mat(0x2a2a2a), 0, 0.2, 0);
      add(head, new THREE.SphereGeometry(0.03, 8, 6), this.accentMat, 0, 0.28, 0);
    } else {
      add(head, new THREE.SphereGeometry(0.13, 16, 12), skin, 0, 0, 0, { scale: [0.92, 1.08, 1] });
      add(head, new THREE.BoxGeometry(0.035, 0.018, 0.01), this.eyeMat, 0.045, 0.015, 0.118);
      add(head, new THREE.BoxGeometry(0.035, 0.018, 0.01), this.eyeMat, -0.045, 0.015, 0.118);
      this.buildHair(head, S);
      if (S.visor != null) {
        // tech visor across the eyes (gadgeteers)
        const vm = mat(0x0a1418, { emissive: S.visor, ei: 0.9, unique: true, rough: 0.2, metal: 0.4 });
        this.glowMats.push(vm);
        add(head, new THREE.BoxGeometry(0.25, 0.05, 0.05), vm, 0, 0.018, 0.105);
      }
      if (S.crown != null) {
        // a jagged crown (the Storm Sand King)
        const cm = mat(S.crown, { emissive: S.crown, ei: 0.35, metal: 0.7, rough: 0.3, flat: true });
        add(head, new THREE.CylinderGeometry(0.15, 0.14, 0.06, 10, 1, true), cm, 0, 0.12, 0);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          add(head, new THREE.ConeGeometry(0.03, 0.12, 4), cm, Math.sin(a) * 0.14, 0.2, Math.cos(a) * 0.14);
        }
      }
      if (S.mask) {
        const mm = mat(0xd8d4e0, { rough: 0.3, metal: 0.3 });
        add(head, new THREE.SphereGeometry(0.135, 12, 10, -0.2, Math.PI * 0.75, 0.6, 1.6), mm, 0, 0, 0.005, { scale: [0.95, 1.1, 1.02] });
      }
    }

    if (S.mushroom != null) {
      // a mushroom cap instead of hair (the Spored Universe, Chapter 6), with pale spots
      const mm = mat(S.mushroom, { emissive: S.mushroomGlow ?? S.mushroom, ei: 0.25, rough: 0.6, unique: true });
      if (S.mushroomGlow != null) this.glowMats.push(mm);
      const r = S.mushroomR ?? 0.24;
      add(head, new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mm, 0, 0.06, 0, { scale: [1, 0.62, 1] });
      const spot = mat(0xf0e8d0, { rough: 0.8 });
      for (let k = 0; k < 5; k++) { const a2 = (k / 5) * Math.PI * 2 + 0.4; add(head, new THREE.SphereGeometry(r * 0.16, 6, 4), spot, Math.sin(a2) * r * 0.6, 0.06 + r * 0.42, Math.cos(a2) * r * 0.6); }
      const gill = mat(0x3a2a20, { rough: 1 });
      add(head, new THREE.CircleGeometry(r * 0.98, 14), gill, 0, 0.058, 0, { rot: [Math.PI / 2, 0, 0] });
    }

    // arms
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1;
      const shJ = joint('sh' + side, chest, sx * 0.27 * sh * tw, 0.24, 0);
      add(shJ, new THREE.SphereGeometry(0.075, 10, 8), top, 0, 0, 0);
      add(shJ, cap(0.06 * lw, 0.2), top, 0, -0.15, 0);
      const el = joint('el' + side, shJ, 0, -0.3, 0);
      add(el, cap(0.052 * lw, 0.18), S.sleeves === false ? skin : top, 0, -0.12, 0);
      add(el, new THREE.BoxGeometry(0.11 * lw, 0.03, 0.11 * lw), this.accentMat, 0, -0.03, 0);
      const hand = add(el, new THREE.SphereGeometry(0.058 * lw, 10, 8), S.gloves != null ? mat(S.gloves) : skin, 0, -0.28, 0.01);
      this['hand' + side] = hand;
    }
    // legs
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1;
      const hp = joint('hip' + side, hips, sx * 0.1 * tw, -0.04, 0);
      add(hp, cap(0.075 * lw, 0.28), pants, 0, -0.2, 0);
      const kn = joint('kn' + side, hp, 0, -0.42, 0);
      add(kn, cap(0.063 * lw, 0.28), pants, 0, -0.2, 0);
      const foot = add(kn, new THREE.BoxGeometry(0.11, 0.08, 0.24), shoes, 0, -0.44, 0.04);
      this['foot' + side] = foot;
    }
    // optional coat tails (boss)
    if (S.coat) {
      const coat = mat(S.coat, { rough: 0.7 });
      this.tails = [];
      for (const [x, z, w] of [[0.1, -0.1, 0.16], [-0.1, -0.1, 0.16], [0.16, 0.06, 0.1], [-0.16, 0.06, 0.1]]) {
        const piv = new THREE.Group(); piv.position.set(x, 0.02, z); hips.add(piv);
        add(piv, new THREE.BoxGeometry(w, 0.75, 0.03), coat, 0, -0.38, 0);
        this.tails.push(piv);
      }
      add(chest, new THREE.BoxGeometry(0.5 * sh * tw, 0.38, 0.28), coat, 0, 0.12, -0.005);
    }
    if (S.shards) {
      // crystal shards on the shoulders (brutes)
      const cm = mat(0x220a33, { emissive: S.accent ?? 0xa040ff, ei: 0.6, flat: true, rough: 0.2 });
      for (const sx of [1, -1]) for (let k = 0; k < 3; k++) {
        add(this.j['sh' + (sx > 0 ? 'L' : 'R')], new THREE.ConeGeometry(0.05 + k * 0.01, 0.3 + k * 0.08, 4), cm, sx * 0.04 * k, 0.12 + k * 0.03, -0.05 + k * 0.04, { rot: [-0.3, 0, sx * (0.4 + k * 0.25)] });
      }
    }
    if (S.windKey) {
      // a wind-up key in the back (it turns while the toy is wound; see Chapter 7's wind-up bots)
      const km = mat(S.windKey === true ? 0xd8b040 : S.windKey, { metal: 0.7, rough: 0.3 });
      const key = new THREE.Group(); key.position.set(0, 0.14, -0.16); chest.add(key);
      add(key, new THREE.CylinderGeometry(0.02, 0.02, 0.14, 6), km, 0, 0, -0.07, { rot: [Math.PI / 2, 0, 0] });
      for (const kx of [0.08, -0.08]) add(key, new THREE.TorusGeometry(0.06, 0.018, 5, 10), km, kx, 0, -0.15);
      this.windKey = key;
    }
    if (S.boxHat) {
      // a small mystery box worn as a hat (the counterfeit Gavin)
      const bm = mat(S.boxHat, { emissive: S.boxHat, ei: 0.3, rough: 0.5, unique: true });
      this.glowMats.push(bm);
      add(head, new THREE.BoxGeometry(0.17, 0.17, 0.17), bm, 0, 0.2, 0, { rot: [0, 0.4, 0.12] });
    }
    const scale = S.scale ?? 1;
    this.root.scale.setScalar(scale);
    this.scale = scale;

    this.cur = {}; this.tgt = {};
    for (const k of JOINTS) { this.cur[k] = [0, 0, 0]; this.tgt[k] = [0, 0, 0]; }
    this.curY = 0; this.tgtY = 0;
    this.speed = 14;
    this.flashT = 0;
    this.glow = 0.8;
  }

  buildHair(head, S) {
    const hm = mat(S.hair ?? 0x2a1a10, { rough: 0.6, unique: true });
    this.hairMat = hm;
    this.hair = new THREE.Group();
    head.add(this.hair);
    const style = S.hairStyle ?? 'short';
    const addH = (geo, x, y, z, rx = 0, ry = 0, rz = 0, sc = [1, 1, 1]) => {
      const m = new THREE.Mesh(geo, hm); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(...sc); m.castShadow = true;
      this.hair.add(m); this.meshes.push(m); return m;
    };
    if (style === 'none') return;
    // cap
    addH(new THREE.SphereGeometry(0.138, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 0.012, -0.008, -0.15, 0, 0, [0.96, 1.05, 1.03]);
    if (style === 'spiky') {
      const cone = new THREE.ConeGeometry(0.045, 0.16, 5);
      const spikes = [[0, 0.13, 0.05, -0.9, 0, 0], [0.06, 0.12, 0.03, -0.9, 0, -0.35], [-0.06, 0.12, 0.03, -0.9, 0, 0.35], [0.03, 0.14, -0.04, -1.5, 0, -0.2], [-0.04, 0.14, -0.04, -1.5, 0, 0.2], [0, 0.1, -0.1, -2.1, 0, 0], [0.09, 0.08, -0.06, -1.9, 0, -0.6], [-0.09, 0.08, -0.06, -1.9, 0, 0.6]];
      this.spikes = spikes.map(([x, y, z, rx, ry, rz]) => addH(cone, x, y, z, rx, ry, rz));
    } else if (style === 'crest') {
      addH(new THREE.BoxGeometry(0.05, 0.08, 0.26), 0, 0.15, -0.01);
    } else if (style === 'long') {
      addH(new THREE.BoxGeometry(0.26, 0.3, 0.05), 0, -0.06, -0.12);
      addH(new THREE.BoxGeometry(0.05, 0.22, 0.12), 0.12, -0.04, -0.03);
      addH(new THREE.BoxGeometry(0.05, 0.22, 0.12), -0.12, -0.04, -0.03);
    } else if (style === 'swept') {
      addH(new THREE.BoxGeometry(0.22, 0.06, 0.2), 0.02, 0.13, 0.02, -0.25, 0, -0.1);
    }
  }

  /** Set the pose to blend toward. p is { joint: [x,y,z], y: offset }. */
  pose(p, speed = 14) {
    for (const k of JOINTS) { const v = p[k]; const t = this.tgt[k]; if (v) { t[0] = v[0]; t[1] = v[1]; t[2] = v[2]; } else { t[0] = t[1] = t[2] = 0; } }
    this.tgtY = p.y || 0;
    this.speed = speed;
  }

  update(dt) {
    const k = damp(this.speed, dt);
    for (const name of JOINTS) {
      const c = this.cur[name], t = this.tgt[name], g = this.j[name] || this.body;
      c[0] += (t[0] - c[0]) * k; c[1] += (t[1] - c[1]) * k; c[2] += (t[2] - c[2]) * k;
      if (name === 'body') this.body.rotation.set(c[0], c[1], c[2], 'YXZ');
      else g.rotation.set(c[0], c[1], c[2], 'YXZ');
    }
    this.curY += (this.tgtY - this.curY) * k;
    this.body.position.y = this.curY;
    if (this.tails) {
      const lean = this.cur.hipL[0] + this.cur.hipR[0];
      for (const t of this.tails) t.rotation.x = Math.min(0.9, Math.max(-0.2, -lean * 0.4 + (this.swayT || 0)));
    }
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) this.applyGlow();
    }
  }

  /** Brief white/coloured flash when hit. */
  flash(color = 0xffffff, dur = 0.1) {
    this.flashT = dur;
    for (const m of this.meshes) {
      if (!m.material.isMeshStandardMaterial) continue;
      if (!m.userData.origMat) m.userData.origMat = m.material;
      m.material = getFlashMat(color);
    }
  }
  applyGlow() {
    for (const m of this.meshes) if (m.userData.origMat) { m.material = m.userData.origMat; m.userData.origMat = null; }
  }

  /** Energy trim brightness (0..3) — transformations crank this up. */
  setGlow(v, color) {
    this.glow = v;
    for (const m of this.glowMats) { m.emissiveIntensity = v; if (color != null) m.emissive.set(color); }
  }
  setHairGlow(color, intensity, scale = 1) {
    if (!this.hairMat) return;
    this.hairMat.emissive.set(color ?? 0x000000);
    this.hairMat.emissiveIntensity = intensity;
    if (this.spikes) for (const s of this.spikes) s.scale.set(1, scale, 1);
  }

  handPos(side, out = new THREE.Vector3()) { return this['hand' + side].getWorldPosition(out); }
  footPos(side, out = new THREE.Vector3()) { return this['foot' + side].getWorldPosition(out); }

  /** Swap every material for one translucent glow (time ghosts, afterimages, split copies). */
  ghostify(color = 0x9fd8ff, opacity = 0.35) {
    const gm = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const m of this.meshes) { m.material = gm; m.castShadow = false; m.userData.origMat = null; }
    this.ghostMat = gm;
    this.glowMats = [];
    return gm;
  }

  /** Unfinished look: every surface becomes a flat wireframe (Nulls before they are rendered). */
  wireify(color = 0x9ad0ff) {
    if (this.flashT > 0) { this.flashT = 0; this.applyGlow(); }
    if (!this.wireMat) this.wireMat = new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.85 });
    for (const m of this.meshes) { if (!m.userData.solidMat) m.userData.solidMat = m.material; m.material = this.wireMat; m.castShadow = false; }
    this.wired = true;
  }
  unwire() {
    for (const m of this.meshes) if (m.userData.solidMat) { m.material = m.userData.solidMat; m.userData.solidMat = null; m.castShadow = true; }
    this.wired = false;
  }

  dispose() {
    this.root.removeFromParent();
    this.wireMat?.dispose();
    for (const m of this.meshes) m.geometry.dispose();
    for (const m of [this.accentMat, this.eyeMat, this.hairMat, this.ghostMat]) m?.dispose();
  }
}

const flashMats = new Map();
function getFlashMat(color) {
  if (!flashMats.has(color)) flashMats.set(color, new THREE.MeshBasicMaterial({ color }));
  return flashMats.get(color);
}

// ------------------------------------------------------------------ pose library
export const P = {
  idle: (t) => ({
    spine: [0.04, 0, 0], chest: [Math.sin(t * 2) * 0.03, 0, 0], neck: [-0.04, 0, 0],
    shL: [-0.25, 0, 0.18], elL: [-1.2, 0, 0], shR: [-0.35, 0, -0.18], elR: [-1.35, 0, 0],
    hipL: [-0.12, 0, 0.06], knL: [0.2, 0, 0], hipR: [0.12, 0, -0.06], knR: [0.14, 0, 0], y: -0.03 + Math.sin(t * 2) * 0.008,
  }),
  relaxed: (t) => ({
    chest: [Math.sin(t * 1.6) * 0.025, 0, 0], shL: [0.05, 0, 0.12], elL: [-0.25, 0, 0], shR: [0.05, 0, -0.12], elR: [-0.25, 0, 0],
    hipL: [0, 0, 0.04], hipR: [0, 0, -0.04],
  }),
  run: (ph, amt = 1, lean = 0.18) => {
    const s = Math.sin(ph), c = Math.cos(ph);
    return {
      body: [lean * amt, 0, 0], spine: [0.05, -s * 0.12 * amt, 0], neck: [-lean * amt * 0.8, 0, 0],
      shL: [s * 0.9 * amt, 0, 0.12], elL: [-1.3, 0, 0], shR: [-s * 0.9 * amt, 0, -0.12], elR: [-1.3, 0, 0],
      hipL: [-s * 0.95 * amt, 0, 0], knL: [Math.max(0, c) * 1.3 * amt + 0.1, 0, 0],
      hipR: [s * 0.95 * amt, 0, 0], knR: [Math.max(0, -c) * 1.3 * amt + 0.1, 0, 0],
      y: -Math.abs(c) * 0.06 * amt,
    };
  },
  dash: () => ({ body: [0.75, 0, 0], neck: [-0.6, 0, 0], shL: [1.1, 0, 0.3], elL: [-0.2, 0, 0], shR: [1.1, 0, -0.3], elR: [-0.2, 0, 0], hipL: [-0.7, 0, 0], knL: [1.3, 0, 0], hipR: [-0.1, 0, 0], knR: [1.6, 0, 0], y: -0.25 }),
  jump: () => ({ body: [0.1, 0, 0], shL: [-0.5, 0, 0.6], elL: [-1.0, 0, 0], shR: [-0.6, 0, -0.6], elR: [-1.0, 0, 0], hipL: [-1.0, 0, 0], knL: [1.5, 0, 0], hipR: [-0.3, 0, 0], knR: [0.8, 0, 0] }),
  fall: (t) => ({ body: [-0.05, 0, 0], shL: [-1.2 + Math.sin(t * 9) * 0.15, 0, 0.8], elL: [-0.5, 0, 0], shR: [-1.2 - Math.sin(t * 9) * 0.15, 0, -0.8], elR: [-0.5, 0, 0], hipL: [-0.4, 0, 0], knL: [0.7, 0, 0], hipR: [0.1, 0, 0], knR: [0.4, 0, 0] }),
  land: () => ({ body: [0.25, 0, 0], shL: [0.3, 0, 0.5], elL: [-0.6, 0, 0], shR: [0.3, 0, -0.5], elR: [-0.6, 0, 0], hipL: [-0.9, 0, 0.1], knL: [1.6, 0, 0], hipR: [-0.3, 0, -0.1], knR: [1.2, 0, 0], y: -0.32 }),
  block: () => ({ spine: [0.1, 0, 0], neck: [0.1, 0, 0], shL: [-1.35, 0, -0.35], elL: [-1.8, 0, 0], shR: [-1.35, 0, 0.35], elR: [-1.8, 0, 0], hipL: [-0.3, 0, 0.1], knL: [0.5, 0, 0], hipR: [0.25, 0, -0.1], knR: [0.4, 0, 0], y: -0.1 }),
  hit: () => ({ body: [-0.25, 0, 0], spine: [-0.2, 0, 0], neck: [-0.35, 0, 0], shL: [0.4, 0, 0.5], elL: [-0.6, 0, 0], shR: [0.4, 0, -0.5], elR: [-0.6, 0, 0], hipL: [0.2, 0, 0], knL: [0.3, 0, 0], hipR: [-0.3, 0, 0], knR: [0.4, 0, 0] }),
  down: () => ({ body: [-1.45, 0, 0], neck: [0.3, 0, 0], shL: [-2.6, 0, 0.4], elL: [-0.3, 0, 0], shR: [-2.4, 0, -0.5], elR: [-0.4, 0, 0], hipL: [-0.2, 0, 0.1], knL: [0.4, 0, 0], hipR: [0.1, 0, -0.1], knR: [0.2, 0, 0], y: -0.75 }),
  power: (t) => ({ spine: [-0.15, 0, 0], chest: [-0.2, 0, 0], neck: [-0.35, 0, 0], shL: [-0.3, 0, 1.1 + Math.sin(t * 20) * 0.04], elL: [-0.4, 0, 0], shR: [-0.3, 0, -1.1 - Math.sin(t * 20) * 0.04], elR: [-0.4, 0, 0], hipL: [-0.1, 0, 0.25], knL: [0.25, 0, 0], hipR: [0.1, 0, -0.25], knR: [0.25, 0, 0], y: -0.08 }),
  charge: (t) => ({ body: [0.15, 0, 0], spine: [0.1, 0.5, 0], shL: [-1.4, 0, 0.3], elL: [-0.6, 0, 0], shR: [0.6, 0, -0.5], elR: [-1.9, 0, 0], hipL: [-0.5, 0, 0.2], knL: [0.8, 0, 0], hipR: [0.4, 0, -0.1], knR: [0.6, 0, 0], y: -0.2 + Math.sin(t * 40) * 0.01 }),
  cast: () => ({ spine: [0, -0.4, 0], shL: [-0.2, 0, 0.3], elL: [-1.2, 0, 0], shR: [-1.5, 0, -0.1], elR: [-0.05, 0, 0], hipL: [-0.3, 0, 0.1], knL: [0.3, 0, 0], hipR: [0.3, 0, -0.1], knR: [0.2, 0, 0] }),
  aim: () => ({ spine: [0, -0.3, 0], shL: [-0.6, 0, 0.3], elL: [-1.4, 0, 0], shR: [-1.45, 0, -0.15], elR: [-0.1, 0, 0], hipL: [-0.2, 0, 0.1], hipR: [0.2, 0, -0.1], knL: [0.2, 0, 0], knR: [0.2, 0, 0] }),
  victory: (t) => ({ chest: [-0.1, 0, 0], shL: [0.1, 0, 0.2], elL: [-0.3, 0, 0], shR: [-2.8 + Math.sin(t * 3) * 0.05, 0, -0.2], elR: [-0.2, 0, 0], hipL: [0, 0, 0.12], hipR: [0, 0, -0.12] }),
  sit: (t = 0) => ({ spine: [0.12, 0, 0], neck: [0.1 + Math.sin(t * 0.8) * 0.05, 0, 0], shL: [-0.35, 0, 0.15], elL: [-0.9, 0, 0], shR: [-0.35, 0, -0.15], elR: [-0.9, 0, 0], hipL: [-1.5, 0, 0.12], knL: [1.45, 0, 0], hipR: [-1.5, 0, -0.12], knR: [1.45, 0, 0], y: -0.5 }),
  float: (t) => ({ body: [0.05, 0, 0], shL: [-0.2, 0, 0.55], elL: [-0.4, 0, 0], shR: [-0.2, 0, -0.55], elR: [-0.4, 0, 0], hipL: [-0.25, 0, 0.05], knL: [0.5 + Math.sin(t * 2) * 0.05, 0, 0], hipR: [-0.05, 0, -0.05], knR: [0.35, 0, 0] }),
};

/** Keyframed attack animations: arrays of [time01, pose]. */
export const ANIMS = {
  jab: [[0, { spine: [0, 0.3, 0], shR: [-0.8, 0, -0.2], elR: [-1.8, 0, 0], shL: [-0.4, 0, 0.2], elL: [-1.4, 0, 0], hipL: [-0.4, 0, 0], knL: [0.4, 0, 0], hipR: [0.3, 0, 0], knR: [0.3, 0, 0] }],
    [0.35, { body: [0.12, 0, 0], spine: [0, -0.45, 0], shR: [-1.6, 0, 0.05], elR: [-0.05, 0, 0], shL: [-0.5, 0, 0.3], elL: [-1.6, 0, 0], hipL: [-0.5, 0, 0], knL: [0.5, 0, 0], hipR: [0.4, 0, 0], knR: [0.2, 0, 0], y: -0.08 }],
    [1, { spine: [0, -0.2, 0], shR: [-0.6, 0, -0.2], elR: [-1.5, 0, 0], shL: [-0.4, 0, 0.2], elL: [-1.4, 0, 0], hipL: [-0.3, 0, 0], knL: [0.3, 0, 0], hipR: [0.2, 0, 0], knR: [0.2, 0, 0] }]],
  cross: [[0, { spine: [0, -0.4, 0], shL: [-0.6, 0, 0.3], elL: [-1.8, 0, 0], shR: [-0.5, 0, -0.2], elR: [-1.4, 0, 0], hipL: [-0.2, 0, 0], hipR: [0.3, 0, 0], knR: [0.4, 0, 0] }],
    [0.35, { body: [0.15, 0, 0], spine: [0, 0.55, 0], shL: [-1.65, 0, -0.05], elL: [-0.05, 0, 0], shR: [-0.4, 0, -0.3], elR: [-1.6, 0, 0], hipL: [-0.6, 0, 0], knL: [0.5, 0, 0], hipR: [0.5, 0, 0], knR: [0.3, 0, 0], y: -0.1 }],
    [1, { spine: [0, 0.2, 0], shL: [-0.5, 0, 0.2], elL: [-1.4, 0, 0], shR: [-0.4, 0, -0.2], elR: [-1.4, 0, 0], hipL: [-0.2, 0, 0], hipR: [0.2, 0, 0] }]],
  spinKick: [[0, { body: [0, 0.4, 0], shL: [-0.3, 0, 0.8], elL: [-1, 0, 0], shR: [-0.3, 0, -0.8], elR: [-1, 0, 0], hipL: [-0.2, 0, 0], knL: [0.6, 0, 0], hipR: [-0.5, 0, 0], knR: [1.2, 0, 0], y: -0.1 }],
    [0.45, { body: [-0.2, -2.6, -0.25], shL: [0, 0, 1.2], elL: [-0.4, 0, 0], shR: [0, 0, -1.2], elR: [-0.4, 0, 0], hipL: [0.1, 0, 0.1], knL: [0.3, 0, 0], hipR: [-1.5, 0, -0.9], knR: [0.05, 0, 0], y: 0.1 }],
    [1, { body: [0, -6.28, 0], shL: [-0.3, 0, 0.3], elL: [-1.2, 0, 0], shR: [-0.3, 0, -0.3], elR: [-1.2, 0, 0], hipL: [-0.2, 0, 0], knL: [0.3, 0, 0], hipR: [0.2, 0, 0], knR: [0.3, 0, 0] }]],
  palm: [[0, { body: [-0.1, 0, 0], spine: [-0.1, 0, 0], shL: [0.4, 0, 0.3], elL: [-1.6, 0, 0], shR: [0.4, 0, -0.3], elR: [-1.6, 0, 0], hipL: [-0.2, 0, 0], knL: [0.5, 0, 0], hipR: [0.3, 0, 0], knR: [0.5, 0, 0], y: -0.15 }],
    [0.4, { body: [0.25, 0, 0], shL: [-1.55, 0, -0.15], elL: [-0.05, 0, 0], shR: [-1.55, 0, 0.15], elR: [-0.05, 0, 0], hipL: [-0.8, 0, 0], knL: [0.6, 0, 0], hipR: [0.6, 0, 0], knR: [0.1, 0, 0], y: -0.18 }],
    [1, { body: [0.1, 0, 0], shL: [-0.9, 0, 0.1], elL: [-0.6, 0, 0], shR: [-0.9, 0, -0.1], elR: [-0.6, 0, 0], hipL: [-0.4, 0, 0], knL: [0.4, 0, 0], hipR: [0.3, 0, 0] }]],
  uppercut: [[0, { body: [0.3, 0, 0], spine: [0, 0.4, 0], shR: [0.6, 0, -0.3], elR: [-1.9, 0, 0], shL: [-0.6, 0, 0.3], elL: [-1.4, 0, 0], hipL: [-0.7, 0, 0], knL: [1.2, 0, 0], hipR: [0.3, 0, 0], knR: [1.1, 0, 0], y: -0.35 }],
    [0.4, { body: [-0.15, 0, 0], spine: [-0.2, -0.4, 0], shR: [-2.9, 0, 0.1], elR: [-0.4, 0, 0], shL: [-0.2, 0, 0.5], elL: [-1.2, 0, 0], hipL: [-0.2, 0, 0], knL: [0.2, 0, 0], hipR: [0.4, 0, 0], knR: [0.6, 0, 0], y: 0.15 }],
    [1, { spine: [0, -0.2, 0], shR: [-1.2, 0, -0.1], elR: [-1.2, 0, 0], shL: [-0.4, 0, 0.3], elL: [-1.3, 0, 0], hipL: [-0.2, 0, 0], knL: [0.3, 0, 0], hipR: [0.2, 0, 0], knR: [0.3, 0, 0] }]],
  heavySwing: [[0, { spine: [0, 1.0, 0], shR: [0.2, 0, -1.4], elR: [-0.6, 0, 0], shL: [-0.8, 0, 0.6], elL: [-1.2, 0, 0], hipL: [-0.5, 0, 0], knL: [0.6, 0, 0], hipR: [0.3, 0, 0], knR: [0.5, 0, 0], y: -0.2 }],
    [0.45, { body: [0.15, 0, 0], spine: [0, -1.1, 0], shR: [-1.5, 0, 0.5], elR: [-0.1, 0, 0], shL: [-0.3, 0, 0.5], elL: [-1.2, 0, 0], hipL: [-0.7, 0, 0], knL: [0.5, 0, 0], hipR: [0.5, 0, 0], knR: [0.2, 0, 0], y: -0.15 }],
    [1, { spine: [0, -0.3, 0], shR: [-0.6, 0, -0.2], elR: [-1.3, 0, 0], shL: [-0.4, 0, 0.3], elL: [-1.3, 0, 0], hipL: [-0.2, 0, 0], hipR: [0.2, 0, 0] }]],
  slam: [[0, { body: [-0.3, 0, 0], shL: [-3.0, 0, 0.3], elL: [-0.5, 0, 0], shR: [-3.0, 0, -0.3], elR: [-0.5, 0, 0], hipL: [-1.2, 0, 0], knL: [1.6, 0, 0], hipR: [-0.9, 0, 0], knR: [1.4, 0, 0] }],
    [0.5, { body: [0.5, 0, 0], shL: [-0.6, 0, 0.2], elL: [-0.2, 0, 0], shR: [-0.6, 0, -0.2], elR: [-0.2, 0, 0], hipL: [-1.0, 0, 0], knL: [1.8, 0, 0], hipR: [-0.6, 0, 0], knR: [1.6, 0, 0], y: -0.4 }],
    [1, { body: [0.3, 0, 0], shL: [0.2, 0, 0.4], elL: [-0.4, 0, 0], shR: [0.2, 0, -0.4], elR: [-0.4, 0, 0], hipL: [-0.9, 0, 0.1], knL: [1.6, 0, 0], hipR: [-0.3, 0, -0.1], knR: [1.4, 0, 0], y: -0.45 }]],
  airKickA: [[0, { body: [-0.2, 0.3, 0], hipR: [0.4, 0, 0], knR: [1.4, 0, 0], hipL: [-0.4, 0, 0], knL: [0.8, 0, 0], shL: [-0.4, 0, 0.8], shR: [-0.4, 0, -0.8], elL: [-1, 0, 0], elR: [-1, 0, 0] }],
    [0.4, { body: [-0.35, -0.6, 0], hipR: [-1.6, 0, -0.2], knR: [0.05, 0, 0], hipL: [0.3, 0, 0], knL: [0.9, 0, 0], shL: [0, 0, 1.0], shR: [0, 0, -1.0], elL: [-0.5, 0, 0], elR: [-0.5, 0, 0] }],
    [1, { body: [-0.1, 0, 0], hipR: [-0.4, 0, 0], knR: [0.9, 0, 0], hipL: [-0.4, 0, 0], knL: [0.9, 0, 0], shL: [-0.4, 0, 0.6], shR: [-0.4, 0, -0.6], elL: [-1, 0, 0], elR: [-1, 0, 0] }]],
  airKickB: [[0, { body: [-0.2, -0.3, 0], hipL: [0.4, 0, 0], knL: [1.4, 0, 0], hipR: [-0.4, 0, 0], knR: [0.8, 0, 0], shL: [-0.4, 0, 0.8], shR: [-0.4, 0, -0.8], elL: [-1, 0, 0], elR: [-1, 0, 0] }],
    [0.4, { body: [-0.35, 0.6, 0], hipL: [-1.6, 0, 0.2], knL: [0.05, 0, 0], hipR: [0.3, 0, 0], knR: [0.9, 0, 0], shL: [0, 0, 1.0], shR: [0, 0, -1.0], elL: [-0.5, 0, 0], elR: [-0.5, 0, 0] }],
    [1, { body: [-0.1, 0, 0], hipL: [-0.4, 0, 0], knL: [0.9, 0, 0], hipR: [-0.4, 0, 0], knR: [0.9, 0, 0], shL: [-0.4, 0, 0.6], shR: [-0.4, 0, -0.6], elL: [-1, 0, 0], elR: [-1, 0, 0] }]],
  airSpin: [[0, { body: [0.2, 0, 0], shL: [-0.3, 0, 1.2], shR: [-0.3, 0, -1.2], hipL: [-0.8, 0, 0], knL: [1.4, 0, 0], hipR: [-0.8, 0, 0], knR: [1.4, 0, 0] }],
    [0.5, { body: [0.2, -3.14, 0], shL: [0, 0, 1.4], shR: [0, 0, -1.4], hipL: [-0.3, 0, 0.3], knL: [0.2, 0, 0], hipR: [-1.4, 0, -0.4], knR: [0.1, 0, 0] }],
    [1, { body: [0.1, -6.28, 0], shL: [-0.4, 0, 0.6], shR: [-0.4, 0, -0.6], elL: [-1, 0, 0], elR: [-1, 0, 0], hipL: [-0.6, 0, 0], knL: [1, 0, 0], hipR: [-0.4, 0, 0], knR: [0.8, 0, 0] }]],
  blast: [[0, { spine: [0, 0.5, 0], shR: [0.4, 0, -0.4], elR: [-1.9, 0, 0], shL: [-0.5, 0, 0.3], elL: [-1.2, 0, 0], hipL: [-0.4, 0, 0], knL: [0.5, 0, 0], hipR: [0.4, 0, 0], knR: [0.4, 0, 0], y: -0.12 }],
    [0.35, { body: [0.1, 0, 0], spine: [0, -0.35, 0], shR: [-1.55, 0, 0.1], elR: [0, 0, 0], shL: [-1.2, 0, -0.3], elL: [-0.5, 0, 0], hipL: [-0.6, 0, 0], knL: [0.5, 0, 0], hipR: [0.5, 0, 0], knR: [0.2, 0, 0], y: -0.15 }],
    [1, { spine: [0, -0.1, 0], shR: [-0.6, 0, -0.2], elR: [-1.3, 0, 0], shL: [-0.4, 0, 0.2], elL: [-1.3, 0, 0], hipL: [-0.2, 0, 0], hipR: [0.2, 0, 0] }]],
  claw: [[0, { body: [-0.1, 0, 0], shR: [-2.6, 0, -0.4], elR: [-0.5, 0, 0], shL: [-0.4, 0, 0.4], elL: [-1, 0, 0], hipL: [-0.3, 0, 0], knL: [0.4, 0, 0], y: -0.05 }],
    [0.45, { body: [0.45, 0, 0], shR: [-0.6, 0, 0.3], elR: [-0.2, 0, 0], shL: [0.2, 0, 0.3], elL: [-0.8, 0, 0], hipL: [-0.9, 0, 0], knL: [0.8, 0, 0], hipR: [0.5, 0, 0], y: -0.2 }],
    [1, { body: [0.1, 0, 0], shR: [-0.3, 0, -0.2], elR: [-1, 0, 0], shL: [-0.3, 0, 0.2], elL: [-1, 0, 0] }]],
  smash: [[0, { body: [-0.2, 0, 0], shL: [-2.9, 0, 0.2], elL: [-0.4, 0, 0], shR: [-2.9, 0, -0.2], elR: [-0.4, 0, 0], hipL: [-0.3, 0, 0.2], hipR: [0.2, 0, -0.2], y: 0.05 }],
    [0.5, { body: [0.6, 0, 0], shL: [-0.5, 0, 0.1], elL: [-0.1, 0, 0], shR: [-0.5, 0, -0.1], elR: [-0.1, 0, 0], hipL: [-0.9, 0, 0.2], knL: [1.0, 0, 0], hipR: [0.4, 0, -0.2], knR: [0.6, 0, 0], y: -0.35 }],
    [1, { body: [0.4, 0, 0], shL: [-0.4, 0, 0.2], shR: [-0.4, 0, -0.2], elL: [-0.3, 0, 0], elR: [-0.3, 0, 0], hipL: [-0.7, 0, 0.2], knL: [0.9, 0, 0], hipR: [0.3, 0, -0.2], knR: [0.5, 0, 0], y: -0.3 }]],
};

/** Sample a keyframed animation at t ∈ [0,1]. */
export function sampleAnim(frames, t) {
  let a = frames[0], b = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) if (t >= frames[i][0] && t <= frames[i + 1][0]) { a = frames[i]; b = frames[i + 1]; break; }
  const k = a === b ? 0 : (t - a[0]) / (b[0] - a[0]);
  const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  const out = {};
  for (const key of JOINTS) {
    const va = a[1][key], vb = b[1][key];
    if (!va && !vb) continue;
    const A = va || [0, 0, 0], B = vb || [0, 0, 0];
    out[key] = [lerp(A[0], B[0], e), lerp(A[1], B[1], e), lerp(A[2], B[2], e)];
  }
  out.y = lerp(a[1].y || 0, b[1].y || 0, e);
  return out;
}

export const CHARACTER_LOOKS = {
  colton: { skin: 0xd2a07c, hair: 0x3b2416, hairStyle: 'spiky', top: 0x18233d, shirt: 0x0e0f14, openJacket: true, pants: 0x262a33, shoes: 0xf0f0f0, accent: 0x3fa0ff, eye: 0x8fd0ff, hood: true },
  isaiah: { skin: 0x9a6a4a, hair: 0x15100c, hairStyle: 'short', top: 0x3a3d45, shirt: 0x24262c, pants: 0x1e2027, shoes: 0x2b2b2b, accent: 0xffa23a, eye: 0xffc27a, build: { shoulders: 1.08 } },
  glitchling: { skin: 0x1a1424, headShape: 'tri', top: 0x161220, pants: 0x120f1a, shoes: 0x0a0a0f, accent: 0xb04cff, eye: 0xff4fd8, gloves: 0x1a1424, build: { limbs: 0.9, torso: 0.92 } },
  brute: { skin: 0x1a1424, headShape: 'tri', top: 0x1d1628, pants: 0x150f1e, shoes: 0x0a0a0f, accent: 0xff3a6a, eye: 0xff3a6a, gloves: 0x241a30, shards: true, scale: 1.7, build: { shoulders: 1.3, torso: 1.25, limbs: 1.3 } },
  ezra: { skin: 0xc9a58a, hair: 0xd8dbe6, hairStyle: 'swept', top: 0x1a1020, shirt: 0x0c0a10, coat: 0x2a1438, pants: 0x14101a, shoes: 0x0c0c0c, accent: 0xc040ff, eye: 0xff3a8a, mask: true, scale: 1.28, gloves: 0x1a1020 },
  // Chapter 2 — original procedural designs for this non-canon continuity
  zander: { skin: 0xc8946e, hair: 0x5a3a1e, hairStyle: 'crest', top: 0x6a2420, shirt: 0x1a1a1a, pants: 0x2a2a30, shoes: 0x1a1a1a, accent: 0xff7a3a, eye: 0xffb07a, gloves: 0x2a1a14, scale: 1.08, build: { shoulders: 1.22, torso: 1.1, limbs: 1.1 } },
  echoZander: { skin: 0x8a6a5a, hair: 0x1a0c08, hairStyle: 'crest', top: 0x2a0c0c, shirt: 0x0c0808, pants: 0x140c10, shoes: 0x0a0a0a, accent: 0xff5a2a, eye: 0xff5a2a, gloves: 0x1a0a0a, shards: true, scale: 1.18, build: { shoulders: 1.3, torso: 1.15, limbs: 1.15 } },
  gabe: { skin: 0xe0b090, hair: 0x2a1a10, hairStyle: 'swept', top: 0x1f4a2e, shirt: 0x0e1a12, pants: 0x22262c, shoes: 0xe8e8e8, accent: 0x4cff8a, eye: 0x9affc0, build: { limbs: 0.98, torso: 0.94 } },
  echoGabe: { skin: 0x8a7a6a, hair: 0x0a0806, hairStyle: 'swept', top: 0x0c2014, shirt: 0x060c08, pants: 0x0e1014, shoes: 0x1a1a1a, accent: 0x2aff7a, eye: 0x6affa8, shards: true, hood: true, build: { limbs: 1.0, torso: 0.92 } },
  mason: { skin: 0xb07a55, hair: 0x141414, hairStyle: 'short', top: 0x2a2d4a, shirt: 0x14161e, pants: 0x1c1e26, shoes: 0x2a2a2a, accent: 0xffd24c, eye: 0xffe39a, gloves: 0x1c1c22, scale: 1.12, build: { shoulders: 1.28, torso: 1.18, limbs: 1.12 } },
  echoMason: { skin: 0x6a5a4e, hair: 0x080808, hairStyle: 'short', top: 0x14141e, shirt: 0x0a0a0e, coat: 0x1e1a10, pants: 0x0e0e12, shoes: 0x0a0a0a, accent: 0xffb81a, eye: 0xffc84a, gloves: 0x14120a, shards: true, scale: 1.24, build: { shoulders: 1.36, torso: 1.22, limbs: 1.15 } },
  raylee: { skin: 0xe6bfa0, hair: 0xe8dcc8, hairStyle: 'long', top: 0xe8e8f4, shirt: 0xc8c8dc, coat: 0xd8d8ec, pants: 0x3a3a4a, shoes: 0xe0e0e0, accent: 0xfff0a0, eye: 0xfff0a0, build: { shoulders: 0.92, torso: 0.95 } },
  darkRaylee: { skin: 0xd8b49a, hair: 0x140c1c, hairStyle: 'long', top: 0x0e0a14, shirt: 0x060408, coat: 0x1a1024, pants: 0x0a080e, shoes: 0x0a0a0a, accent: 0xfff0a0, eye: 0xfff0a0, gloves: 0x0e0a14, scale: 1.12, build: { shoulders: 0.95, torso: 0.95 } },
  // Chapter 3 — corrupted versions of Colton from destroyed timelines (original designs)
  hollowColton: { skin: 0xb4b4ba, hair: 0x8e8e96, hairStyle: 'spiky', top: 0xc2c2cc, shirt: 0x86868e, openJacket: true, pants: 0x66666e, shoes: 0xd0d0d0, accent: 0xe8ecff, eye: 0xffffff, hood: true },
  burnoutColton: { skin: 0x8a5a44, hair: 0x2a0c04, hairStyle: 'spiky', top: 0x2a0a06, shirt: 0x120604, openJacket: true, pants: 0x1a0c08, shoes: 0x3a1a0a, accent: 0xff6a1a, eye: 0xffb040, hood: true, shards: true, build: { shoulders: 1.06 } },
  riftColton: { skin: 0x9a8aa8, hair: 0x2a0e3a, hairStyle: 'spiky', top: 0x1a0e2a, shirt: 0x0c0614, openJacket: true, pants: 0x140c1e, shoes: 0x2a1a3a, accent: 0xc84cff, eye: 0xff4fd8, hood: true, build: { limbs: 1.02, torso: 0.96 } },
  zeroColton: { skin: 0x5a4e62, hair: 0x0a0a0e, hairStyle: 'spiky', top: 0x0a0a10, shirt: 0x05050a, coat: 0x14101c, pants: 0x0a0a0e, shoes: 0x1a1a1e, accent: 0xa040ff, eye: 0xff2a6a, gloves: 0x0a0a10, shards: true, scale: 1.14, build: { shoulders: 1.12, torso: 1.04, limbs: 1.04 } },
  wraith: { skin: 0x2a3a4a, headShape: 'tri', top: 0x18222e, pants: 0x101820, shoes: 0x0a0e12, accent: 0x6ad8ff, eye: 0xbff4ff, gloves: 0x1a2632, build: { limbs: 1.06, torso: 0.86 } },
  // Chapter 4: friends from deleted timelines (original stylised figures), the Forgotten Dimension's enemies and its king
  spencer: { skin: 0xc89a7a, hair: 0x4a2e1a, hairStyle: 'swept', top: 0x2a3a48, shirt: 0x14181e, openJacket: true, pants: 0x262a30, shoes: 0xd8d8d8, accent: 0x3affd8, eye: 0x9affee, gloves: 0x1a2028, visor: 0x3affd8 },
  paisley: { skin: 0xe0b498, hair: 0x5a2e1c, hairStyle: 'long', top: 0x3a2448, shirt: 0x1e1226, pants: 0x241a2e, shoes: 0x2a1a30, accent: 0xff7ad8, eye: 0xffb0f0, build: { shoulders: 0.92, torso: 0.94 } },
  boadie: { skin: 0xa8785a, hair: 0x1a120c, hairStyle: 'short', top: 0x2e4a32, shirt: 0x182418, pants: 0x22262a, shoes: 0x2a2a2a, accent: 0x7affa0, eye: 0xb0ffc8, gloves: 0x24302a, scale: 1.08, build: { shoulders: 1.25, torso: 1.15, limbs: 1.08 } },
  jluws: { skin: 0xd0a080, hair: 0x2a1e3a, hairStyle: 'crest', top: 0x1a1e3a, shirt: 0x0e1020, openJacket: true, pants: 0x1a1a26, shoes: 0x3a3a5a, accent: 0x6a8cff, eye: 0xa0c0ff },
  chaos: { skin: 0xc49070, hair: 0x8a1a3a, hairStyle: 'swept', top: 0x2a1018, shirt: 0x120608, pants: 0x1a1014, shoes: 0x1a1a1a, accent: 0xff4a6a, eye: 0xffa07a, hood: true },
  nullForm: { skin: 0xd8dce4, headShape: 'tri', top: 0xc8ccd4, pants: 0xb8bcc4, shoes: 0xa8acb4, accent: 0x4a8cff, eye: 0x2a5aff, gloves: 0xc8ccd4, build: { limbs: 0.96, torso: 0.9 } },
  sandSoldier: { skin: 0x9a7a4a, headShape: 'tri', top: 0x6a5230, pants: 0x4a3a22, shoes: 0x3a2a1a, accent: 0xffb040, eye: 0xffd080, gloves: 0x5a4020, shards: true, build: { shoulders: 1.12, torso: 1.04 } },
  sandKing: { skin: 0x8a6a4a, hair: 0xd8b878, hairStyle: 'long', top: 0x6a4a24, shirt: 0x3a2a14, coat: 0xb08a4a, pants: 0x4a3a22, shoes: 0x3a2a1a, accent: 0xffc040, eye: 0xffe080, gloves: 0x5a4020, crown: 0xffc040, scale: 1.5, build: { shoulders: 1.3, torso: 1.15, limbs: 1.1 } },
  // Chapter 5 (original stylised figures for this alternate timeline)
  brady: { skin: 0xd8a482, hair: 0x6a4626, hairStyle: 'swept', top: 0x55603a, shirt: 0x2a2a24, openJacket: true, pants: 0x3e3a2c, shoes: 0x5a4632, accent: 0xffd070, eye: 0xfff0c0, gloves: 0x3a3a30 },
  corruptedBrady: { skin: 0xa8806e, hair: 0x2a1610, hairStyle: 'swept', top: 0x2e1614, shirt: 0x120808, openJacket: true, pants: 0x1c1210, shoes: 0x2a1a14, accent: 0xff3a2a, eye: 0xff5a3a, gloves: 0x2a1010, shards: true, scale: 1.2, build: { shoulders: 1.14, torso: 1.04, limbs: 1.04 } },
  guardian: { skin: 0x9a8a72, headShape: 'tri', hairStyle: 'none', top: 0x8a7a62, pants: 0x766a54, shoes: 0x665a46, accent: 0xff9a3a, eye: 0xffc060, gloves: 0x8a7a62, crown: 0xb89a6a, scale: 1.45, build: { shoulders: 1.32, torso: 1.2, limbs: 1.18 } },
  // Chapter 6 (original stylised figures and creatures for this alternate timeline)
  gavin: { skin: 0xc89470, hair: 0x3a2414, hairStyle: 'crest', top: 0x4a2a6a, shirt: 0x14101a, openJacket: true, pants: 0x2a2a34, shoes: 0xff7a3a, accent: 0x9aff3a, eye: 0xc8ff8a, hood: true, gloves: 0x2a1e34 },
  sporeling: { skin: 0x7a8a5a, headShape: 'round', hairStyle: 'none', top: 0x4a5a34, pants: 0x3a4628, shoes: 0x2a301e, accent: 0x9aff6a, eye: 0xd8ff9a, gloves: 0x5a6a40, mushroom: 0xb84a3a, mushroomGlow: 0x6a1a10, mushroomR: 0.3, scale: 0.8, build: { limbs: 0.86, torso: 0.9 } },
  capKnight: { skin: 0x5a4a3a, hairStyle: 'none', top: 0x3a2e22, pants: 0x2e241a, shoes: 0x1e1810, accent: 0x6affc8, eye: 0xa0ffe0, gloves: 0x3a2e22, mushroom: 0x6a5a8a, mushroomGlow: 0x2a1a4a, mushroomR: 0.34, shards: true, scale: 1.3, build: { shoulders: 1.28, torso: 1.16, limbs: 1.12 } },
  fungusQueen: { skin: 0xc8b8a0, hair: 0x3a6a3a, hairStyle: 'long', top: 0x2a4a2e, shirt: 0x14261a, coat: 0x5a8a4a, pants: 0x1e3020, shoes: 0x1a2a1a, accent: 0xb8ff6a, eye: 0xe8ff9a, gloves: 0x3a5a3a, mushroom: 0xd85aa0, mushroomGlow: 0x8a1a5a, mushroomR: 0.42, scale: 1.55, build: { shoulders: 1.1, torso: 1.08, limbs: 1.12 } },
  // Chapter 7 (the Animated Shorts Universe)
  windupBot: { skin: 0xb8c4d0, headShape: 'box', hairStyle: 'none', top: 0xd84a3a, shirt: 0xf0d050, pants: 0x3a5aa8, shoes: 0x2a2a2a, accent: 0xffd040, eye: 0xfff8c0, gloves: 0xf0f0f0, windKey: true, scale: 1.1, build: { shoulders: 1.2, torso: 1.1, limbs: 0.9 } },
  gavinFake: { skin: 0xe8a878, hair: 0x5a3018, hairStyle: 'crest', top: 0x8a3aff, shirt: 0xfff0f8, openJacket: true, pants: 0x3a3a8a, shoes: 0xff3a3a, accent: 0xff5ad8, eye: 0xffffff, hood: true, gloves: 0xffffff, boxHat: 0xff5ad8, scale: 1.25 },
  gavinUnboxed: { skin: 0xb88a68, hair: 0x1a0e08, hairStyle: 'crest', top: 0x2a1240, shirt: 0x0a0610, openJacket: true, pants: 0x1a1824, shoes: 0xff5a1a, accent: 0xc84cff, eye: 0xff4fd8, hood: true, gloves: 0x1a1024, shards: true, boxHat: 0x9aff3a, scale: 1.25 },
  omniColton: { skin: 0xe8d8c8, hair: 0xf4f6ff, hairStyle: 'spiky', top: 0xf0f2fa, shirt: 0xc8ccdc, coat: 0xe4e8f4, pants: 0xd4d8e4, shoes: 0xffffff, accent: 0xffffff, eye: 0xffffff, gloves: 0xf0f2fa, hood: true, scale: 1.18, build: { shoulders: 1.1, torso: 1.02, limbs: 1.04 } },
  respawner: { skin: 0x163060, headShape: 'tri', hairStyle: 'none', top: 0x10224a, pants: 0x0c1a3a, shoes: 0x08122a, accent: 0x38b6ff, eye: 0xbfe8ff, gloves: 0x1a3a70, build: { limbs: 0.96, torso: 0.92 } },
  // Chapter 9 (the Convergence) — original alternate-timeline soldiers for this non-canon continuity
  warVariant: { skin: 0xb88a6a, hair: 0x1a1410, hairStyle: 'spiky', top: 0x3a3e44, shirt: 0x1a1c20, openJacket: true, pants: 0x2a2c30, shoes: 0x1a1a1a, accent: 0xff5a2a, eye: 0xffb080, gloves: 0x24262a, hood: true, visor: 0xff5a2a, build: { shoulders: 1.06 } },
  warCaptain: { skin: 0xa87a5a, hair: 0x0e0a08, hairStyle: 'spiky', top: 0x2a2e34, shirt: 0x14161a, coat: 0x3a2a22, pants: 0x1e2024, shoes: 0x141414, accent: 0xff5a2a, eye: 0xffd0a0, gloves: 0x1a1c20, hood: true, visor: 0xffa040, shards: true, scale: 1.32, build: { shoulders: 1.24, torso: 1.12, limbs: 1.1 } },
  variantPrime: { skin: 0xc8a080, hair: 0xf0e6d8, hairStyle: 'spiky', top: 0x1a1a22, shirt: 0x0c0c10, coat: 0x2a2632, pants: 0x18181e, shoes: 0xf0e6d8, accent: 0xffd98a, eye: 0xffffff, gloves: 0x101014, hood: true, visor: 0xffd98a, scale: 1.3, build: { shoulders: 1.16, torso: 1.06, limbs: 1.06 } },
  // Chapter 10 (original designs): the Forgotten Player before and after the face loads, and the Lost Save's enemies
  forgottenPlayer: { skin: 0xe2e4ea, hairStyle: 'none', top: 0xeef0f6, shirt: 0xc8ccd6, coat: 0xf4f6fa, pants: 0xb8bcc6, shoes: 0xe8e8ec, accent: 0x5affd8, eye: 0xe2e4ea, gloves: 0xeef0f6, hood: true, scale: 1.06 },
  wren: { skin: 0xd8ac8c, hair: 0x7a3e22, hairStyle: 'swept', top: 0x1e5a5a, shirt: 0x14181c, openJacket: true, pants: 0x2a2a34, shoes: 0xf0f0f0, accent: 0x5affd8, eye: 0x9affe8, hood: true },
  eraser: { skin: 0xf4f0ea, headShape: 'tri', hairStyle: 'none', top: 0xfaf8f4, shirt: 0xe8e4de, pants: 0xe0dcd4, shoes: 0xcfcac2, accent: 0xff7a9a, eye: 0xff4a6a, gloves: 0xff9ab0, build: { limbs: 1.1, torso: 0.88 } },
  attractGhost: { skin: 0x7affd8, hair: 0x2a8a7a, hairStyle: 'spiky', top: 0x2a6a8a, shirt: 0x14303a, openJacket: true, pants: 0x1e3a4a, shoes: 0xe0fff8, accent: 0xffe04a, eye: 0xffffff, hood: true },
  faceless: { skin: 0xdcdce2, hairStyle: 'none', top: 0xe4e4ea, shirt: 0xd0d0d8, pants: 0xc4c4cc, shoes: 0xd0d0d0, accent: 0xffffff, eye: 0xdcdce2 },
  hollowCitizen: { skin: 0xbcbcc0, hair: 0xa0a0a6, hairStyle: 'short', top: 0xc4c4c8, shirt: 0xb0b0b4, pants: 0x9a9aa0, shoes: 0xaaaaaa, accent: 0xdddddd, eye: 0xeeeeee },
  // Chapter 11 (original designs): the Limit and the Ascent's Hollow Crowns
  limit: { skin: 0xf2ead8, headShape: 'tri', hairStyle: 'none', top: 0xf6f0e0, shirt: 0xe8dcc0, coat: 0xfaf4e4, pants: 0xe2d6bc, shoes: 0xffd98a, accent: 0xffd98a, eye: 0xffffff, gloves: 0xffd98a, crown: 0xffd98a, scale: 1.55, build: { shoulders: 1.2, torso: 1.1, limbs: 1.14 } },
  hollowCrown: { skin: 0xd8dcea, headShape: 'round', hairStyle: 'none', top: 0xc8cce0, shirt: 0xb8bcd0, coat: 0xd0d4e6, pants: 0xb0b4c8, shoes: 0xc8ccd8, accent: 0xffd98a, eye: 0xffffff, gloves: 0xd8dcea, build: { shoulders: 1.08, limbs: 1.04 } },
  // Chapter 12 (original designs): the Collapse and the Collapsed
  collapse: { skin: 0x0b0b14, headShape: 'round', hairStyle: 'none', top: 0x101018, shirt: 0x05050a, coat: 0x14141e, pants: 0x0c0c14, shoes: 0xf4f6ff, accent: 0xf4f6ff, eye: 0xffffff, gloves: 0xf4f6ff, hood: true, shards: true, scale: 1.6, build: { shoulders: 1.22, torso: 1.1, limbs: 1.16 } },
  collapsed: { skin: 0x2a2a3a, headShape: 'tri', hairStyle: 'none', top: 0xe8eaf4, shirt: 0x0b0b14, openJacket: true, pants: 0x14141e, shoes: 0xe8eaf4, accent: 0xf4f6ff, eye: 0xffffff, gloves: 0x0b0b14, shards: true, scale: 1.12, build: { shoulders: 1.14, limbs: 1.06 } },
  bryar: { skin: 0xd8a888, hair: 0x7a4a22, hairStyle: 'short', top: 0x4a4232, openJacket: true, shirt: 0x26282c, pants: 0x34343a, shoes: 0x3a2a1a, accent: 0x5affc8, eye: 0x9ae8ff, gloves: 0x2e2e30, build: { shoulders: 1.02 } },
};
