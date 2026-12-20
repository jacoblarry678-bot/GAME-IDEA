import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, hostiles } from '../combat/combat.js';
import { damp, wrapAngle, rand, clamp } from '../core/util.js';

/**
 * Corrupted echoes that pour out of the Fracture.
 *  - Glitchling: fast melee skirmisher, attacks in pairs at most.
 *  - Rift Sentry: hovering drone that keeps its distance and fires bolts.
 *  - Shard Brute: armoured heavy; light hits don't flinch it; unblockable smash.
 *  - Rewind Wraith (Chapter 3): every few seconds it snaps back to where it was
 *    three seconds ago and takes back the health it lost there. A heavy hit,
 *    a launch or a spike breaks its clock for a few seconds.
 */
export const ENEMY_TYPES = {
  glitchling: { name: 'Glitchling', hp: 75, speed: 5.4, poise: 18, xp: 22, look: 'glitchling', attack: { anim: 'claw', range: 2.0, windup: 0.42, dur: 0.75, dmg: 15, knock: 3, cd: [1.2, 2.2] } },
  sentry: { name: 'Rift Sentry', hp: 60, speed: 6.5, poise: 30, xp: 28, flying: true, hover: 4.8, attack: { range: 24, windup: 0.75, dmg: 13, cd: [2.2, 3.2] } },
  // Chapter 3: rewinds itself to where it stood three seconds ago, health and all
  wraith: { name: 'Rewind Wraith', hp: 120, speed: 6.0, poise: 24, xp: 34, look: 'wraith', attack: { anim: 'claw', range: 2.2, windup: 0.4, dur: 0.72, dmg: 16, knock: 4, cd: [1.0, 1.9] } },
  brute: { name: 'Shard Brute', hp: 300, speed: 3.7, poise: 140, armor: 26, xp: 70, look: 'brute', radius: 0.9, height: 3.0, attack: { anim: 'smash', range: 3.4, windup: 0.95, dur: 1.4, dmg: 30, aoe: 3.8, unblockable: true, cd: [2.4, 3.4] } },
};

/** Drone body for flying enemies — exposes the same small interface as Rig. */
class DroneModel {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.meshes = [];
    this.coreMat = new THREE.MeshStandardMaterial({ color: 0x140c22, roughness: 0.3, metalness: 0.6, flatShading: true });
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff4fd8, emissiveIntensity: 1.5 });
    this.bladeMat = new THREE.MeshStandardMaterial({ color: 0x2a1840, emissive: 0x9b4cff, emissiveIntensity: 0.6, flatShading: true, side: THREE.DoubleSide });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), this.coreMat); core.scale.set(1, 1.3, 1);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), this.eyeMat); eye.position.set(0, 0.05, 0.42);
    this.body.add(core, eye);
    this.blades = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 3), this.bladeMat);
      const a = (i / 3) * Math.PI * 2;
      b.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95);
      b.rotation.set(0, -a, Math.PI / 2);
      this.blades.add(b);
    }
    this.body.add(this.blades);
    this.meshes.push(core, eye, ...this.blades.children);
    for (const m of this.meshes) m.castShadow = true;
    this.flashT = 0;
    this.eye = eye;
  }
  pose() {}
  update(dt) {
    this.blades.rotation.y += dt * 3;
    this.body.position.y = Math.sin(performance.now() * 0.003) * 0.12;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) { this.coreMat.emissive.set(0x000000); } }
  }
  flash(color = 0xffffff, dur = 0.08) { this.flashT = dur; this.coreMat.emissive.set(color); }
  setGlow(v) { this.eyeMat.emissiveIntensity = 1.5 + v; this.bladeMat.emissiveIntensity = 0.6 + v * 0.5; }
  handPos(side, out = new THREE.Vector3()) { return this.eye.getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); for (const m of this.meshes) m.geometry.dispose(); this.coreMat.dispose(); this.eyeMat.dispose(); this.bladeMat.dispose(); }
}

export class Enemy extends Actor {
  constructor(game, type, opts = {}) {
    const T = ENEMY_TYPES[type];
    super(game, { team: 'enemy', name: T.name, hp: T.hp * (opts.hpMul ?? 1), radius: T.radius ?? 0.45, height: T.height ?? 1.75, poise: T.poise });
    this.type = type;
    this.T = T;
    this.flying = !!T.flying;
    this.armor = T.armor || 0;
    this.rig = T.flying ? new DroneModel() : new Rig(CHARACTER_LOOKS[T.look]);
    game.scene.add(this.rig.root);
    this.cd = rand(0.6, 1.6);
    this.target = null;
    this.hasToken = false;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeT = rand(1, 3);
    this.runPh = rand(0, 6);
    this.spawnT = opts.fromRift ? 0.9 : 0;
    this.untargetable = this.spawnT > 0;
    this.deadT = 0;
    this.hover = T.hover || 0;
    this.attack = null;
    this.aggro = opts.aggro ?? 30;
  }

  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (!this.alive) return this.tickDead(dt);
    if (this.spawnT > 0) {
      this.spawnT -= dt;
      const k = 1 - Math.max(0, this.spawnT) / 0.9;
      this.rig.root.scale.setScalar((this.rig.scale || 1) * (0.2 + 0.8 * k));
      if (Math.random() < 0.6) g.fx.aura(this.pos, 0.7, 0xb04cff, 2, { h: this.height });
      if (this.spawnT <= 0) { this.untargetable = false; this.rig.root.scale.setScalar(this.rig.scale || 1); }
      this.rig.pose(P.power(g.time), 6);
      this.rig.update(dt); this.syncRig();
      return;
    }
    this.cd -= dt;
    // Chapter 11: the Forgotten God's Erase — an erased enemy forgets how to attack
    if (this.erasedUntil > g.time) {
      this.cd = Math.max(this.cd, 0.3);
      if (this.attack && !this.attack.fired) { this.attack = null; this.releaseToken(); this.rig.setGlow?.(0.3); }
      if (Math.random() < dt * 5) g.fx.burst(this.center, 1, 0xffffff, { speed: 2, size: 0.3, tri: true });
    }
    if (['hitstun', 'launched', 'down'].includes(this.state)) {
      this.releaseToken();
      this.attack = null;
      this.tickReaction(dt);
      this.physics(dt);
      this.finish(dt);
      return;
    }
    // target selection: Colton mostly, Isaiah sometimes
    if (!this.target?.alive || this.target.untargetable || Math.random() < dt * 0.15) this.target = this.pickTarget();
    if (this.attack) this.tickAttack(dt);
    else if (this.target) this.think(dt);
    else this.idle(dt);
    this.separate(dt);
    this.physics(dt);
    this.finish(dt);
  }

  pickTarget() {
    // Paisley's copies (Chapter 4 friend assist) draw attention first
    const decoy = this.team === 'enemy' ? this.game.assists?.decoyFor(this.pos, this.aggro) : null;
    if (decoy && Math.random() < 0.85) return decoy;
    // Boadie's ward line (Chapter 4 story): the King's soldiers are sent to break it
    const post = this.game.forgotten?.post;
    if (post?.alive && this.team === 'enemy' && post.pos.distanceTo(this.pos) < 40 && Math.random() < 0.6) return post;
    const heroes = hostiles(this.game, this.team, this.faction).filter((h) => h.pos.distanceTo(this.pos) < this.aggro && !h.isTri && !h.isBossPart);
    if (!heroes.length) return null;
    const pl = this.game.player;
    // in the faction war (Chapter 9) they go for the nearest enemy more often
    const bias = this.team === 'hero' ? 0 : this.faction ? 0.4 : 0.72;
    if (pl.alive && heroes.includes(pl) && (Math.random() < bias || heroes.length === 1)) return pl;
    return heroes.reduce((a, b) => (a.pos.distanceTo(this.pos) < b.pos.distanceTo(this.pos) ? a : b));
  }

  idle(dt) {
    this.physicsDamp(dt, 6);
    this.rig.pose(P.idle(this.game.time + this.id), 6);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; if (this.flying) this.vel.y *= f; }

  think(dt) {
    const g = this.game, t = this.target, A = this.T.attack;
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(this.type === 'brute' ? 4 : 9, dt));
    if (this.flying) return this.thinkFlying(dt, d);
    let want = new THREE.Vector3();
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const ready = this.cd <= 0;
    if (ready && d < A.range + 0.6 && Math.abs(t.pos.y - this.pos.y) < 2.2) {
      if (this.requestToken()) return this.startAttack();
    }
    if (this.type === 'brute' && ready && d > 6 && d < 15 && Math.abs(t.pos.y - this.pos.y) < 1 && Math.random() < dt * 0.8) return this.startCharge();
    const engage = this.hasToken || this.type === 'brute';
    if (d > (engage ? A.range * 0.8 : 4.2)) want.copy(toT).multiplyScalar(this.T.speed * (d > 14 ? 1.25 : 1));
    else {
      // circle around the target while waiting for an opening
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeDir *= -1; this.strafeT = rand(1.2, 3); }
      const side = new THREE.Vector3(toT.z, 0, -toT.x).multiplyScalar(this.strafeDir * this.T.speed * 0.45);
      want.copy(side);
      if (d < 3) want.addScaledVector(toT, -2);
    }
    // obstacle steering
    if (want.lengthSq() > 0.01) {
      const dir = want.clone().normalize();
      const ahead = g.col.raycast(this.center, dir, 2.2, true);
      if (ahead) { want.x += ahead.nx * this.T.speed; want.z += ahead.nz * this.T.speed; }
    }
    this.vel.x += (want.x - this.vel.x) * damp(8, dt);
    this.vel.z += (want.z - this.vel.z) * damp(8, dt);
  }

  thinkFlying(dt, d) {
    const t = this.target, A = this.T.attack;
    const groundY = this.game.col.groundHeight(this.pos.x, this.pos.z, this.pos.y + 50, 0.5, 100);
    const wantY = Math.max(groundY, t.pos.y) + this.hover + Math.sin(this.game.time * 1.3 + this.id) * 0.8;
    this.vel.y += ((wantY - this.pos.y) * 2 - this.vel.y) * damp(3, dt);
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    let want;
    if (d > 18) want = toT.clone().multiplyScalar(this.T.speed);
    else if (d < 9) want = toT.clone().multiplyScalar(-this.T.speed * 0.8);
    else { this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeDir *= -1; this.strafeT = rand(1.5, 3); } want = new THREE.Vector3(toT.z, 0, -toT.x).multiplyScalar(this.strafeDir * 3); }
    this.vel.x += (want.x - this.vel.x) * damp(4, dt);
    this.vel.z += (want.z - this.vel.z) * damp(4, dt);
    if (this.cd <= 0 && d < A.range && !this.game.col.blocked(this.center, t.center)) this.startAttack();
  }

  requestToken() {
    if (this.hasToken) return true;
    if (this.type === 'brute') return true;
    const g = this.game;
    const holders = g.actors.filter((a) => a.hasToken && a.alive && a.target === this.target).length;
    if (holders < 2) { this.hasToken = true; return true; }
    return false;
  }
  releaseToken() { this.hasToken = false; }

  startAttack() {
    const A = this.T.attack;
    this.attack = { kind: this.flying ? 'bolt' : 'melee', t: 0, windup: A.windup * (this.game.enraged ? 0.8 : 1), dur: (A.dur || A.windup + 0.4), fired: false, hit: new Set() };
    this.vel.x *= 0.3; this.vel.z *= 0.3;
    if (A.unblockable) this.telegraph = this.game.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0xff3a4a, A.aoe, A.aoe * 0.9, A.windup, null, 0.9);
    this.game.audio.play('charge', { at: this.pos, vol: 0.4, pitch: this.type === 'brute' ? 0.5 : 0.8 });
  }
  startCharge() {
    this.attack = { kind: 'charge', t: 0, windup: 0.7, dur: 1.6, fired: false, hit: new Set(), dir: null };
    this.game.audio.play('roar', { at: this.pos, vol: 0.5, pitch: 1.6 });
  }

  tickAttack(dt) {
    const g = this.game, a = this.attack, A = this.T.attack;
    a.t += dt;
    const glow = a.t < a.windup ? 0.5 + (a.t / a.windup) * 3 : 0.6;
    this.rig.setGlow?.(glow);
    if (a.kind === 'melee') {
      const k = a.t < a.windup ? (a.t / a.windup) * 0.4 : 0.4 + ((a.t - a.windup) / (a.dur - a.windup)) * 0.6;
      this.rig.pose(sampleAnim(ANIMS[A.anim], Math.min(1, k)), 22);
      if (a.t < a.windup && this.target) this.faceTowards(this.target.pos.x, this.target.pos.z, damp(6, dt));
      this.physicsDamp(dt, 8);
      if (!a.fired && a.t >= a.windup) {
        a.fired = true;
        const f = this.forward;
        if (this.type !== 'brute') { this.vel.x = f.x * 7; this.vel.z = f.z * 7; }
        g.audio.play('swing', { at: this.pos, pitch: this.type === 'brute' ? 0.6 : 1.2 });
        if (A.aoe) {
          const c = this.pos.clone().addScaledVector(f, 1.5);
          blast(g, this, this.team, c.clone().setY(c.y + 0.8), A.aoe, { dmg: A.dmg, knock: 11, poise: 60, unblockable: true, parryable: false, type: 'heavy', destroy: 30 });
          g.fx.ring(c.clone().setY(this.pos.y + 0.12), 0xff3a6a, 0.5, A.aoe * 1.4, 0.45);
          g.fx.dust(c, 1.4);
          g.audio.play('heavyHit', { at: c, pitch: 0.6 });
          g.shake(0.35, c);
        } else g.fx.slash(this.center.addScaledVector(f, 0.5), this.yaw, 0xc04cff, 0.9, 0.9);
      }
      if (a.fired && !A.aoe && a.t < a.windup + 0.15) melee(g, this, { range: A.range, arc: 1.6, dmg: A.dmg, knock: A.knock, poise: 20 }, a.hit);
    } else if (a.kind === 'bolt') {
      this.vel.multiplyScalar(Math.exp(-4 * dt));
      if (!a.fired && a.t >= a.windup && this.target) {
        a.fired = true;
        const from = this.center;
        const to = this.target.center.add(this.target.vel.clone().multiplyScalar(0.25));
        const dir = to.sub(from).normalize();
        g.projectiles.spawn({ pos: from.addScaledVector(dir, 0.8), vel: dir.multiplyScalar(A.boltSpeed || 24), team: this.team, owner: this, dmg: A.dmg, radius: 0.35, size: 0.4, life: 3, color: A.color || 0xff4fd8, knock: 4, tri: !!A.tri });
        g.audio.play('bolt', { at: this.pos });
      }
    } else if (a.kind === 'charge') {
      if (a.t < a.windup) {
        this.rig.pose(P.charge(g.time), 14);
        if (this.target) this.faceTowards(this.target.pos.x, this.target.pos.z, damp(8, dt));
        this.physicsDamp(dt, 8);
      } else {
        if (!a.dir) { a.dir = this.forward; g.audio.play('dodge', { at: this.pos, pitch: 0.5 }); }
        this.vel.x = a.dir.x * 15; this.vel.z = a.dir.z * 15;
        this.runPh += dt * 18;
        this.rig.pose(P.run(this.runPh, 1.3, 0.45), 20);
        melee(g, this, { range: 1.8, arc: 2.2, dmg: 24, knock: 12, poise: 60, type: 'heavy' }, a.hit);
        g.props.damageSphere(this.center, 1.8, 40, a.dir);
        if (Math.random() < 0.4) g.fx.dust(this.pos, 0.5);
        const wall = g.col.raycast(this.center, a.dir, 1.6, true);
        if (wall) { a.t = a.dur; g.city.damageSphere(wall.point, 3, 60, { dir: a.dir }); g.shake(0.3, this.pos); g.audio.play('heavyHit', { at: this.pos, pitch: 0.5 }); this.stun = 1.2; this.setState('hitstun'); }
      }
    }
    if (a.t >= a.dur) {
      this.attack = null;
      this.releaseToken();
      this.rig.setGlow?.(0.6);
      this.cd = rand(...A.cd) * (this.game.enraged ? 0.8 : 1);
    }
  }

  tickReaction(dt) {
    if (this.state === 'hitstun') { this.stun -= dt; this.physicsDamp(dt, 6); this.rig.pose(P.hit(), 22); if (this.stun <= 0) this.setState('idle'); }
    else if (this.state === 'launched') {
      this.rig.pose(P.fall(this.game.time), 14);
      if (this.flying) { this.vel.y -= 10 * dt; if (this.stateT > 0.8) this.setState('idle'); }
      else if (this.grounded && this.stateT > 0.15) { this.setState('down'); this.downT = 0.8; }
    } else if (this.state === 'down') {
      this.downT -= dt;
      this.physicsDamp(dt, this.grounded ? 5 : 0.4);
      this.rig.pose(this.flying ? P.hit() : P.down(), 12);
      if (this.flying && this.stateT > 1) this.setState('idle');
      if (this.downT <= 0 && this.grounded) { this.setState('idle'); this.iframes = 0.25; this.cd = Math.max(this.cd, 0.5); }
    }
  }

  react(hit) {
    if (this.flying) {
      // drones get knocked around, and fall if launched
      const dir = hit.dir || new THREE.Vector3();
      this.vel.x = dir.x * (hit.knock || 3); this.vel.z = dir.z * (hit.knock || 3);
      if (hit.launch || hit.spike) { this.vel.y = hit.spike ? -16 : hit.launch * 0.6; }
      this.setState(hit.type === 'heavy' || hit.spike ? 'down' : 'hitstun');
      this.stun = 0.35; this.downT = 0.8;
      return;
    }
    super.react(hit);
  }

  parried() { this.attack = null; this.releaseToken(); this.setState('hitstun'); this.stun = 1.3; this.rig.flash(0xffffff, 0.15); }

  separate() {
    for (const o of this.game.actors) {
      if (o === this || !o.alive || o.team !== this.team) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz), min = this.radius + o.radius + 0.3;
      if (d < min && d > 0.001) { const push = (min - d) * 0.5; this.pos.x += (dx / d) * push; this.pos.z += (dz / d) * push; }
    }
    // never stand inside the heroes either
    for (const h of [this.game.player, this.game.companion]) {
      if (!h?.alive) continue;
      const dx = this.pos.x - h.pos.x, dz = this.pos.z - h.pos.z, d = Math.hypot(dx, dz), min = this.radius + h.radius;
      if (d < min && d > 0.001 && Math.abs(this.pos.y - h.pos.y) < 1.5) { this.pos.x += (dx / d) * (min - d); this.pos.z += (dz / d) * (min - d); }
    }
  }

  die(hit) {
    super.die(hit);
    this.releaseToken();
    this.attack = null;
    this.deadT = 0;
    this.vel.set((hit?.dir?.x || 0) * 6, this.flying ? -4 : 5, (hit?.dir?.z || 0) * 6);
    this.flying = false;
    this.game.onEnemyKilled(this, hit);
  }

  tickDead(dt) {
    this.deadT += dt;
    this.physicsDamp(dt, 2);
    this.physics(dt);
    this.rig.pose(P.down(), 10);
    if (this.deadT > 0.6) {
      const k = Math.max(0, 1 - (this.deadT - 0.6) / 0.4);
      this.rig.root.scale.set((this.rig.scale || 1) * (1 + (1 - k) * 0.4), (this.rig.scale || 1) * k, (this.rig.scale || 1) * (1 + (1 - k) * 0.4));
      if (!this.burst) { this.burst = true; this.game.fx.burst(this.center, 40, this.type === 'brute' ? 0xff3a6a : 0xb04cff, { speed: 7, size: 0.4, tri: true, up: 0.5 }); this.game.audio.play('glitch', { at: this.pos, vol: 0.5 }); }
    }
    this.rig.update(dt); this.syncRig();
    if (this.deadT > 1.0) this.removeMe = true;
  }

  finish(dt) {
    if (!this.attack && this.state === 'idle') {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (this.flying) {
        this.rig.root.rotation.z = -this.vel.x * 0.03;
      } else if (!this.grounded) this.rig.pose(P.fall(this.game.time), 10);
      else if (sp > 0.5) { this.runPh += dt * (4 + sp); this.rig.pose(P.run(this.runPh, Math.min(1.2, sp / 6), 0.3), 14); }
      else this.rig.pose(P.idle(this.game.time + this.id), 8);
    }
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() { this.rig.dispose(); }
}

/** Rift Anchor: crystal pylon on a rooftop that powers the boss's shield. */
export class RiftAnchor extends Actor {
  constructor(game, pos) {
    super(game, { team: 'enemy', name: 'Rift Anchor', hp: 150, radius: 1.0, height: 4, poise: 9999 });
    this.isAnchor = true;
    this.flying = true;
    this.pos.copy(pos);
    const g = new THREE.Group();
    this.mat = new THREE.MeshStandardMaterial({ color: 0x24103a, emissive: 0xb04cff, emissiveIntensity: 1.4, flatShading: true, roughness: 0.2 });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), this.mat);
    crystal.scale.set(0.8, 2.2, 0.8); crystal.position.y = 2.4;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0x1a1424, roughness: 0.6 }));
    base.position.y = 0.25;
    g.add(crystal, base);
    this.crystal = crystal;
    this.rig = { root: g, flash: (c) => { this.mat.emissive.set(c); this.flashT = 0.08; }, pose() {}, update: () => {}, dispose: () => g.removeFromParent() };
    game.scene.add(g);
    this.flashT = 0;
    this.syncRig();
  }
  update(dt) {
    this.tickCommon(dt);
    this.crystal.rotation.y += dt * 1.2;
    this.crystal.position.y = 2.4 + Math.sin(this.game.time * 2 + this.id) * 0.2;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.mat.emissive.set(0xb04cff); }
    if (!this.alive) { this.deadT = (this.deadT || 0) + dt; if (this.deadT > 0.1) this.removeMe = true; }
    if (Math.random() < 0.3) this.game.fx.aura(this.pos, 1, 0xb04cff, 1, { h: 4, rise: 1.5 });
  }
  react() {}
  die() {
    super.die();
    const g = this.game, c = this.center;
    g.fx.flash(c, 0xd080ff, 1, 6, 0.5);
    g.fx.burst(c, 80, 0xb04cff, { speed: 16, size: 0.6, tri: true });
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), 0xb04cff, 1, 10, 0.6);
    g.audio.play('explosion', { at: c, size: 1.2 });
    g.audio.play('glitch', { at: c });
    g.shake(0.5, c);
    g.onAnchorDestroyed(this);
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

// =================================================================== Rewind Wraith
export class Wraith extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'wraith', opts);
    this.hist = []; this.histT = 0;
    this.rewindCd = rand(4, 6);
    this.clockBroken = 0;
    this.rig.setGlow(1.2, 0x6ad8ff);
    const mk = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 24), new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    mk.rotation.x = -Math.PI / 2;
    mk.visible = false;
    game.scene.add(mk);
    this.marker = mk;
  }

  update(dt) {
    if (this.alive && this.spawnT <= 0 && this.hitstop <= 0) this.tickClock(dt);
    if (!this.alive) this.marker.visible = false;
    super.update(dt);
  }

  tickClock(dt) {
    const g = this.game;
    if (this.clockBroken > 0) {
      this.clockBroken -= dt;
      this.marker.visible = false;
      if (Math.random() < dt * 8) g.fx.burst(this.center, 1, 0xff6a8a, { speed: 2, size: 0.2, tri: true });
      return;
    }
    this.histT -= dt;
    if (this.histT <= 0) {
      this.histT = 0.2;
      this.hist.push({ t: g.time, pos: this.pos.clone(), hp: this.hp });
      while (this.hist.length && g.time - this.hist[0].t > 3.2) this.hist.shift();
    }
    const past = this.hist[0];
    if (past) {
      this.marker.visible = true;
      this.marker.position.set(past.pos.x, past.pos.y + 0.06, past.pos.z);
      this.marker.material.opacity = 0.35 + 0.3 * Math.sin(g.time * 8);
    }
    this.rewindCd -= dt;
    if (this.rewindCd <= 0 && past && g.time - past.t > 2.4 && !['hitstun', 'launched', 'down'].includes(this.state) && !this.attack) this.rewind(past);
  }

  rewind(past) {
    const g = this.game;
    const gy = g.col.groundHeight(past.pos.x, past.pos.z, past.pos.y + 0.5, 0.4);
    if (Math.abs(gy - past.pos.y) > 0.5) { this.rewindCd = 1; this.hist = []; return; }
    const from = this.center;
    const healed = Math.max(0, past.hp - this.hp);
    this.pos.copy(past.pos); this.vel.set(0, 0, 0);
    if (healed > 0) { this.hp = past.hp; g.ui.damageNumber(this.center, healed, 'heal'); }
    g.fx.beam(from, this.center, 0.25, 0x6ad8ff, 0.35);
    g.fx.burst(from, 14, 0x6ad8ff, { speed: 5, size: 0.3, tri: true });
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0x6ad8ff, 0.4, 2.6, 0.4);
    g.audio.play('glitch', { at: this.pos, pitch: 1.7, vol: 0.5 });
    this.hist = []; this.rewindCd = rand(4.5, 6.5);
    g.events.emit('wraithRewind', this);
    if (!g._wraithTip && healed > 0) { g._wraithTip = true; g.popup('The Wraith rewound — heavy hits or launches break its clock', 'warn'); }
  }

  receive(hit) {
    const r = super.receive(hit);
    if (r === 'hit' && this.alive && (hit.type === 'heavy' || hit.launch > 0 || hit.spike)) this.breakClock();
    return r;
  }

  breakClock() {
    const g = this.game;
    if (this.clockBroken <= 0) {
      g.fx.burst(this.center, 18, 0xff6a8a, { speed: 7, size: 0.35, tri: true });
      g.audio.play('glitch', { at: this.pos, pitch: 0.6, vol: 0.4, minGap: 80 });
      g.events.emit('clockBroken', this);
    }
    this.clockBroken = 3.2;
    this.hist = [];
    this.rewindCd = Math.max(this.rewindCd, 3.4);
  }

  dispose() { this.marker.removeFromParent(); this.marker.geometry.dispose(); this.marker.material.dispose(); super.dispose?.(); }
}

export const ENEMY_CLASSES = { wraith: Wraith };
