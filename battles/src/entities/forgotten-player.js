import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';
import { spawnLost } from './lost-enemies.js';
import { FORGET_ABS } from '../game/forget.js';

const TEAL = 0x5affd8, PINK = 0xff7aa8, WHITE = 0xf4f8ff, GOLD = 0xffd98a;

/**
 * Chapter 10 boss: THE FORGOTTEN PLAYER — PLAYER_UNKNOWN, the faceless
 * figure behind the whole collapse, fought on the plaza at the end of the
 * Lost Save. An original character for this non-canon continuity.
 *   I.   PLAYER TWO. It fights like Colton (combo, blink strike, a volley of
 *        triangles) and casts FORGET: a pink pulse that wipes one of your
 *        abilities and drops it on the plaza as a MEMORY. Pick the memory up
 *        to get the ability back, and your next hit on the boss STAGGERS it.
 *   II.  EVERY DELETED WORLD. It remixes the worlds you saved (anvils, white
 *        triangles, void tiles) and makes a SAVE STATE: a crystal on the
 *        plaza. Break it within a few seconds, or the boss LOADS and gets
 *        back the health you took since it saved. Erasers join in.
 *   III. THE LAST DAY. The outer rings of the plaza fall away and it channels
 *        NOBODY CAME: a pull toward the edge, where the world is unloaded and
 *        hurts. Land enough hits during the channel to break it.
 */
class SaveCrystal extends Actor {
  constructor(game, boss, pos) {
    super(game, { team: 'enemy', name: 'Save State', hp: 620, radius: 0.8, height: 2.6, poise: 9999 });
    this.isBossPart = true;
    this.boss = boss;
    this.pos.copy(pos);
    const root = new THREE.Group();
    this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: TEAL, emissiveIntensity: 1.4, flatShading: true, transparent: true, opacity: 0.92 });
    this.core = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), this.mat);
    this.core.scale.set(0.8, 1.5, 0.8); this.core.position.y = 1.6;
    // a floppy-disk outline floating inside: SAVE
    const disk = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.08), new THREE.MeshBasicMaterial({ color: GOLD }));
    disk.position.y = 1.6;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x24222e }));
    base.position.y = 0.15;
    root.add(this.core, disk, base);
    this.disk = disk;
    this.rig = { root, flash: () => { this.mat.emissive.set(0xffffff); setTimeout(() => this.mat.emissive.set(TEAL), 70); }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.syncRig();
  }
  react() {}
  receive(hit) {
    if (!this.alive || hit.attacker?.team !== 'hero' || this.boss.transitioning) return 'immune';
    return super.receive(hit);
  }
  die() { this.alive = false; this.removeMe = true; this.boss.saveBroken(this); }
  update(dt) {
    this.tickCommon(dt);
    const g = this.game;
    this.core.rotation.y += dt * 2;
    this.disk.rotation.y -= dt * 3;
    this.core.position.y = 1.6 + Math.sin(g.time * 3) * 0.12;
    const k = this.boss.save ? Math.max(0, this.boss.save.t / this.boss.save.dur) : 0;
    this.mat.emissiveIntensity = 1.2 + k * 2 * (0.5 + 0.5 * Math.sin(g.time * (6 + k * 20)));
    this.syncRig();
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

export class ForgottenPlayer extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'The Forgotten Player', hp: 8000, radius: 0.55, height: 2.2, poise: 320 });
    this.isBoss = true;
    this.kind = 'player2';
    this.faction = 'lost';
    this.rig = new Rig(CHARACTER_LOOKS.forgottenPlayer);
    this.rig.ghostify?.(0xe8f0ff, 0.9);
    game.scene.add(this.rig.root);
    this.rig.setGlow(2, TEAL);
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.66, 0.33];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(0, 0, 374);
    this.arenaR = opts.arenaR || 19;
    this.move = null;
    this.cd = 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.lines = [];
    this.memories = [];      // dropped abilities on the plaza
    this.empowered = 0;      // seconds a picked-up memory empowers the hero's next hit
    this.forgetCd = 7;
    this.remixCd = 99;
    this.saveCd = 99;
    this.save = null;        // { crystal, hp, t, dur }
    this.erasersCd = 99;
    this.lastDayCd = 99;
    this.channel = null;     // NOBODY CAME
    this.loads = 0;
  }

  get dmgMul() { return this.phase === 3 ? 1.2 : this.phase === 2 ? 1.1 : 1; }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.state === 'defeated') return 'immune';
    let stagger = false;
    if (this.empowered > 0 && hit.attacker === g.player) {
      this.empowered = 0;
      hit.dmg *= 2; stagger = true;
      g.popup('REMEMBERED STRIKE — STAGGER', 'perfect');
      g.profile.stat('memoryStrikes');
      g.events.emit('memoryStrike');
    }
    if (this.channel && hit.attacker?.team === 'hero') {
      this.channel.hits++;
      if (this.channel.hits >= this.channel.need) { this.breakChannel(); stagger = false; }
    }
    const th = this.phaseThresholds[this.phase - 1];
    let trigger = false;
    if (th != null) {
      const floor = Math.ceil(this.maxHp * th);
      if (this.hp - hit.dmg * this.dmgTakenMul <= floor) { hit.dmg = Math.max(0, this.hp - floor); trigger = true; }
    }
    const r = super.receive(hit);
    if (stagger && this.alive && !trigger) this.stagger(2.2);
    if (trigger) g.onBossPhase(this, this.phase + 1);
    return r;
  }
  react() {
    if (this.poise <= 0 && this.state !== 'stunned' && !this.channel) { this.poise = this.maxPoise; this.stagger(1.5); this.game.popup('PLAYER TWO STAGGERS', 'perfect'); }
  }
  stagger(t) { this.move = null; this.clearMarks(); this.setState('stunned'); this.stunT = t; }
  parried() { this.stagger(1.1); }
  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null;
    this.clearHazards(true);
    this.setState('defeated');
    g.onBossDefeated(this, hit);
  }
  clearHazards(all = false) {
    const g = this.game;
    g.hazards.clear(this);
    this.clearMarks();
    this.endChannel();
    this.clearSave();
    if (all) {
      this.clearMemories();
      for (const a of g.actors) if (a.summonedBy === this && a.alive) { a.alive = false; a.removeMe = true; }
    }
  }
  clearMarks() { for (const l of this.lines) { l.removeFromParent(); l.geometry.dispose(); l.material.dispose(); } this.lines = []; }

  // ---------------------------------------------------------------- phases (called by the game)
  startRemix() { this.phase = 2; this.remixCd = 3; this.saveCd = 6; this.erasersCd = 10; this.forgetCd = 9; }
  startLastDay() { this.phase = 3; this.remixCd = 6; this.saveCd = 99; this.erasersCd = 12; this.lastDayCd = 5; this.forgetCd = 8; }

  // ---------------------------------------------------------------- memories
  dropMemory(ab) {
    const g = this.game;
    const p = this.spotOnPlaza(g.player.pos, 7, 13);
    const mesh = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: TEAL }));
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 24), new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 6, 1, true), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.4, depthWrite: false }));
    beam.position.y = 3;
    mesh.add(orb, halo, beam);
    mesh.position.copy(p).setY(p.y + 1);
    g.scene.add(mesh);
    this.memories.push({ ab, mesh, orb, halo, pos: p });
    g.fx.burst(mesh.position, 14, TEAL, { speed: 4, size: 0.3 });
  }
  clearMemories() { for (const m of this.memories) { m.mesh.removeFromParent(); m.mesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); } this.memories = []; }
  tickMemories(dt) {
    const g = this.game, pl = g.player;
    if (this.empowered > 0) { this.empowered -= dt; if (Math.random() < dt * 20) g.fx.aura(pl.pos, 0.6, GOLD, 1, { h: pl.height, rise: 0.6 }); }
    for (let i = this.memories.length - 1; i >= 0; i--) {
      const m = this.memories[i];
      m.orb.rotation.y += dt * 2; m.halo.rotation.x = Math.PI / 2; m.halo.rotation.z += dt;
      m.mesh.position.y = m.pos.y + 1 + Math.sin(g.time * 3 + i) * 0.15;
      // a memory nobody needs any more (the ability came back on its own) fades out
      const stale = !g.forgetting?.has(m.ab);
      if (!stale && pl.alive && Math.hypot(pl.pos.x - m.pos.x, pl.pos.z - m.pos.z) < 1.5 && Math.abs(pl.pos.y - m.pos.y) < 2.5) {
        g.forgetting.remember(m.ab, { quiet: true });
        this.empowered = 10;
        g.popup(`MEMORY — ${FORGET_ABS[m.ab]} remembered. Your next hit staggers it.`, 'perfect');
        g.audio.play('fragment', { pitch: 1.2, vol: 0.7 });
        g.fx.flash(m.mesh.position, TEAL, 0.3, 2.4, 0.4);
        g.profile.stat('memoriesCaught');
        g.events.emit('memoryCaught', m.ab);
      } else if (!stale) continue;
      m.mesh.removeFromParent(); m.mesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      this.memories.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- save state (phase II)
  makeSave() {
    const g = this.game;
    const p = this.spotOnPlaza(this.pos, 8, 15);
    const c = new SaveCrystal(g, this, p);
    c.pos.y = g.col.groundHeight(p.x, p.z, p.y + 2, 0.4);
    c.summonedBy = this;
    g.actors.push(c);
    this.save = { crystal: c, hp: this.hp, t: 0, dur: 9 };
    g.popup('SAVE STATE — break the crystal before it loads!', 'warn');
    g.audio.play('blip', { pitch: 0.6, vol: 0.8 });
    g.fx.beam(this.center, c.center, 0.12, TEAL, 0.5);
    g.events.emit('saveState');
    if (!g._saveTip) { g._saveTip = true; g.ui.hint('SAVE STATE: if the crystal survives, the Forgotten Player reloads and gets back the health you took since it saved.', 9); }
  }
  saveBroken(c) {
    const g = this.game;
    if (this.save?.crystal !== c) return;
    this.save = null;
    g.fx.burst(c.center, 40, TEAL, { speed: 9, size: 0.4, tri: true });
    g.audio.play('crumble', { at: c.pos, pitch: 1.3 });
    g.popup('SAVE CORRUPTED', 'perfect');
    g.profile.stat('savesBroken');
    g.events.emit('saveBroken');
    if (this.alive && !this.transitioning) this.stagger(2);
  }
  clearSave() { if (this.save?.crystal?.alive) { this.save.crystal.alive = false; this.save.crystal.removeMe = true; } this.save = null; }
  tickSave(dt) {
    const s = this.save, g = this.game;
    if (!s) return;
    s.t += dt;
    if (s.t < s.dur) return;
    // LOAD: back to the saved health (never past the current phase)
    const ceil = Math.ceil(this.maxHp * (this.phase === 2 ? 0.66 : 0.33));
    const back = Math.max(0, Math.min(s.hp, ceil) - this.hp);
    this.hp += back;
    this.loads++;
    g.fx.beam(s.crystal.center, this.center, 0.25, TEAL, 0.5);
    g.fx.burst(this.center, 30, TEAL, { speed: 6, size: 0.35, tri: true });
    g.audio.play('glitch', { pitch: 0.7, vol: 0.7 });
    g.popup(back > 0 ? `LOADED — it got back ${Math.round(back)} health` : 'LOADED', 'warn');
    g.events.emit('saveLoaded');
    this.clearSave();
  }

  // ---------------------------------------------------------------- NOBODY CAME (phase III)
  startChannel() {
    const g = this.game;
    this.move = null;
    this.channel = { t: 0, dur: 6, hits: 0, need: g.companion?.enabled ? 9 : 7 };
    this.lastDayCd = rand(15, 18);
    g.popup('NOBODY CAME — hit it to break the channel!', 'warn');
    g.audio.play('charge', { pitch: 0.5, vol: 0.8 });
    g.events.emit('nobodyCame');
    if (!g._chanTip) { g._chanTip = true; g.ui.hint('It is pulling you toward the unloaded edge. Keep moving inward and land hits to break the channel.', 9); }
  }
  endChannel() { this.channel = null; }
  breakChannel() {
    const g = this.game;
    this.channel = null;
    g.popup('CHANNEL BROKEN', 'perfect');
    g.audio.play('parry', { pitch: 0.7 });
    g.fx.flash(this.center, WHITE, 0.4, 3, 0.4);
    g.profile.stat('channelsBroken');
    g.events.emit('channelBroken');
    this.stagger(2.6);
  }
  tickChannel(dt) {
    const g = this.game, c = this.channel, A = this.arena;
    c.t += dt;
    this.physicsDamp(dt, 8);
    this.rig.pose(P.power(g.time), 8);
    this.rig.setGlow(3 + 3 * (c.t / c.dur), PINK);
    for (const h of [g.player, g.companion]) {
      if (!h?.alive || h.downed || !h.grounded) continue;
      const dx = h.pos.x - A.x, dz = h.pos.z - A.z, d = Math.hypot(dx, dz) || 1;
      h.pos.x += (dx / d) * 3.4 * dt; h.pos.z += (dz / d) * 3.4 * dt;
      // the unloaded edge erases
      if (d > this.arenaR - 2.2 && h === g.player && h.iframes <= 0) {
        h.hp = Math.max(1, h.hp - 14 * dt);
        if (Math.random() < dt * 8) g.fx.aura(h.pos, 0.6, PINK, 1, { h: h.height });
      }
    }
    if (Math.random() < 0.6) g.fx.aura(this.pos, 1.2, PINK, 2, { h: this.height, rise: 1.5 });
    if (c.t >= c.dur) {
      this.channel = null;
      blast(g, this, 'enemy', this.center, this.arenaR + 4, { dmg: 34 * this.dmgMul, knock: 9, launch: 4, poise: 90, type: 'energy', unblockable: true, parryable: false, falloff: false });
      g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), PINK, 0.5, this.arenaR + 4, 0.7);
      g.audio.play('explosion', { at: this.pos, size: 0.8 });
      g.shake(0.5, this.pos);
      g.forgetting?.forget(null, 10, null, { max: 3 });
      g.events.emit('lastDay');
      this.endMove(1.2);
    }
  }

  // ---------------------------------------------------------------- helpers
  spotOnPlaza(near, rMin, rMax) {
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
  summonErasers(n) {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const e = spawnLost(g, i % 3 === 2 ? 'attractGhost' : 'eraser', this.spotOnPlaza(this.pos, 6, 14));
      e.summonedBy = this; e.faction = 'lost';
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    this.tickMemories(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    this.tickSave(dt);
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
    this.target = g.assists?.decoyFor(this.pos, 40) || (pl.alive && (Math.random() < 0.75 || !c?.alive) ? pl : c?.alive && !c.downed ? c : pl);
    this.cd -= dt; this.forgetCd -= dt; this.remixCd -= dt; this.saveCd -= dt; this.erasersCd -= dt; this.lastDayCd -= dt;
    if (!this.move) {
      if (this.phase === 3 && this.lastDayCd <= 0) { this.startChannel(); this.physics(dt); return this.finish(dt); }
      if (this.phase === 2 && this.saveCd <= 0 && !this.save) { this.saveCd = rand(20, 24); this.move = { name: 'save', t: 0, step: 0, hit: new Set() }; }
      else if (this.forgetCd <= 0) { this.forgetCd = this.phase === 1 ? rand(8, 10) : rand(10, 13); this.move = { name: 'forget', t: 0, step: 0, hit: new Set() }; }
      else if (this.phase >= 2 && this.remixCd <= 0) { this.remixCd = rand(7, 9); this.move = { name: 'remix', t: 0, step: 0, hit: new Set(), world: pick(['anvils', 'triangles', 'void']) }; }
      else if (this.phase >= 2 && this.erasersCd <= 0) {
        this.erasersCd = rand(20, 24);
        if (g.actors.filter((a) => a.summonedBy === this && a.alive && !a.isBossPart).length < 3) this.move = { name: 'erasers', t: 0, step: 0, hit: new Set() };
      }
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
    this.faceTowards(t.pos.x, t.pos.z, damp(8, dt));
    const sp = this.phase === 3 ? 6.6 : 6;
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    if (d > 5) want.copy(toT).multiplyScalar(sp);
    else if (d < 2.2) want.copy(toT).multiplyScalar(-sp * 0.5);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.55);
    if (Math.random() < dt * 0.6) this.strafe *= -1;
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > this.arenaR - 2.5) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(7, dt);
    this.vel.z += (want.z - this.vel.z) * damp(7, dt);
    const s = Math.hypot(this.vel.x, this.vel.z);
    if (s > 0.6) { this.runPh += dt * (3 + s * 0.7); this.rig.pose(P.run(this.runPh, Math.min(1, s / 7), 0.2), 12); } else this.rig.pose(P.idle(g.time), 8);
    if (this.cd <= 0) this.chooseMove(d);
  }

  chooseMove(d) {
    const opts = ['blink', 'volley'];
    if (d < 3.6) opts.push('combo', 'combo', 'combo');
    else opts.push('blink');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set() };
  }
  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.phase === 3 ? 0.7 : this.phase === 2 ? 0.85 : 1.05;
    this.cd = rand(base, base + 0.6) * rec;
    this.rig.setGlow(this.phase === 3 ? 4 : this.phase === 2 ? 3 : 2, this.phase === 3 ? PINK : TEAL);
  }
  windup(dt, dur, col = TEAL) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(9, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(2 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.4) this.game.fx.aura(this.pos, 0.7, col, 1, { h: this.height });
    return m.t / dur;
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    switch (m.name) {
      case 'combo': {
        // Colton's own three-hit string, mirrored
        if (m.step === 0) { this.windup(dt, 0.28); this.rig.pose(sampleAnim(ANIMS.jab, Math.min(1, m.t / 0.28) * 0.3), 18); if (m.t > 0.28) { m.step = 1; m.t = 0; } break; }
        const anim = m.step === 1 ? ANIMS.jab : m.step === 2 ? ANIMS.cross : ANIMS.slam;
        this.rig.pose(sampleAnim(anim, Math.min(1, m.t / 0.4)), 20);
        if (m.t > 0.12 && !m.hit.has('s' + m.step)) {
          m.hit.add('s' + m.step);
          const f = this.forward; this.vel.x = f.x * 6; this.vel.z = f.z * 6;
          if (m.step < 3) {
            melee(g, this, { range: 2.5, arc: 2.2, dmg: 16 * this.dmgMul, knock: 3, poise: 35, type: 'light' }, new Set());
            g.fx.slash(this.center.addScaledVector(f, 0.6), this.yaw, TEAL, 1, 1);
            g.audio.play('swing', { at: this.pos, pitch: 1.1 });
          } else {
            const c = this.pos.clone().addScaledVector(f, 1.6);
            blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), 3.2, { dmg: 24 * this.dmgMul, knock: 10, launch: 5, poise: 70, type: 'heavy' });
            g.fx.ring(c.clone().setY(this.pos.y + 0.12), TEAL, 0.5, 4.2, 0.45);
            g.audio.play('heavyHit', { at: c, pitch: 0.75 });
            g.shake(0.3, c);
          }
        }
        if (m.t > 0.42) { if (m.step < 3) { m.step++; m.t = 0; } else this.endMove(1.1); }
        break;
      }
      case 'blink': {
        // Colton's blink, used against him: vanish, appear behind the target, strike
        if (m.step === 0) {
          this.windup(dt, 0.45, WHITE); this.rig.pose(P.cast(), 12);
          if (m.t > 0.45 && t) {
            g.fx.burst(this.center, 16, WHITE, { speed: 5, size: 0.3, tri: true });
            const back = t.forward.clone().multiplyScalar(-2.2);
            const to = new THREE.Vector3(t.pos.x + back.x, this.arena.y, t.pos.z + back.z);
            if (!this.inArena(to, -1.5)) to.set(t.pos.x - back.x, this.arena.y, t.pos.z - back.z);
            this.pos.x = to.x; this.pos.z = to.z;
            this.pos.y = g.col.groundHeight(to.x, to.z, this.arena.y + 2, 0.4);
            this.faceTowards(t.pos.x, t.pos.z, 1);
            g.audio.play('dodge', { at: this.pos, pitch: 1.4 });
            g.fx.burst(this.center, 16, TEAL, { speed: 5, size: 0.3, tri: true });
            m.step = 1; m.t = 0;
          }
          break;
        }
        this.rig.pose(sampleAnim(ANIMS.cross, Math.min(1, m.t / 0.35)), 22);
        if (m.t > 0.32 && !m.hit.has('b')) {
          m.hit.add('b');
          melee(g, this, { range: 2.6, arc: 2.4, dmg: 20 * this.dmgMul, knock: 6, poise: 50, type: 'heavy' }, new Set());
          g.fx.slash(this.center.addScaledVector(this.forward, 0.6), this.yaw, WHITE, 1.2, 0.5);
          g.audio.play('swing', { at: this.pos, pitch: 0.9 });
        }
        if (m.t > 0.7) this.endMove();
        break;
      }
      case 'volley': {
        if (m.t < 0.5) { this.windup(dt, 0.5); this.rig.pose(P.cast(), 12); break; }
        if (!m.cast && t) {
          m.cast = true;
          const n = this.phase === 3 ? 7 : this.phase === 2 ? 5 : 4;
          const from = this.center.add(new THREE.Vector3(0, 0.4, 0));
          const base = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.16;
            const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
            dir.y = (t.center.y - from.y) / Math.max(4, Math.hypot(t.pos.x - from.x, t.pos.z - from.z));
            g.projectiles.spawn({ pos: from.clone().addScaledVector(dir, 0.8), vel: dir.normalize().multiplyScalar(21), team: 'enemy', owner: this, dmg: 11 * this.dmgMul, radius: 0.45, size: 0.5, life: 2.4, color: i % 2 ? TEAL : WHITE, knock: 4 });
          }
          g.audio.play('bolt', { at: this.pos, pitch: 1.2 });
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.6), 10);
        if (m.t > 1) this.endMove();
        break;
      }
      case 'forget': {
        // FORGET: a pink pulse around it. Dodge through it or get out of range.
        const R = 7.5;
        if (m.t < 1.0) {
          if (!m.ring) { m.ring = g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), PINK, R, R * 0.92, 1.0, null, 0.9); g.audio.play('heartbeat', { at: this.pos, vol: 0.7 }); }
          this.windup(dt, 1.0, PINK); this.rig.pose(P.power(g.time), 12); break;
        }
        if (!m.cast) {
          m.cast = true;
          const res = blast(g, this, 'enemy', this.center, R, { dmg: 14 * this.dmgMul, knock: 6, poise: 40, type: 'energy', unblockable: true, parryable: false, falloff: false });
          g.fx.ring(this.pos.clone().setY(this.pos.y + 0.15), PINK, 0.5, R + 1, 0.45);
          g.fx.burst(this.center, 36, PINK, { speed: 9, size: 0.35, tri: true });
          g.audio.play('glitch', { at: this.pos, pitch: 0.5, vol: 0.8 });
          const hitPl = res.find((r) => r.target === g.player && r.res === 'hit');
          if (hitPl) { const ab = g.forgetting?.forget(null, 16, this, { max: this.phase === 3 ? 3 : 2 }); if (ab) this.dropMemory(ab); }
          g.events.emit('forgetCast', !!hitPl);
        }
        this.rig.pose(P.victory(g.time), 8);
        if (m.t > 1.5) this.endMove();
        break;
      }
      case 'remix': {
        // EVERY DELETED WORLD: hazards borrowed from the worlds Colton saved
        if (m.t < 0.6) { this.windup(dt, 0.6, GOLD); this.rig.pose(P.cast(), 12); break; }
        if (!m.cast) {
          m.cast = true;
          const W = { anvils: { n: 5, r: 2.2, col: 0xc8ccd8, label: 'ANVILS' }, triangles: { n: 7, r: 1.8, col: WHITE, label: 'WHITE TRIANGLES' }, void: { n: 4, r: 3.2, col: 0xa060ff, label: 'VOID TILES' } }[m.world];
          const targets = [g.player, g.companion].filter((h) => h?.alive && !h.downed);
          for (let i = 0; i < W.n; i++) {
            const near = targets[i % targets.length]?.pos || this.pos;
            const p = i < targets.length ? near.clone() : this.spotOnPlaza(near, 2, 7);
            g.hazards.burst({ pos: p, r: W.r, delay: 1.1 + i * 0.12, color: W.col, owner: this, pillar: m.world !== 'void', spec: { dmg: 18 * this.dmgMul, knock: 6, launch: m.world === 'anvils' ? 4 : 0, poise: 40, type: 'heavy' } });
          }
          g.popup(`REMIX — ${W.label}`, 'warn');
          g.audio.play(m.world === 'anvils' ? 'rumble' : 'triangle', { at: this.pos, vol: 0.7 });
          g.events.emit('remix', m.world);
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.6), 10);
        if (m.t > 1.2) this.endMove(0.8);
        break;
      }
      case 'save': {
        if (m.t < 0.6) { this.windup(dt, 0.6, GOLD); this.rig.pose(P.cast(), 12); break; }
        if (!m.cast) { m.cast = true; this.makeSave(); }
        if (m.t > 1) this.endMove(0.8);
        break;
      }
      case 'erasers': {
        if (m.t < 0.7) { this.windup(dt, 0.7, WHITE); this.rig.pose(P.victory(g.time), 12); break; }
        if (!m.cast) { m.cast = true; this.summonErasers(this.phase === 3 ? 3 : 2); g.events.emit('erasersCalled'); }
        if (m.t > 1.1) this.endMove();
        break;
      }
      default: this.endMove();
    }
  }

  finish(dt) {
    const g = this.game;
    if (this.alive && Math.random() < 0.12) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.5, this.phase === 3 ? PINK : TEAL, 1, { h: 0.4, rise: 0.8 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearHazards(true);
    this.rig.dispose();
  }
}
