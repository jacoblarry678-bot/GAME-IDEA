import * as THREE from 'three';
import { Player } from './player.js';
import { P, ANIMS, sampleAnim, CHARACTER_LOOKS } from './rig.js';
import { blast, hostiles } from '../combat/combat.js';
import { ISAIAH_FORMS } from '../data/forms.js';
import { damp } from '../core/util.js';

/**
 * Isaiah Cox as a playable character (Chapter 2 onward, and free roam or the
 * sandbox once unlocked). Same movement, dodge and block/parry core as Colton,
 * with his own kit built around energy manipulation and defence:
 *   Light/heavy  — heavier amber punches; the third light hit is an energy palm
 *   E            — Energy Volley: three homing bolts that spread across targets
 *   F            — Barrier Dome: a dome that destroys enemy projectiles and halves
 *                  damage to heroes inside
 *   Block        — Bulwark guard: wider arc, almost no chip damage
 *   T            — Overcharge: spend a full charge for 12 s of extra damage,
 *                  armour and energy regeneration (Isaiah has no transformations)
 *   R            — Bastion Nova: a dome detonation that shields both heroes
 *   V            — Supernova Breaker with Colton
 */
const IATK = {
  L1: { anim: 'jab', dur: 0.38, hit: [0.11, 0.2], spec: { range: 2.5, arc: 1.9, dmg: 17, knock: 2.6, poise: 14, flash: 0xffc070 }, lunge: 5.5, chain: 0.17, next: 'L2', fin: 'bash', sfx: 'swing', tilt: 0.2 },
  L2: { anim: 'cross', dur: 0.4, hit: [0.12, 0.21], spec: { range: 2.5, arc: 1.9, dmg: 19, knock: 3, poise: 16, flash: 0xffc070 }, lunge: 5.5, chain: 0.18, next: 'L3', fin: 'bash', sfx: 'swing', tilt: -0.2 },
  L3: { anim: 'palm', dur: 0.6, hit: [0.2, 0.28], spec: { range: 3.1, arc: 1.7, dmg: 30, knock: 11, poise: 40, destroy: 14, propPower: 40 }, lunge: 7, chain: 0.4, next: 'L1', fin: 'hammer', sfx: 'energy', wave: true, tilt: 0 },
  H: { anim: 'heavySwing', dur: 0.66, hit: [0.26, 0.36], spec: { range: 3, arc: 2.6, dmg: 36, knock: 10, poise: 46, destroy: 22, propPower: 45, type: 'heavy' }, lunge: 4.5, chain: 0.45, next: 'L1', sfx: 'swing', heavy: true, tilt: 0.5 },
  launcher: { anim: 'uppercut', dur: 0.58, hit: [0.2, 0.32], spec: { range: 2.7, arc: 1.9, dmg: 36, launch: 11, knock: 1, poise: 44, type: 'heavy' }, lunge: 4, jumpAfter: 10.5, sfx: 'swing', heavy: true, tilt: 1.4 },
  breaker: { anim: 'slam', dur: 0.78, hit: [0.33, 0.39], aoe: { r: 6, dmg: 70, knock: 16, poise: 90, destroy: 70, type: 'heavy' }, sfx: 'heavyHit', heavy: true },
  bash: { anim: 'palm', dur: 0.62, hit: [0.16, 0.34], spec: { range: 3.2, arc: 2.4, dmg: 38, knock: 15, poise: 60, type: 'heavy', propPower: 60, destroy: 20 }, lunge: 15, sfx: 'shield', heavy: true },
  hammer: { anim: 'smash', dur: 0.74, hit: [0.33, 0.39], aoe: { r: 5, dmg: 52, knock: 13, poise: 66, destroy: 45, type: 'heavy' }, sfx: 'heavyHit', heavy: true },
  counter: { anim: 'palm', dur: 0.5, hit: [0.12, 0.2], aoe: { r: 4.2, dmg: 56, knock: 14, poise: 100, destroy: 20, type: 'heavy' }, sfx: 'heavyHit', heavy: true },
  A1: { anim: 'airKickA', dur: 0.32, hit: [0.08, 0.17], spec: { range: 2.6, arc: 2.4, dmg: 13, knock: 1, poise: 12, juggle: 4, vrange: 2.6 }, air: true, chain: 0.13, next: 'A2', sfx: 'swing', tilt: 0.6 },
  A2: { anim: 'airKickB', dur: 0.32, hit: [0.08, 0.17], spec: { range: 2.6, arc: 2.4, dmg: 14, knock: 1, poise: 12, juggle: 4, vrange: 2.6 }, air: true, chain: 0.13, next: 'A3', sfx: 'swing', tilt: -0.6 },
  A3: { anim: 'airSpin', dur: 0.46, hit: [0.14, 0.3], spec: { range: 2.9, arc: Math.PI * 2, dmg: 22, knock: 7, poise: 32, spike: true, vrange: 2.8 }, air: true, chain: 0.3, next: 'A1', sfx: 'swing', tilt: 0 },
};

const AMBER = 0xffa23a;

export class IsaiahPlayer extends Player {
  constructor(game) {
    super(game, { name: 'Isaiah', hp: 420, look: CHARACTER_LOOKS.isaiah, auraLight: false });
    this.kit = 'isaiah';
    this.atkTable = IATK;
    this.radius = 0.45; this.height = 1.85;
    this.blockArc = -0.15; this.chipMul = 0.04;
    this.hitColor = AMBER;
    this.speaker = 'isaiah';
    this.overT = 0;
    this.domeCd = 0;
    this.dome = null;
    this.armor = 30;
    this.rig.setGlow(0.8, AMBER);
  }

  get F() { return ISAIAH_FORMS[this.overT > 0 ? 'overcharge' : 'base']; }
  get transformed() { return false; }
  get domeCost() { return Math.round(20 * this.costMul); }

  recalcStats() {
    super.recalcStats();
    this.maxHp = Math.round((this.baseHp + (this.level - 1) * 24) * (1 + 0.1 * (this.game.upgrades?.tier('suit') || 0)));
    if (this.hp > this.maxHp) this.hp = this.maxHp;
  }

  tickMeters(dt) {
    super.tickMeters(dt);
    this.domeCd -= dt;
    if (this.overT > 0) {
      this.overT -= dt;
      this.energy = Math.min(this.maxEnergy, this.energy + dt * 9);
      if (this.overT <= 0) { this.overT = 0; this.armor = 30; this.rig.setGlow(0.8, AMBER); this.game.popup('Overcharge faded'); }
    }
    this.tickDome(dt);
  }

  // ------------------------------------------------------------------ F: barrier dome
  tickPortalInput() {
    if (!this.pressed('portal')) return;
    const g = this.game;
    if (this.domeCd > 0) { g.popup(`Barrier Dome recharging (${Math.ceil(this.domeCd)}s)`, 'warn'); g.audio.play('ui_deny'); return; }
    if (!this.spend(this.domeCost)) return;
    this.castDome();
  }

  castDome() {
    const g = this.game;
    const tier = g.upgrades?.tier('matrix') || 0;
    if (this.dome) this.removeDome();
    const grp = new THREE.Group();
    const r = 4.6;
    const m1 = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    const m2 = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.01, 1), new THREE.MeshBasicMaterial({ color: 0xffc070, wireframe: true, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    m2.scale.y = 1;
    grp.add(m1, m2);
    grp.position.copy(this.pos);
    g.scene.add(grp);
    this.dome = { grp, m1, m2, r, t: 0, life: 6 + 1.5 * tier, pos: this.pos.clone() };
    this.domeCd = 14;
    this.action = { kind: 'cast', t: 0, dur: 0.4 };
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), AMBER, 0.5, r, 0.5);
    g.fx.flash(this.center, AMBER, 0.5, 3, 0.4, 0.6);
    g.audio.play('shield', { at: this.pos });
    g.events.emit('dome');
  }

  tickDome(dt) {
    const d = this.dome, g = this.game;
    for (const h of [this, g.companion]) if (h) h.dmgTakenMul = 1;
    if (!d) return;
    d.t += dt;
    const grow = Math.min(1, d.t / 0.25);
    const fade = Math.min(1, (d.life - d.t) / 0.5);
    d.grp.scale.setScalar(Math.max(0.01, grow));
    // fainter when the camera is inside, so the dome never hides the fight
    const cam = g.engine.camera.position;
    const inside = Math.hypot(cam.x - d.pos.x, cam.z - d.pos.z) < d.r && cam.y - d.pos.y < d.r;
    d.m1.material.opacity = (inside ? 0.035 : 0.09) * fade; d.m2.material.opacity = (inside ? 0.14 : 0.28) * fade;
    d.m2.rotation.y += dt * 0.4;
    // heroes inside take half damage
    for (const h of [this, g.companion]) {
      if (h?.alive && Math.hypot(h.pos.x - d.pos.x, h.pos.z - d.pos.z) < d.r && h.pos.y - d.pos.y < d.r) h.dmgTakenMul = 0.5;
    }
    // enemy projectiles break on the dome
    for (const p of g.projectiles.list) {
      if (p.team === 'hero' || p.life <= 0) continue;
      const dist = p.pos.distanceTo(d.pos);
      if (dist < d.r + 0.4 && p.pos.y >= d.pos.y - 0.5) {
        p.explode = 0; p.life = 0;
        g.fx.burst(p.pos, 10, 0xffc070, { speed: 5, size: 0.3 });
        g.audio.play('block', { at: p.pos, pitch: 1.2, vol: 0.5, minGap: 40 });
        g.events.emit('domeBlock');
      }
    }
    if (d.t >= d.life) this.removeDome();
  }

  removeDome() {
    const d = this.dome;
    if (!d) return;
    this.game.scene.remove(d.grp);
    d.m1.geometry.dispose(); d.m2.geometry.dispose(); d.m1.material.dispose(); d.m2.material.dispose();
    this.dome = null;
    for (const h of [this, this.game.companion]) if (h) h.dmgTakenMul = 1;
  }

  // ------------------------------------------------------------------ E: energy volley
  startBlast() {
    const g = this.game;
    if (!this.spend(16)) return;
    const tgt = this.lockTarget?.alive ? this.lockTarget : this.assistTarget(30);
    if (tgt) this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
    else this.yaw = g.camera.yaw;
    const others = hostiles(g, 'hero').filter((t) => t !== tgt && t.pos.distanceTo(this.pos) < 30).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos));
    this.action = { kind: 'blast', t: 0, dur: 0.5, fired: 0, targets: [tgt, others[0] || tgt, others[1] || tgt] };
    this.lastCombatT = g.time;
  }

  tickBlast(dt) {
    const a = this.action, g = this.game;
    this.rig.pose(sampleAnim(ANIMS.blast, Math.min(1, a.t / a.dur)), 30);
    this.physicsDamp(dt, 10);
    if (!this.grounded) this.vel.y = Math.max(this.vel.y, -1);
    const hand = this.rig.handPos('R');
    const times = [0.14, 0.22, 0.3];
    while (a.fired < 3 && a.t >= times[a.fired]) {
      const i = a.fired++;
      const t = a.targets[i];
      let dir;
      if (t?.alive) dir = t.center.sub(hand).normalize();
      else { dir = g.camera.aimDir(); if (dir.y < -0.3) dir.y = -0.3; dir.normalize(); }
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - 1) * 0.18);
      const over = this.overT > 0;
      g.projectiles.spawn({ pos: hand.clone(), vel: dir.multiplyScalar(32), team: 'hero', owner: this, dmg: over ? 24 : 18, radius: 0.5, size: 0.55, life: 2.2, color: over ? 0xffd27a : AMBER, explode: 1.8, destroy: 18, knock: 5, homing: t?.alive ? 3 : 0, target: t?.alive ? t : null });
      g.audio.play('energy', { at: this.pos, pitch: 1.25 + i * 0.1, vol: 0.6 });
      g.fx.flash(hand, AMBER, 0.15, 0.7, 0.15);
    }
    a.t += dt;
    if (a.t >= a.dur) this.action = null;
  }

  // ------------------------------------------------------------------ T: overcharge
  tryTransform() {
    const g = this.game;
    if (this.overT > 0) { g.popup(`Overcharged — ${Math.ceil(this.overT)}s left`); return; }
    if (this.charge < 100 && !g.freeTransform) { g.popup('Overcharge needs a full charge meter', 'warn'); g.audio.play('ui_deny'); return; }
    this.charge = 0;
    this.overT = 12;
    this.armor = ISAIAH_FORMS.overcharge.armor;
    this.rig.setGlow(2.8, 0xffd27a);
    this.action = { kind: 'cast', t: 0, dur: 0.6 };
    const c = this.center;
    g.fx.flash(c, 0xffd27a, 0.6, 5, 0.4);
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), AMBER, 0.6, 9, 0.6);
    g.fx.burst(c, 60, 0xffd8a0, { speed: 12, size: 0.5 });
    g.audio.play('transform', { pitch: 1.3, vol: 0.7 });
    g.popup('OVERCHARGE', 'perfect');
    g.events.emit('overcharge');
  }
  setForm() {
    this.form = 'base';
    this.rig.setGlow(this.overT > 0 ? 2.8 : 0.8, this.overT > 0 ? 0xffd27a : AMBER);
  }
  revert() {}

  // ------------------------------------------------------------------ R: bastion nova
  tryUltimate() {
    const g = this.game;
    if (this.ult < 100 && !g.infiniteEnergy) { g.popup('Ultimate not charged', 'warn'); g.audio.play('ui_deny'); return; }
    this.ult = 0;
    this.invuln = true;
    this.action = { kind: 'nova', t: 0, dur: 2.0, hitSet: new Set() };
    this.vel.set(0, 7, 0); this.grounded = false;
    g.audio.play('charge', { pitch: 0.7 });
    g.events.emit('ultimate', { kind: 'nova' });
  }

  tickNova(dt) {
    const a = this.action, g = this.game;
    a.t += dt;
    if (a.t < 0.7) {
      this.rig.pose(P.power(g.time), 16);
      this.vel.x = 0; this.vel.z = 0; this.vel.y = Math.max(this.vel.y - 18 * dt, 0.4);
      g.fx.aura(this.pos, 1.2, Math.random() < 0.5 ? AMBER : 0xffe0b0, 5, { h: 2.2, rise: 2 });
    } else if (!a.boom) {
      this.vel.y = -30;
      this.rig.pose(sampleAnim(ANIMS.slam, 0.6), 20);
      if (this.grounded || a.t > 1.2) {
        a.boom = true;
        const c = this.pos.clone().setY(this.pos.y + 0.8);
        blast(g, this, 'hero', c, 11, { dmg: 110, knock: 16, launch: 8, poise: 160, destroy: 80, type: 'heavy' }, a.hitSet);
        for (const h of [this, g.companion]) if (h?.alive) { h.shield = this.shieldMax * 1.4; h.shieldT = 9; }
        for (const p of g.projectiles.list) if (p.team !== 'hero' && p.pos.distanceTo(c) < 16) { p.explode = 0; p.life = 0; }
        g.fx.flash(c, 0xffd27a, 1, 11, 0.6);
        g.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), AMBER, 1, 22, 0.8);
        g.fx.ring(c, 0xffe0b0, 1, 14, 0.7, new THREE.Vector3(0, 1, 0));
        g.fx.burst(c, 140, 0xffd8a0, { speed: 22, size: 0.6 });
        g.fx.dust(this.pos, 3);
        g.fx.light(c, AMBER, 120, 0.8, 40);
        g.audio.play('explosion', { at: c, size: 1.6 });
        g.audio.play('shield', { at: c });
        g.shake(0.9, c); g.flash(0xffe0b0, 0.5);
        g.popup('BASTION NOVA — both heroes shielded', 'perfect');
      }
    } else {
      this.physicsDamp(dt, 8);
      this.rig.pose(P.victory(g.time), 10);
    }
    if (a.t >= a.dur && a.boom) { this.action = null; this.invuln = false; g.events.emit('ultimateEnd'); }
    else if (a.t >= a.dur + 1.5) { this.action = null; this.invuln = false; }
  }

  tickAction(dt) {
    if (this.action.kind === 'nova') return this.tickNova(dt);
    return super.tickAction(dt);
  }

  // counter: no portal step — a retaliation pulse around Isaiah
  startAttack(name) {
    super.startAttack(name);
    if (name === 'counter') { this.game.slowmo(0.35, 0.45); this.game.popup('RETALIATION', 'perfect'); this.counterT = 0; }
  }

  receive(hit) {
    const r = super.receive(hit);
    if (r === 'blocked' && this.blocking) this.energy = Math.min(this.maxEnergy, this.energy + 2.5); // guarding feeds him energy
    return r;
  }

  finish(dt) {
    super.finish(dt);
    const g = this.game;
    if (this.overT > 0 && this.alive && Math.random() < 0.7) g.fx.aura(this.pos, 0.6, Math.random() < 0.6 ? 0xffd27a : AMBER, 2, { h: 1.9, size: 1 });
  }

  respawn(pos, yaw) {
    super.respawn(pos, yaw);
    this.overT = 0; this.armor = 30;
    this.setForm('base');
  }

  abilityRows(g) {
    const en = g.infiniteEnergy ? 999 : this.energy;
    const c = g.companion;
    const teamOk = c.enabled && c.alive && !c.downed;
    return [
      { id: 'energy', k: 'E', label: 'Energy Volley', cost: '16', off: en < 16 },
      { id: 'blink', k: 'F', label: this.domeCd > 0 ? `Barrier Dome ${Math.ceil(this.domeCd)}s` : 'Barrier Dome', cost: String(this.domeCost), off: en < this.domeCost || this.domeCd > 0 },
      { id: 'dodge', k: '⇧', label: 'Dodge', off: this.dodgeCd > 0 },
      { id: 'transform', k: 'T', label: this.overT > 0 ? `Overcharged ${Math.ceil(this.overT)}s` : 'Overcharge', ready: this.overT <= 0 && (this.charge >= 100 || g.freeTransform), meter: this.overT > 0 ? this.overT / 12 : this.charge / 100 },
      { id: 'ultimate', k: 'R', label: 'Bastion Nova', ready: this.ult >= 100 || g.infiniteEnergy, meter: this.ult / 100 },
      { id: 'team', k: 'V', label: 'Supernova Breaker', ready: teamOk && (this.team2 >= 100 || g.infiniteEnergy), off: !teamOk, meter: this.team2 / 100 },
    ];
  }
}
