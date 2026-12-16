import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';

const GOLD = 0xffc040, SAND = 0xc8a868, DUST = 0xd8b070, RED = 0xff7a3a;

/**
 * THE STORM SAND KING — Chapter 4 boss: ruler of the Deleted Desert, where
 * every erased world ends up as sand (original non-canon design). Three phases:
 *   I.   The Court: blade combos, telegraphed spear lines of sand spikes,
 *        quicksand pools that slow you, Sand Soldier summons, and a burrow: he
 *        dives and travels under the sand as a mound. A heavy hit on the mound
 *        drags him out stunned; otherwise he erupts under you.
 *   II.  The Storm: a sandstorm fills the arena. Outside the drifting Eye of
 *        the storm you take damage over time, and he takes only a quarter
 *        damage while he stands in the storm. His telegraphed storm dash ends
 *        inside the Eye, where he is left exposed. Tornadoes wander the arena.
 *   III. The Hourglass: he grows. The hourglass over the arena turns: every
 *        cycle ends in SANDFALL, which hits everyone not under a rendered
 *        shelter (or inside Boadie's Ward) for 40% of their health. After each
 *        Sandfall he is exhausted for a few seconds and takes extra damage.
 */
export class SandKing extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'The Storm Sand King', hp: 3800, radius: 0.8, height: 2.9, poise: 360 });
    this.isBoss = true;
    this.kind = 'sandking';
    this.rig = new Rig(CHARACTER_LOOKS.sandKing);
    game.scene.add(this.rig.root);
    this.rig.setGlow(1.6, GOLD);
    this.baseScale = this.rig.scale;
    // a blade of packed sand in his right hand
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.22), new THREE.MeshStandardMaterial({ color: 0xd8b878, emissive: GOLD, emissiveIntensity: 0.5, roughness: 0.4, metalness: 0.3 }));
    blade.geometry.translate(0, -0.75, 0);
    blade.rotation.x = -0.25;
    this.rig.handR.add(blade);
    this.blade = blade;
    this.phase = opts.phase || 1;
    this.phaseThresholds = [0.66, 0.33];
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(-420, 12, -58);
    this.arenaR = opts.arenaR || 24;
    this.armor = 999;
    this.move = null;
    this.cd = 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.transitioning = false;
    this.pools = [];
    this.spikes = [];
    this.tornadoes = [];
    this.eye = null;
    this.exposedT = 0;
    this.burrowed = false;
    this.sandfallT = null;
    this.deadT = 0;
    // the mound he leaves when he burrows
    this.mound = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: SAND, roughness: 1, emissive: GOLD, emissiveIntensity: 0.12 }));
    this.mound.scale.set(1, 0.6, 1.3);
    this.mound.visible = false;
    game.scene.add(this.mound);
    // the Eye of the storm marker (phase II)
    this.eyeMesh = new THREE.Mesh(new THREE.RingGeometry(6.6, 7, 64), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    this.eyeMesh.rotation.x = -Math.PI / 2;
    this.eyeMesh.visible = false;
    game.scene.add(this.eyeMesh);
  }

  get hpFrac() { return this.hp / this.maxHp; }
  get shielded() { return false; }
  get subtitle() {
    if (this.phase === 2) return this.exposedT > 0 ? 'THE STORM — EXPOSED IN THE EYE' : 'THE STORM — stay in the Eye; he is shielded by the sand';
    if (this.phase === 3) {
      if (this.exposedT > 0) return 'THE HOURGLASS — EXHAUSTED';
      return this.sandfallT != null ? `THE HOURGLASS — SANDFALL IN ${Math.max(0, Math.ceil(this.sandfallT))}s` : 'THE HOURGLASS';
    }
    return this.burrowed ? 'THE COURT — he is under the sand: a heavy hit drags him out' : 'THE COURT';
  }
  get inStorm() { return this.phase === 2 && this.eye && Math.hypot(this.pos.x - this.eye.pos.x, this.pos.z - this.eye.pos.z) > this.eye.r; }
  get dmgMul() { return this.phase === 3 ? 1.15 : 1; }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.transitioning || this.state === 'defeated') return 'immune';
    if (this.burrowed) {
      if (hit.type === 'heavy') { this.unburrow(true); return 'hit'; }
      hit.dmg *= 0.3;
    }
    if (this.inStorm && this.exposedT <= 0) {
      hit.dmg *= 0.25;
      if (hit.attacker === g.player && (!g._kingTip || g.time - g._kingTip > 6)) { g._kingTip = g.time; g.popup('The storm shields him — fight him inside the Eye', 'warn'); }
    }
    if (this.exposedT > 0) hit.dmg *= 1.5;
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
    if (this.poise <= 0 && this.state !== 'stunned') this.stagger(2.2);
  }

  stagger(t, msg = 'THE SAND KING STAGGERS') {
    this.clearMarks();
    this.move = null;
    this.setState('stunned');
    this.stunT = t;
    this.poise = this.maxPoise;
    this.game.popup(msg, 'perfect');
    this.game.audio.play('roar', { at: this.pos, pitch: 0.7, vol: 0.5 });
  }

  parried() { this.move = null; this.setState('stunned'); this.stunT = 0.9; this.poise -= 60; }

  die(hit) {
    const g = this.game;
    this.alive = false;
    this.move = null;
    if (this.burrowed) this.unburrow(false);
    this.clearHazards(true);
    this.setState('defeated');
    g.onBossDefeated(this, hit);
  }

  clearHazards(all = false) {
    const g = this.game;
    if (this.burrowed) this.unburrow(false);
    g.hazards.clear(this);
    this.clearMarks();
    if (all) { this.clearPools(); this.clearTornadoes(); this.clearSpikes(); }
  }
  clearMarks() { if (this.move?.lines) { for (const l of this.move.lines) { l.removeFromParent(); l.geometry.dispose(); l.material.dispose(); } this.move.lines = null; } }

  // ---------------------------------------------------------------- phase helpers (called by the game)
  startStorm() {
    const g = this.game;
    this.phase = 2;
    this.eye = { pos: this.arena.clone(), r: 7, vel: new THREE.Vector3(1, 0, 0.4).normalize().multiplyScalar(1.6), turnT: 4 };
    this.eyeMesh.visible = true;
    g.forgotten?.setStorm(1);
    this.spawnTornadoes(2);
  }
  startHourglass() {
    const g = this.game;
    this.phase = 3;
    this.eye = null;
    this.eyeMesh.visible = false;
    this.clearTornadoes();
    g.forgotten?.setStorm(0.25);
    this.grow(1.3);
    this.sandfallT = 18;
    this.announcedSandfall = false;
  }
  grow(k) {
    this.rig.scale = this.baseScale * k;
    this.rig.root.scale.setScalar(this.rig.scale);
    this.height = 2.9 * k;
    this.radius = 0.8 * k;
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    this.tickPools(dt);
    this.tickSpikes(dt);
    if (this.phase === 2) this.tickStorm(dt);
    this.tickTornadoes(dt);
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); this.physics(dt); if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6); return this.finish(dt); }
    if (this.phase === 3) this.tickSandfall(dt);
    if (this.exposedT > 0) {
      this.exposedT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 6);
      if (Math.random() < dt * 10) g.fx.aura(this.pos, 0.8, 0xffffff, 1, { h: this.height, rise: 2 });
      if (this.exposedT <= 0) { this.cd = 0.6; this.setState('idle'); }
      this.physics(dt);
      return this.finish(dt);
    }
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (Math.random() < 0.3) g.fx.aura(this.pos, 0.6, 0xffffff, 1, { h: this.height });
      if (this.stunT <= 0) { this.setState('idle'); this.cd = 0.6; }
      this.physics(dt);
      return this.finish(dt);
    }
    const pl = g.player, c = g.companion;
    this.target = g.assists?.decoyFor(this.pos, 40) || (pl.alive ? pl : c?.alive ? c : null);
    this.cd -= dt;
    if (this.move) this.tickMove(dt);
    else this.think(dt);
    if (!this.burrowed) this.physics(dt);
    this.finish(dt);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  think(dt) {
    const g = this.game, t = this.target;
    if (!t) { this.rig.pose(P.idle(g.time), 6); this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(6, dt));
    const sp = this.phase === 3 ? 6.4 : 5.6;
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    if (this.phase === 2 && this.eye) {
      // he prowls the storm around the Eye's edge
      const fromEye = new THREE.Vector3(this.pos.x - this.eye.pos.x, 0, this.pos.z - this.eye.pos.z);
      const de = fromEye.length() || 1;
      fromEye.divideScalar(de);
      want.set(fromEye.z, 0, -fromEye.x).multiplyScalar(this.strafe * sp * 0.6);
      want.addScaledVector(fromEye, (this.eye.r + 4.5 - de) * 1.5);
    } else if (d > 6) want.copy(toT).multiplyScalar(sp);
    else if (d < 2.6) want.copy(toT).multiplyScalar(-sp * 0.5);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
    if (Math.random() < dt * 0.4) this.strafe *= -1;
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > this.arenaR - 2) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(6, dt);
    this.vel.z += (want.z - this.vel.z) * damp(6, dt);
    const s = Math.hypot(this.vel.x, this.vel.z);
    if (s > 0.6) { this.runPh += dt * (3 + s * 0.7); this.rig.pose(P.run(this.runPh, Math.min(1, s / 7), 0.12), 14); } else this.rig.pose(P.idle(g.time), 8);
    if (this.cd <= 0) this.chooseMove(d);
  }

  chooseMove(d) {
    const g = this.game;
    const opts = ['spears', 'spears'];
    if (d < 6) opts.push('combo', 'combo');
    if (this.pools.length < 4) opts.push('quicksand');
    if (this.phase !== 2) opts.push('burrow');
    const soldiers = g.actors.filter((a) => a.alive && a.type === 'sandsoldier').length;
    if (soldiers < (this.phase === 3 ? 3 : 2) && (!this.lastSummon || g.time - this.lastSummon > 18)) opts.push('summon');
    if (this.phase === 2) { opts.push('stormDash', 'stormDash'); if (this.tornadoes.length < 3) opts.push('tornado'); }
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.lastMove = m;
    this.move = { name: m, t: 0, step: 0, hit: new Set() };
  }

  endMove(rec = 1) {
    this.clearMarks();
    this.move = null;
    const base = this.phase === 3 ? 0.7 : this.phase === 2 ? 0.9 : 1.05;
    this.cd = rand(base, base + 0.6) * rec;
    this.rig.setGlow(1.6, GOLD);
  }

  windup(dt, dur, col = GOLD) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(8, dt));
    this.physicsDamp(dt, 10);
    this.rig.setGlow(1.6 + Math.min(1, m.t / dur) * 3, col);
    if (Math.random() < 0.5) this.game.fx.aura(this.pos, 0.8, col, 1, { h: this.height });
    return m.t / dur;
  }

  strike(dt, o) {
    const m = this.move, g = this.game;
    if (m.t < o.wind) { this.windup(dt, o.wind); this.rig.pose(sampleAnim(ANIMS[o.anim], (m.t / o.wind) * 0.35), 18); return false; }
    const k = (m.t - o.wind) / o.act;
    this.rig.pose(sampleAnim(ANIMS[o.anim], Math.min(1, 0.35 + k * 0.65)), 26);
    if (!m.swung) {
      m.swung = true;
      const f = this.forward, t = this.target;
      const dist = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : 0;
      if (dist > 2.6) { this.vel.x = f.x * (o.lunge || 9); this.vel.z = f.z * (o.lunge || 9); }
      g.audio.play('swing', { at: this.pos, pitch: 0.7 });
      g.fx.slash(this.center.addScaledVector(f, 1), this.yaw, GOLD, (o.size || 1.5) * (this.rig.scale / this.baseScale), o.tilt || 0);
      if (o.aoe) {
        const c = this.pos.clone().addScaledVector(f, 2);
        blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), o.aoe, { dmg: o.dmg * this.dmgMul, knock: 11, launch: 5, poise: 70, type: 'heavy', unblockable: true, parryable: false });
        g.fx.ring(c.clone().setY(this.pos.y + 0.12), GOLD, 0.5, o.aoe * 1.4, 0.45);
        g.fx.dust(c, 1.4, SAND);
        g.audio.play('heavyHit', { at: c, pitch: 0.55 });
        g.shake(0.4, c);
      }
    }
    if (k < 0.6 && !o.aoe) melee(g, this, { range: (o.range || 3) * (this.rig.scale / this.baseScale), arc: o.arc || 2.4, dmg: o.dmg * this.dmgMul, knock: o.knock || 6, poise: o.dmg * 2, type: o.type || 'light' }, m.hit);
    else this.physicsDamp(dt, 10);
    return k >= 1;
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    switch (m.name) {
      case 'combo': {
        const seq = [['heavySwing', 18, 0.5, 0, 0.2], ['heavySwing', 20, 0.22, 0, -0.5], ['smash', 28, 0.45, 3.6, 0]];
        const i = m.step;
        if (i >= seq.length) { this.physicsDamp(dt, 10); if (m.t > 0.45) this.endMove(); break; }
        const [anim, dmg, wind, aoe, tilt] = seq[i];
        if (this.strike(dt, { anim, wind, act: 0.3, dmg, aoe, tilt, knock: i === 1 ? 9 : 4, type: i === 1 ? 'heavy' : 'light', lunge: 9 })) { m.step++; m.t = 0; m.swung = false; m.hit.clear(); }
        break;
      }
      case 'spears': {
        // three (five in the last phase) lines of sand spikes fan out toward the target
        if (m.step === 0) {
          if (!m.lines) {
            const base = t ? Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : this.yaw;
            const n = this.phase === 3 ? 5 : 3;
            m.angles = Array.from({ length: n }, (_, k) => base + (k - (n - 1) / 2) * 0.32);
            m.lines = m.angles.map((a) => {
              const geo = new THREE.BoxGeometry(0.9, 0.04, 22); geo.translate(0, 0, 11);
              const l = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.5, depthWrite: false }));
              l.position.set(this.pos.x, this.pos.y + 0.08, this.pos.z);
              l.rotation.y = a;
              g.scene.add(l);
              return l;
            });
            g.audio.play('rumble', { at: this.pos, vol: 0.5 });
          }
          this.windup(dt, 0.9, RED);
          this.rig.pose(P.cast(), 14);
          for (const l of m.lines) l.material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 14));
          if (m.t > 0.9) {
            this.clearMarks();
            m.step = 1;
            for (const a of m.angles) {
              const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
              const from = this.pos.clone().setY(this.pos.y + 0.6), to = from.clone().addScaledVector(dir, 22);
              sweep(g, this, 'enemy', from, to, 0.9, { dmg: 22 * this.dmgMul, knock: 4, launch: 6, poise: 50, type: 'heavy', unblockable: true, parryable: false }, m.hit);
              for (let s = 1.5; s < 22; s += 1.4) this.addSpike(this.pos.clone().addScaledVector(dir, s), s * 0.012);
            }
            g.audio.play('crumble', { at: this.pos, pitch: 0.8 });
            g.shake(0.3, this.pos);
          }
          break;
        }
        this.rig.pose(P.cast(), 10);
        if (m.t > 1.5) this.endMove();
        break;
      }
      case 'quicksand': {
        if (m.t < 0.6) { this.windup(dt, 0.6); this.rig.pose(P.cast(), 14); break; }
        if (!m.cast) {
          m.cast = true;
          const c = (t || this).pos;
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 + Math.random(), r = i === 0 ? 0 : rand(4, 7);
            this.addPool(new THREE.Vector3(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r), 3.2, 14);
          }
          g.audio.play('crumble', { at: c, pitch: 0.6, vol: 0.6 });
        }
        if (m.t > 1.1) this.endMove();
        break;
      }
      case 'summon': {
        if (m.t < 0.8) { this.windup(dt, 0.8); this.rig.pose(P.power(g.time), 12); break; }
        if (!m.cast) {
          m.cast = true;
          this.lastSummon = g.time;
          for (let i = 0; i < 2; i++) {
            const a = Math.random() * Math.PI * 2;
            const p = this.arena.clone().add(new THREE.Vector3(Math.cos(a) * rand(8, 16), 0, Math.sin(a) * rand(8, 16)));
            const e = g.spawnEnemy('sandsoldier', p, { fromRift: true });
            e.burrowCd = rand(4, 7);
            g.fx.dust(p, 1.2, SAND);
          }
          g.audio.play('roar', { at: this.pos, pitch: 0.6, vol: 0.6 });
          g.popup('The King summons his guard', 'warn');
        }
        if (m.t > 1.3) this.endMove();
        break;
      }
      case 'burrow': {
        if (m.step === 0) {
          this.windup(dt, 0.7);
          this.rig.pose(P.land(), 10);
          if (m.t > 0.7) { m.step = 1; m.t = 0; this.burrow(); }
          break;
        }
        if (m.step === 1) {
          // the mound chases the target; a heavy hit on it drags him out (see receive)
          const tt = t || g.player;
          const to = new THREE.Vector3(tt.pos.x - this.pos.x, 0, tt.pos.z - this.pos.z);
          const d = to.length();
          if (d > 0.4) {
            to.normalize();
            const nx = this.pos.x + to.x * 7.5 * dt, nz = this.pos.z + to.z * 7.5 * dt;
            const gy = g.col.groundHeight(nx, nz, this.pos.y + 0.6, 0.4);
            if (Math.abs(gy - this.pos.y) < 0.7 && Math.hypot(nx - this.arena.x, nz - this.arena.z) < this.arenaR) { this.pos.x = nx; this.pos.z = nz; this.pos.y = gy; }
          }
          if (Math.random() < dt * 16) g.fx.dust(this.pos, 0.6, SAND);
          if (m.t > 3.4 || d < 1.4) {
            m.step = 2; m.t = 0;
            m.at = this.pos.clone();
            g.hazards.burst({ pos: m.at, r: 4, delay: 0.7, color: GOLD, owner: this, spec: { dmg: 30 * this.dmgMul, knock: 9, launch: 9, poise: 80, type: 'heavy' } });
          }
          break;
        }
        if (m.t > 0.7) { this.unburrow(false); this.vel.y = 10; this.grounded = false; this.endMove(0.8); }
        break;
      }
      case 'stormDash': {
        // telegraphed charge straight through the Eye; he comes out exposed inside it
        if (m.step === 0) {
          if (!m.lines) {
            const aim = this.eye ? this.eye.pos.clone() : (t || this).pos.clone();
            const dir = new THREE.Vector3(aim.x - this.pos.x, 0, aim.z - this.pos.z).normalize();
            m.dir = dir;
            m.len = Math.hypot(aim.x - this.pos.x, aim.z - this.pos.z) + 1;
            const geo = new THREE.BoxGeometry(2.2, 0.04, m.len); geo.translate(0, 0, m.len / 2);
            const l = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.5, depthWrite: false }));
            l.position.set(this.pos.x, this.pos.y + 0.08, this.pos.z);
            l.rotation.y = Math.atan2(dir.x, dir.z);
            g.scene.add(l);
            m.lines = [l];
            g.audio.play('charge', { at: this.pos, pitch: 0.6, vol: 0.6 });
          }
          this.yaw += (Math.atan2(m.dir.x, m.dir.z) - this.yaw) * damp(10, dt);
          this.physicsDamp(dt, 10);
          this.rig.pose(P.charge(g.time), 16);
          m.lines[0].material.opacity = 0.25 + 0.4 * Math.abs(Math.sin(g.time * 16));
          if (m.t > 0.85) { this.clearMarks(); m.step = 1; m.t = 0; m.from = this.pos.clone(); g.audio.play('dodge', { at: this.pos, pitch: 0.5 }); }
          break;
        }
        if (m.step === 1) {
          this.vel.x = m.dir.x * 24; this.vel.z = m.dir.z * 24;
          this.runPh += dt * 18;
          this.rig.pose(P.dash(), 20);
          melee(g, this, { range: 2.2, arc: 2.6, dmg: 26 * this.dmgMul, knock: 12, launch: 5, poise: 80, type: 'heavy', unblockable: true, parryable: false }, m.hit);
          if (Math.random() < 0.8) g.fx.dust(this.pos, 0.7, SAND);
          if (this.pos.distanceTo(m.from) >= m.len || m.t > 1.2) {
            this.vel.set(0, 0, 0);
            this.endMove(1.2);
            this.exposedT = 2.6;
            this.setState('stunned'); this.stunT = 0;
            g.popup('THE KING IS EXPOSED IN THE EYE', 'perfect');
            g.events.emit('kingExposed');
          }
        }
        break;
      }
      case 'tornado': {
        if (m.t < 0.7) { this.windup(dt, 0.7); this.rig.pose(P.power(g.time), 12); break; }
        if (!m.cast) { m.cast = true; this.spawnTornadoes(1); g.audio.play('roar', { at: this.pos, pitch: 0.9, vol: 0.4 }); }
        if (m.t > 1.1) this.endMove();
        break;
      }
      default: this.endMove();
    }
  }

  // ---------------------------------------------------------------- burrow
  burrow() {
    const g = this.game;
    this.burrowed = true;
    this.rig.root.visible = false;
    this.mound.visible = true;
    g.fx.dust(this.pos, 1.4, SAND);
    g.audio.play('crumble', { at: this.pos, pitch: 0.6 });
    if (!g._burrowTip) { g._burrowTip = true; g.popup('He is under the sand — a heavy hit (K) on the mound drags him out', 'warn'); }
  }
  unburrow(forced) {
    const g = this.game;
    if (!this.burrowed) return;
    this.burrowed = false;
    this.rig.root.visible = true;
    this.mound.visible = false;
    g.hazards.clear(this);
    g.fx.dust(this.pos, 1.6, SAND);
    g.fx.burst(this.center, 30, GOLD, { speed: 8, size: 0.4 });
    if (forced) {
      this.move = null;
      this.vel.set(0, 6, 0); this.grounded = false;
      this.stagger(3, 'DRAGGED OUT OF THE SAND — HE IS STUNNED');
      g.events.emit('kingUnearthed');
    }
  }

  // ---------------------------------------------------------------- quicksand + spikes
  addPool(p, r = 3, life = 12) {
    const g = this.game;
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: 0x8a6a3a, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    const y = g.col.groundHeight(p.x, p.z, p.y + 1, 0.3);
    m.position.set(p.x, y + 0.06, p.z);
    g.scene.add(m);
    const swirl = new THREE.Mesh(new THREE.RingGeometry(r * 0.3, r * 0.9, 5, 1), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
    swirl.rotation.x = -Math.PI / 2;
    swirl.position.set(p.x, y + 0.08, p.z);
    g.scene.add(swirl);
    this.pools.push({ m, swirl, pos: new THREE.Vector3(p.x, y, p.z), r, t: life });
  }
  clearPools() { for (const p of this.pools) { for (const x of [p.m, p.swirl]) { x.removeFromParent(); x.geometry.dispose(); x.material.dispose(); } } this.pools = []; }
  tickPools(dt) {
    const g = this.game;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.t -= dt;
      p.swirl.rotation.z += dt * 1.5;
      p.m.material.opacity = Math.min(0.7, p.t);
      for (const h of [g.player, g.companion]) {
        if (!h?.alive || Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z) > p.r || Math.abs(h.pos.y - p.pos.y) > 0.8) continue;
        h.slowT = 0.15;
        if (h === g.player) {
          p.tick = (p.tick || 0) - dt;
          if (p.tick <= 0) { p.tick = 0.5; h.hp = Math.max(1, h.hp - Math.round(4 * g.settings.diff.dmgTaken)); if (!g._sandTip) { g._sandTip = true; g.popup('Quicksand — it slows you down. Get out!', 'warn'); } }
        }
      }
      if (p.t <= 0) { for (const x of [p.m, p.swirl]) { x.removeFromParent(); x.geometry.dispose(); x.material.dispose(); } this.pools.splice(i, 1); }
    }
  }
  addSpike(p, delay = 0) {
    const g = this.game;
    const y = g.col.groundHeight(p.x, p.z, p.y + 1, 0.3);
    if (Math.abs(y - this.pos.y) > 1.5) return;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.4, 2.2, 5), new THREE.MeshStandardMaterial({ color: 0xd8b070, roughness: 0.9, flatShading: true }));
    m.position.set(p.x + rand(-0.2, 0.2), y, p.z + rand(-0.2, 0.2));
    m.scale.set(1, 0.01, 1);
    g.scene.add(m);
    this.spikes.push({ m, t: -delay, y });
  }
  tickSpikes(dt) {
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      s.t += dt;
      const k = s.t < 0 ? 0 : s.t < 0.1 ? s.t / 0.1 : Math.max(0, 1 - (s.t - 0.5) / 0.5);
      s.m.scale.set(1, Math.max(0.01, k), 1);
      s.m.position.y = s.y + 1.1 * k;
      if (s.t > 1) { s.m.removeFromParent(); s.m.geometry.dispose(); s.m.material.dispose(); this.spikes.splice(i, 1); }
    }
  }
  clearSpikes() { for (const s of this.spikes) { s.m.removeFromParent(); s.m.geometry.dispose(); s.m.material.dispose(); } this.spikes = []; }

  // ---------------------------------------------------------------- storm (phase II)
  tickStorm(dt) {
    const g = this.game, E = this.eye;
    if (!E) return;
    // the Eye drifts and bounces around inside the arena
    E.turnT -= dt;
    if (E.turnT <= 0) { E.turnT = rand(3, 6); const a = Math.random() * Math.PI * 2; E.vel.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(1.6); }
    E.pos.addScaledVector(E.vel, dt);
    const off = new THREE.Vector3(E.pos.x - this.arena.x, 0, E.pos.z - this.arena.z);
    const lim = this.arenaR - E.r - 1;
    if (off.length() > lim) { off.setLength(lim); E.pos.set(this.arena.x + off.x, E.pos.y, this.arena.z + off.z); E.vel.multiplyScalar(-1); }
    this.eyeMesh.position.set(E.pos.x, this.arena.y + 0.1, E.pos.z);
    this.eyeMesh.material.opacity = 0.45 + 0.2 * Math.sin(g.time * 3);
    if (Math.random() < dt * 8) g.fx.aura(E.pos, E.r, 0xfff0c0, 1, { h: 0.3, rise: 0.5 });
    if (this.transitioning || this.state === 'defeated') return;
    // the storm grinds down whoever stands in it
    const pl = g.player;
    if (pl.alive && Math.hypot(pl.pos.x - E.pos.x, pl.pos.z - E.pos.z) > E.r && !g.assists?.wardCovers(pl.pos)) {
      this.stormTick = (this.stormTick || 0) - dt;
      if (this.stormTick <= 0) {
        this.stormTick = 0.5;
        pl.hp = Math.max(1, pl.hp - Math.round(pl.maxHp * 0.0125 * g.settings.diff.dmgTaken));
        g.ui.hurt?.();
        if (!g._stormTip || g.time - g._stormTip > 7) { g._stormTip = g.time; g.popup('The storm is grinding you down — get into the Eye', 'warn'); }
      }
    }
  }

  spawnTornadoes(n) {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const grp = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: DUST, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
      for (let k = 0; k < 3; k++) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(1.6 - k * 0.35, 0.5 - k * 0.1, 2.4, 10, 1, true), mat);
        c.position.y = 1.2 + k * 2;
        grp.add(c);
      }
      const a = Math.random() * Math.PI * 2;
      grp.position.set(this.arena.x + Math.cos(a) * this.arenaR * 0.6, this.arena.y, this.arena.z + Math.sin(a) * this.arenaR * 0.6);
      g.scene.add(grp);
      this.tornadoes.push({ grp, mat, vel: new THREE.Vector3(), turnT: 0, t: 14, cd: 0 });
    }
  }
  clearTornadoes() { for (const tn of this.tornadoes) { tn.grp.removeFromParent(); tn.grp.children.forEach((c) => c.geometry.dispose()); tn.mat.dispose(); } this.tornadoes = []; }
  tickTornadoes(dt) {
    const g = this.game;
    for (let i = this.tornadoes.length - 1; i >= 0; i--) {
      const tn = this.tornadoes[i], p = tn.grp.position;
      tn.t -= dt; tn.cd -= dt; tn.turnT -= dt;
      if (tn.turnT <= 0) {
        tn.turnT = rand(1.5, 3);
        // drift toward the player, loosely
        const pl = g.player;
        const to = new THREE.Vector3(pl.pos.x - p.x + rand(-8, 8), 0, pl.pos.z - p.z + rand(-8, 8)).normalize();
        tn.vel.copy(to).multiplyScalar(3.4);
      }
      p.addScaledVector(tn.vel, dt);
      const off = new THREE.Vector3(p.x - this.arena.x, 0, p.z - this.arena.z);
      if (off.length() > this.arenaR - 2) { off.setLength(this.arenaR - 2); p.set(this.arena.x + off.x, p.y, this.arena.z + off.z); }
      tn.grp.rotation.y += dt * 6;
      tn.mat.opacity = Math.min(0.35, tn.t * 0.3);
      if (Math.random() < dt * 10) g.fx.dust(p.clone().setY(p.y + 0.4), 0.4, DUST);
      if (tn.cd <= 0) {
        for (const h of [g.player, g.companion]) {
          if (!h?.alive || Math.hypot(h.pos.x - p.x, h.pos.z - p.z) > 1.8 || h.pos.y - p.y > 5) continue;
          tn.cd = 1;
          const dir = new THREE.Vector3(h.pos.x - p.x, 0, h.pos.z - p.z).normalize();
          const dmg = Math.round(14 * g.settings.diff.dmgTaken);
          const res = h.receive({ attacker: this, dmg, poise: 60, knock: 7, launch: 10, dir, type: 'heavy', unblockable: true, parryable: false });
          g.onHitResult(this, h, res, { dmg, type: 'heavy' }, {});
        }
      }
      if (tn.t <= 0) { tn.grp.removeFromParent(); tn.grp.children.forEach((c) => c.geometry.dispose()); tn.mat.dispose(); this.tornadoes.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- the hourglass (phase III)
  tickSandfall(dt) {
    const g = this.game;
    if (this.sandfallT == null) return;
    if (this.exposedT > 0) return;
    this.sandfallT -= dt;
    const H = g.forgotten?.hourglass;
    if (H) H.fill = Math.max(0, Math.min(1, 1 - this.sandfallT / 18));
    if (!this.announcedSandfall && this.sandfallT < 15) {
      this.announcedSandfall = true;
      g.popup('SANDFALL is coming — render a shelter (E) or call Boadie\'s Ward', 'warn');
      g.bark?.('isaiah', 'sandfall');
    }
    if (this.sandfallT <= 3 && !this.sandfallWarned) { this.sandfallWarned = true; g.audio.play('rumble', { vol: 0.9 }); g.shake(0.3); }
    if (this.sandfallT > 0) return;
    this.sandfall();
  }

  sandfall() {
    const g = this.game, F = g.forgotten;
    this.move = null; this.clearMarks();
    if (this.burrowed) this.unburrow(false);
    g.flash(0xffd890, 0.6);
    g.shake(1);
    g.audio.play('explosion', { size: 1.6 });
    g.audio.play('crumble', { pitch: 0.5 });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * this.arenaR;
      const p = new THREE.Vector3(this.arena.x + Math.cos(a) * r, this.arena.y, this.arena.z + Math.sin(a) * r);
      g.fx.beam(p.clone().setY(p.y + 30), p, 1.2, DUST, 0.6);
      g.fx.dust(p, 1.2, SAND);
    }
    let saved = 0, hit = 0;
    for (const h of [g.player, g.companion]) {
      if (!h?.alive || (h === g.companion && !h.enabled)) continue;
      const covered = F?.sheltered(h.pos) || g.assists?.wardCovers(h.pos);
      if (covered) { saved++; g.fx.aura(h.pos, 0.8, 0x9ad0ff, 10, { h: 2, rise: 1 }); continue; }
      hit++;
      h.iframes = 0;
      const dmg = Math.round(h.maxHp * 0.4);
      const res = h.receive({ attacker: this, dmg, poise: 200, knock: 4, launch: 4, dir: new THREE.Vector3(0, 0, 1), type: 'heavy', unblockable: true, parryable: false });
      g.onHitResult(this, h, res, { dmg, type: 'heavy' }, {});
    }
    if (g.player.alive && (F?.sheltered(g.player.pos) || g.assists?.wardCovers(g.player.pos))) { g.popup('SHELTERED FROM THE SANDFALL', 'perfect'); g.events.emit('sheltered'); }
    else g.popup('SANDFALL', 'warn');
    // the effort exhausts him
    this.exposedT = 4.2;
    this.setState('stunned'); this.stunT = 0;
    this.sandfallT = 18;
    this.announcedSandfall = false; this.sandfallWarned = false;
    if (g.forgotten?.hourglass) g.forgotten.hourglass.fill = 0;
    g.events.emit('sandfall', { saved, hit });
  }

  finish(dt) {
    const g = this.game;
    if (this.alive && !this.burrowed && Math.random() < 0.2) g.fx.burst(this.pos.clone().setY(this.pos.y + 0.3), 1, SAND, { speed: 2, size: 0.3 });
    if (this.burrowed) this.mound.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearMarks();
    this.clearHazards(true);
    this.mound.removeFromParent(); this.mound.geometry.dispose(); this.mound.material.dispose();
    this.eyeMesh.removeFromParent(); this.eyeMesh.geometry.dispose(); this.eyeMesh.material.dispose();
    this.game.forgotten?.setStorm(0);
    if (this.game.forgotten?.hourglass) this.game.forgotten.hourglass.fill = 0;
    this.blade.geometry.dispose(); this.blade.material.dispose();
    this.rig.dispose();
  }
}
