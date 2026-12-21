import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';
import { spawnZero, COLLAPSED_PARTS } from './zero-enemies.js';

const WHITE = 0xf4f6ff, INK = 0x07070e, RED = 0xff5a6a;
/** The world colour of each phase (the Zero Point, Battle City, the Gaming Afterlife, the Convergence). */
const PHASE_COLOR = [WHITE, 0xb04cff, 0x38b6ff, 0xffd98a];
const WORLD_COLORS = [0xb04cff, 0x6ad8ff, 0xe0b060, 0x9aff6a, 0xffd040, 0x38b6ff];
const FORM_NAME = { base: 'BASE FORM', maxpower: 'MAXIMUM POWER', atomic: 'ATOMIC ZERO', corrupted: 'CORRUPTED', afterlife: 'AFTERLIFE', omnigod: 'OMNIPOTENT GOD', forgottengod: 'THE FORGOTTEN GOD', isaiah: 'ISAIAH' };

/**
 * Chapter 12 final boss: THE COLLAPSE — ZERO given a shape. Every world that
 * fell into the Zero Point is still falling inside it. An original entity for
 * this non-canon continuity. The fight moves through four universes:
 *   I.   THE ZERO POINT (the Core). RIFT BOLTS in every world's colour, SHARD
 *        RAIN, and THE PULL: a channel that drags the heroes in — land hits
 *        to break it.
 *   II.  BATTLE CITY (the Plaza). FALLING WORLDS: pieces of the other worlds
 *        crash down across the plaza. It calls the Collapsed.
 *   III. THE GAMING AFTERLIFE (the Throne of Triangles). GAME OVER: the floor
 *        will be wiped except for three white triangles — stand on one.
 *   IV.  THE CONVERGENCE (the Collision Point). EVERY WORLD AT ONCE: it splices
 *        natives of two worlds together, and starts the ZERO COUNTDOWN — three
 *        world orbs circle it; break them all before zero, or everything is
 *        wiped. Friends Colton earned in earlier chapters come through to help.
 * Throughout, it ADAPTS: deal too much damage with one form and it stops
 * feeling that form until you switch.
 */
export class Collapse extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'The Collapse', hp: opts.hp || 12000, radius: 0.65, height: 2.8, poise: 380 });
    this.isBoss = true;
    this.kind = 'collapse';
    this.faction = 'collapse';
    this.rig = new Rig(CHARACTER_LOOKS.collapse);
    game.scene.add(this.rig.root);
    this.rig.setGlow(2, WHITE);
    // a black sphere where its head should be a crown: ZERO, small, inside it
    this.zeroMat = new THREE.MeshBasicMaterial({ color: INK });
    this.rimMat = new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.6, side: THREE.BackSide, depthWrite: false });
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), this.zeroMat);
    const rim = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), this.rimMat);
    this.orb.add(rim);
    this.orb.position.set(0, 2.05, -0.1);
    this.ringMat = new THREE.MeshBasicMaterial({ color: WHITE });
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 4, 40), this.ringMat);
    this.halo.position.set(0, 1.74, -0.26);
    this.rig.root.add(this.orb, this.halo);
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.75, 0.5, 0.25];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(0, 60, -900);
    this.arenaR = opts.arenaR || 22;
    this.move = null;
    this.cd = 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.rainCd = 7; this.pullCd = 12; this.callCd = 16; this.debrisCd = 99; this.overCd = 99; this.spliceCd = 99; this.countCd = 99;
    this.channel = null;     // THE PULL
    this.marks = [];
    this.orbs = [];
    this.count = null;       // ZERO COUNTDOWN
    this.exposedT = 0;
    this.adapt = {};         // damage taken per form
    this.adapted = null;     // the form it has stopped feeling
    this.adaptions = 0;
  }

  get dmgMul() { return 1 + (this.phase - 1) * 0.08; }
  get color() { return PHASE_COLOR[this.phase - 1] || WHITE; }
  orbsUp() { return this.orbs.filter((o) => o.alive).length; }

  // ---------------------------------------------------------------- damage
  formOf(a) { return a === this.game.companion || a?.kit === 'isaiah' ? 'isaiah' : a?.form || 'base'; }
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.state === 'defeated') return 'immune';
    const a = hit.attacker;
    if (a?.team === 'hero' && (a === g.player || a === g.companion)) {
      const f = this.formOf(a);
      if (this.adapted === f) {
        hit.dmg *= 0.55;
        if ((this._adT || 0) < g.time) { this._adT = g.time + 2.5; g.popup(`IT ADAPTED TO ${FORM_NAME[f] || f.toUpperCase()} — switch forms`, 'warn'); }
      } else {
        this.adapt[f] = (this.adapt[f] || 0) + hit.dmg;
        // switching away for long enough makes it forget what it learned
        if (this.adapted && this.adapt[f] > 380) { g.popup('IT LOST TRACK — its adaptation is gone', 'perfect'); this.adapted = null; this.adapt = {}; g.events.emit('adaptBroken'); }
        else if (!this.adapted && this.adapt[f] > (this.phase >= 3 ? 1100 : 1400) && f !== 'isaiah') {
          this.adapted = f; this.adapt = {}; this.adaptions++;
          g.popup(`THE COLLAPSE ADAPTS — ${FORM_NAME[f] || f.toUpperCase()} hurts it less`, 'warn');
          g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), WHITE, 0.5, 6, 0.6);
          if (!g._adaptTip) { g._adaptTip = true; g.ui.hint('The Collapse ADAPTS to the form that hurts it most. Change transformation (or let Isaiah take over) and it loses track.', 10); }
          g.events.emit('adapted', f);
        }
      }
    }
    if (this.exposedT > 0 && a?.team === 'hero') hit.dmg *= 1.5;
    if (this.channel && a?.team === 'hero') {
      this.channel.hits++;
      if (this.channel.hits >= this.channel.need) this.breakChannel();
    }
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
    if (this.poise <= 0 && this.state !== 'stunned' && !this.channel && !this.count) { this.poise = this.maxPoise; this.stagger(1.5); this.game.popup('THE COLLAPSE STAGGERS', 'perfect'); }
  }
  stagger(t) { this.move = null; this.clearMarks(); this.setState('stunned'); this.stunT = t; }
  parried() { if (this.phase < 4) this.stagger(1.1); }
  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null; this.channel = null; this.count = null;
    this.clearHazards(true);
    this.setState('defeated');
    g.onBossDefeated(this, hit);
  }
  clearMarks() { for (const m of this.marks) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.marks = []; }
  clearOrbs() { for (const o of this.orbs) if (!o.removeMe) { o.alive = false; o.removeMe = true; } this.orbs = []; this.count = null; }
  clearHazards(all = false) {
    const g = this.game;
    g.hazards.clear(this);
    this.clearMarks();
    this.channel = null;
    if (all) this.clearOrbs();
  }

  // ---------------------------------------------------------------- helpers
  /** Move the fight to a new universe (the game calls this between phases). */
  setArena(center, r) { this.arena.copy(center); this.arenaR = r; }
  spotInArena(near, rMin, rMax) {
    const A = this.arena;
    for (let k = 0; k < 40; k++) {
      const a = rand(0, Math.PI * 2), r = rand(rMin, rMax);
      const x = near.x + Math.cos(a) * r, z = near.z + Math.sin(a) * r;
      if (Math.hypot(x - A.x, z - A.z) > this.arenaR - 3) continue;
      return new THREE.Vector3(x, A.y, z);
    }
    return new THREE.Vector3(A.x + rand(-4, 4), A.y, A.z + rand(-4, 4));
  }
  inArena(p, pad = 0) { return Math.hypot(p.x - this.arena.x, p.z - this.arena.z) <= this.arenaR + pad; }
  heroes() { const g = this.game; return [g.player, g.companion].filter((h) => h?.alive && !h.downed); }
  call(n, types) {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const type = types[i % types.length];
      const e = spawnZero(g, type, this.spotInArena(this.pos, 6, 14));
      e.summonedBy = this; e.faction = 'collapse';
    }
    g.refreshActorList?.();
  }
  /** A white mark on the floor (safe triangles, debris shadows). */
  markTri(p, r, color = WHITE, opacity = 0.45) {
    const g = this.game;
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 3), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, p.y + 0.09, p.z);
    g.scene.add(m);
    this.marks.push(m);
    return m;
  }

  // ---------------------------------------------------------------- THE PULL
  startChannel() {
    const g = this.game;
    this.move = null;
    this.channel = { t: 0, dur: 4.5, hits: 0, need: g.companion?.enabled ? 9 : 7 };
    this.pullCd = this.phase === 1 ? rand(13, 16) : rand(17, 20);
    g.popup('THE PULL — hit it to break the channel!', 'warn');
    g.audio.play('charge', { pitch: 0.4, vol: 0.9 });
    if (!g._bigPullTip) { g._bigPullTip = true; g.ui.hint('THE PULL drags everyone toward the Collapse. Run outward and land hits to break it before it bursts.', 9); }
    g.events.emit('collapsePull');
  }
  breakChannel() {
    const g = this.game;
    this.channel = null;
    g.popup('THE PULL IS BROKEN', 'perfect');
    g.audio.play('parry', { pitch: 0.6 });
    g.fx.flash(this.center, WHITE, 0.4, 3, 0.4);
    g.profile.stat('pullsBroken');
    g.events.emit('collapsePullBroken');
    this.stagger(2.4);
  }
  tickChannel(dt) {
    const g = this.game, c = this.channel;
    c.t += dt;
    this.physicsDamp(dt, 8);
    this.rig.pose(P.power(g.time), 8);
    this.rig.setGlow(3 + 3 * (c.t / c.dur), WHITE);
    for (const h of this.heroes()) {
      if (!h.grounded || h.untargetable) continue;
      const dx = this.pos.x - h.pos.x, dz = this.pos.z - h.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d < 2) continue;
      const k = 3.6 + 2.4 * Math.min(1, c.t / c.dur);
      h.pos.x += (dx / d) * k * dt; h.pos.z += (dz / d) * k * dt;
    }
    if (Math.random() < 0.6) g.fx.aura(this.pos, 1.3, WHITE, 2, { h: this.height, rise: -1.5 });
    if (Math.random() < 0.5) { const a = rand(0, Math.PI * 2), r = rand(6, 14); g.fx.burst(this.pos.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.5, Math.sin(a) * r)), 1, pick(WORLD_COLORS), { speed: 1, size: 0.3, tri: true }); }
    if (c.t >= c.dur) {
      this.channel = null;
      blast(g, this, 'enemy', this.center, 7, { dmg: 34 * this.dmgMul, knock: 10, launch: 5, poise: 90, type: 'energy', unblockable: true, parryable: false });
      g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), WHITE, 0.5, 8, 0.7);
      g.fx.flash(this.center, WHITE, 0.7, 6, 0.5);
      g.audio.play('explosion', { at: this.pos, size: 1 });
      g.shake(0.6, this.pos);
      g.events.emit('collapseBurst');
      this.endMove(1.2);
    }
  }

  // ---------------------------------------------------------------- ZERO COUNTDOWN (phase IV)
  startCountdown() {
    const g = this.game;
    this.clearOrbs();
    this.countCd = rand(26, 30);
    this.count = { t: 12, last: 13 };
    for (let i = 0; i < 3; i++) {
      const o = new WorldOrb(g, this, i, WORLD_COLORS[(i * 2 + Math.floor(rand(0, 2))) % WORLD_COLORS.length]);
      g.actors.push(o);
      this.orbs.push(o);
    }
    g.refreshActorList?.();
    g.popup('ZERO COUNTDOWN — break the three world orbs!', 'warn');
    g.audio.play('rumble', { at: this.pos, vol: 0.8 });
    if (!g._countTip) { g._countTip = true; g.ui.hint('Three world orbs circle the Collapse. Break all three before the count reaches zero — or everything is wiped.', 10); }
    g.events.emit('countdown');
  }
  orbBroken() {
    const g = this.game;
    if (!this.count) return;
    const left = this.orbsUp();
    if (left) { g.popup(`A WORLD ORB BREAKS — ${left} left`, 'perfect'); return; }
    this.count = null;
    this.exposedT = 6;
    this.stagger(3.5);
    g.popup('THE COUNTDOWN STOPS — IT IS EXPOSED (+50% damage)', 'perfect');
    g.profile.stat('countdownsStopped');
    g.events.emit('countdownStopped');
  }
  tickCount(dt) {
    const g = this.game, c = this.count;
    c.t -= dt;
    const s = Math.ceil(c.t);
    if (s < c.last && s >= 0) { c.last = s; if (s <= 5 || s % 3 === 0) g.popup(`ZERO IN ${s}`, s <= 3 ? 'warn' : 'info'); g.audio.play('blip', { pitch: 0.6 + (12 - s) * 0.04, vol: 0.6 }); }
    if (c.t > 0) return;
    // ZERO: everything is wiped (it never quite kills)
    this.count = null;
    this.clearOrbs();
    g.flash(0xffffff, 0.9); g.shake(0.9);
    g.audio.play('explosion', { size: 1.6, pitch: 0.5 });
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), WHITE, 0.6, this.arenaR + 6, 0.9);
    const held = g.wrenHolds ? 0.5 : 1;
    if (held < 1) { g.popup('WREN HOLDS THE SAVE — ZERO only half lands', 'perfect'); g.events.emit('wrenHeld'); }
    for (const h of this.heroes()) {
      if (h.invuln || h.untargetable) continue;
      h.hp = Math.max(1, h.hp - Math.round(55 * held * this.dmgMul * g.settings.diff.dmgTaken));
      h.vel.y = 6;
    }
    if (g.player.transformed) g.player.energy = Math.max(0, g.player.energy - 30);
    g.popup('ZERO', 'warn');
    g.events.emit('zeroWipe');
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.exposedT > 0) { this.exposedT -= dt; if (Math.random() < 0.4) g.fx.burst(this.center, 1, RED, { speed: 2, size: 0.3, tri: true }); }
    if (this.count) this.tickCount(dt);
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (this.stunT <= 0) { this.setState('idle'); this.cd = 0.5; }
      this.physics(dt);
      return this.finish(dt);
    }
    if (this.channel) { this.tickChannel(dt); this.physics(dt); return this.finish(dt); }
    const pl = g.player, c = g.companion;
    const heroes = [pl, c].filter((h) => h?.alive && !h.downed && !h.untargetable);
    const allies = g.actors.filter((a) => a.isAlly && a.alive && Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) < 10);
    this.target = g.assists?.decoyFor(this.pos, 40) || (allies.length && Math.random() < 0.15 ? pick(allies) : null) || (heroes.includes(pl) && (Math.random() < 0.8 || heroes.length === 1) ? pl : heroes[0] || null);
    const erased = this.erasedUntil > g.time;
    for (const k of ['cd', 'rainCd', 'pullCd', 'callCd', 'debrisCd', 'overCd', 'spliceCd', 'countCd']) this[k] -= dt;
    if (!this.move && !erased && this.target) {
      if (this.phase === 4 && !this.count && this.countCd <= 0) this.startCountdown();
      else if (this.phase !== 3 && this.pullCd <= 0 && !this.count) { this.startChannel(); this.physics(dt); return this.finish(dt); }
      else if (this.phase === 3 && this.overCd <= 0) { this.overCd = rand(15, 18); this.move = { name: 'gameover', t: 0, step: 0, hit: new Set() }; }
      else if (this.phase === 2 && this.debrisCd <= 0) { this.debrisCd = rand(10, 13); this.move = { name: 'debris', t: 0, step: 0, hit: new Set() }; }
      else if (this.phase === 4 && this.spliceCd <= 0) { this.spliceCd = rand(18, 22); this.move = { name: 'splice', t: 0, step: 0, hit: new Set() }; }
      else if (this.rainCd <= 0) { this.rainCd = rand(9, 12); this.move = { name: 'rain', t: 0, step: 0, hit: new Set() }; }
      else if (this.callCd <= 0) {
        this.callCd = rand(20, 24);
        if (g.actors.filter((a) => a.summonedBy === this && a.alive && !a.isBossPart).length < 3) this.move = { name: 'call', t: 0, step: 0, hit: new Set() };
      }
    }
    if (this.move) this.tickMove(dt);
    else this.think(dt, erased);
    this.physics(dt);
    this.finish(dt);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  think(dt, erased) {
    const g = this.game, t = this.target;
    if (!t) { this.rig.pose(P.idle(g.time), 6); this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(7, dt));
    const sp = (5.4 + this.phase * 0.3) * (erased ? 0.5 : 1);
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    if (d > 5.5) want.copy(toT).multiplyScalar(sp);
    else if (d < 2.4) want.copy(toT).multiplyScalar(-sp * 0.5);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
    if (Math.random() < dt * 0.6) this.strafe *= -1;
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > this.arenaR - 3) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(6, dt);
    this.vel.z += (want.z - this.vel.z) * damp(6, dt);
    const s = Math.hypot(this.vel.x, this.vel.z);
    if (s > 0.6) { this.runPh += dt * (3 + s * 0.6); this.rig.pose(P.run(this.runPh, Math.min(1, s / 7), 0.15), 12); } else this.rig.pose(P.idle(g.time), 8);
    if (erased) { if (Math.random() < dt * 6) g.fx.burst(this.center, 1, WHITE, { speed: 2, size: 0.3, tri: true }); return; }
    if (this.cd <= 0) this.chooseMove(d);
  }

  chooseMove(d) {
    const opts = ['blink', 'volley'];
    if (d < 4) opts.push('combo', 'combo', 'combo');
    else opts.push('blink', 'volley');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set() };
  }
  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.phase >= 3 ? 0.8 : 1.05;
    this.cd = rand(base, base + 0.6) * rec;
    this.rig.setGlow(2 + this.phase * 0.5, this.color);
  }
  windup(dt, dur, col = this.color) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(9, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(2 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.4) this.game.fx.aura(this.pos, 0.8, col, 1, { h: this.height });
    return m.t / dur;
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    if (this.erasedUntil > g.time && !m.fired) { this.endMove(0.6); return; }
    switch (m.name) {
      case 'combo': {
        if (m.step === 0) { this.windup(dt, 0.32); this.rig.pose(sampleAnim(ANIMS.jab, Math.min(1, m.t / 0.32) * 0.3), 18); if (m.t > 0.32) { m.step = 1; m.t = 0; } break; }
        const anim = m.step === 1 ? ANIMS.cross : m.step === 2 ? ANIMS.heavySwing : ANIMS.smash;
        this.rig.pose(sampleAnim(anim, Math.min(1, m.t / 0.42)), 20);
        if (m.t > 0.14 && !m.hit.has('s' + m.step)) {
          m.hit.add('s' + m.step); m.fired = true;
          const f = this.forward; this.vel.x = f.x * 6; this.vel.z = f.z * 6;
          if (m.step < 3) {
            melee(g, this, { range: 2.9, arc: 2.2, dmg: 19 * this.dmgMul, knock: 3, poise: 35, type: 'light' }, new Set());
            g.fx.slash(this.center.addScaledVector(f, 0.6), this.yaw, m.step === 1 ? WHITE : this.color, 1.2, m.step === 1 ? 1 : -1);
            g.audio.play('swing', { at: this.pos, pitch: 0.8 });
          } else {
            const c = this.pos.clone().addScaledVector(f, 1.8);
            blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), 3.8, { dmg: 30 * this.dmgMul, knock: 11, launch: 5, poise: 70, type: 'heavy' });
            g.fx.ring(c.clone().setY(this.pos.y + 0.12), this.color, 0.5, 4.8, 0.45);
            g.audio.play('heavyHit', { at: c, pitch: 0.55 });
            g.shake(0.35, c);
          }
        }
        if (m.t > 0.45) { if (m.step < 3) { m.step++; m.t = 0; } else this.endMove(1.1); }
        break;
      }
      case 'blink': {
        if (m.step === 0) {
          this.windup(dt, 0.5, WHITE); this.rig.pose(P.cast(), 12);
          if (m.t > 0.5 && t) {
            g.fx.burst(this.center, 18, INK, { speed: 5, size: 0.35, tri: true });
            const back = t.forward.clone().multiplyScalar(-2.4);
            const to = new THREE.Vector3(t.pos.x + back.x, this.arena.y, t.pos.z + back.z);
            if (!this.inArena(to, -1.5)) to.set(t.pos.x - back.x, this.arena.y, t.pos.z - back.z);
            if (!this.inArena(to, -1.5)) to.copy(this.spotInArena(t.pos, 2, 4));
            this.pos.x = to.x; this.pos.z = to.z;
            this.pos.y = g.col.groundHeight(to.x, to.z, this.arena.y + 2, 0.4);
            this.faceTowards(t.pos.x, t.pos.z, 1);
            g.audio.play('dodge', { at: this.pos, pitch: 0.8 });
            g.fx.burst(this.center, 18, WHITE, { speed: 5, size: 0.35, tri: true });
            m.step = 1; m.t = 0; m.fired = true;
          }
          break;
        }
        this.rig.pose(sampleAnim(ANIMS.heavySwing, Math.min(1, m.t / 0.4)), 22);
        if (m.t > 0.34 && !m.hit.has('b')) {
          m.hit.add('b');
          melee(g, this, { range: 3, arc: 2.4, dmg: 25 * this.dmgMul, knock: 7, poise: 55, type: 'heavy' }, new Set());
          g.fx.slash(this.center.addScaledVector(this.forward, 0.6), this.yaw, WHITE, 1.4, 0.4);
          g.audio.play('swing', { at: this.pos, pitch: 0.65 });
        }
        if (m.t > 0.75) this.endMove();
        break;
      }
      case 'volley': {
        // RIFT BOLTS: one in every world's colour
        if (m.t < 0.55) { this.windup(dt, 0.55); this.rig.pose(P.cast(), 12); break; }
        if (!m.fired && t) {
          m.fired = true;
          const n = 4 + this.phase;
          const from = this.center.add(new THREE.Vector3(0, 0.6, 0));
          const base = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.15;
            const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
            dir.y = (t.center.y - from.y) / Math.max(4, Math.hypot(t.pos.x - from.x, t.pos.z - from.z));
            g.projectiles.spawn({ pos: from.clone().addScaledVector(dir, 0.8), vel: dir.normalize().multiplyScalar(22), team: 'enemy', owner: this, dmg: 12 * this.dmgMul, radius: 0.45, size: 0.55, life: 2.4, color: WORLD_COLORS[i % WORLD_COLORS.length], knock: 4, tri: true });
          }
          g.audio.play('bolt', { at: this.pos, pitch: 0.8 });
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.6), 10);
        if (m.t > 1) this.endMove();
        break;
      }
      case 'rain': {
        // SHARD RAIN: pieces of ZERO fall where the heroes stand
        if (m.t < 0.7) { this.windup(dt, 0.7, WHITE); this.rig.pose(P.victory(g.time), 12); break; }
        if (!m.fired) {
          m.fired = true;
          const targets = this.heroes();
          const n = 4 + this.phase;
          for (let i = 0; i < n; i++) {
            const near = targets[i % Math.max(1, targets.length)]?.pos || this.pos;
            const p = i < targets.length ? near.clone() : this.spotInArena(near, 2, 8);
            g.hazards.burst({ pos: p, r: 2.3, delay: 1.1 + i * 0.12, color: i % 2 ? WHITE : this.color, owner: this, pillar: true, spec: { dmg: 22 * this.dmgMul, knock: 7, launch: 3, poise: 50, type: 'heavy' } });
          }
          g.popup('SHARD RAIN', 'warn');
          g.audio.play('rumble', { at: this.pos, vol: 0.6 });
        }
        this.rig.pose(sampleAnim(ANIMS.smash, 0.7), 10);
        if (m.t > 1.3) this.endMove(0.8);
        break;
      }
      case 'debris': {
        // FALLING WORLDS (Battle City): other worlds come down across the plaza
        if (m.t < 0.9) { this.windup(dt, 0.9, PHASE_COLOR[1]); this.rig.pose(P.victory(g.time), 12); break; }
        if (!m.fired) {
          m.fired = true;
          const targets = this.heroes();
          for (let i = 0; i < 10; i++) {
            const near = targets[i % Math.max(1, targets.length)]?.pos || this.pos;
            const p = i < targets.length ? near.clone() : this.spotInArena(i < 6 ? near : this.arena, 3, i < 6 ? 10 : this.arenaR - 3);
            g.hazards.burst({ pos: p, r: 3.2, delay: 1.5 + i * 0.18, color: WORLD_COLORS[i % WORLD_COLORS.length], owner: this, pillar: true, spec: { dmg: 26 * this.dmgMul, knock: 9, launch: 4, poise: 60, type: 'heavy' } });
          }
          g.popup('FALLING WORLDS — keep moving', 'warn');
          g.audio.play('rumble', { at: this.pos, vol: 0.9, pitch: 0.7 });
          g.shake(0.4);
          g.events.emit('fallingWorlds');
        }
        this.rig.pose(sampleAnim(ANIMS.smash, 0.7), 10);
        if (m.t > 1.6) this.endMove(0.8);
        break;
      }
      case 'gameover': {
        // GAME OVER (the Gaming Afterlife): only three white triangles are safe
        if (m.step === 0) {
          m.step = 1;
          m.safe = [];
          const a0 = rand(0, Math.PI * 2);
          for (let i = 0; i < 3; i++) {
            const a = a0 + (i / 3) * Math.PI * 2, r = rand(7, Math.max(8, this.arenaR - 5));
            const p = new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r);
            p.y = g.col.groundHeight(p.x, p.z, this.arena.y + 2, 0.4);
            m.safe.push(p);
            this.markTri(p, 2.6, WHITE, 0.7);
          }
          g.popup('GAME OVER IN 3 — stand on a white triangle!', 'warn');
          g.audio.play('ui_deny', { pitch: 0.5 });
          if (!g._overTip) { g._overTip = true; g.ui.hint('GAME OVER wipes the whole floor except the three white triangles. Get onto one before the count ends.', 9); }
          g.events.emit('gameOverStart');
        }
        this.physicsDamp(dt, 10);
        this.rig.pose(P.charge(g.time), 12);
        this.rig.setGlow(2 + m.t * 1.6, PHASE_COLOR[2]);
        for (const mk of this.marks) mk.material.opacity = 0.5 + 0.3 * Math.sin(g.time * 10);
        const s = Math.ceil(3.2 - m.t);
        if (s !== m.last && s > 0) { m.last = s; if (s < 3) g.popup(`GAME OVER IN ${s}`, 'warn'); g.audio.play('blip', { pitch: 0.5 + (3 - s) * 0.1 }); }
        if (m.t >= 3.2 && !m.fired) {
          m.fired = true;
          g.flash(0xd0e8ff, 0.5); g.shake(0.6);
          g.audio.play('explosion', { size: 1.2, pitch: 0.7 });
          g.fx.ring(this.arena.clone().setY(this.arena.y + 0.2), PHASE_COLOR[2], 0.5, this.arenaR + 2, 0.7);
          let saved = 0;
          for (const h of this.heroes()) {
            const safe = m.safe.some((p) => Math.hypot(h.pos.x - p.x, h.pos.z - p.z) < 2.8);
            if (safe) { if (h === g.player) saved = 1; continue; }
            if (h.invuln || h.untargetable) continue;
            h.hp = Math.max(1, h.hp - Math.round(48 * this.dmgMul * g.settings.diff.dmgTaken));
            h.vel.y = 5;
            g.fx.burst(h.center, 20, PHASE_COLOR[2], { speed: 6, size: 0.35, tri: true });
          }
          g.popup(saved ? 'CONTINUE? — you stood on a triangle' : 'GAME OVER', saved ? 'perfect' : 'warn');
          if (saved) g.events.emit('gameOverSafe');
        }
        if (m.t > 3.8) this.endMove(0.8);
        break;
      }
      case 'splice': {
        // EVERY WORLD AT ONCE (the Convergence): it splices two worlds into one body
        if (m.t < 0.8) { this.windup(dt, 0.8, PHASE_COLOR[3]); this.rig.pose(P.victory(g.time), 12); break; }
        if (!m.fired) {
          m.fired = true;
          const n = g.actors.filter((a) => a.summonedBy === this && a.alive && !a.isBossPart).length;
          if (n < 4) {
            for (let i = 0; i < 2; i++) {
              const e = spawnZero(g, 'collapsed', this.spotInArena(this.pos, 6, 13), { parts: pick(COLLAPSED_PARTS) });
              e.summonedBy = this; e.faction = 'collapse';
            }
            g.refreshActorList?.();
          }
          g.popup('EVERY WORLD AT ONCE — it splices worlds together', 'warn');
          g.audio.play('glitch', { pitch: 0.5, vol: 0.8 });
          g.events.emit('spliced');
        }
        if (m.t > 1.2) this.endMove();
        break;
      }
      case 'call': {
        if (m.t < 0.7) { this.windup(dt, 0.7); this.rig.pose(P.victory(g.time), 12); break; }
        if (!m.fired) {
          m.fired = true;
          if (this.phase === 1) this.call(2, ['singularity', 'glitchling']);
          else if (this.phase === 2) this.call(2, ['collapsed', 'singularity']);
          else if (this.phase === 3) this.call(2, ['singularity', 'respawner']);
          else this.call(1, ['singularity']);
          g.events.emit('collapseCalled');
        }
        if (m.t > 1.1) this.endMove();
        break;
      }
      default: this.endMove();
    }
  }

  finish(dt) {
    const g = this.game;
    this.halo.rotation.z += dt * 0.6;
    this.ringMat.color.set(this.adapted ? RED : this.color);
    this.rimMat.opacity = 0.45 + 0.2 * Math.sin(g.time * 3) + (this.channel ? 0.3 : 0);
    if (this.alive && Math.random() < 0.15) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.5, pick(WORLD_COLORS), 1, { h: 0.4, rise: 0.8 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearHazards(true);
    this.orb.children[0].geometry.dispose(); this.orb.geometry.dispose(); this.zeroMat.dispose(); this.rimMat.dispose();
    this.halo.geometry.dispose(); this.ringMat.dispose();
    this.rig.dispose();
  }
}

/** A world orb circling the Collapse during the ZERO COUNTDOWN. */
export class WorldOrb extends Actor {
  constructor(game, boss, i, color) {
    super(game, { team: 'enemy', name: 'World Orb', hp: game.mode === 'sandbox' ? 260 : 320, radius: 0.8, height: 1.6, poise: 9999 });
    this.isBossPart = true;
    this.flying = true;
    this.boss = boss; this.i = i; this.color = color;
    this.ang = (i / 3) * Math.PI * 2;
    this.mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.3, flatShading: true });
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), this.mat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 4, 24), new THREE.MeshBasicMaterial({ color: WHITE }));
    ring.rotation.x = Math.PI / 2;
    const root = new THREE.Group();
    ball.position.y = 0.8; ring.position.y = 0.8;
    root.add(ball, ring);
    this.ball = ball;
    this.rig = { root, flash: () => { this.mat.emissive.set(0xffffff); setTimeout(() => this.mat.emissive.set(this.color), 70); }, pose() {}, update() {}, dispose: () => { root.removeFromParent(); ball.geometry.dispose(); ring.geometry.dispose(); ring.material.dispose(); } };
    game.scene.add(root);
    this.place(0);
  }
  place(dt) {
    const b = this.boss;
    this.ang += dt * 0.7;
    const r = 6.5;
    this.pos.set(b.pos.x + Math.cos(this.ang) * r, b.pos.y + 1.2, b.pos.z + Math.sin(this.ang) * r);
    this.vel.set(0, 0, 0);
  }
  react() {}
  receive(hit) {
    if (!this.alive || hit.attacker?.team !== 'hero' || this.boss?.transitioning) return 'immune';
    return super.receive(hit);
  }
  die() {
    const g = this.game;
    this.alive = false; this.removeMe = true;
    g.fx.burst(this.center, 50, this.color, { speed: 10, size: 0.45, tri: true });
    g.audio.play('crumble', { at: this.pos });
    g.shake(0.3, this.pos);
    g.profile.stat('orbsBroken');
    g.events.emit('orbBroken', this);
    this.boss?.orbBroken?.(this);
  }
  update(dt) {
    this.tickCommon(dt);
    if (!this.boss?.alive) { this.alive = false; this.removeMe = true; return; }
    this.place(dt);
    this.ball.rotation.y += dt * 2;
    this.syncRig();
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}
