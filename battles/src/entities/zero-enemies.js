import * as THREE from 'three';
import { Actor } from './actor.js';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';
import { blast } from '../combat/combat.js';
import { rand, pick } from '../core/util.js';

/**
 * Chapter 12 enemies (the Zero Point). Original designs for this non-canon
 * continuity.
 *  - Singularity: a small floating piece of ZERO — an ink-black sphere in white
 *    rings. Every few seconds it PULLS: heroes within 10 m are dragged toward
 *    it for 2.4 s, then it bursts. Stagger it (or kill it) to break the pull.
 *  - The Collapsed: two worlds folded into one body, half one colour and half
 *    another. When it falls it SPLITS into the two enemies it was made of.
 *  - Rift Heart: the knot of white light holding a rift open. It is shielded
 *    while the wave that came through its rift still stands; break it and the
 *    rift closes.
 */
const INK = 0x07070e, WHITE = 0xf4f6ff, PALE = 0xc8d0ea;

Object.assign(ENEMY_TYPES, {
  singularity: { name: 'Singularity', hp: 230, speed: 5.0, poise: 70, xp: 46, flying: true, hover: 2.0, attack: { range: 20, windup: 0.8, dmg: 12, cd: [2.0, 3.0], color: WHITE, boltSpeed: 20 } },
  collapsed: { name: 'The Collapsed', hp: 320, speed: 5.4, poise: 66, armor: 8, xp: 50, look: 'collapsed', attack: { anim: 'heavySwing', range: 2.6, windup: 0.5, dur: 0.9, dmg: 18, knock: 5, cd: [1.1, 2.0] } },
});

/** What each Collapsed is folded from (it splits into two of these). */
const PARTS = [['glitchling', 'wraith'], ['sandsoldier', 'glitchling'], ['sporeling', 'wraith'], ['windupBot', 'glitchling'], ['respawner', 'sandsoldier'], ['eraser', 'sporeling']];
const PART_COLOR = { glitchling: 0xb04cff, wraith: 0x6ad8ff, sandsoldier: 0xe0b060, sporeling: 0x9aff6a, windupBot: 0xffd040, respawner: 0x38b6ff, eraser: 0xff7a9a };

/** The Singularity's body: a black sphere with white rings. Same small interface as Rig. */
class SingularityModel {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.coreMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.2, metalness: 0.2, emissive: 0x000000 });
    this.rimMat = new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.55, side: THREE.BackSide, depthWrite: false });
    this.ringMat = new THREE.MeshStandardMaterial({ color: WHITE, emissive: WHITE, emissiveIntensity: 0.8, roughness: 0.4 });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), this.coreMat);
    const rim = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), this.rimMat);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.035, 4, 32), this.ringMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.025, 4, 32), this.ringMat);
    r1.rotation.x = Math.PI / 2.4; r2.rotation.y = Math.PI / 2.2;
    this.body.add(core, rim, r1, r2);
    this.r1 = r1; this.r2 = r2; this.core = core; this.rim = rim;
    this.meshes = [core, rim, r1, r2];
    core.castShadow = true;
    this.flashT = 0;
  }
  pose() {}
  update(dt) {
    this.r1.rotation.z += dt * 2.2;
    this.r2.rotation.x += dt * 1.6;
    this.body.position.y = Math.sin(performance.now() * 0.002) * 0.14;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.coreMat.emissive.set(0x000000); }
  }
  flash(color = 0xffffff, dur = 0.08) { this.flashT = dur; this.coreMat.emissive.set(color); }
  setGlow(v) { this.ringMat.emissiveIntensity = 0.8 + v * 0.5; this.rimMat.opacity = Math.min(1, 0.55 + v * 0.1); }
  handPos(side, out = new THREE.Vector3()) { return this.core.getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); for (const m of this.meshes) m.geometry.dispose(); this.coreMat.dispose(); this.rimMat.dispose(); this.ringMat.dispose(); }
}

// ------------------------------------------------------------------ Singularity
export class Singularity extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'singularity', opts);
    this.isSingularity = true;
    this.rig.dispose();
    this.rig = new SingularityModel();
    game.scene.add(this.rig.root);
    this.pullCd = rand(3, 5);
    this.pull = null;
    this.pullR = 10;
    const m = new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(this.pullR - 0.2, this.pullR, 48), m);
    this.ring.rotation.x = -Math.PI / 2;
    game.scene.add(this.ring);
  }
  startPull() {
    const g = this.game;
    this.pull = { t: 0, dur: 2.4 };
    this.attack = null; this.releaseToken();
    g.audio.play('charge', { at: this.pos, pitch: 0.45, vol: 0.6 });
    if (!g._pullTip) { g._pullTip = true; g.ui.hint('A Singularity PULLS everything near it, then bursts. Stagger it with a heavy hit — or get out of the white ring.', 9); }
    g.events.emit('singularityPull', this);
  }
  breakPull(quiet = false) {
    const g = this.game;
    if (!this.pull) return;
    this.pull = null;
    this.pullCd = rand(6, 8);
    this.ring.material.opacity = 0;
    if (quiet) return;
    g.popup('PULL BROKEN', 'perfect');
    g.profile.stat('pullsBroken');
    g.events.emit('pullBroken', this);
  }
  update(dt) {
    const g = this.game;
    if (this.alive && !this.spawnT) {
      if (this.pull && (['hitstun', 'launched', 'down'].includes(this.state) || this.erasedUntil > g.time)) this.breakPull();
      if (this.pull) {
        const P = this.pull;
        P.t += dt;
        this.vel.multiplyScalar(Math.exp(-8 * dt));
        this.cd = Math.max(this.cd, 0.4);
        const gy = g.col.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.5, 0.4, 20);
        this.ring.position.set(this.pos.x, gy + 0.1, this.pos.z);
        this.ring.material.opacity = 0.25 + 0.35 * (P.t / P.dur);
        this.ring.scale.setScalar(1 - 0.3 * (P.t / P.dur));
        this.rig.setGlow(1 + 3 * (P.t / P.dur));
        for (const h of [g.player, g.companion]) {
          if (!h?.alive || h.downed || h.untargetable) continue;
          const dx = this.pos.x - h.pos.x, dz = this.pos.z - h.pos.z, d = Math.hypot(dx, dz) || 1;
          if (d > this.pullR || d < 1.2 || Math.abs(h.pos.y - gy) > 4) continue;
          const k = 3.2 + 3 * (1 - d / this.pullR);
          h.pos.x += (dx / d) * k * dt; h.pos.z += (dz / d) * k * dt;
        }
        if (Math.random() < 0.5) g.fx.burst(this.ring.position.clone().add(new THREE.Vector3(rand(-6, 6), 0.4, rand(-6, 6))), 1, WHITE, { speed: 1, size: 0.25, tri: true });
        if (P.t >= P.dur) {
          this.pull = null;
          this.pullCd = rand(7, 9);
          this.ring.material.opacity = 0;
          const c = new THREE.Vector3(this.pos.x, gy + 1, this.pos.z);
          blast(g, this, 'enemy', c, 3.6, { dmg: 24, knock: 9, launch: 4, poise: 60, type: 'energy' });
          g.fx.flash(c, WHITE, 0.6, 4, 0.4);
          g.fx.ring(c.clone().setY(gy + 0.15), WHITE, 0.4, 4.2, 0.5);
          g.audio.play('explosion', { at: c, size: 0.6, vol: 0.6 });
          g.events.emit('singularityBurst', this);
        }
        this.tickCommon(dt);
        this.physics(dt);
        this.finish(dt);
        return;
      }
      this.pullCd -= dt;
      const t = this.target;
      if (this.pullCd <= 0 && t && !this.attack && this.state === 'idle' && Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < 9) this.startPull();
    }
    super.update(dt);
  }
  die(hit) {
    const g = this.game;
    if (this.pull) this.breakPull(true);
    super.die(hit);
    this.ring.material.opacity = 0;
    g.fx.burst(this.center, 30, WHITE, { speed: 8, size: 0.35, tri: true });
    if (this.team === 'enemy') { g.profile.stat('singularitiesDown'); g.events.emit('singularityDown', this); }
  }
  dispose() { this.ring.removeFromParent(); this.ring.geometry.dispose(); this.ring.material.dispose(); super.dispose?.(); }
}

// ------------------------------------------------------------------ The Collapsed
export class Collapsed extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'collapsed', opts);
    this.parts = opts.parts || pick(PARTS);
    // half one world, half the other: tint the two sides
    const [a, b] = this.parts.map((p) => PART_COLOR[p] || PALE);
    this.rig.setGlow?.(1.2, a);
    this.seam = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 1.9), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.9, depthWrite: false }));
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 4, 20), new THREE.MeshBasicMaterial({ color: b }));
    this.halo.rotation.x = Math.PI / 2;
    game.scene.add(this.seam, this.halo);
  }
  update(dt) {
    const g = this.game;
    if (this.alive) {
      this.seam.position.set(this.pos.x, this.pos.y + 1, this.pos.z);
      this.seam.rotation.y = this.yaw;
      this.seam.material.opacity = 0.6 + 0.3 * Math.sin(g.time * 6 + this.id);
      this.halo.position.set(this.pos.x, this.pos.y + this.height + 0.15, this.pos.z);
      this.halo.rotation.z += dt * 2;
    }
    super.update(dt);
  }
  die(hit) {
    super.die(hit);
    const g = this.game;
    this.seam.visible = false; this.halo.visible = false;
    if (this.team !== 'enemy' || this.noSplit) return;
    // it comes apart into what it was made of
    g.fx.flash(this.center, WHITE, 0.5, 3, 0.4);
    g.audio.play('glitch', { at: this.pos, pitch: 0.6 });
    const zp = g.zeropoint;
    for (const [k, type] of this.parts.entries()) {
      const p = this.pos.clone().add(new THREE.Vector3(k ? 1.4 : -1.4, 0, rand(-0.6, 0.6)));
      if (zp?.inside && !zp.onCore(p) && zp.islandAt(p) < 0) p.copy(this.pos);
      const e = g.spawnEnemy(type, p, { fromRift: true, encounter: this.encounter, hpMul: 0.7 });
      e.riftIdx = this.riftIdx; e.summonedBy = this.summonedBy; e.faction = this.faction;
    }
    g.refreshActorList?.();
    g.popup('THE COLLAPSED SPLITS IN TWO', 'warn');
    if (!g._splitTip) { g._splitTip = true; g.ui.hint('The Collapsed are two worlds folded into one body. When one falls, both halves get back up.', 8); }
    g.profile.stat('collapsedSplit');
    g.events.emit('collapsedSplit', this);
  }
  dispose() { for (const m of [this.seam, this.halo]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } super.dispose?.(); }
}

Object.assign(ENEMY_CLASSES, { singularity: Singularity, collapsed: Collapsed });

// ------------------------------------------------------------------ Rift Heart
export class RiftHeart extends Actor {
  constructor(game, pos, { idx = 0, color = WHITE, hp = 520 } = {}) {
    super(game, { team: 'enemy', name: 'Rift Heart', hp, radius: 1.0, height: 3.2, poise: 9999 });
    this.isHeart = true;
    this.idx = idx;
    this.color = color;
    this.pos.copy(pos);
    const root = new THREE.Group();
    this.mat = new THREE.MeshStandardMaterial({ color: WHITE, emissive: color, emissiveIntensity: 1.2, roughness: 0.25, flatShading: true });
    const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.55, 0.16, 64, 8, 2, 3), this.mat);
    knot.position.y = 2;
    this.shieldMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
    const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), this.shieldMat);
    shield.position.y = 2;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x2a2a3a, flatShading: true }));
    base.position.y = 0.15;
    root.add(knot, shield, base);
    this.knot = knot; this.shield = shield;
    this.rig = { root, flash: () => { this.mat.emissive.set(0xffffff); setTimeout(() => this.mat.emissive.set(this.color), 70); }, pose() {}, update() {}, dispose: () => { root.removeFromParent(); for (const m of [knot, shield, base]) m.geometry.dispose(); } };
    game.scene.add(root);
    this.syncRig();
  }
  /** Shielded while anything that came through its rift still stands. */
  get shielded() { return this.game.actors.some((a) => a.alive && a.team === 'enemy' && a.riftIdx === this.idx && !a.isHeart); }
  react() {}
  receive(hit) {
    const g = this.game;
    if (!this.alive || hit.attacker?.team !== 'hero') return 'immune';
    if (this.shielded) {
      if ((this._shT || 0) < g.time) { this._shT = g.time + 1.6; g.popup('SHIELDED — clear what came through the rift first', 'warn'); }
      g.fx.burst(this.center, 4, this.color, { speed: 3, size: 0.25 });
      return 'immune';
    }
    return super.receive(hit);
  }
  die() {
    const g = this.game;
    this.alive = false; this.removeMe = true;
    g.fx.burst(this.center, 70, WHITE, { speed: 12, size: 0.5, tri: true });
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), this.color, 0.5, 10, 0.7);
    g.audio.play('explosion', { at: this.pos, size: 0.9, vol: 0.7 });
    g.shake(0.4, this.pos);
    g.profile.stat('heartsBroken');
    g.zeropoint?.closeRift(this.idx);
  }
  update(dt) {
    this.tickCommon(dt);
    const g = this.game, sh = this.shielded;
    this.knot.rotation.y += dt * 1.4;
    this.knot.rotation.x += dt * 0.6;
    this.knot.position.y = 2 + Math.sin(g.time * 2 + this.idx) * 0.15;
    this.shield.visible = sh;
    this.shield.rotation.y -= dt * 0.5;
    this.shieldMat.opacity = 0.18 + 0.1 * Math.sin(g.time * 3);
    this.mat.emissiveIntensity = sh ? 0.6 : 1.2 + 0.5 * Math.sin(g.time * 5);
    if (Math.random() < dt * 3) g.fx.aura(this.pos, 0.8, this.color, 1, { h: 3.4, rise: 1 });
    this.syncRig();
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); this.shieldMat.dispose(); }
}

/** Spawn a Chapter 12 enemy: it falls out of a white seam. */
export function spawnZero(game, type, pos, opts = {}) {
  const e = game.spawnEnemy(type, pos, opts);
  const p = e.pos.clone().setY(e.pos.y + 1);
  game.fx.burst(p, 18, type === 'singularity' ? PALE : WHITE, { speed: 4, size: 0.4, up: 1, tri: true });
  game.fx.ring(e.pos.clone().setY(e.pos.y + 0.1), WHITE, 0.3, 2.4, 0.6);
  game.audio.play('glitch', { at: e.pos, pitch: 0.6, vol: 0.4, minGap: 60 });
  return e;
}
export { PARTS as COLLAPSED_PARTS };
