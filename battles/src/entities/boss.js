import * as THREE from 'three';
import { Actor } from './actor.js';
import { Rig, P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { melee, blast } from '../combat/combat.js';
import { damp, rand, pick, clamp, wrapAngle } from '../core/util.js';

/**
 * RIFT MASTER EZRA — an alternate-timeline variant pulled through the
 * Fracture. Three phases:
 *   I.   The Variant: rift slashes, blinks, shard volleys, fracture spikes.
 *   II.  Anchors: floats above the plaza behind a shield powered by three
 *        rooftop Rift Anchors, summons Glitchlings, calls rift rain. Destroy
 *        the anchors (portals help) to drop him; then he fights on the ground.
 *   III. Corrupted Reality: the arena is pulled into a broken dimension.
 *        Adds the collapse beam (jump it), meteor rain that levels buildings,
 *        and the reality slam shockwave.
 */
export class Boss extends Actor {
  constructor(game, opts = {}) {
    super(game, { team: 'enemy', name: 'Rift Master Ezra', hp: 2600, radius: 0.7, height: 2.4, poise: 260 });
    this.isBoss = true;
    this.rig = new Rig(CHARACTER_LOOKS.ezra);
    game.scene.add(this.rig.root);
    this.phase = 1;
    this.move = null;
    this.cd = 1.2;
    this.strafeDir = 1;
    this.runPh = 0;
    this.shielded = false;
    this.invuln = false;
    this.transitioning = false;
    this.stunT = 0;
    this.vulnMul = 1;
    this.hazards = [];
    this.spikes = [];
    this.anchorBeams = [];
    this.enraged = false;
    this.phaseThresholds = [0.66, 0.33];
    this.startPhase = opts.phase || 1;
    // orbiting rift shards
    this.orbit = new THREE.Group();
    const sm = new THREE.MeshStandardMaterial({ color: 0x1a0a28, emissive: 0xc040ff, emissiveIntensity: 1.6, flatShading: true });
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), sm); s.scale.set(0.6, 1.6, 0.6); this.orbit.add(s); }
    this.rig.root.add(this.orbit);
    // shield bubble
    this.shieldMesh = new THREE.Group();
    const sh1 = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8a40ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
    const sh2 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.5, 1), new THREE.MeshBasicMaterial({ color: 0xc080ff, wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending }));
    this.shieldMesh.add(sh1, sh2);
    this.shieldMesh.position.y = 1.4;
    this.shieldMesh.visible = false;
    this.rig.root.add(this.shieldMesh);
    this.spikeGeo = new THREE.ConeGeometry(0.5, 3, 5);
    this.spikeMat = new THREE.MeshStandardMaterial({ color: 0x2a103a, emissive: 0xc040ff, emissiveIntensity: 1, flatShading: true });
    this.armor = 999; // never flinches from normal hits; only a poise break staggers
  }

  get hpFrac() { return this.hp / this.maxHp; }

  // ------------------------------------------------------------------ damage
  receive(hit) {
    if (!this.alive || this.invuln || this.transitioning) return 'immune';
    if (this.shielded) {
      this.game.fx.burst(this.center, 8, 0xc080ff, { speed: 5, size: 0.3 });
      if (!this._shTip || this.game.time - this._shTip > 3) { this._shTip = this.game.time; this.game.popup('Shielded — destroy the Rift Anchors', 'warn'); }
      this.game.audio.play('block', { at: this.pos, pitch: 0.7 });
      return 'immune';
    }
    hit.dmg *= this.vulnMul;
    // can't skip a phase: damage stops at the next threshold until the transition plays
    const th = this.phaseThresholds[this.phase - 1];
    let trigger = false;
    if (th != null) {
      const floor = Math.ceil(this.maxHp * th);
      if (this.hp - hit.dmg * this.dmgTakenMul <= floor) { hit.dmg = Math.max(0, this.hp - floor); trigger = true; }
    }
    const r = super.receive(hit);
    if (trigger) this.game.onBossPhase(this, this.phase + 1);
    return r;
  }

  react(hit) {
    if (this.poise <= 0 && this.state !== 'stunned') this.stagger(2.4);
    else if (hit.type === 'heavy' && !this.move && this.grounded) { this.vel.addScaledVector(hit.dir, 2); }
  }

  stagger(t) {
    this.move = null;
    this.clearHazards(false);
    this.setState('stunned');
    this.stunT = t;
    this.poise = this.maxPoise;
    this.game.popup('EZRA STAGGERED', 'perfect');
    this.game.audio.play('roar', { at: this.pos, pitch: 1.3, vol: 0.6 });
  }

  parried() {
    // only light melee strikes can be parried; they briefly stagger him
    this.move = null;
    this.setState('stunned');
    this.stunT = 0.8;
    this.poise -= 60;
  }

  die(hit) {
    this.alive = false;
    this.move = null;
    this.clearHazards(true);
    this.setState('defeated');
    this.game.onBossDefeated(this, hit);
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.hitstop > 0) { this.hitstop -= dt; this.syncRig(); return; }
    this.updateOrbit(dt);
    this.updateHazards(dt);
    if (this.state === 'defeated') { this.rig.pose(P.down(), 3); this.physicsDamp(dt, 3); this.flying = false; this.physics(dt); return this.finish(dt); }
    if (this.transitioning || this.scripted) { this.physicsDamp(dt, 6); if (!this.flying) this.physics(dt); else this.hoverTo(dt); return this.finish(dt); }
    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.rig.pose(this.flying ? P.fall(g.time) : P.hit(), 6);
      this.physicsDamp(dt, 4);
      if (Math.random() < 0.3) g.fx.aura(this.pos, 0.6, 0xff80c0, 1, { h: 2.6 });
      if (this.stunT <= 0) { this.setState('idle'); this.vulnMul = 1; }
      this.physics(dt);
      return this.finish(dt);
    }
    if (this.state === 'fallen') {
      this.stunT -= dt;
      this.rig.pose(P.down(), 6);
      this.physicsDamp(dt, 4);
      this.physics(dt);
      if (this.stunT <= 0) { this.setState('idle'); this.vulnMul = 1; this.game.bark('ezra', 'rise'); this.cd = 0.6; }
      return this.finish(dt);
    }
    const target = g.player.alive ? g.player : g.companion?.alive ? g.companion : null;
    this.target = target;
    this.cd -= dt;
    if (this.move) this.tickMove(dt);
    else if (this.phase === 2 && this.shielded) this.thinkFloating(dt);
    else this.think(dt);
    if (this.flying) this.hoverTo(dt); else this.physics(dt);
    this.finish(dt);
  }

  physicsDamp(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  hoverTo(dt) {
    const goal = this.hoverGoal || this.pos;
    this.vel.x += ((goal.x - this.pos.x) * 2 - this.vel.x) * damp(3, dt);
    this.vel.y = ((goal.y + Math.sin(this.game.time * 1.4) * 0.6) - this.pos.y) * 2.5;
    this.vel.z += ((goal.z - this.pos.z) * 2 - this.vel.z) * damp(3, dt);
    this.pos.addScaledVector(this.vel, dt);
  }

  think(dt) {
    const t = this.target;
    if (!t) { this.rig.pose(P.idle(this.game.time), 6); this.physicsDamp(dt, 6); return; }
    const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    this.faceTowards(t.pos.x, t.pos.z, damp(6, dt));
    const sp = this.enraged ? 6.5 : 5;
    let want = new THREE.Vector3();
    const toT = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
    if (d > 9) want.copy(toT).multiplyScalar(sp);
    else if (d < 4) want.copy(toT).multiplyScalar(-sp * 0.6);
    else want.set(toT.z, 0, -toT.x).multiplyScalar(this.strafeDir * sp * 0.5);
    if (Math.random() < dt * 0.4) this.strafeDir *= -1;
    this.vel.x += (want.x - this.vel.x) * damp(6, dt);
    this.vel.z += (want.z - this.vel.z) * damp(6, dt);
    if (this.cd <= 0) this.chooseMove(d);
  }

  thinkFloating(dt) {
    const t = this.target;
    this.rig.pose(P.float(this.game.time), 5);
    if (t) this.faceTowards(t.pos.x, t.pos.z, damp(3, dt));
    this.summonT = (this.summonT ?? 4) - dt;
    if (this.summonT <= 0) {
      this.summonT = 11;
      const alive = this.game.actors.filter((a) => a.team === 'enemy' && a.alive && !a.isBoss && !a.isAnchor).length;
      if (alive < 4) this.summonAdds(2 + (Math.random() < 0.5 ? 1 : 0));
    }
    if (this.cd <= 0 && t) {
      const m = pick(['volley', 'rain', 'spikes']);
      this.startMove(m);
    }
  }

  chooseMove(d) {
    const p = this.phase;
    const opts = [];
    if (d < 5) opts.push('slash', 'slash');
    if (d >= 3) opts.push('volley');
    opts.push('spikes', 'blink');
    if (p >= 2) opts.push('rain');
    if (p >= 3) opts.push('beam', 'meteor', 'slam', 'slam');
    let m = pick(opts);
    if (m === this.lastMove && Math.random() < 0.6) m = pick(opts);
    this.startMove(m);
  }

  startMove(name) {
    this.lastMove = name;
    this.move = { name, t: 0, step: 0, hit: new Set(), fired: false };
    const g = this.game;
    if (name === 'blink') { g.audio.play('portalOpen', { at: this.pos, vol: 0.7 }); }
    if (name === 'beam') { g.audio.play('roar', { at: this.pos, vol: 0.7 }); this.move.ring = true; g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), 0xff3a6a, 1, 26, 1.0, null, 0.8); g.popup('Collapse Beam — JUMP!', 'warn'); }
    if (name === 'slam') { this.vel.set(0, 0, 0); }
    if (name === 'meteor') { g.audio.play('roar', { at: this.pos, vol: 0.6, pitch: 0.8 }); }
  }

  endMove(rec = 1) {
    this.move = null;
    const base = this.phase === 3 ? 0.55 : this.phase === 2 ? 0.8 : 1.0;
    this.cd = rand(base, base + 0.7) * rec * (this.enraged ? 0.75 : 1);
  }

  tickMove(dt) {
    const g = this.game, m = this.move, t = this.target;
    m.t += dt;
    switch (m.name) {
      case 'slash': {
        // three-hit rift combo with lunges
        const wind = m.step === 0 ? 0.5 : 0.32, act = 0.22, cycle = wind + act + 0.12;
        const lt = m.t - m.step * cycle;
        const anim = m.step === 1 ? 'cross' : m.step === 2 ? 'heavySwing' : 'jab';
        this.rig.pose(sampleAnim(ANIMS[anim], Math.min(1, lt < wind ? (lt / wind) * 0.35 : 0.35 + ((lt - wind) / (act + 0.12)) * 0.65)), 24);
        if (lt < wind) { if (t) this.faceTowards(t.pos.x, t.pos.z, damp(8, dt)); this.physicsDamp(dt, 8); this.rig.setGlow(0.8 + (lt / wind) * 2.5); }
        else if (lt < wind + act) {
          const f = this.forward;
          if (!m['s' + m.step]) {
            m['s' + m.step] = true; m.hit.clear();
            g.audio.play('swing', { at: this.pos, pitch: 0.8 });
            g.fx.slash(this.center.addScaledVector(f, 0.8), this.yaw, 0xc040ff, 1.5, [0.4, -0.4, 0.9][m.step]);
            const dist = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : 0;
            if (dist > 2.5) { this.vel.x = f.x * 14; this.vel.z = f.z * 14; }
          }
          melee(g, this, { range: 3.4, arc: 2.2, dmg: 20, knock: m.step === 2 ? 10 : 4, poise: 30, type: m.step === 2 ? 'heavy' : 'light', flash: 0xd080ff }, m.hit);
        } else this.physicsDamp(dt, 10);
        if (m.t >= cycle * (m.step + 1)) { m.step++; this.rig.setGlow(0.8); if (m.step >= 3) this.endMove(); }
        break;
      }
      case 'blink': {
        if (m.t < 0.35) { this.rig.pose(P.cast(), 14); this.physicsDamp(dt, 10); this.rig.root.visible = Math.floor(m.t * 30) % 2 === 0; }
        else if (!m.fired && t) {
          m.fired = true;
          const from = this.pos.clone();
          const behind = t.pos.clone().addScaledVector(t.forward, -2.2);
          behind.y = g.col.groundHeight(behind.x, behind.z, t.pos.y + 1, 0.5);
          if (Math.abs(behind.y - t.pos.y) > 1.5) behind.copy(t.pos).add(new THREE.Vector3(2, 0, 0));
          g.fx.burst(from.clone().setY(from.y + 1.2), 30, 0xc040ff, { speed: 8, size: 0.4, tri: true });
          this.pos.copy(behind);
          this.yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
          g.fx.ring(this.center, 0xc040ff, 0.3, 3, 0.4, this.forward);
          g.audio.play('portalEnter', { at: this.pos });
          this.rig.root.visible = true;
          this.rig.setGlow(3);
        } else if (m.t < 0.75) {
          this.rig.pose(sampleAnim(ANIMS.heavySwing, (m.t - 0.35) / 0.4 * 0.4), 24);
        } else {
          if (!m.struck) { m.struck = true; g.fx.slash(this.center.addScaledVector(this.forward, 0.8), this.yaw, 0xff4fd8, 1.7, 0.5); g.audio.play('swing', { at: this.pos, pitch: 0.7 }); }
          this.rig.pose(sampleAnim(ANIMS.heavySwing, Math.min(1, 0.4 + (m.t - 0.75) / 0.35 * 0.6)), 24);
          if (m.t < 0.95) melee(g, this, { range: 3.6, arc: 2.6, dmg: 28, knock: 12, poise: 60, type: 'heavy' }, m.hit);
          if (m.t > 1.2) { this.rig.setGlow(0.8); this.endMove(); }
        }
        break;
      }
      case 'volley': {
        this.rig.pose(sampleAnim(ANIMS.blast, Math.min(1, m.t / 0.9)), 18);
        if (t) this.faceTowards(t.pos.x, t.pos.z, damp(8, dt));
        this.physicsDamp(dt, 8);
        if (m.t < 0.55) this.game.fx.trail(this.rig.handPos('R'), 0xc040ff, 0.6, 0.2);
        if (!m.fired && m.t >= 0.55 && t) {
          m.fired = true;
          const n = this.phase === 3 ? 7 : 5;
          const from = this.rig.handPos('R');
          const base = t.center.sub(from).normalize();
          for (let i = 0; i < n; i++) {
            const a = (i - (n - 1) / 2) * 0.13;
            const dir = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
            g.projectiles.spawn({ pos: from.clone(), vel: dir.multiplyScalar(24), team: 'enemy', owner: this, dmg: 14, radius: 0.4, size: 0.5, life: 3.5, color: 0xd050ff, kind: 'shard', knock: 5, destroy: 8 });
          }
          g.audio.play('bolt', { at: this.pos, pitch: 0.7 });
        }
        if (m.t > 1.0) this.endMove();
        break;
      }
      case 'spikes': {
        this.rig.pose(this.flying ? P.float(g.time) : P.power(g.time), 10);
        this.physicsDamp(dt, 8);
        if (!m.fired && t) {
          m.fired = true;
          const n = this.phase === 3 ? 6 : 4;
          for (let i = 0; i < n; i++) {
            const off = i === 0 ? new THREE.Vector3() : new THREE.Vector3(rand(-5, 5), 0, rand(-5, 5));
            const p = t.pos.clone().add(off).add(t.vel.clone().multiplyScalar(i === 0 ? 0.35 : 0));
            p.y = g.col.groundHeight(p.x, p.z, t.pos.y + 1.5, 0.3);
            this.addHazard({ kind: 'spike', pos: p, t: -(0.9 + i * 0.08), r: 2.3 });
          }
          g.audio.play('charge', { at: t.pos, pitch: 0.5 });
        }
        if (m.t > 1.4) this.endMove(0.8);
        break;
      }
      case 'rain': {
        this.rig.pose(this.flying ? P.float(g.time) : P.power(g.time), 10);
        this.physicsDamp(dt, 8);
        m.next = m.next ?? 0;
        if (m.t >= m.next && m.step < 8 && t) {
          m.step++; m.next = m.t + 0.28;
          const p = t.pos.clone().add(new THREE.Vector3(rand(-3.5, 3.5), 0, rand(-3.5, 3.5))).add(t.vel.clone().multiplyScalar(0.4));
          p.y = g.col.groundHeight(p.x, p.z, t.pos.y + 1.5, 0.3);
          this.addHazard({ kind: 'bolt', pos: p, t: -0.7, r: 1.8 });
        }
        if (m.t > 3.0) this.endMove(0.8);
        break;
      }
      case 'beam': {
        // charge, then a full sweep at waist height: jump it
        const groundY = this.pos.y;
        if (m.t < 1.0) { this.rig.pose(P.charge(g.time), 12); this.physicsDamp(dt, 10); g.fx.aura(this.pos, 1, 0xff3a6a, 4, { h: 2.6, rise: 2 }); }
        else {
          if (!m.beam) { m.a0 = this.yaw; m.beam = g.fx.beam(this.pos, this.pos, 1.0, 0xff3a6a, 3.6); g.audio.play('beam', { at: this.pos, dur: 3.4, pitch: 0.7 }); }
          const k = (m.t - 1.0) / 3.2;
          const ang = m.a0 + k * Math.PI * 2 * (m.dir || 1);
          this.yaw = ang;
          this.rig.pose(sampleAnim(ANIMS.blast, 0.4), 20);
          const from = new THREE.Vector3(this.pos.x, groundY + 1.0, this.pos.z);
          const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
          const len = 28;
          const to = from.clone().addScaledVector(dir, len);
          g.fx.placeBeam(m.beam, from, to);
          // hit heroes whose feet are below the beam
          for (const h of [g.player, g.companion]) {
            if (!h?.alive || m.hit.has(h.id)) continue;
            const rel = new THREE.Vector3(h.pos.x - from.x, 0, h.pos.z - from.z);
            const along = rel.dot(dir);
            if (along < 0 || along > len) continue;
            const perp = Math.abs(rel.x * dir.z - rel.z * dir.x);
            if (perp > 1.0 + h.radius) continue;
            if (h.pos.y > groundY + 1.25) continue; // jumped over it
            m.hit.add(h.id);
            const res = h.receive({ attacker: this, dmg: Math.round(30 * this.game.settings.diff.dmgTaken), poise: 80, knock: 10, dir: new THREE.Vector3(dir.z, 0, -dir.x), type: 'energy', unblockable: true, parryable: false });
            g.onHitResult(this, h, res, { dmg: 30, type: 'energy' }, {});
          }
          if (Math.random() < 0.5) { g.city.damageSphere(to, 3, 45, {}); g.props.damageSphere(to.clone().lerp(from, Math.random()), 2, 60); }
          if (m.t > 4.2) { g.fx.placeBeam(m.beam, from, from); this.endMove(1.2); }
        }
        break;
      }
      case 'meteor': {
        this.rig.pose(P.power(g.time), 8);
        this.physicsDamp(dt, 8);
        if (!m.fired && t) {
          m.fired = true;
          const spots = [];
          for (let i = 0; i < 6; i++) spots.push(t.pos.clone().add(new THREE.Vector3(rand(-11, 11), 0, rand(-11, 11))));
          // two strikes always land on the buildings around the plaza
          for (const a of [rand(0, 6.28), rand(0, 6.28)]) spots.push(new THREE.Vector3(Math.cos(a) * 52, 0, Math.sin(a) * 52));
          spots.forEach((p, i) => {
            p.y = g.col.groundHeight(p.x, p.z, 200, 0.3, 300);
            this.addHazard({ kind: 'meteor', pos: p, t: -(1.1 + i * 0.18), r: 4.2 });
          });
          g.popup('Meteor rain!', 'warn');
        }
        if (m.t > 2.8) this.endMove(1.1);
        break;
      }
      case 'slam': {
        if (!m.jumped && t) {
          m.jumped = true;
          const d = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z);
          const flight = 1.0;
          this.vel.set(d.x / flight, 13, d.z / flight);
          this.grounded = false;
          this.yaw = Math.atan2(d.x, d.z);
          g.audio.play('dodge', { at: this.pos, pitch: 0.5 });
        }
        this.rig.pose(sampleAnim(ANIMS.slam, Math.min(0.45, m.t * 0.5)), 16);
        if (m.t > 0.2 && this.grounded && !m.landed) {
          m.landed = true;
          this.vel.set(0, 0, 0);
          const c = this.pos.clone();
          blast(g, this, 'enemy', c.clone().setY(c.y + 0.8), 3.2, { dmg: 26, knock: 12, poise: 80, unblockable: true, parryable: false, type: 'heavy', destroy: 40 });
          this.addHazard({ kind: 'wave', pos: c, t: 0, r: 0.5, speed: 13, max: 17 });
          g.fx.ring(c.clone().setY(c.y + 0.15), 0xff3a6a, 0.5, 17, 17 / 13, null, 1, true);
          g.fx.dust(c, 2.5);
          g.audio.play('explosion', { at: c, size: 1 });
          g.shake(0.6, c);
        }
        if (m.landed) this.rig.pose(sampleAnim(ANIMS.slam, 1), 16);
        if (m.t > 3) this.endMove();
        if (m.landed && m.t > (m.landT ??= m.t) + 0.9) this.endMove(1.2);
        break;
      }
      default: this.endMove();
    }
  }

  // ------------------------------------------------------------------ hazards
  addHazard(h) {
    const g = this.game;
    if (h.kind !== 'wave') {
      const col = h.kind === 'meteor' ? 0xff5a3a : 0xff3a8a;
      h.marker = new THREE.Mesh(new THREE.RingGeometry(h.r * 0.8, h.r, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      h.marker.rotation.x = -Math.PI / 2;
      h.marker.position.copy(h.pos).setY(h.pos.y + 0.12);
      h.fill = new THREE.Mesh(new THREE.CircleGeometry(h.r, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      h.fill.rotation.x = -Math.PI / 2;
      h.fill.position.copy(h.marker.position);
      g.scene.add(h.marker, h.fill);
    }
    this.hazards.push(h);
  }

  updateHazards(dt) {
    const g = this.game;
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.t += dt;
      if (h.kind === 'wave') {
        h.r += h.speed * dt;
        for (const hero of [g.player, g.companion]) {
          if (!hero?.alive || h.hitIds?.has(hero.id)) continue;
          const d = Math.hypot(hero.pos.x - h.pos.x, hero.pos.z - h.pos.z);
          if (Math.abs(d - h.r) < 0.9 && hero.pos.y - h.pos.y < 0.8) {
            (h.hitIds ||= new Set()).add(hero.id);
            const dir = new THREE.Vector3(hero.pos.x - h.pos.x, 0, hero.pos.z - h.pos.z).normalize();
            const res = hero.receive({ attacker: this, dmg: Math.round(24 * g.settings.diff.dmgTaken), poise: 60, knock: 9, launch: 6, dir, type: 'heavy', unblockable: true, parryable: false });
            g.onHitResult(this, hero, res, { dmg: 24, type: 'heavy' }, {});
          }
        }
        if (h.r > h.max) this.hazards.splice(i, 1);
        continue;
      }
      if (h.t < 0) {
        const k = 1 + h.t / 1.2;
        h.fill.scale.setScalar(Math.max(0.05, Math.min(1, k)));
        h.marker.material.opacity = 0.45 + 0.35 * Math.sin(g.time * 18);
        continue;
      }
      if (!h.done) {
        h.done = true;
        const c = h.pos.clone().setY(h.pos.y + 0.8);
        if (h.kind === 'spike') {
          blast(g, this, 'enemy', c, h.r, { dmg: 24, knock: 3, launch: 10, poise: 60, unblockable: true, parryable: false, type: 'heavy', propPower: 30 });
          for (let k = 0; k < 5; k++) {
            const s = new THREE.Mesh(this.spikeGeo, this.spikeMat);
            s.position.copy(h.pos).add(new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)));
            s.rotation.set(rand(-0.3, 0.3), rand(0, 6), rand(-0.3, 0.3));
            s.scale.set(1, 0.01, 1);
            g.scene.add(s); this.spikes.push({ m: s, t: 0 });
          }
          g.audio.play('crumble', { at: c, pitch: 0.6 });
          g.fx.dust(h.pos, 1);
          g.fx.burst(c, 16, 0xc040ff, { speed: 8, up: 1, size: 0.4 });
        } else if (h.kind === 'bolt') {
          const top = h.pos.clone().setY(h.pos.y + 40);
          g.fx.beam(top, h.pos, 0.7, 0xd050ff, 0.35);
          blast(g, this, 'enemy', c, h.r, { dmg: 18, knock: 6, poise: 30, type: 'energy', parryable: false, unblockable: true, destroy: 10 });
          g.fx.flash(c, 0xd050ff, 0.4, 2.2, 0.3);
          g.audio.play('bolt', { at: c, pitch: 0.6 });
        } else if (h.kind === 'meteor') {
          g.projectiles.spawn({ pos: h.pos.clone().setY(h.pos.y + 70), vel: new THREE.Vector3(rand(-3, 3), -60, rand(-3, 3)), team: 'enemy', owner: this, dmg: 34, radius: 1.2, size: 1.6, life: 3, color: 0xff6a3a, explode: 4.5, destroy: 150, knock: 12, kind: 'shard', parryable: false });
        }
        g.scene.remove(h.marker, h.fill);
        h.marker.geometry.dispose(); h.fill.geometry.dispose(); h.marker.material.dispose(); h.fill.material.dispose();
        this.hazards.splice(i, 1);
      }
    }
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      s.t += dt;
      const k = s.t < 0.12 ? s.t / 0.12 : s.t < 1.2 ? 1 : Math.max(0, 1 - (s.t - 1.2) / 0.4);
      s.m.scale.set(1, Math.max(0.01, k), 1);
      s.m.position.y = s.m.position.y;
      if (s.t > 1.6) { g.scene.remove(s.m); this.spikes.splice(i, 1); }
    }
  }

  clearHazards(all) {
    for (const h of this.hazards) if (h.marker) { this.game.scene.remove(h.marker, h.fill); }
    this.hazards = this.hazards.filter((h) => !all && h.kind === 'wave');
    if (all) this.hazards = [];
  }

  // ------------------------------------------------------------------ phase II helpers
  raiseShield(anchors) {
    this.shielded = true;
    this.flying = true;
    this.anchors = anchors;
    this.hoverGoal = new THREE.Vector3(0, 14, 0);
    this.shieldMesh.visible = true;
    this.move = null;
    this.summonT = 3;
    this.anchorBeams = anchors.map((a) => ({ a, beam: this.game.fx.beam(a.center, this.center, 0.35, 0xb04cff, Infinity) }));
  }
  anchorLost(anchor) {
    const b = this.anchorBeams.find((x) => x.a === anchor);
    if (b) { b.beam.dur = b.beam.t + 0.3; this.anchorBeams = this.anchorBeams.filter((x) => x !== b); }
    const left = this.anchors.filter((a) => a.alive).length;
    this.game.audio.play('roar', { at: this.pos, vol: 0.6, pitch: 1.2 });
    if (left === 0) this.dropShield();
  }
  dropShield() {
    const g = this.game;
    this.shielded = false;
    this.shieldMesh.visible = false;
    this.flying = false;
    this.move = null;
    this.clearHazards(false);
    this.setState('fallen');
    this.stunT = 6;
    this.vulnMul = 1.5;
    this.vel.set(0, -5, 0);
    g.fx.flash(this.center, 0xd080ff, 1, 8, 0.6);
    g.fx.burst(this.center, 120, 0xc080ff, { speed: 18, size: 0.5, tri: true });
    g.audio.play('glitch', { at: this.pos }); g.audio.play('explosion', { at: this.pos, size: 1.4 });
    g.popup('SHIELD BROKEN — EZRA IS VULNERABLE', 'perfect');
    g.events.emit('bossShieldDown');
  }

  summonAdds(n) {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(14, 26);
      const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      g.spawnEnemy(Math.random() < 0.25 ? 'sentry' : 'glitchling', p, { fromRift: true });
    }
    g.audio.play('portalOpen', { vol: 0.7 });
  }

  updateOrbit(dt) {
    const t = this.game.time;
    this.orbit.children.forEach((s, i) => {
      const a = t * (this.phase === 3 ? 3 : 1.6) + (i * Math.PI * 2) / 3;
      s.position.set(Math.cos(a) * 1.1, 2.1 + Math.sin(t * 2 + i) * 0.25, Math.sin(a) * 1.1);
      s.rotation.y += dt * 4;
    });
    for (const b of this.anchorBeams) if (b.a.alive) this.game.fx.placeBeam(b.beam, b.a.center, this.center);
    if (this.shieldMesh.visible) this.shieldMesh.rotation.y += dt * 0.6;
  }

  finish(dt) {
    if (!this.move && this.state === 'idle' && !(this.phase === 2 && this.shielded)) {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (sp > 0.6 && this.grounded) { this.runPh += dt * (3 + sp * 0.8); this.rig.pose(P.run(this.runPh, Math.min(1, sp / 6), 0.1), 12); }
      else if (!this.scripted) this.rig.pose(P.idle(this.game.time), 6);
    }
    if (this.scripted?.pose) this.rig.pose(this.scripted.pose(this.game.time), 6);
    this.rig.swayT = Math.sin(this.game.time * 2) * 0.08 + (this.flying ? 0.3 : 0);
    if (this.phase === 3 && Math.random() < 0.4) this.game.fx.aura(this.pos, 0.7, Math.random() < 0.5 ? 0xff3a6a : 0xc040ff, 1, { h: 2.6 });
    this.rig.update(dt);
    this.syncRig();
  }

  dispose() {
    this.clearHazards(true);
    for (const s of this.spikes) this.game.scene.remove(s.m);
    for (const b of this.anchorBeams) b.beam.dur = 0;
    this.rig.dispose();
  }
}
