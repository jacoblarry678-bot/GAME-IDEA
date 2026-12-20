import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';
import { spawnAscent, CapPylon } from './ascent-enemies.js';

const GOLD = 0xffd98a, WHITE = 0xf6f4ec, RED = 0xff6a5a;

/**
 * Chapter 11 boss: THE LIMIT — the thing that decided every power in the
 * multiverse stops at Twelve. An original entity for this non-canon
 * continuity, fought on the Summit of the Ascent.
 *   I.   THE CEILING. No hit can deal more than 60 damage to it. It drops
 *        CEILING FALL slabs, fires a LEVEL LOCK beam that knocks three levels
 *        off Omnipotent God, and calls Limiters.
 *   II.  LEVEL CAP. Three Cap Pylons rise: while any stands, nothing above
 *        Maximum Power works (higher forms are forced down) and the Limit
 *        takes half damage. Every pylon broken staggers it. They come back.
 *   III. LEVEL THIRTEEN. Colton lets go and becomes the Forgotten God. The
 *        Limit takes a quarter of the damage from anything that can still be
 *        measured; Erase strips its ceiling (+50% damage for 5 s). It answers
 *        with REMEASURE: a three-second lock-on that an Unseen Step breaks —
 *        if it lands, the form forgets one more ability.
 */
export class Limit extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'The Limit', hp: 9000, radius: 0.6, height: 2.7, poise: 360 });
    this.isBoss = true;
    this.kind = 'limit';
    this.faction = 'limit';
    this.rig = new Rig(CHARACTER_LOOKS.limit);
    game.scene.add(this.rig.root);
    this.rig.setGlow(2, GOLD);
    // a halo behind its head and a flat ceiling it carries above it
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 32), new THREE.MeshBasicMaterial({ color: GOLD }));
    this.halo.position.set(0, 1.74, -0.24); // rig-local units (the rig is scaled up)
    this.ceilMat = new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    this.ceil = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 24), this.ceilMat);
    this.ceil.position.set(0, 2.3, 0);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.04, 4, 32), new THREE.MeshBasicMaterial({ color: GOLD }));
    edge.rotation.x = Math.PI / 2; this.ceil.add(edge);
    this.rig.root.add(this.halo, this.ceil);
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.66, 0.33];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(0, 460, -82);
    this.arenaR = opts.arenaR || 20;
    this.move = null;
    this.cd = 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.fallCd = 6; this.lockCd = 9; this.callCd = 14; this.crownCd = 99; this.remeasureCd = 99;
    this.pylons = []; this.pylonCd = 0;
    this.ceilingOff = 0;     // seconds its ceiling is erased (phase III)
    this.marks = [];
    this.remeasures = 0; this.remeasureBroken = 0;
  }

  get dmgMul() { return this.phase === 3 ? 1.2 : this.phase === 2 ? 1.1 : 1; }
  get pylonsUp() { return this.pylons.filter((p) => p.alive).length; }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.state === 'defeated') return 'immune';
    const a = hit.attacker, fg = a?.form === 'forgottengod';
    if (a?.team === 'hero') {
      if (this.phase === 1 && !fg && !(this.erasedUntil > g.time) && hit.dmg > 60) {
        hit.dmg = 60;
        if ((this._capT || 0) < g.time) { this._capT = g.time + 1.4; g.popup('THE CEILING — 60', 'warn'); }
      }
      if (this.phase === 2 && this.pylonsUp > 0) hit.dmg *= 0.5;
      if (this.phase === 3 && !fg) {
        hit.dmg *= 0.25;
        if ((this._meaT || 0) < g.time) { this._meaT = g.time + 3; g.popup('MEASURED — it barely feels it', 'warn'); }
      }
      if (this.ceilingOff > 0) hit.dmg *= 1.5;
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
    if (this.poise <= 0 && this.state !== 'stunned' && !this.move?.channel) { this.poise = this.maxPoise; this.stagger(1.5); this.game.popup('THE LIMIT STAGGERS', 'perfect'); }
  }
  stagger(t) { this.move?.beam && (this.move.beam.t = this.move.beam.dur); this.move = null; this.clearMarks(); this.setState('stunned'); this.stunT = t; }
  parried() { if (this.phase < 3) this.stagger(1.1); }
  /** Erase (the Forgotten God) strips its ceiling. */
  onErased() {
    const g = this.game;
    if (this.phase < 3) return;
    const first = !(this.ceilingOff > 0);
    this.ceilingOff = 5;
    if (first) {
      g.popup('ITS CEILING IS ERASED — +50% DAMAGE', 'perfect');
      g.fx.burst(this.ceil.getWorldPosition(new THREE.Vector3()), 30, WHITE, { speed: 6, size: 0.4, tri: true });
      g.events.emit('ceilingErased');
    }
  }
  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move?.beam && (this.move.beam.t = this.move.beam.dur);
    this.move = null;
    this.clearHazards(true);
    this.setState('defeated');
    g.onBossDefeated(this, hit);
  }
  clearMarks() { for (const m of this.marks) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.marks = []; }
  clearHazards(all = false) {
    const g = this.game;
    g.hazards.clear(this);
    this.clearMarks();
    if (this.move?.beam) this.move.beam.t = this.move.beam.dur;
    if (all) this.clearPylons();
  }
  clearPylons() { for (const p of this.pylons) if (p.alive || !p.removeMe) { p.alive = false; p.removeMe = true; } this.pylons = []; }

  // ---------------------------------------------------------------- helpers
  spotOnSummit(near, rMin, rMax) {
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
  callLimiters(n, type = 'limiter') {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const e = spawnAscent(g, type, this.spotOnSummit(this.pos, 6, 14));
      e.summonedBy = this; e.faction = 'limit';
    }
  }
  /** Phase II: three Cap Pylons rise around the Summit. */
  raisePylons() {
    const g = this.game, A = this.arena;
    this.clearPylons();
    const a0 = rand(0, Math.PI * 2);
    for (let i = 0; i < 3; i++) {
      const a = a0 + (i / 3) * Math.PI * 2;
      const p = new THREE.Vector3(A.x + Math.cos(a) * 13, A.y, A.z + Math.sin(a) * 13);
      p.y = g.col.groundHeight(p.x, p.z, A.y + 2, 0.4);
      const py = new CapPylon(g, p, { boss: this, hp: g.mode === 'sandbox' ? 420 : 520 });
      g.actors.push(py);
      this.pylons.push(py);
      g.fx.ring(p.clone().setY(p.y + 0.1), GOLD, 0.5, 5, 0.6);
      g.fx.burst(p.clone().setY(p.y + 2), 30, GOLD, { speed: 6, size: 0.4, up: 1, tri: true });
    }
    g.refreshActorList?.();
    g.audio.play('rumble', { at: this.pos, vol: 0.7 });
    g.popup('LEVEL CAP — three Cap Pylons hold every form at Maximum Power', 'warn');
    g.events.emit('pylonsUp');
  }
  pylonBroken() {
    const g = this.game;
    this.stagger(2);
    g.popup(this.pylonsUp ? `A CAP PYLON FELL — ${this.pylonsUp} left` : 'THE LEVEL CAP IS BROKEN — transform!', 'perfect');
    if (!this.pylonsUp) { this.pylonCd = 25; g.events.emit('capBroken'); }
  }
  /** Phase III: the summit ceiling comes down as it loses. */
  syncCeiling() {
    const g = this.game;
    if (this.phase < 3) return;
    const k = Math.max(0, Math.min(1, this.hp / (this.maxHp * 0.33)));
    g.ascent?.setCeiling(12 + 18 * k);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.ceilingOff > 0) { this.ceilingOff -= dt; if (this.ceilingOff <= 0) g.popup('Its ceiling is back', 'info'); }
    this.syncCeiling();
    if (this.phase === 2 && !this.pylonsUp) { this.pylonCd -= dt; if (this.pylonCd <= 0) this.raisePylons(); }
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (this.stunT <= 0) { this.setState('idle'); this.cd = 0.5; }
      this.physics(dt);
      return this.finish(dt);
    }
    const pl = g.player, c = g.companion;
    const heroes = [pl, c].filter((h) => h?.alive && !h.downed && !h.untargetable);
    this.target = g.assists?.decoyFor(this.pos, 40) || (heroes.includes(pl) && (Math.random() < 0.8 || heroes.length === 1) ? pl : heroes[0] || null);
    const erased = this.erasedUntil > g.time;
    this.cd -= dt; this.fallCd -= dt; this.lockCd -= dt; this.callCd -= dt; this.crownCd -= dt; this.remeasureCd -= dt;
    if (!this.move && !erased && this.target) {
      if (this.phase === 3 && this.remeasureCd <= 0) { this.remeasureCd = rand(11, 14); this.move = { name: 'remeasure', t: 0, step: 0, hit: new Set(), channel: true }; }
      else if (this.fallCd <= 0) { this.fallCd = this.phase === 3 ? rand(7, 9) : rand(8, 11); this.move = { name: 'fall', t: 0, step: 0, hit: new Set() }; }
      else if (this.phase < 3 && this.lockCd <= 0) { this.lockCd = rand(10, 13); this.move = { name: 'lock', t: 0, step: 0, hit: new Set() }; }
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
    const sp = (this.phase === 3 ? 6.2 : 5.6) * (erased ? 0.5 : 1);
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
    const base = this.phase === 3 ? 0.75 : this.phase === 2 ? 0.9 : 1.1;
    this.cd = rand(base, base + 0.6) * rec;
    this.rig.setGlow(this.phase === 3 ? 4 : this.phase === 2 ? 3 : 2, this.phase === 3 ? WHITE : GOLD);
  }
  windup(dt, dur, col = GOLD) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(9, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(2 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.4) this.game.fx.aura(this.pos, 0.8, col, 1, { h: this.height });
    return m.t / dur;
  }
  /** A gold line on the ground from the Limit toward a point (the Level Lock telegraph). */
  markLine(to) {
    const g = this.game;
    const a = this.pos.clone().setY(this.pos.y + 0.12), b = to.clone().setY(this.pos.y + 0.12);
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, len), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.atan2(d.x, d.z) + Math.PI;
    m.position.copy(a).addScaledVector(d, 0.5);
    g.scene.add(m);
    this.marks.push(m);
    return m;
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    if (this.erasedUntil > g.time && !m.fired && !m.channel) { this.endMove(0.6); return; }
    switch (m.name) {
      case 'combo': {
        if (m.step === 0) { this.windup(dt, 0.32); this.rig.pose(sampleAnim(ANIMS.jab, Math.min(1, m.t / 0.32) * 0.3), 18); if (m.t > 0.32) { m.step = 1; m.t = 0; } break; }
        const anim = m.step === 1 ? ANIMS.cross : m.step === 2 ? ANIMS.heavySwing : ANIMS.smash;
        this.rig.pose(sampleAnim(anim, Math.min(1, m.t / 0.42)), 20);
        if (m.t > 0.14 && !m.hit.has('s' + m.step)) {
          m.hit.add('s' + m.step); m.fired = true;
          const f = this.forward; this.vel.x = f.x * 6; this.vel.z = f.z * 6;
          if (m.step < 3) {
            melee(g, this, { range: 2.8, arc: 2.2, dmg: 18 * this.dmgMul, knock: 3, poise: 35, type: 'light' }, new Set());
            g.fx.slash(this.center.addScaledVector(f, 0.6), this.yaw, GOLD, 1.2, m.step === 1 ? 1 : -1);
            g.audio.play('swing', { at: this.pos, pitch: 0.85 });
          } else {
            const c = this.pos.clone().addScaledVector(f, 1.8);
            blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), 3.6, { dmg: 28 * this.dmgMul, knock: 11, launch: 5, poise: 70, type: 'heavy' });
            g.fx.ring(c.clone().setY(this.pos.y + 0.12), GOLD, 0.5, 4.6, 0.45);
            g.audio.play('heavyHit', { at: c, pitch: 0.6 });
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
            g.fx.burst(this.center, 18, GOLD, { speed: 5, size: 0.35, tri: true });
            const back = t.forward.clone().multiplyScalar(-2.4);
            const to = new THREE.Vector3(t.pos.x + back.x, this.arena.y, t.pos.z + back.z);
            if (!this.inArena(to, -1.5)) to.set(t.pos.x - back.x, this.arena.y, t.pos.z - back.z);
            this.pos.x = to.x; this.pos.z = to.z;
            this.pos.y = g.col.groundHeight(to.x, to.z, this.arena.y + 2, 0.4);
            this.faceTowards(t.pos.x, t.pos.z, 1);
            g.audio.play('dodge', { at: this.pos, pitch: 0.9 });
            g.fx.burst(this.center, 18, WHITE, { speed: 5, size: 0.35, tri: true });
            m.step = 1; m.t = 0; m.fired = true;
          }
          break;
        }
        this.rig.pose(sampleAnim(ANIMS.heavySwing, Math.min(1, m.t / 0.4)), 22);
        if (m.t > 0.34 && !m.hit.has('b')) {
          m.hit.add('b');
          melee(g, this, { range: 2.9, arc: 2.4, dmg: 24 * this.dmgMul, knock: 7, poise: 55, type: 'heavy' }, new Set());
          g.fx.slash(this.center.addScaledVector(this.forward, 0.6), this.yaw, GOLD, 1.4, 0.4);
          g.audio.play('swing', { at: this.pos, pitch: 0.7 });
        }
        if (m.t > 0.75) this.endMove();
        break;
      }
      case 'volley': {
        if (m.t < 0.55) { this.windup(dt, 0.55); this.rig.pose(P.cast(), 12); break; }
        if (!m.fired && t) {
          m.fired = true;
          const n = this.phase === 3 ? 7 : this.phase === 2 ? 6 : 5;
          const from = this.center.add(new THREE.Vector3(0, 0.6, 0));
          const base = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.15;
            const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
            dir.y = (t.center.y - from.y) / Math.max(4, Math.hypot(t.pos.x - from.x, t.pos.z - from.z));
            g.projectiles.spawn({ pos: from.clone().addScaledVector(dir, 0.8), vel: dir.normalize().multiplyScalar(22), team: 'enemy', owner: this, dmg: 12 * this.dmgMul, radius: 0.45, size: 0.55, life: 2.4, color: i % 2 ? GOLD : WHITE, knock: 4, tri: true });
          }
          g.audio.play('bolt', { at: this.pos, pitch: 0.9 });
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.6), 10);
        if (m.t > 1) this.endMove();
        break;
      }
      case 'fall': {
        // CEILING FALL: slabs of the sky drop where the heroes stand
        if (m.t < 0.7) { this.windup(dt, 0.7, WHITE); this.rig.pose(P.victory(g.time), 12); break; }
        if (!m.fired) {
          m.fired = true;
          const targets = [g.player, g.companion].filter((h) => h?.alive && !h.downed);
          const n = this.phase === 3 ? 7 : 5;
          for (let i = 0; i < n; i++) {
            const near = targets[i % Math.max(1, targets.length)]?.pos || this.pos;
            const p = i < targets.length ? near.clone() : this.spotOnSummit(near, 2, 8);
            g.hazards.burst({ pos: p, r: 2.4, delay: 1.2 + i * 0.12, color: WHITE, owner: this, pillar: true, spec: { dmg: 22 * this.dmgMul, knock: 7, launch: 3, poise: 50, type: 'heavy' } });
          }
          g.popup('CEILING FALL', 'warn');
          g.audio.play('rumble', { at: this.pos, vol: 0.7 });
          g.events.emit('ceilingFall');
        }
        this.rig.pose(sampleAnim(ANIMS.smash, 0.7), 10);
        if (m.t > 1.3) this.endMove(0.8);
        break;
      }
      case 'lock': {
        // LEVEL LOCK: a telegraphed gold beam; Omnipotent God loses three levels to it
        if (m.step === 0) {
          if (!m.to && t) { m.to = t.pos.clone(); m.mark = this.markLine(this.pos.clone().add(new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize().multiplyScalar(26))); g.audio.play('charge', { at: this.pos, pitch: 0.6 }); }
          this.physicsDamp(dt, 10);
          this.rig.pose(P.charge(g.time), 14);
          this.rig.setGlow(2 + m.t * 2, GOLD);
          if (m.t > 1.1) { m.step = 1; m.t = 0; }
          break;
        }
        if (!m.fired) {
          m.fired = true;
          const from = this.center, dir = this.forward;
          const to = from.clone().addScaledVector(dir, 26);
          g.fx.beam(from, to, 1.6, GOLD, 0.5);
          const res = sweep(g, this, 'enemy', from, to, 1.4, { dmg: 26 * this.dmgMul, knock: 6, poise: 50, type: 'energy', unblockable: true, parryable: false });
          const pl = g.player;
          if (res.some((r) => r.target === pl && r.res === 'hit')) {
            if (pl.form === 'omnigod' && pl.omniLevel > 1) {
              pl.omniLevel = Math.max(1, pl.omniLevel - 3); pl.omniXp = 0; pl.syncCrown();
              g.popup(`LEVEL LOCK — LEVEL ${pl.omniLevel}`, 'warn');
            } else if (pl.transformed && pl.form !== 'forgottengod') { pl.energy = Math.max(0, pl.energy - 20); g.popup('LEVEL LOCK — energy drained', 'warn'); }
            g.events.emit('levelLocked');
          }
          g.audio.play('beam', { at: this.pos, dur: 0.5 });
          this.clearMarks();
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.5), 20);
        if (m.t > 0.7) this.endMove();
        break;
      }
      case 'call': {
        if (m.t < 0.7) { this.windup(dt, 0.7, GOLD); this.rig.pose(P.victory(g.time), 12); break; }
        if (!m.fired) {
          m.fired = true;
          if (this.phase === 1) this.callLimiters(2);
          else if (this.phase === 2) { this.callLimiters(1); this.callLimiters(1, 'hollowCrown'); }
          else this.callLimiters(2, 'hollowCrown');
          g.events.emit('limitersCalled');
        }
        if (m.t > 1.1) this.endMove();
        break;
      }
      case 'remeasure': {
        // REMEASURE: three seconds of lock-on. An Unseen Step breaks it.
        const pl = g.player;
        this.physicsDamp(dt, 10);
        this.rig.pose(P.charge(g.time), 14);
        if (!m.beam) {
          m.beam = g.fx.beam(this.center, pl.center, 0.25, GOLD, 4);
          g.popup('REMEASURE — it is locking on (Unseen Step breaks it)', 'warn');
          g.audio.play('charge', { at: this.pos, pitch: 0.5, vol: 0.9 });
          this.remeasures++;
          g.events.emit('remeasureStart');
        }
        if (pl.untargetable || !pl.alive) {
          m.beam.t = m.beam.dur;
          this.remeasureBroken++;
          g.popup('IT LOST YOU — REMEASURE BROKEN', 'perfect');
          g.events.emit('remeasureBroken');
          this.move = null;
          this.stagger(1.6);
          break;
        }
        const k = Math.min(1, m.t / 3);
        this.faceTowards(pl.pos.x, pl.pos.z, damp(10, dt));
        m.beam.width = 0.2 + k * 1.2;
        m.beam.t = 0;
        g.fx.placeBeam(m.beam, this.center.add(new THREE.Vector3(0, 0.6, 0)), pl.center);
        this.rig.setGlow(2 + k * 5, k > 0.7 ? RED : GOLD);
        if (Math.random() < 0.3) g.fx.ring(pl.pos.clone().setY(pl.pos.y + 0.1), GOLD, 2.4 - k * 2, 0.4, 0.3);
        if (m.t >= 3) {
          m.beam.t = m.beam.dur;
          const dir = new THREE.Vector3(pl.pos.x - this.pos.x, 0, pl.pos.z - this.pos.z).normalize();
          g.fx.flash(pl.center, GOLD, 0.6, 3, 0.4);
          g.audio.play('explosion', { at: pl.pos, size: 0.7 });
          if (pl.form === 'forgottengod') {
            const pool = pl.fadePool();
            if (pool.length) {
              const ab = pick(pool);
              g.forgetting.forget(ab, 999, 'fading', { max: 9, exact: true, quiet: true });
              g.popup('REMEASURED — the form forgot one more thing', 'warn');
            } else pl.fadeT = Math.min(pl.fadeT, 1);
          }
          if (!pl.invuln) { pl.hp = Math.max(1, pl.hp - Math.round(40 * this.dmgMul * g.settings.diff.dmgTaken)); pl.vel.addScaledVector(dir, 8); }
          g.events.emit('remeasured');
          this.endMove(0.8);
        }
        break;
      }
      default: this.endMove();
    }
  }

  finish(dt) {
    const g = this.game;
    this.halo.rotation.z += dt * 0.6;
    this.ceil.visible = !(this.ceilingOff > 0) && this.state !== 'defeated';
    this.ceil.rotation.y += dt * 0.4;
    if (this.alive && Math.random() < 0.12) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.5, this.phase === 3 ? WHITE : GOLD, 1, { h: 0.4, rise: 0.8 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearHazards(true);
    this.halo.geometry.dispose(); this.halo.material.dispose();
    this.ceil.geometry.dispose(); this.ceilMat.dispose();
    this.rig.dispose();
  }
}
