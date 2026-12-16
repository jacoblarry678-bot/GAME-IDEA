import * as THREE from 'three';
import { Echo, ECHO_TYPES } from './echo.js';
import { P, ANIMS, sampleAnim } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';

/**
 * Chapter 3 — corrupted versions of Colton from timelines that broke. Each is
 * an elite (same framework as the Chapter 2 Echoes) built around one idea:
 *   Hollow Colton  — a mimic. He answers with the kind of attack you used last
 *                    (light, heavy or energy) and blocks any kind you repeat
 *                    three times in a row. Mix your attacks up.
 *   Burnout Colton — stuck in Maximum Power and burning up. Every move builds
 *                    heat; at full heat he overheats, stands stunned and takes
 *                    60% more damage. Survive the onslaught, then punish.
 *   Rift Colton    — blinks through portals. A purple afterimage marks where he
 *                    will reappear; after three blinks he is rift-sick and open.
 *                    He pulls Glitchlings through small rifts.
 */
Object.assign(ECHO_TYPES, {
  hollow: { name: 'Hollow Colton', hp: 880, speed: 6.6, poise: 190, armor: 30, look: 'hollowColton', color: 0xe8ecff, xp: 280, shards: 55, radius: 0.45, height: 1.85, tip: 'Hollow Colton copies you: he answers with the kind of attack you used last, and blocks any kind of attack you repeat three times in a row. Mix light (J), heavy (K) and energy (E) attacks.' },
  burnout: { name: 'Burnout Colton', hp: 980, speed: 5.8, poise: 260, armor: 50, look: 'burnoutColton', color: 0xff6a1a, xp: 280, shards: 55, radius: 0.48, height: 1.9, tip: 'Burnout Colton is stuck in Maximum Power. Every attack builds his HEAT; at 100% he overheats, stands stunned and takes 60% more damage. Survive, then punish.' },
  rift: { name: 'Rift Colton', hp: 820, speed: 7.0, poise: 170, armor: 24, look: 'riftColton', color: 0xc84cff, xp: 280, shards: 55, radius: 0.45, height: 1.85, tip: 'Rift Colton blinks through portals. A purple afterimage shows where he will reappear — dodge as he lands. After three blinks he is rift-sick: punish him then.' },
});

const TYPE_COL = { light: 0x8fd0ff, heavy: 0xffd04a, energy: 0x6ffff0 };

/** Find solid ground near `p` at about height `y` (variants never blink into the void). */
function groundSpot(g, p, y) {
  const gy = g.col.groundHeight(p.x, p.z, y + 1, 0.4);
  return Math.abs(gy - y) < 0.7 ? new THREE.Vector3(p.x, gy, p.z) : null;
}

// =================================================================== Hollow Colton
export class HollowColton extends Echo {
  constructor(game, opts) {
    super(game, 'hollow', opts);
    this.memory = [];
    this.mimic = 'light';
    this.readType = null;
    this.subtitle = 'MIMIC';
  }

  get hudText() { return `MIMIC — copying your ${this.mimic.toUpperCase()}${this.readType ? ` · has read your ${this.readType.toUpperCase()} attacks` : ''}`; }

  think(dt) { super.think(dt, 3.2); }

  receive(hit) {
    if (!this.alive) return 'immune';
    const g = this.game;
    if (hit.attacker && hit.attacker === g.player) {
      const type = hit.type || 'light';
      const m = this.memory;
      const read = m.length >= 3 && m.slice(-3).every((x) => x === type);
      if (read && this.state !== 'stunned') {
        this.readType = type;
        g.fx.burst(this.center.addScaledVector(this.forward, 0.6), 10, TYPE_COL[type], { speed: 5, size: 0.3 });
        g.audio.play('block', { at: this.pos, pitch: 1.2, minGap: 60 });
        if (!this._tip || g.time - this._tip > 5) { this._tip = g.time; g.popup(`He has read your ${type} attacks — switch it up`, 'warn'); }
        g.events.emit('mimicBlock', type);
        return 'blocked';
      }
      if (m[m.length - 1] !== type) { this.readType = null; if (m.length >= 2) g.events.emit('mimicMixed'); }
      m.push(type); if (m.length > 6) m.shift();
      this.mimic = type;
      this.rig.setGlow(1.8, TYPE_COL[type]);
    }
    return super.receive(hit);
  }

  chooseMove(d) {
    const want = { light: 'mirrorCombo', heavy: 'mirrorHeavy', energy: 'mirrorBlast' }[this.mimic];
    const opts = [want, want];
    if (d > 6) opts.push('blink');
    let m = pick(opts);
    if (m === 'mirrorCombo' && d > 9) m = 'blink';
    this.lastMove = m;
    this.startMove(m);
  }

  tickMove(dt) {
    const m = this.move, g = this.game, t = this.target;
    m.t += dt;
    const col = TYPE_COL[this.mimic];
    if (m.name === 'mirrorCombo') {
      // three quick hits, each parryable — your own light combo, played back
      const seq = [['jab', 10], ['cross', 12], ['spinKick', 16]];
      const i = m.step;
      if (i >= seq.length) { this.physicsDamp(dt, 10); if (m.t > 0.35) this.endMove(rand(1.0, 1.5)); return; }
      const [anim, dmg] = seq[i];
      if (this.tickStrike(dt, { anim, wind: i === 0 ? 0.42 : 0.14, act: 0.26, dmg, knock: i === 2 ? 9 : 3, range: 2.6, lunge: 9, pitch: 1.2, size: 1.0 })) { m.step++; m.t = 0; m.swung = false; m.hit.clear(); }
    } else if (m.name === 'mirrorHeavy') {
      // a charged uppercut, then a slam: your heavy attack, played back
      if (m.step === 0) {
        if (this.tickStrike(dt, { anim: 'uppercut', wind: 0.75, act: 0.4, dmg: 26, knock: 2, launch: 10, range: 2.8, lunge: 11, type: 'heavy', unblockable: true, parryable: false, size: 1.6, tilt: 1.3, pitch: 0.7 })) { m.step = 1; m.t = 0; }
      } else {
        this.rig.pose(sampleAnim(ANIMS.slam, Math.min(1, m.t / 0.5)), 20);
        this.physicsDamp(dt, 10);
        if (!m.boom && m.t > 0.3) {
          m.boom = true;
          const c = this.pos.clone().addScaledVector(this.forward, 1.6);
          blast(g, this, 'enemy', c.setY(c.y + 0.8), 3.2, { dmg: 18, knock: 10, poise: 50, type: 'heavy', unblockable: true, parryable: false });
          g.fx.ring(this.pos.clone().setY(this.pos.y + 0.15), col, 0.4, 4.5, 0.4);
          g.audio.play('heavyHit', { at: this.pos, pitch: 0.7 });
        }
        if (m.t > 0.8) this.endMove(rand(1.2, 1.7));
      }
    } else if (m.name === 'mirrorBlast') {
      // two energy blasts (parry to send them back)
      if (m.t < 0.45) { this.windup(dt, 0.45); this.rig.pose(P.cast(), 16); return; }
      this.rig.pose(sampleAnim(ANIMS.blast, Math.min(1, ((m.t - 0.45) % 0.35) / 0.35)), 30);
      if (t) this.faceTowards(t.pos.x, t.pos.z, damp(10, dt));
      while ((m.n || 0) < 2 && m.t >= 0.45 + (m.n || 0) * 0.35) {
        const from = this.rig.handPos('R');
        const aim = t ? t.center.add(t.vel.clone().multiplyScalar(0.2)) : from.clone().addScaledVector(this.forward, 10);
        const dir = aim.sub(from).normalize();
        g.projectiles.spawn({ pos: from, vel: dir.multiplyScalar(32), team: 'enemy', owner: this, dmg: 18, radius: 0.5, size: 0.6, life: 2.2, color: col, explode: 2.2, kind: 'shard', parryable: true, knock: 6 });
        g.audio.play('energy', { at: this.pos, pitch: 1.1, vol: 0.6 });
        m.n = (m.n || 0) + 1;
      }
      if (m.n >= 2 && m.t > 1.3) this.endMove(rand(1.0, 1.5));
    } else if (m.name === 'blink') {
      if (m.step === 0) {
        this.windup(dt, 0.35);
        this.rig.pose(P.dash(), 16);
        if (m.t > 0.35 && t) {
          const side = new THREE.Vector3(Math.cos(t.yaw), 0, -Math.sin(t.yaw)).multiplyScalar(Math.random() < 0.5 ? 2.2 : -2.2);
          const to = groundSpot(g, t.pos.clone().add(side), t.pos.y);
          if (to) { g.fx.burst(this.center, 16, col, { speed: 6, size: 0.35, tri: true }); this.pos.copy(to); this.faceTowards(t.pos.x, t.pos.z, 1); g.audio.play('portalEnter', { at: to, vol: 0.5, pitch: 1.3 }); }
          m.step = 1; m.t = 0;
        }
      } else if (this.tickStrike(dt, { anim: 'cross', wind: 0.22, act: 0.3, dmg: 16, knock: 7, range: 2.6, lunge: 6, pitch: 1.1 })) this.endMove(rand(1.0, 1.4));
    }
  }
}

// =================================================================== Burnout Colton
export class BurnoutColton extends Echo {
  constructor(game, opts) {
    super(game, 'burnout', opts);
    this.heat = 0;
    this.overheatT = 0;
    this.subtitle = 'BURNOUT';
    this.rig.setHairGlow(0xff7a2a, 2.4, 1.5);
    this.rig.eyeMat.emissiveIntensity = 3;
  }

  get hudText() { return this.overheatT > 0 ? 'OVERHEATED — PUNISH HIM' : `HEAT ${Math.round(this.heat)}%`; }

  think(dt) { super.think(dt, 3); }

  addHeat(n) {
    this.heat = Math.min(100, this.heat + n);
    if (this.heat >= 100) this.overheat();
  }

  overheat() {
    const g = this.game;
    this.heat = 0;
    this.move = null;
    this.setState('stunned');
    this.stun = 3.4; this.overheatT = 3.4;
    this.dmgTakenMul = 1.6;
    this.vel.set(0, this.vel.y, 0);
    this.rig.setHairGlow(0x3a1a0a, 0.3, 1);
    g.popup('BURNOUT COLTON OVERHEATED — PUNISH HIM', 'perfect');
    g.fx.burst(this.center, 40, 0xffb040, { speed: 9, size: 0.4 });
    g.audio.play('revert', { at: this.pos, pitch: 0.7 });
    g.events.emit('overheat', this);
  }

  react(hit) {
    if (this.overheatT > 0) return; // he stays down for the whole window
    super.react(hit);
  }

  update(dt) {
    if (this.overheatT > 0) {
      this.overheatT -= dt;
      this.stun = this.overheatT + 0.1;
      if (Math.random() < dt * 14) this.game.fx.aura(this.pos, 0.6, 0xc8c8c8, 1, { h: this.height + 0.4, rise: 2.4 });
      if (this.overheatT <= 0) { this.dmgTakenMul = 1; this.rig.setHairGlow(0xff7a2a, 2.4, 1.5); this.setState('idle'); this.cd = 0.8; }
    } else if (this.alive && Math.random() < dt * 6 * (0.4 + this.heat / 100)) this.game.fx.aura(this.pos, 0.5, 0xff6a1a, 1, { h: 2, size: 1 });
    super.update(dt);
  }

  chooseMove(d) {
    const opts = ['shockwave'];
    if (d < 6) opts.push('maxCombo', 'maxCombo');
    if (d >= 6) opts.push('maxBlast', 'flashStep', 'flashStep');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.startMove(m, { superArmor: true });
  }

  endMove(cd) { super.endMove(cd ?? rand(0.55, 0.95)); }

  tickMove(dt) {
    const m = this.move, g = this.game, t = this.target;
    m.t += dt;
    const C = this.T.color;
    if (m.name === 'maxCombo') {
      // three Maximum Power hits; each one releases a small shockwave
      const i = m.step;
      if (i >= 3) { this.physicsDamp(dt, 10); if (m.t > 0.3) { this.endMove(); this.addHeat(34); } return; }
      const anim = ['jab', 'cross', 'heavySwing'][i];
      const done = this.tickStrike(dt, { anim, wind: i === 0 ? 0.4 : 0.16, act: 0.28, dmg: i === 2 ? 22 : 14, knock: i === 2 ? 10 : 4, range: 2.8, lunge: 11, type: i === 2 ? 'heavy' : 'light', size: 1.4, pitch: 0.9 });
      if (m.swung && !m['w' + i]) {
        m['w' + i] = true;
        const c = this.center.addScaledVector(this.forward, 1.6);
        blast(g, this, 'enemy', c, 2.2, { dmg: 8, knock: 5, poise: 20, type: 'energy', parryable: false });
        g.fx.ring(c, C, 0.25, 2.6, 0.25, this.forward);
      }
      if (done) { m.step++; m.t = 0; m.swung = false; m.hit.clear(); }
    } else if (m.name === 'shockwave') {
      if (m.step === 0) {
        this.windup(dt, 0.55);
        this.rig.pose(P.charge(g.time), 16);
        if (m.t > 0.55) { m.step = 1; this.vel.y = 12; this.grounded = false; g.audio.play('swing', { at: this.pos, pitch: 0.6 }); }
      } else if (m.step === 1) {
        this.rig.pose(sampleAnim(ANIMS.slam, Math.min(0.6, (m.t - 0.55) * 1.2)), 18);
        if (this.vel.y < 0) this.vel.y -= 30 * dt;
        if (this.grounded && m.t > 0.75) {
          m.step = 2; m.t2 = m.t;
          const c = this.pos.clone();
          blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), 3.4, { dmg: 24, knock: 12, launch: 6, poise: 60, type: 'heavy', unblockable: true, parryable: false });
          g.hazards.wave({ pos: c, speed: 13, max: 15, dmg: 20, color: C, owner: this });
          g.fx.flash(c.clone().setY(c.y + 0.5), C, 0.6, 5, 0.4);
          g.audio.play('explosion', { at: c, size: 0.8 });
          g.shake(0.5, c);
        }
      } else {
        this.rig.pose(sampleAnim(ANIMS.slam, 0.9), 12);
        this.physicsDamp(dt, 12);
        if (m.t - m.t2 > 0.6) { this.endMove(); this.addHeat(34); }
      }
    } else if (m.name === 'maxBlast') {
      if (m.t < 0.6) { this.windup(dt, 0.6); this.rig.pose(P.cast(), 16); return; }
      if (!m.fired) {
        m.fired = true;
        const from = this.rig.handPos('R');
        const aim = t ? t.center.add(t.vel.clone().multiplyScalar(0.3)) : from.clone().addScaledVector(this.forward, 10);
        const dir = aim.sub(from).normalize();
        g.projectiles.spawn({ pos: from, vel: dir.multiplyScalar(30), team: 'enemy', owner: this, dmg: 26, radius: 0.9, size: 1.1, life: 2.4, color: C, explode: 3.2, kind: 'shard', parryable: true, knock: 10 });
        g.audio.play('energy', { at: this.pos, pitch: 0.7 });
        this.rig.pose(sampleAnim(ANIMS.blast, 0.6), 30);
      }
      if (m.t > 1.1) { this.endMove(); this.addHeat(30); }
    } else if (m.name === 'flashStep') {
      // a burning dash straight through you
      if (m.step === 0) {
        this.windup(dt, 0.45);
        this.rig.pose(P.dash(), 16);
        if (m.t > 0.45) { m.step = 1; m.t1 = m.t; m.dir = this.forward; g.audio.play('dodge', { at: this.pos, pitch: 0.8 }); }
        return;
      }
      const k = m.t - m.t1;
      if (k < 0.4) {
        this.vel.x = m.dir.x * 22; this.vel.z = m.dir.z * 22;
        this.rig.pose(P.dash(), 30);
        g.fx.trail(this.center, C, 0.6, 0.3);
        sweep(g, this, 'enemy', this.center.addScaledVector(m.dir, -1), this.center.addScaledVector(m.dir, 1.2), 1.3, { dmg: 22, knock: 11, poise: 40, type: 'heavy', parryable: false }, m.hit);
      } else {
        this.physicsDamp(dt, 12);
        if (k > 0.75) { this.endMove(); this.addHeat(22); }
      }
    }
  }
}

// =================================================================== Rift Colton
export class RiftColton extends Echo {
  constructor(game, opts) {
    super(game, 'rift', opts);
    this.blinks = 0;
    this.sickT = 0;
    this.subtitle = 'RIFT';
    this.marks = [];
  }

  get hudText() { return this.sickT > 0 ? 'RIFT-SICK — PUNISH HIM' : `BLINKS ${this.blinks}/3`; }

  think(dt) { super.think(dt, 6.5); }

  update(dt) {
    if (this.sickT > 0) {
      this.sickT -= dt;
      this.stun = this.sickT + 0.1;
      if (Math.random() < dt * 12) this.game.fx.burst(this.center, 2, this.T.color, { speed: 3, size: 0.3, tri: true });
      if (this.sickT <= 0) { this.dmgTakenMul = 1; this.setState('idle'); this.cd = 0.6; }
    }
    super.update(dt);
  }

  react(hit) { if (this.sickT > 0) return; super.react(hit); }

  chooseMove(d) {
    if (this.blinks >= 3) return this.riftSick();
    const g = this.game;
    const minions = g.actors.filter((a) => a.team === 'enemy' && a.alive && !a.isElite && !a.isBoss).length;
    const opts = ['blinkStrike', 'blinkStrike', 'portalVolley'];
    if (minions < 2 && (!this.lastSummon || g.time - this.lastSummon > 14)) opts.push('summon', 'summon');
    let m = pick(opts);
    if (m === this.lastMove && m !== 'blinkStrike' && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.startMove(m);
  }

  riftSick() {
    const g = this.game;
    this.blinks = 0;
    this.setState('stunned');
    this.stun = 2.8; this.sickT = 2.8;
    this.dmgTakenMul = 1.5;
    this.vel.set(0, this.vel.y, 0);
    g.popup('RIFT COLTON IS RIFT-SICK — PUNISH HIM', 'perfect');
    g.audio.play('glitch', { at: this.pos, pitch: 0.6 });
    g.events.emit('riftSick', this);
  }

  tickMove(dt) {
    const m = this.move, g = this.game, t = this.target;
    m.t += dt;
    const C = this.T.color;
    if (m.name === 'blinkStrike') {
      if (m.step === 0) {
        // pick the exit and show it: a purple afterimage where he will land
        if (!m.dest && t) {
          const behind = t.forward.multiplyScalar(-2.2);
          const side = new THREE.Vector3(t.forward.z, 0, -t.forward.x).multiplyScalar(2.2);
          for (const off of [behind, side, side.clone().negate(), behind.clone().negate()]) {
            const to = groundSpot(g, t.pos.clone().add(off), t.pos.y);
            if (to) { m.dest = to; break; }
          }
          if (!m.dest) { this.endMove(0.5); return; }
          m.mark = g.fx.ring(m.dest.clone().setY(m.dest.y + 0.08), C, 0.75, 1.6, 0.75, null, 0.9);
          g.fx.beam(m.dest.clone(), m.dest.clone().setY(m.dest.y + 3), 0.5, C, 0.75);
          g.audio.play('charge', { at: m.dest, pitch: 1.6, vol: 0.4 });
        }
        this.windup(dt, 0.75);
        this.rig.pose(P.charge(g.time), 16);
        if (m.t > 0.75 && m.dest) {
          g.fx.burst(this.center, 18, C, { speed: 6, size: 0.35, tri: true });
          this.pos.copy(m.dest); this.vel.set(0, 0, 0);
          if (t) this.faceTowards(t.pos.x, t.pos.z, 1);
          g.fx.burst(this.center, 18, C, { speed: 6, size: 0.35, tri: true });
          g.audio.play('portalEnter', { at: m.dest, pitch: 1.2, vol: 0.6 });
          this.blinks++;
          g.events.emit('riftBlink', this);
          m.step = 1; m.t = 0; m.swung = false;
        }
        return;
      }
      if (this.tickStrike(dt, { anim: 'spinKick', wind: 0.2, act: 0.32, dmg: 20, knock: 8, range: 2.8, arc: 3.2, lunge: 4, pitch: 1.2, size: 1.3 })) this.endMove(rand(0.7, 1.1));
    } else if (m.name === 'portalVolley') {
      // three small portals open around you and fire one bolt each
      if (m.step === 0) {
        m.step = 1;
        m.spots = [];
        const c = (t || this).pos;
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + Math.random();
          const p = new THREE.Vector3(c.x + Math.cos(a) * 6.5, c.y + 1.4, c.z + Math.sin(a) * 6.5);
          m.spots.push(p);
          g.fx.ring(p, C, 1.0, 1.2, 1.0, new THREE.Vector3(c.x - p.x, 0, c.z - p.z).normalize(), 0.9);
        }
        g.audio.play('portalOpen', { at: c, pitch: 1.5, vol: 0.5 });
      }
      this.windup(dt, 1.0);
      this.rig.pose(P.cast(), 16);
      if (m.t > 1.0 && !m.fired) {
        m.fired = true;
        for (const p of m.spots) {
          const aim = t ? t.center : p.clone();
          const dir = aim.sub(p).normalize();
          g.projectiles.spawn({ pos: p.clone(), vel: dir.multiplyScalar(26), team: 'enemy', owner: this, dmg: 14, radius: 0.4, size: 0.5, life: 1.6, color: C, kind: 'shard', parryable: true, knock: 4 });
        }
        g.audio.play('bolt', { at: this.pos, pitch: 1.3 });
      }
      if (m.t > 1.5) this.endMove(rand(0.9, 1.3));
    } else if (m.name === 'summon') {
      if (m.t < 0.8) { this.windup(dt, 0.8); this.rig.pose(P.power(g.time), 14); return; }
      if (!m.done) {
        m.done = true;
        this.lastSummon = g.time;
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          const p = groundSpot(g, this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 3.5, 0, Math.sin(a) * 3.5)), this.pos.y) || this.pos.clone();
          g.spawnEnemy('glitchling', p, { fromRift: true });
        }
        g.popup('Rift Colton pulled Glitchlings through', 'warn');
      }
      if (m.t > 1.3) this.endMove(rand(0.8, 1.2));
    }
  }
}

export const VARIANT_CLASSES = { hollow: HollowColton, burnout: BurnoutColton, rift: RiftColton };
