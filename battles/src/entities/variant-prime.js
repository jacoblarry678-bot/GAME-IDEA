import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, sweep, blast, applyHit } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';
import { spawnWar } from './war-enemies.js';

const GOLD = 0xffd98a, WHITE = 0xf8f4ff, ORANGE = 0xff5a2a;
const WORLD_COLORS = [0xa060ff, 0xc8ccd8, 0xffb04a, 0x7aff6a, 0xffd23a, 0x38b6ff];

/**
 * Chapter 9 boss: VARIANT PRIME — the Colton from the timeline that won every
 * war it fought, and wants to win this one too. He leads the Variant army and
 * wears the REALITY ENGINE on his back: the machine that dragged the worlds
 * together. An original character for this non-canon continuity.
 *   I.   COMMAND. Three War Banners stand around the Collision Point; each one
 *        cuts the damage he takes. Break them. He calls squads of Variants.
 *   II.  SPLICE. Every few seconds the engine stitches one world's rules onto
 *        the arena (spore clouds, falling anvils, void tiles, a temple sun
 *        beam). Each splice OVERHEATS the engine: hit him from behind then for
 *        double damage.
 *   III. WAR. His whole army floods in — and so do your allies. He channels
 *        TOTAL CONVERGENCE: break the engine nodes around the arena before it
 *        lands. Every ally you brought means one node fewer.
 */
class BossPart extends Actor {
  constructor(game, boss, kind, pos, hp) {
    super(game, { team: 'enemy', name: kind === 'banner' ? 'War Banner' : 'Engine Node', hp, radius: 0.7, height: kind === 'banner' ? 4 : 2.2, poise: 9999 });
    this.isBossPart = true;
    this.boss = boss;
    this.kind = kind;
    this.faction = 'variant';
    this.pos.copy(pos);
    const root = new THREE.Group();
    const mats = [];
    const M = (o) => { const m = new THREE.MeshStandardMaterial(o); mats.push(m); return m; };
    if (kind === 'banner') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 6), M({ color: 0x2a2a30, metalness: 0.6, roughness: 0.4 }));
      pole.position.y = 2.2;
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), M({ color: 0x1a1a22, emissive: ORANGE, emissiveIntensity: 0.6, side: THREE.DoubleSide }));
      cloth.position.set(0.85, 3.1, 0);
      const mark = new THREE.Mesh(new THREE.CircleGeometry(0.45, 3), new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide }));
      mark.position.set(0.85, 3.1, 0.01); mark.rotation.z = Math.PI / 2;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.4, 6), M({ color: 0x2a2a30 }));
      base.position.y = 0.2;
      root.add(pole, cloth, mark, base);
      this.cloth = cloth;
      this.link = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 4, 1, true), new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.5, depthWrite: false }));
      game.scene.add(this.link);
    } else {
      this.col = WORLD_COLORS[boss.nodeN % 6];
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), M({ color: 0xffffff, emissive: this.col, emissiveIntensity: 1.6, flatShading: true }));
      core.position.y = 1.4;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.6, 6), M({ color: 0x24222a, metalness: 0.5 }));
      base.position.y = 0.3;
      root.add(core, base);
      this.core = core;
    }
    this.mats = mats;
    this.rig = { root, flash: (c = 0xffffff) => { for (const m of mats) if (m.emissive) { m.emissive.set(c); } setTimeout(() => this.restoreGlow(), 70); }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.syncRig();
  }
  restoreGlow() { if (this.kind === 'banner') this.cloth.material.emissive.set(ORANGE); else this.core.material.emissive.set(this.col); }
  react() {}
  receive(hit) {
    if (!this.alive || hit.attacker?.team !== 'hero' || this.boss.transitioning) return 'immune';
    return super.receive({ ...hit, dmg: hit.dmg });
  }
  die() {
    this.alive = false; this.removeMe = true;
    this.boss.partBroken(this);
  }
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.kind === 'banner') {
      this.cloth.rotation.y = Math.sin(g.time * 2 + this.id) * 0.25;
      const a = this.pos.clone().setY(this.pos.y + 3.6), b = this.boss.center;
      const mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
      this.link.position.copy(mid); this.link.scale.set(1, len, 1);
      this.link.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      this.link.material.opacity = 0.3 + 0.25 * Math.sin(g.time * 6 + this.id);
    } else {
      this.core.rotation.y += dt * 2.5;
      this.core.position.y = 1.4 + Math.sin(g.time * 3 + this.id) * 0.15;
    }
    this.syncRig();
  }
  dispose() { this.rig.dispose(); this.link?.removeFromParent(); this.link?.geometry.dispose(); this.link?.material.dispose(); for (const m of this.mats) m.dispose(); }
}

export class VariantPrime extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'Variant Prime', hp: 7200, radius: 0.6, height: 2.4, poise: 340 });
    this.isBoss = true;
    this.kind = 'prime';
    this.faction = 'variant';
    this.rig = new Rig(CHARACTER_LOOKS.variantPrime);
    game.scene.add(this.rig.root);
    this.rig.setGlow(2, GOLD);
    this.buildEngine();
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.66, 0.33];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(420, 8, -420);
    this.arenaR = opts.arenaR || 19;
    this.alliance = opts.alliance || 0;
    this.move = null;
    this.cd = 1.5;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.banners = [];
    this.nodes = [];
    this.nodeN = 0;
    this.squadCd = 10;
    this.spliceCd = 99;
    this.splice = null;
    this.overheatT = 0;
    this.convergeCd = 99;
    this.converge = null;
    this.lines = [];
  }

  buildEngine() {
    // the Reality Engine: a humming frame on his back with one light per world
    const e = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.32), new THREE.MeshStandardMaterial({ color: 0x24222a, metalness: 0.7, roughness: 0.3 }));
    e.add(frame);
    this.engineLights = WORLD_COLORS.map((c, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color: c }));
      m.position.set(-0.22 + (i % 3) * 0.22, 0.18 - Math.floor(i / 3) * 0.32, -0.18);
      e.add(m);
      return m;
    });
    this.vent = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x3a3440, emissive: GOLD, emissiveIntensity: 0.6 }));
    this.vent.position.set(0, 0.6, 0);
    e.add(this.vent);
    e.position.set(0, 1.45, -0.28);
    this.rig.root.add(e);
    this.engine = e;
  }

  get hpFrac() { return this.hp / this.maxHp; }
  get standing() { return this.banners.filter((b) => b.alive).length; }
  get subtitle() {
    if (this.converge) return `TOTAL CONVERGENCE — break ${this.nodes.filter((n) => n.alive).length} engine node${this.nodes.filter((n) => n.alive).length === 1 ? '' : 's'}`;
    if (this.overheatT > 0) return 'ENGINE OVERHEATED — hit him from behind for double damage';
    if (this.splice) return `SPLICING — ${this.splice.label}`;
    if (this.phase === 1 && this.standing) return `${this.standing} WAR BANNER${this.standing === 1 ? '' : 'S'} STANDING (−${Math.round((1 - this.dr) * 100)}% damage taken)`;
    return this.phase === 3 ? 'WAR — the alliance against the army' : this.phase === 2 ? 'SPLICE — the engine rewrites the arena' : 'COMMAND';
  }
  get dr() { return 1 / (1 + 0.35 * this.standing); }
  get dmgMul() { return this.phase === 3 ? 1.18 : this.phase === 2 ? 1.08 : 1; }

  // ---------------------------------------------------------------- parts
  plantBanners(n = 3) {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
      const p = new THREE.Vector3(this.arena.x + Math.cos(a) * 13, this.arena.y, this.arena.z + Math.sin(a) * 13);
      const b = new BossPart(g, this, 'banner', p, 260);
      this.banners.push(b); g.actors.push(b);
      g.fx.burst(p.clone().setY(p.y + 2), 20, ORANGE, { speed: 6, size: 0.35 });
    }
  }
  spawnNodes(n) {
    const g = this.game;
    this.nodes = [];
    for (let i = 0; i < n; i++) {
      this.nodeN++;
      const a = (i / n) * Math.PI * 2 + rand(-0.4, 0.4);
      const p = new THREE.Vector3(this.arena.x + Math.cos(a) * rand(10, 14), this.arena.y, this.arena.z + Math.sin(a) * rand(10, 14));
      const nd = new BossPart(g, this, 'node', p, 140);
      this.nodes.push(nd); g.actors.push(nd);
      g.fx.burst(p.clone().setY(p.y + 1.4), 18, WHITE, { speed: 5, size: 0.3, tri: true });
    }
  }
  partBroken(part) {
    const g = this.game;
    g.fx.burst(part.center, 34, part.kind === 'banner' ? ORANGE : WHITE, { speed: 9, size: 0.4, tri: true });
    g.audio.play('crumble', { at: part.pos, pitch: part.kind === 'banner' ? 0.8 : 1.6, vol: 0.6 });
    if (part.kind === 'banner') {
      g.profile.stat('bannersBroken');
      g.events.emit('bannerBroken');
      if (this.standing === 0 && this.alive) {
        g.popup('ALL BANNERS DOWN — he takes full damage', 'perfect');
        this.move = null; this.clearMarks(); this.setState('stunned'); this.stunT = 3;
      } else g.popup(`War Banner broken (${this.standing} left)`, 'perfect');
    } else {
      g.events.emit('nodeBroken');
      if (this.converge && this.nodes.every((n) => !n.alive)) this.interruptConverge();
    }
  }
  clearParts() {
    for (const p of [...this.banners, ...this.nodes]) if (p.alive) { p.alive = false; p.removeMe = true; }
    this.banners = []; this.nodes = [];
  }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.state === 'defeated') return 'immune';
    hit.dmg *= this.dr;
    // hits from behind land on the engine: double damage while it overheats
    if (this.overheatT > 0 && hit.attacker) {
      const to = new THREE.Vector3(hit.attacker.pos.x - this.pos.x, 0, hit.attacker.pos.z - this.pos.z).normalize();
      if (to.dot(this.forward) < -0.2) {
        hit.dmg *= 2;
        if (!this._backTip || g.time - this._backTip > 1.2) { this._backTip = g.time; g.popup('ENGINE HIT — DOUBLE DAMAGE', 'perfect'); }
        g.profile.stat('engineHits');
        g.events.emit('engineHit');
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
  react() {
    if (this.poise <= 0 && this.state !== 'stunned') {
      this.poise = this.maxPoise;
      this.move = null; this.clearMarks();
      this.setState('stunned'); this.stunT = 1.6;
      this.game.popup('VARIANT PRIME STAGGERS', 'perfect');
    }
  }
  parried() { this.move = null; this.clearMarks(); this.setState('stunned'); this.stunT = 1.2; }
  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null;
    this.clearHazards(true);
    this.clearParts();
    this.setState('defeated');
    g.onBossDefeated(this, hit);
  }
  clearHazards(all = false) {
    const g = this.game;
    g.hazards.clear(this);
    this.clearMarks();
    this.endConverge();
    this.splice = null;
    if (all) for (const a of g.actors) if (a.summonedBy === this && a.alive) { a.alive = false; a.removeMe = true; }
  }
  clearMarks() { for (const l of this.lines) { l.removeFromParent(); l.geometry.dispose(); l.material.dispose(); } this.lines = []; }

  // ---------------------------------------------------------------- phases (called by the game)
  startPhase1() { this.phase = 1; this.plantBanners(3); this.squadCd = 8; }
  startSplice() {
    this.phase = 2;
    for (const b of this.banners) if (b.alive) { b.alive = false; b.removeMe = true; }
    this.banners = [];
    this.spliceCd = 3;
    this.squadCd = 16;
    this.rig.setGlow(3, GOLD);
  }
  startWar(alliance = this.alliance) {
    const g = this.game;
    this.phase = 3;
    this.alliance = alliance;
    this.splice = null; this.overheatT = 0;
    this.convergeCd = 10;
    this.spliceCd = 14;
    this.squadCd = 12;
    this.rig.setGlow(4.5, WHITE);
    g.flash(0xffffff, 0.6);
    g.glitch(1.2);
  }

  // ---------------------------------------------------------------- squads
  callSquad() {
    const g = this.game;
    const live = g.actors.filter((a) => a.summonedBy === this && a.alive).length;
    if (live >= (this.phase === 3 ? 5 : 3)) return false;
    const list = this.phase === 3 ? ['warVariant', 'warVariant', 'splicer'] : this.phase === 2 ? ['warVariant', 'splicer'] : ['warVariant', 'warVariant'];
    for (const type of list) {
      const a = rand(0, Math.PI * 2), r = rand(8, this.arenaR - 3);
      const p = new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r);
      const e = spawnWar(g, type, p, { fromRift: true, faction: 'variant' });
      e.summonedBy = this;
    }
    g.talk([['prime', pick(['Squad, on him.', 'Flank. Like we drilled it.', 'Every one of these men is you. Every one of them won.', 'Reinforcements. I always have reinforcements.'])]]);
    return true;
  }

  // ---------------------------------------------------------------- splice (phase II and III)
  startSplice1() {
    const g = this.game;
    const kinds = ['spored', 'shorts', 'afterlife', 'temple'];
    let k = pick(kinds);
    if (k === this.lastSplice) k = pick(kinds);
    this.lastSplice = k;
    const label = { spored: 'the Spored Universe: spore clouds', shorts: 'the Animated Shorts: falling anvils', afterlife: 'the Gaming Afterlife: void tiles', temple: 'the Ancient Temple: a sun beam' }[k];
    this.splice = { kind: k, t: 0, label, step: 0 };
    this.move = null; this.clearMarks();
    g.popup(`SPLICE — ${label}`, 'warn');
    g.audio.play('glitch', { at: this.pos, pitch: 0.6, vol: 0.8 });
    g.glitch(0.5);
    for (const l of this.engineLights) l.scale.setScalar(1.8);
    if (!g._spliceBossTip) { g._spliceBossTip = true; g.ui.hint('SPLICE: the Reality Engine stitches another world onto the arena. Read the markers and dodge — then get BEHIND him while the engine overheats: hits on the engine do double damage.', 11); }
    g.events.emit('splice', k);
  }
  tickSplice(dt) {
    const g = this.game, S = this.splice, c = this.target?.pos || g.player.pos;
    S.t += dt;
    this.physicsDamp(dt, 10);
    this.rig.pose(P.power(g.time), 10);
    if (Math.random() < 0.4) g.fx.aura(this.pos, 0.9, WORLD_COLORS[Math.floor(rand(0, 6))], 1, { h: 3, rise: 1.5 });
    const D = (m) => m * this.dmgMul;
    if (S.kind === 'spored' && S.step === 0) {
      S.step = 1;
      for (let i = 0; i < 6; i++) {
        const a = rand(0, Math.PI * 2), r = i < 2 ? rand(0, 3) : rand(4, this.arenaR - 2);
        const base = i < 2 ? c : this.arena;
        const p = new THREE.Vector3(base.x + Math.cos(a) * r, this.arena.y, base.z + Math.sin(a) * r);
        if (!this.inArena(p, 1)) continue;
        g.hazards.burst({ pos: p, r: 3.2, delay: 1.2 + i * 0.15, color: 0x7aff6a, owner: this, spec: { dmg: D(16), knock: 4, poise: 30, type: 'energy' } });
      }
    } else if (S.kind === 'shorts') {
      // three anvils, one after another, on wherever you are
      if (S.step < 3 && S.t > S.step * 0.6) {
        S.step++;
        g.hazards.burst({ pos: c.clone(), r: 2.2, delay: 0.9, color: 0xffd23a, owner: this, pillar: true, spec: { dmg: D(24), knock: 8, poise: 60, type: 'heavy' } });
        g.audio.play('blip', { at: c, pitch: 0.6, vol: 0.5 });
      }
    } else if (S.kind === 'afterlife' && S.step === 0) {
      S.step = 1;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + rand(-0.2, 0.2), r = rand(5, this.arenaR - 2);
        const p = i === 0 ? c.clone() : new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r);
        g.hazards.burst({ pos: p, r: 2.6, delay: 1.4, color: 0x38b6ff, owner: this, spec: { dmg: D(20), knock: 3, launch: 7, poise: 40, type: 'energy' } });
      }
    } else if (S.kind === 'temple') {
      if (S.step === 0) {
        S.step = 1;
        S.angle = Math.atan2(c.x - this.pos.x, c.z - this.pos.z);
        this.markLine(S.angle, 24, 3, 0xffb04a);
        this.markLine(S.angle + Math.PI, 24, 3, 0xffb04a);
      }
      if (S.step === 1) for (const l of this.lines) l.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 14));
      if (S.step === 1 && S.t > 1.2) {
        S.step = 2;
        this.clearMarks();
        for (const a of [S.angle, S.angle + Math.PI]) {
          const from = this.center, dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
          const to = from.clone().addScaledVector(dir, 24);
          g.fx.beam(from, to, 2.6, 0xffb04a, 0.5);
          sweep(g, this, 'enemy', from.clone().setY(this.pos.y + 1), to.setY(this.pos.y + 1), 1.6, { dmg: D(26), knock: 11, poise: 70, type: 'energy' });
        }
        g.audio.play('beam', { at: this.pos, dur: 0.5 });
        g.shake(0.4, this.pos);
      }
    }
    if (S.t > 2.2) {
      this.splice = null;
      this.overheat();
    }
  }
  overheat() {
    const g = this.game;
    this.overheatT = 4.5;
    this.spliceCd = this.phase === 3 ? rand(14, 17) : rand(8.5, 10);
    this.cd = 1.2;
    for (const l of this.engineLights) l.scale.setScalar(1);
    g.popup('ENGINE OVERHEATED — get behind him', 'perfect');
    g.audio.play('dodge', { at: this.pos, pitch: 0.4, vol: 0.6 });
    g.events.emit('overheat');
  }

  // ---------------------------------------------------------------- total convergence (phase III)
  startConverge() {
    const g = this.game;
    this.move = null; this.clearMarks();
    this.vel.set(0, 0, 0);
    this.pos.set(this.arena.x, this.arena.y, this.arena.z + 5);
    const n = Math.max(1, 4 - Math.min(3, this.alliance));
    this.spawnNodes(n);
    const ring = new THREE.Mesh(new THREE.RingGeometry(this.arenaR - 0.6, this.arenaR, 48), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(this.arena).setY(this.arena.y + 0.1);
    g.scene.add(ring);
    this.converge = { t: 0, dur: 9, ring, n };
    this.convergeCd = rand(24, 28);
    g.talk([['prime', pick(['Six worlds. One reality. Mine.', 'Total Convergence. Hold on to something.', 'Everything, into one point. Now.'])]]);
    g.popup(`TOTAL CONVERGENCE — break ${n} engine node${n === 1 ? '' : 's'}`, 'warn');
    g.audio.play('charge', { at: this.pos, pitch: 0.45, vol: 0.9 });
    if (!g._convTip) { g._convTip = true; g.ui.hint(`TOTAL CONVERGENCE: he is pulling every world into one point. Break the glowing engine nodes around the arena before it lands. Each ally you brought means one node fewer (${n} now).`, 11); }
    g.events.emit('convergeStart', n);
  }
  endConverge() {
    if (!this.converge) return;
    this.converge.ring.removeFromParent(); this.converge.ring.geometry.dispose(); this.converge.ring.material.dispose();
    this.converge = null;
    for (const n of this.nodes) if (n.alive) { n.alive = false; n.removeMe = true; }
    this.nodes = [];
  }
  interruptConverge() {
    const g = this.game;
    this.endConverge();
    g.popup('CONVERGENCE BROKEN', 'perfect');
    g.flash(GOLD, 0.4);
    g.profile.stat('convergesBroken');
    g.events.emit('convergeInterrupt');
    this.setState('stunned'); this.stunT = 3;
    this.overheatT = 5;
  }
  landConverge() {
    const g = this.game;
    this.endConverge();
    g.flash(0xffffff, 0.9); g.glitch(1.6); g.shake(1.2, this.pos);
    g.audio.play('explosion', { at: this.pos, size: 1.6 });
    g.fx.ring(this.arena.clone().setY(this.arena.y + 0.2), WHITE, 1, this.arenaR * 2, 1);
    for (const h of g.actors) {
      if (!h.alive || h.team !== 'hero' || h.downed || h.koT > 0) continue;
      if (Math.hypot(h.pos.x - this.arena.x, h.pos.z - this.arena.z) > this.arenaR + 6) continue;
      const dir = new THREE.Vector3(h.pos.x - this.pos.x, 0, h.pos.z - this.pos.z);
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
      applyHit(g, this, h, { dmg: h.maxHp * (h.isAlly ? 0.3 : 0.4), knock: 14, poise: 200, type: 'heavy', unblockable: true, parryable: false }, dir.normalize());
    }
    g.events.emit('convergeLand');
  }
  tickConverge(dt) {
    const g = this.game, C = this.converge;
    C.t += dt;
    this.physicsDamp(dt, 10);
    this.rig.pose(P.power(g.time), 8);
    const k = C.t / C.dur;
    C.ring.scale.setScalar(1 - k * 0.98);
    C.ring.material.opacity = 0.3 + 0.5 * Math.abs(Math.sin(g.time * (4 + k * 16)));
    if (Math.random() < 0.5) g.fx.aura(this.pos, 1.2, WORLD_COLORS[Math.floor(rand(0, 6))], 2, { h: 3, rise: 2 });
    if (Math.random() < dt * 3) g.glitch(0.3 + k * 0.5);
    for (const n of this.nodes) if (n.alive && Math.random() < dt * 4) g.fx.beam(n.center, this.center, 0.08, WHITE, 0.2);
    if (C.t >= C.dur) this.landConverge();
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    this.engineLights.forEach((l, i) => { l.material.color.setHex(this.overheatT > 0 ? (Math.sin(g.time * 20 + i) > 0 ? 0xff3a1a : 0xffffff) : WORLD_COLORS[i]); });
    this.vent.material.emissive.setHex(this.overheatT > 0 ? 0xff3a1a : GOLD);
    if (this.overheatT > 0) { this.overheatT -= dt; if (Math.random() < 0.5) g.fx.aura(this.engine.getWorldPosition(new THREE.Vector3()), 0.3, 0xff6a3a, 1, { h: 0.6, rise: 2 }); }
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (this.stunT <= 0) { this.setState('idle'); this.cd = 0.5; }
      this.physics(dt);
      return this.finish(dt);
    }
    if (this.converge) { this.tickConverge(dt); this.physics(dt); return this.finish(dt); }
    if (this.splice) { this.tickSplice(dt); this.physics(dt); return this.finish(dt); }
    const pl = g.player, c = g.companion;
    // he fights whoever is closest on the hero side (allies included), but mostly Colton
    const heroes = g.actors.filter((a) => a.alive && a.team === 'hero' && !a.untargetable && !a.downed && this.inArena(a.pos, 6));
    this.target = g.assists?.decoyFor(this.pos, 40) || (pl.alive && (Math.random() < 0.7 || heroes.length < 2) ? pl : heroes.reduce((a, b) => (!a || b.pos.distanceTo(this.pos) < a.pos.distanceTo(this.pos) ? b : a), null)) || (c?.alive ? c : null);
    this.cd -= dt;
    this.squadCd -= dt;
    if (this.phase >= 2) this.spliceCd -= dt;
    if (this.phase === 3) this.convergeCd -= dt;
    if (!this.move) {
      if (this.phase === 3 && this.convergeCd <= 0) { this.startConverge(); this.physics(dt); return this.finish(dt); }
      if (this.phase >= 2 && this.spliceCd <= 0) { this.startSplice1(); this.physics(dt); return this.finish(dt); }
      if (this.squadCd <= 0) { this.squadCd = this.phase === 3 ? rand(16, 20) : rand(15, 19); this.move = { name: 'squad', t: 0, step: 0, hit: new Set() }; }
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
    this.faceTowards(t.pos.x, t.pos.z, damp(this.overheatT > 0 ? 3 : 7, dt));
    const sp = (this.phase === 3 ? 6.4 : 5.6) * (this.overheatT > 0 ? 0.55 : 1);
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    if (d > 5.5) want.copy(toT).multiplyScalar(sp);
    else if (d < 2.4) want.copy(toT).multiplyScalar(-sp * 0.5);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
    if (Math.random() < dt * 0.5) this.strafe *= -1;
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > this.arenaR - 2) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(6, dt);
    this.vel.z += (want.z - this.vel.z) * damp(6, dt);
    const s = Math.hypot(this.vel.x, this.vel.z);
    if (s > 0.6) { this.runPh += dt * (3 + s * 0.7); this.rig.pose(P.run(this.runPh, Math.min(1, s / 7), 0.2), 12); } else this.rig.pose(P.idle(g.time), 8);
    if (this.cd <= 0 && this.overheatT <= 0) this.chooseMove(d);
    else if (this.cd <= 0 && d < 3) this.chooseMove(d);
  }

  chooseMove(d) {
    const opts = ['volley', 'charge', 'pulse'];
    if (d < 3.6) opts.push('combo', 'combo', 'combo');
    if (this.phase >= 2) opts.push('charge');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set() };
  }
  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.phase === 3 ? 0.7 : this.phase === 2 ? 0.9 : 1.1;
    this.cd = rand(base, base + 0.6) * rec;
    this.rig.setGlow(this.phase === 3 ? 4.5 : this.phase === 2 ? 3 : 2, this.phase === 3 ? WHITE : GOLD);
  }
  windup(dt, dur, col = GOLD) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(9, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(2 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.4) this.game.fx.aura(this.pos, 0.7, col, 1, { h: this.height });
    return m.t / dur;
  }
  markLine(angle, len, width, col = GOLD) {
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
      case 'combo': {
        // three-hit commander's combo: jab, cross, engine-boosted slam
        if (m.step === 0) { this.windup(dt, 0.3); this.rig.pose(sampleAnim(ANIMS.jab, Math.min(1, m.t / 0.3) * 0.3), 18); if (m.t > 0.3) { m.step = 1; m.t = 0; } break; }
        const anim = m.step === 1 ? ANIMS.jab : m.step === 2 ? ANIMS.cross : ANIMS.slam;
        this.rig.pose(sampleAnim(anim, Math.min(1, m.t / 0.42)), 20);
        if (m.t > 0.12 && !m.hit.has('s' + m.step)) {
          m.hit.add('s' + m.step);
          const f = this.forward; this.vel.x = f.x * 6; this.vel.z = f.z * 6;
          if (m.step < 3) {
            melee(g, this, { range: 2.6, arc: 2.2, dmg: 17 * this.dmgMul, knock: 3, poise: 35, type: 'light' }, new Set());
            g.fx.slash(this.center.addScaledVector(f, 0.6), this.yaw, GOLD, 1, 1);
            g.audio.play('swing', { at: this.pos, pitch: 1.05 });
          } else {
            const c = this.pos.clone().addScaledVector(f, 1.6);
            blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), 3.4, { dmg: 26 * this.dmgMul, knock: 11, launch: 5, poise: 70, type: 'heavy' });
            g.fx.ring(c.clone().setY(this.pos.y + 0.12), GOLD, 0.5, 4.4, 0.45);
            g.audio.play('heavyHit', { at: c, pitch: 0.7 });
            g.shake(0.35, c);
          }
        }
        if (m.t > 0.45) { if (m.step < 3) { m.step++; m.t = 0; } else this.endMove(1.1); }
        break;
      }
      case 'charge': {
        // a marked dash across the arena
        if (m.step === 0) {
          if (!this.lines.length) { m.angle = t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw; this.markLine(m.angle, 16, 2.2, ORANGE); g.audio.play('roar', { at: this.pos, pitch: 1.3, vol: 0.5 }); }
          this.yaw = m.angle;
          this.windup(dt, 0.75, ORANGE);
          this.rig.pose(P.charge(g.time), 14);
          for (const l of this.lines) l.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 14));
          if (m.t > 0.75) { this.clearMarks(); m.step = 1; m.t = 0; }
          break;
        }
        const dir = new THREE.Vector3(Math.sin(m.angle), 0, Math.cos(m.angle));
        this.vel.x = dir.x * 22; this.vel.z = dir.z * 22;
        this.runPh += dt * 18;
        this.rig.pose(P.run(this.runPh, 1.3, 0.45), 20);
        melee(g, this, { range: 2, arc: 2.4, dmg: 24 * this.dmgMul, knock: 12, poise: 60, type: 'heavy' }, m.hit);
        if (Math.random() < 0.5) g.fx.aura(this.pos, 0.6, ORANGE, 1, { h: 2, rise: 0.5 });
        if (m.t > 0.72 || !this.inArena(this.pos, -1)) { this.vel.multiplyScalar(0.2); this.endMove(1.2); }
        break;
      }
      case 'pulse': {
        // the engine vents: a ring around him — get out, or jump it
        if (m.t < 0.8) {
          if (!m.ring) m.ring = g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), 0xff3a4a, 5, 5 * 0.9, 0.8, null, 0.9);
          this.windup(dt, 0.8, ORANGE); this.rig.pose(P.power(g.time), 12); break;
        }
        if (!m.cast) {
          m.cast = true;
          blast(g, this, 'enemy', this.center, 5, { dmg: 22 * this.dmgMul, knock: 12, launch: 4, poise: 80, type: 'energy', unblockable: true, parryable: false });
          g.fx.ring(this.pos.clone().setY(this.pos.y + 0.15), ORANGE, 0.5, 10, 0.5);
          g.fx.burst(this.center, 40, ORANGE, { speed: 10, size: 0.4 });
          g.audio.play('explosion', { at: this.pos, size: 0.6 });
          g.shake(0.4, this.pos);
          if (this.phase >= 2) g.hazards.wave({ pos: this.pos.clone(), speed: 11, max: 15, color: GOLD, owner: this, dmg: 16 * this.dmgMul });
        }
        this.rig.pose(P.victory(g.time), 8);
        if (m.t > 1.3) this.endMove();
        break;
      }
      case 'volley': {
        if (m.t < 0.5) { this.windup(dt, 0.5); this.rig.pose(P.cast(), 12); break; }
        if (!m.cast && t) {
          m.cast = true;
          const n = this.phase === 3 ? 6 : this.phase === 2 ? 5 : 4;
          const from = this.center.add(new THREE.Vector3(0, 0.4, 0));
          const base = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.17;
            const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
            dir.y = (t.center.y - from.y) / Math.max(4, Math.hypot(t.pos.x - from.x, t.pos.z - from.z));
            g.projectiles.spawn({ pos: from.clone().addScaledVector(dir, 0.8), vel: dir.normalize().multiplyScalar(22), team: 'enemy', owner: this, dmg: 11 * this.dmgMul, radius: 0.45, size: 0.5, life: 2.4, color: WORLD_COLORS[i % 6], knock: 4 });
          }
          g.audio.play('bolt', { at: this.pos, pitch: 1.1 });
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.6), 10);
        if (m.t > 1) this.endMove();
        break;
      }
      case 'squad': {
        if (m.t < 0.7) { this.windup(dt, 0.7, ORANGE); this.rig.pose(P.victory(g.time), 12); break; }
        if (!m.cast) { m.cast = true; this.callSquad(); }
        if (m.t > 1.2) this.endMove();
        break;
      }
      default: this.endMove();
    }
  }

  finish(dt) {
    const g = this.game;
    if (this.alive && Math.random() < 0.12) g.fx.aura(this.pos.clone().setY(this.pos.y + this.height), 0.5, this.phase === 3 ? WHITE : GOLD, 1, { h: 0.4, rise: 0.8 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearParts();
    this.clearHazards(true);
    this.rig.dispose();
  }
}
