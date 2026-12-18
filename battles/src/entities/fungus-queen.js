import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';
import { lobSpore } from './spored-enemies.js';

const PINK = 0xff5ab0, SPORE = 0xb8e070, VINE = 0x4a8a3a, BLOOM = 0xffd06a;

/**
 * THE FUNGUS QUEEN — Chapter 6 boss (an original character for this non-canon
 * continuity). She rules the Spored Universe from a garden of caps. Three phases:
 *   I.   Rooted: she does not move, and three Spore Hearts around the garden
 *        feed her (she takes a fifth of the damage while any of them beats).
 *        Break all three and she WILTS for a while (extra damage) before they
 *        grow back. She lobs spore volleys, sends lines of root spikes, calls
 *        sporelings, and whips anyone who comes close.
 *   II.  Uprooted: she walks. Her cap turns light hits from the front; energy
 *        hits scorch her and four of them make her stagger. She charges across
 *        the garden leaving spore clouds behind, and spins.
 *   III. The Great Bloom: rooted again. Every so often she channels a Great
 *        Bloom and three Bloom Buds open around her: break all three to
 *        interrupt it (she is stunned and takes double damage). If it
 *        finishes, everyone outside a Lumen Spring (or Boadie's ward) is hit
 *        hard and filled with spores.
 */
export class HeartPart extends Actor {
  constructor(game, boss, pos, { kind = 'heart', hp = 200 } = {}) {
    super(game, { team: 'enemy', name: kind === 'bud' ? 'Bloom Bud' : 'Spore Heart', hp, radius: 0.9, height: 2.2, poise: 9999 });
    this.isBossPart = true;
    this.kind = kind;
    this.boss = boss;
    this.flying = true;
    this.pos.copy(pos);
    const root = new THREE.Group();
    const col = kind === 'bud' ? BLOOM : PINK;
    this.base = col;
    this.mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.4, flatShading: true });
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 1.2, 6), new THREE.MeshStandardMaterial({ color: VINE, roughness: 0.9 }));
    stalk.position.y = 0.6;
    this.core = new THREE.Mesh(kind === 'bud' ? new THREE.ConeGeometry(0.7, 1.2, 7) : new THREE.IcosahedronGeometry(0.7, 1), this.mat);
    this.core.position.y = 1.6;
    if (kind === 'bud') this.core.rotation.x = Math.PI;
    root.add(stalk, this.core);
    this.flashT = 0;
    this.rig = { root, flash: (c) => { this.mat.emissive.set(c); this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.growT = 0.8;
    this.untargetable = true;
    this.syncRig();
  }
  react() {}
  receive(hit) { if (this.untargetable || !this.alive) return 'immune'; return super.receive(hit); }
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.mat.emissive.set(this.base); }
    if (!this.alive) { this.deadT = (this.deadT || 0) + dt; this.rig.root.scale.setScalar(Math.max(0.01, 1 - this.deadT * 2.5)); if (this.deadT > 0.4) this.removeMe = true; return; }
    if (this.growT > 0) { this.growT -= dt; this.rig.root.scale.setScalar(Math.max(0.05, 1 - this.growT / 0.8)); if (this.growT <= 0) { this.untargetable = false; this.rig.root.scale.setScalar(1); } }
    const k = 1 + Math.sin(g.time * (this.kind === 'bud' ? 8 : 4) + this.id) * 0.08;
    this.core.scale.setScalar(k);
    this.core.rotation.y += dt;
    if (Math.random() < dt * 5) g.fx.aura(this.pos, 0.6, this.base, 1, { h: 2.2, rise: 1 });
    // a thread of light back to the Queen
    if (this.boss?.alive && Math.random() < dt * 6) g.fx.trail(this.pos.clone().lerp(this.boss.pos, Math.random()).setY(this.pos.y + 1.2), this.base, 0.3, 0.4);
  }
  die(hit) {
    const g = this.game;
    super.die(hit);
    g.fx.flash(this.center, this.base, 0.8, 4, 0.35);
    g.fx.burst(this.center, 50, this.base, { speed: 11, size: 0.45, tri: true });
    g.audio.play('explosion', { at: this.pos, size: 0.6 });
    this.boss?.onPartBroken?.(this);
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

export class FungusQueen extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'The Fungus Queen', hp: 5000, radius: 0.9, height: 2.9, poise: 360 });
    this.isBoss = true;
    this.kind = 'queen';
    this.rig = new Rig(CHARACTER_LOOKS.fungusQueen);
    game.scene.add(this.rig.root);
    this.rig.setGlow(1.2, PINK);
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.66, 0.33];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(420, 10, 346);
    this.arenaR = opts.arenaR || 21;
    this.armor = 999;
    this.move = null;
    this.cd = 1.6;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.parts = [];
    this.wiltT = 0;
    this.regrowT = 0;
    this.scorch = 0;
    this.bloom = null;
    this.bloomCd = 10;
    this.bloomStunT = 0;
    this.deadT = 0;
  }

  get hpFrac() { return this.hp / this.maxHp; }
  get rooted() { return this.phase !== 2; }
  get hearts() { return this.parts.filter((p) => p.alive && p.kind === 'heart'); }
  get buds() { return this.parts.filter((p) => p.alive && p.kind === 'bud'); }
  get shielded() { return this.phase === 1 && this.hearts.length > 0 && this.wiltT <= 0; }
  get subtitle() {
    if (this.phase === 1) {
      if (this.wiltT > 0) return 'ROOTED — SHE IS WILTING: HIT HER';
      const n = this.hearts.length;
      return n ? `ROOTED — break the Spore Hearts (${n} left)` : 'ROOTED — the hearts are growing back';
    }
    if (this.phase === 2) return `UPROOTED — scorch her with energy (${this.scorch}/4)`;
    if (this.bloomStunT > 0) return 'THE BLOOM BROKE — SHE IS STUNNED';
    if (this.bloom) return `GREAT BLOOM — break the buds (${this.buds.length} left) or get into a spring!`;
    return 'THE GREAT BLOOM';
  }
  get dmgMul() { return this.phase === 3 ? 1.15 : 1; }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.state === 'defeated') return 'immune';
    if (this.shielded) {
      hit.dmg *= 0.2;
      if (hit.attacker === g.player && (!g._heartTip || g.time - g._heartTip > 6)) { g._heartTip = g.time; g.popup('The Spore Hearts feed her — break the hearts first', 'warn'); }
    }
    if (this.wiltT > 0) hit.dmg *= 1.5;
    if (this.bloomStunT > 0) hit.dmg *= 2;
    if (this.phase === 2) {
      const a = hit.attacker;
      const front = a ? ((a.pos.x - this.pos.x) * this.forward.x + (a.pos.z - this.pos.z) * this.forward.z) > 0.3 * Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) : false;
      if (hit.type === 'energy') this.addScorch();
      else if (front && hit.type !== 'heavy' && this.state !== 'stunned') {
        hit.dmg *= 0.5;
        if (a === g.player && (!g._qcapTip || g.time - g._qcapTip > 8)) { g._qcapTip = g.time; g.popup('Her cap turns light hits — use energy (E) to scorch her, or hit heavy', 'warn'); }
      }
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

  addScorch() {
    if (this.state === 'stunned') return;
    this.scorch++;
    this.game.fx.burst(this.center, 14, 0xffa040, { speed: 6, size: 0.4 });
    if (this.scorch >= 4) { this.scorch = 0; this.stagger(2.6, 'SCORCHED — THE QUEEN STAGGERS'); this.game.events.emit('queenScorched'); }
  }

  react() { if (this.poise <= 0 && this.state !== 'stunned') this.stagger(2); }

  stagger(t, msg = 'THE QUEEN STAGGERS') {
    this.clearMarks();
    this.move = null;
    this.setState('stunned');
    this.stunT = t;
    this.poise = this.maxPoise;
    this.game.popup(msg, 'perfect');
    this.game.audio.play('roar', { at: this.pos, pitch: 1.4, vol: 0.5 });
  }

  parried() { this.move = null; this.setState('stunned'); this.stunT = 0.9; this.poise -= 60; }

  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null;
    this.bloom = null;
    this.clearHazards(true);
    this.removeParts();
    this.setState('defeated');
    g.onBossDefeated(this, hit);
  }

  clearHazards(all = false) {
    this.game.hazards.clear(this);
    this.clearMarks();
    if (all) for (const a of this.game.actors) if (a.summonedBy === this && a.alive) { a.alive = false; a.removeMe = true; }
  }
  clearMarks() { if (this.move?.lines) { for (const l of this.move.lines) { l.removeFromParent(); l.geometry.dispose(); l.material.dispose(); } this.move.lines = null; } }

  // ---------------------------------------------------------------- parts
  growHearts() {
    const g = this.game;
    this.removeParts('heart');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
      const p = new THREE.Vector3(this.arena.x + Math.sin(a) * 12, this.arena.y, this.arena.z + Math.cos(a) * 12);
      const h = new HeartPart(g, this, p, { kind: 'heart', hp: 200 });
      g.actors.push(h); this.parts.push(h);
    }
    g.audio.play('rumble', { at: this.arena, vol: 0.5, pitch: 1.3 });
  }
  removeParts(kind = null) {
    for (const p of this.parts) if (!kind || p.kind === kind) { p.alive = false; p.removeMe = true; }
    this.parts = kind ? this.parts.filter((p) => p.kind !== kind) : [];
  }
  onPartBroken(p) {
    const g = this.game;
    if (!this.alive) return;
    this.parts = this.parts.filter((x) => x !== p);
    if (p.kind === 'heart') {
      g.events.emit('heartBroken');
      g.profile.stat('sporeHearts');
      const left = this.hearts.length;
      if (left > 0) { g.popup(`Spore Heart broken — ${left} left`, 'perfect'); return; }
      this.wiltT = 10;
      g.events.emit('heartsBroken');
      this.regrowT = 0;
      this.stagger(2.2, 'THE HEARTS ARE BROKEN — THE QUEEN WILTS');
      this.rig.setGlow(0.3, PINK);
      g.talk([['queen', pick(['You are pulling up my garden by its roots…', 'Little gardeners, with your little fires.'])]]);
    } else if (p.kind === 'bud' && this.bloom) {
      if (this.buds.length > 0) { g.popup(`Bloom Bud broken — ${this.buds.length} left`, 'perfect'); return; }
      this.breakBloom();
    }
  }

  // ---------------------------------------------------------------- phase helpers (called by the game)
  startPhase1() { this.phase = 1; this.growHearts(); }
  /** Phase II: she pulls herself out of the ground. */
  uproot() {
    this.phase = 2;
    this.removeParts();
    this.wiltT = 0;
    this.scorch = 0;
    this.rig.setGlow(1.6, PINK);
  }
  /** Phase III: rooted again; the Great Bloom. */
  reroot() {
    this.phase = 3;
    this.removeParts();
    this.bloom = null;
    this.bloomCd = 6;
    this.pos.set(this.arena.x, this.arena.y, this.arena.z - 4);
    this.vel.set(0, 0, 0);
    this.rig.setGlow(2.2, BLOOM);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.phase === 1) this.tickHearts(dt);
    if (this.phase === 3) this.tickBloom(dt);
    if (this.bloom) { this.rig.pose(P.float(g.time), 8); this.physicsDamp(dt, 10); this.physics(dt); return this.finish(dt); }
    if (this.state === 'stunned') {
      this.stunT -= dt;
      if (this.bloomStunT > 0) this.bloomStunT -= dt;
      this.rig.pose(this.wiltT > 0 ? P.down() : P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (Math.random() < 0.3) g.fx.aura(this.pos, 0.8, 0xffffff, 1, { h: this.height });
      if (this.stunT <= 0) { this.setState('idle'); this.cd = 0.6; this.bloomStunT = 0; }
      this.physics(dt);
      return this.finish(dt);
    }
    const pl = g.player, c = g.companion;
    this.target = g.assists?.decoyFor(this.pos, 40) || (pl.alive ? pl : c?.alive ? c : null);
    this.cd -= dt;
    if (this.move) this.tickMove(dt);
    else this.think(dt);
    if (this.rooted && !this.move) { this.vel.x = 0; this.vel.z = 0; }
    this.physics(dt);
    this.finish(dt);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  tickHearts(dt) {
    const g = this.game;
    if (this.wiltT > 0) {
      this.wiltT -= dt;
      if (Math.random() < dt * 8) g.fx.aura(this.pos, 0.8, 0x8a8a6a, 1, { h: this.height, rise: 0.4 });
      if (this.wiltT <= 0) { this.rig.setGlow(1.2, PINK); this.growHearts(); g.popup('The Spore Hearts grow back', 'warn'); }
      return;
    }
    if (!this.hearts.length && !this.parts.length) { this.regrowT += dt; if (this.regrowT > 2) { this.regrowT = 0; this.growHearts(); } }
  }

  tickBloom(dt) {
    const g = this.game;
    if (this.bloom) {
      const B = this.bloom;
      B.t += dt;
      const k = Math.min(1, B.t / B.dur);
      this.rig.setGlow(2 + k * 4, BLOOM);
      if (Math.random() < dt * 20) g.fx.aura(this.pos, 1.2 + k * 2, BLOOM, 1, { h: this.height + 1, rise: 2 });
      if (B.t - B.tick > 1) { B.tick = B.t; g.audio.play('heartbeat', { vol: 0.5 + k * 0.5 }); }
      if (k >= 1) this.fireBloom();
      return;
    }
    if (this.state === 'stunned' || this.move) return;
    this.bloomCd -= dt;
    if (this.bloomCd <= 0) this.startBloom();
  }
  startBloom() {
    const g = this.game;
    this.bloom = { t: 0, dur: 8, tick: 0 };
    this.clearMarks();
    this.move = null;
    this.vel.set(0, 0, 0);
    this.removeParts('bud');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + rand(0, 1);
      const p = new THREE.Vector3(this.arena.x + Math.sin(a) * 10, this.arena.y, this.arena.z + Math.cos(a) * 10);
      const b = new HeartPart(g, this, p, { kind: 'bud', hp: 150 });
      g.actors.push(b); this.parts.push(b);
    }
    g.popup('THE GREAT BLOOM — break the three buds, or get into a Lumen Spring', 'warn');
    g.audio.play('charge', { at: this.pos, pitch: 0.5, vol: 0.9 });
    g.talk([['queen', pick(['Breathe in. Everything is easier asleep.', 'Let me show you how a garden grows.', 'Bloom.'])]]);
    g.events.emit('bloomStart');
  }
  breakBloom() {
    const g = this.game;
    this.bloom = null;
    this.bloomCd = rand(18, 22);
    this.removeParts('bud');
    this.bloomStunT = 4;
    this.stagger(4, 'THE BLOOM BREAKS — SHE IS STUNNED');
    this.rig.setGlow(2.2, BLOOM);
    g.events.emit('bloomBroken');
    g.profile.stat('bloomsBroken');
  }
  fireBloom() {
    const g = this.game;
    this.bloom = null;
    this.bloomCd = rand(18, 22);
    this.removeParts('bud');
    this.rig.setGlow(2.2, BLOOM);
    g.fx.flash(this.center, BLOOM, 1.2, 30, 0.6);
    g.fx.ring(this.arena.clone().setY(this.arena.y + 0.3), BLOOM, 1, this.arenaR + 4, 0.8);
    g.audio.play('explosion', { at: this.pos, size: 1.6 });
    g.shake(0.8, this.pos);
    let caught = false;
    for (const h of [g.player, g.companion]) {
      if (!h?.alive || (h === g.companion && !h.enabled)) continue;
      const safe = g.spored?.inSpring(h.pos, 0.3) || g.assists?.wardCovers?.(h.pos);
      if (safe) continue;
      const dir = new THREE.Vector3(h.pos.x - this.pos.x, 0, h.pos.z - this.pos.z).normalize();
      const res = h.receive({ attacker: this, dmg: Math.round(h.maxHp * 0.35), poise: 100, knock: 10, launch: 6, dir, type: 'heavy', unblockable: true, parryable: false });
      g.onHitResult(this, h, res, { dmg: h.maxHp * 0.35, type: 'heavy' }, {});
      if (h === g.player) { caught = true; g.spored?.addSpore(60); }
    }
    g.popup(caught ? 'The Great Bloom caught you — get to a spring next time' : 'The Great Bloom washes past the spring', caught ? 'warn' : 'info');
    g.events.emit(caught ? 'bloomHit' : 'bloomSafe');
  }

  think(dt) {
    const g = this.game, t = this.target;
    if (!t) { this.rig.pose(P.idle(g.time), 6); this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(this.rooted ? 3 : 6, dt));
    if (this.rooted) {
      this.rig.pose(P.relaxed ? P.relaxed(g.time) : P.idle(g.time), 6);
    } else {
      const sp = 5.4;
      const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
      const want = new THREE.Vector3();
      if (d > 6) want.copy(toT).multiplyScalar(sp);
      else if (d < 3) want.copy(toT).multiplyScalar(-sp * 0.6);
      else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
      if (Math.random() < dt * 0.4) this.strafe *= -1;
      const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
      if (home.length() > this.arenaR - 2) want.addScaledVector(home.normalize(), sp);
      this.vel.x += (want.x - this.vel.x) * damp(6, dt);
      this.vel.z += (want.z - this.vel.z) * damp(6, dt);
      const s = Math.hypot(this.vel.x, this.vel.z);
      if (s > 0.6) { this.runPh += dt * (3 + s * 0.6); this.rig.pose(P.run(this.runPh, Math.min(1, s / 7), 0.1), 12); } else this.rig.pose(P.idle(g.time), 8);
    }
    if (this.cd <= 0) this.chooseMove(d);
  }

  chooseMove(d) {
    const g = this.game;
    const minions = g.actors.filter((a) => a.summonedBy === this && a.alive).length;
    let opts;
    if (this.phase === 2) {
      opts = ['volley', 'charge', 'charge'];
      if (d < 5) opts.push('spin', 'spin');
    } else {
      opts = ['volley', 'spikes', 'spikes'];
      if (d < 5.5) opts.push('whip', 'whip', 'whip');
      if (minions < (this.phase === 3 ? 3 : 4)) opts.push('summon');
    }
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set() };
  }

  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.phase === 3 ? 0.9 : this.phase === 2 ? 1.0 : 1.2;
    this.cd = rand(base, base + 0.7) * rec;
    this.rig.setGlow(this.phase === 3 ? 2.2 : this.phase === 2 ? 1.6 : 1.2, this.phase === 3 ? BLOOM : PINK);
  }

  windup(dt, dur, col = PINK) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(8, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(1.2 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.5) this.game.fx.aura(this.pos, 0.9, col, 1, { h: this.height });
    return m.t / dur;
  }

  markLine(angle, len, width, col = PINK) {
    const g = this.game, m = this.move;
    const geo = new THREE.BoxGeometry(width, 0.04, len); geo.translate(0, 0, len / 2);
    const l = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false }));
    l.position.set(this.pos.x, this.pos.y + 0.08, this.pos.z);
    l.rotation.y = angle;
    g.scene.add(l);
    (m.lines ||= []).push(l);
    return l;
  }

  inArena(p, pad = 0) { return Math.hypot(p.x - this.arena.x, p.z - this.arena.z) <= this.arenaR + pad; }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    switch (m.name) {
      case 'volley': {
        if (m.t < 0.8) { this.windup(dt, 0.8, SPORE); this.rig.pose(P.cast ? P.cast(g.time) : P.power(g.time), 12); break; }
        if (!m.cast) {
          m.cast = true;
          const c = (t || g.player).pos;
          const n = this.phase === 3 ? 6 : 5;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3), r = i === 0 ? 0 : rand(2.5, 6);
            const at = new THREE.Vector3(c.x + Math.cos(a) * r, this.arena.y, c.z + Math.sin(a) * r);
            if (!this.inArena(at, 2)) continue;
            lobSpore(g, this, this.pos.clone().setY(this.pos.y + 3), at, { dmg: 12 * this.dmgMul, cloud: 2.6, life: 6, flight: 0.9 + i * 0.12 });
          }
          g.audio.play('bolt', { at: this.pos, pitch: 0.4, vol: 0.7 });
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.6), 10);
        if (m.t > 1.4) this.endMove();
        break;
      }
      case 'spikes': {
        // a line of root spikes erupts toward the target
        if (m.t < 0.6) { this.windup(dt, 0.6, VINE); this.rig.pose(P.power(g.time), 12); break; }
        if (!m.cast) {
          m.cast = true;
          const a0 = t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw;
          const fan = this.phase === 3 ? [-0.35, 0, 0.35] : [0];
          for (const off of fan) {
            const dir = new THREE.Vector3(Math.sin(a0 + off), 0, Math.cos(a0 + off));
            for (let i = 1; i <= 7; i++) {
              const p = this.pos.clone().addScaledVector(dir, i * 2.6);
              if (!this.inArena(p, 1)) break;
              g.hazards.burst({ pos: p, r: 1.4, delay: 0.55 + i * 0.09, color: VINE, owner: this, spec: { dmg: 18 * this.dmgMul, knock: 4, launch: 8, poise: 40, type: 'heavy' },
                onFire: (h) => { g.fx.burst(h.pos.clone().setY(h.pos.y + 0.6), 10, VINE, { speed: 6, up: 1.4, size: 0.4, tri: true }); } });
            }
          }
          g.audio.play('rumble', { at: this.pos, vol: 0.5, pitch: 1.4, minGap: 100 });
        }
        if (m.t > 1.4) this.endMove();
        break;
      }
      case 'summon': {
        if (m.t < 0.9) { this.windup(dt, 0.9, SPORE); this.rig.pose(P.power(g.time), 10); break; }
        if (!m.cast) {
          m.cast = true;
          const n = this.phase === 3 ? 2 : 3;
          for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), r = rand(6, this.arenaR - 3);
            const p = new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r);
            const e = g.spawnEnemy('sporeling', p, { fromRift: true });
            e.summonedBy = this;
            g.fx.burst(p.clone().setY(p.y + 0.5), 18, SPORE, { speed: 5, size: 0.4, up: 1 });
          }
          g.audio.play('roar', { at: this.pos, pitch: 1.6, vol: 0.5 });
        }
        if (m.t > 1.3) this.endMove();
        break;
      }
      case 'whip': {
        // a vine sweeps all the way around her: jump it or dodge through it
        if (m.step === 0) {
          if (!m.ring) { m.ring = true; g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), VINE, 0.5, 6.2, 0.75, null, 0.9); g.audio.play('charge', { at: this.pos, pitch: 0.9, vol: 0.5 }); }
          this.windup(dt, 0.75, VINE);
          this.rig.pose(sampleAnim(ANIMS.heavySwing, Math.min(0.35, m.t / 0.75 * 0.35)), 14);
          if (m.t > 0.75) { m.step = 1; m.t = 0; g.audio.play('swing', { at: this.pos, pitch: 0.5 }); }
          break;
        }
        const k = Math.min(1, m.t / 0.35);
        const a = this.yaw + k * Math.PI * 2;
        const tip = this.pos.clone().add(new THREE.Vector3(Math.sin(a) * 6, 0.6, Math.cos(a) * 6));
        sweep(g, this, 'enemy', this.pos.clone().setY(this.pos.y + 0.6), tip, 0.7, { dmg: 22 * this.dmgMul, knock: 10, launch: 4, poise: 60, type: 'heavy', unblockable: true, parryable: false }, m.hit);
        if (Math.random() < 0.8) g.fx.trail(tip, VINE, 0.6, 0.3);
        this.rig.pose(sampleAnim(ANIMS.heavySwing, 0.35 + k * 0.65), 24);
        if (k >= 1) this.endMove();
        break;
      }
      case 'charge': {
        if (m.step === 0) {
          if (!m.lines) {
            m.angle = t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw;
            this.markLine(m.angle, 18, 2.2);
            g.audio.play('roar', { at: this.pos, pitch: 1.2, vol: 0.5 });
          }
          this.yaw = m.angle;
          this.windup(dt, 0.8);
          this.rig.pose(P.charge(g.time), 14);
          for (const l of m.lines) l.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 14));
          if (m.t > 0.8) { this.clearMarks(); m.step = 1; m.t = 0; m.drop = 0; g.audio.play('dodge', { at: this.pos, pitch: 0.4 }); }
          break;
        }
        const dir = new THREE.Vector3(Math.sin(m.angle), 0, Math.cos(m.angle));
        this.vel.x = dir.x * 17; this.vel.z = dir.z * 17;
        this.runPh += dt * 18;
        this.rig.pose(P.run(this.runPh, 1.3, 0.45), 20);
        melee(g, this, { range: 2.2, arc: 2.4, dmg: 26 * this.dmgMul, knock: 12, poise: 70, type: 'heavy' }, m.hit);
        m.drop += dt;
        if (m.drop > 0.22) { m.drop = 0; g.spored?.addCloud(this.pos.clone().setY(this.pos.y + 1), 2.2, 6); }
        if (m.t > 1.05 || !this.inArena(this.pos.clone().addScaledVector(dir, 1.5), -1)) { this.vel.set(0, 0, 0); this.endMove(1.1); }
        break;
      }
      case 'spin': {
        if (m.t < 0.55) { this.windup(dt, 0.55); this.rig.pose(P.power(g.time), 12); break; }
        const k = m.t - 0.55;
        this.yaw += dt * 18;
        this.rig.pose(sampleAnim(ANIMS.spinKick || ANIMS.heavySwing, (k * 2) % 1), 20);
        const pulse = Math.floor(k / 0.35);
        if (pulse !== m.pulse && pulse < 3) {
          m.pulse = pulse;
          blast(g, this, 'enemy', this.center, 4.8, { dmg: 16 * this.dmgMul, knock: 9, poise: 50, type: 'heavy', unblockable: true, parryable: false });
          g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), PINK, 0.5, 5.5, 0.35);
          g.audio.play('swing', { at: this.pos, pitch: 0.7 });
        }
        if (t) { const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize(); this.vel.x = toT.x * 3; this.vel.z = toT.z * 3; }
        if (k > 1.1) this.endMove(1.2);
        break;
      }
      default: this.endMove();
    }
  }

  finish(dt) {
    const g = this.game;
    if (this.alive && Math.random() < 0.15) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.8, SPORE, 1, { h: 0.6, rise: 0.8 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearMarks();
    this.clearHazards(true);
    this.removeParts();
    this.rig.dispose();
  }
}
