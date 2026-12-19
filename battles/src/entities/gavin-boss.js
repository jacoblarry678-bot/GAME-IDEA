import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';
import { spawnShorts, boxTexture } from './shorts-enemies.js';

const PINK = 0xff5ad8, LIME = 0x9aff3a, PURPLE = 0xc84cff, YELLOW = 0xffe04a, GLUE = 0x5ad0ff;

/**
 * Chapter 7 boss: a Gavin who hosts his own game show on the Soundstage. Which
 * Gavin depends on the player: the COUNTERFEIT (Gavin™, a copy the Box Press
 * made) if Gavin trusted the team, or the real Gavin, UNBOXED, carrying a
 * Zero Point fragment, if he did not. Same show either way. Original
 * characters and mechanics for this non-canon continuity.
 *   I.   The Show: jabs, lobbed boxes (they burst, glue the floor or hatch
 *        chickens), a spring-loaded punch along a marked line, and anvils
 *        that fall where shadows appear. Every so often he spins the PRIZE
 *        WHEEL. Hit the buzzer at the front of the stage to stop it where it
 *        is: STUN! and OOPS! hurt him; everything else hurts you.
 *   II.  The Shell Game: he hides in one of three boxes and shuffles them.
 *        Hit the right box and he falls out dizzy; hit a wrong one and it
 *        bursts. He fights between rounds.
 *   III. The Grand Finale: faster, anvils keep falling, and the wheel spins
 *        more often — and ENCORE means two prizes at once.
 */
class ShellBox extends Actor {
  constructor(game, boss, pos) {
    super(game, { team: 'enemy', name: 'Mystery Box', hp: 9999, radius: 0.9, height: 1.8, poise: 9999 });
    this.isBossPart = true;
    this.boss = boss;
    this.flying = true;
    this.pos.copy(pos);
    this.untargetable = true;
    const root = new THREE.Group();
    this.mat = new THREE.MeshToonMaterial({ map: boxTexture(), emissive: 0x000000 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), this.mat); m.position.y = 0.9;
    const ink = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: 0x141018, side: THREE.BackSide })); ink.scale.setScalar(1.07); m.add(ink);
    root.add(m);
    this.mesh = m;
    this.flashT = 0;
    this.rig = { root, flash: (c) => { this.mat.emissive.set(c); this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.syncRig();
  }
  react() {}
  receive(hit) {
    if (this.untargetable || !this.alive) return 'immune';
    if (hit.attacker?.team !== 'hero') return 'immune';
    this.boss?.onShellHit(this);
    return 'hit';
  }
  update(dt) {
    this.tickCommon(dt);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.mat.emissive.set(0x000000); }
    this.syncRig();
  }
  vanish() { this.alive = false; this.removeMe = true; this.game.fx.burst(this.center, 24, PINK, { speed: 6, size: 0.3, tri: true }); }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

export class GavinBoss extends Actor {
  constructor(game, opts = {}) {
    const real = opts.variant === 'real';
    super(game, { team: 'enemy', name: real ? 'Gavin, Unboxed' : 'Gavin™ — the Counterfeit', hp: 5600, radius: 0.6, height: 2.3, poise: 300 });
    this.isBoss = true;
    this.kind = 'gavin';
    this.variant = real ? 'real' : 'fake';
    this.voice = real ? 'gavin' : 'fake';
    this.col = real ? PURPLE : PINK;
    this.rig = new Rig(CHARACTER_LOOKS[real ? 'gavinUnboxed' : 'gavinFake']);
    game.scene.add(this.rig.root);
    this.rig.setGlow(1.2, this.col);
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.66, 0.33];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(-420, 10, 332);
    this.arenaR = opts.arenaR || 19;
    this.move = null;
    this.cd = 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.wheelCd = 9;
    this.shellCd = 0;
    this.shell = null;
    this.hidden = false;
    this.dizzyT = 0;
    this.anvilT = 4;
    this.glues = [];
    this.drops = [];
    this.parts = [];
  }

  get hpFrac() { return this.hp / this.maxHp; }
  get subtitle() {
    if (this.dizzyT > 0) return 'DIZZY — DOUBLE DAMAGE';
    if (this.shell) return this.shell.state === 'pick' ? 'THE SHELL GAME — hit the box he is in' : 'THE SHELL GAME — keep your eye on the right box';
    if (this.game.shorts?.wheel.spinning) return 'THE PRIZE WHEEL — hit the buzzer on STUN! or OOPS!';
    return this.phase === 1 ? 'THE SHOW' : this.phase === 2 ? 'THE SHELL GAME' : 'THE GRAND FINALE';
  }
  get dmgMul() { return this.phase === 3 ? 1.15 : 1; }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.hidden || this.state === 'defeated') return 'immune';
    if (this.dizzyT > 0) hit.dmg *= 2;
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
  /** Damage that respects the phase floor (the wheel's OOPS!). */
  selfHit(frac) {
    const th = this.phaseThresholds[this.phase - 1];
    const floor = th != null ? Math.ceil(this.maxHp * th) : 1;
    const dmg = Math.round(this.maxHp * frac);
    const was = this.hp;
    this.hp = Math.max(floor, this.hp - dmg);
    this.rig.flash(0xffffff, 0.12);
    this.game.ui.damageNumber?.(this.center, was - this.hp, 'crit');
    if (th != null && this.hp <= floor) this.game.onBossPhase(this, this.phase + 1);
  }
  react() { if (this.poise <= 0 && this.state !== 'stunned') this.stagger(1.6); }
  stagger(t, msg = 'GAVIN STAGGERS') {
    this.clearMarks();
    this.move = null;
    this.setState('stunned');
    this.stunT = t;
    this.poise = this.maxPoise;
    if (msg) this.game.popup(msg, 'perfect');
  }
  parried() { this.move = null; this.setState('stunned'); this.stunT = 1; this.poise -= 60; }
  makeDizzy(t, msg) {
    this.dizzyT = t;
    this.stagger(t, msg);
    this.game.audio.play('perfect', { at: this.pos, pitch: 0.8 });
  }

  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null;
    this.endShell(true);
    this.clearHazards(true);
    this.setState('defeated');
    this.hidden = false;
    this.rig.root.visible = true;
    g.shorts?.wheel && (g.shorts.wheel.onStop = null, g.shorts.wheel.spinning = false);
    g.onBossDefeated(this, hit);
  }

  clearHazards(all = false) {
    const g = this.game;
    g.hazards.clear(this);
    this.clearMarks();
    for (const gl of this.glues) { gl.mesh.removeFromParent(); gl.mesh.geometry.dispose(); }
    this.glues = [];
    for (const d of this.drops) d.mesh.removeFromParent();
    this.drops = [];
    if (all) for (const a of g.actors) if (a.summonedBy === this && a.alive) { a.alive = false; a.removeMe = true; }
  }
  clearMarks() { if (this.move?.lines) { for (const l of this.move.lines) { l.removeFromParent(); l.geometry.dispose(); l.material.dispose(); } this.move.lines = null; } }

  // ---------------------------------------------------------------- phase helpers (called by the game)
  startShellPhase() { this.phase = 2; this.shellCd = 0.5; this.wheelCd = 99; this.rig.setGlow(1.6, this.col); }
  finale() {
    this.phase = 3;
    this.endShell(true);
    this.wheelCd = 4;
    this.anvilT = 3;
    this.rig.setGlow(2.4, this.variant === 'real' ? LIME : YELLOW);
  }

  // ---------------------------------------------------------------- the prize wheel
  spinWheel() {
    const g = this.game, S = g.shorts;
    if (!S || S.wheel.spinning) return;
    this.wheelCd = this.phase === 3 ? rand(13, 16) : rand(18, 22);
    S.spinWheel(this.phase === 3 ? 3.8 : 3.2, (seg, buzzed) => this.onWheel(seg, buzzed));
    g.talk([[this.voice, pick(['SPIN THE WHEEL!', 'Round and round she goes!', 'Who wants a PRIZE?', 'No peeking at the buzzer!'])]]);
    if (!g._buzzTip) { g._buzzTip = true; g.ui.hint('THE PRIZE WHEEL: run to the red buzzer at the front of the stage and press G (or hit it) to stop the wheel. Land on STUN! or OOPS! and Gavin gets hurt; anything else is a prize for him.', 10); }
  }
  onWheel(seg, buzzed) {
    const g = this.game;
    if (!this.alive || this.transitioning) return;
    if (buzzed && (seg.id === 'stun' || seg.id === 'oops')) { g.events.emit('wheelWin', seg.id); g.profile.stat('wheelWins'); }
    switch (seg.id) {
      case 'stun': this.makeDizzy(5, 'STUN! — GAVIN IS DIZZY: DOUBLE DAMAGE'); break;
      case 'oops': this.dropAnvil(this.pos.clone(), 0.5, true); break;
      case 'barrage': this.toss(8, true); break;
      case 'anvils': this.anvilRain(8); break;
      case 'chickens': this.summonChickens(4); break;
      case 'spring': this.move = { name: 'spring', t: 0, step: 0, hit: new Set(), again: 1 }; break;
      case 'shell': this.startShell(); break;
      case 'encore': { const a = pick(['barrage', 'anvils', 'chickens']); let b = pick(['barrage', 'anvils', 'chickens']); if (b === a) b = a === 'anvils' ? 'chickens' : 'anvils'; this.onWheel({ id: a }, false); this.onWheel({ id: b }, false); g.popup('ENCORE — two prizes!', 'warn'); break; }
      default: break;
    }
  }

  // ---------------------------------------------------------------- the shell game
  startShell() {
    const g = this.game;
    this.endShell(true);
    this.clearMarks();
    this.move = null;
    this.vel.set(0, 0, 0);
    const slots = [-7, 0, 7].map((x) => new THREE.Vector3(this.arena.x + x, this.arena.y, this.arena.z - 3));
    const boxes = slots.map((p) => { const b = new ShellBox(g, this, p); g.actors.push(b); return b; });
    this.parts = boxes;
    const real = Math.floor(rand(0, 3));
    this.shell = { state: 'show', t: 0, boxes, real: boxes[real], slots, swaps: this.phase === 2 ? (this.shellRound = (this.shellRound || 0) + 1) > 1 ? 7 : 5 : 6, swapDur: this.shellRound > 1 ? 0.45 : 0.55, swap: null };
    this.pos.copy(slots[real]);
    g.fx.burst(this.center, 40, PINK, { speed: 8, size: 0.35, tri: true });
    g.audio.play('portalEnter', { at: this.pos, pitch: 1.6 });
    g.talk([[this.voice, pick(['Keep your eye on the box!', 'Which box? WHICH BOX?', 'Shell game! Classic!'])]]);
    if (!g._shellTip) { g._shellTip = true; g.ui.hint('THE SHELL GAME: Gavin hides in one of the three boxes, then shuffles them. Follow the right one and hit it when they stop. A wrong box bursts.', 10); }
    g.events.emit('shellStart');
  }
  endShell(silent = false) {
    if (!this.shell) return;
    for (const b of this.shell.boxes) if (b.alive) (silent ? (b.alive = false, b.removeMe = true) : b.vanish());
    this.shell = null;
    this.parts = [];
    this.hidden = false;
    this.untargetable = false;
    this.rig.root.visible = true;
  }
  onShellHit(box) {
    const g = this.game, S = this.shell;
    if (!S || S.state !== 'pick') return;
    if (box === S.real) {
      this.endShell();
      this.pos.copy(box.pos);
      g.popup('FOUND HIM!', 'perfect');
      g.events.emit('shellWin');
      g.profile.stat('shellWins');
      this.makeDizzy(4.5, 'FOUND HIM — GAVIN IS DIZZY: DOUBLE DAMAGE');
      g.talk([[this.voice, pick(['How did you — I SHUFFLED!', 'Rigged! This game is rigged!'])]]);
    } else {
      // a wrong box bursts (and hatches chickens)
      const p = box.pos.clone();
      box.vanish();
      g.fx.flash(p.clone().setY(p.y + 1), PINK, 0.7, 4, 0.3);
      g.audio.play('explosion', { at: p, size: 0.6 });
      blast(g, this, 'enemy', p.clone().setY(p.y + 0.8), 3, { dmg: 18 * this.dmgMul, knock: 9, poise: 40, type: 'heavy' });
      for (let i = 0; i < 2; i++) { const c = spawnShorts(g, 'chicken', p.clone().add(new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1))), { summonedBy: this }); c.summonedBy = this; }
      g.popup('Wrong box!', 'warn');
      g.events.emit('shellLose');
      this.popOut(false);
    }
  }
  popOut(attack = true) {
    const g = this.game, S = this.shell;
    if (!S) return;
    const p = S.real.pos.clone();
    this.endShell();
    this.pos.copy(p);
    g.fx.burst(this.center, 40, PINK, { speed: 8, size: 0.35, tri: true });
    g.talk([[this.voice, pick(['Ta-daaa!', 'Better luck next time!', 'Nope!'])]]);
    this.cd = 0.4;
    this.shellCd = rand(16, 20);
    if (attack) this.toss(6, true);
  }
  tickShell(dt) {
    const g = this.game, S = this.shell;
    S.t += dt;
    this.hidden = true;
    this.untargetable = true;
    this.rig.root.visible = false;
    if (S.state === 'show') {
      // the real box hops so you can see where he went
      const k = Math.min(1, S.t / 1.4);
      S.real.pos.y = this.arena.y + Math.abs(Math.sin(k * Math.PI * 3)) * 0.8 * (1 - k);
      if (S.t > 1.6) { S.state = 'shuffle'; S.t = 0; S.n = 0; }
    } else if (S.state === 'shuffle') {
      if (!S.swap) {
        if (S.n >= S.swaps) { S.state = 'pick'; S.t = 0; for (const b of S.boxes) b.untargetable = false; g.popup('Which box?', 'info'); return; }
        const i = Math.floor(rand(0, 3)); let j = Math.floor(rand(0, 2)); if (j >= i) j++;
        S.swap = { a: S.boxes[i], b: S.boxes[j], pa: S.boxes[i].pos.clone(), pb: S.boxes[j].pos.clone(), t: 0 };
        g.audio.play('dodge', { at: this.arena, pitch: 1.4, vol: 0.4 });
      }
      const W2 = S.swap;
      W2.t += dt / S.swapDur;
      const k = Math.min(1, W2.t);
      const e = k * k * (3 - 2 * k);
      W2.a.pos.lerpVectors(W2.pa, W2.pb, e); W2.a.pos.y = this.arena.y + Math.sin(k * Math.PI) * 2.2;
      W2.b.pos.lerpVectors(W2.pb, W2.pa, e); W2.b.pos.y = this.arena.y;
      if (k >= 1) { S.swap = null; S.n++; }
    } else if (S.state === 'pick') {
      if (S.t > 9) this.popOut(true);
    }
    if (this.shell) this.pos.copy(this.shell.real.pos);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    this.tickHazards(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.shell) { this.tickShell(dt); this.syncRig(); return; }
    if (this.dizzyT > 0) this.dizzyT -= dt;
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(this.dizzyT > 0 ? P.down() : P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (Math.random() < 0.3) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.6, YELLOW, 1, { h: 0.4, rise: 0.6 });
      if (this.stunT <= 0) { this.setState('idle'); this.cd = 0.5; this.dizzyT = 0; }
      this.physics(dt);
      return this.finish(dt);
    }
    const pl = g.player, c = g.companion;
    this.target = g.assists?.decoyFor(this.pos, 40) || (pl.alive ? pl : c?.alive ? c : null);
    this.cd -= dt;
    if (this.phase !== 2) this.wheelCd -= dt;
    if (this.phase === 2) this.shellCd -= dt;
    if (this.phase === 3) {
      this.anvilT -= dt;
      if (this.anvilT <= 0 && this.target) { this.anvilT = rand(3.5, 5); this.dropAnvil(this.target.pos.clone().add(new THREE.Vector3(rand(-2, 2), 0, rand(-2, 2))), 1.1); }
    }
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
    this.faceTowards(t.pos.x, t.pos.z, damp(7, dt));
    const sp = this.phase === 3 ? 6.4 : 5.6;
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    const spinning = g.shorts?.wheel.spinning;
    if (spinning) want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.6);
    else if (d > 5) want.copy(toT).multiplyScalar(sp);
    else if (d < 2) want.copy(toT).multiplyScalar(-sp * 0.5);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
    if (Math.random() < dt * 0.5) this.strafe *= -1;
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > this.arenaR - 2) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(6, dt);
    this.vel.z += (want.z - this.vel.z) * damp(6, dt);
    const s = Math.hypot(this.vel.x, this.vel.z);
    if (s > 0.6) { this.runPh += dt * (3 + s * 0.7); this.rig.pose(P.run(this.runPh, Math.min(1, s / 7), 0.1), 12); } else this.rig.pose(P.idle(g.time), 8);
    if (this.cd <= 0) this.chooseMove(d, spinning);
  }

  chooseMove(d, spinning) {
    let m;
    if (this.phase === 2 && this.shellCd <= 0) { this.startShell(); return; }
    if (this.phase !== 2 && this.wheelCd <= 0 && !spinning) m = 'wheel';
    else if (spinning) m = 'toss';
    else {
      const opts = ['toss', 'spring', 'anvils'];
      if (d < 3.2) opts.push('jab', 'jab', 'jab');
      if (this.phase >= 2) opts.push('toss');
      m = pick(opts);
      if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    }
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set() };
  }

  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.phase === 3 ? 0.7 : this.phase === 2 ? 0.9 : 1.1;
    this.cd = rand(base, base + 0.6) * rec * (this.game.shorts?.wheel.spinning ? 1.6 : 1);
    this.rig.setGlow(this.phase === 3 ? 2.4 : this.phase === 2 ? 1.6 : 1.2, this.phase === 3 ? (this.variant === 'real' ? LIME : YELLOW) : this.col);
  }

  windup(dt, dur, col = this.col) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(9, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(1.2 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.4) this.game.fx.aura(this.pos, 0.7, col, 1, { h: this.height });
    return m.t / dur;
  }

  markLine(angle, len, width, col = this.col) {
    const g = this.game, m = this.move;
    const geo = new THREE.BoxGeometry(width, 0.04, len); geo.translate(0, 0, len / 2);
    const l = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false }));
    l.position.set(this.pos.x, this.pos.y + 0.08, this.pos.z);
    l.rotation.y = angle;
    g.scene.add(l);
    (m.lines ||= []).push(l);
  }
  inArena(p, pad = 0) { return Math.hypot(p.x - this.arena.x, p.z - this.arena.z) <= this.arenaR + pad; }

  // ---------------------------------------------------------------- attacks
  /** Lob boxes: pink ones burst, blue ones glue the floor, yellow ones hatch a chicken. */
  toss(n, wide = false) {
    const g = this.game, c = (this.target || g.player).pos;
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), r = i === 0 && !wide ? 0 : wide ? rand(3, this.arenaR - 2) : rand(2, 5);
      const at = wide ? new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r) : new THREE.Vector3(c.x + Math.cos(a) * r, this.arena.y, c.z + Math.sin(a) * r);
      if (!this.inArena(at, 1)) continue;
      const kind = pick(['boom', 'boom', 'glue', 'chicken']);
      const col = kind === 'boom' ? PINK : kind === 'glue' ? GLUE : YELLOW;
      const from = this.pos.clone().setY(this.pos.y + 2.2), flight = 0.9 + i * 0.08;
      const G = 20;
      const v = new THREE.Vector3((at.x - from.x) / flight, (at.y - from.y) / flight + 0.5 * G * flight, (at.z - from.z) / flight);
      g.projectiles.spawn({ pos: from, vel: v, team: 'enemy', owner: this, dmg: 10 * this.dmgMul, radius: 0.5, size: 0.6, life: flight + 1.2, color: col, knock: 3, gravity: G,
        onEnd: (p) => this.boxLands(kind, p.pos.clone().setY(this.arena.y)) });
    }
    g.audio.play('bolt', { at: this.pos, pitch: 0.6, vol: 0.6 });
  }
  boxLands(kind, p) {
    const g = this.game;
    if (!this.alive && this.state !== 'defeated') return;
    if (kind === 'boom') {
      g.fx.flash(p.clone().setY(p.y + 0.8), PINK, 0.5, 3, 0.25);
      g.fx.burst(p.clone().setY(p.y + 0.6), 30, PINK, { speed: 7, size: 0.35, tri: true });
      blast(g, this, 'enemy', p.clone().setY(p.y + 0.8), 2.4, { dmg: 16 * this.dmgMul, knock: 7, poise: 30, propPower: 0 });
      g.audio.play('explosion', { at: p, size: 0.4, vol: 0.6, minGap: 60 });
    } else if (kind === 'glue') {
      const m = new THREE.Mesh(new THREE.CircleGeometry(2.4, 18), new THREE.MeshBasicMaterial({ color: GLUE, transparent: true, opacity: 0.55, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.copy(p).setY(p.y + 0.05);
      g.scene.add(m);
      this.glues.push({ mesh: m, pos: p.clone(), r: 2.4, t: 7 });
    } else {
      const c = spawnShorts(g, 'chicken', p, { summonedBy: this });
      c.summonedBy = this;
      g.fx.burst(p.clone().setY(p.y + 0.5), 16, YELLOW, { speed: 5, size: 0.3 });
    }
  }
  summonChickens(n) {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), r = rand(5, this.arenaR - 3);
      const p = new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r);
      const c = spawnShorts(g, 'chicken', p, { summonedBy: this }); c.summonedBy = this;
      g.fx.burst(p.clone().setY(p.y + 0.5), 16, YELLOW, { speed: 5, size: 0.3 });
    }
    g.audio.play('ui_click', { at: this.pos, pitch: 3, vol: 0.6 });
    g.popup('CHICKENS!', 'warn');
  }
  /** An anvil falls on `p` after `delay` (its shadow grows first). `onBoss` drops it on Gavin himself. */
  dropAnvil(p, delay = 1.1, onBoss = false) {
    const g = this.game;
    const mesh = new THREE.Group();
    const mat = new THREE.MeshToonMaterial({ color: 0x4a4a5a });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.9), mat); top.position.y = 0.75;
    const mid = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.6), mat); mid.position.y = 0.3;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 0.8), mat); base.position.y = 0;
    mesh.add(top, mid, base);
    mesh.position.copy(p).setY(p.y + 16);
    g.scene.add(mesh);
    this.drops.push({ mesh, x: p.x, z: p.z, y0: p.y + 16, y1: p.y, t: 0, dur: delay, onBoss, landed: false });
    if (!onBoss) {
      g.hazards.burst({ pos: p.clone(), r: 1.8, delay, color: 0x2a2a3a, owner: this, spec: { dmg: 22 * this.dmgMul, knock: 6, poise: 60, type: 'heavy' } });
    }
  }
  anvilRain(n) {
    const t = (this.target || this.game.player).pos;
    this.dropAnvil(t.clone(), 1.2);
    for (let i = 1; i < n; i++) {
      const a = rand(0, Math.PI * 2), r = rand(2, this.arenaR - 2);
      const p = new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r);
      this.dropAnvil(p, 1.1 + i * 0.12);
    }
    this.game.popup('ANVILS!', 'warn');
  }
  tickHazards(dt) {
    const g = this.game, pl = g.player;
    for (const gl of this.glues) {
      gl.t -= dt;
      gl.mesh.material.opacity = Math.min(0.55, gl.t * 0.3);
      if (pl.alive && Math.hypot(pl.pos.x - gl.pos.x, pl.pos.z - gl.pos.z) < gl.r && Math.abs(pl.pos.y - gl.pos.y) < 1) {
        pl.slowT = Math.max(pl.slowT || 0, 0.2);
        if (!g._glueTip) { g._glueTip = true; g.popup('Glue! It slows you down — get out of the blue', 'warn'); }
      }
    }
    if (this.glues.some((gl) => gl.t <= 0)) {
      for (const gl of this.glues) if (gl.t <= 0) { gl.mesh.removeFromParent(); gl.mesh.geometry.dispose(); gl.mesh.material.dispose(); }
      this.glues = this.glues.filter((gl) => gl.t > 0);
    }
    for (const d of this.drops) {
      d.t += dt;
      const k = Math.min(1, d.t / d.dur);
      if (d.onBoss) { d.x = this.pos.x; d.z = this.pos.z; d.y1 = this.pos.y + this.height; }
      d.mesh.position.set(d.x, d.y0 + (d.y1 - d.y0) * k * k, d.z);
      if (k >= 1 && !d.landed) {
        d.landed = true;
        g.audio.play('heavyHit', { at: d.mesh.position, pitch: 0.5, vol: 0.6, minGap: 60 });
        g.fx.dust(new THREE.Vector3(d.x, this.arena.y, d.z), 0.8, 0x8a8a9a);
        if (d.onBoss && this.alive && !this.transitioning) {
          g.popup('OOPS! — AN ANVIL LANDS ON GAVIN', 'perfect');
          g.events.emit('anvilBonk');
          this.selfHit(0.07);
          if (this.alive && !this.transitioning) this.makeDizzy(3, null);
        }
      }
      if (d.landed) d.mesh.scale.y = Math.max(0.05, d.mesh.scale.y - dt * 2);
    }
    if (this.drops.some((d) => d.landed && d.t > d.dur + 0.6)) {
      for (const d of this.drops) if (d.landed && d.t > d.dur + 0.6) d.mesh.removeFromParent();
      this.drops = this.drops.filter((d) => !(d.landed && d.t > d.dur + 0.6));
    }
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    switch (m.name) {
      case 'wheel': {
        if (m.t < 0.8) { this.windup(dt, 0.8, YELLOW); this.rig.pose(P.power(g.time), 10); break; }
        if (!m.cast) { m.cast = true; this.spinWheel(); }
        this.rig.pose(P.victory ? P.victory(g.time) : P.power(g.time), 10);
        if (m.t > 1.4) this.endMove(0.8);
        break;
      }
      case 'jab': {
        const k = m.t / 0.45;
        if (m.step === 0) {
          this.windup(dt, 0.35);
          this.rig.pose(sampleAnim(ANIMS.jab, Math.min(1, m.t / 0.35) * 0.3), 18);
          if (m.t > 0.35) { m.step = 1; m.t = 0; }
          break;
        }
        this.rig.pose(sampleAnim(m.step === 1 ? ANIMS.jab : ANIMS.cross, Math.min(1, k)), 20);
        if (m.t > 0.12 && !m.hit.has('s' + m.step)) {
          m.hit.add('s' + m.step);
          const f = this.forward; this.vel.x = f.x * 6; this.vel.z = f.z * 6;
          melee(g, this, { range: 2.4, arc: 2.2, dmg: 14 * this.dmgMul, knock: m.step === 2 ? 8 : 3, poise: 30, type: m.step === 2 ? 'heavy' : 'light' }, new Set());
          g.audio.play('swing', { at: this.pos, pitch: 1.2 });
        }
        if (m.t > 0.45) { if (m.step === 1) { m.step = 2; m.t = 0; } else this.endMove(); }
        break;
      }
      case 'toss': {
        if (m.t < 0.6) { this.windup(dt, 0.6, YELLOW); this.rig.pose(P.charge(g.time), 12); break; }
        if (!m.cast) { m.cast = true; this.toss(this.phase === 3 ? 5 : 3); }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.6), 10);
        if (m.t > 1.2) this.endMove();
        break;
      }
      case 'anvils': {
        if (m.t < 0.5) { this.windup(dt, 0.5, 0x8a8a9a); this.rig.pose(P.power(g.time), 12); break; }
        if (!m.cast) { m.cast = true; const n = this.phase === 3 ? 6 : 4; const c = (t || g.player).pos; for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), r = i === 0 ? 0 : rand(2, 5); const p = new THREE.Vector3(c.x + Math.cos(a) * r, this.arena.y, c.z + Math.sin(a) * r); if (this.inArena(p, 1)) this.dropAnvil(p, 1.1 + i * 0.1); } }
        this.rig.pose(P.idle(g.time), 8);
        if (m.t > 1.3) this.endMove();
        break;
      }
      case 'spring': {
        // a spring-loaded punch along a marked line
        if (m.step === 0) {
          if (!m.lines) {
            m.angle = t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw;
            this.markLine(m.angle, 16, 2);
            g.audio.play('charge', { at: this.pos, pitch: 1.4, vol: 0.5 });
          }
          this.yaw = m.angle;
          this.windup(dt, 0.75);
          this.rig.pose(P.charge(g.time), 14);
          for (const l of m.lines) l.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 14));
          if (m.t > 0.75) { this.clearMarks(); m.step = 1; m.t = 0; g.audio.play('dodge', { at: this.pos, pitch: 0.5 }); }
          break;
        }
        const dir = new THREE.Vector3(Math.sin(m.angle), 0, Math.cos(m.angle));
        this.vel.x = dir.x * 19; this.vel.z = dir.z * 19;
        this.rig.pose(sampleAnim(ANIMS.cross, 0.4), 20);
        melee(g, this, { range: 2.2, arc: 2.4, dmg: 24 * this.dmgMul, knock: 12, poise: 70, type: 'heavy' }, m.hit);
        if (Math.random() < 0.7) g.fx.trail(this.center, this.col, 0.5, 0.3);
        if (m.t > 0.8 || !this.inArena(this.pos.clone().addScaledVector(dir, 1.5), -1)) {
          this.vel.set(0, 0, 0);
          if (m.again > 0) { m.again--; m.step = 0; m.t = 0; m.lines = null; m.hit = new Set(); }
          else this.endMove(1.1);
        }
        break;
      }
      default: this.endMove();
    }
  }

  finish(dt) {
    const g = this.game;
    if (this.alive && Math.random() < 0.12) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.5, this.variant === 'real' ? LIME : PINK, 1, { h: 0.4, rise: 0.8 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.endShell(true);
    this.clearMarks();
    this.clearHazards(true);
    this.rig.dispose();
  }
}
