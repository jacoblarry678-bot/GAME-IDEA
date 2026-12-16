import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';

const VOID = 0xa040ff, RED = 0xff2a6a, CYAN = 0x6ad8ff, GOLD = 0xfff0a0;
const TYPE_COL = { light: 0x8fd0ff, heavy: 0xffd04a, energy: 0x6ffff0 };

/**
 * CORRUPTED ZERO COLTON — Chapter 3 boss: the version of Colton that was left
 * at the Zero Point when his timeline broke (non-canon). Three phases:
 *   I.   Mirror: combos, telegraphed blink strikes, void blasts and slams.
 *        Adaptive shell (all phases): if most of your recent hits are one
 *        kind (light, heavy or energy) he adapts and that kind deals 30%.
 *   II.  Timeline Split: two copies appear. The real one is tethered to the
 *        broken clock in the sky, and takes half damage while a copy stands.
 *        Shattering a copy stuns him; every few seconds they swap places.
 *   III. Corrupted Atomic: corruption pools and attacks fill a Corruption
 *        meter on you (bursts at 100%); a sweeping beam you can jump; Zero
 *        Nova, after which he overheats. Your Chapter 2 choice changes this
 *        phase: Raylee (restored) helps from the light, or the dark half you
 *        took (absorbed) turns your corruption bursts against him.
 * Copies are the same class with `ghost: true`.
 */
export class ZeroColton extends Actor {
  constructor(game, opts = {}) {
    const ghost = !!opts.ghost;
    super(game, { team: 'enemy', name: ghost ? 'Zero Colton (copy)' : 'Corrupted Zero Colton', hp: ghost ? 240 : 3400, radius: 0.5, height: 2.0, poise: ghost ? 60 : 320 });
    this.ghost = ghost;
    this.real = opts.real || null;
    this.isBoss = !ghost;
    this.isBossPart = ghost;
    this.kind = 'zero';
    this.rig = new Rig(CHARACTER_LOOKS.zeroColton);
    game.scene.add(this.rig.root);
    this.phase = opts.phase || 1;
    this.phaseThresholds = ghost ? [] : [0.66, 0.33];
    this.move = null;
    this.cd = ghost ? rand(1.2, 2.2) : 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.armor = 999;
    this.vulnMul = 1;
    this.transitioning = false;
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(420, 20, -48);
    this.arenaR = opts.arenaR || 20;
    this.adapt = { hist: [], type: null };
    this.ghosts = [];
    this.pools = [];
    this.overheatT = 0;
    this.deadT = 0;
    // adaptive shell: a faint hexagonal sphere that lights up in the adapted colour
    this.shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshBasicMaterial({ color: VOID, wireframe: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.shell.position.y = 1.1;
    this.rig.root.add(this.shell);
    // phase II tether to the broken clock (real one only)
    this.tether = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.tether.visible = false;
    game.scene.add(this.tether);
    this.setLook(ghost ? 'ghost' : 'mirror');
    if (ghost) this.spawnT = 0.6;
  }

  get hpFrac() { return this.hp / this.maxHp; }
  get shielded() { return false; }
  get ghostsAlive() { return this.ghosts.filter((x) => x.alive).length; }
  get subtitle() {
    const ad = this.adapt.type ? ` · ADAPTED TO ${this.adapt.type.toUpperCase()}` : '';
    if (this.phase === 2) return `TIMELINE SPLIT${this.ghostsAlive ? ` — ${this.ghostsAlive} cop${this.ghostsAlive === 1 ? 'y' : 'ies'}: find the tethered one` : ''}${ad}`;
    if (this.phase === 3) return `${this.overheatT > 0 ? 'OVERHEATED' : 'CORRUPTED ATOMIC'}${ad}`;
    return `MIRROR${ad}`;
  }

  setLook(mode) {
    const c = mode === 'atomic' ? RED : VOID;
    this.rig.setGlow(mode === 'ghost' ? 1.6 : 2.4, c);
    this.rig.eyeMat.emissive.set(mode === 'atomic' ? 0xff6a8a : RED);
    this.rig.eyeMat.emissiveIntensity = 3;
    this.rig.setHairGlow(mode === 'atomic' ? 0xff2a6a : 0x2a0a40, mode === 'atomic' ? 2.6 : 0.6, mode === 'atomic' ? 1.6 : 1);
    this.color = c;
  }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.invuln || this.transitioning || this.spawnT > 0) return 'immune';
    if (!this.ghost && hit.attacker === g.player) this.learn(hit);
    const ad = this.ghost ? this.real?.adapt : this.adapt;
    if (ad?.type && (hit.type || 'light') === ad.type && hit.attacker?.team === 'hero') {
      hit.dmg *= 0.3;
      this.shell.material.color.set(TYPE_COL[ad.type]); this.shell.material.opacity = 0.6;
      if (!g._zeroTip || g.time - g._zeroTip > 5) { g._zeroTip = g.time; g.popup(`He has adapted to your ${ad.type} attacks — switch it up`, 'warn'); }
    }
    if (!this.ghost) {
      if (this.ghostsAlive) hit.dmg *= 0.5;
      if (this.overheatT > 0) hit.dmg *= 1.5;
      hit.dmg *= this.vulnMul;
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
    return super.receive(hit);
  }

  /** Track the controlling hero's last eight hits; adapt to a kind used six times. */
  learn(hit) {
    const A = this.adapt, type = hit.type || 'light';
    A.hist.push(type); if (A.hist.length > 8) A.hist.shift();
    const n = (k) => A.hist.filter((x) => x === k).length;
    if (A.type && n(A.type) <= 3) A.type = null;
    if (!A.type) for (const k of ['light', 'heavy', 'energy']) if (n(k) >= 6) { A.type = k; this.game.events.emit('zeroAdapted', k); this.game.audio.play('transform', { at: this.pos, pitch: 1.8, vol: 0.3 }); }
  }

  react() {
    if (this.poise <= 0 && this.state !== 'stunned') this.stagger(this.ghost ? 1 : 2.2);
  }

  stagger(t, msg = 'ZERO COLTON STAGGERED') {
    this.move = null;
    this.clearMarks();
    this.setState('stunned');
    this.stunT = t;
    this.poise = this.maxPoise;
    if (!this.ghost) { this.game.popup(msg, 'perfect'); this.game.audio.play('roar', { at: this.pos, pitch: 1.2, vol: 0.5 }); }
  }

  parried() { this.move = null; this.setState('stunned'); this.stunT = 0.9; this.poise -= 60; }

  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null;
    this.clearMarks();
    g.hazards.clear(this);
    if (this.ghost) {
      this.setState('dead');
      g.fx.burst(this.center, 60, VOID, { speed: 12, size: 0.45, tri: true });
      g.fx.flash(this.center, CYAN, 0.6, 4, 0.4);
      g.audio.play('glitch', { at: this.pos, pitch: 0.8 });
      this.real?.onGhostShattered(this);
      return;
    }
    this.setState('defeated');
    for (const gh of this.ghosts) if (gh.alive) { gh.alive = false; gh.removeMe = true; }
    this.clearPools();
    this.tether.visible = false;
    g.onBossDefeated(this, hit);
  }

  onGhostShattered() {
    const g = this.game;
    g.events.emit('ghostShattered');
    if (this.ghostsAlive === 0) {
      this.splitT = 14;
      this.stagger(3, 'THE SPLIT COLLAPSES — HE IS EXPOSED');
      this.vulnMul = 1.3;
      g.unlock('split');
    } else this.stagger(1.6, 'A COPY SHATTERED — HE REELS');
  }

  clearHazards() { this.game.hazards.clear(this); this.clearMarks(); }
  clearMarks() { if (this.move?.line) { this.move.line.removeFromParent(); this.move.line = null; } }

  // ---------------------------------------------------------------- phase helpers (called by the game)
  split() {
    const g = this.game;
    for (const gh of this.ghosts) if (gh.alive) { gh.alive = false; gh.removeMe = true; }
    this.ghosts = [];
    for (let i = 0; i < 2; i++) {
      const gh = new ZeroColton(g, { ghost: true, real: this, phase: 2, arena: this.arena, arenaR: this.arenaR });
      const a = (i ? 1 : -1) * 2.1 + Math.atan2(this.pos.x - this.arena.x, this.pos.z - this.arena.z);
      gh.pos.set(this.arena.x + Math.sin(a) * 9, this.arena.y, this.arena.z + Math.cos(a) * 9);
      gh.pos.y = g.col.groundHeight(gh.pos.x, gh.pos.z, this.arena.y + 1, 0.4);
      gh.yaw = this.yaw;
      g.fx.burst(gh.center, 30, VOID, { speed: 8, size: 0.4, tri: true });
      gh.syncRig();
      g.actors.push(gh);
      this.ghosts.push(gh);
    }
    this.shuffleT = 10;
    this.splitT = 0;
  }

  /** Real and copies swap places in a flash; the tether goes with the real one. */
  shuffle() {
    const g = this.game;
    const all = [this, ...this.ghosts.filter((x) => x.alive)];
    if (all.length < 2) return;
    const spots = all.map((a) => a.pos.clone());
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    all.forEach((a, i) => { g.fx.burst(a.center, 14, VOID, { speed: 6, size: 0.35, tri: true }); a.pos.copy(spots[i]); a.vel.set(0, 0, 0); a.move = null; a.cd = Math.max(a.cd, 0.6); });
    g.flash(0x9a4cff, 0.25); g.glitch(0.5);
    g.audio.play('portalEnter', { pitch: 0.8, vol: 0.5 });
  }

  // ---------------------------------------------------------------- corruption (phase III)
  corrupt(amount) {
    const g = this.game;
    if (g.corruption == null) return;
    g.corruption = Math.min(100, g.corruption + amount * (g.choices?.raylee === 'absorb' ? 0.8 : 1));
    g.corruptT = 2;
    if (g.corruption >= 100) this.corruptionBurst();
  }

  corruptionBurst() {
    const g = this.game, pl = g.player;
    g.corruption = 0;
    const c = pl.center;
    g.fx.flash(c, VOID, 0.8, 6, 0.5);
    g.fx.burst(c, 60, VOID, { speed: 12, size: 0.45, tri: true });
    g.audio.play('explosion', { at: c, size: 0.9, vol: 0.7 });
    g.glitch(1);
    if (g.choices?.raylee === 'absorb') {
      // the dark half Colton took from Raylee answers back
      g.popup('THE DARK HALF ANSWERS — CORRUPTION TURNED ON HIM', 'perfect');
      g.fx.beam(c, this.center, 0.6, VOID, 0.5);
      const dmg = Math.round(this.maxHp * 0.06);
      this.hp = Math.max(1, this.hp - dmg);
      g.ui.damageNumber(this.center, dmg, 'heavy');
      this.stagger(1.4);
      g.events.emit('darkAnswer');
    } else {
      g.popup('CORRUPTION BURST', 'warn');
      pl.hp = Math.max(1, pl.hp - Math.round(pl.maxHp * 0.15));
      if (pl.alive && !pl.invuln) { pl.action = null; pl.setState('hitstun'); pl.stun = 0.7; }
      g.ui.hurt();
    }
    g.events.emit('corruptionBurst');
  }

  addPool(p, r = 3, life = 12) {
    const g = this.game;
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: VOID, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    const y = g.col.groundHeight(p.x, p.z, p.y + 1, 0.3);
    m.position.set(p.x, y + 0.07, p.z);
    g.scene.add(m);
    this.pools.push({ m, pos: new THREE.Vector3(p.x, y, p.z), r, t: life });
  }
  clearPools() { for (const pl of this.pools) { pl.m.removeFromParent(); pl.m.geometry.dispose(); pl.m.material.dispose(); } this.pools = []; }

  tickPools(dt) {
    const g = this.game, pl = g.player;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.t -= dt;
      p.m.material.opacity = Math.min(0.45, p.t) * (0.8 + Math.sin(g.time * 6 + i) * 0.2);
      if (Math.random() < dt * 6) g.fx.aura(p.pos, p.r * 0.8, VOID, 1, { h: 1, rise: 1.5 });
      if (pl.alive && Math.hypot(pl.pos.x - p.pos.x, pl.pos.z - p.pos.z) < p.r && Math.abs(pl.pos.y - p.pos.y) < 1.2) this.corrupt(26 * dt);
      if (p.t <= 0) { p.m.removeFromParent(); p.m.geometry.dispose(); p.m.material.dispose(); this.pools.splice(i, 1); }
    }
    if (g.corruption != null) {
      g.corruptT = (g.corruptT || 0) - dt;
      if (g.corruptT <= 0) g.corruption = Math.max(0, g.corruption - dt * 6);
    }
    // Raylee, restored in Chapter 2, helps from the light
    if (g.choices?.raylee === 'restore' && this.ally) {
      this.allyT = (this.allyT ?? 6) - dt;
      const r = this.ally;
      const toB = Math.atan2(this.pos.x - r.root.position.x, this.pos.z - r.root.position.z);
      r.root.rotation.y = toB;
      r.root.position.y = this.arena.y + 3.2 + Math.sin(g.time * 1.2) * 0.4;
      r.pose(this.allyT < 0.6 ? P.cast() : P.float(g.time), 6);
      r.update(dt);
      if (this.allyT <= 0) {
        this.allyT = 9;
        const from = r.handPos('R');
        g.fx.beam(from, this.center, 0.35, GOLD, 0.45);
        g.fx.flash(this.center, GOLD, 0.5, 3, 0.3);
        const dmg = Math.round(this.maxHp * 0.025);
        if (!this.transitioning && this.hp > dmg + 1) { this.hp -= dmg; g.ui.damageNumber(this.center, dmg, 'heavy'); }
        if (g.corruption > 0) { g.corruption = Math.max(0, g.corruption - 40); g.fx.aura(g.player.pos, 1, GOLD, 12, { h: 2, rise: 2 }); }
        g.audio.play('energy', { at: this.pos, pitch: 1.7, vol: 0.5 });
        g.events.emit('rayleeAssist');
      }
    }
  }

  summonAlly() {
    const g = this.game;
    if (this.ally || g.choices?.raylee !== 'restore') return;
    const r = new Rig(CHARACTER_LOOKS.raylee);
    r.ghostify(GOLD, 0.5);
    const a = Math.atan2(this.pos.x - this.arena.x, this.pos.z - this.arena.z) + Math.PI * 0.6;
    r.root.position.set(this.arena.x + Math.sin(a) * (this.arenaR + 3), this.arena.y + 3.2, this.arena.z + Math.cos(a) * (this.arenaR + 3));
    g.scene.add(r.root);
    this.ally = r;
    g.fx.flash(r.root.position.clone().setY(r.root.position.y + 1), GOLD, 1, 6, 0.6);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.spawnT > 0) { this.spawnT -= dt; this.rig.pose(P.power(g.time), 8); this.physics(dt); return this.finish(dt); }
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    this.shell.material.opacity *= Math.exp(-dt * 4);
    if (!this.ghost) this.tickTether(dt);
    if (!this.ghost && this.phase === 3) this.tickPools(dt);
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.state === 'dead') {
      this.deadT += dt;
      this.rig.root.scale.setScalar(Math.max(0.001, (this.rig.scale || 1) * (1 - this.deadT / 0.4)));
      if (this.deadT > 0.4) this.removeMe = true;
      return this.finish(dt);
    }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.overheatT > 0) {
      this.overheatT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 6);
      if (Math.random() < dt * 14) g.fx.aura(this.pos, 0.6, 0xc8c8c8, 1, { h: 2.6, rise: 2.4 });
      if (this.overheatT <= 0) { this.setLook('atomic'); this.cd = 0.6; }
      this.physics(dt);
      return this.finish(dt);
    }
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (Math.random() < 0.3) g.fx.aura(this.pos, 0.6, 0xffffff, 1, { h: 2.4 });
      if (this.stunT <= 0) { this.setState('idle'); this.vulnMul = 1; this.cd = 0.6; }
      this.physics(dt);
      return this.finish(dt);
    }
    if (!this.ghost && this.phase === 2) {
      this.shuffleT = (this.shuffleT ?? 10) - dt;
      if (this.shuffleT <= 0 && this.ghostsAlive && !this.move) { this.shuffleT = 10; this.shuffle(); }
      if (!this.ghostsAlive) { this.splitT = (this.splitT ?? 14) - dt; if (this.splitT <= 0) { g.popup('He splits again!', 'warn'); this.split(); } }
    }
    const pl = g.player, c = g.companion;
    this.target = pl.alive ? pl : c?.alive ? c : null;
    if (this.ghost && c?.alive && c.enabled && Math.random() < 0.4 && this.id % 2) this.target = c;
    this.cd -= dt;
    if (this.move) this.tickMove(dt);
    else this.think(dt);
    this.physics(dt);
    this.finish(dt);
  }

  tickTether(dt) {
    const on = this.phase === 2 && this.alive && !this.transitioning && this.ghostsAlive > 0;
    this.tether.visible = on;
    if (!on) return;
    const a = this.center, b = new THREE.Vector3(this.arena.x, this.arena.y + 26, this.arena.z - 30);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    this.tether.position.copy(mid);
    this.tether.scale.set(1, a.distanceTo(b), 1);
    this.tether.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    this.tether.material.opacity = 0.5 + Math.sin(this.game.time * 9) * 0.25;
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  think(dt) {
    const t = this.target;
    if (!t) { this.rig.pose(P.idle(this.game.time), 6); this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(7, dt));
    const sp = (this.phase === 3 ? 7 : 6) * (this.ghost ? 0.9 : 1);
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    if (d > 7) want.copy(toT).multiplyScalar(sp);
    else if (d < 3) want.copy(toT).multiplyScalar(-sp * 0.5);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
    if (Math.random() < dt * 0.5) this.strafe *= -1;
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > this.arenaR - 2) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(7, dt);
    this.vel.z += (want.z - this.vel.z) * damp(7, dt);
    if (this.rig) {
      const s = Math.hypot(this.vel.x, this.vel.z);
      if (s > 0.6) { this.runPh += dt * (4 + s * 0.9); this.rig.pose(P.run(this.runPh, Math.min(1.2, s / 7), 0.18), 16); } else this.rig.pose(P.idle(this.game.time), 8);
    }
    if (this.cd <= 0) this.chooseMove(d);
  }

  chooseMove(d) {
    const opts = ['zeroBlast', 'blinkStrike'];
    if (d < 6) opts.push('combo', 'combo');
    if (!this.ghost) opts.push('voidSlam');
    if (this.phase === 3 && !this.ghost) {
      opts.push('corruptBeam', 'pillarRain');
      if (!this.lastNova || this.game.time - this.lastNova > 16) opts.push('zeroNova', 'zeroNova');
    }
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set(), n: 0 };
    if (m === 'zeroNova') { this.lastNova = this.game.time; this.game.popup('ZERO NOVA — get clear!', 'warn'); }
  }

  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.ghost ? 1.6 : this.phase === 3 ? 0.55 : this.phase === 2 ? 0.8 : 0.95;
    this.cd = rand(base, base + 0.6) * rec;
    this.rig.setGlow(this.ghost ? 1.6 : 2.4, this.color);
  }

  windup(dt, dur, col = this.color) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(9, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(2.4 + Math.min(1, m.t / dur) * 3, 0xffffff);
    if (Math.random() < 0.5) this.game.fx.aura(this.pos, 0.6, col, 1, { h: 2.3 });
    return m.t / dur;
  }

  get dmgMul() { return this.ghost ? 0.6 : this.phase === 3 ? 1.15 : 1; }

  /** Melee strike helper (same shape as the Echoes'). */
  strike(dt, o) {
    const m = this.move, g = this.game;
    if (m.t < o.wind) { this.windup(dt, o.wind); this.rig.pose(sampleAnim(ANIMS[o.anim], (m.t / o.wind) * 0.35), 20); return false; }
    const k = (m.t - o.wind) / o.act;
    this.rig.pose(sampleAnim(ANIMS[o.anim], Math.min(1, 0.35 + k * 0.65)), 28);
    if (!m.swung) {
      m.swung = true;
      const f = this.forward, t = this.target;
      const dist = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : 0;
      if (dist > 2.2) { this.vel.x = f.x * (o.lunge || 10); this.vel.z = f.z * (o.lunge || 10); }
      g.audio.play('swing', { at: this.pos, pitch: o.pitch || 0.9 });
      g.fx.slash(this.center.addScaledVector(f, 0.8), this.yaw, this.color, o.size || 1.3, o.tilt || 0);
      this.rig.setGlow(2.4, this.color);
    }
    if (k < 0.6) {
      const res = melee(g, this, { range: o.range || 2.8, arc: o.arc || 2.3, dmg: o.dmg * this.dmgMul, knock: o.knock || 6, launch: o.launch || 0, poise: o.dmg * 2, type: o.type || 'light', parryable: o.parryable !== false, unblockable: !!o.unblockable }, m.hit);
      if (this.phase === 3 && res.some((r) => r.res === 'hit' && r.target === g.player)) this.corrupt(9);
    } else this.physicsDamp(dt, 10);
    return k >= 1;
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    const C = this.color;
    switch (m.name) {
      case 'combo': {
        const seq = [['jab', 12, 0.4], ['cross', 13, 0.14], ['jab', 12, 0.14], ['heavySwing', 22, 0.2]];
        const i = m.step;
        if (i >= seq.length) { this.physicsDamp(dt, 10); if (m.t > 0.4) this.endMove(); break; }
        const [anim, dmg, wind] = seq[i];
        if (this.strike(dt, { anim, wind, act: 0.26, dmg, knock: i === 3 ? 11 : 3, range: 2.7, lunge: 11, type: i === 3 ? 'heavy' : 'light', size: i === 3 ? 1.7 : 1.1, pitch: 1.0 })) { m.step++; m.t = 0; m.swung = false; m.hit.clear(); }
        break;
      }
      case 'blinkStrike': {
        if (m.step === 0) {
          if (!m.dest && t) {
            for (const off of [t.forward.multiplyScalar(-2.3), new THREE.Vector3(t.forward.z, 0, -t.forward.x).multiplyScalar(2.3), new THREE.Vector3(-t.forward.z, 0, t.forward.x).multiplyScalar(2.3)]) {
              const p = t.pos.clone().add(off);
              const gy = g.col.groundHeight(p.x, p.z, t.pos.y + 1, 0.4);
              if (Math.abs(gy - t.pos.y) < 0.7) { m.dest = p.setY(gy); break; }
            }
            if (!m.dest) { this.endMove(0.4); break; }
            g.fx.ring(m.dest.clone().setY(m.dest.y + 0.08), C, 0.6, 1.5, 0.7, null, 0.9);
            g.fx.beam(m.dest.clone(), m.dest.clone().setY(m.dest.y + 3), 0.5, C, 0.7);
            g.audio.play('charge', { at: m.dest, pitch: 1.5, vol: 0.4 });
          }
          this.windup(dt, 0.7);
          this.rig.pose(P.charge(g.time), 16);
          if (m.t > 0.7 && m.dest) {
            g.fx.burst(this.center, 18, C, { speed: 6, size: 0.35, tri: true });
            this.pos.copy(m.dest); this.vel.set(0, 0, 0);
            if (t) this.faceTowards(t.pos.x, t.pos.z, 1);
            g.fx.burst(this.center, 18, C, { speed: 6, size: 0.35, tri: true });
            g.audio.play('portalEnter', { at: m.dest, pitch: 1.1, vol: 0.6 });
            m.step = 1; m.t = 0; m.swung = false;
          }
          break;
        }
        if (this.strike(dt, { anim: 'heavySwing', wind: 0.2, act: 0.32, dmg: 24, knock: 10, range: 2.9, arc: 3, lunge: 4, type: 'heavy', size: 1.6, tilt: 0.4, pitch: 0.8 })) this.endMove();
        break;
      }
      case 'zeroBlast': {
        if (m.t < 0.55) { this.windup(dt, 0.55); this.rig.pose(P.cast(), 16); break; }
        if (!m.fired) {
          m.fired = true;
          const from = this.rig.handPos('R');
          const aim = t ? t.center.add(t.vel.clone().multiplyScalar(0.25)) : from.clone().addScaledVector(this.forward, 10);
          const dir = aim.sub(from).normalize();
          const spread = this.phase === 3 && !this.ghost ? [-0.3, -0.15, 0, 0.15, 0.3] : [-0.22, 0, 0.22];
          for (const off of spread) {
            const d2 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), off);
            g.projectiles.spawn({ pos: from.clone(), vel: d2.multiplyScalar(30), team: 'enemy', owner: this, dmg: 15 * this.dmgMul, radius: 0.5, size: 0.7, life: 2.2, color: C, explode: 2, kind: 'shard', parryable: true, knock: 6 });
          }
          g.audio.play('energy', { at: this.pos, pitch: 0.8 });
          this.rig.pose(sampleAnim(ANIMS.blast, 0.6), 30);
        }
        if (m.t > 1.0) this.endMove();
        break;
      }
      case 'voidSlam': {
        if (m.step === 0) {
          this.windup(dt, 0.55);
          this.rig.pose(P.charge(g.time), 16);
          if (m.t > 0.55) { m.step = 1; this.vel.y = 12; this.grounded = false; g.audio.play('swing', { at: this.pos, pitch: 0.5 }); }
        } else if (m.step === 1) {
          this.rig.pose(sampleAnim(ANIMS.slam, Math.min(0.6, (m.t - 0.55) * 1.2)), 18);
          if (this.vel.y < 0) this.vel.y -= 30 * dt;
          if (this.grounded && m.t > 0.75) {
            m.step = 2; m.t2 = m.t;
            const c = this.pos.clone();
            blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), 3.6, { dmg: 26, knock: 12, launch: 6, poise: 60, type: 'heavy', unblockable: true, parryable: false });
            g.hazards.wave({ pos: c, speed: 12, max: this.phase === 3 ? 18 : 14, dmg: 20, color: C, owner: this });
            g.fx.flash(c.clone().setY(c.y + 0.5), C, 0.6, 5, 0.4);
            g.audio.play('explosion', { at: c, size: 0.9 });
            g.shake(0.6, c);
            if (this.phase === 3) this.addPool(c, 3, 10);
          }
        } else {
          this.rig.pose(sampleAnim(ANIMS.slam, 0.9), 12);
          this.physicsDamp(dt, 12);
          if (m.t - m.t2 > 0.7) this.endMove();
        }
        break;
      }
      case 'corruptBeam': {
        // a chest-high beam that sweeps 100 degrees: jump it or dodge through it
        const R = 24;
        if (m.step === 0) {
          if (!m.a0) {
            const base = t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw;
            m.dirSign = Math.random() < 0.5 ? -1 : 1;
            m.a0 = base - m.dirSign * 0.9;
            const geo = new THREE.BoxGeometry(0.08, 0.08, R); geo.translate(0, 0, R / 2);
            m.line = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.8 }));
            g.scene.add(m.line);
            g.popup('Beam — jump over it or dodge through!', 'warn');
          }
          this.yaw += (m.a0 - this.yaw) * damp(10, dt);
          this.physicsDamp(dt, 10);
          this.rig.pose(P.charge(g.time), 16);
          m.line.position.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
          m.line.rotation.y = m.a0;
          m.line.material.opacity = 0.3 + 0.5 * Math.abs(Math.sin(g.time * 20));
          if (m.t > 1.0) { m.step = 1; m.t1 = m.t; this.clearMarks(); g.audio.play('beam', { at: this.pos, dur: 1.7 }); }
          break;
        }
        const k = Math.min(1, (m.t - m.t1) / 1.6);
        const a = m.a0 + m.dirSign * 1.8 * k;
        this.yaw = a;
        this.rig.pose(sampleAnim(ANIMS.palm, 0.45), 25);
        const from = this.pos.clone().setY(this.pos.y + 1.1).addScaledVector(this.forward, 0.6);
        const to = from.clone().addScaledVector(this.forward, R);
        if (!m.beam) m.beam = g.fx.beam(from, to, 0.9, RED, 1.7);
        g.fx.placeBeam(m.beam, from, to);
        m.tick = (m.tick || 0) - dt;
        if (m.tick <= 0) {
          m.tick = 0.08;
          const res = sweep(g, this, 'enemy', from, to, 0.7, { dmg: 9, knock: 6, poise: 20, type: 'energy', parryable: false, unblockable: false }, m.hit);
          if (res?.some?.((r) => r.res === 'hit' && r.target === g.player)) this.corrupt(16);
          m.hit.clear();
        }
        if (k >= 1) this.endMove(1.1);
        break;
      }
      case 'zeroNova': {
        // a long charge, a huge blast, corruption left behind — then he overheats
        const T = 1.7;
        if (m.t < T) {
          this.windup(dt, T, RED);
          this.rig.pose(P.power(g.time), 12);
          if (!m.ring) { m.ring = true; g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), RED, 9, 9, T, null, 0.7); g.audio.play('charge', { at: this.pos, pitch: 0.5, vol: 0.7 }); }
          if (Math.random() < 0.6) g.fx.aura(this.pos, 1.4, RED, 3, { h: 3, rise: 3 });
          break;
        }
        if (!m.boom) {
          m.boom = true;
          const c = this.center;
          blast(g, this, 'enemy', c, 9, { dmg: 40, knock: 16, launch: 7, poise: 120, type: 'heavy', unblockable: true, parryable: false });
          g.fx.flash(c, RED, 1, 12, 0.6);
          g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), RED, 1, 14, 0.7);
          g.fx.burst(c, 120, VOID, { speed: 20, size: 0.55, tri: true });
          g.audio.play('explosion', { at: c, size: 1.6 });
          g.shake(1, c); g.flash(0xff6a8a, 0.4); g.glitch(0.8);
          for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.random(); this.addPool(this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 6, 0, Math.sin(a) * 6)), 3.2, 12); }
          if (Math.hypot(g.player.pos.x - this.pos.x, g.player.pos.z - this.pos.z) < 9) this.corrupt(20);
        }
        if (m.t > T + 0.5) {
          this.endMove(0.6);
          this.overheatT = 3.2;
          this.setLook('mirror');
          g.popup('ZERO COLTON OVERHEATED — PUNISH HIM', 'perfect');
          g.events.emit('zeroOverheat');
        }
        break;
      }
      case 'pillarRain': {
        if (m.t < 0.6) { this.windup(dt, 0.6, RED); this.rig.pose(P.cast(), 14); break; }
        if (!m.cast) {
          m.cast = true;
          const c = (t || this).pos;
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5, r = i === 0 ? 0 : rand(2.5, 6);
            const p = new THREE.Vector3(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r);
            g.hazards.burst({ pos: p, r: 2.3, delay: 0.9 + i * 0.18, color: RED, owner: this, pillar: true, spec: { dmg: 20, knock: 6, poise: 30, type: 'energy' } });
          }
          g.audio.play('charge', { at: this.pos, pitch: 0.9, vol: 0.5 });
        }
        if (m.t > 1.4) this.endMove();
        break;
      }
      default: this.endMove();
    }
  }

  finish(dt) {
    const g = this.game;
    if (this.alive && Math.random() < (this.phase === 3 ? 0.4 : 0.15)) g.fx.burst(this.center, 1, this.color, { speed: 3, size: 0.25, tri: true });
    if (this.ghost && this.rig) this.rig.body.position.x = Math.sin(g.time * 23 + this.id) * 0.04;
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearMarks();
    this.clearPools();
    this.game.hazards?.clear(this);
    this.tether.removeFromParent(); this.tether.geometry.dispose(); this.tether.material.dispose();
    this.shell.geometry.dispose(); this.shell.material.dispose();
    if (this.ally) { this.ally.dispose(); this.ally = null; }
    this.rig.dispose();
  }
}
