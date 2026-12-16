import * as THREE from 'three';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';
import { Actor } from './actor.js';
import { ANIMS, sampleAnim } from './rig.js';
import { applyHit, blast, sweep } from '../combat/combat.js';
import { rand, damp } from '../core/util.js';

/**
 * Chapter 5 enemies (the Ancient Temple). Original designs for this non-canon
 * continuity.
 *  - Ancient Guardian: a stone statue that wakes when the Hand calls. Its stone
 *    skin turns most damage aside until it is CRACKED, by a parry or by a heavy
 *    hit while it is stuck after its ground slam. Cracked, it takes extra
 *    damage for a few seconds.
 *  - Grasping Hand: a shadow hand that rises out of the floor under a red ring.
 *    Dodge out of the ring; if it catches you, you are rooted for a moment. It
 *    stays up a few seconds and swipes, and can be broken.
 *  - The Devil's Hand (boss part): in Corrupted Brady's second phase the Hand
 *    leaves his arm and fights on its own. See corrupted-brady.js.
 */
const STONE = 0x8a7e6a, EMBER = 0xff9a3a, HAND = 0xff3a2a, GOLD = 0xc89a4a;

const SWIPE = { anim: 'heavySwing', range: 3.0, windup: 0.7, dur: 1.2, dmg: 20, knock: 7, cd: [1.6, 2.6] };
const SLAM = { anim: 'smash', range: 3.2, windup: 1.0, dur: 1.4, dmg: 28, knock: 11, cd: [2.0, 3.0], aoe: 3.4, unblockable: true };

Object.assign(ENEMY_TYPES, {
  guardian: { name: 'Ancient Guardian', hp: 300, speed: 3.4, poise: 140, xp: 60, look: 'guardian', radius: 0.75, height: 2.6, armor: 60, attack: SWIPE },
});

/**
 * The Devil's Hand: a clawed, dark-red hand with a gold cuff and an eye in the
 * palm. Fingers are groups so the hand can curl (userData.curl(k), 0 open .. 1 fist).
 * Built along +z (fingers point forward), palm down.
 */
export function makeHandMesh(scale = 1) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x2a0e0e, roughness: 0.45, metalness: 0.3, emissive: 0x6a0a08, emissiveIntensity: 0.7, flatShading: true });
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.8, emissive: 0x3a2008, emissiveIntensity: 0.4 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xff5a3a });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.5), skin);
  g.add(palm);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.22, 8), gold);
  cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.34;
  g.add(cuff);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), glow);
  eye.position.set(0, -0.085, 0.02);
  g.add(eye);
  const claw = new THREE.ConeGeometry(0.045, 0.14, 5); claw.rotateX(Math.PI / 2);
  const fingers = [];
  const mk = (x, len, yaw) => {
    const f = new THREE.Group();
    f.position.set(x, 0, 0.25); f.rotation.y = yaw;
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, len), skin); a.position.z = len / 2;
    const j = new THREE.Group(); j.position.z = len;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, len * 0.8), skin); b.position.z = len * 0.4;
    const c = new THREE.Mesh(claw, glow); c.position.z = len * 0.8 + 0.06;
    j.add(b, c); f.add(a, j);
    g.add(f);
    fingers.push({ f, j });
  };
  mk(-0.18, 0.24, -0.08); mk(-0.06, 0.28, -0.02); mk(0.06, 0.29, 0.02); mk(0.18, 0.25, 0.08);
  // thumb on the left side
  const th = new THREE.Group(); th.position.set(-0.26, 0, 0.0); th.rotation.y = -0.9;
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.22), skin); t1.position.z = 0.11;
  const tj = new THREE.Group(); tj.position.z = 0.22;
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.18), skin); t2.position.z = 0.09;
  const tc = new THREE.Mesh(claw, glow); tc.position.z = 0.22;
  tj.add(t2, tc); th.add(t1, tj); g.add(th);
  fingers.push({ f: th, j: tj, thumb: true });
  g.scale.setScalar(scale);
  g.userData = {
    skin, gold, glow, eye,
    curl(k) { for (const F of fingers) { F.f.rotation.x = k * (F.thumb ? 0.6 : 1.1); F.j.rotation.x = k * (F.thumb ? 0.5 : 1.3); } },
    dispose() { g.traverse((o) => o.geometry?.dispose?.()); skin.dispose(); gold.dispose(); glow.dispose(); },
  };
  return g;
}

// ------------------------------------------------------------------ Ancient Guardian
export class Guardian extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'guardian', opts);
    this.baseT = this.T;
    this.crackedT = 0;
    this.stuckT = 0;
    this.slamming = false;
    this.rig.setGlow(0.3, EMBER);
  }

  get cracked() { return this.crackedT > 0; }

  startAttack() {
    const slam = Math.random() < 0.45;
    this.T = { ...this.baseT, attack: slam ? SLAM : SWIPE };
    this.slamming = slam;
    super.startAttack();
  }

  tickAttack(dt) {
    super.tickAttack(dt);
    if (!this.attack && this.slamming) {
      // its fists are stuck in the floor for a moment: the opening
      this.slamming = false;
      this.stuckT = 1.7;
      this.game.fx.dust(this.pos.clone().addScaledVector(this.forward, 1.5), 1, STONE);
    }
  }

  receive(hit) {
    const g = this.game;
    if (this.alive && this.iframes <= 0 && !this.untargetable) {
      if (!this.cracked) {
        if (this.stuckT > 0 && hit.type === 'heavy') this.crack();
        else {
          hit.dmg *= 0.25;
          g.fx.burst(this.center, 6, 0xd8c8a8, { speed: 5, size: 0.25 });
          g.audio.play('block', { at: this.pos, pitch: 0.7, vol: 0.4, minGap: 60 });
          if (hit.attacker === g.player && (!g._guardTip || g.time - g._guardTip > 8)) { g._guardTip = g.time; g.popup('Stone skin — parry its swipe, or land a heavy hit while its fists are stuck', 'warn'); }
        }
      }
      if (this.cracked) hit.dmg *= 1.3;
    }
    return super.receive(hit);
  }

  parried() { super.parried(); this.crack(); }

  crack() {
    const g = this.game;
    const fresh = !this.cracked;
    this.crackedT = 6;
    this.stuckT = 0;
    this.armor = 0;
    this.rig.setGlow(2.6, EMBER);
    if (!fresh) return;
    g.fx.burst(this.center, 40, 0xd8c8a8, { speed: 9, size: 0.4 });
    g.fx.flash(this.center, EMBER, 0.4, 2.4, 0.3);
    g.audio.play('crumble', { at: this.pos, pitch: 1.1 });
    g.popup('STONE CRACKED — it is vulnerable', 'perfect');
    g.events.emit('guardianCracked', this);
    g.mission?.event('cracked');
  }

  update(dt) {
    const g = this.game;
    if (this.alive && this.crackedT > 0) {
      this.crackedT -= dt;
      if (this.crackedT <= 0) { this.rig.setGlow(0.3, EMBER); this.armor = this.baseT.armor; }
      else if (Math.random() < dt * 8) g.fx.aura(this.pos, 0.7, EMBER, 1, { h: this.height, rise: 1 });
    }
    if (this.alive && this.stuckT > 0 && !this.attack && this.spawnT <= 0 && this.hitstop <= 0) {
      this.tickCommon(dt);
      this.stuckT -= dt;
      this.rig.pose(sampleAnim(ANIMS.smash, 1), 10);
      this.physicsDamp(dt, 8);
      this.physics(dt);
      if (Math.random() < dt * 5) g.fx.dust(this.pos.clone().addScaledVector(this.forward, 1.4), 0.4, STONE);
      this.finish(dt);
      return;
    }
    super.update(dt);
  }
}

Object.assign(ENEMY_CLASSES, { guardian: Guardian });

// ------------------------------------------------------------------ Grasping Hand
/** A plain actor (not a rig): a hand rising from the floor. Counts as an enemy while it is up. */
export class Grasp extends Actor {
  constructor(game, pos, opts = {}) {
    super(game, { team: 'enemy', name: 'Grasping Hand', hp: Math.round(60 * (opts.hpMul ?? 1)), radius: 0.6, height: 1.8, poise: 9999 });
    this.isGrasp = true;
    this.flying = true;
    this.owner = opts.owner || null;
    this.pos.copy(pos);
    this.pos.y = game.col.groundHeight(pos.x, pos.z, pos.y + 1.5, 0.3);
    this.phase = 'tele';
    this.t = 0;
    this.tele = opts.delay ?? 0.9;
    this.life = opts.life ?? 5;
    this.dmg = opts.dmg ?? 16;
    this.cd = 1.4;
    this.untargetable = true;
    const root = new THREE.Group();
    const hand = makeHandMesh(2);
    hand.rotation.x = -Math.PI / 2; // fingers up
    hand.position.y = -2.4;
    root.add(hand);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.3, 20), new THREE.MeshBasicMaterial({ color: 0x120404, transparent: true, opacity: 0.6, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.06;
    root.add(shadow);
    this.hand = hand; this.shadow = shadow;
    this.flashT = 0;
    this.rig = { root, flash: (c) => { hand.userData.skin.emissive.set(c); this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    game.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), HAND, 0.3, 1.9, this.tele, null, 0.9);
    game.audio.play('rumble', { at: this.pos, vol: 0.35, pitch: 1.4, minGap: 120 });
    this.syncRig();
  }

  receive(hit) {
    if (this.untargetable || this.phase !== 'hold') return 'immune';
    return super.receive(hit);
  }
  react() {}

  update(dt) {
    const g = this.game, H = this.hand;
    this.tickCommon(dt);
    this.t += dt;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) H.userData.skin.emissive.set(0x6a0a08); }
    if (!this.alive || this.phase === 'sink') {
      H.position.y -= dt * 5;
      this.shadow.material.opacity = Math.max(0, this.shadow.material.opacity - dt * 1.5);
      if (H.position.y < -3) this.removeMe = true;
      return;
    }
    if (this.phase === 'tele') {
      H.position.y = -2.4 + Math.min(1, this.t / this.tele) * 0.8;
      if (Math.random() < dt * 10) g.fx.dust(this.pos, 0.3, 0x2a0a0a);
      if (this.t >= this.tele) this.erupt();
      return;
    }
    // hold: up and swiping
    H.position.y += (0 - H.position.y) * damp(12, dt);
    H.userData.curl(0.25 + 0.2 * Math.sin(g.time * 4 + this.id));
    H.rotation.z = Math.sin(g.time * 1.6 + this.id) * 0.25;
    this.life -= dt;
    this.cd -= dt;
    if (this.cd <= 0) {
      this.cd = 1.6;
      H.userData.curl(1);
      for (const h of [g.player, g.companion]) {
        if (!h?.alive || (h === g.companion && !h.enabled)) continue;
        if (Math.hypot(h.pos.x - this.pos.x, h.pos.z - this.pos.z) > 2.4 || Math.abs(h.pos.y - this.pos.y) > 2.5) continue;
        const dir = new THREE.Vector3(h.pos.x - this.pos.x, 0, h.pos.z - this.pos.z).normalize();
        applyHit(g, this, h, { dmg: this.dmg * 0.7, knock: 5, poise: 30, type: 'light' }, dir);
      }
      g.fx.slash(this.pos.clone().setY(this.pos.y + 1.2), Math.random() * 6.28, HAND, 1.1, 0.5);
    }
    if (this.life <= 0) { this.phase = 'sink'; this.alive = false; }
  }

  erupt() {
    const g = this.game;
    this.phase = 'hold';
    this.untargetable = false;
    g.fx.burst(this.pos.clone().setY(this.pos.y + 0.5), 24, HAND, { speed: 7, size: 0.35, up: 1 });
    g.fx.dust(this.pos, 0.9, 0x2a0a0a);
    g.audio.play('heavyHit', { at: this.pos, pitch: 1.3, vol: 0.6, minGap: 60 });
    for (const h of [g.player, g.companion]) {
      if (!h?.alive || (h === g.companion && !h.enabled)) continue;
      if (Math.hypot(h.pos.x - this.pos.x, h.pos.z - this.pos.z) > 1.9 || Math.abs(h.pos.y - this.pos.y) > 2.2) continue;
      const dir = new THREE.Vector3(h.pos.x - this.pos.x, 0, h.pos.z - this.pos.z);
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
      const res = applyHit(g, this, h, { dmg: this.dmg, knock: 1, poise: 40, type: 'heavy', unblockable: true, parryable: false, stun: 0.25 }, dir.normalize());
      if (res === 'hit') {
        h.rootT = 1.3;
        if (h === g.player) { g.popup('GRABBED — rooted for a moment', 'warn'); g.events.emit('grabbed'); }
      }
    }
  }

  die(hit) {
    const g = this.game;
    super.die(hit);
    this.phase = 'sink';
    g.fx.burst(this.pos.clone().setY(this.pos.y + 1), 30, HAND, { speed: 8, size: 0.35, tri: true });
    g.audio.play('crumble', { at: this.pos, pitch: 1.5, vol: 0.5 });
    g.profile.stat('graspsBroken');
    g.events.emit('graspBroken', this);
    g.onEnemyKilled(this, hit);
  }

  dispose() { this.rig.dispose(); this.hand.userData.dispose(); this.shadow.geometry.dispose(); this.shadow.material.dispose(); }
}

/** Raise a ring of Grasping Hands around a point. */
export function raiseGrasps(game, center, n, opts = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3), r = i === 0 && opts.onTarget !== false ? 0 : rand(opts.rMin ?? 2.5, opts.rMax ?? 6);
    const p = new THREE.Vector3(center.x + Math.cos(a) * r, center.y, center.z + Math.sin(a) * r);
    if (opts.bound && Math.hypot(p.x - opts.bound.x, p.z - opts.bound.z) > opts.bound.r - 1) continue;
    const gr = new Grasp(game, p, { ...opts, delay: (opts.delay ?? 0.9) + i * 0.12 });
    game.actors.push(gr);
    out.push(gr);
  }
  return out;
}

// ------------------------------------------------------------------ The Devil's Hand (boss part)
export class HandPart extends Actor {
  constructor(game, boss, pos) {
    super(game, { team: 'enemy', name: 'The Devil\'s Hand', hp: 900, radius: 1.1, height: 1.4, poise: 9999 });
    this.isBossPart = true;
    this.boss = boss;
    this.flying = true;
    this.pos.copy(pos);
    this.mesh = makeHandMesh(3.2);
    this.mesh.rotation.x = 0.2;
    const root = new THREE.Group();
    root.add(this.mesh);
    this.flashT = 0;
    this.rig = { root, flash: (c) => { this.mesh.userData.skin.emissive.set(c); this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.move = null;
    this.cd = 1.6;
    this.side = 1;
    this.stuckT = 0;
    this.lines = [];
    this.syncRig();
  }

  get hpFrac() { return this.hp / this.maxHp; }
  get stuck() { return this.stuckT > 0; }

  receive(hit) {
    if (!this.alive) return 'immune';
    if (this.stuck) hit.dmg *= 2;
    return super.receive(hit);
  }
  react() {}

  clearLines() { for (const l of this.lines) { l.removeFromParent(); l.geometry.dispose(); l.material.dispose(); } this.lines = []; }

  update(dt) {
    const g = this.game, b = this.boss, M = this.mesh;
    this.tickCommon(dt);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) M.userData.skin.emissive.set(0x6a0a08); }
    if (!this.alive) { this.deadT = (this.deadT || 0) + dt; M.scale.setScalar(3.2 * Math.max(0.01, 1 - this.deadT * 2)); if (this.deadT > 0.5) this.removeMe = true; this.syncRig(); return; }
    if (b?.transitioning || b?.scripted || !b?.alive) { this.vel.set(0, 0, 0); this.syncRig(); return; }
    const t = g.player.alive ? g.player : g.companion;
    const ground = b.arena.y;
    if (this.stuckT > 0) {
      this.stuckT -= dt;
      this.pos.y += (ground + 0.5 - this.pos.y) * damp(10, dt);
      M.userData.curl(0.1);
      M.userData.eye.scale.setScalar(1.6 + Math.sin(g.time * 12) * 0.4);
      if (Math.random() < dt * 8) g.fx.aura(this.pos, 1.4, 0xffffff, 1, { h: 1, rise: 1 });
      if (this.stuckT <= 0) { this.cd = 1.2; M.userData.eye.scale.setScalar(1); }
      this.syncRig();
      return;
    }
    this.cd -= dt;
    const m = this.move;
    if (!m) {
      // hover beside the target, high enough to be out of easy reach
      const side = new THREE.Vector3(Math.cos(g.time * 0.5) * 5 * this.side, 0, Math.sin(g.time * 0.5) * 5);
      const want = new THREE.Vector3(t.pos.x + side.x, ground + 3.6 + Math.sin(g.time * 2) * 0.3, t.pos.z + side.z);
      const off = new THREE.Vector3(want.x - b.arena.x, 0, want.z - b.arena.z);
      if (off.length() > b.arenaR - 2) { off.setLength(b.arenaR - 2); want.x = b.arena.x + off.x; want.z = b.arena.z + off.z; }
      this.pos.lerp(want, damp(2.2, dt));
      this.yaw += ((Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z)) - this.yaw) * damp(4, dt);
      M.userData.curl(0.3 + 0.1 * Math.sin(g.time * 3));
      if (this.cd <= 0) this.move = { name: Math.random() < 0.6 ? 'slam' : 'swipe', t: 0, step: 0, hit: new Set() };
      this.syncRig();
      return;
    }
    m.t += dt;
    if (m.name === 'slam') {
      if (m.step === 0) {
        if (!m.at) { m.at = t.pos.clone(); m.at.y = ground; g.fx.ring(m.at.clone().setY(ground + 0.1), HAND, 0.4, 3.6, 1.0, null, 0.9); g.audio.play('charge', { at: this.pos, pitch: 0.6, vol: 0.6 }); }
        this.pos.lerp(new THREE.Vector3(m.at.x, ground + 5, m.at.z), damp(6, dt));
        M.userData.curl(1);
        if (m.t > 1.0) { m.step = 1; m.t = 0; }
      } else {
        this.pos.y += (ground + 0.5 - this.pos.y) * damp(22, dt);
        if (m.t > 0.12 && !m.hitDone) {
          m.hitDone = true;
          blast(g, this, 'enemy', m.at.clone().setY(ground + 0.8), 3.6, { dmg: 30, knock: 10, launch: 6, poise: 80, type: 'heavy', unblockable: true, parryable: false, falloff: false });
          g.fx.ring(m.at.clone().setY(ground + 0.12), HAND, 0.5, 5, 0.5);
          g.fx.dust(m.at, 1.6, 0x3a1a14);
          g.audio.play('heavyHit', { at: m.at, pitch: 0.5 });
          g.shake(0.5, m.at);
          M.userData.curl(0);
          this.stuckT = 2.6;
          this.move = null;
          g.events.emit('handStuck');
        }
      }
    } else if (m.name === 'swipe') {
      if (m.step === 0) {
        if (!m.from) {
          const a = Math.atan2(t.pos.x - b.arena.x, t.pos.z - b.arena.z) + Math.PI / 2;
          const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
          m.from = t.pos.clone().addScaledVector(dir, -8).setY(ground + 1);
          m.to = t.pos.clone().addScaledVector(dir, 8).setY(ground + 1);
          const len = m.from.distanceTo(m.to);
          const geo = new THREE.BoxGeometry(2.6, 0.04, len); geo.translate(0, 0, len / 2);
          const l = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: HAND, transparent: true, opacity: 0.5, depthWrite: false }));
          l.position.set(m.from.x, ground + 0.08, m.from.z); l.rotation.y = Math.atan2(dir.x, dir.z);
          g.scene.add(l); this.lines.push(l);
        }
        this.pos.lerp(m.from, damp(5, dt));
        for (const l of this.lines) l.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 14));
        if (m.t > 0.9) { m.step = 1; m.t = 0; this.clearLines(); g.audio.play('swing', { at: this.pos, pitch: 0.5 }); }
      } else {
        const k = Math.min(1, m.t / 0.4);
        this.pos.copy(m.from).lerp(m.to, k);
        sweep(g, this, 'enemy', this.pos.clone().setY(ground + 0.3), this.pos.clone().setY(ground + 2), 1.4, { dmg: 22, knock: 9, poise: 60, type: 'heavy', unblockable: true, parryable: false }, m.hit);
        if (Math.random() < 0.5) g.fx.trail(this.pos.clone(), HAND, 0.8, 0.3);
        if (k >= 1) { this.move = null; this.cd = rand(1.4, 2.2); this.side *= -1; }
      }
    }
    this.syncRig();
  }

  syncRig() {
    if (!this.rig) return;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }

  die(hit) {
    const g = this.game;
    super.die(hit);
    this.clearLines();
    this.move = null;
    g.fx.flash(this.center, 0xff8a6a, 1, 6, 0.4);
    g.fx.burst(this.center, 70, HAND, { speed: 14, size: 0.5, tri: true });
    g.audio.play('explosion', { at: this.pos, size: 1 });
    g.shake(0.5, this.pos);
    this.boss?.onHandBroken?.(this);
  }

  dispose() { this.clearLines(); this.rig.dispose(); this.mesh.userData.dispose(); }
}
