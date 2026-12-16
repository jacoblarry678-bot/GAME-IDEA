import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, hostiles } from '../combat/combat.js';
import { damp, wrapAngle, rand } from '../core/util.js';

/**
 * Isaiah Cox — AI teammate. Follows Colton, fights with amber energy bolts and
 * punches, throws a protective barrier over Colton when he's in trouble, and
 * joins the Supernova Breaker team combo. He is never killed: at zero health
 * he is downed for a few seconds and gets back up.
 */
export class Companion extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'hero', name: opts.name || 'Isaiah', hp: opts.hp || 420, radius: 0.45, height: 1.85, poise: 80 });
    this.rig = new Rig(opts.look || CHARACTER_LOOKS.isaiah);
    this.speaker = opts.speaker || 'isaiah';
    this.color = opts.color ?? 0xffa23a;
    this.hitColor = this.color;
    this.baseHp = opts.hp || 420;
    game.scene.add(this.rig.root);
    this.mode = 'follow';
    this.target = null;
    this.boltCd = 1.5; this.punchCd = 0; this.barrierCd = 6;
    this.downed = false; this.downTimer = 0;
    this.action = null;
    this.scripted = null; // { to: Vector3, speed, face }
    this.runPh = 0;
    this.combo = false;
    this.armor = 40;
  }

  update(dt) {
    const g = this.game, pl = g.player;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    this.boltCd -= dt; this.punchCd -= dt; this.barrierCd -= dt;

    if (this.downed) {
      this.downTimer -= dt;
      this.rig.pose(P.down(), 8);
      this.physicsDamp(dt, 5);
      this.physics(dt);
      if (this.downTimer <= 0) {
        this.downed = false; this.alive = true; this.hp = this.maxHp * 0.5; this.setState('idle'); this.iframes = 1.5;
        g.bark(this.speaker, 'revive');
      }
      return this.finish(dt);
    }
    if (this.combo) { this.rig.pose(P.charge(g.time), 14); this.vel.set(0, 0, 0); return this.finish(dt); }
    if (['hitstun', 'launched', 'down'].includes(this.state)) {
      this.stun -= dt; this.downT -= dt;
      this.rig.pose(this.state === 'down' ? P.down() : P.hit(), 16);
      this.physicsDamp(dt, 5);
      if ((this.state === 'hitstun' && this.stun <= 0) || (this.state === 'down' && this.downT <= 0 && this.grounded) || (this.state === 'launched' && this.grounded && this.stateT > 0.2)) this.setState('idle');
      this.physics(dt);
      return this.finish(dt);
    }

    if (this.scripted) { this.tickScripted(dt); this.physics(dt); return this.finish(dt); }
    if (this.action) { this.tickAction(dt); this.physics(dt); return this.finish(dt); }

    // keep up with the player across rooftops and portals
    const dPl = this.pos.distanceTo(pl.pos);
    if (dPl > 38 || (Math.abs(this.pos.y - pl.pos.y) > 6 && dPl > 10 && this.stateT > 2)) this.warpTo(pl);
    if (this.special?.(dt, pl)) { this.physics(dt); return this.finish(dt); }

    // defensive barrier
    if (pl.alive && pl.hp < pl.maxHp * 0.4 && this.barrierCd <= 0 && dPl < 26) return this.castBarrier(pl);

    // choose a target near Colton
    if (!this.target?.alive || this.target.untargetable || Math.random() < dt * 0.3) this.target = this.pickTarget();
    let goal, speed = 6.8;
    if (this.target) {
      const d = this.pos.distanceTo(this.target.pos);
      this.faceTowards(this.target.pos.x, this.target.pos.z, damp(8, dt));
      if (d < 2.6 && this.punchCd <= 0 && Math.abs(this.target.pos.y - this.pos.y) < 2) return this.startPunch();
      if (this.boltCd <= 0 && d < 26 && !g.col.blocked(this.center, this.target.center)) return this.startBolt();
      // close in, but keep a little spacing from Colton's fight
      goal = d > 9 ? this.target.pos : d < 2 ? null : this.pos.clone().lerp(this.target.pos, 0.3);
      if (this.target.flying) goal = d > 14 ? this.target.pos : null;
    } else {
      const side = new THREE.Vector3(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw));
      const spot = pl.pos.clone().addScaledVector(pl.forward, -2.5).addScaledVector(side, 2.2);
      if (this.pos.distanceTo(spot) > 3.5) goal = spot;
      speed = dPl > 12 ? 10.5 : 7;
    }
    this.moveTo(goal, speed, dt);
    this.physics(dt);
    this.finish(dt);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  moveTo(goal, speed, dt) {
    if (goal) {
      const d = new THREE.Vector3(goal.x - this.pos.x, 0, goal.z - this.pos.z);
      const len = d.length();
      if (len > 0.3) {
        d.divideScalar(len);
        // simple obstacle avoidance: if a wall is ahead, slide along it
        const ahead = this.game.col.raycast(this.center, d, 2.5, true);
        if (ahead) d.set(d.x + ahead.nx * 1.2, 0, d.z + ahead.nz * 1.2).normalize();
        this.vel.x += (d.x * speed - this.vel.x) * damp(10, dt);
        this.vel.z += (d.z * speed - this.vel.z) * damp(10, dt);
        if (!this.target) this.yaw += wrapAngle(Math.atan2(d.x, d.z) - this.yaw) * damp(10, dt);
        // hop small obstacles
        if (ahead && ahead.t < 1 && this.grounded && ahead.box && ahead.box.maxY - this.pos.y < 2.5) { this.vel.y = 9; this.grounded = false; }
        return;
      }
    }
    this.physicsDamp(dt, 10);
  }

  pickTarget() {
    const pl = this.game.player;
    let best = null, bs = Infinity;
    for (const e of hostiles(this.game, 'hero')) {
      const dp = e.pos.distanceTo(pl.pos);
      if (dp > 26) continue;
      const score = dp + this.pos.distanceTo(e.pos) * 0.5 - (e.target === pl ? 5 : 0) + (e.isAnchor ? 8 : 0);
      if (score < bs) { bs = score; best = e; }
    }
    return best;
  }

  warpTo(pl) {
    const g = this.game;
    const to = pl.pos.clone().addScaledVector(pl.forward, -2.5).add(new THREE.Vector3(1.5, 0, 0));
    to.y = g.col.groundHeight(to.x, to.z, pl.pos.y + 1, 0.4);
    if (Math.abs(to.y - pl.pos.y) > 1) to.copy(pl.pos).add(new THREE.Vector3(0.8, 0, 0.8));
    g.fx.burst(this.center, 20, this.color, { speed: 6, size: 0.4, tri: true });
    this.pos.copy(to); this.vel.set(0, 0, 0);
    g.fx.burst(this.center, 20, this.color, { speed: 6, size: 0.4, tri: true });
    g.audio.play('portalEnter', { at: to, vol: 0.5 });
    this.stateT = 0;
  }

  startPunch() { this.action = { kind: 'punch', t: 0, dur: 0.5, anim: Math.random() < 0.5 ? 'jab' : 'cross', hit: new Set(), fired: false }; }
  startBolt() { this.action = { kind: 'bolt', t: 0, dur: 0.55, fired: false, target: this.target }; }

  tickAction(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    const k = a.t / a.dur;
    this.physicsDamp(dt, 10);
    if (a.kind === 'punch') {
      this.rig.pose(sampleAnim(ANIMS[a.anim], k), 28);
      if (this.target) this.faceTowards(this.target.pos.x, this.target.pos.z, damp(12, dt));
      if (!a.fired && k > 0.3) {
        a.fired = true;
        g.audio.play('swing', { at: this.pos, pitch: 0.85 });
        g.fx.slash(this.center.addScaledVector(this.forward, 0.6), this.yaw, this.color, 1, 0.2);
        const r = melee(g, this, { range: 2.5, arc: 1.8, dmg: this.punchDmg ?? 18, knock: 4, poise: 18, flash: this.color }, a.hit);
        for (const h of r) if (h.res === 'hit') { g.fx.burst(h.target.center, 10, this.color, { speed: 6, size: 0.3 }); this.game.player.team2 = Math.min(100, this.game.player.team2 + 3); }
        if (a.anim === 'jab' && Math.random() < 0.5) { a.t = 0.05; a.anim = 'cross'; a.fired = false; a.hit.clear(); }
      }
      if (a.t >= a.dur) { this.action = null; this.punchCd = rand(0.9, 1.5); }
    } else if (a.kind === 'bolt') {
      this.rig.pose(sampleAnim(ANIMS.blast, Math.min(1, k)), 28);
      if (a.target?.alive) this.faceTowards(a.target.pos.x, a.target.pos.z, damp(12, dt));
      if (!a.fired && k > 0.35) {
        a.fired = true;
        const from = this.rig.handPos('R');
        const tgt = a.target?.alive ? a.target.center : from.clone().addScaledVector(this.forward, 10);
        const dir = tgt.sub(from).normalize();
        g.projectiles.spawn({ pos: from, vel: dir.multiplyScalar(a.big ? 40 : 30), team: 'hero', owner: this, dmg: a.big ? 40 : this.boltDmg ?? 16, radius: a.big ? 0.7 : 0.45, size: a.big ? 0.9 : 0.5, life: 2, color: this.color, explode: a.big ? 3.2 : 1.6, destroy: a.big ? 40 : 15, knock: a.big ? 12 : 5, homing: 1.5, target: a.target });
        g.audio.play('energy', { at: this.pos, pitch: 1.3, vol: 0.6 });
      }
      if (a.t >= a.dur) { this.action = null; this.boltCd = rand(1.8, 2.8); }
    } else if (a.kind === 'barrier') {
      this.rig.pose(P.power(g.time), 12);
      if (a.t >= a.dur) this.action = null;
    }
  }

  castBarrier(pl) {
    const g = this.game;
    this.barrierCd = 22;
    this.action = { kind: 'barrier', t: 0, dur: 0.8 };
    pl.shield = Math.max(pl.shield, pl.shieldMax || 90); pl.shieldT = 7;
    g.fx.flash(pl.center, 0xffa23a, 0.5, 2.6, 0.6, 0.6);
    g.fx.ring(pl.pos.clone().setY(pl.pos.y + 0.1), 0xffa23a, 0.5, 3.5, 0.6);
    g.fx.ring(pl.center, 0xffc070, 0.5, 2.5, 0.6, pl.forward);
    g.audio.play('shield', { at: pl.pos });
    g.bark(this.speaker, 'barrier');
    g.events.emit('barrier');
  }

  tickScripted(dt) {
    const s = this.scripted;
    if (s.to) {
      const d = Math.hypot(s.to.x - this.pos.x, s.to.z - this.pos.z);
      if (d > 0.4) this.moveTo(s.to, s.speed || 4, dt);
      else { this.physicsDamp(dt, 12); if (s.face) this.faceTowards(s.face.x, s.face.z, damp(6, dt)); }
    } else this.physicsDamp(dt, 12);
    if (s.face && Math.hypot(this.vel.x, this.vel.z) < 0.5) this.faceTowards(s.face.x, s.face.z, damp(6, dt));
  }

  joinCombo(pl) {
    this.combo = true;
    const side = new THREE.Vector3(pl.forward.z, 0, -pl.forward.x);
    const to = pl.pos.clone().addScaledVector(side, 1.6);
    this.game.fx.burst(this.center, 16, this.color, { speed: 5, size: 0.4 });
    this.pos.copy(to); this.yaw = pl.yaw; this.vel.set(0, 0, 0);
  }
  endCombo() { this.combo = false; }

  receive(hit) {
    if (this.downed || this.combo || this.scripted) return 'immune';
    const r = super.receive(hit);
    return r;
  }
  die() {
    // Isaiah is never killed outright
    this.downed = true; this.downTimer = 8; this.hp = 0; this.alive = false;
    this.setState('down');
    this.game.bark(this.speaker, 'downed');
  }

  finish(dt) {
    if (!this.action && this.state === 'idle' && !this.downed && !this.combo) {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (!this.grounded) this.rig.pose(this.vel.y > 0 ? P.jump() : P.fall(this.game.time), 10);
      else if (sp > 0.6) { this.runPh += dt * (4 + sp * 0.9); this.rig.pose(P.run(this.runPh, Math.min(1.2, sp / 7)), 16); }
      else this.rig.pose(this.target || this.game.inCombat ? P.idle(this.game.time + 1) : P.relaxed(this.game.time + 1), 8);
    }
    this.rig.update(dt);
    this.syncRig();
  }

  /** Health follows the party level and Bryar's suit upgrades. */
  recalcStats(level = 1) {
    const frac = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.maxHp = Math.round((this.baseHp + (level - 1) * 22) * (1 + 0.1 * (this.game.upgrades?.tier('suit') || 0)));
    if (this.alive) this.hp = Math.max(1, Math.min(this.maxHp, Math.round(this.maxHp * frac)));
  }

  reset(pos, yaw) {
    this.pos.copy(pos); this.yaw = yaw; this.vel.set(0, 0, 0);
    this.alive = true; this.downed = false; this.hp = this.maxHp; this.setState('idle'); this.action = null; this.combo = false;
  }
}
