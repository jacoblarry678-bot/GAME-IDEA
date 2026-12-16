import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';
import { makeHandMesh, raiseGrasps, HandPart } from './temple-enemies.js';

const RED = 0xff3a2a, EMBER = 0xff9a3a, DUST = 0xc8a070, LANTERN = 0xff6a4a;

/**
 * CORRUPTED BRADY — Chapter 5 boss (an original, non-canon take for this
 * alternate timeline). Brady touched the Devil's Hand to keep it away from the
 * Zero Point fragments; it took his arm, then the rest of him. Three phases:
 *   I.   The Grip: claw combos, Grasping Hands rising under you, a long reach
 *        that yanks you in, and a leap that lands where you stand.
 *   II.  Two Hands: the Hand leaves his arm and fights on its own (it has its
 *        own health). While it is whole, Brady takes a quarter damage. Its slam
 *        leaves it stuck in the floor (double damage). Break it and Brady is
 *        EXPOSED for a while, until the Hand pulls itself back together.
 *   III. Brady Fights Back: the Hand is back on his arm, bigger. The sanctum's
 *        ceiling comes down in pieces. Every so often Brady wins a moment of
 *        control and holds still: hit hard while he RESISTS (double damage).
 */
export class CorruptedBrady extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'Corrupted Brady', hp: 4200, radius: 0.65, height: 2.2, poise: 320 });
    this.isBoss = true;
    this.kind = 'brady';
    this.rig = new Rig(CHARACTER_LOOKS.corruptedBrady);
    game.scene.add(this.rig.root);
    this.rig.setGlow(1.4, RED);
    this.hand = makeHandMesh(0.55);
    this.hand.rotation.x = Math.PI / 2; // fingers down the arm
    this.hand.position.y = -0.12;
    this.rig.handR.add(this.hand);
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.66, 0.33];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(0, 16, -508);
    this.arenaR = opts.arenaR || 19;
    this.armor = 999;
    this.move = null;
    this.cd = 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.exposedT = 0;
    this.resistT = 0;
    this.resistCd = 12;
    this.stoneT = 3;
    this.handPart = null;
    this.reformT = 0;
    this.yank = null;
    this.deadT = 0;
  }

  get hpFrac() { return this.hp / this.maxHp; }
  get shielded() { return false; }
  get handOut() { return !!this.handPart?.alive; }
  get subtitle() {
    if (this.phase === 2) {
      if (this.exposedT > 0) return 'TWO HANDS — BRADY IS EXPOSED';
      if (this.handOut) return `TWO HANDS — break the Hand first (${Math.ceil(this.handPart.hpFrac * 100)}%)${this.handPart.stuck ? ' · IT IS STUCK' : ''}`;
      return 'TWO HANDS — the Hand is reforming';
    }
    if (this.phase === 3) return this.resistT > 0 ? 'BRADY FIGHTS BACK — HE IS RESISTING: HIT NOW' : 'BRADY FIGHTS BACK';
    return 'THE GRIP';
  }
  get dmgMul() { return this.phase === 3 ? 1.15 : 1; }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.state === 'defeated') return 'immune';
    if (this.phase === 2 && this.handOut && this.exposedT <= 0) {
      hit.dmg *= 0.25;
      if (hit.attacker === g.player && (!g._handTip || g.time - g._handTip > 6)) { g._handTip = g.time; g.popup('The Hand shields him — break the Hand first', 'warn'); }
    }
    if (this.exposedT > 0) hit.dmg *= 1.5;
    if (this.resistT > 0) { hit.dmg *= 2; if (hit.attacker?.team === 'hero' && hit.attacker.isPlayer !== false) g.events.emit('resistHit'); }
    const th = this.phaseThresholds[this.phase - 1];
    let trigger = false;
    if (th != null) {
      const floor = Math.ceil(this.maxHp * th);
      if (this.hp - hit.dmg * this.dmgTakenMul <= floor) { hit.dmg = Math.max(0, this.hp - floor); trigger = true; }
    }
    const r = super.receive(hit);
    if (trigger) g.onBossPhase(this, this.phase + 1);
    return r;
  }

  react() {
    if (this.poise <= 0 && this.state !== 'stunned') this.stagger(2);
  }

  stagger(t, msg = 'BRADY STAGGERS') {
    this.clearMarks();
    this.move = null;
    this.setState('stunned');
    this.stunT = t;
    this.poise = this.maxPoise;
    this.game.popup(msg, 'perfect');
    this.game.audio.play('roar', { at: this.pos, pitch: 1.1, vol: 0.5 });
  }

  parried() { this.move = null; this.setState('stunned'); this.stunT = 0.9; this.poise -= 60; }

  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null;
    this.yank = null;
    this.clearHazards(true);
    this.removeHandPart();
    this.setState('defeated');
    g.onBossDefeated(this, hit);
  }

  clearHazards(all = false) {
    const g = this.game;
    g.hazards.clear(this);
    this.clearMarks();
    this.yank = null;
    if (all) this.clearGrasps();
  }
  clearMarks() { if (this.move?.lines) { for (const l of this.move.lines) { l.removeFromParent(); l.geometry.dispose(); l.material.dispose(); } this.move.lines = null; } }
  clearGrasps() { for (const a of this.game.actors) if (a.isGrasp && a.owner === this && a.alive) { a.alive = false; a.phase = 'sink'; } }

  // ---------------------------------------------------------------- phase helpers (called by the game)
  /** Phase II: the Hand leaves his arm. */
  detachHand() {
    const g = this.game;
    this.phase = 2;
    this.hand.visible = false;
    this.exposedT = 0;
    this.spawnHandPart();
    g.fx.flash(this.center, RED, 0.8, 4, 0.4);
  }
  spawnHandPart() {
    const g = this.game;
    this.removeHandPart();
    const p = this.pos.clone().addScaledVector(this.forward, 2).setY(this.arena.y + 3);
    this.handPart = new HandPart(g, this, p);
    g.actors.push(this.handPart);
    g.fx.burst(p, 50, RED, { speed: 9, size: 0.45, tri: true });
    g.audio.play('roar', { at: p, pitch: 0.6, vol: 0.6 });
    this.hand.visible = false;
  }
  removeHandPart() { if (this.handPart) { if (this.handPart.alive) { this.handPart.alive = false; } this.handPart.removeMe = true; this.handPart = null; } }
  onHandBroken() {
    const g = this.game;
    if (!this.alive || this.phase !== 2) return;
    this.handPart = null;
    this.exposedT = 9;
    this.reformT = 0;
    this.stagger(2.6, 'THE HAND BREAKS — BRADY IS EXPOSED');
    g.events.emit('handBroken');
    g.profile.stat('handsBroken');
    g.talk([['brady', 'Ah — it let go. It LET GO. Hit me, quick, before it comes back!']]);
  }
  /** Phase III: Brady fights back. */
  fightBack() {
    this.phase = 3;
    this.removeHandPart();
    this.exposedT = 0;
    this.hand.visible = true;
    this.hand.scale.setScalar(0.75);
    this.resistCd = 9;
    this.resistT = 0;
    this.stoneT = 3;
    this.rig.setGlow(2.2, RED);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    this.tickYank(dt);
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.phase === 3) { this.tickStones(dt); this.tickResist(dt); }
    if (this.phase === 2 && !this.handOut && this.exposedT <= 0) {
      this.reformT += dt;
      if (this.reformT > 1) { this.reformT = 0; this.spawnHandPart(); g.popup('The Hand pulls itself back together', 'warn'); }
    }
    if (this.resistT > 0) {
      this.resistT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 8);
      this.hand.userData.curl(0.5 + 0.5 * Math.sin(g.time * 30));
      if (Math.random() < dt * 12) g.fx.aura(this.pos, 0.7, Math.random() < 0.5 ? 0xffffff : RED, 1, { h: this.height, rise: 2 });
      if (this.resistT <= 0) { this.cd = 0.5; this.setState('idle'); this.hand.userData.skin.emissive.set(0x6a0a08); }
      this.physics(dt);
      return this.finish(dt);
    }
    if (this.exposedT > 0) {
      this.exposedT -= dt;
      if (this.state === 'stunned') { this.stunT -= dt; this.rig.pose(P.hit(), 6); this.physicsDamp(dt, 6); if (this.stunT <= 0) this.setState('idle'); this.physics(dt); return this.finish(dt); }
      if (Math.random() < dt * 8) g.fx.aura(this.pos, 0.6, 0xffffff, 1, { h: this.height, rise: 1.5 });
    }
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (Math.random() < 0.3) g.fx.aura(this.pos, 0.6, 0xffffff, 1, { h: this.height });
      if (this.stunT <= 0) { this.setState('idle'); this.cd = 0.6; }
      this.physics(dt);
      return this.finish(dt);
    }
    const pl = g.player, c = g.companion;
    this.target = g.assists?.decoyFor(this.pos, 40) || (pl.alive ? pl : c?.alive ? c : null);
    this.cd -= dt;
    if (this.move) this.tickMove(dt);
    else this.think(dt);
    this.physics(dt);
    this.finish(dt);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  think(dt) {
    const g = this.game, t = this.target;
    if (!t) { this.rig.pose(P.idle(g.time), 6); this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(6, dt));
    const sp = this.phase === 3 ? 6.6 : this.phase === 2 ? 5.2 : 5.8;
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    // in phase II he keeps his distance while the Hand does the work
    const keep = this.phase === 2 && this.handOut ? 9 : 5.5;
    if (d > keep + 1) want.copy(toT).multiplyScalar(sp);
    else if (d < keep - 2.5) want.copy(toT).multiplyScalar(-sp * 0.6);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
    if (Math.random() < dt * 0.4) this.strafe *= -1;
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > this.arenaR - 2) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(6, dt);
    this.vel.z += (want.z - this.vel.z) * damp(6, dt);
    const s = Math.hypot(this.vel.x, this.vel.z);
    if (s > 0.6) { this.runPh += dt * (3 + s * 0.7); this.rig.pose(P.run(this.runPh, Math.min(1, s / 7), 0.14), 14); } else this.rig.pose(P.idle(g.time), 8);
    this.hand.userData.curl(0.4 + 0.15 * Math.sin(g.time * 3));
    if (this.cd <= 0) this.chooseMove(d);
  }

  chooseMove(d) {
    const g = this.game;
    let opts;
    const grasps = g.actors.filter((a) => a.isGrasp && a.alive && a.owner === this).length;
    if (this.phase === 2) {
      opts = ['lantern', 'lantern'];
      if (d < 4.5) opts.push('kicks', 'kicks');
      if (grasps < 3) opts.push('grasps');
    } else {
      opts = ['reach', 'leap'];
      if (d < 5) opts.push('combo', 'combo');
      if (grasps < (this.phase === 3 ? 5 : 3)) opts.push('grasps');
      if (d > 8) opts.push('reach', 'leap');
    }
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set() };
  }

  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.phase === 3 ? 0.7 : this.phase === 2 ? 1.0 : 1.05;
    this.cd = rand(base, base + 0.6) * rec;
    this.rig.setGlow(this.phase === 3 ? 2.2 : 1.4, RED);
  }

  windup(dt, dur, col = RED) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(8, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(1.4 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.5) this.game.fx.aura(this.pos, 0.7, col, 1, { h: this.height });
    return m.t / dur;
  }

  strike(dt, o) {
    const m = this.move, g = this.game;
    if (m.t < o.wind) { this.windup(dt, o.wind); this.rig.pose(sampleAnim(ANIMS[o.anim], (m.t / o.wind) * 0.35), 18); this.hand.userData.curl(0); return false; }
    const k = (m.t - o.wind) / o.act;
    this.rig.pose(sampleAnim(ANIMS[o.anim], Math.min(1, 0.35 + k * 0.65)), 26);
    this.hand.userData.curl(0.9);
    if (!m.swung) {
      m.swung = true;
      const f = this.forward, t = this.target;
      const dist = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : 0;
      if (dist > 2.4) { this.vel.x = f.x * (o.lunge || 9); this.vel.z = f.z * (o.lunge || 9); }
      g.audio.play('swing', { at: this.pos, pitch: 0.85 });
      g.fx.slash(this.center.addScaledVector(f, 1), this.yaw, RED, o.size || 1.4, o.tilt || 0);
      if (o.aoe) {
        const c = this.pos.clone().addScaledVector(f, 2);
        blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), o.aoe, { dmg: o.dmg * this.dmgMul, knock: 11, launch: 5, poise: 70, type: 'heavy', unblockable: true, parryable: false });
        g.fx.ring(c.clone().setY(this.pos.y + 0.12), RED, 0.5, o.aoe * 1.4, 0.45);
        g.fx.dust(c, 1.2, 0x3a1a14);
        g.audio.play('heavyHit', { at: c, pitch: 0.6 });
        g.shake(0.4, c);
      }
    }
    if (k < 0.6 && !o.aoe) melee(g, this, { range: o.range || 3, arc: o.arc || 2.4, dmg: o.dmg * this.dmgMul, knock: o.knock || 6, poise: o.dmg * 2, type: o.type || 'light' }, m.hit);
    else this.physicsDamp(dt, 10);
    return k >= 1;
  }

  /** A telegraphed line on the floor, from him toward an angle. */
  markLine(angle, len, width, col = RED) {
    const g = this.game, m = this.move;
    const geo = new THREE.BoxGeometry(width, 0.04, len); geo.translate(0, 0, len / 2);
    const l = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false }));
    l.position.set(this.pos.x, this.pos.y + 0.08, this.pos.z);
    l.rotation.y = angle;
    g.scene.add(l);
    (m.lines ||= []).push(l);
    return l;
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    switch (m.name) {
      case 'combo': {
        const seq = [['claw', 18, 0.45, 0, 0.3], ['heavySwing', 20, 0.22, 0, -0.5], ['smash', 28, 0.45, 3.4, 0]];
        const i = m.step;
        if (i >= seq.length) { this.physicsDamp(dt, 10); if (m.t > 0.45) this.endMove(); break; }
        const [anim, dmg, wind, aoe, tilt] = seq[i];
        if (this.strike(dt, { anim, wind, act: 0.28, dmg, aoe, tilt, knock: i === 1 ? 9 : 4, type: i === 1 ? 'heavy' : 'light', lunge: 9 })) { m.step++; m.t = 0; m.swung = false; m.hit.clear(); }
        break;
      }
      case 'kicks': {
        // phase II, without the Hand: plain, parryable strikes
        const seq = [['jab', 12, 0.35], ['cross', 14, 0.2], ['spinKick', 18, 0.3]];
        const i = m.step;
        if (i >= seq.length) { this.physicsDamp(dt, 10); if (m.t > 0.4) this.endMove(); break; }
        const [anim, dmg, wind] = seq[i];
        if (this.strike(dt, { anim, wind, act: 0.26, dmg, range: 2.6, knock: i === 2 ? 8 : 3, type: i === 2 ? 'heavy' : 'light', lunge: 7, size: 1 })) { m.step++; m.t = 0; m.swung = false; m.hit.clear(); }
        break;
      }
      case 'grasps': {
        if (m.t < 0.7) { this.windup(dt, 0.7); this.rig.pose(P.power(g.time), 12); this.hand.userData.curl(1); break; }
        if (!m.cast) {
          m.cast = true;
          const c = (t || g.player).pos.clone();
          const n = this.phase === 3 ? 4 : this.phase === 2 ? 2 : 3;
          raiseGrasps(g, c, n, { owner: this, bound: { x: this.arena.x, z: this.arena.z, r: this.arenaR + 3 }, dmg: 16 * this.dmgMul, life: 5 });
          g.audio.play('roar', { at: this.pos, pitch: 0.9, vol: 0.5 });
          this.hand.userData.curl(0);
        }
        if (m.t > 1.2) this.endMove();
        break;
      }
      case 'reach': {
        // the Hand stretches across the arena and yanks whoever it catches
        if (m.step === 0) {
          if (!m.lines) {
            m.angle = t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw;
            this.markLine(m.angle, 16, 1.6);
            g.audio.play('charge', { at: this.pos, pitch: 0.7, vol: 0.6 });
          }
          this.yaw = m.angle;
          this.windup(dt, 0.85);
          this.rig.pose(P.aim(), 14);
          this.hand.userData.curl(0);
          for (const l of m.lines) l.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 14));
          if (m.t > 0.85) {
            this.clearMarks();
            m.step = 1; m.t = 0;
            const dir = new THREE.Vector3(Math.sin(m.angle), 0, Math.cos(m.angle));
            const from = this.pos.clone().setY(this.pos.y + 1.2), to = from.clone().addScaledVector(dir, 16);
            g.fx.beam(from, to, 0.9, RED, 0.35);
            g.audio.play('swing', { at: this.pos, pitch: 0.5 });
            const hits = sweep(g, this, 'enemy', from, to, 1.0, { dmg: 22 * this.dmgMul, knock: 0, poise: 50, type: 'heavy', unblockable: true, parryable: false }, m.hit);
            for (const h of hits) if (h.res === 'hit' && (h.target === g.player || h.target === g.companion)) this.startYank(h.target);
          }
          break;
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.5), 10);
        if (m.t > 0.7) this.endMove();
        break;
      }
      case 'leap': {
        if (m.step === 0) {
          this.windup(dt, 0.5);
          this.rig.pose(P.land(), 12);
          if (m.t > 0.5) {
            m.step = 1; m.t = 0;
            const tt = t || g.player;
            m.at = tt.pos.clone();
            const off = new THREE.Vector3(m.at.x - this.arena.x, 0, m.at.z - this.arena.z);
            if (off.length() > this.arenaR) { off.setLength(this.arenaR); m.at.set(this.arena.x + off.x, m.at.y, this.arena.z + off.z); }
            m.from = this.pos.clone();
            g.hazards.burst({ pos: m.at, r: 4, delay: 0.95, color: RED, owner: this, spec: { dmg: 30 * this.dmgMul, knock: 10, launch: 8, poise: 80, type: 'heavy' } });
            g.audio.play('dodge', { at: this.pos, pitch: 0.5 });
          }
          break;
        }
        if (m.step === 1) {
          const k = Math.min(1, m.t / 0.95);
          this.pos.lerpVectors(m.from, m.at, k);
          this.pos.y = m.from.y + Math.sin(k * Math.PI) * 7;
          this.vel.set(0, 0, 0);
          this.rig.pose(P.jump(), 12);
          if (k >= 1) { m.step = 2; m.t = 0; this.pos.y = m.at.y; g.fx.dust(this.pos, 1.6, 0x3a1a14); g.shake(0.5, this.pos); }
          return;
        }
        this.rig.pose(P.land(), 10);
        this.physicsDamp(dt, 10);
        if (m.t > 0.6) this.endMove(1.1);
        break;
      }
      case 'lantern': {
        // his old flashlight, burning red now: a sweeping beam
        if (m.step === 0) {
          if (!m.lines) {
            m.a0 = (t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw) - 0.6 * this.strafe;
            m.a1 = m.a0 + 1.2 * this.strafe;
            this.markLine(m.a0, 18, 1.2, LANTERN);
            this.markLine(m.a1, 18, 1.2, LANTERN);
            g.audio.play('charge', { at: this.pos, pitch: 1.2, vol: 0.5 });
          }
          this.yaw = m.a0;
          this.windup(dt, 0.8, LANTERN);
          this.rig.pose(P.aim(), 14);
          for (const l of m.lines) l.material.opacity = 0.2 + 0.35 * Math.abs(Math.sin(g.time * 12));
          if (m.t > 0.8) { this.clearMarks(); m.step = 1; m.t = 0; g.audio.play('beam', { at: this.pos, dur: 0.9, vol: 0.6 }); }
          break;
        }
        const k = Math.min(1, m.t / 0.9);
        const a = m.a0 + (m.a1 - m.a0) * k;
        this.yaw = a;
        const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        const from = this.pos.clone().setY(this.pos.y + 1.3), to = from.clone().addScaledVector(dir, 18);
        if (!m.beam) m.beam = g.fx.beam(from, to, 0.7, LANTERN, 0.95);
        g.fx.placeBeam(m.beam, from, to);
        sweep(g, this, 'enemy', from, to, 0.8, { dmg: 18 * this.dmgMul, knock: 6, poise: 40, type: 'energy', unblockable: true, parryable: false }, m.hit);
        this.rig.pose(P.aim(), 14);
        if (k >= 1) this.endMove();
        break;
      }
      default: this.endMove();
    }
  }

  startYank(h) {
    const g = this.game;
    const dir = new THREE.Vector3(this.pos.x - h.pos.x, 0, this.pos.z - h.pos.z);
    const d = dir.length();
    if (d < 3) return;
    dir.normalize();
    const to = this.pos.clone().addScaledVector(dir, -2.2);
    to.y = g.col.groundHeight(to.x, to.z, this.pos.y + 1.5, 0.4);
    this.yank = { h, from: h.pos.clone(), to, t: 0 };
    if (h === g.player) { g.popup('YANKED', 'warn'); g.events.emit('yanked'); }
  }
  tickYank(dt) {
    const Y = this.yank;
    if (!Y) return;
    Y.t += dt;
    const k = Math.min(1, Y.t / 0.25);
    Y.h.pos.lerpVectors(Y.from, Y.to, k);
    Y.h.vel.set(0, 0, 0);
    if (Math.random() < 0.8) this.game.fx.trail(Y.h.center, RED, 0.5, 0.3);
    if (k >= 1) { Y.h.rootT = 0.5; this.yank = null; }
  }

  // ---------------------------------------------------------------- phase III extras
  tickStones(dt) {
    const g = this.game;
    this.stoneT -= dt;
    if (this.stoneT > 0) return;
    this.stoneT = rand(2.2, 3);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const who = i === 0 ? g.player : null;
      const a = Math.random() * Math.PI * 2, r = who ? rand(0, 2) : Math.sqrt(Math.random()) * this.arenaR;
      const c = who?.alive ? who.pos : this.arena;
      const p = new THREE.Vector3(c.x + Math.cos(a) * r, this.arena.y, c.z + Math.sin(a) * r);
      if (Math.hypot(p.x - this.arena.x, p.z - this.arena.z) > this.arenaR + 2) continue;
      g.hazards.burst({ pos: p, r: 2.2, delay: 1.25, color: EMBER, owner: this, spec: { dmg: 20 * this.dmgMul, knock: 6, poise: 50, type: 'heavy' },
        onFire: (h) => { g.fx.beam(h.pos.clone().setY(h.pos.y + 24), h.pos, 1.1, DUST, 0.25); g.fx.debrisBurst?.(h.pos.clone().setY(h.pos.y + 0.5), 8, 0x9a7656, new THREE.Vector3(0, 1, 0)); g.fx.dust(h.pos, 1, DUST); g.audio.play('crumble', { at: h.pos, pitch: 0.7, vol: 0.6, minGap: 80 }); } });
    }
  }
  tickResist(dt) {
    const g = this.game;
    if (this.resistT > 0 || this.state === 'stunned') return;
    this.resistCd -= dt;
    if (this.resistCd > 0 || this.move) return;
    this.resistCd = rand(12, 15);
    this.resistT = 4.5;
    this.clearMarks();
    this.move = null;
    this.vel.set(0, 0, 0);
    this.hand.userData.skin.emissive.set(0xffffff);
    g.popup('BRADY IS RESISTING THE HAND — HIT NOW', 'perfect');
    g.audio.play('heartbeat', { vol: 0.8 });
    g.talk([['brady', pick(["I've got it — I've GOT it — Colton, now!", 'Not… my… hand! Go, go, go!', 'Hold still, you stupid glove — hit it, Colton!'])]]);
    g.events.emit('bradyResist');
  }

  finish(dt) {
    const g = this.game;
    if (this.alive && Math.random() < 0.18) g.fx.burst(this.rig.handPos ? this.rig.handPos('R') : this.center, 1, RED, { speed: 2, size: 0.3 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearMarks();
    this.clearHazards(true);
    this.removeHandPart();
    this.hand.userData.dispose();
    this.rig.dispose();
  }
}
