import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep, hostiles, applyHit } from '../combat/combat.js';
import { FORMS } from '../data/forms.js';

const FORM_HAIR = { maxpower: [0x7fd0ff, 1.6, 1.45], atomic: [0x6ffff0, 2.6, 1.7], corrupted: [0xc070ff, 2.4, 1.6], afterlife: [0x8fd8ff, 2.4, 1.6], omnigod: [0xffffff, 3.2, 1.8], forgottengod: [0xeef2ff, 2.6, 1.6] };
import { clamp, wrapAngle, damp, rand } from '../core/util.js';
import { makeHandMesh } from './temple-enemies.js';

/**
 * Colton Benton — the playable character in this build.
 * Ground + aerial light combos, charged heavies and finishers, dodge with
 * perfect-dodge slow motion, block/parry/counter, energy blasts, portal blink
 * and portal pairs, the Maximum Power transformation, two ultimates (one per
 * form) and a team combination attack with Isaiah.
 */
const ATK = {
  L1: { anim: 'jab', dur: 0.34, hit: [0.1, 0.18], spec: { range: 2.4, arc: 1.9, dmg: 14, knock: 2.2, poise: 10 }, lunge: 6, chain: 0.15, next: 'L2', fin: 'portalKick', sfx: 'swing', tilt: 0.2 },
  L2: { anim: 'cross', dur: 0.36, hit: [0.11, 0.19], spec: { range: 2.4, arc: 1.9, dmg: 16, knock: 2.6, poise: 12 }, lunge: 6, chain: 0.16, next: 'L3', fin: 'portalKick', sfx: 'swing', tilt: -0.2 },
  L3: { anim: 'spinKick', dur: 0.5, hit: [0.17, 0.32], spec: { range: 2.8, arc: Math.PI * 2, dmg: 20, knock: 5, poise: 22 }, lunge: 3, chain: 0.3, next: 'L4', fin: 'riftSlam', sfx: 'swing', tilt: 0 },
  L4: { anim: 'palm', dur: 0.62, hit: [0.2, 0.28], spec: { range: 3.3, arc: 1.6, dmg: 30, knock: 13, poise: 45, destroy: 16, propPower: 40 }, lunge: 8, chain: 0.42, next: 'L1', fin: 'riftSlam', sfx: 'energy', wave: true, tilt: 0 },
  H: { anim: 'heavySwing', dur: 0.62, hit: [0.24, 0.34], spec: { range: 2.9, arc: 2.6, dmg: 32, knock: 9, poise: 40, destroy: 22, propPower: 45, type: 'heavy' }, lunge: 5, chain: 0.45, next: 'L1', sfx: 'swing', heavy: true, tilt: 0.5 },
  launcher: { anim: 'uppercut', dur: 0.55, hit: [0.18, 0.3], spec: { range: 2.6, arc: 1.9, dmg: 34, launch: 11.5, knock: 1, poise: 40, type: 'heavy' }, lunge: 4, jumpAfter: 11, sfx: 'swing', heavy: true, tilt: 1.4 },
  breaker: { anim: 'slam', dur: 0.75, hit: [0.32, 0.38], aoe: { r: 5.5, dmg: 62, knock: 15, poise: 80, destroy: 70, type: 'heavy' }, sfx: 'heavyHit', heavy: true },
  portalKick: { anim: 'spinKick', dur: 0.56, blink: 6, hit: [0.22, 0.34], spec: { range: 3, arc: Math.PI * 2, dmg: 36, knock: 11, poise: 45, type: 'heavy' }, sfx: 'swing', heavy: true },
  riftSlam: { anim: 'smash', dur: 0.72, hit: [0.32, 0.38], aoe: { r: 4.6, dmg: 46, knock: 12, poise: 60, destroy: 45, type: 'heavy' }, sfx: 'heavyHit', heavy: true },
  counter: { anim: 'heavySwing', dur: 0.5, behind: true, hit: [0.14, 0.24], spec: { range: 3.2, arc: Math.PI * 2, dmg: 50, knock: 12, poise: 90, type: 'heavy' }, sfx: 'heavyHit', heavy: true },
  A1: { anim: 'airKickA', dur: 0.3, hit: [0.08, 0.16], spec: { range: 2.6, arc: 2.4, dmg: 12, knock: 1, poise: 10, juggle: 4.2, vrange: 2.6 }, air: true, chain: 0.12, next: 'A2', sfx: 'swing', tilt: 0.6 },
  A2: { anim: 'airKickB', dur: 0.3, hit: [0.08, 0.16], spec: { range: 2.6, arc: 2.4, dmg: 13, knock: 1, poise: 10, juggle: 4.2, vrange: 2.6 }, air: true, chain: 0.12, next: 'A3', sfx: 'swing', tilt: -0.6 },
  A3: { anim: 'airSpin', dur: 0.45, hit: [0.14, 0.3], spec: { range: 2.9, arc: Math.PI * 2, dmg: 20, knock: 7, poise: 30, spike: true, vrange: 2.8 }, air: true, chain: 0.3, next: 'A1', sfx: 'swing', tilt: 0 },
};

export class Player extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'hero', name: opts.name || 'Colton', hp: opts.hp || 300, radius: 0.42, height: 1.8, poise: 60 });
    this.rig = new Rig(opts.look || CHARACTER_LOOKS.colton);
    game.scene.add(this.rig.root);
    if (opts.auraLight === false) this.aura = { intensity: 0, color: new THREE.Color(), position: new THREE.Vector3() };
    else {
      // lives in the scene (not the rig) so hiding the rig on a character switch never changes the
      // scene's light count, which would force every material to recompile
      this.aura = new THREE.PointLight(0x7fc8ff, 0, 9, 2);
      game.scene.add(this.aura);
    }
    this.level = 1; this.xp = 0;
    this.baseHp = opts.hp || 300;
    this.maxEnergy = 100; this.energy = 100; this.energyDelay = 0;
    this.charge = 0; this.ult = 0; this.team2 = 0;
    this.form = 'base'; this.exhausted = 0;
    this.omniLevel = 0; this.omniXp = 0; this.omniCrown = null;
    // Forgotten God (Chapter 11)
    this.fgCrown = null; this.fadeT = 0; this.unseenT = 0; this.unseenCd = 0; this.strikeReady = false;
    this.action = null;
    this.buffer = {};
    this.jumps = 0; this.airDodge = false;
    this.blocking = false; this.blockT = 0; this.parryWindow = 0; this.counterT = 0;
    this.dodging = false; this.dodgeT = 0; this.dodgeCd = 0; this.perfectCd = 0;
    this.portalHold = -1; this.aiming = false; this.blinkCd = 0;
    this.shield = 0; this.shieldT = 0;
    this.lockTarget = null;
    this.locked = false; // cinematic control lock
    this.invuln = false;
    this.runPh = 0; this.landT = 0; this.stepAcc = 0;
    this.lastCombatT = -99;
    this.comboFinisherReady = false;
    this.stats = { hits: 0, perfectDodges: 0, parries: 0, blinks: 0, portals: 0 };
    this.dmgMul = 1; this.meleeMul = 1; this.energyMul = 1;
    // per-character kit data (Isaiah's controller overrides these)
    this.kit = 'colton';
    this.atkTable = ATK;
    this.blockArc = 0.3; this.chipMul = 0.12;
    this.shieldMax = 90;
    this.hitColor = 0x5aa8ff;
    this.speaker = 'colton';
    this.pulseCd = 0;
  }

  get F() { return FORMS[this.form]; }
  get costMul() { return 1 - 0.15 * (this.game.upgrades?.tier('stabilizer') || 0); }
  get chargeMul() { return 1 + 0.2 * (this.game.upgrades?.tier('capacitor') || 0); }

  /** Level + workshop upgrades → health, energy and damage multipliers. */
  recalcStats() {
    const up = (id) => this.game.upgrades?.tier(id) || 0;
    const frac = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.maxHp = Math.round((this.baseHp + (this.level - 1) * 20) * (1 + 0.1 * up('suit')));
    if (this.alive) this.hp = Math.max(1, Math.min(this.maxHp, Math.round(this.maxHp * frac)));
    this.maxEnergy = 100 + 12 * up('cell');
    this.dmgMul = (1 + (this.level - 1) * 0.03) * (this.game.choices?.raylee === 'absorb' ? 1.1 : 1) * (1 + 0.08 * up('anchor'));
    this.meleeMul = 1 + 0.08 * up('gauntlets');
    this.energyMul = 1 + 0.12 * up('lens');
    this.shieldMax = 90 * (1 + 0.25 * up('matrix'));
  }
  get transformed() { return this.form !== 'base'; }
  /** Atomic Zero and Corrupted Colton share the spread blast, pulse and wide overdrive. */
  get atomicLike() { return this.form === 'atomic' || this.form === 'corrupted'; }

  // ------------------------------------------------------------------ input helpers
  pressed(a) { return this.game.input.pressed(a); }
  down(a) { return this.game.input.down(a); }
  buffered(a, win = 0.28) { const t = this.buffer[a]; return t != null && this.game.realTime - t < win; }
  consume(a) { delete this.buffer[a]; }

  spend(n) {
    if (this.game.infiniteEnergy) return true;
    if (this.energy < n) { this.game.popup('Not enough energy', 'warn'); this.game.audio.play('ui_deny'); return false; }
    this.energy -= n;
    this.energyDelay = 0.9;
    return true;
  }

  moveDir() {
    const ax = this.game.input.moveAxis();
    const cy = this.game.camera.yaw;
    const fx = Math.sin(cy), fz = Math.cos(cy);
    const rx = -Math.cos(cy), rz = Math.sin(cy);
    const v = new THREE.Vector3(fx * ax.y + rx * ax.x, 0, fz * ax.y + rz * ax.x);
    return { v, mag: Math.min(1, Math.hypot(ax.x, ax.y)) };
  }

  /** Pick a target for melee assist: locked target, else nearest in front. */
  assistTarget(maxD = 7) {
    if (this.lockTarget?.alive && this.lockTarget.pos.distanceTo(this.pos) < maxD + 3) return this.lockTarget;
    const { v, mag } = this.moveDir();
    const dir = mag > 0.2 ? v.normalize() : this.forward;
    let best = null, bs = Infinity;
    for (const t of hostiles(this.game, 'hero')) {
      const d = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z);
      const dist = d.length();
      if (dist > maxD || Math.abs(t.pos.y - this.pos.y) > 4) continue;
      const dot = dist > 0.01 ? d.normalize().dot(dir) : 1;
      if (dot < 0.2) continue;
      const score = dist * (1.6 - dot);
      if (score < bs) { bs = score; best = t; }
    }
    return best;
  }

  // ------------------------------------------------------------------ main update
  update(dt) {
    const g = this.game, inp = g.input;
    this.tickCommon(dt);
    if (this.slowT > 0) this.slowT -= dt;
    if (this.rootT > 0) this.rootT -= dt; // a Grasping Hand holds you (Chapter 5)
    for (const a of ['light', 'heavy', 'jump', 'dodge', 'energy', 'transform', 'ultimate', 'team']) if (inp.pressed(a)) this.buffer[a] = g.realTime;
    this.tickMeters(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }

    if (!this.alive) { this.rig.pose(P.down(), 8); this.physicsDamp(dt, 6); this.physics(dt); this.finish(dt); return; }

    if (this.locked) { this.physicsDamp(dt, 10); this.physics(dt); this.finish(dt); return; }

    // reactions
    if (this.state === 'hitstun' || this.state === 'launched' || this.state === 'down') {
      this.tickReaction(dt);
      this.physics(dt);
      this.finish(dt);
      return;
    }

    this.dodgeCd -= dt; this.blinkCd -= dt; this.perfectCd -= dt; this.counterT -= dt; this.parryWindow -= dt; this.pulseCd -= dt;

    if (this.action) this.tickAction(dt);
    else this.tickFree(dt);
    this.physics(dt);
    this.finish(dt);
  }

  tickMeters(dt) {
    const g = this.game;
    if (this.form === 'forgottengod') {
      // energy recharges as in Base Form; the price is Fading
      this.energyDelay -= dt;
      if (this.energyDelay <= 0) this.energy = Math.min(this.maxEnergy, this.energy + dt * 13);
      if (!this.locked && this.alive && !this.action?.kind?.match(/^(transform|unwrite)$/)) this.tickFading(dt);
    } else if (this.form === 'base') {
      this.energyDelay -= dt;
      if (this.exhausted > 0) this.exhausted -= dt;
      if (this.energyDelay <= 0) this.energy = Math.min(this.maxEnergy, this.energy + dt * (this.exhausted > 0 ? 5 : 13));
    } else if (this.form === 'corrupted') {
      // feeds on health instead of energy; energy recharges as in Base Form
      this.energyDelay -= dt;
      if (this.energyDelay <= 0) this.energy = Math.min(this.maxEnergy, this.energy + dt * 13);
      if (!this.locked && !g.infiniteEnergy) this.hp -= this.maxHp * (this.F.hpDrain / 100) * dt * (g.choices?.raylee === 'absorb' ? 0.9 : 1);
      if (this.hp < this.maxHp * 0.15) { this.hp = Math.max(1, this.hp); this.revert(true); }
    } else if (!this.locked) {
      this.energy -= (this.form === 'omnigod' ? this.F.drain + 1.1 * this.omniLevel : this.F.drain) * dt * (g.infiniteEnergy ? 0 : 1) * (g.choices?.raylee === 'absorb' ? 0.9 : 1) * (1 - 0.1 * (g.upgrades?.tier('anchor') || 0)) * (this.form === 'afterlife' && g.afterlifeChoice === 'release' ? 0.75 : 1) * (this.form === 'omnigod' ? (g.omniDrainMul?.() ?? 1) : 1);
      if (this.energy <= 0) { this.energy = 0; this.revert(true); }
    }
    if (g.infiniteEnergy) this.energy = this.maxEnergy;
    if (this.unseenCd > 0) this.unseenCd -= dt;
    if (this.unseenT > 0) { this.unseenT -= dt; if (this.unseenT <= 0) this.endUnseen(); }
    if (this.shield > 0) { this.shieldT -= dt; if (this.shieldT <= 0) this.shield = 0; }
    // out-of-combat recovery
    if (g.time - this.lastCombatT > 6 && this.alive && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 14);
    // the team meter fills while Isaiah fights at your side
    if (g.companion?.alive && g.companion.enabled && g.inCombat) this.team2 = Math.min(100, this.team2 + dt * 2.2 * (g.choices?.raylee === 'restore' ? 1.25 : 1));
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  // ------------------------------------------------------------------ free movement
  tickFree(dt) {
    const g = this.game, F = this.F;
    const { v, mag } = this.moveDir();
    // Chapter 10: Erasers can make you FORGET an ability for a while
    const fg = g.forgetting, forgot = (ab) => fg?.has(ab);
    this.blocking = this.down('block') && this.grounded && !forgot('block');
    if (this.pressed('block')) { if (forgot('block')) this.forgotDeny('block'); else { this.parryWindow = 0.22; this.blockT = 0; } }
    if (this.blocking) this.blockT += dt;

    if (forgot('blink')) { if (this.pressed('portal')) this.forgotDeny('blink'); this.portalHold = -1; }
    else this.tickPortalInput(dt, v, mag);
    if (this.action) return;

    // Shift: tap = dodge, hold = sprint. In a fight the dodge fires on press.
    if (this.down('dodge')) this.dodgeHeld = (this.dodgeHeld || 0) + dt;
    if (forgot('dodge')) { if (g.inCombat && this.pressed('dodge')) this.forgotDeny('dodge'); }
    else if (g.inCombat && this.pressed('dodge') && this.dodgeCd <= 0) { this.startDodge(v, mag); return; }
    else if (!g.inCombat && g.input.released('dodge') && (this.dodgeHeld || 0) < 0.22 && this.dodgeCd <= 0) { this.dodgeHeld = 0; this.startDodge(v, mag); return; }
    if (!this.down('dodge')) this.dodgeHeld = 0;
    // touch: pushing the stick past its ring also sprints (the 'sprint' action)
    const sprint = ((this.down('dodge') && this.dodgeHeld > 0.22) || this.down('sprint')) && mag > 0.3 && !this.blocking && !this.aiming;
    let speed = (sprint ? 10.8 : 7) * F.speed * (this.slowT > 0 ? 0.45 : 1) * (this.rootT > 0 ? 0.08 : 1); // quicksand (Chapter 4), grasping hands (Chapter 5)
    if (this.blocking) speed = 1.8;
    if (this.aiming) speed = 3;
    const want = v.clone().normalize().multiplyScalar(speed * mag);
    const accel = this.grounded ? 14 : 4;
    // bounce caps (Chapter 6) throw you along an arc: no steering until it lands
    if (this.launchT > 0) { this.launchT -= dt; this.launchAge = (this.launchAge || 0) + dt; if (this.grounded && this.launchAge > 0.25) this.launchT = 0; }
    else {
      this.vel.x += (want.x - this.vel.x) * damp(accel, dt);
      this.vel.z += (want.z - this.vel.z) * damp(accel, dt);
    }
    if (mag > 0.1 && !this.blocking) {
      const targetYaw = this.aiming ? g.camera.yaw : Math.atan2(v.x, v.z);
      this.yaw += wrapAngle(targetYaw - this.yaw) * damp(this.grounded ? 14 : 6, dt);
    } else if (this.aiming || (this.blocking && this.lockTarget?.alive)) {
      const ty = this.aiming ? g.camera.yaw : Math.atan2(this.lockTarget.pos.x - this.pos.x, this.lockTarget.pos.z - this.pos.z);
      this.yaw += wrapAngle(ty - this.yaw) * damp(12, dt);
    }
    this.sprinting = sprint;

    if (this.grounded) { this.jumps = 0; this.airDodge = false; }
    if (this.buffered('jump', 0.15) && !this.blocking) {
      if (this.grounded || this.jumps < 2) {
        this.consume('jump');
        const first = this.grounded;
        this.vel.y = (first ? 9.6 : 8.8) * F.jump;
        this.grounded = false;
        this.jumps = first ? 1 : 2;
        if (!first) { g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), F.color, 0.3, 1.6, 0.35); g.audio.play('dodge', { at: this.pos, vol: 0.5, pitch: 1.4 }); }
        else g.audio.play('step', { at: this.pos, vol: 1.2 });
      }
    }

    if (this.aiming || this.blocking) {
      if (this.blocking && this.counterT > 0 && this.buffered('light')) { this.consume('light'); this.startAttack('counter'); }
      return;
    }
    // attacks
    if (this.buffered('light')) {
      this.consume('light');
      if (this.counterT > 0) this.startAttack('counter');
      else this.startAttack(this.grounded ? 'L1' : 'A1');
      return;
    }
    if (this.pressed('heavy') || this.buffered('heavy', 0.1)) {
      this.consume('heavy');
      if (!this.grounded) this.startDive();
      else this.startCharge();
      return;
    }
    if (this.buffered('energy')) { this.consume('energy'); if (forgot('energy')) this.forgotDeny('energy'); else this.startBlast(); return; }
    if (this.buffered('transform')) { this.consume('transform'); if (forgot('transform')) this.forgotDeny('transform'); else this.tryTransform(); return; }
    if (this.buffered('ultimate')) { this.consume('ultimate'); this.tryUltimate(); return; }
    if (this.buffered('team')) { this.consume('team'); if (forgot('team')) this.forgotDeny('team'); else this.tryTeam(); return; }
  }

  /** The button of a forgotten ability: a short reminder, not a silent failure. */
  forgotDeny(ab) {
    const g = this.game;
    if ((this._fdT || 0) > g.time) return;
    this._fdT = g.time + 0.8;
    g.audio.play('ui_deny', { vol: 0.5 });
    g.popup(`You can't remember how — ${Math.ceil(g.forgetting.t[ab] || 0)}s`, 'warn');
  }

  /** F: tap = blink, hold = aim a portal pair. */
  tickPortalInput(dt, v, mag) {
    const g = this.game;
    if (this.pressed('portal')) this.portalHold = 0;
    if (this.portalHold >= 0) {
      this.portalHold += dt;
      if (this.down('portal')) {
        if (this.portalHold > 0.22 && !this.aiming) { this.aiming = true; g.camera.setAim(true); }
      } else {
        if (this.aiming) this.openPortalAtAim(); else this.blink(v, mag);
        this.aiming = false; g.camera.setAim(false); this.portalHold = -1;
      }
    }
  }

  // ------------------------------------------------------------------ dodge
  startDodge(v, mag) {
    const g = this.game, F = this.F;
    if (!this.grounded && this.airDodge) return;
    if (this.form === 'forgottengod' && this.unseenCd <= 0) this.startUnseen();
    if (!this.grounded) this.airDodge = true;
    const dir = mag > 0.2 ? v.clone().normalize() : this.forward.multiplyScalar(-1);
    const flash = this.transformed;
    this.action = { kind: 'dodge', t: 0, dur: flash ? 0.26 : 0.32, dir, speed: flash ? 26 : 17.5 };
    this.dodging = true; this.dodgeT = 0;
    this.iframes = flash ? 0.26 : 0.27;
    this.dodgeCd = 0.38;
    if (mag > 0.2) this.yaw = Math.atan2(dir.x, dir.z);
    g.audio.play('dodge', { at: this.pos, pitch: flash ? 1.3 : 1 });
    g.fx.burst(this.pos.clone().setY(this.pos.y + 1), flash ? 26 : 10, F.color, { speed: 4, size: 0.3, tri: true });
  }

  perfectDodge() {
    if (this.perfectCd > 0) return;
    this.perfectCd = 2.5;
    const g = this.game;
    this.stats.perfectDodges++;
    g.slowmo(0.3, 1.5);
    this.energy = Math.min(this.maxEnergy, this.energy + 18);
    this.charge = Math.min(100, this.charge + 8);
    g.popup('PERFECT DODGE', 'perfect');
    g.audio.play('perfect');
    g.fx.ring(this.pos.clone().setY(this.pos.y + 1), 0x9fd0ff, 0.5, 6, 0.6, this.forward);
    g.events.emit('perfectDodge');
  }

  // ------------------------------------------------------------------ attacks
  startAttack(name) {
    const g = this.game;
    const def = this.atkTable[name];
    const tgt = this.assistTarget(def.blink ? 10 : 7);
    if (tgt) this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
    else { const { v, mag } = this.moveDir(); if (mag > 0.2) this.yaw = Math.atan2(v.x, v.z); }
    this.action = { kind: 'attack', name, def, t: 0, dur: def.dur / (this.transformed ? 1.12 : 1), hitSet: new Set(), target: tgt, fired: false };
    this.lastCombatT = g.time;
    if (def.air) { this.vel.y = Math.max(this.vel.y, 2.5); this.vel.x *= 0.3; this.vel.z *= 0.3; }
    if (def.blink && tgt) {
      // Portal Kick: step through a mini portal and appear beside the target
      const to = tgt.pos.clone().add(new THREE.Vector3(this.pos.x - tgt.pos.x, 0, this.pos.z - tgt.pos.z).normalize().multiplyScalar(1.6));
      this.teleportFx(this.pos.clone(), to);
      this.pos.copy(to); this.pos.y = Math.max(to.y, tgt.pos.y);
    }
    if (def.behind && tgt) {
      const behind = tgt.pos.clone().addScaledVector(tgt.forward, -1.6);
      this.teleportFx(this.pos.clone(), behind);
      this.pos.copy(behind);
      this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
      g.slowmo(0.35, 0.5);
      g.popup('COUNTER', 'perfect');
      this.counterT = 0;
    }
  }

  tickAttack(dt) {
    const g = this.game, a = this.action, def = a.def;
    const k = a.t / a.dur;
    this.rig.pose(sampleAnim(ANIMS[def.anim], Math.min(1, k)), 30);
    const hs = def.hit[0], he = def.hit[1];
    // lunge toward the target until the strike
    if (a.t < hs * a.dur && def.lunge && this.grounded) {
      const dist = a.target ? Math.hypot(a.target.pos.x - this.pos.x, a.target.pos.z - this.pos.z) : 99;
      const f = this.forward;
      const sp = dist > 1.6 ? def.lunge * this.F.speed : 0;
      this.vel.x = f.x * sp; this.vel.z = f.z * sp;
    } else if (this.grounded) this.physicsDamp(dt, 12);
    if (def.air) this.vel.y = Math.max(this.vel.y, k < 0.8 ? 0.6 : -2);
    if (!a.fired && k >= hs) {
      a.fired = true;
      g.audio.play(def.sfx || 'swing', { at: this.pos, pitch: rand(0.9, 1.1) * (this.transformed ? 0.85 : 1) });
      const chest = this.pos.clone().setY(this.pos.y + 1.1);
      const col = this.transformed ? 0xe8f6ff : this.F.color;
      if (!def.aoe) g.fx.slash(chest.clone().addScaledVector(this.forward, 0.6), this.yaw, col, def.heavy ? 1.3 : 1, def.tilt || 0);
      if (def.aoe) this.doAoe(def);
      if (def.wave || (this.transformed && !def.aoe)) this.energyWave(def);
    }
    if (a.fired && k <= he + 0.02 && def.spec) {
      const spec = { ...def.spec, dmg: def.spec.dmg * this.F.dmg, range: def.spec.range + (this.transformed ? 0.6 : 0) };
      melee(g, this, spec, a.hitSet);
    }
    if (def.jumpAfter && a.fired && !a.jumped && k > he) {
      a.jumped = true;
      if (a.hitSet.size) { this.vel.y = def.jumpAfter; this.grounded = false; this.jumps = 1; }
    }
    // chaining
    if (k >= (def.chain ?? def.dur * 0.5) / def.dur) {
      if (def.next && this.buffered('light', 0.35)) {
        this.consume('light');
        const nxt = def.air ? (this.grounded ? 'L1' : def.next) : this.grounded ? def.next : 'A1';
        return this.startAttack(nxt);
      }
      if (this.buffered('heavy', 0.3) && !def.heavy) {
        this.consume('heavy');
        if (!this.grounded) return this.startDive();
        return this.startAttack(def.fin || 'H');
      }
      if (this.buffered('dodge', 0.25) || (this.game.input.pressed('dodge'))) { const { v, mag } = this.moveDir(); this.consume('dodge'); this.action = null; return this.startDodge(v, mag); }
      if (this.buffered('energy', 0.3)) { this.consume('energy'); this.action = null; return this.startBlast(); }
    }
    a.t += dt;
    if (a.t >= a.dur) this.action = null;
  }

  energyWave(def) {
    const g = this.game;
    const p = this.pos.clone().setY(this.pos.y + 1.1).addScaledVector(this.forward, 0.8);
    const color = this.kit === 'isaiah' ? 0xffb050 : this.form === 'corrupted' ? 0xc070ff : this.form === 'atomic' ? 0x8ffff2 : this.form === 'afterlife' ? 0x6ad0ff : this.transformed ? 0xd8f0ff : 0x5aa8ff;
    g.projectiles.spawn({ pos: p, vel: this.forward.multiplyScalar(30), team: 'hero', owner: this, dmg: (def.wave ? 18 : 7) * this.F.dmg, radius: 0.7, size: def.wave ? 0.9 : 0.5, life: def.wave ? 0.35 : 0.16, color, pierce: true, knock: 6, destroy: def.wave ? 10 : 0 });
  }

  doAoe(def) {
    const g = this.game, A = def.aoe;
    const c = this.pos.clone().setY(this.pos.y + 0.6).addScaledVector(this.forward, 1.2);
    const mul = this.F.dmg;
    blast(g, this, 'hero', c, A.r * (this.transformed ? 1.25 : 1), { ...A, dmg: A.dmg * mul, destroy: A.destroy * mul }, this.action?.hitSet);
    g.fx.ring(c.clone().setY(this.pos.y + 0.15), this.F.color, 0.5, A.r * 1.6, 0.5);
    g.fx.ring(c.clone().setY(this.pos.y + 0.15), 0xffffff, 0.3, A.r, 0.35);
    g.fx.flash(c, this.F.color, 0.5, A.r * 0.6, 0.3, 0.7);
    g.fx.dust(c.clone().setY(this.pos.y), 1.6);
    g.fx.burst(c, 40, this.F.color, { speed: 12, size: 0.5, up: 0.5 });
    g.fx.light(c, this.F.color, 50, 0.4);
    g.audio.play('heavyHit', { at: c, vol: 1.2, pitch: 0.8 });
    g.audio.play('explosion', { at: c, vol: 0.6, size: 0.5 });
    g.shake(0.45, c);
  }

  startCharge() {
    this.action = { kind: 'charge', t: 0 };
    this.lastCombatT = this.game.time;
  }
  tickCharge(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    this.physicsDamp(dt, 12);
    this.rig.pose(P.charge(g.time), 18);
    if (a.t > 0.3 && !a.p1) { a.p1 = true; g.audio.play('charge', { pitch: 0.8 }); }
    if (a.t > 0.9 && !a.p2) { a.p2 = true; g.audio.play('charge', { pitch: 1.3 }); g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0xffffff, 0.5, 2.5, 0.4); }
    if (a.t > 0.25) g.fx.aura(this.pos, 0.6, a.t > 0.9 ? 0xffffff : this.F.color, 2, { h: 1.8 });
    const tgt = this.assistTarget(8);
    if (tgt) this.faceTowards(tgt.pos.x, tgt.pos.z, damp(10, dt));
    if (!this.down('heavy') || a.t > 1.5) {
      const name = a.t < 0.3 ? 'H' : a.t < 0.9 ? 'launcher' : 'breaker';
      this.action = null;
      this.startAttack(name);
    }
  }

  startDive() {
    this.action = { kind: 'dive', t: 0 };
    this.vel.set(this.forward.x * 4, 6, this.forward.z * 4);
    this.game.audio.play('swing', { at: this.pos, pitch: 0.7 });
  }
  tickDive(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    this.rig.pose(sampleAnim(ANIMS.slam, Math.min(1, a.t * 2.2)), 24);
    if (a.t > 0.18) this.vel.y = -32;
    g.fx.trail(this.pos.clone().setY(this.pos.y + 1), this.F.color, 0.5, 0.3);
    if (this.grounded && a.t > 0.18) {
      this.action = null;
      this.doAoe({ aoe: { r: 4.2 + Math.min(2, a.fallH || 0), dmg: 38, knock: 12, poise: 60, destroy: 40, type: 'heavy' } });
      this.landT = 0.25;
    }
    if (a.t > 3) this.action = null;
  }

  // ------------------------------------------------------------------ energy blast
  startBlast() {
    const g = this.game;
    if (this.form === 'forgottengod') return this.startErase();
    const mp = this.transformed;
    if (!this.spend(this.atomicLike ? 30 : mp ? 24 : 18)) return;
    const tgt = this.lockTarget?.alive ? this.lockTarget : this.assistTarget(30);
    if (tgt) this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
    else if (this.aimingAllowed !== false) this.yaw = g.camera.yaw;
    this.action = { kind: 'blast', t: 0, dur: 0.42, fired: false, target: tgt };
    this.lastCombatT = g.time;
  }
  tickBlast(dt) {
    const a = this.action, g = this.game;
    this.rig.pose(sampleAnim(ANIMS.blast, Math.min(1, a.t / a.dur)), 30);
    this.physicsDamp(dt, 10);
    if (!this.grounded) this.vel.y = Math.max(this.vel.y, -1);
    const hand = this.rig.handPos('R');
    if (!a.fired) g.fx.trail(hand, this.F.color, 0.5, 0.15);
    if (!a.fired && a.t > a.dur * 0.32) {
      a.fired = true;
      const mp = this.transformed;
      const from = hand.clone();
      let dir;
      if (a.target?.alive) dir = a.target.center.sub(from).normalize();
      else {
        dir = g.camera.aimDir(); if (dir.y < -0.3) dir.y = -0.3; dir.normalize();
        // in the Forgotten Dimension a blast fired at a wireframe finds it
        const dr = g.forgotten?.aimDraft(from, dir) || g.spored?.aimBurn(from, dir);
        if (dr) dir = dr.point.clone().sub(from).normalize();
      }
      const atomic = this.atomicLike, after = this.form === 'afterlife';
      if (this.form === 'omnigod') {
        // Omnipotent God: white triangles; from Level 6 a full volley
        const n = this.omniLevel >= 6 ? 3 + Math.floor((this.omniLevel - 6) / 2) : 2;
        for (let i = 0; i < n; i++) {
          const off = (i - (n - 1) / 2) * (n > 2 ? 0.14 : 0.1);
          const d2 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), off);
          g.projectiles.spawn({ pos: from.clone(), vel: d2.multiplyScalar(50), team: 'hero', owner: this, dmg: 36, radius: 0.8, size: 0.85, life: 1.8, color: 0xffffff, explode: 2.8, destroy: 55, knock: 8, pierce: true, tri: true, homing: a.target ? 2 : 0, target: a.target });
        }
        g.audio.play('energy', { at: this.pos, pitch: 1.3 });
        g.fx.flash(from, 0xffffff, 0.25, 1.1, 0.2);
        this.vel.addScaledVector(this.forward, -3);
        a.t += dt; if (a.t >= a.dur) this.action = null;
        return;
      }
      const shots = atomic ? [-0.22, 0, 0.22] : after ? [-0.09, 0.09] : [0];
      const bcol = this.form === 'corrupted' ? 0xc070ff : atomic ? 0x8ffff2 : after ? 0x38b6ff : mp ? 0xd8f0ff : 0x4a9bff;
      for (const off of shots) {
        const d2 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), off);
        if (after) { g.projectiles.spawn({ pos: from.clone(), vel: d2.multiplyScalar(48), team: 'hero', owner: this, dmg: 40, radius: 0.8, size: 0.9, life: 1.6, color: bcol, explode: 2.6, destroy: 50, knock: 8, pierce: true, tri: true, mark: true, homing: a.target ? 1.5 : 0, target: a.target }); continue; }
        g.projectiles.spawn({ pos: from.clone(), vel: d2.multiplyScalar(atomic ? 50 : mp ? 46 : 38), team: 'hero', owner: this, dmg: atomic ? 44 : mp ? 58 : 30, radius: mp ? 0.8 : 0.5, size: atomic ? 0.95 : mp ? 1.1 : 0.6, life: 2.2, color: bcol, explode: atomic ? 3.4 : mp ? 4.2 : 2.6, destroy: atomic ? 70 : mp ? 85 : 42, knock: mp ? 12 : 7, pierce: mp, homing: a.target && off === 0 ? 2.5 : 0, target: off === 0 ? a.target : null });
      }
      g.audio.play('energy', { at: this.pos, pitch: mp ? 0.75 : 1 });
      g.fx.flash(from, this.F.color, 0.2, 0.9, 0.2);
      g.fx.light(from, this.F.color, 25, 0.25);
      this.vel.addScaledVector(this.forward, -3);
    }
    a.t += dt;
    if (a.t >= a.dur) this.action = null;
  }

  // ------------------------------------------------------------------ portals
  teleportFx(from, to) {
    const g = this.game;
    for (const p of [from, to]) {
      const c = p.clone().setY(p.y + 1);
      g.fx.ring(c, 0x8a6cff, 0.2, 2.4, 0.35, this.forward);
      g.fx.burst(c, 22, 0x6aa0ff, { speed: 6, size: 0.4, tri: true });
    }
    g.audio.play('portalEnter', { at: to });
  }

  blink(v, mag) {
    const g = this.game;
    if (this.blinkCd > 0) return;
    if (!this.spend(Math.round(12 * this.costMul))) return;
    const dir = mag > 0.2 ? v.clone().normalize() : this.forward;
    const dist = this.transformed ? 13 : 9;
    const from = this.pos.clone();
    const o = this.pos.clone().setY(this.pos.y + 1);
    const hit = g.col.raycast(o, dir, dist + 0.6, true);
    const d = hit ? Math.max(0, hit.t - 0.8) : dist;
    this.pos.addScaledVector(dir, d);
    this.yaw = Math.atan2(dir.x, dir.z);
    this.iframes = Math.max(this.iframes, 0.2);
    this.blinkCd = 0.35;
    this.teleportFx(from, this.pos);
    this.stats.blinks++;
    g.events.emit('blink');
  }

  openPortalAtAim() {
    const g = this.game;
    const aim = g.camera.aimHit(95);
    if (!aim) { g.popup('No surface to anchor a portal', 'warn'); g.audio.play('ui_deny'); return; }
    if (!this.spend(Math.round(25 * this.costMul))) return;
    const fwd = this.forward;
    const aPos = this.pos.clone().addScaledVector(fwd, 2.4);
    aPos.y = g.col.groundHeight(aPos.x, aPos.z, this.pos.y + 0.5, 0.4);
    const p = aim.point;
    let bPos, bYaw;
    if (aim.normal.y > 0.5) {
      bPos = new THREE.Vector3(p.x, p.y, p.z);
      bYaw = g.camera.yaw;
      // keep the exit off the roof edge if possible
      bPos.addScaledVector(new THREE.Vector3(Math.sin(bYaw), 0, Math.cos(bYaw)), -0.6);
    } else {
      const n = new THREE.Vector3(aim.normal.x, 0, aim.normal.z).normalize();
      const top = aim.box?.maxY;
      if (top != null && top - p.y < Math.max(6, (top - this.pos.y) * 0.35) && top > this.pos.y + 2) {
        // aimed near the top of a wall: the exit opens on the roof, facing inward
        bPos = new THREE.Vector3(p.x, top, p.z).addScaledVector(n, -1.8);
        bPos.y = g.col.groundHeight(bPos.x, bPos.z, top + 1, 0.4);
        bYaw = Math.atan2(-n.x, -n.z);
      } else {
        bPos = new THREE.Vector3(p.x, p.y, p.z).addScaledVector(n, 1.3);
        bPos.y = g.col.groundHeight(bPos.x, bPos.z, p.y, 0.4);
        bYaw = Math.atan2(n.x, n.z);
      }
    }
    g.portals.closeAll('player');
    g.portals.open(aPos, this.yaw + Math.PI, bPos, bYaw, { owner: 'player', life: 14 });
    this.stats.portals++;
    g.events.emit('portalOpened', { bPos });
    this.action = { kind: 'cast', t: 0, dur: 0.35 };
  }

  onTeleport(tp) {
    this.game.camera.yaw += tp.dyaw;
    this.game.camera.snap();
    this.game.events.emit('portalTravel', tp);
  }

  // ------------------------------------------------------------------ transformation
  /**
   * T. Base: tap = Maximum Power, hold = Atomic Zero (once unlocked).
   * Maximum Power: tap = revert, hold = ascend to Atomic Zero. Atomic: tap = revert.
   */
  tryTransform() {
    const g = this.game;
    const atomicOk = !!g.unlocks.atomic;
    if (this.form === 'forgottengod') { this.revert(false); return; }
    // Level Cap (the Limit, Chapter 11): nothing above Maximum Power
    if (g.formCapped?.()) {
      if (this.form !== 'base') { this.revert(false); return; }
      if (this.exhausted > 0) { g.popup('Too exhausted to transform', 'warn'); g.audio.play('ui_deny'); return; }
      if (this.charge < 100 && !g.freeTransform) { g.popup('Transformation charge not full', 'warn'); g.audio.play('ui_deny'); return; }
      g.popup('LEVEL CAP — nothing above Maximum Power', 'warn');
      this.beginTransform('maxpower'); return;
    }
    if (this.form === 'omnigod' && this.omniLevel >= 12 && g.unlocks.forgottenGod) { this.action = { kind: 'gather', t: 0, from: 'omnigod' }; return; }
    if (this.form === 'afterlife' && g.unlocks.omnigod) { this.action = { kind: 'gather', t: 0, from: 'afterlife' }; return; }
    if (this.form === 'corrupted' || this.form === 'afterlife' || this.form === 'omnigod') { this.revert(false); return; }
    if (this.form === 'atomic') {
      if (g.unlocks.corrupted) { this.action = { kind: 'gather', t: 0, from: 'atomic' }; return; }
      this.revert(false); return;
    }
    if (this.form === 'maxpower') {
      if (!atomicOk) { this.revert(false); return; }
      this.action = { kind: 'gather', t: 0, from: 'maxpower' };
      return;
    }
    if (!g.unlocks.maxpower) { g.popup('Transformation locked — find the Zero Point fragment', 'warn'); g.audio.play('ui_deny'); return; }
    if (this.exhausted > 0) { g.popup('Too exhausted to transform', 'warn'); g.audio.play('ui_deny'); return; }
    // the Limit's last phase (Chapter 11): there is nothing left to climb, so Colton can just let go
    if (g.forgetAnywhere?.()) { this.action = { kind: 'gather', t: 0, from: 'let' }; return; }
    if (this.charge < 100 && !g.freeTransform) { g.popup('Transformation charge not full', 'warn'); g.audio.play('ui_deny'); return; }
    if (atomicOk) { this.action = { kind: 'gather', t: 0, from: 'base' }; return; }
    this.beginTransform('maxpower');
  }

  /** Holding T decides between the two forms (0.45 s). */
  tickGather(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    this.physicsDamp(dt, 10);
    this.rig.pose(P.charge(g.time), 16);
    if (a.t > 0.12) g.fx.aura(this.pos, 0.6, Math.random() < 0.5 ? 0x6ffff0 : 0xbfe6ff, 2, { h: 1.9, rise: 1 });
    const held = this.down('transform');
    if (a.from === 'omnigod' || a.from === 'let') {
      // Omnipotent God at Level Twelve: tap = revert, keep holding = LET GO (Forgotten God, Chapter 11)
      const need = a.from === 'let' ? 0.8 : 1.0;
      if (a.t > 0.25) { g.fx.aura(this.pos, 0.9, Math.random() < 0.5 ? 0xffffff : 0xdfe4f0, 2, { h: 2.4, rise: 1.6 }); if (Math.random() < dt * 4) g.glitch(0.2); }
      if (held && a.t >= 0.3 && !a.cue) { a.cue = true; g.popup('Keep holding to let go…', 'info'); }
      if (held && a.t >= need) return this.beginTransform('forgottengod');
      if (!held) {
        this.action = null;
        if (a.from === 'omnigod') this.revert(false);
        else if ((this.charge >= 100 || g.freeTransform) && g.unlocks.maxpower) this.beginTransform('maxpower');
        else g.popup(`Hold ${g.input?.touch?.active ? 'POWER' : 'T'} to let go`, 'info');
      }
      return;
    }
    if (a.from === 'afterlife') {
      // Gaming Afterlife: tap = revert, hold = ascend to Omnipotent God (Chapter 9)
      if (a.t > 0.2) g.fx.aura(this.pos, 0.8, 0xffffff, 2, { h: 2.2, rise: 1.4 });
      if (held && a.t >= 0.25 && !a.cue) { a.cue = true; g.popup('Keep holding to ascend…', 'info'); }
      if (held && a.t >= 0.7) {
        if (!g.infiniteEnergy && this.energy < 40) { this.action = null; g.popup('Need 40 energy to ascend to Omnipotent God', 'warn'); g.audio.play('ui_deny'); return; }
        this.energy -= g.infiniteEnergy ? 0 : 40;
        return this.beginTransform('omnigod');
      }
      if (!held) { this.action = null; this.revert(false); }
      return;
    }
    const afterOk = !!g.unlocks.afterlifeForm && a.from !== 'atomic';
    if (a.t > 0.5 && afterOk) g.fx.aura(this.pos, 0.7, 0x38b6ff, 2, { h: 2, rise: 1.2 });
    if (afterOk && held && a.t >= 0.45 && !a.cue) { a.cue = true; g.popup('Keep holding for the Gaming Afterlife…', 'info'); }
    if (afterOk && held && a.t >= 1.05) {
      if (a.from === 'maxpower' && !g.infiniteEnergy && this.energy < 30) { this.action = null; g.popup('Need 30 energy to reach the Gaming Afterlife', 'warn'); g.audio.play('ui_deny'); return; }
      if (a.from === 'maxpower') this.energy -= g.infiniteEnergy ? 0 : 30;
      return this.beginTransform('afterlife');
    }
    if (afterOk && !held && a.t >= 0.45) {
      if (a.from === 'maxpower' && !g.infiniteEnergy && this.energy < 25) { this.action = null; g.popup('Need 25 energy to reach Atomic Zero', 'warn'); g.audio.play('ui_deny'); return; }
      if (a.from === 'maxpower') this.energy -= g.infiniteEnergy ? 0 : 25;
      return this.beginTransform('atomic');
    }
    if (a.t >= 0.45 && held && a.from === 'atomic') {
      if (this.hp < this.maxHp * 0.35 && !g.infiniteEnergy) { this.action = null; g.popup('Too weak to hold the corruption (needs 35% health)', 'warn'); g.audio.play('ui_deny'); return; }
      return this.beginTransform('corrupted');
    }
    if (a.t >= 0.45 && held && !afterOk) {
      if (a.from === 'maxpower' && !g.infiniteEnergy && this.energy < 25) { this.action = null; g.popup('Need 25 energy to reach Atomic Zero', 'warn'); g.audio.play('ui_deny'); return; }
      if (a.from === 'maxpower') this.energy -= g.infiniteEnergy ? 0 : 25;
      return this.beginTransform('atomic');
    }
    if (!held) {
      this.action = null;
      if (a.from === 'maxpower' || a.from === 'atomic') this.revert(false);
      else this.beginTransform('maxpower');
    }
  }

  beginTransform(form) {
    const g = this.game;
    const fromBase = this.form === 'base';
    this.action = { kind: 'transform', t: 0, dur: fromBase ? 1.75 : 1.3, form, fromBase };
    this.invuln = true;
    this.vel.set(0, 0, 0);
    g.audio.play('transform', { pitch: form === 'atomic' ? 0.8 : form === 'corrupted' ? 0.6 : form === 'afterlife' ? 1.25 : form === 'omnigod' ? 1.5 : form === 'forgottengod' ? 0.4 : 1 });
    if (form === 'afterlife') this.extraLives = g.afterlifeChoice === 'remember' ? 2 : 1;
    g.events.emit('transformStart', { form });
  }

  tickTransform(dt) {
    const a = this.action, g = this.game;
    const form = a.form || 'maxpower';
    const F2 = FORMS[form];
    a.t += dt;
    this.rig.pose(P.power(g.time), 10);
    const k = a.t / a.dur;
    const atomic = form === 'atomic' || form === 'corrupted' || form === 'afterlife' || form === 'omnigod' || form === 'forgottengod';
    const cor = form === 'corrupted';
    g.fx.aura(this.pos, 0.8 + k, k < 0.7 ? (cor ? 0x7a2aff : form === 'afterlife' ? 0x38b6ff : atomic ? 0x2fd8c8 : 0x6aa8ff) : 0xffffff, 4 + Math.floor(k * 8), { h: 2.4, rise: 1 + k * 2 });
    if ((form === 'afterlife' || form === 'omnigod') && Math.random() < 0.5) g.fx.burst(this.center, 2, form === 'omnigod' ? 0xffffff : 0x38b6ff, { speed: 4, size: 0.4, tri: true });
    this.rig.setGlow(0.8 + k * (atomic ? 4 : 3), F2.color);
    this.aura.intensity = k * 6;
    if (a.t > 0.2 && a.t < a.dur - 0.5 && Math.random() < 0.35) g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), cor ? 0xc070ff : atomic ? 0x6ffff0 : 0x7fc8ff, 0.5, 2 + k * 4, 0.4);
    const burstAt = a.dur - 0.5;
    if (!a.burst && a.t >= burstAt) {
      a.burst = true;
      this.setForm(form);
      if (a.fromBase) this.charge = 0;
      const c = this.pos.clone().setY(this.pos.y + 1);
      g.fx.flash(c, 0xffffff, 1, atomic ? 12 : 9, 0.5);
      g.fx.ring(this.pos.clone().setY(this.pos.y + 0.15), F2.color, 1, atomic ? 24 : 18, 0.8);
      g.fx.ring(this.pos.clone().setY(this.pos.y + 0.15), atomic ? 0xa070ff : 0x6a5cff, 1, 12, 0.6);
      g.fx.burst(c, atomic ? 160 : 120, cor ? 0xe0b0ff : atomic ? 0xc8fff8 : 0xdff2ff, { speed: 22, size: 0.6 });
      g.fx.dust(this.pos, 3);
      g.fx.light(c, F2.color, 120, 0.8, 40);
      blast(g, this, 'hero', c, atomic ? 10 : 8, { dmg: atomic ? 60 : 40, knock: 16, poise: 100, destroy: atomic ? 60 : 35, propPower: 80, type: 'heavy' });
      g.shake(atomic ? 1 : 0.9, c);
      g.flash(cor ? 0xd8a0ff : atomic ? 0xc8fff8 : 0xffffff, 0.6);
      if (atomic) g.glitch(0.6);
      if (form === 'forgottengod') { for (let i = 0; i < 6; i++) g.fx.ring(this.pos.clone().setY(this.pos.y + 0.3 + i * 0.7), i % 2 ? 0xdfe4f0 : 0xffffff, 0.4, 6 + i * 4, 1); g.fx.burst(c, 120, 0xffffff, { speed: 20, size: 0.5, tri: true }); g.glitch(1.6); g.slowmo(0.35, 0.6); g.popup('FORGOTTEN GOD — UNMEASURED', 'perfect'); }
      if (form === 'omnigod') { for (let i = 0; i < 4; i++) g.fx.ring(this.pos.clone().setY(this.pos.y + 0.5 + i), 0xffffff, 0.6, 7 + i * 3, 0.8); g.fx.burst(c, 80, 0xffffff, { speed: 16, size: 0.6, tri: true }); g.glitch(1); }
      if (form === 'afterlife') { for (let i = 0; i < 3; i++) g.fx.ring(this.pos.clone().setY(this.pos.y + 0.5 + i), 0x38b6ff, 0.6, 6 + i * 3, 0.7); g.fx.burst(c, 60, 0x38b6ff, { speed: 14, size: 0.6, tri: true }); }
      g.profile.stat('transformations');
      g.profile.unlockForm?.(form);
      g.events.emit('transformed', { form });
    }
    if (a.t >= a.dur) { this.action = null; this.invuln = false; }
  }

  setForm(id, quiet = false) {
    const prev = this.form;
    this.form = id;
    const F = FORMS[id];
    if (prev === 'forgottengod' && id !== 'forgottengod') this.leaveForgotten();
    this.rig.setGlow(F.glow, id === 'base' ? 0x3fa0ff : F.color);
    const hair = FORM_HAIR[id];
    if (!hair) { this.rig.setHairGlow(0x000000, 0, 1); this.aura.intensity = 0; }
    else { this.rig.setHairGlow(hair[0], hair[1], hair[2]); this.aura.intensity = 3; }
    this.aura.color.set(id === 'atomic' ? 0x6ffff0 : id === 'corrupted' ? 0xb04cff : id === 'afterlife' ? 0x38b6ff : id === 'omnigod' || id === 'forgottengod' ? 0xffffff : 0x7fc8ff);
    this.rig.eyeMat.emissive.set(id === 'base' ? 0x8fd0ff : id === 'atomic' ? 0xc8fff8 : id === 'corrupted' ? 0xff4fd8 : id === 'afterlife' ? 0x6ad0ff : 0xffffff);
    if (id === 'omnigod') { if (!this.omniLevel) { this.omniLevel = 1; this.omniXp = 0; } } else { this.omniLevel = 0; this.omniXp = 0; }
    this.syncCrown();
    this.rig.eyeMat.emissiveIntensity = id === 'base' ? 0.5 : 4;
    if (id === 'forgottengod' && prev !== 'forgottengod') this.enterForgotten();
    this.armor = F.armor;
    if (!quiet) this.game.music.setFlags({ maxpower: id !== 'base' });
  }

  revert(exhaust) {
    const g = this.game;
    if (!this.transformed) return;
    const was = this.form;
    this.setForm('base');
    g.audio.play('revert', { at: this.pos });
    g.fx.burst(this.pos.clone().setY(this.pos.y + 1), 40, was === 'atomic' ? 0x6ffff0 : was === 'corrupted' ? 0xb04cff : was === 'afterlife' ? 0x38b6ff : was === 'omnigod' || was === 'forgottengod' ? 0xffffff : 0x7fc8ff, { speed: 8, size: 0.4, tri: was === 'afterlife' || was === 'omnigod' || was === 'forgottengod' });
    if (exhaust && was === 'corrupted') {
      this.exhausted = 8;
      g.fx.burst(this.center, 50, 0xb04cff, { speed: 10, size: 0.4, tri: true });
      g.glitch(1);
      g.popup('THE CORRUPTION THREW YOU OUT — EXHAUSTED', 'warn');
    } else if (exhaust && was === 'atomic') {
      // meltdown: the core destabilises
      this.exhausted = 10;
      this.hp = Math.max(1, this.hp - Math.round(this.maxHp * 0.2));
      const c = this.center;
      g.fx.flash(c, 0x6ffff0, 0.6, 5, 0.5);
      g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0x6ffff0, 0.5, 9, 0.7);
      g.audio.play('explosion', { at: c, size: 0.8, vol: 0.7 });
      g.glitch(1); g.shake(0.6, c);
      g.popup('ATOMIC MELTDOWN — EXHAUSTED', 'warn');
      g.events.emit('meltdown');
    } else if (exhaust && was === 'forgottengod') {
      this.exhausted = 10;
      g.glitch(1.4); g.flash(0xffffff, 0.4);
      g.fx.burst(this.center, 80, 0xdfe4f0, { speed: 9, size: 0.4, tri: true });
      g.popup('YOU ALMOST FORGOT YOURSELF — EXHAUSTED', 'warn');
    } else if (exhaust && was === 'omnigod') {
      this.exhausted = 10;
      g.glitch(1);
      g.fx.burst(this.center, 60, 0xffffff, { speed: 10, size: 0.45, tri: true });
      g.popup('OMNIPOTENCE COLLAPSED — EXHAUSTED', 'warn');
    } else if (exhaust && was === 'afterlife') {
      this.exhausted = 8;
      g.glitch(0.6);
      g.popup('THE AFTERLIFE LET GO — EXHAUSTED', 'warn');
    } else if (exhaust) {
      this.exhausted = 6;
      g.popup('MAXIMUM POWER DEPLETED — EXHAUSTED', 'warn');
    } else g.popup('Reverted to Base Form');
    g.events.emit('reverted', { exhaust, from: was });
  }

  // ------------------------------------------------------------------ Omnipotent God (Chapter 9)
  get formLabel() { return this.form === 'omnigod' ? `OMNIPOTENT GOD — LEVEL ${this.omniLevel}` : this.form === 'forgottengod' ? 'FORGOTTEN GOD — UNMEASURED' : this.F.name; }
  /** Landed hits raise the level: each level needs a few more than the last. */
  omniGain(n) {
    const g = this.game;
    this.energy = Math.min(this.maxEnergy, this.energy + 0.8 * n);
    // the Ascent (Chapter 11): a Limiter's aura locks levels; Cap Fields hold them down
    const cap = g.omniLevelCap?.(this) ?? 12;
    if (this.omniLevel >= cap) { if (cap < 12 && (this._capT || 0) < g.time) { this._capT = g.time + 2.5; g.popup(cap <= this.omniLevel && g.levelLocked?.(this) ? 'LEVEL LOCKED' : `LEVEL CAP — ${cap}`, 'warn'); } return; }
    this.omniXp += n * (g.omniGainMul?.() ?? 1);
    const need = 2 + Math.floor(this.omniLevel / 2);
    if (this.omniXp < need) return;
    this.omniXp = 0;
    this.omniLevel++;
    this.syncCrown();
    g.audio.play('triangle', { at: this.pos, pitch: 0.8 + this.omniLevel * 0.06, vol: 0.6 });
    g.fx.burst(this.center.add(new THREE.Vector3(0, 1, 0)), 16 + this.omniLevel * 2, 0xffffff, { speed: 6, size: 0.35, tri: true });
    g.popup(`OMNIPOTENT GOD — LEVEL ${this.omniLevel}${this.omniLevel === 6 ? ' · Triangle Volley' : this.omniLevel === 12 ? ' · TWELVE: Reality Rewrite ready' : ''}`, 'perfect');
    if (this.omniLevel === 12) { g.flash(0xffffff, 0.5); g.glitch(1); }
    g.events.emit('omniLevel', this.omniLevel);
  }
  omniLevelDown() {
    const g = this.game;
    this.omniLevel = Math.max(1, this.omniLevel - 1);
    this.omniXp = 0;
    this.syncCrown();
    g.fx.burst(this.center.add(new THREE.Vector3(0, 1, 0)), 14, 0xffffff, { speed: 7, size: 0.3, tri: true });
    g.popup(`A triangle broke — LEVEL ${this.omniLevel}`, 'warn');
    g.events.emit('omniLevelDown', this.omniLevel);
  }
  /** The crown: one white triangle above his head per level. */
  syncCrown() {
    if (this.form !== 'omnigod') { if (this.omniCrown) this.omniCrown.visible = false; return; }
    if (!this.omniCrown) {
      const grp = new THREE.Group();
      const geo = new THREE.CircleGeometry(0.16, 3);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(geo, mat); m.rotation.z = Math.PI / 2; grp.add(m); }
      this.rig.root.add(grp);
      this.omniCrown = grp;
    }
    this.omniCrown.visible = true;
    this.omniCrown.children.forEach((m, i) => { m.visible = i < this.omniLevel; });
  }
  tickCrown(dt) {
    const g = this.game, C = this.omniCrown;
    if (!C.visible) return;
    const n = this.omniLevel, t = g.time;
    C.position.set(0, 2.25 / (this.rig.scale || 1), 0);
    C.children.forEach((m, i) => {
      if (i >= n) return;
      const a = t * 1.4 + (i / n) * Math.PI * 2;
      const r = 0.45 + (n > 6 ? 0.15 : 0);
      m.position.set(Math.cos(a) * r, (i % 2 && n > 6 ? 0.14 : 0) + Math.sin(t * 3 + i) * 0.03, Math.sin(a) * r);
      m.lookAt(m.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a))));
    });
    // Level Twelve: dimensional distortion around him
    if (n >= 12 && this.alive) {
      if (Math.random() < dt * 1.2) g.glitch(0.15);
      if (Math.random() < dt * 2) g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0xffffff, 0.5, 4, 0.5);
      if (Math.random() < 0.4) g.fx.burst(this.center, 1, 0xffffff, { speed: 3, size: 0.3, tri: true });
    }
  }
  tickRewrite(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    this.physicsDamp(dt, 10);
    this.vel.y = Math.max(this.vel.y, 0);
    this.rig.pose(a.t < 1 ? P.power(g.time) : P.victory(g.time), 14);
    if (a.t < 1) { g.fx.aura(this.pos, 1.4, 0xffffff, 6, { h: 3, rise: 3 }); if (Math.random() < 0.3) g.glitch(0.3); }
    if (!a.fired && a.t >= 1) {
      a.fired = true;
      const c = this.pos.clone().setY(this.pos.y + 1);
      blast(g, this, 'hero', c, 16, { dmg: 150, knock: 16, launch: 9, poise: 300, destroy: 80, type: 'heavy' });
      for (let i = 0; i < 4; i++) g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2 + i * 0.8), 0xffffff, 1, 18 + i * 6, 0.9);
      g.fx.burst(c, 160, 0xffffff, { speed: 24, size: 0.6, tri: true });
      g.flash(0xffffff, 0.9); g.glitch(1.6); g.shake(1.2, c);
      g.audio.play('explosion', { at: c, size: 1.6 });
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.3);
      this.omniLevel = 8; this.omniXp = 0; this.syncCrown();
      g.profile.stat('rewrites');
      g.events.emit('realityRewrite');
    }
    if (a.t >= a.dur) { this.action = null; this.invuln = false; g.events.emit('ultimateEnd'); }
  }

  // ------------------------------------------------------------------ Forgotten God (Chapter 11)
  get fadeInterval() { const g = this.game; return g.mode === 'freeroam' && g.profile?.data.choices?.ch11 === 'shatter' ? 12 : 8; }
  enterForgotten() {
    const g = this.game;
    this.rig.wireify(0xeef2ff);
    this.rig.eyeMat.emissive.set(0xffffff); this.rig.eyeMat.emissiveIntensity = 7;
    this.fadeT = this.fadeInterval;
    this.strikeReady = false; this.unseenT = 0; this.unseenCd = 0;
    this.omniLevel = 0; this.omniXp = 0;
    if (!this.fgCrown) {
      // twelve dashed outline triangles: the levels he stopped counting
      const grp = new THREE.Group();
      const geo = new THREE.BufferGeometry().setFromPoints([0, 1, 2].map((k) => new THREE.Vector3(Math.cos(Math.PI / 2 + k * 2.094) * 0.17, Math.sin(Math.PI / 2 + k * 2.094) * 0.17, 0)));
      const mat = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.05, gapSize: 0.035, transparent: true, opacity: 0.95 });
      for (let i = 0; i < 12; i++) { const l = new THREE.LineLoop(geo, mat); l.computeLineDistances(); grp.add(l); }
      this.rig.root.add(grp);
      this.fgCrown = grp;
    }
    this.fgCrown.visible = true;
    g.events.emit('forgottenGod');
  }
  leaveForgotten() {
    const g = this.game;
    this.rig.unwire();
    if (this.fgCrown) this.fgCrown.visible = false;
    if (this.unseenT > 0) { this.unseenT = 0; this.endUnseen(true); }
    this.strikeReady = false;
    g.forgetting?.rememberSource('fading', { quiet: true });
  }
  tickFgCrown(dt) {
    const g = this.game, C = this.fgCrown, t = g.time;
    C.position.set(0, 2.3 / (this.rig.scale || 1), 0);
    const left = 12 - (g.forgetting?.faded().length || 0) * 2;
    C.children.forEach((m, i) => {
      const a = -t * 0.8 + (i / 12) * Math.PI * 2;
      m.position.set(Math.cos(a) * 0.62, (i % 2 ? 0.1 : -0.02) + Math.sin(t * 2 + i) * 0.03, Math.sin(a) * 0.62);
      m.rotation.set(0, -a + Math.PI / 2, 0);
      m.visible = i < left || Math.random() < 0.15; // faded abilities flicker out of the crown
    });
    if (this.alive && Math.random() < 0.3) g.fx.burst(this.center.add(new THREE.Vector3(rand(-0.4, 0.4), rand(-0.6, 0.8), rand(-0.4, 0.4))), 1, 0xffffff, { speed: 1.5, size: 0.25, tri: true });
  }
  /** Fading: the form forgets one of its own abilities on a timer; nothing left = it lets go. */
  fadePool() {
    const g = this.game, fg = g.forgetting;
    const out = ['block', 'blink'];
    if (g.assists?.any) out.push('assist');
    if (g.companion?.enabled) out.push('team');
    return out.filter((a) => !fg?.has(a));
  }
  tickFading(dt) {
    const g = this.game;
    if (g.director?.active || g.noFading) return;
    this.fadeT -= dt;
    if (this.fadeT > 0) return;
    this.fadeT = this.fadeInterval;
    const pool = this.fadePool();
    if (!pool.length) { this.revert(true); g.events.emit('fadedOut'); return; }
    const ab = pool[Math.floor(Math.random() * pool.length)];
    g.forgetting.forget(ab, 999, 'fading', { max: 9, exact: true, quiet: true });
    g.popup(`FADING — the form forgot ${ab === 'block' ? 'how to block' : ab === 'blink' ? 'how to blink' : ab === 'assist' ? 'your friends\' names' : 'the Supernova Breaker'}`, 'warn');
    g.audio.play('glitch', { pitch: 0.45, vol: 0.5 });
    g.fx.burst(this.center.add(new THREE.Vector3(0, 1.1, 0)), 20, 0xdfe4f0, { speed: 4, size: 0.3, tri: true });
    if (this.fadePool().length === 0) g.popup('Nothing left to forget — defeat an erased enemy to remember', 'info');
    g.events.emit('faded', ab);
  }
  /** A landed hit in the form: energy back, a Forgotten Strike spent, an erased kill remembers. */
  forgottenHit(target) {
    const g = this.game;
    this.energy = Math.min(this.maxEnergy, this.energy + 1.2);
    if (this.strikeReady) {
      this.strikeReady = false;
      this.fadeT += 2;
      g.popup('FORGOTTEN STRIKE', 'perfect');
      g.fx.ring(target.center, 0xffffff, 0.3, 4, 0.35);
      g.fx.burst(target.center, 24, 0xffffff, { speed: 9, size: 0.4, tri: true });
      g.audio.play('heavyHit', { at: target.pos, pitch: 0.6 });
      g.profile.stat('forgottenStrikes');
      g.events.emit('forgottenStrike');
    }
    if (target && !target.alive && target.erasedUntil > g.time && !target._fgCounted) {
      target._fgCounted = true;
      this.fadeT += 4;
      const back = g.forgetting?.faded() || [];
      if (back.length) { const ab = back[Math.floor(Math.random() * back.length)]; g.forgetting.remember(ab); }
      g.events.emit('erasedKill', { target, remembered: back.length > 0 });
    }
  }
  /** E: Erase — a wide cone that takes the enemies' ability to fight for 6 s. */
  startErase() {
    const g = this.game;
    if (!this.spend(26)) return;
    const tgt = this.lockTarget?.alive ? this.lockTarget : this.assistTarget(14);
    if (tgt) this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
    else this.yaw = g.camera.yaw;
    this.action = { kind: 'erase', t: 0, dur: 0.5, fired: false };
    this.lastCombatT = g.time;
  }
  tickErase(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    this.physicsDamp(dt, 10);
    if (!this.grounded) this.vel.y = Math.max(this.vel.y, -1);
    this.rig.pose(sampleAnim(ANIMS.palm, Math.min(1, a.t / a.dur)), 26);
    if (!a.fired && a.t >= 0.18) {
      a.fired = true;
      const f = this.forward, o = this.pos.clone().setY(this.pos.y + 1.1);
      let n = 0;
      for (const e of hostiles(g, 'hero')) {
        const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 14 + e.radius || Math.abs(e.pos.y - this.pos.y) > 6) continue;
        if (d > 1 && (dx * f.x + dz * f.z) / d < Math.cos(0.6)) continue;
        this.erase(e, 6);
        applyHit(g, this, e, { dmg: 40, knock: 4, poise: 40, type: 'energy' }, new THREE.Vector3(dx, 0, dz).normalize());
        n++;
      }
      // the cone itself: white outline triangles peeling away
      for (let k = 0; k < 14; k++) {
        const ang = this.yaw + rand(-0.6, 0.6), r = rand(2, 14);
        const p = o.clone().add(new THREE.Vector3(Math.sin(ang) * r, rand(-0.6, 1), Math.cos(ang) * r));
        g.fx.burst(p, 3, 0xffffff, { speed: 2, size: 0.45, tri: true });
      }
      g.fx.slash(o.clone().addScaledVector(f, 1.2), this.yaw, 0xffffff, 2.2, 0);
      g.fx.ring(o.clone().addScaledVector(f, 4), 0xdfe4f0, 0.3, 5, 0.4, f);
      g.audio.play('glitch', { at: this.pos, pitch: 0.7, vol: 0.8 });
      g.audio.play('energy', { at: this.pos, pitch: 0.55 });
      g.glitch(0.35);
      if (n) g.events.emit('erase', n);
    }
    if (a.t >= a.dur) this.action = null;
  }
  erase(e, sec) {
    const g = this.game;
    e.erasedUntil = Math.max(e.erasedUntil || 0, g.time + sec);
    e.onErased?.(this, sec);
    g.fx.burst(e.center, 16, 0xffffff, { speed: 5, size: 0.35, tri: true });
    g.profile.stat('erased');
  }
  /** Dodge in the form: Unseen Step — for a second nothing can find him. */
  startUnseen() {
    const g = this.game;
    this.unseenT = 1.0; this.unseenCd = 2.5;
    this.untargetable = true;
    this.rig.root.visible = false; this._unseenHid = true;
    for (const e of g.actors) if (e.target === this && e.team !== 'hero') e.target = null;
    g.fx.burst(this.center, 30, 0xffffff, { speed: 6, size: 0.35, tri: true });
    g.audio.play('portalEnter', { at: this.pos, pitch: 1.6, vol: 0.6 });
    g.events.emit('unseen');
  }
  endUnseen(silent = false) {
    const g = this.game;
    this.untargetable = false;
    if (this._unseenHid) { this._unseenHid = false; this.rig.root.visible = g.player === this; }
    if (silent || !this.alive) return;
    this.strikeReady = true;
    g.fx.burst(this.center, 20, 0xffffff, { speed: 5, size: 0.3, tri: true });
    g.popup('Forgotten Strike ready', 'info');
  }
  /** R in the form: Unwrite — everything nearby is erased; projectiles and hazards stop existing. */
  tickUnwrite(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    this.physicsDamp(dt, 10);
    this.vel.y = Math.max(this.vel.y, 0);
    this.rig.pose(a.t < 0.9 ? P.power(g.time) : P.victory(g.time), 14);
    if (a.t < 0.9) { g.fx.aura(this.pos, 1.6, 0xffffff, 5, { h: 3, rise: 3 }); if (Math.random() < 0.35) g.glitch(0.3); }
    if (!a.fired && a.t >= 0.9) {
      a.fired = true;
      const c = this.pos.clone().setY(this.pos.y + 1);
      for (const e of hostiles(g, 'hero')) if (e.pos.distanceTo(this.pos) < 15 + e.radius) this.erase(e, 6);
      blast(g, this, 'hero', c, 15, { dmg: 170, knock: 14, launch: 6, poise: 300, destroy: 80, type: 'heavy' });
      for (const p of g.projectiles.list) if (p.team !== 'hero') p.life = 0;
      g.hazards?.clear();
      for (let i = 0; i < 5; i++) g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2 + i * 0.7), i % 2 ? 0xdfe4f0 : 0xffffff, 1, 16 + i * 5, 0.9);
      g.fx.burst(c, 180, 0xffffff, { speed: 26, size: 0.55, tri: true });
      g.flash(0xffffff, 1); g.glitch(2); g.shake(1.2, c);
      g.audio.play('explosion', { at: c, size: 1.7 });
      g.profile.stat('unwrites');
      g.events.emit('unwrite');
    }
    if (a.t >= a.dur) { this.action = null; this.invuln = false; g.events.emit('ultimateEnd'); }
  }
  /** Level Cap (the Limit's second phase): a higher form is forced down to Maximum Power. */
  capForm() {
    const g = this.game;
    if (!['atomic', 'corrupted', 'afterlife', 'omnigod', 'forgottengod'].includes(this.form)) return false;
    if (this.action?.kind === 'transform' || this.action?.kind === 'gather') this.action = null;
    this.invuln = false;
    this.setForm('maxpower');
    g.audio.play('revert', { at: this.pos, pitch: 0.7 });
    g.fx.burst(this.center, 40, 0xffd98a, { speed: 8, size: 0.4, tri: true });
    g.popup('LEVEL CAP — forced down to Maximum Power', 'warn');
    g.events.emit('formCapped');
    return true;
  }
  forgottenRows(g, en, bc, pc, teamOk) {
    const fg = g.forgetting;
    return [
      { id: 'energy', k: 'E', label: 'Erase', cost: '26', off: en < 26 },
      { id: 'blink', k: 'F', label: 'Blink / Portal', cost: `${bc}/${pc}`, off: en < bc || this.blinkCd > 0 },
      { id: 'dodge', k: '⇧', label: this.unseenCd > 0 ? 'Flash Step' : 'Unseen Step', ready: this.unseenCd <= 0, off: this.dodgeCd > 0 },
      { id: 'transform', k: 'T', label: `Revert · fade ${Math.max(0, Math.ceil(this.fadeT))}s`, meter: Math.max(0, this.fadeT) / this.fadeInterval },
      { id: 'ultimate', k: 'R', label: 'UNWRITE', ready: this.ult >= 100 || g.infiniteEnergy, meter: this.ult / 100 },
      { id: 'team', k: 'V', label: 'Supernova Breaker', ready: teamOk && (this.team2 >= 100 || g.infiniteEnergy) && !fg?.has('team'), off: !teamOk, meter: this.team2 / 100 },
    ];
  }

  // ------------------------------------------------------------------ ultimate
  tryUltimate() {
    const g = this.game;
    if (this.ult < 100 && !g.infiniteEnergy) { g.popup('Ultimate not charged', 'warn'); g.audio.play('ui_deny'); return; }
    this.ult = 0;
    this.invuln = true;
    if (this.form === 'forgottengod') {
      this.action = { kind: 'unwrite', t: 0, dur: 2.0, fired: false };
      g.events.emit('ultimate', { kind: 'unwrite' });
      g.audio.play('transform', { pitch: 0.35 });
      g.popup('UNWRITE', 'perfect');
    } else if (this.form === 'omnigod' && this.omniLevel >= 12) {
      this.action = { kind: 'rewrite', t: 0, dur: 2.4, fired: false };
      g.events.emit('ultimate', { kind: 'rewrite' });
      g.audio.play('transform', { pitch: 0.5 });
      g.popup('REALITY REWRITE', 'perfect');
    } else if (this.transformed) {
      this.action = { kind: 'overdrive', t: 0, dur: 3.2, hitSet: new Set() };
      g.events.emit('ultimate', { kind: 'overdrive' });
      g.audio.play('transform');
    } else if (g.unlocks.grasp) {
      // Chapter 5 "bind" ending: the Devil's Hand, bound to the fragments, answers Colton
      const tgt = this.lockTarget?.alive ? this.lockTarget : this.assistTarget(24);
      const c = tgt ? tgt.pos.clone() : this.pos.clone().addScaledVector(this.forward, 7);
      c.y = g.col.groundHeight(c.x, c.z, c.y + 2, 0.4);
      const hand = makeHandMesh(3.2);
      hand.position.copy(c).add(new THREE.Vector3(0, 9, 0));
      hand.rotation.x = Math.PI / 2;
      hand.userData.curl(0);
      g.scene.add(hand);
      this._graspHand = hand;
      this.action = { kind: 'grasp', t: 0, dur: 2.6, c, hand, pulled: new Set(), slammed: false };
      g.events.emit('ultimate', { kind: 'grasp' });
      g.audio.play('roar', { at: c, pitch: 0.6, vol: 0.7 });
      g.fx.ring(c.clone().setY(c.y + 0.1), 0xff3a2a, 0.5, 8, 0.8);
    } else {
      const targets = hostiles(g, 'hero').filter((t) => t.pos.distanceTo(this.pos) < 20).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos)).slice(0, 6);
      this.action = { kind: 'barrage', t: 0, step: 0, targets, home: this.pos.clone(), next: 0.35 };
      g.events.emit('ultimate', { kind: 'barrage' });
      g.audio.play('portalOpen', { at: this.pos });
    }
  }
  tickBarrage(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    const strikes = Math.max(3, a.targets.length);
    if (a.t >= a.next && a.step < strikes) {
      let t = a.targets[a.step % Math.max(1, a.targets.length)];
      if (t && !t.alive) t = a.targets.find((x) => x.alive);
      const from = this.pos.clone();
      if (t) {
        const ang = (a.step / strikes) * Math.PI * 2;
        const to = t.pos.clone().add(new THREE.Vector3(Math.sin(ang) * 1.8, 0, Math.cos(ang) * 1.8));
        to.y = t.pos.y;
        this.pos.copy(to);
        this.yaw = Math.atan2(t.pos.x - to.x, t.pos.z - to.z);
        this.teleportFx(from, to);
        g.portals.open(to.clone().addScaledVector(this.forward, -1), this.yaw + Math.PI, to.clone().addScaledVector(this.forward, -1), this.yaw, { life: 0.5, owner: 'fx' });
        melee(g, this, { range: 3.2, arc: Math.PI * 2, dmg: 42, knock: 4, launch: 7, poise: 80, type: 'heavy', destroy: 25 });
        g.fx.slash(to.clone().setY(to.y + 1.1), this.yaw, 0x9fd0ff, 1.6, (a.step % 2 ? 1 : -1) * 0.6);
      } else {
        // no one around: carve the street in front instead
        const p = a.home.clone().addScaledVector(this.forward, 4 + a.step * 2).setY(a.home.y + 0.5);
        g.fx.ring(p, 0x7fb8ff, 0.5, 4, 0.4);
        g.city.damageSphere(p, 3, 60, {}); g.props.damageSphere(p, 3, 80);
      }
      g.audio.play('heavyHit', { at: this.pos, pitch: 0.9 + a.step * 0.05 });
      g.shake(0.3, this.pos);
      a.step++;
      a.next = a.t + 0.3;
    }
    this.rig.pose(sampleAnim(ANIMS.heavySwing, ((a.t - a.next + 0.3) / 0.3) % 1), 30);
    this.vel.set(0, Math.max(0, this.vel.y), 0);
    if (a.step >= strikes && a.t > a.next + 0.1) {
      // final burst
      const c = this.pos.clone().setY(this.pos.y + 1);
      blast(g, this, 'hero', c, 7, { dmg: 60, knock: 14, poise: 120, destroy: 50, type: 'heavy' });
      g.fx.flash(c, 0x9fd0ff, 1, 7, 0.4); g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0x9fd0ff, 1, 14, 0.6);
      g.audio.play('explosion', { at: c, size: 1.2 });
      g.shake(0.7, c);
      this.action = null; this.invuln = false;
      g.events.emit('ultimateEnd');
    }
  }
  /** Devil's Grasp: a giant hand drags enemies together, pins them, then slams down. */
  tickGrasp(dt) {
    const a = this.action, g = this.game, H = a.hand;
    a.t += dt;
    this.vel.set(0, Math.min(0, this.vel.y), 0);
    this.faceTowards(a.c.x, a.c.z, damp(8, dt));
    if (a.t < 1.3) {
      // the hand hovers open and pulls everything in
      this.rig.pose(P.charge(g.time), 20);
      H.position.lerp(a.c.clone().setY(a.c.y + 6), damp(4, dt));
      H.userData.curl(Math.min(1, a.t / 1.3) * 0.8);
      for (const e of hostiles(g, 'hero')) {
        if (e.isDecoy) continue;
        const dx = a.c.x - e.pos.x, dz = a.c.z - e.pos.z, d = Math.hypot(dx, dz);
        if (d > 11) continue;
        if (!e.isBoss && !e.isBossPart && !e.isAnchor) { e.vel.x += (dx / (d || 1)) * 30 * dt; e.vel.z += (dz / (d || 1)) * 30 * dt; e.stunT = Math.max(e.stunT || 0, 0.4); }
        a.pulled.add(e);
      }
      if (Math.random() < dt * 30) g.fx.trail(a.c.clone().add(new THREE.Vector3(rand(-6, 6), rand(0.2, 3), rand(-6, 6))), 0xff3a2a, 0.5, 0.4);
    } else if (!a.slammed) {
      this.rig.pose(sampleAnim(ANIMS.heavySwing, 0.6), 25);
      H.position.y -= dt * 60;
      H.userData.curl(1);
      if (H.position.y <= a.c.y + 1.2) {
        a.slammed = true;
        H.position.y = a.c.y + 1.2;
        const c = a.c.clone().setY(a.c.y + 0.8);
        blast(g, this, 'hero', c, 7.5, { dmg: 95, knock: 6, launch: 3, poise: 200, stun: 2.2, destroy: 60, type: 'heavy' });
        g.fx.flash(c, 0xff5030, 1.2, 9, 0.45);
        g.fx.ring(a.c.clone().setY(a.c.y + 0.1), 0xff3a2a, 1, 15, 0.7);
        g.fx.dust(c, 3);
        g.fx.burst(c, 60, 0xff6040, { speed: 12, size: 0.5 });
        g.city.damageSphere(c, 5, 80, {}); g.props.damageSphere(c, 5, 120);
        g.audio.play('explosion', { at: c, size: 1.5 });
        g.audio.play('crumble', { at: c });
        g.shake(0.9, c);
        for (const e of a.pulled) if (e.alive && e.crack && !e.cracked) e.crack();
      }
    } else {
      this.rig.pose(P.idle(g.time), 10);
      H.scale.multiplyScalar(Math.exp(-dt * 3));
      H.position.y += dt * 2;
    }
    if (a.t >= a.dur) this.endGrasp();
  }
  endGrasp() {
    const a = this.action, g = this.game;
    this.dropGraspHand();
    this.action = null; this.invuln = false;
    g.events.emit('ultimateEnd');
  }

  dropGraspHand() {
    const h = this._graspHand;
    if (!h) return;
    this._graspHand = null;
    h.removeFromParent(); h.userData.dispose?.();
  }

  tickOverdrive(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    const tgt = this.lockTarget?.alive ? this.lockTarget : this.assistTarget(60);
    if (a.t < 0.9) {
      if (tgt) this.faceTowards(tgt.pos.x, tgt.pos.z, damp(6, dt));
      else this.yaw += wrapAngle(g.camera.yaw - this.yaw) * damp(6, dt);
      this.rig.pose(P.charge(g.time), 20);
      g.fx.aura(this.pos, 1.2, 0xffffff, 8, { h: 2, rise: 3 });
      const hand = this.rig.handPos('R');
      g.fx.burst(hand, 3, 0xbfe6ff, { speed: -6, size: 0.4, life: 0.3 });
    } else {
      this.rig.pose(sampleAnim(ANIMS.palm, 0.45), 25);
      if (tgt) this.faceTowards(tgt.pos.x, tgt.pos.z, damp(1.5, dt));
      const from = this.pos.clone().setY(this.pos.y + 1.2).addScaledVector(this.forward, 0.8);
      let dir = this.forward;
      if (tgt) dir = tgt.center.sub(from).normalize();
      const to = from.clone().addScaledVector(dir, 75);
      const atomic = this.atomicLike;
      if (!a.beam) { a.beam = g.fx.beam(from, to, atomic ? 3.2 : 2.4, this.form === 'corrupted' ? 0xb04cff : atomic ? 0x6ffff0 : 0x8fd0ff, 2.3); g.audio.play('beam', { at: this.pos, dur: 2.2 }); g.audio.play('explosion', { at: this.pos, size: 1.4 }); }
      g.fx.placeBeam(a.beam, from, to);
      a.tick = (a.tick || 0) - dt;
      if (a.tick <= 0) {
        a.tick = 0.1;
        sweep(g, this, 'hero', from, to, atomic ? 3.4 : 2.6, { dmg: atomic ? 34 : 26, knock: 10, poise: 60, type: 'energy', stun: 0.3 });
        for (let s = 6; s < 75; s += 5) {
          const p = from.clone().addScaledVector(dir, s);
          g.city.damageSphere(p, 3.5, 70, { dir });
          if (s % 10 === 1) g.props.damageSphere(p, 3.5, 120, dir);
        }
        g.fx.burst(to.clone().lerp(from, Math.random()), 6, 0xffffff, { speed: 10, size: 0.5 });
      }
      g.shake(0.25, this.pos);
      this.vel.set(-dir.x * 0.6, 0, -dir.z * 0.6);
    }
    if (a.t >= a.dur) { this.action = null; this.invuln = false; g.events.emit('ultimateEnd'); }
  }

  // ------------------------------------------------------------------ team combo
  tryTeam() {
    const g = this.game, ally = g.companion;
    const nm = ally?.name || 'Your partner';
    if (!ally || !ally.enabled || !ally.alive || ally.downed) { g.popup(`${nm} is not available`, 'warn'); g.audio.play('ui_deny'); return; }
    if (ally.pos.distanceTo(this.pos) > 28) { g.popup(`${nm} is too far away`, 'warn'); g.audio.play('ui_deny'); return; }
    if (this.team2 < 100 && !g.infiniteEnergy) { g.popup('Team combo not charged', 'warn'); g.audio.play('ui_deny'); return; }
    this.team2 = 0;
    const tgt = this.assistTarget(30) || this.lockTarget;
    if (tgt?.alive) this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
    this.action = { kind: 'team', t: 0, dur: 2.4, hitSet: new Set(), start: this.pos.clone() };
    this.invuln = true;
    ally.joinCombo(this);
    g.events.emit('teamCombo');
    g.audio.play('shield', { at: this.pos });
  }
  tickTeam(dt) {
    const a = this.action, g = this.game, ally = g.companion;
    a.t += dt;
    if (a.t < 0.9) {
      this.rig.pose(P.charge(g.time), 20);
      this.vel.set(0, 0, 0);
      g.fx.aura(this.pos, 1.4, Math.random() < 0.5 ? 0xffa23a : 0x5aa8ff, 6, { h: 2.2, rise: 2 });
      if (a.t > 0.3 && !a.ring) { a.ring = true; g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0xffa23a, 0.5, 8, 0.6); }
    } else if (a.t < 1.6) {
      // the dash: both heroes tear forward together
      const f = this.forward;
      this.vel.set(f.x * 34, 0, f.z * 34);
      this.rig.pose(P.dash(), 25);
      const p0 = this.pos.clone().setY(this.pos.y + 1);
      sweep(g, this, 'hero', p0.clone().addScaledVector(f, -3), p0.clone().addScaledVector(f, 2), 3.5, { dmg: 70, knock: 6, launch: 9, poise: 150, type: 'heavy' }, a.hitSet);
      g.props.damageSphere(p0, 3, 100, f);
      g.city.damageSphere(p0, 3, 45, { dir: f });
      g.fx.burst(p0, 6, Math.random() < 0.5 ? 0xffa23a : 0x5aa8ff, { speed: 4, size: 0.6 });
      if (ally) { ally.pos.copy(this.pos).addScaledVector(new THREE.Vector3(f.z, 0, -f.x), 1.6); ally.yaw = this.yaw; }
    } else {
      if (!a.boom) {
        a.boom = true;
        const c = this.pos.clone().setY(this.pos.y + 1).addScaledVector(this.forward, 2);
        blast(g, this, 'hero', c, 8, { dmg: 70, knock: 16, poise: 150, destroy: 70, type: 'heavy' });
        g.fx.flash(c, 0xffc070, 1, 8, 0.5); g.fx.flash(c, 0x7fb8ff, 1, 6, 0.4);
        g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0xffa23a, 1, 16, 0.7); g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0x5aa8ff, 1, 12, 0.6);
        g.fx.burst(c, 100, 0xffd8a0, { speed: 20, size: 0.6 });
        g.audio.play('explosion', { at: c, size: 1.6 });
        g.shake(0.9, c);
        g.flash(0xffe0b0, 0.4);
      }
      this.physicsDamp(dt, 8);
      this.rig.pose(P.victory(g.time), 10);
    }
    if (a.t >= a.dur) { this.action = null; this.invuln = false; ally?.endCombo(); g.events.emit('teamComboEnd'); }
  }

  // ------------------------------------------------------------------ action dispatch
  tickAction(dt) {
    const a = this.action;
    switch (a.kind) {
      case 'attack': return this.tickAttack(dt);
      case 'charge': return this.tickCharge(dt);
      case 'dive': if (!a.y0) a.y0 = this.pos.y; a.fallH = Math.max(0, (a.y0 - this.pos.y) / 6); return this.tickDive(dt);
      case 'blast': return this.tickBlast(dt);
      case 'transform': return this.tickTransform(dt);
      case 'gather': return this.tickGather(dt);
      case 'barrage': return this.tickBarrage(dt);
      case 'grasp': return this.tickGrasp(dt);
      case 'overdrive': return this.tickOverdrive(dt);
      case 'rewrite': return this.tickRewrite(dt);
      case 'unwrite': return this.tickUnwrite(dt);
      case 'erase': return this.tickErase(dt);
      case 'team': return this.tickTeam(dt);
      case 'cast':
        a.t += dt; this.rig.pose(P.cast(), 20); this.physicsDamp(dt, 10);
        if (a.t >= a.dur) this.action = null;
        return;
      case 'dodge': {
        a.t += dt; this.dodgeT = a.t;
        const k = a.t / a.dur;
        const sp = a.speed * (1 - k * 0.6);
        this.vel.x = a.dir.x * sp; this.vel.z = a.dir.z * sp;
        if (!this.grounded) this.vel.y = Math.max(this.vel.y, 0);
        this.rig.pose(P.dash(), 30);
        if (this.transformed || Math.random() < 0.5) this.game.fx.trail(this.pos.clone().setY(this.pos.y + 1), this.F.color, 0.4, 0.3);
        if (a.t >= a.dur) { this.action = null; this.dodging = false; }
        return;
      }
      default: this.action = null;
    }
  }

  // ------------------------------------------------------------------ reactions
  tickReaction(dt) {
    const g = this.game;
    this.action = null; this.dodging = false; this.blocking = false;
    if (this.aiming) { this.aiming = false; g.camera.setAim(false); this.portalHold = -1; }
    if (this.state === 'hitstun') {
      this.stun -= dt;
      this.physicsDamp(dt, 6);
      this.rig.pose(P.hit(), 22);
      if (this.stun <= 0) this.setState('idle');
    } else if (this.state === 'launched') {
      this.rig.pose(P.fall(g.time), 14);
      if (this.stateT > 0.3 && this.pressed('dodge')) { this.setState('idle'); this.iframes = 0.3; this.vel.y = 6; g.audio.play('dodge'); }
      else if (this.grounded && this.stateT > 0.15) { this.setState('down'); this.downT = 0.7; }
    } else if (this.state === 'down') {
      this.downT -= dt;
      this.physicsDamp(dt, this.grounded ? 5 : 0.5);
      this.rig.pose(P.down(), 12);
      if (this.downT <= 0 && this.grounded || (this.stateT > 0.35 && this.pressed('dodge') && this.grounded)) { this.setState('idle'); this.iframes = 0.6; }
    }
  }

  receive(hit) {
    const g = this.game;
    if (!this.alive || this.invuln) return 'immune';
    if (this.iframes > 0) { if (this.dodging && this.dodgeT < 0.24) this.perfectDodge(); return 'dodged'; }
    this.lastCombatT = g.time;
    const frontal = hit.dir ? -(hit.dir.x * this.forward.x + hit.dir.z * this.forward.z) > this.blockArc : true;
    if (this.blocking && frontal) {
      if (this.parryWindow > 0 && hit.parryable) {
        this.stats.parries++;
        this.counterT = 1.1;
        g.audio.play('parry', { at: this.pos });
        g.fx.flash(this.center, 0xffffff, 0.3, 2.2, 0.25);
        g.fx.burst(this.center.addScaledVector(this.forward, 0.6), 30, 0xffffff, { speed: 9, size: 0.35 });
        g.popup('PARRY!  Attack to counter', 'perfect');
        g.slowmo(0.4, 0.45);
        hit.attacker?.parried?.(this);
        this.energy = Math.min(this.maxEnergy, this.energy + 10);
        g.events.emit('parry');
        return 'parried';
      }
      if (!hit.unblockable) {
        const chip = Math.round(hit.dmg * this.chipMul);
        this.hp = Math.max(1, this.hp - chip);
        this.vel.addScaledVector(hit.dir, 3);
        g.audio.play('block', { at: this.pos });
        g.fx.burst(this.center.addScaledVector(this.forward, 0.5), 10, 0x9fd0ff, { speed: 5, size: 0.25 });
        this.energy = Math.max(0, this.energy - 3);
        return 'blocked';
      }
      g.popup('GUARD BROKEN', 'warn');
    }
    let dmg = hit.dmg;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, dmg);
      this.shield -= absorbed; dmg -= absorbed;
      g.fx.burst(this.center, 8, 0xffa23a, { speed: 5, size: 0.3 });
      if (this.shield <= 0) this.shieldT = 0;
      if (dmg <= 0) return 'blocked';
    }
    hit.dmg = dmg;
    if (this.action && ['transform', 'barrage', 'overdrive', 'team', 'nova', 'grasp', 'rewrite', 'unwrite'].includes(this.action.kind)) return 'immune';
    if (this.form === 'afterlife' && this.extraLives > 0 && this.hp - hit.dmg * this.dmgTakenMul * (this.wardMul || 1) <= 0) return this.spendExtraLife();
    const r = super.receive(hit);
    if (r === 'hit' && this.form === 'omnigod' && this.omniLevel > 1 && (hit.type === 'heavy' || (hit.knock || 0) >= 9 || hit.launch > 0)) this.omniLevelDown();
    this.charge = Math.min(100, this.charge + hit.dmg * 0.35);
    this.ult = Math.min(100, this.ult + hit.dmg * 0.12);
    if (r === 'hit' && this.state !== 'idle') { this.action = null; this.dodging = false; }
    return r;
  }

  /** Gaming Afterlife: a knock-out becomes a respawn on the spot. */
  spendExtraLife() {
    const g = this.game;
    this.extraLives--;
    this.hp = Math.round(this.maxHp * 0.35);
    this.iframes = 1.6;
    this.action = null; this.dodging = false;
    this.setState('idle');
    const c = this.center;
    g.fx.flash(c, 0x38b6ff, 0.8, 8, 0.5);
    for (let i = 0; i < 3; i++) g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2 + i * 0.8), 0x38b6ff, 0.5, 8, 0.6);
    g.fx.burst(c, 90, 0x8fd8ff, { speed: 12, size: 0.5, tri: true });
    blast(g, this, 'hero', c, 6, { dmg: 30, knock: 12, poise: 80, type: 'energy', propPower: 0 });
    g.audio.play('levelup', { pitch: 0.8 });
    g.glitch(0.8); g.slowmo(0.3, 0.6);
    g.popup(this.extraLives > 0 ? `EXTRA LIFE — ${this.extraLives} left this transformation` : 'EXTRA LIFE — RESPAWNED', 'perfect');
    g.profile.stat('extraLives');
    g.events.emit('extraLife');
    return 'dodged';
  }

  die() {
    super.die();
    if (this.transformed) this.setForm('base');
    this.game.onPlayerDown();
  }

  /** Called by the game when this player's attack lands. */
  onDealtHit(target, hit, spec) {
    this.stats.hits++;
    this.lastCombatT = this.game.time;
    const heavy = hit.type === 'heavy';
    if (!this.transformed) this.charge = Math.min(100, this.charge + hit.dmg * 0.28 * this.chargeMul);
    this.ult = Math.min(100, this.ult + (heavy ? 3.5 : 2) + hit.dmg * 0.03);
    if (this.transformed) this.energy = Math.min(this.maxEnergy, this.energy + (heavy ? 3 : 1.6));
    if (spec?.type !== 'energy') this.hitstop = heavy ? 0.085 : 0.045;
    // Atomic Zero: Zero Pulse — landed hits set off a small atomic shock
    if (this.form === 'corrupted') this.hp = Math.min(this.maxHp, this.hp + hit.dmg * 0.18);
    if (this.form === 'omnigod') this.omniGain(spec?.type === 'energy' ? 2 : 1);
    if (this.form === 'forgottengod') this.forgottenHit(target);
    if (this.form === 'afterlife') { this.energy = Math.min(this.maxEnergy, this.energy + 0.6); if (spec?.mark && target) target.markUntil = this.game.time + 6; }
    if (this.atomicLike && !spec?.zeroPulse && this.pulseCd <= 0 && target?.alive !== undefined) {
      this.pulseCd = 0.18;
      const c = target.center;
      const g = this.game;
      const cor = this.form === 'corrupted';
      g.fx.ring(c, cor ? 0xb04cff : 0x6ffff0, 0.2, 2.6, 0.25);
      g.fx.burst(c, 8, cor ? 0xe0b0ff : 0xc8fff8, { speed: 7, size: 0.3, tri: cor });
      blast(g, this, 'hero', c, 2.6, { dmg: 12, knock: 3, poise: 18, type: 'energy', zeroPulse: true, propPower: 0 });
    }
  }

  addXp(n) {
    this.xp += n;
    let need = this.xpNeeded();
    while (this.xp >= need) {
      this.xp -= need;
      this.level++;
      this.recalcStats();
      this.hp = this.maxHp;
      this.game.onLevelUp(this.level);
      need = this.xpNeeded();
    }
  }
  xpNeeded() { return Math.round(120 * this.level ** 1.4); }

  respawn(pos, yaw) {
    this.alive = true; this.recalcStats(); this.hp = this.maxHp; this.energy = this.maxEnergy;
    this.pos.copy(pos); this.vel.set(0, 0, 0); this.yaw = yaw;
    this.setState('idle'); this.action = null; this.iframes = 2; this.invuln = false; this.locked = false;
    this.dodging = false; this.blocking = false; this.exhausted = 0;
  }

  // ------------------------------------------------------------------ animation + effects
  finish(dt) {
    const g = this.game;
    if (this._graspHand && this.action?.kind !== 'grasp') this.dropGraspHand(); // interrupted (cutscene, respawn)
    if (this.alive && !this.action && this.state === 'idle' && !this.locked) {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (this.landT > 0) { this.landT -= dt; this.rig.pose(P.land(), 20); }
      else if (!this.grounded) this.rig.pose(this.vel.y > 0 ? P.jump() : P.fall(g.time), 10);
      else if (this.blocking) this.rig.pose(P.block(), 22);
      else if (this.aiming) this.rig.pose(P.aim(), 14);
      else if (sp > 0.6) {
        this.runPh += dt * (4 + sp * 0.9);
        const amt = Math.min(1.25, sp / 7);
        this.rig.pose(P.run(this.runPh, amt, this.sprinting ? 0.32 : 0.16), 16);
        this.stepAcc += dt * (4 + sp * 0.9);
        if (this.stepAcc > Math.PI) { this.stepAcc -= Math.PI; g.audio.play('step', { at: this.pos, vol: 0.5, pitch: 0.8 + Math.random() * 0.3 }); }
      } else this.rig.pose(g.inCombat || this.transformed ? P.idle(g.time) : P.relaxed(g.time), 8);
    } else if (this.locked && !this.action && this.alive) {
      this.rig.pose(this.lockedPose ? this.lockedPose(g.time) : P.relaxed(g.time), 6);
    }
    this.rig.update(dt);
    this.syncRig();
    this.aura.position.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
    if (this.transformed && this.alive) {
      g.fx.aura(this.pos, 0.55, Math.random() < 0.7 ? 0xdff2ff : 0x6aa8ff, 2, { h: 1.9, size: 1.1 });
      this.aura.intensity = 3 + Math.sin(g.time * 14) * 0.8;
    }
    if (this.shield > 0 && Math.random() < 0.6) g.fx.aura(this.pos, 1.1, 0xffa23a, 1, { h: 2, rise: 0.3 });
    if (this.atomicLike && this.alive && Math.random() < (this.form === 'corrupted' ? 0.5 : 0.25)) g.fx.burst(this.center, 1, this.form === 'corrupted' ? 0xff4fd8 : 0xa070ff, { speed: 3, size: 0.25, tri: true });
    if (this.omniCrown) this.tickCrown(dt);
    if (this.fgCrown?.visible) this.tickFgCrown(dt);
    if (this.form === 'afterlife' && this.alive && Math.random() < 0.35) g.fx.burst(this.center.add(new THREE.Vector3(0, 0.4, 0)), 1, 0x38b6ff, { speed: 2.5, size: 0.35, tri: true });
  }

  /** Rows for the HUD ability strip. */
  abilityRows(g) {
    const en = g.infiniteEnergy ? 999 : this.energy;
    const atomic = this.atomicLike;
    const cor = this.form === 'corrupted';
    const blastCost = atomic ? 30 : this.transformed ? 24 : 18;
    const tLocked = !g.unlocks.maxpower;
    const c = g.companion;
    const teamOk = c.enabled && c.alive && !c.downed;
    const bc = Math.round(12 * this.costMul), pc = Math.round(25 * this.costMul);
    // short labels: the HUD tile fits about two lines
    const af = !!g.unlocks.afterlifeForm, after = this.form === 'afterlife', omni = this.form === 'omnigod';
    if (this.form === 'forgottengod') return this.forgottenRows(g, en, bc, pc, teamOk);
    const letGo = !this.transformed && g.forgetAnywhere?.();
    let tLabel = tLocked ? 'Locked' : letGo ? 'hold LET GO' : g.formCapped?.() ? (this.transformed ? 'Revert' : 'Max (capped)') : omni ? (this.omniLevel >= 12 && g.unlocks.forgottenGod ? 'Revert / hold Let Go' : 'Revert') : after ? (g.unlocks.omnigod ? 'Revert / hold Ascend' : 'Revert') : this.form === 'maxpower' ? (af ? 'Revert / hold Ascend' : g.unlocks.atomic ? 'Revert / hold Atomic' : 'Revert') : cor ? 'Revert' : atomic ? (g.unlocks.corrupted ? 'Revert / hold Corrupt' : 'Revert') : af ? 'Max / hold Ascend' : g.unlocks.atomic ? 'Max / hold Atomic' : 'Maximum Power';
    return [
      { id: 'energy', k: 'E', label: cor ? 'Void Blast' : atomic ? 'Atomic Blast' : omni ? (this.omniLevel >= 6 ? 'Triangle Volley' : 'White Triangles') : after ? 'Triangle Blast' : this.transformed ? 'Maximum Blast' : 'Energy Blast', cost: String(blastCost), off: en < blastCost },
      { id: 'blink', k: 'F', label: 'Blink / Portal', cost: `${bc}/${pc}`, off: en < bc || this.blinkCd > 0 },
      { id: 'dodge', k: '⇧', label: this.transformed ? 'Flash Step' : 'Dodge', off: this.dodgeCd > 0 },
      { id: 'transform', k: 'T', label: tLabel, locked: tLocked, ready: (!tLocked && !this.transformed && (this.charge >= 100 || g.freeTransform || letGo) && !(this.exhausted > 0)) || (omni && this.omniLevel >= 12 && !!g.unlocks.forgottenGod), meter: letGo ? 1 : this.charge / 100 },
      { id: 'ultimate', k: 'R', label: cor ? 'Corrupted Overdrive' : atomic ? 'Atomic Overdrive' : omni ? (this.omniLevel >= 12 ? 'REALITY REWRITE' : 'Omni Overdrive') : after ? 'Afterlife Overdrive' : this.transformed ? 'Overdrive Wave' : g.unlocks.grasp ? 'Devil\'s Grasp' : 'Rift Barrage', ready: this.ult >= 100 || g.infiniteEnergy, meter: this.ult / 100 },
      { id: 'team', k: 'V', label: 'Supernova Breaker', ready: teamOk && (this.team2 >= 100 || g.infiniteEnergy), off: !teamOk, meter: this.team2 / 100 },
    ];
  }

  onLand(impact) {
    super.onLand(impact);
    this.jumps = 0; this.airDodge = false;
    if (impact > 12) { this.landT = 0.18; this.game.audio.play('land', { at: this.pos }); this.game.fx.dust(this.pos, 0.5); }
  }
}
