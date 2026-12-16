import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast, sweep } from '../combat/combat.js';
import { damp, rand, pick } from '../core/util.js';

const GOLD = 0xfff0a0, WHITE = 0xfffbe8, VIOLET = 0x9a4cff, DUSK = 0xff7ab8;

/**
 * DARTH RAYLEE — an alternate Raylee from a timeline where her light and dark
 * sides split apart (Chapter 2 boss, non-canon). Three phases:
 *   I.   Light: light lances (parry them back), radiant dashes, halo pillars,
 *        a close-range judgment burst.
 *   II.  Dark: a darkness veil falls over the park and she becomes untouchable
 *        inside a shadow shroud. Ignite the three Light Beacons around the park
 *        (energy attacks charge them fastest) to tear the shroud away; then she
 *        fights with shadow steps, umbra waves and homing dark bolts.
 *   III. Twilight: she alternates stances. LIGHT stance counters melee — use
 *        energy attacks. DARK stance absorbs energy — use melee.
 */
export class Raylee extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'Darth Raylee', hp: 3000, radius: 0.55, height: 2.05, poise: 300 });
    this.isBoss = true;
    this.kind = 'raylee';
    this.rig = new Rig(CHARACTER_LOOKS.darkRaylee);
    game.scene.add(this.rig.root);
    this.phase = 1;
    this.phaseThresholds = [0.66, 0.33];
    this.move = null;
    this.cd = 1.4;
    this.strafe = 1;
    this.runPh = 0;
    this.armor = 999;
    this.vulnMul = 1;
    this.shrouded = false;
    this.transitioning = false;
    this.stance = 'light';
    this.stanceT = 9;
    this.arena = opts.arena ? opts.arena.clone() : new THREE.Vector3(72, 0, -72);
    // halo ring above her head
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 32), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.halo.rotation.x = Math.PI / 2;
    this.halo.position.y = 2.25;
    this.rig.root.add(this.halo);
    // shadow shroud (phase II)
    this.shroud = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshBasicMaterial({ color: 0x0a0010, transparent: true, opacity: 0.55, depthWrite: false }));
    this.shroud.position.y = 1.1;
    this.shroud.visible = false;
    this.rig.root.add(this.shroud);
    this.setLook('light');
  }

  get hpFrac() { return this.hp / this.maxHp; }
  get shielded() { return this.shrouded; }
  get subtitle() {
    if (this.phase === 2) return this.shrouded ? 'DARK — SHROUDED' : 'DARK';
    if (this.phase === 3) return this.stance === 'light' ? 'TWILIGHT — LIGHT STANCE: use energy' : 'TWILIGHT — DARK STANCE: use melee';
    return 'LIGHT';
  }

  setLook(mode) {
    const c = mode === 'dark' ? VIOLET : mode === 'dusk' ? DUSK : GOLD;
    this.rig.setGlow(mode === 'dark' ? 2.2 : 2.6, c);
    this.rig.setHairGlow(mode === 'light' ? 0xfff0c0 : 0x000000, mode === 'light' ? 1.2 : 0, 1);
    this.rig.eyeMat.emissive.set(mode === 'dark' ? 0xc080ff : GOLD);
    this.rig.eyeMat.emissiveIntensity = 3;
    this.halo.material.color.set(c);
    this.halo.visible = mode !== 'dark';
    this.color = c;
  }

  // ---------------------------------------------------------------- damage
  receive(hit) {
    const g = this.game;
    if (!this.alive || this.invuln || this.transitioning) return 'immune';
    if (this.shrouded) {
      g.fx.burst(this.center, 8, VIOLET, { speed: 5, size: 0.3 });
      if (!this._tip || g.time - this._tip > 4) { this._tip = g.time; g.popup('Shrouded — ignite the Light Beacons (energy attacks work best)', 'warn'); }
      return 'immune';
    }
    const energy = hit.type === 'energy';
    if (this.phase === 3 && this.state !== 'stunned' && this.state !== 'fallen') {
      if (this.stance === 'light' && !energy && hit.attacker?.team === 'hero') {
        // light stance: melee is countered
        this.riposte(hit.attacker);
        return 'immune';
      }
      if (this.stance === 'dark' && energy) {
        this.hp = Math.min(Math.ceil(this.maxHp * 0.33), this.hp + hit.dmg * 0.25);
        g.fx.burst(this.center, 10, VIOLET, { speed: -4, size: 0.35 });
        if (!this._tip2 || g.time - this._tip2 > 4) { this._tip2 = g.time; g.popup('Dark stance absorbs energy — use melee!', 'warn'); }
        return 'immune';
      }
    }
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

  riposte(attacker) {
    const g = this.game;
    if (this.move?.name === 'riposte') return;
    if (!this._tip3 || g.time - this._tip3 > 4) { this._tip3 = g.time; g.popup('Light stance counters melee — use energy attacks!', 'warn'); }
    this.move = { name: 'riposte', t: 0, hit: new Set(), target: attacker };
    g.audio.play('parry', { at: this.pos, pitch: 0.8 });
    g.fx.flash(this.center, GOLD, 0.3, 2.4, 0.25);
  }

  react(hit) {
    if (this.poise <= 0 && this.state !== 'stunned') this.stagger(2.4);
  }

  stagger(t) {
    this.move = null;
    this.setState('stunned');
    this.stunT = t;
    this.poise = this.maxPoise;
    this.flying = false;
    this.game.popup('RAYLEE STAGGERED', 'perfect');
    this.game.audio.play('roar', { at: this.pos, pitch: 1.6, vol: 0.5 });
  }

  parried() { this.move = null; this.setState('stunned'); this.stunT = 0.9; this.poise -= 60; }

  die(hit) {
    this.alive = false;
    this.move = null;
    this.game.hazards.clear(this);
    this.setState('defeated');
    this.game.onBossDefeated(this, hit);
  }

  clearHazards() { this.game.hazards.clear(this); }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    this.halo.rotation.z += dt * 1.5;
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.flying = false; this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); if (this.flying) this.hover(dt); else this.physics(dt); return this.finish(dt); }
    if (this.state === 'stunned' || this.state === 'fallen') {
      this.stunT -= dt;
      this.rig.pose(this.state === 'fallen' ? P.down() : P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (Math.random() < 0.3) g.fx.aura(this.pos, 0.6, 0xffffff, 1, { h: 2.4 });
      if (this.stunT <= 0) { this.setState('idle'); this.vulnMul = 1; this.cd = 0.6; }
      this.physics(dt);
      return this.finish(dt);
    }
    this.target = g.player.alive ? g.player : g.companion?.alive ? g.companion : null;
    this.cd -= dt;
    if (this.phase === 3) {
      this.stanceT -= dt;
      if (this.stanceT <= 0 && !this.move) this.swapStance();
    }
    if (this.move) this.tickMove(dt);
    else if (this.shrouded) this.thinkShrouded(dt);
    else this.think(dt);
    if (this.flying) this.hover(dt); else this.physics(dt);
    this.finish(dt);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }
  hover(dt) {
    const goal = this.hoverGoal || this.pos;
    this.vel.x += ((goal.x - this.pos.x) * 2 - this.vel.x) * damp(3, dt);
    this.vel.y = ((goal.y + Math.sin(this.game.time * 1.3) * 0.5) - this.pos.y) * 2.5;
    this.vel.z += ((goal.z - this.pos.z) * 2 - this.vel.z) * damp(3, dt);
    this.pos.addScaledVector(this.vel, dt);
  }

  swapStance() {
    const g = this.game;
    this.stance = this.stance === 'light' ? 'dark' : 'light';
    this.stanceT = rand(8, 10);
    this.setLook(this.stance);
    g.fx.flash(this.center, this.color, 0.6, 4, 0.4);
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), this.color, 0.5, 7, 0.5);
    g.audio.play('transform', { pitch: this.stance === 'light' ? 1.4 : 0.6, vol: 0.5 });
    g.popup(this.stance === 'light' ? 'LIGHT STANCE — use energy attacks' : 'DARK STANCE — use melee', 'warn');
    g.events.emit('rayleeStance', this.stance);
  }

  think(dt) {
    const t = this.target;
    if (!t) { this.rig.pose(P.idle(this.game.time), 6); this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(6, dt));
    const sp = this.phase === 3 ? 6.4 : 5.4;
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    const want = new THREE.Vector3();
    if (d > 10) want.copy(toT).multiplyScalar(sp);
    else if (d < 4) want.copy(toT).multiplyScalar(-sp * 0.6);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafe * sp * 0.5);
    if (Math.random() < dt * 0.4) this.strafe *= -1;
    // stay in the park
    const home = new THREE.Vector3(this.arena.x - this.pos.x, 0, this.arena.z - this.pos.z);
    if (home.length() > 20) want.addScaledVector(home.normalize(), sp);
    this.vel.x += (want.x - this.vel.x) * damp(6, dt);
    this.vel.z += (want.z - this.vel.z) * damp(6, dt);
    if (this.cd <= 0) this.chooseMove(d);
  }

  thinkShrouded(dt) {
    const g = this.game, t = this.target;
    this.rig.pose(P.float(g.time), 5);
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(3, dt));
    this.summonT = (this.summonT ?? 3) - dt;
    if (this.summonT <= 0) {
      this.summonT = 12;
      const alive = g.actors.filter((a) => a.team === 'enemy' && a.alive && !a.isBoss).length;
      if (alive < 4) {
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2, r = rand(8, 16);
          g.spawnEnemy(Math.random() < 0.3 ? 'sentry' : 'glitchling', new THREE.Vector3(this.arena.x + Math.cos(a) * r, 0, this.arena.z + Math.sin(a) * r), { fromRift: true });
        }
      }
    }
    this.relocT = (this.relocT ?? 6) - dt;
    if (this.relocT <= 0) {
      this.relocT = rand(6, 9);
      const a = Math.random() * Math.PI * 2;
      this.hoverGoal = new THREE.Vector3(this.arena.x + Math.cos(a) * 8, 7, this.arena.z + Math.sin(a) * 8);
    }
    if (this.cd <= 0 && t) this.startMove(pick(['darkBolts', 'darkBolts', 'pillars']));
  }

  chooseMove(d) {
    const p = this.phase;
    const light = p === 1 || (p === 3 && this.stance === 'light');
    const opts = [];
    if (light) {
      opts.push('lances', 'pillars');
      if (d < 4.5) opts.push('judgment', 'judgment');
      if (d > 5) opts.push('radiant', 'radiant');
    } else {
      opts.push('darkBolts', 'umbra');
      if (d > 4) opts.push('shadowStep', 'shadowStep');
      if (d < 4) opts.push('umbra');
    }
    if (p === 3) opts.push('eclipse');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    if (m === 'eclipse' && this.lastEclipse && this.game.time - this.lastEclipse < 14) m = pick(opts.filter((x) => x !== 'eclipse'));
    this.startMove(m);
  }

  startMove(name) {
    this.lastMove = name;
    this.move = { name, t: 0, step: 0, hit: new Set(), n: 0 };
    if (name === 'eclipse') { this.lastEclipse = this.game.time; this.game.popup('ECLIPSE — keep moving!', 'warn'); }
  }

  endMove(rec = 1) {
    this.move = null;
    const base = this.phase === 3 ? 0.6 : this.phase === 2 ? 0.8 : 1.0;
    this.cd = rand(base, base + 0.6) * rec;
  }

  windup(dt, dur, col = this.color) {
    const t = this.target, m = this.move;
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(8, dt));
    this.physicsDamp(dt, 10);
    if (Math.random() < 0.5) this.game.fx.aura(this.pos, 0.6, col, 1, { h: 2.4 });
    return m.t / dur;
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    switch (m.name) {
      case 'riposte': {
        // step behind the attacker and strike
        const a = m.target;
        if (m.t < 0.18) { this.rig.pose(P.block(), 30); break; }
        if (!m.blinked && a?.alive) {
          m.blinked = true;
          const behind = a.pos.clone().addScaledVector(a.forward, -1.6);
          behind.y = g.col.groundHeight(behind.x, behind.z, a.pos.y + 1, 0.4);
          g.fx.burst(this.center, 20, GOLD, { speed: 6, size: 0.4 });
          this.pos.copy(behind);
          this.faceTowards(a.pos.x, a.pos.z, 1);
          g.fx.burst(this.center, 20, GOLD, { speed: 6, size: 0.4 });
          g.audio.play('portalEnter', { at: behind, vol: 0.6 });
        }
        this.rig.pose(sampleAnim(ANIMS.cross, Math.min(1, (m.t - 0.18) / 0.3)), 30);
        if (m.t > 0.28 && !m.struck) {
          m.struck = true;
          g.fx.slash(this.center.addScaledVector(this.forward, 0.7), this.yaw, GOLD, 1.4, 0.3);
          melee(g, this, { range: 2.8, arc: 2.4, dmg: 22, knock: 8, poise: 40, type: 'heavy', parryable: false }, m.hit);
          g.audio.play('swing', { at: this.pos, pitch: 1.2 });
        }
        if (m.t > 0.6) this.endMove(0.8);
        break;
      }
      case 'lances': {
        // a fan of light lances, thrown one after another (parry to reflect)
        const n = this.phase === 3 ? 5 : 4;
        if (m.t < 0.5) { this.windup(dt, 0.5, WHITE); this.rig.pose(P.cast(), 16); break; }
        this.rig.pose(sampleAnim(ANIMS.blast, ((m.t - 0.5) % 0.22) / 0.22), 30);
        if (t) this.faceTowards(t.pos.x, t.pos.z, damp(10, dt));
        while (m.n < n && m.t >= 0.5 + m.n * 0.22) {
          const from = this.rig.handPos('R');
          const aim = t ? t.center.add(t.vel.clone().multiplyScalar(0.2)) : from.clone().addScaledVector(this.forward, 10);
          const dir = aim.sub(from).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), (m.n - (n - 1) / 2) * 0.08);
          g.projectiles.spawn({ pos: from, vel: dir.multiplyScalar(36), team: 'enemy', owner: this, dmg: 16, radius: 0.4, size: 0.5, life: 2, color: WHITE, kind: 'shard', parryable: true, knock: 4 });
          g.audio.play('energy', { at: this.pos, pitch: 1.7, vol: 0.5 });
          m.n++;
        }
        if (m.n >= n && m.t > 0.5 + n * 0.22 + 0.3) this.endMove();
        break;
      }
      case 'radiant': {
        // two dashes straight through the target
        if (m.step === 0) {
          this.windup(dt, 0.55, WHITE);
          this.rig.pose(P.dash(), 14);
          if (m.t > 0.55) { m.step = 1; m.t1 = m.t; m.dir = t ? new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize() : this.forward; m.hit.clear(); g.audio.play('dodge', { at: this.pos, pitch: 0.8 }); }
          break;
        }
        const k = m.t - m.t1;
        if (k < 0.4) {
          this.vel.x = m.dir.x * 30; this.vel.z = m.dir.z * 30;
          this.yaw = Math.atan2(m.dir.x, m.dir.z);
          this.rig.pose(P.dash(), 30);
          g.fx.trail(this.center, GOLD, 0.7, 0.35);
          const p = this.center;
          sweep(g, this, 'enemy', p.clone().addScaledVector(m.dir, -1.5), p.clone().addScaledVector(m.dir, 1.2), 1.3, { dmg: 22, knock: 9, poise: 40, type: 'energy', parryable: false }, m.hit);
        } else {
          this.physicsDamp(dt, 10);
          if (m.n === 0 && k > 0.65) { m.n = 1; m.step = 0; m.t = 0.3; }
          else if (m.n >= 1 && k > 0.8) this.endMove();
        }
        break;
      }
      case 'pillars': {
        // halo pillars around (and on) the target
        if (m.t < 0.6) { this.windup(dt, 0.6, this.shrouded ? VIOLET : GOLD); this.rig.pose(P.power(g.time), 14); break; }
        if (!m.fired) {
          m.fired = true;
          const c = (t?.pos || this.pos).clone();
          const cnt = this.phase === 1 ? 4 : 5;
          g.hazards.burst({ pos: c, r: 2.4, delay: 1.0, color: this.shrouded ? VIOLET : GOLD, owner: this, pillar: true, spec: { dmg: 22, knock: 6, launch: 7, poise: 40, type: 'energy' } });
          for (let i = 0; i < cnt; i++) {
            const a = (i / cnt) * Math.PI * 2 + rand(0, 0.5), r = rand(3.5, 6);
            g.hazards.burst({ pos: c.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)), r: 2.2, delay: 1.2 + i * 0.12, color: this.shrouded ? VIOLET : GOLD, owner: this, pillar: true, spec: { dmg: 20, knock: 6, launch: 6, poise: 40, type: 'energy' } });
          }
          g.audio.play('charge', { at: this.pos, pitch: 1.3 });
        }
        if (m.t > 1.4) this.endMove();
        break;
      }
      case 'judgment': {
        if (m.t < 0.65) { this.windup(dt, 0.65, WHITE); this.rig.pose(P.charge(g.time), 16); this.rig.setGlow(2.6 + m.t * 4, WHITE); break; }
        if (!m.fired) {
          m.fired = true;
          const c = this.center;
          blast(g, this, 'enemy', c, 4, { dmg: 30, knock: 14, launch: 5, poise: 60, type: 'energy', unblockable: true, parryable: false });
          g.fx.flash(c, WHITE, 0.6, 5, 0.4); g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), GOLD, 0.5, 6, 0.4);
          g.audio.play('explosion', { at: c, size: 0.7 });
          g.shake(0.4, c);
          this.setLook(this.phase === 3 ? this.stance : 'light');
        }
        this.rig.pose(sampleAnim(ANIMS.palm, 0.5), 20);
        if (m.t > 1.1) this.endMove();
        break;
      }
      case 'darkBolts': {
        const n = this.shrouded ? 3 : 4;
        if (m.t < 0.45) { this.windup(dt, 0.45, VIOLET); this.rig.pose(P.cast(), 16); break; }
        while (m.n < n && m.t >= 0.45 + m.n * 0.3) {
          const from = this.center.add(new THREE.Vector3(rand(-1, 1), 1, rand(-1, 1)));
          const dir = (t ? t.center.sub(from) : this.forward).normalize();
          g.projectiles.spawn({ pos: from, vel: dir.multiplyScalar(17), team: 'enemy', owner: this, dmg: 15, radius: 0.5, size: 0.7, life: 3.5, color: VIOLET, homing: 1.6, target: t, explode: 1.8, parryable: true, knock: 5 });
          g.audio.play('energy', { at: this.pos, pitch: 0.6, vol: 0.5 });
          m.n++;
        }
        if (m.n >= n && m.t > 0.45 + n * 0.3 + 0.2) this.endMove(this.shrouded ? 2.2 : 1);
        break;
      }
      case 'umbra': {
        if (m.t < 0.7) { this.windup(dt, 0.7, VIOLET); this.rig.pose(P.power(g.time), 14); break; }
        if (!m.fired) {
          m.fired = true;
          g.hazards.wave({ pos: this.pos.clone(), speed: 11, max: 15, dmg: 22, color: VIOLET, owner: this });
          if (this.phase === 3) g.tween(0.7, (k) => { if (k >= 1 && this.alive) g.hazards.wave({ pos: this.pos.clone(), speed: 13, max: 15, dmg: 22, color: VIOLET, owner: this }); });
          g.fx.flash(this.center, VIOLET, 0.5, 4, 0.4);
          g.audio.play('rumble', { at: this.pos, dur: 0.8 });
          g.shake(0.35, this.pos);
        }
        this.rig.pose(sampleAnim(ANIMS.slam, 0.8), 14);
        if (m.t > 1.3) this.endMove();
        break;
      }
      case 'shadowStep': {
        // vanish, reappear behind the target, slash
        if (m.step === 0) {
          this.windup(dt, 0.35, VIOLET);
          this.rig.pose(P.block(), 16);
          if (m.t > 0.35 && t) {
            m.step = 1;
            g.fx.burst(this.center, 26, VIOLET, { speed: 6, size: 0.45, tri: true });
            const behind = t.pos.clone().addScaledVector(t.forward, -2.2);
            behind.y = g.col.groundHeight(behind.x, behind.z, t.pos.y + 1, 0.4);
            this.pos.copy(behind);
            this.rig.root.visible = false;
            m.t1 = m.t;
            g.audio.play('portalEnter', { at: behind, vol: 0.6, pitch: 0.7 });
          } else if (m.t > 0.35) this.endMove();
          break;
        }
        if (m.t - m.t1 < 0.35) { this.physicsDamp(dt, 10); if (t) this.faceTowards(t.pos.x, t.pos.z, 1); break; }
        if (!this.rig.root.visible) { this.rig.root.visible = true; g.fx.burst(this.center, 26, VIOLET, { speed: 6, size: 0.45, tri: true }); g.fx.ring(this.center, VIOLET, 0.3, 2, 0.3); }
        const k = (m.t - m.t1 - 0.35) / 0.35;
        this.rig.pose(sampleAnim(ANIMS.heavySwing, Math.min(1, k)), 30);
        if (!m.struck && k > 0.35) {
          m.struck = true;
          g.fx.slash(this.center.addScaledVector(this.forward, 0.8), this.yaw, VIOLET, 1.5, -0.4);
          melee(g, this, { range: 3, arc: 2.6, dmg: 26, knock: 10, poise: 40, type: 'heavy', parryable: true }, m.hit);
          g.audio.play('swing', { at: this.pos, pitch: 0.7 });
        }
        if (k >= 1.6) this.endMove();
        break;
      }
      case 'eclipse': {
        // twilight: rise, ring of alternating light and dark pillars, then a wave
        if (m.step === 0) {
          this.flying = true; this.hoverGoal = this.pos.clone().setY(this.pos.y + 5);
          this.setLook('dusk');
          this.rig.pose(P.float(g.time), 10);
          if (m.t > 0.8) {
            m.step = 1;
            const c = (t?.pos || this.pos).clone();
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2, r = 5.5;
              g.hazards.burst({ pos: c.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)), r: 2.3, delay: 0.9 + (i % 2) * 0.5, color: i % 2 ? VIOLET : GOLD, owner: this, pillar: true, spec: { dmg: 22, knock: 6, launch: 6, poise: 40, type: 'energy' } });
            }
            g.hazards.burst({ pos: c, r: 3, delay: 1.9, color: DUSK, owner: this, pillar: true, spec: { dmg: 30, knock: 10, launch: 8, poise: 60, type: 'energy' } });
            g.audio.play('roar', { at: this.pos, vol: 0.6, pitch: 1.2 });
          }
          break;
        }
        this.rig.pose(P.float(g.time), 10);
        if (m.t > 2.8) { this.flying = false; this.setLook(this.stance); this.endMove(1.2); }
        break;
      }
      default: this.endMove();
    }
  }

  // ---------------------------------------------------------------- phase II
  raiseShroud() {
    this.shrouded = true;
    this.flying = true;
    this.move = null;
    this.shroud.visible = true;
    this.hoverGoal = this.arena.clone().setY(7);
    this.summonT = 3; this.relocT = 6;
    this.setLook('dark');
  }

  dropShroud() {
    const g = this.game;
    this.shrouded = false;
    this.shroud.visible = false;
    this.flying = false;
    this.move = null;
    this.clearHazards();
    this.setState('fallen');
    this.stunT = 6;
    this.vulnMul = 1.5;
    this.vel.set(0, -6, 0);
    g.fx.flash(this.center, GOLD, 1, 8, 0.6);
    g.fx.burst(this.center, 120, GOLD, { speed: 18, size: 0.5 });
    g.audio.play('glitch', { at: this.pos }); g.audio.play('explosion', { at: this.pos, size: 1.3 });
    g.popup('SHROUD BROKEN — RAYLEE IS VULNERABLE', 'perfect');
    g.events.emit('bossShieldDown');
  }

  finish(dt) {
    const g = this.game;
    if (!this.move && this.state === 'idle' && !this.shrouded) {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (sp > 0.6 && this.grounded) { this.runPh += dt * (3 + sp * 0.8); this.rig.pose(P.run(this.runPh, Math.min(1, sp / 6), 0.1), 12); }
      else if (!this.scripted) this.rig.pose(P.idle(g.time), 6);
    }
    if (this.scripted?.pose) this.rig.pose(this.scripted.pose(g.time), 6);
    if (this.shroud.visible) { this.shroud.scale.setScalar(1 + Math.sin(g.time * 3) * 0.05); if (Math.random() < 0.6) g.fx.aura(this.pos, 1.2, 0x2a0a3a, 2, { h: 2.4, rise: 0.6 }); }
    else if (Math.random() < 0.35) g.fx.aura(this.pos, 0.6, this.color, 1, { h: 2.3 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearHazards();
    this.halo.geometry.dispose(); this.halo.material.dispose();
    this.shroud.geometry.dispose(); this.shroud.material.dispose();
    this.rig.dispose();
  }
}

/**
 * Light Beacon (Raylee phase II). Hitting it charges it — energy attacks by
 * 34%, anything else by 12% — and at 100% it ignites for good.
 */
export class LightBeacon extends Actor {
  constructor(game, pos, idx) {
    super(game, { team: 'beacon', name: 'Light Beacon', hp: 9999, radius: 0.9, height: 3.4, poise: 9999 });
    this.isBeacon = true;
    this.isAnchor = true; // excluded from "enemies alive" counts and companion priorities
    this.flying = true;
    this.idx = idx;
    this.charge = 0;
    this.lit = false;
    this.pos.copy(pos);
    const grp = new THREE.Group();
    this.mat = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: GOLD, emissiveIntensity: 0.15, roughness: 0.3, flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.8 }));
    base.position.y = 0.6;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), this.mat);
    crystal.scale.set(0.8, 1.7, 0.8); crystal.position.y = 2.2;
    const ringM = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 32, 0.001), ringM);
    this.ring.rotation.x = Math.PI / 2; this.ring.position.y = 1.25;
    grp.add(base, crystal, this.ring);
    this.crystal = crystal;
    this.rig = { root: grp, flash: () => { this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => grp.removeFromParent() };
    game.scene.add(grp);
    this.box = { minX: pos.x - 0.8, maxX: pos.x + 0.8, minY: pos.y, maxY: pos.y + 1.2, minZ: pos.z - 0.8, maxZ: pos.z + 0.8, beacon: true };
    game.col.add(this.box);
    this.flashT = 0;
    this.syncRig();
  }

  receive(hit) {
    if (this.lit || hit.attacker?.team !== 'hero') return 'immune';
    const g = this.game;
    this.charge = Math.min(100, this.charge + (hit.type === 'energy' ? 34 : 12));
    this.flashT = 0.08;
    g.fx.burst(this.center, 8, GOLD, { speed: 5, size: 0.3 });
    g.audio.play('blip', { at: this.pos, pitch: 0.8 + this.charge / 100, vol: 0.5, minGap: 50 });
    this.ring.geometry.dispose();
    this.ring.geometry = new THREE.TorusGeometry(0.95, 0.05, 6, 32, Math.max(0.001, (this.charge / 100) * Math.PI * 2));
    if (this.charge >= 100) this.ignite();
    return 'blocked';
  }

  ignite() {
    const g = this.game;
    this.lit = true;
    this.untargetable = true;
    this.mat.emissiveIntensity = 3;
    const top = this.pos.clone().setY(this.pos.y + 60);
    this.beam = g.fx.beam(this.pos.clone().setY(this.pos.y + 2.2), top, 0.6, GOLD, Infinity);
    g.fx.flash(this.center, GOLD, 1, 6, 0.5);
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), GOLD, 0.6, 9, 0.6);
    g.audio.play('fragment', { at: this.pos });
    g.onBeaconLit(this);
  }

  react() {}
  update(dt) {
    this.tickCommon(dt);
    this.crystal.rotation.y += dt * (this.lit ? 3 : 0.8);
    this.crystal.position.y = 2.2 + Math.sin(this.game.time * 2 + this.idx) * 0.15;
    if (this.flashT > 0) { this.flashT -= dt; this.mat.emissiveIntensity = this.lit ? 3 : 1.5; }
    else if (!this.lit) this.mat.emissiveIntensity = 0.15 + (this.charge / 100) * 1.2 + Math.sin(this.game.time * 4) * 0.1;
    if (!this.lit && Math.random() < 0.15) this.game.fx.aura(this.pos, 0.8, GOLD, 1, { h: 3, rise: 0.6 });
  }
  dispose() {
    if (this.beam) this.beam.dur = 0;
    if (this.box) this.box.disabled = true;
    this.rig.dispose();
    this.mat.dispose();
  }
}
