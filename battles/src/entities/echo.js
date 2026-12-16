import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';

/**
 * Echoes — alternate-timeline versions of Battle City's fighters, dragged in
 * by the second Zero Point fragment (Chapter 2, non-canon). Each one is an
 * elite with a health bar, telegraphed moves and one clear weakness:
 *   Echo Zander — Maximum Strength. Haymakers, ground-pound shockwaves, and he
 *                 tears chunks out of the street to throw. Parry the chunk to
 *                 send it back; dodge the haymaker to punish the recovery.
 *   Echo Gabe   — Rapid combat. Dash-in combos, zig-zag flurries and knife
 *                 throws. Parry any hit of a combo to break it and stun him.
 *   Echo Mason  — Defence and heavy attacks. A frontal guard stops light hits
 *                 and blasts: break it with heavy attacks or Atomic Zero, or
 *                 hit him from behind. His shield charge leaves him winded.
 */
export const ECHO_TYPES = {
  zander: { name: 'Echo Zander', hp: 950, speed: 4.6, poise: 240, armor: 45, look: 'echoZander', color: 0xff5a2a, xp: 220, shards: 45, radius: 0.6, height: 2.1, tip: 'Echo Zander: dodge the haymaker, then punish. Parry (Q just before impact) a thrown chunk to send it back.' },
  gabe: { name: 'Echo Gabe', hp: 640, speed: 7.6, poise: 140, armor: 22, look: 'echoGabe', color: 0x2aff7a, xp: 220, shards: 45, radius: 0.45, height: 1.85, tip: 'Echo Gabe is fast. Block (Q) and parry any hit of his combo to break it and stun him.' },
  mason: { name: 'Echo Mason', hp: 1150, speed: 3.6, poise: 320, armor: 60, look: 'echoMason', color: 0xffb81a, xp: 260, shards: 55, radius: 0.65, height: 2.2, tip: 'Echo Mason\'s guard stops light hits and blasts from the front. Use heavy attacks (hold K), Atomic Zero, or hit him from behind. After a shield charge he is winded.' },
};

export class Echo extends Actor {
  constructor(game, kind, opts = {}) {
    const T = ECHO_TYPES[kind];
    super(game, { team: 'enemy', name: T.name, hp: Math.round(T.hp * (opts.hpMul || 1)), radius: T.radius, height: T.height, poise: T.poise });
    this.kind = kind; this.T = T;
    this.isElite = true;
    this.armor = T.armor;
    this.rig = new Rig(CHARACTER_LOOKS[T.look]);
    this.rig.setGlow(1.4, T.color);
    game.scene.add(this.rig.root);
    this.move = null;
    this.cd = 1.5;
    this.runPh = 0;
    this.strafe = 1;
    this.phaseThresholds = [];
    this.subtitle = 'ECHO';
    this.deadT = 0;
    this.glitchT = 0;
  }

  get hpFrac() { return this.hp / this.maxHp; }

  pickTarget() {
    const g = this.game;
    let best = null, bd = Infinity;
    for (const h of [g.player, g.companion]) {
      if (!h?.alive || !h.rig?.root.visible) continue;
      const d = h.pos.distanceTo(this.pos) * (h === g.player ? 0.7 : 1);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }

  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (!this.alive) return this.tickDead(dt);
    this.cd -= dt;
    if (!this.target?.alive || Math.random() < dt * 0.25) this.target = this.pickTarget();
    if (this.scripted) { this.physicsDamp(dt, 8); this.physics(dt); this.rig.pose(this.scripted.pose ? this.scripted.pose(g.time) : P.idle(g.time), 6); return this.finish(dt); }
    if (['hitstun', 'launched', 'down', 'stunned'].includes(this.state)) {
      this.move = null;
      this.stun -= dt; this.downT -= dt;
      this.rig.pose(this.state === 'down' ? P.down() : this.state === 'launched' ? P.fall(g.time) : P.hit(), 14);
      this.physicsDamp(dt, this.grounded ? 5 : 0.5);
      if ((this.state === 'hitstun' && this.stun <= 0) || (this.state === 'stunned' && this.stun <= 0) || (this.state === 'down' && this.downT <= 0 && this.grounded) || (this.state === 'launched' && this.grounded && this.stateT > 0.25)) { this.setState('idle'); this.cd = Math.max(this.cd, 0.5); }
      if (this.state === 'stunned' && Math.random() < 0.3) g.fx.aura(this.pos, 0.6, 0xffffff, 1, { h: this.height });
    } else if (this.move) this.tickMove(dt);
    else this.think(dt);
    this.physics(dt);
    this.finish(dt);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  /** Default footwork: close to `range`, strafe, then pick a move. */
  think(dt, range = 3.5) {
    const t = this.target;
    if (!t) { this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(7, dt));
    const sp = this.T.speed;
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    if (d > range + 2) want.copy(toT).multiplyScalar(sp);
    else if (d < range - 1.5) want.copy(toT).multiplyScalar(-sp * 0.5);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.45);
    if (Math.random() < dt * 0.5) this.strafe *= -1;
    this.vel.x += (want.x - this.vel.x) * damp(7, dt);
    this.vel.z += (want.z - this.vel.z) * damp(7, dt);
    if (this.cd <= 0) this.chooseMove(d);
  }

  startMove(name, extra = {}) { this.move = { name, t: 0, step: 0, hit: new Set(), ...extra }; }
  endMove(cd = rand(1.0, 1.7)) { this.move = null; this.cd = cd * (this.hpFrac < 0.4 ? 0.75 : 1); this.rig.setGlow(1.4, this.T.color); }

  /** Wind-up glow + face target; returns the phase fraction. */
  windup(dt, dur) {
    const m = this.move, t = this.target;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(9, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(1.4 + Math.min(1, m.t / dur) * 3, 0xffffff);
    if (m.t < dur && Math.random() < 0.5) this.game.fx.aura(this.pos, 0.5, this.T.color, 1, { h: this.height });
    return m.t / dur;
  }

  react(hit) {
    if (this.poise <= 0 && this.state !== 'stunned') return this.stagger(1.8);
    if (this.move?.superArmor) return;
    super.react(hit);
  }

  stagger(t) {
    this.move = null;
    this.setState('stunned');
    this.stun = t;
    this.poise = this.maxPoise;
    this.vel.set(0, 0, 0);
    this.rig.setGlow(1.4, this.T.color);
    this.game.popup(`${this.name.toUpperCase()} STAGGERED`, 'perfect');
    this.game.audio.play('roar', { at: this.pos, pitch: 1.4, vol: 0.5 });
  }

  parried() { this.stagger(1.2); }

  die(hit) {
    this.alive = false;
    this.move = null;
    this.setState('dead');
    this.game.hazards.clear(this);
    this.game.onEchoDefeated(this, hit);
  }

  tickDead(dt) {
    const g = this.game;
    this.deadT += dt;
    this.rig.pose(P.down(), 6);
    this.physicsDamp(dt, 4);
    this.physics(dt);
    if (Math.random() < 0.5) g.fx.burst(this.center, 3, this.T.color, { speed: 3, size: 0.3, tri: true });
    if (this.deadT > 1.6) {
      const k = Math.min(1, (this.deadT - 1.6) / 0.8);
      this.rig.root.scale.setScalar(Math.max(0.001, (this.rig.scale || 1) * (1 - k)));
      if (k >= 1) this.removeMe = true;
    }
    this.rig.update(dt);
    this.syncRig();
  }

  finish(dt) {
    const g = this.game;
    if (!this.move && this.state === 'idle') {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (!this.grounded) this.rig.pose(this.vel.y > 0 ? P.jump() : P.fall(g.time), 10);
      else if (sp > 0.6) { this.runPh += dt * (4 + sp * 0.9); this.rig.pose(P.run(this.runPh, Math.min(1.2, sp / 7), 0.15), 16); }
      else this.rig.pose(P.idle(g.time + this.id), 8);
    }
    // timeline glitch: brief positional stutters and colour sparks
    this.glitchT -= dt;
    if (this.glitchT <= 0) { this.glitchT = rand(0.8, 2.4); this.rig.body.position.x = rand(-0.12, 0.12); g.fx.burst(this.center, 4, this.T.color, { speed: 3, size: 0.25, tri: true }); }
    else this.rig.body.position.x *= Math.exp(-dt * 12);
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() { this.game.hazards?.clear(this); this.rig.dispose(); }

  // ---------------------------------------------------------------- shared moves
  /** A lunging melee strike: wind-up, lunge, hit window. */
  tickStrike(dt, o) {
    const m = this.move, g = this.game;
    if (m.t < o.wind) { this.windup(dt, o.wind); this.rig.pose(sampleAnim(ANIMS[o.anim], (m.t / o.wind) * 0.35), 20); return false; }
    const k = (m.t - o.wind) / o.act;
    this.rig.pose(sampleAnim(ANIMS[o.anim], Math.min(1, 0.35 + k * 0.65)), 28);
    if (!m.swung) {
      m.swung = true;
      const f = this.forward;
      const t = this.target;
      const dist = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : 0;
      if (dist > 2.2) { this.vel.x = f.x * (o.lunge || 10); this.vel.z = f.z * (o.lunge || 10); }
      g.audio.play('swing', { at: this.pos, pitch: o.pitch || 0.85 });
      g.fx.slash(this.center.addScaledVector(f, 0.8), this.yaw, this.T.color, o.size || 1.3, o.tilt || 0);
      this.rig.setGlow(1.4, this.T.color);
    }
    if (k < 0.6) melee(g, this, { range: o.range || 2.8, arc: o.arc || 2.2, dmg: o.dmg, knock: o.knock || 6, launch: o.launch || 0, poise: o.dmg * 2, type: o.type || 'light', parryable: o.parryable !== false, unblockable: !!o.unblockable, propPower: o.dmg * 2, destroy: o.destroy || 0 }, m.hit);
    else this.physicsDamp(dt, 10);
    return k >= 1;
  }
}

// =================================================================== Echo Zander
export class EchoZander extends Echo {
  constructor(game, opts) { super(game, 'zander', opts); }

  chooseMove(d) {
    const opts = [];
    if (d < 5) opts.push('haymaker', 'haymaker');
    if (d >= 6) opts.push('hurl', 'hurl');
    opts.push('quake');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.startMove(m, { superArmor: m !== 'hurl' });
  }

  tickMove(dt) {
    const m = this.move, g = this.game;
    m.t += dt;
    if (m.name === 'haymaker') {
      if (this.tickStrike(dt, { anim: 'heavySwing', wind: 0.75, act: 0.45, dmg: 32, knock: 13, range: 3.2, lunge: 13, type: 'heavy', size: 1.7, tilt: 0.5, destroy: 30, pitch: 0.7 })) {
        // a whiffed haymaker leaves him open
        if (m.hit.size === 0) { this.setState('stunned'); this.stun = 1.1; this.move = null; this.cd = 1.4; g.popup('Opening!', 'perfect'); }
        else this.endMove();
      }
    } else if (m.name === 'quake') {
      if (m.step === 0) {
        this.windup(dt, 0.5);
        this.rig.pose(P.charge(g.time), 16);
        if (m.t > 0.5) { m.step = 1; this.vel.y = 13; this.grounded = false; g.audio.play('swing', { at: this.pos, pitch: 0.5 }); }
      } else if (m.step === 1) {
        this.rig.pose(sampleAnim(ANIMS.slam, Math.min(0.6, (m.t - 0.5) * 1.2)), 18);
        if (this.vel.y < 0) this.vel.y -= 30 * dt;
        if (this.grounded && m.t > 0.7) {
          m.step = 2; m.t2 = m.t;
          const c = this.pos.clone();
          blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), 3.4, { dmg: 26, knock: 12, launch: 6, poise: 60, type: 'heavy', unblockable: true, parryable: false, destroy: 40 });
          g.hazards.wave({ pos: c, speed: 12, max: this.hpFrac < 0.5 ? 18 : 14, dmg: 22, color: this.T.color, owner: this });
          g.fx.dust(c, 2.5); g.fx.flash(c.clone().setY(c.y + 0.5), this.T.color, 0.6, 5, 0.4);
          g.audio.play('explosion', { at: c, size: 0.8 }); g.audio.play('heavyHit', { at: c, pitch: 0.6 });
          g.shake(0.6, c);
          g.city.damageSphere(c, 4, 40, {});
        }
      } else {
        this.rig.pose(sampleAnim(ANIMS.slam, 0.9), 12);
        this.physicsDamp(dt, 12);
        if (m.t - m.t2 > 0.8) this.endMove(rand(1.2, 1.8));
      }
    } else if (m.name === 'hurl') {
      const t = this.target;
      if (m.step === 0) {
        // tear a chunk out of the street (or the nearest wall)
        m.step = 1;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0x3a3634, roughness: 0.9, flatShading: true, emissive: 0xff5a2a, emissiveIntensity: 0.25 }));
        g.scene.add(rock); m.rock = rock;
        let src = this.pos.clone();
        for (const dir of [this.forward.multiplyScalar(-1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]) {
          const hit = g.col.raycast(this.center, dir, 7, true);
          if (hit) { src = new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z); g.city.damageSphere(src, 2.2, 120, { dir }); break; }
        }
        g.fx.debrisBurst?.(src, 8, 0x5a5654);
        g.fx.dust(this.pos, 1.2);
        g.audio.play('crumble', { at: this.pos });
      }
      if (m.step === 1) {
        this.rig.pose(P.power(g.time), 14);
        if (t) this.faceTowards(t.pos.x, t.pos.z, damp(8, dt));
        this.physicsDamp(dt, 10);
        const hand = this.pos.clone().setY(this.pos.y + this.height + 0.9);
        m.rock.position.copy(hand); m.rock.rotation.x += dt * 3; m.rock.rotation.y += dt * 2;
        if (m.t > 0.95) {
          m.step = 2;
          g.scene.remove(m.rock); m.rock.geometry.dispose(); m.rock.material.dispose(); m.rock = null;
          const from = hand.clone();
          const aim = t ? t.center.clone().add(t.vel.clone().multiplyScalar(0.25)) : from.clone().addScaledVector(this.forward, 10);
          const dir = aim.sub(from).normalize();
          g.projectiles.spawn({ pos: from, vel: dir.multiplyScalar(26), team: 'enemy', owner: this, dmg: 30, radius: 0.9, size: 1.5, life: 3, color: 0xff7a3a, explode: 3.4, destroy: 70, knock: 11, kind: 'shard', parryable: true });
          g.audio.play('swing', { at: this.pos, pitch: 0.5 });
          this.rig.pose(sampleAnim(ANIMS.cross, 0.7), 30);
        }
      } else if (m.step === 2) {
        this.physicsDamp(dt, 10);
        if (m.t > 1.4) this.endMove(rand(0.9, 1.4));
      }
    }
  }

  dispose() {
    if (this.move?.rock) { this.game.scene.remove(this.move.rock); this.move.rock = null; }
    super.dispose();
  }
}

// =================================================================== Echo Gabe
export class EchoGabe extends Echo {
  constructor(game, opts) { super(game, 'gabe', opts); }

  think(dt) { super.think(dt, 6); }

  chooseMove(d) {
    const opts = [];
    if (d < 9) opts.push('rush', 'rush');
    opts.push('flurry');
    if (d > 5) opts.push('knives');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.startMove(m);
  }

  parried() {
    if (this.move?.name === 'rush') { this.game.popup('COMBO BROKEN', 'perfect'); this.stagger(2.2); }
    else this.stagger(1.2);
  }

  tickMove(dt) {
    const m = this.move, g = this.game, t = this.target;
    m.t += dt;
    if (m.name === 'rush') {
      if (m.step === 0) {
        this.windup(dt, 0.4);
        this.rig.pose(P.dash(), 16);
        if (m.t > 0.4) { m.step = 1; m.t1 = m.t; g.audio.play('dodge', { at: this.pos, pitch: 1.3 }); }
        return;
      }
      if (m.step === 1) {
        // dash in
        const f = this.forward;
        this.vel.x = f.x * 19; this.vel.z = f.z * 19;
        this.rig.pose(P.dash(), 30);
        g.fx.trail(this.center, this.T.color, 0.4, 0.25);
        const d = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : 0;
        if (d < 2.2 || m.t - m.t1 > 0.5) { m.step = 2; m.hitN = 0; m.ht = 0; this.vel.set(0, this.vel.y, 0); }
        return;
      }
      // four fast hits, each parryable
      const anims = ['jab', 'cross', 'jab', 'spinKick'];
      const per = 0.24;
      m.ht += dt;
      const i = m.hitN;
      if (i >= 4) { if (m.ht > 0.4) this.endMove(rand(1.1, 1.6)); this.physicsDamp(dt, 10); return; }
      if (t) this.faceTowards(t.pos.x, t.pos.z, damp(12, dt));
      this.rig.pose(sampleAnim(ANIMS[anims[i]], Math.min(1, m.ht / per)), 32);
      if (!m['h' + i] && m.ht > per * 0.4) {
        m['h' + i] = true; m.hit.clear();
        g.audio.play('swing', { at: this.pos, pitch: 1.3 });
        g.fx.slash(this.center.addScaledVector(this.forward, 0.6), this.yaw, this.T.color, 0.9, (i % 2 ? -1 : 1) * 0.3);
        melee(g, this, { range: 2.5, arc: 2.0, dmg: i === 3 ? 16 : 10, knock: i === 3 ? 9 : 2, poise: 15, parryable: true }, m.hit);
      }
      if (m.ht >= per) { m.hitN++; m.ht = 0; }
    } else if (m.name === 'flurry') {
      // three zig-zag dashes through the target's position
      if (m.step === 0) {
        this.windup(dt, 0.55);
        this.rig.pose(P.charge(g.time), 16);
        if (m.t > 0.55) { m.step = 1; m.n = 0; m.dt0 = m.t; m.from = this.pos.clone(); m.aimAt = (t?.pos || this.pos).clone(); }
        return;
      }
      const dashDur = 0.22;
      const k = (m.t - m.dt0) / dashDur;
      if (k < 1) {
        const side = (m.n % 2 ? 1 : -1) * 3;
        const dir = new THREE.Vector3(m.aimAt.x - m.from.x, 0, m.aimAt.z - m.from.z).normalize();
        const perp = new THREE.Vector3(dir.z, 0, -dir.x);
        const to = m.aimAt.clone().addScaledVector(dir, 4).addScaledVector(perp, side);
        const p0 = this.pos.clone();
        this.pos.lerpVectors(m.from, to, Math.min(1, k)); this.pos.y = p0.y;
        this.yaw = Math.atan2(to.x - m.from.x, to.z - m.from.z);
        this.rig.pose(P.dash(), 30);
        g.fx.trail(this.center, this.T.color, 0.5, 0.3);
        sweep(g, this, 'enemy', p0.clone().setY(p0.y + 1), this.center, 1.2, { dmg: 14, knock: 6, poise: 20, parryable: false }, m.hit);
      } else {
        m.n++; m.hit.clear();
        g.audio.play('swing', { at: this.pos, pitch: 1.5 });
        if (m.n >= 3) { this.endMove(rand(1.2, 1.8)); return; }
        m.from = this.pos.clone(); m.dt0 = m.t; m.aimAt = (t?.pos || m.aimAt).clone();
      }
    } else if (m.name === 'knives') {
      if (m.step === 0) {
        // back-flip away, then throw
        const f = this.forward;
        this.vel.set(-f.x * 9, 8, -f.z * 9); this.grounded = false;
        m.step = 1;
        g.audio.play('dodge', { at: this.pos });
      } else if (m.step === 1) {
        this.rig.pose(P.jump(), 16);
        if (t) this.faceTowards(t.pos.x, t.pos.z, damp(10, dt));
        if (m.t > 0.45) {
          m.step = 2;
          for (const off of [-0.25, 0, 0.25]) {
            const from = this.center;
            const dir = (t ? t.center.sub(from) : this.forward).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), off);
            g.projectiles.spawn({ pos: from, vel: dir.multiplyScalar(34), team: 'enemy', owner: this, dmg: 12, radius: 0.35, size: 0.4, life: 1.6, color: this.T.color, kind: 'shard', parryable: true, knock: 3 });
          }
          g.audio.play('energy', { at: this.pos, pitch: 1.6, vol: 0.6 });
          this.rig.pose(sampleAnim(ANIMS.blast, 0.6), 30);
        }
      } else if (m.t > 1.0 && this.grounded) this.endMove(rand(0.7, 1.2));
    }
  }
}

// =================================================================== Echo Mason
export class EchoMason extends Echo {
  constructor(game, opts) {
    super(game, 'mason', opts);
    this.guardMax = 220; this.guard = this.guardMax; this.guardBroken = 0;
    this.guardMesh = new THREE.Mesh(new THREE.CircleGeometry(1.25, 6), new THREE.MeshBasicMaterial({ color: 0xffc84a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.guardMesh.position.set(0, 1.3, 1.0);
    this.rig.root.add(this.guardMesh);
  }

  think(dt) { super.think(dt, 3.2); }

  receive(hit) {
    if (!this.alive) return 'immune';
    const g = this.game;
    const atk = hit.attacker;
    const winded = this.state === 'stunned' || this.move?.name === 'winded' || this.guardBroken > 0;
    const frontal = hit.dir ? -(hit.dir.x * this.forward.x + hit.dir.z * this.forward.z) > 0.25 : true;
    const piercing = hit.type === 'heavy' || hit.unblockable || atk?.form === 'atomic' || atk?.overT > 0 && hit.type === 'heavy';
    if (frontal && !winded && !this.move?.open) {
      if (!piercing) {
        g.fx.burst(this.center.addScaledVector(this.forward, 0.9), 8, 0xffc84a, { speed: 5, size: 0.3 });
        g.audio.play('block', { at: this.pos, pitch: 0.8, minGap: 60 });
        if (!this._tip || g.time - this._tip > 6) { this._tip = g.time; g.popup('Guarded — heavy attacks, Atomic Zero or hit him from behind', 'warn'); }
        this.guard = Math.max(0, this.guard - hit.dmg * 0.15);
        if (this.guard <= 0) this.breakGuard();
        return 'blocked';
      }
      // heavy hits grind the guard down and only half gets through
      this.guard -= hit.dmg * (atk?.form === 'atomic' ? 2 : 1.2);
      hit.dmg *= 0.5;
      if (this.guard <= 0) this.breakGuard();
    }
    if (this.guardBroken > 0) hit.dmg *= 1.4;
    return super.receive(hit);
  }

  breakGuard() {
    const g = this.game;
    this.guard = 0; this.guardBroken = 6;
    this.guardMesh.visible = false;
    this.stagger(2.4);
    g.fx.flash(this.center, 0xffc84a, 0.6, 4, 0.4);
    g.fx.burst(this.center, 40, 0xffc84a, { speed: 10, size: 0.4, tri: true });
    g.audio.play('glitch', { at: this.pos });
    g.popup('GUARD BROKEN', 'perfect');
    g.events.emit('guardBreak');
  }

  update(dt) {
    if (this.guardBroken > 0) {
      this.guardBroken -= dt;
      if (this.guardBroken <= 0) { this.guard = this.guardMax; this.guardMesh.visible = true; }
    }
    this.guardMesh.material.opacity = 0.12 + 0.2 * (this.guard / this.guardMax);
    super.update(dt);
  }

  chooseMove(d) {
    const t = this.target;
    // something camping his back gets shoved off
    if (t && d < 3.2) {
      const to = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
      if (to.dot(this.forward) < -0.2) return this.startMove('shove');
    }
    const opts = ['slam'];
    if (d > 5) opts.push('charge', 'charge');
    if (d < 4) opts.push('slam');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.5) m = pick(opts);
    this.lastMove = m;
    this.startMove(m, { superArmor: true });
  }

  tickMove(dt) {
    const m = this.move, g = this.game, t = this.target;
    m.t += dt;
    if (m.name === 'slam') {
      if (this.tickStrike(dt, { anim: 'smash', wind: 0.95, act: 0.5, dmg: 34, knock: 12, range: 3.4, arc: 2.6, lunge: 8, type: 'heavy', unblockable: true, parryable: false, size: 1.8, destroy: 40, pitch: 0.6 })) this.endMove(rand(1.3, 1.9));
      if (m.swung && !m.boom) {
        m.boom = true;
        const c = this.pos.clone().addScaledVector(this.forward, 2);
        g.hazards.wave({ pos: c, speed: 10, max: 9, dmg: 18, color: this.T.color, owner: this });
        g.fx.dust(c, 1.6); g.shake(0.45, c);
        g.audio.play('heavyHit', { at: c, pitch: 0.6 });
      }
    } else if (m.name === 'charge') {
      if (m.step === 0) {
        this.windup(dt, 0.8);
        this.rig.pose(P.block(), 16);
        if (m.t > 0.8) { m.step = 1; m.t1 = m.t; g.audio.play('roar', { at: this.pos, pitch: 0.9, vol: 0.6 }); }
      } else if (m.step === 1) {
        const f = this.forward;
        this.vel.x = f.x * 16; this.vel.z = f.z * 16;
        this.rig.pose(P.block(), 24);
        g.fx.trail(this.center, this.T.color, 0.6, 0.3);
        const p = this.center;
        sweep(g, this, 'enemy', p.clone().addScaledVector(f, -1), p.clone().addScaledVector(f, 1.4), 1.4, { dmg: 26, knock: 14, launch: 4, poise: 60, type: 'heavy', unblockable: true, parryable: false }, m.hit);
        g.props.damageSphere(p, 2, 120, f);
        const wall = g.col.raycast(p, f, 1.6, true);
        if (m.t - m.t1 > 1.2 || wall) {
          if (wall) { g.city.damageSphere(new THREE.Vector3(wall.point.x, wall.point.y, wall.point.z), 2.5, 90, { dir: f }); g.shake(0.5, p); g.audio.play('heavyHit', { at: p }); }
          // winded: guard down and open to attacks from any side
          this.move = { name: 'winded', t: 0, open: true };
          this.vel.set(0, this.vel.y, 0);
          g.popup('Mason is winded — hit him!', 'perfect');
        }
      }
    } else if (m.name === 'winded') {
      this.rig.pose(P.hit(), 8);
      this.physicsDamp(dt, 10);
      this.guardMesh.visible = false;
      if (m.t > 1.6) { this.guardMesh.visible = this.guardBroken <= 0; this.endMove(rand(1.0, 1.4)); }
    } else if (m.name === 'shove') {
      if (m.t < 0.3) { this.rig.pose(P.charge(g.time), 20); this.physicsDamp(dt, 10); this.rig.setGlow(3, 0xffffff); }
      else if (!m.done) {
        m.done = true;
        const c = this.center;
        blast(g, this, 'enemy', c, 3.4, { dmg: 14, knock: 11, poise: 40, type: 'heavy', parryable: false });
        g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), this.T.color, 0.4, 4, 0.35);
        g.audio.play('heavyHit', { at: c, pitch: 0.8 });
        if (t) this.faceTowards(t.pos.x, t.pos.z, 1);
      } else if (m.t > 0.7) this.endMove(rand(0.6, 1.0));
    }
  }

  dispose() { this.guardMesh.geometry.dispose(); this.guardMesh.material.dispose(); super.dispose(); }
}

export const ECHO_CLASSES = { zander: EchoZander, gabe: EchoGabe, mason: EchoMason };
