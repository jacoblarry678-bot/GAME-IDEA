import * as THREE from 'three';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';
import { Actor } from './actor.js';
import { sweep } from '../combat/combat.js';
import { rand, damp } from '../core/util.js';

/**
 * Chapter 6 enemies (the Spored Universe). Original designs for this
 * non-canon continuity.
 *  - Sporeling: a small, quick fungal creature. When it dies it bursts into a
 *    spore cloud, unless it was burned (killed by an energy attack).
 *  - Cap Knight: a heavy with a broad cap it holds in front like a shield.
 *    Light hits from the front glance off; hit it from behind, land a heavy
 *    hit, or set the cap alight with energy (it stays open for a few seconds).
 *  - Spore Spitter: a rooted bulb that lobs spore balls; each one leaves a
 *    cloud where it lands.
 *  - Feeder Root (story): a thick tendril feeding the cocoon in the Hollow.
 */
const SPORE = 0xb8e070, CAPGLOW = 0xff8a5a, ROOT = 0x6a3a4a;

Object.assign(ENEMY_TYPES, {
  sporeling: { name: 'Sporeling', hp: 55, speed: 6.2, poise: 14, xp: 18, look: 'sporeling', radius: 0.4, height: 1.4, attack: { anim: 'claw', range: 1.8, windup: 0.4, dur: 0.7, dmg: 12, knock: 3, cd: [1.0, 1.9] } },
  capKnight: { name: 'Cap Knight', hp: 280, speed: 3.6, poise: 130, xp: 60, look: 'capKnight', radius: 0.8, height: 2.4, armor: 30, attack: { anim: 'heavySwing', range: 2.9, windup: 0.75, dur: 1.25, dmg: 22, knock: 8, cd: [1.6, 2.6] } },
});

/** Throw a spore ball in an arc that lands at `at` and leaves a cloud. */
export function lobSpore(g, owner, from, at, { dmg = 10, cloud = 2.4, life = 5, flight = 1.0 } = {}) {
  const G = 20;
  const v = new THREE.Vector3((at.x - from.x) / flight, (at.y - from.y) / flight + 0.5 * G * flight, (at.z - from.z) / flight);
  return g.projectiles.spawn({ pos: from.clone(), vel: v, team: 'enemy', owner, dmg, radius: 0.45, size: 0.55, life: flight + 1.2, color: SPORE, knock: 2, gravity: G,
    onEnd: (p) => { g.spored?.addCloud(p.pos.clone().setY(Math.max(p.pos.y, g.col.groundHeight(p.pos.x, p.pos.z, p.pos.y + 1, 0.3)) + 0.9), cloud, life); g.fx.burst(p.pos, 16, SPORE, { speed: 4, size: 0.4 }); } });
}

// ------------------------------------------------------------------ Sporeling
export class Sporeling extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'sporeling', opts);
    this.rig.setGlow?.(0.4, SPORE);
  }
  die(hit) {
    const g = this.game;
    const burned = hit?.type === 'energy';
    super.die(hit);
    if (burned) {
      g.fx.burst(this.center, 24, 0xffa040, { speed: 6, size: 0.4 });
      g.profile.stat('sporelingsBurned');
      g.events.emit('sporelingBurned');
    } else {
      g.spored?.addCloud(this.pos.clone().setY(this.pos.y + 1), 2.6, 5);
      g.fx.burst(this.center, 30, SPORE, { speed: 5, size: 0.45 });
      g.audio.play('crumble', { at: this.pos, pitch: 1.8, vol: 0.4, minGap: 60 });
    }
  }
}

// ------------------------------------------------------------------ Cap Knight
export class CapKnight extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'capKnight', opts);
    this.burnT = 0;
    this.rig.setGlow?.(0.3, 0x6a5a8a);
  }
  receive(hit) {
    const g = this.game;
    if (this.alive && this.iframes <= 0 && !this.untargetable) {
      if (hit.type === 'energy') this.setAlight();
      const a = hit.attacker;
      const front = a ? ((a.pos.x - this.pos.x) * this.forward.x + (a.pos.z - this.pos.z) * this.forward.z) > 0.3 * Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) : false;
      if (this.burnT > 0) hit.dmg *= 1.25;
      else if (!front && a) { hit.dmg *= 1.4; if (a === g.player) g.events.emit('capFlank'); }
      else if (hit.type !== 'heavy' && hit.type !== 'energy') {
        hit.dmg *= 0.3;
        g.fx.burst(this.center, 6, 0x9a8ab8, { speed: 5, size: 0.25 });
        g.audio.play('block', { at: this.pos, pitch: 0.8, vol: 0.4, minGap: 60 });
        if (a === g.player && (!g._capTip || g.time - g._capTip > 8)) { g._capTip = g.time; g.popup('Its cap shields the front — get behind it, hit heavy, or burn the cap with energy', 'warn'); }
      }
    }
    return super.receive(hit);
  }
  setAlight() {
    const g = this.game;
    const fresh = this.burnT <= 0;
    this.burnT = 4;
    this.armor = 0;
    this.rig.setGlow?.(2.4, CAPGLOW);
    if (fresh) { g.popup('CAP ALIGHT — its guard is open', 'perfect'); g.events.emit('capBurned'); g.profile.stat('capsBurned'); }
  }
  update(dt) {
    if (this.alive && this.burnT > 0) {
      this.burnT -= dt;
      if (this.burnT <= 0) { this.armor = this.T.armor; this.rig.setGlow?.(0.3, 0x6a5a8a); }
      else if (Math.random() < dt * 10) this.game.fx.aura(this.pos.clone().setY(this.pos.y + this.height - 0.3), 0.6, CAPGLOW, 1, { h: 0.6, rise: 1.5 });
    }
    super.update(dt);
  }
}

Object.assign(ENEMY_CLASSES, { sporeling: Sporeling, capKnight: CapKnight });

// ------------------------------------------------------------------ Spore Spitter
/** A plain actor: a bulb on a stalk, rooted to the spot. */
export class Spitter extends Actor {
  constructor(game, pos, opts = {}) {
    super(game, { team: 'enemy', name: 'Spore Spitter', hp: Math.round(90 * (opts.hpMul ?? 1)), radius: 0.8, height: 2.4, poise: 9999 });
    this.type = 'spitter';
    this.T = { xp: 24 };
    this.isSpitter = true;
    this.encounter = opts.encounter;
    this.pos.copy(pos);
    this.pos.y = game.col.groundHeight(pos.x, pos.z, pos.y + 1.5, 0.3);
    this.cd = rand(1, 2.5);
    this.windT = 0;
    const root = new THREE.Group();
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x5a6a3a, roughness: 0.9 });
    this.mat = new THREE.MeshStandardMaterial({ color: 0x7a3a8a, roughness: 0.6, emissive: 0x2a0a3a, emissiveIntensity: 0.6, flatShading: true });
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, 1.4, 6), stalkMat); stalk.position.y = 0.7;
    const bulb = new THREE.Group(); bulb.position.y = 1.7;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), this.mat);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.32, 10), new THREE.MeshBasicMaterial({ color: SPORE }));
    mouth.position.z = 0.72;
    const spots = new THREE.MeshBasicMaterial({ color: 0xe8d8f0 });
    for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.09, 5, 4), spots); const a = i * 1.1; s.position.set(Math.cos(a) * 0.6, 0.35 + (i % 2) * 0.2, Math.sin(a) * 0.6 - 0.1); bulb.add(s); }
    bulb.add(head, mouth);
    const leaves = new THREE.MeshStandardMaterial({ color: 0x4a6a2a, roughness: 0.8, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.6, 6), leaves); l.rotation.set(-Math.PI / 2 + 0.3, 0, 0); l.position.set(Math.cos(i * 1.57) * 0.6, 0.05, Math.sin(i * 1.57) * 0.6); l.rotation.z = i * 1.57; root.add(l); }
    root.add(stalk, bulb);
    this.bulb = bulb;
    this.flashT = 0;
    this.rig = { root, flash: (c) => { this.mat.emissive.set(c); this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.syncRig();
  }
  react() {}
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.mat.emissive.set(0x2a0a3a); }
    if (!this.alive) {
      this.deadT = (this.deadT || 0) + dt;
      this.bulb.scale.setScalar(Math.max(0.01, 1 - this.deadT * 2));
      if (this.deadT > 0.5) this.removeMe = true;
      return;
    }
    const pl = g.player;
    const t = g.assists?.decoyFor(this.pos, 30) || (pl.alive ? pl : null);
    if (t) {
      const want = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      let d = want - this.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * damp(4, dt);
    }
    const dist = t ? this.pos.distanceTo(t.pos) : 99;
    this.cd -= dt;
    if (this.windT > 0) {
      this.windT -= dt;
      this.bulb.scale.setScalar(1 + (0.6 - this.windT) * 0.5);
      if (this.windT <= 0) {
        this.bulb.scale.setScalar(1);
        if (t) {
          const at = t.pos.clone().add(t.vel.clone().setY(0).multiplyScalar(0.5));
          lobSpore(g, this, this.pos.clone().setY(this.pos.y + 2.1).addScaledVector(this.forward, 0.6), at, { dmg: 10 });
          g.audio.play('bolt', { at: this.pos, pitch: 0.5, vol: 0.5 });
        }
        this.cd = rand(2.6, 3.6);
      }
    } else if (this.cd <= 0 && t && dist < 26 && dist > 2) {
      this.windT = 0.6;
      g.audio.play('charge', { at: this.pos, pitch: 1.4, vol: 0.3 });
    } else {
      this.bulb.scale.setScalar(1 + Math.sin(g.time * 3 + this.id) * 0.04);
    }
    this.syncRig();
  }
  die(hit) {
    const g = this.game;
    super.die(hit);
    g.fx.burst(this.center, 30, 0x9a5aaa, { speed: 7, size: 0.4 });
    g.audio.play('crumble', { at: this.pos, pitch: 1.6, vol: 0.5 });
    g.onEnemyKilled(this, hit);
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

// ------------------------------------------------------------------ Feeder Root (story)
export class FeederRoot extends Actor {
  constructor(game, pos, opts = {}) {
    super(game, { team: 'enemy', name: 'Feeder Root', hp: opts.hp ?? 140, radius: 0.9, height: 3.4, poise: 9999 });
    this.isAnchor = true;
    this.isFeeder = true;
    this.flying = true;
    this.pos.copy(pos);
    this.cd = rand(1.5, 3);
    const root = new THREE.Group();
    this.mat = new THREE.MeshStandardMaterial({ color: ROOT, roughness: 0.8, emissive: 0x5a1a3a, emissiveIntensity: 0.6, flatShading: true });
    this.segs = [];
    let parent = root;
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Group(); s.position.y = i === 0 ? 0 : 0.75;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28 - i * 0.04, 0.4 - i * 0.04, 0.8, 6), this.mat); m.position.y = 0.4;
      s.add(m); parent.add(s); parent = s; this.segs.push(s);
    }
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff7ad8 }));
    bud.position.y = 0.85; parent.add(bud);
    this.flashT = 0;
    this.rig = { root, flash: (c) => { this.mat.emissive.set(c); this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.whip = null;
    this.syncRig();
  }
  react() {}
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.mat.emissive.set(0x5a1a3a); }
    if (!this.alive) { this.deadT = (this.deadT || 0) + dt; this.rig.root.scale.y = Math.max(0.01, 1 - this.deadT * 2); if (this.deadT > 0.5) this.removeMe = true; return; }
    const t = g.time + this.id;
    for (let i = 0; i < this.segs.length; i++) { this.segs[i].rotation.x = Math.sin(t * 1.6 + i * 0.6) * 0.18; this.segs[i].rotation.z = Math.cos(t * 1.3 + i * 0.5) * 0.14; }
    // it lashes at whoever stands close
    this.cd -= dt;
    const pl = g.player;
    if (!this.whip && this.cd <= 0 && pl.alive && Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z) < 4.5) {
      this.whip = { t: 0, hit: new Set() };
      g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0xff5ab0, 0.4, 3.6, 0.7, null, 0.9);
    }
    if (this.whip) {
      this.whip.t += dt;
      if (this.whip.t > 0.7 && this.whip.t < 0.95) {
        const a = (this.whip.t - 0.7) * 25;
        const tip = this.pos.clone().add(new THREE.Vector3(Math.sin(a) * 3.4, 1, Math.cos(a) * 3.4));
        sweep(g, this, 'enemy', this.pos.clone().setY(this.pos.y + 1), tip, 0.8, { dmg: 12, knock: 7, poise: 40, type: 'heavy' }, this.whip.hit);
        this.segs[0].rotation.y = a;
      }
      if (this.whip.t > 1.1) { this.whip = null; this.cd = rand(2.2, 3.4); }
    }
    if (Math.random() < dt * 4) g.fx.aura(this.pos, 0.6, 0xff7ad8, 1, { h: 3.4, rise: 1 });
  }
  die() {
    const g = this.game;
    super.die();
    g.fx.burst(this.center, 50, 0xff7ad8, { speed: 10, size: 0.45 });
    g.audio.play('crumble', { at: this.pos, pitch: 1.2 });
    g.shake(0.25, this.pos);
    g.spored?.onRootCut();
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

/** Spawn a Chapter 6 enemy at a point. */
export function spawnSpored(game, type, pos, opts = {}) {
  if (type !== 'spitter') return game.spawnEnemy(type, pos, opts);
  const e = new Spitter(game, pos, opts);
  e.yaw = Math.atan2(game.player.pos.x - e.pos.x, game.player.pos.z - e.pos.z);
  e.syncRig();
  game.actors.push(e);
  return e;
}
