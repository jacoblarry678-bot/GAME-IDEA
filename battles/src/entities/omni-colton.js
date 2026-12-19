import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, sweep, applyHit } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';
import { spawnAfterlife } from './afterlife-enemies.js';

const WHITE = 0xf4f8ff, BLUE = 0x38b6ff, GOLD = 0xffe8a0;
const TRI_GEO = new THREE.CircleGeometry(0.55, 3);

/**
 * Chapter 8 boss: Alternate Omnipotent Colton — a Colton from a timeline that
 * ended, who climbed every Omnipotent God Level and kept going. He guards the
 * Memory Core. An original character for this non-canon continuity.
 * His LEVEL is the crown of white triangles circling him: every triangle cuts
 * the damage he takes, and he grows a new one every few seconds up to his
 * phase's cap. Triangles break to hits that reach them (energy blasts are best),
 * to parries and to staggers. At LEVEL 0 he is MORTAL: staggered, and he takes
 * 50% more damage.
 *   I.   Level 3 at most. Blink strikes, triangle volleys, falling triangles.
 *   II.  Level 6 at most; a line beam, and he calls Respawners and Pixel Wisps.
 *   III. LEVEL TWELVE: twelve triangles at once, the arena distorts, and he
 *        channels a REALITY REWRITE. Break four triangles while he channels to
 *        interrupt it, or stand on a blue floor triangle when it lands.
 */
class CrownTri extends Actor {
  constructor(game, boss, i) {
    super(game, { team: 'enemy', name: 'White Triangle', hp: 1, radius: 0.55, height: 1.1, poise: 9999 });
    this.isBossPart = true;
    this.boss = boss;
    this.flying = true;
    this.i = i;
    const root = new THREE.Group();
    this.mat = new THREE.MeshBasicMaterial({ color: WHITE, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    const m = new THREE.Mesh(TRI_GEO, this.mat);
    m.position.y = 0.55;
    const glow = new THREE.Mesh(TRI_GEO, new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(1.5); glow.position.y = 0.55;
    root.add(m, glow);
    this.m = m; this.glow = glow;
    this.rig = { root, flash: () => {}, pose() {}, update() {}, dispose: () => { root.removeFromParent(); glow.material.dispose(); } };
    game.scene.add(root);
  }
  react() {}
  receive(hit) {
    if (!this.alive || hit.attacker?.team !== 'hero' || this.boss.transitioning) return 'immune';
    this.boss.breakTri(this, hit);
    return 'hit';
  }
  update(dt) {
    this.tickCommon(dt);
    this.m.rotation.y += dt * 3;
    this.glow.rotation.y = this.m.rotation.y;
    this.syncRig();
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

export class OmniColton extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'Alternate Omnipotent Colton', hp: 6400, radius: 0.55, height: 2.2, poise: 320 });
    this.isBoss = true;
    this.kind = 'omni';
    this.rig = new Rig(CHARACTER_LOOKS.omniColton);
    game.scene.add(this.rig.root);
    this.rig.setGlow(2, WHITE);
    this.rig.setHairGlow?.(0xffffff, 1.6, 1.5);
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.66, 0.33];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(-420, 30, -512);
    this.arenaR = opts.arenaR || 19;
    this.move = null;
    this.cd = 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.crown = [];
    this.cap = 3;
    this.growCd = 6;
    this.summonCd = 12;
    this.rewriteCd = 99;
    this.rewrite = null;
    this.mortalT = 0;
    this.orbit = 0;
    this.lines = [];
  }

  get level() { return this.crown.length; }
  get hpFrac() { return this.hp / this.maxHp; }
  get subtitle() {
    if (this.rewrite) return `REALITY REWRITE — break ${Math.max(0, 4 - this.rewrite.broken)} more triangles or stand on a blue floor triangle`;
    if (this.mortalT > 0) return 'LEVEL 0 — MORTAL: +50% DAMAGE';
    return `OMNIPOTENT LEVEL ${this.level}${this.level >= 12 ? ' — TWELVE' : ''} (−${Math.round((1 - this.dr) * 100)}% damage taken)`;
  }
  /** Damage he takes: every triangle in the crown cuts it a little. */
  get dr() { return this.mortalT > 0 ? 1.5 : 1 / (1 + 0.1 * this.level); }
  get dmgMul() { return this.phase === 3 ? 1.2 : this.phase === 2 ? 1.08 : 1; }

  // ---------------------------------------------------------------- the crown
  growTri(n = 1, quiet = false) {
    const g = this.game;
    for (let k = 0; k < n && this.crown.length < 12; k++) {
      const t = new CrownTri(g, this, this.crown.length);
      t.pos.copy(this.pos);
      this.crown.push(t);
      g.actors.push(t);
    }
    if (!quiet) { g.audio.play('blip', { at: this.pos, pitch: 1.6, vol: 0.4 }); g.fx.burst(this.center.add(new THREE.Vector3(0, 1, 0)), 12, WHITE, { speed: 4, size: 0.3, tri: true }); }
  }
  clearCrown() { for (const t of this.crown) { t.alive = false; t.removeMe = true; } this.crown = []; }
  breakTri(t, hit) {
    const g = this.game;
    if (!this.crown.includes(t)) return;
    this.crown = this.crown.filter((x) => x !== t);
    t.alive = false; t.removeMe = true;
    g.fx.burst(t.center, 24, WHITE, { speed: 8, size: 0.35, tri: true });
    g.audio.play('crumble', { at: t.pos, pitch: 2, vol: 0.5, minGap: 40 });
    g.profile.stat('omniTris');
    g.events.emit('omniTri');
    this.growCd = Math.max(this.growCd, this.phase === 3 ? 3 : 4.5);
    if (this.rewrite) {
      this.rewrite.broken++;
      if (this.rewrite.broken >= 4) this.interruptRewrite();
    }
    if (this.crown.length === 0 && this.alive && !this.transitioning) this.goMortal();
  }
  goMortal() {
    const g = this.game;
    this.mortalT = 4;
    this.move = null;
    this.clearMarks();
    this.setState('stunned');
    this.stunT = 3.5;
    this.growCd = 6;
    g.popup('LEVEL 0 — HE IS MORTAL: +50% DAMAGE', 'perfect');
    g.audio.play('perfect', { at: this.pos, pitch: 0.7 });
    g.slowmo(0.4, 0.5);
    g.events.emit('omniMortal');
  }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.state === 'defeated') return 'immune';
    hit.dmg *= this.dr;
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
    if (this.poise <= 0 && this.state !== 'stunned') {
      this.poise = this.maxPoise;
      if (this.crown.length) this.breakTri(this.crown[this.crown.length - 1], null);
      if (this.state !== 'stunned') { this.move = null; this.clearMarks(); this.setState('stunned'); this.stunT = 1.4; this.game.popup('HE STAGGERS — a triangle breaks', 'perfect'); }
    }
  }
  parried() {
    this.move = null; this.clearMarks();
    this.setState('stunned'); this.stunT = 1.1;
    if (this.crown.length) this.breakTri(this.crown[this.crown.length - 1], null);
  }
  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null;
    this.clearHazards(true);
    this.clearCrown();
    this.setState('defeated');
    g.afterlife?.setSafeGlow(false);
    g.onBossDefeated(this, hit);
  }

  clearHazards(all = false) {
    const g = this.game;
    g.hazards.clear(this);
    this.clearMarks();
    this.endRewrite();
    if (all) for (const a of g.actors) if (a.summonedBy === this && a.alive) { a.alive = false; a.removeMe = true; }
  }
  clearMarks() { for (const l of this.lines) { l.removeFromParent(); l.geometry.dispose(); l.material.dispose(); } this.lines = []; }

  // ---------------------------------------------------------------- phase helpers (called by the game)
  startPhase1() { this.phase = 1; this.cap = 3; this.growTri(3, true); }
  levelSix() {
    this.phase = 2; this.cap = 6; this.mortalT = 0;
    this.growTri(Math.max(0, 4 - this.level), true);
    this.summonCd = 2;
    this.rig.setGlow(3, WHITE);
  }
  levelTwelve() {
    const g = this.game;
    this.phase = 3; this.cap = 12; this.mortalT = 0;
    this.growTri(12 - this.level, true);
    this.rewriteCd = 9;
    this.summonCd = 14;
    this.rig.setGlow(4.5, GOLD);
    g.flash(0xffffff, 0.7);
    g.glitch(1.4);
  }

  // ---------------------------------------------------------------- reality rewrite
  startRewrite() {
    const g = this.game;
    this.move = null; this.clearMarks();
    this.vel.set(0, 0, 0);
    this.pos.set(this.arena.x, this.arena.y, this.arena.z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(this.arenaR - 0.6, this.arenaR, 48), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(this.arena).setY(this.arena.y + 0.1);
    g.scene.add(ring);
    this.rewrite = { t: 0, dur: 6.5, broken: 0, ring };
    this.rewriteCd = rand(20, 24);
    g.afterlife?.setSafeGlow(true);
    g.talk([['altcolton', pick(['Level Twelve. Let me show you what it means.', 'I can rewrite this whole place. Watch.', 'Hold still. This only hurts once.'])]]);
    g.popup('REALITY REWRITE — break 4 triangles, or stand on a blue floor triangle', 'warn');
    g.audio.play('charge', { at: this.pos, pitch: 0.5, vol: 0.8 });
    if (!g._rewriteTip) { g._rewriteTip = true; g.ui.hint('REALITY REWRITE: he is channelling. Break four of his white triangles before it lands (energy blasts reach them best) — or stand on one of the three blue triangles on the floor, which shelter you.', 11); }
    g.events.emit('rewriteStart');
  }
  endRewrite() {
    if (!this.rewrite) return;
    this.rewrite.ring.removeFromParent(); this.rewrite.ring.geometry.dispose(); this.rewrite.ring.material.dispose();
    this.rewrite = null;
    this.game.afterlife?.setSafeGlow(false);
  }
  interruptRewrite() {
    const g = this.game;
    this.endRewrite();
    g.popup('REWRITE INTERRUPTED', 'perfect');
    g.flash(BLUE, 0.4);
    g.profile.stat('rewritesBroken');
    g.events.emit('rewriteInterrupt');
    this.setState('stunned'); this.stunT = 3; this.mortalT = Math.max(this.mortalT, 3);
  }
  landRewrite() {
    const g = this.game, A = g.afterlife;
    this.endRewrite();
    g.flash(0xffffff, 0.9); g.glitch(1.6); g.shake(1.2, this.pos);
    g.audio.play('explosion', { at: this.pos, size: 1.6 });
    g.fx.ring(this.arena.clone().setY(this.arena.y + 0.2), WHITE, 1, this.arenaR * 2, 1);
    for (const h of [g.player, g.companion]) {
      if (!h?.alive || h.downed) continue;
      if (A?.safeAt(h.pos)) { if (h === g.player) { g.popup('SHELTERED — the triangle held', 'perfect'); g.events.emit('rewriteSheltered'); } continue; }
      const dir = new THREE.Vector3(h.pos.x - this.pos.x, 0, h.pos.z - this.pos.z);
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
      applyHit(g, this, h, { dmg: h.maxHp * 0.42, knock: 14, poise: 200, type: 'heavy', unblockable: true, parryable: false }, dir.normalize());
    }
    this.growTri(4);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    this.tickCrown(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.mortalT > 0) this.mortalT -= dt;
    // the crown grows back
    this.growCd -= dt;
    if (this.growCd <= 0 && this.level < this.cap && this.mortalT <= 0 && !this.rewrite) { this.growTri(1); this.growCd = this.phase === 3 ? 4.5 : this.phase === 2 ? 6 : 8; }
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(this.mortalT > 0 ? P.down() : P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (Math.random() < 0.3) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.6, WHITE, 1, { h: 0.4, rise: 0.6 });
      if (this.stunT <= 0) { this.setState('idle'); this.cd = 0.5; }
      this.physics(dt);
      return this.finish(dt);
    }
    if (this.rewrite) { this.tickRewrite(dt); this.physics(dt); return this.finish(dt); }
    const pl = g.player, c = g.companion;
    this.target = g.assists?.decoyFor(this.pos, 40) || (pl.alive ? pl : c?.alive ? c : null);
    this.cd -= dt;
    if (this.phase >= 2) this.summonCd -= dt;
    if (this.phase === 3) this.rewriteCd -= dt;
    if (this.phase === 3 && this.rewriteCd <= 0 && !this.move) { this.startRewrite(); this.physics(dt); return this.finish(dt); }
    if (this.move) this.tickMove(dt);
    else this.think(dt);
    this.physics(dt);
    this.finish(dt);
  }
  tickRewrite(dt) {
    const g = this.game, R = this.rewrite;
    R.t += dt;
    this.physicsDamp(dt, 10);
    this.rig.pose(P.power(g.time), 8);
    const k = R.t / R.dur;
    R.ring.scale.setScalar(1 - k * 0.98);
    R.ring.material.opacity = 0.3 + 0.5 * Math.abs(Math.sin(g.time * (4 + k * 16)));
    if (Math.random() < 0.5) g.fx.aura(this.pos, 1.2, Math.random() < 0.5 ? WHITE : GOLD, 2, { h: 3, rise: 2 });
    if (Math.random() < dt * 3) g.glitch(0.3 + k * 0.5);
    if (R.t >= R.dur) this.landRewrite();
  }
  tickCrown(dt) {
    const n = this.crown.length;
    if (!n) return;
    this.orbit += dt * (this.rewrite ? 3.2 : 1.6);
    const r = n > 6 ? 3.1 : 2.6;
    const vis = this.rig.root.visible;
    this.crown.forEach((t, i) => {
      const a = this.orbit + (i / n) * Math.PI * 2;
      const tier = n > 6 && i % 2 ? 1.1 : 0;
      t.pos.set(this.pos.x + Math.cos(a) * r, this.pos.y + 0.6 + tier + Math.sin(this.orbit * 2 + i) * 0.15, this.pos.z + Math.sin(a) * r);
      t.rig.root.visible = vis;
    });
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  think(dt) {
    const g = this.game, t = this.target;
    if (!t) { this.rig.pose(P.float(g.time), 6); this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(7, dt));
    const sp = this.phase === 3 ? 6.6 : 5.8;
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    if (d > 6) want.copy(toT).multiplyScalar(sp);
    else if (d < 2.4) want.copy(toT).multiplyScalar(-sp * 0.5);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
    if (Math.random() < dt * 0.5) this.strafe *= -1;
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > this.arenaR - 2) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(6, dt);
    this.vel.z += (want.z - this.vel.z) * damp(6, dt);
    const s = Math.hypot(this.vel.x, this.vel.z);
    if (s > 0.6) { this.runPh += dt * (3 + s * 0.7); this.rig.pose(P.run(this.runPh, Math.min(1, s / 7), 0.1), 12); } else this.rig.pose(P.float(g.time), 8);
    if (this.cd <= 0) this.chooseMove(d);
  }

  chooseMove(d) {
    if (this.phase >= 2 && this.summonCd <= 0) { this.move = { name: 'summon', t: 0, step: 0, hit: new Set() }; return; }
    const opts = ['volley', 'rain', 'blink'];
    if (d < 3.4) opts.push('slash', 'slash', 'slash');
    if (this.phase >= 2) opts.push('beam', 'beam');
    if (this.phase === 3) opts.push('blink', 'volley');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set() };
  }
  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.phase === 3 ? 0.65 : this.phase === 2 ? 0.85 : 1.05;
    this.cd = rand(base, base + 0.6) * rec;
    this.rig.setGlow(this.phase === 3 ? 4.5 : this.phase === 2 ? 3 : 2, this.phase === 3 ? GOLD : WHITE);
  }
  windup(dt, dur, col = WHITE) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(9, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(2 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.4) this.game.fx.aura(this.pos, 0.7, col, 1, { h: this.height });
    return m.t / dur;
  }
  markLine(angle, len, width, col = WHITE) {
    const geo = new THREE.BoxGeometry(width, 0.04, len); geo.translate(0, 0, len / 2);
    const l = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false }));
    l.position.set(this.pos.x, this.pos.y + 0.08, this.pos.z);
    l.rotation.y = angle;
    this.game.scene.add(l);
    this.lines.push(l);
  }
  inArena(p, pad = 0) { return Math.hypot(p.x - this.arena.x, p.z - this.arena.z) <= this.arenaR + pad; }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    switch (m.name) {
      case 'slash': {
        if (m.step === 0) {
          this.windup(dt, 0.32);
          this.rig.pose(sampleAnim(ANIMS.jab, Math.min(1, m.t / 0.32) * 0.3), 18);
          if (m.t > 0.32) { m.step = 1; m.t = 0; }
          break;
        }
        this.rig.pose(sampleAnim(m.step === 1 ? ANIMS.jab : ANIMS.cross, Math.min(1, m.t / 0.42)), 20);
        if (m.t > 0.1 && !m.hit.has('s' + m.step)) {
          m.hit.add('s' + m.step);
          const f = this.forward; this.vel.x = f.x * 7; this.vel.z = f.z * 7;
          melee(g, this, { range: 2.5, arc: 2.3, dmg: 16 * this.dmgMul, knock: m.step === 2 ? 9 : 3, poise: 35, type: m.step === 2 ? 'heavy' : 'light' }, new Set());
          g.fx.slash(this.center.addScaledVector(f, 0.6), this.yaw, WHITE, 1, 1);
          g.audio.play('swing', { at: this.pos, pitch: 1.1 });
        }
        if (m.t > 0.42) { if (m.step === 1) { m.step = 2; m.t = 0; } else this.endMove(); }
        break;
      }
      case 'blink': {
        // vanish, then strike from behind the target
        if (m.step === 0) {
          this.windup(dt, 0.4, BLUE);
          this.rig.pose(P.charge(g.time), 14);
          if (m.t > 0.4 && t) {
            g.fx.burst(this.center, 30, WHITE, { speed: 8, size: 0.3, tri: true });
            const behind = t.pos.clone().addScaledVector(t.forward, -2.2);
            if (!this.inArena(behind, -1)) behind.copy(t.pos).add(new THREE.Vector3(rand(-2, 2), 0, rand(-2, 2)));
            this.pos.set(behind.x, this.arena.y, behind.z);
            this.faceTowards(t.pos.x, t.pos.z, 1);
            g.fx.burst(this.center, 30, WHITE, { speed: 8, size: 0.3, tri: true });
            g.audio.play('portalEnter', { at: this.pos, pitch: 1.7, vol: 0.5 });
            m.step = 1; m.t = 0;
          } else if (m.t > 0.4) this.endMove();
          break;
        }
        this.rig.pose(sampleAnim(ANIMS.cross, Math.min(1, m.t / 0.4)), 22);
        if (m.t > 0.22 && !m.hit.has('b')) {
          m.hit.add('b');
          melee(g, this, { range: 2.6, arc: 2.4, dmg: 22 * this.dmgMul, knock: 10, poise: 60, type: 'heavy' }, new Set());
          g.fx.slash(this.center.addScaledVector(this.forward, 0.6), this.yaw, WHITE, 1.2, 1.2);
          g.audio.play('heavyHit', { at: this.pos, pitch: 1.3 });
        }
        if (m.t > 0.6) this.endMove(1.1);
        break;
      }
      case 'volley': {
        if (m.t < 0.55) { this.windup(dt, 0.55); this.rig.pose(P.cast(), 12); break; }
        if (!m.cast && t) {
          m.cast = true;
          const n = 3 + Math.floor(this.level / 3) + (this.phase === 3 ? 2 : 0);
          const from = this.center.add(new THREE.Vector3(0, 0.4, 0));
          const base = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.16;
            const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
            dir.y = (t.center.y - from.y) / Math.max(4, Math.hypot(t.pos.x - from.x, t.pos.z - from.z));
            g.projectiles.spawn({ pos: from.clone().addScaledVector(dir, 0.8), vel: dir.normalize().multiplyScalar(23), team: 'enemy', owner: this, dmg: 11 * this.dmgMul, radius: 0.45, size: 0.55, life: 2.4, color: WHITE, knock: 4, tri: true });
          }
          g.audio.play('bolt', { at: this.pos, pitch: 1.3 });
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.6), 10);
        if (m.t > 1) this.endMove();
        break;
      }
      case 'rain': {
        if (m.t < 0.5) { this.windup(dt, 0.5, GOLD); this.rig.pose(P.power(g.time), 12); break; }
        if (!m.cast) {
          m.cast = true;
          const n = this.phase === 3 ? 8 : this.phase === 2 ? 6 : 4;
          const c = (t || g.player).pos;
          for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), r = i === 0 ? 0 : rand(2, 6);
            const p = new THREE.Vector3(c.x + Math.cos(a) * r, this.arena.y, c.z + Math.sin(a) * r);
            if (!this.inArena(p, 1)) continue;
            g.hazards.burst({ pos: p, r: 1.9, delay: 1 + i * 0.1, color: WHITE, owner: this, pillar: true, spec: { dmg: 18 * this.dmgMul, knock: 6, poise: 40, type: 'energy' } });
          }
        }
        this.rig.pose(P.victory(g.time), 8);
        if (m.t > 1.2) this.endMove();
        break;
      }
      case 'beam': {
        if (m.step === 0) {
          if (!this.lines.length) {
            m.angle = t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw;
            this.markLine(m.angle, 22, 2.6, GOLD);
            g.audio.play('charge', { at: this.pos, pitch: 0.9, vol: 0.6 });
          }
          this.yaw = m.angle;
          this.windup(dt, 0.9, GOLD);
          this.rig.pose(P.aim(), 14);
          for (const l of this.lines) l.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 14));
          if (m.t > 0.9) {
            this.clearMarks(); m.step = 1; m.t = 0;
            const from = this.center, dir = new THREE.Vector3(Math.sin(m.angle), 0, Math.cos(m.angle));
            const to = from.clone().addScaledVector(dir, 22);
            m.beam = g.fx.beam(from, to, 2.2, GOLD, 0.5);
            sweep(g, this, 'enemy', from.clone().setY(this.pos.y + 1), to.setY(this.pos.y + 1), 1.4, { dmg: 26 * this.dmgMul, knock: 12, poise: 70, type: 'energy' });
            g.audio.play('beam', { at: this.pos, dur: 0.5 });
            g.shake(0.4, this.pos);
          }
          break;
        }
        this.rig.pose(P.aim(), 14);
        if (m.t > 0.6) this.endMove(1.1);
        break;
      }
      case 'summon': {
        if (m.t < 0.7) { this.windup(dt, 0.7, BLUE); this.rig.pose(P.power(g.time), 12); break; }
        if (!m.cast) {
          m.cast = true;
          this.summonCd = this.phase === 3 ? rand(26, 30) : rand(20, 24);
          const list = this.phase === 3 ? ['respawner', 'wisp'] : ['respawner', 'respawner', 'wisp'];
          for (const type of list) {
            const a = rand(0, Math.PI * 2), r = rand(6, this.arenaR - 3);
            const p = new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r);
            const e = spawnAfterlife(g, type, p, { fromRift: true });
            e.summonedBy = this;
          }
          g.talk([['altcolton', pick(['Everything here respawns. Except you.', 'More players. They never stop coming back.', 'Get up. All of you.'])]]);
        }
        this.rig.pose(P.victory(g.time), 8);
        if (m.t > 1.3) this.endMove();
        break;
      }
      default: this.endMove();
    }
  }

  finish(dt) {
    const g = this.game;
    if (this.alive && Math.random() < 0.15) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.5, this.phase === 3 ? GOLD : WHITE, 1, { h: 0.4, rise: 0.8 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearCrown();
    this.clearHazards(true);
    this.rig.dispose();
  }
}
