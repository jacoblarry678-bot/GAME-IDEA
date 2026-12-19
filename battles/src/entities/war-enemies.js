import * as THREE from 'three';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';
import { blast } from '../combat/combat.js';
import { rand, damp } from '../core/util.js';
import { P } from './rig.js';

/**
 * Chapter 9 fighters (the Convergence). Original designs for this non-canon
 * continuity.
 *  - War Variant: an alternate-timeline Colton who signed up with Variant
 *    Prime's army. Alone it is an ordinary soldier; three or more together
 *    RALLY (orange visor glow) and shrug off light hits.
 *  - Variant Captain: a heavier Variant with a ground-smash; leads squads.
 *  - Reality Splicer: a flying drone that stitches a scrap of another world
 *    onto the ground under its target: a telegraphed patch that bursts.
 *  - Champions (allies): friends from earlier chapters who join the alliance
 *    when you capture their front. They fight on your side, never die (they
 *    fall back for a while and return) and give no experience.
 *
 * Every fighter here can carry a FACTION. Enemies on different factions
 * attack each other as well as you (see hostiles() in combat.js).
 */
const ORANGE = 0xff5a2a;
const WORLD_COLORS = [0xa060ff, 0xc8ccd8, 0xffb04a, 0x7aff6a, 0xffd23a, 0x38b6ff];

Object.assign(ENEMY_TYPES, {
  warVariant: { name: 'War Variant', hp: 140, speed: 5.8, poise: 34, xp: 32, look: 'warVariant', attack: { anim: 'cross', range: 2.2, windup: 0.38, dur: 0.72, dmg: 16, knock: 4, cd: [0.9, 1.8] } },
  warCaptain: { name: 'Variant Captain', hp: 380, speed: 4.8, poise: 120, armor: 18, xp: 75, look: 'warCaptain', radius: 0.6, height: 2.3, attack: { anim: 'smash', range: 3.0, windup: 0.85, dur: 1.3, dmg: 26, aoe: 3.2, unblockable: true, cd: [2.2, 3.2] } },
  splicer: { name: 'Reality Splicer', hp: 95, speed: 6.4, poise: 22, xp: 34, flying: true, hover: 5, attack: { range: 24, windup: 0.7, dmg: 12, cd: [1.6, 2.6], color: 0xffffff, boltSpeed: 22 } },
});

// ------------------------------------------------------------------ War Variant
export class WarVariant extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, type, opts);
    this.faction = opts.faction ?? 'variant';
    this.baseArmor = this.armor;
    this.rallied = false;
    this.rallyT = rand(0, 0.5);
  }
  update(dt) {
    if (this.alive && this.spawnT <= 0) {
      this.rallyT -= dt;
      if (this.rallyT <= 0) {
        this.rallyT = 0.5;
        let n = 0;
        for (const o of this.game.actors) if (o !== this && o.alive && o.faction === this.faction && o.team === this.team && (o.type === 'warVariant' || o.type === 'warCaptain') && o.pos.distanceTo(this.pos) < 9) n++;
        const was = this.rallied;
        this.rallied = n >= 2;
        this.armor = this.rallied ? Math.max(this.baseArmor, 22) : this.baseArmor;
        this.rig.setGlow?.(this.rallied ? 1.8 : 0.6);
        if (this.rallied && !was && this.team === 'enemy' && !this.game._rallyTip && this.pos.distanceTo(this.game.player.pos) < 24) {
          this.game._rallyTip = true;
          this.game.ui.hint('WAR VARIANTS RALLY in groups of three or more (orange glow) and ignore light hits. Split them up, use heavy attacks, or break the group with an energy attack.', 10);
        }
      }
      if (this.rallied && Math.random() < dt * 3) this.game.fx.aura(this.pos, 0.6, ORANGE, 1, { h: this.height, rise: 0.5 });
    }
    super.update(dt);
  }
  die(hit) {
    super.die(hit);
    this.game.fx.burst(this.center, 22, ORANGE, { speed: 6, size: 0.3, tri: true });
    if (this.team === 'enemy') { this.game.profile.stat('variantsDown'); this.game.events.emit('variantDown', this); }
  }
}
Object.assign(ENEMY_CLASSES, { warVariant: WarVariant, warCaptain: WarVariant });

// ------------------------------------------------------------------ Reality Splicer
export class RealitySplicer extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'splicer', opts);
    this.faction = opts.faction ?? 'variant';
    const r = this.rig;
    r.coreMat?.color.set(0x1a1a22);
    r.eyeMat?.emissive.set(0xffffff);
    r.bladeMat?.emissive.set(0xffd98a); r.bladeMat?.color.set(0x3a3020);
    this.patchT = rand(3, 5);
  }
  update(dt) {
    const g = this.game;
    if (this.alive && this.spawnT <= 0 && this.target?.alive && !['hitstun', 'down', 'launched'].includes(this.state)) {
      this.patchT -= dt;
      if (this.patchT <= 0 && this.pos.distanceTo(this.target.pos) < 26) {
        this.patchT = rand(5, 7.5);
        const c = WORLD_COLORS[Math.floor(rand(0, 6))];
        const at = this.target.pos.clone().add(this.target.vel.clone().multiplyScalar(0.4));
        g.hazards.burst({ pos: at, r: 3, delay: 1.3, color: c, owner: this, spec: { dmg: 18, knock: 6, poise: 40, type: 'energy' } });
        g.fx.beam(this.center, at.clone().setY(at.y + 0.2), 0.08, c, 0.4);
        g.audio.play('glitch', { at: this.pos, pitch: 1.4, vol: 0.4, minGap: 120 });
        if (!g._spliceTip && this.team === 'enemy' && this.pos.distanceTo(g.player.pos) < 30) { g._spliceTip = true; g.ui.hint('REALITY SPLICERS stitch a scrap of another world under you. Step out of the coloured patch before it fills.', 8); }
      }
    }
    super.update(dt);
  }
  die(hit) {
    super.die(hit);
    this.game.fx.burst(this.center, 26, 0xffd98a, { speed: 7, size: 0.3, tri: true });
    if (this.team === 'enemy') { this.game.profile.stat('splicersDown'); this.game.events.emit('splicerDown', this); }
  }
}
Object.assign(ENEMY_CLASSES, { splicer: RealitySplicer });

// ------------------------------------------------------------------ Champions (allies)
/** Who can fight beside you, and how. */
export const CHAMPION_TYPES = {
  raylee: { name: 'Raylee', look: 'raylee', color: 0xfff0a0, anim: 'palm', sig: 'Light Lance' },
  king: { name: 'Storm Sand King', look: 'sandKing', color: 0xffc040, anim: 'smash', sig: 'Sandstorm', radius: 0.7, height: 2.6 },
  brady: { name: 'Brady', look: 'brady', color: 0xffd070, anim: 'heavySwing', sig: 'Temple Guard' },
  queen: { name: 'Fungus Queen', look: 'fungusQueen', color: 0x7aff6a, anim: 'claw', sig: 'Bloom' },
  gavin: { name: 'Gavin', look: 'gavin', color: 0x9aff3a, anim: 'spinKick', sig: 'Prize Spin' },
  omni: { name: 'Alt. Omnipotent Colton', look: 'omniColton', color: 0xffffff, anim: 'blast', sig: 'Triangle Rain' },
};
for (const [id, C] of Object.entries(CHAMPION_TYPES)) {
  ENEMY_TYPES['ally_' + id] = { name: C.name, hp: 900, speed: 6.6, poise: 200, armor: 20, xp: 0, look: C.look, radius: C.radius ?? 0.5, height: C.height ?? 1.9, attack: { anim: C.anim, range: 2.5, windup: 0.32, dur: 0.66, dmg: 24, knock: 6, cd: [0.6, 1.2] } };
}

export class Champion extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, type, opts);
    this.champ = type.slice(5);
    this.C = CHAMPION_TYPES[this.champ];
    this.team = 'hero';
    this.faction = null;
    this.isAlly = true;
    this.aggro = 36;
    this.sigT = rand(4, 7);
    this.koT = 0;
    this.rig.setGlow?.(0.8);
  }
  pickTarget() {
    // stay near Colton, and go for whatever is closest to him
    const g = this.game, pl = g.player;
    let best = null, bd = 1e9;
    for (const a of g.actors) {
      if (!a.alive || a.untargetable || a.team === 'hero' || a.isTri) continue;
      const d = a.pos.distanceTo(this.pos) + a.pos.distanceTo(pl.pos) * 0.5;
      if (a.pos.distanceTo(this.pos) < this.aggro && d < bd) { bd = d; best = a; }
    }
    return best;
  }
  idle(dt) {
    // follow Colton when there is nothing to fight
    const pl = this.game.player;
    const d = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    if (d > 6) {
      this.faceTowards(pl.pos.x, pl.pos.z, damp(8, dt));
      const s = this.T.speed * (d > 16 ? 1.5 : 1);
      this.vel.x += ((pl.pos.x - this.pos.x) / d * s - this.vel.x) * damp(6, dt);
      this.vel.z += ((pl.pos.z - this.pos.z) / d * s - this.vel.z) * damp(6, dt);
      if (d > 45) { this.pos.copy(pl.pos).add(new THREE.Vector3(rand(-3, 3), 0, rand(-3, 3))); this.vel.set(0, 0, 0); }
    } else super.idle(dt);
  }
  requestToken() { return true; }
  update(dt) {
    const g = this.game;
    if (this.koT > 0) {
      this.koT -= dt;
      this.tickCommon(dt);
      this.physicsDamp(dt, 6); this.physics(dt);
      this.rig.pose(P.down(), 10); this.rig.update(dt); this.syncRig();
      this.rig.root.visible = Math.sin(g.time * 10) > -0.4;
      if (this.koT <= 0) {
        this.untargetable = false; this.rig.root.visible = true;
        this.hp = Math.round(this.maxHp * 0.6); this.setState('idle');
        g.fx.burst(this.center, 30, this.C.color, { speed: 6, size: 0.35, tri: true, up: 1 });
        g.popup(`${this.C.name} is back in the fight`, 'perfect');
      }
      return;
    }
    if (this.alive && this.spawnT <= 0 && this.target?.alive && !this.attack && this.state === 'idle') {
      this.sigT -= dt;
      if (this.sigT <= 0 && this.pos.distanceTo(this.target.pos) < 7) { this.sigT = rand(6, 9); this.signature(); }
    }
    super.update(dt);
  }
  /** Each champion's own move: a big hit around them (hurts enemies only). */
  signature() {
    const g = this.game, c = this.target.pos.clone();
    const col = this.C.color;
    const at = this.champ === 'raylee' || this.champ === 'omni' ? c : this.pos.clone();
    const r = this.champ === 'king' ? 6 : this.champ === 'queen' ? 5 : 4;
    blast(g, this, 'hero', at.clone().setY(at.y + 0.8), r, { dmg: 34, knock: 9, launch: this.champ === 'gavin' ? 8 : 0, poise: 70, type: 'energy' });
    g.fx.ring(at.clone().setY(at.y + 0.15), col, 0.4, r * 1.3, 0.5);
    g.fx.burst(at.clone().setY(at.y + 1), 40, col, { speed: 9, size: 0.4, tri: this.champ === 'omni', up: 1 });
    if (this.champ === 'raylee' || this.champ === 'omni') g.fx.beam(at.clone().setY(at.y + 30), at, 0.6, col, 0.35);
    g.audio.play(this.champ === 'king' ? 'roar' : 'bolt', { at: this.pos, pitch: 1.1, vol: 0.5, minGap: 200 });
    this.rig.pose(P.power(g.time), 20);
  }
  die(hit) {
    // champions are never killed: they fall back for a while and return
    const g = this.game;
    this.alive = true; this.hp = 1;
    this.koT = 14; this.untargetable = true;
    this.attack = null; this.releaseToken(); this.target = null;
    this.setState('down');
    g.popup(`${this.C.name} fell back — returning in 14 s`, 'warn');
    g.profile.stat('alliesDowned');
    g.events.emit('allyDown', this);
  }
  receive(hit) {
    if (this.koT > 0) return 'immune';
    return super.receive(hit);
  }
}
for (const id of Object.keys(CHAMPION_TYPES)) ENEMY_CLASSES['ally_' + id] = Champion;

/** Spawn a Chapter 9 fighter (enemy or ally) at a point. */
export function spawnWar(game, type, pos, opts = {}) {
  const e = game.spawnEnemy(type, pos, opts);
  if (opts.faction !== undefined && e.team === 'enemy') e.faction = opts.faction;
  return e;
}
export function spawnChampion(game, id, pos) {
  const e = game.spawnEnemy('ally_' + id, pos, { fromRift: false });
  e.yaw = game.player.yaw;
  return e;
}
