import * as THREE from 'three';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';
import { Actor } from './actor.js';
import { P } from './rig.js';
import { rand } from '../core/util.js';

/**
 * Chapter 4 enemies (the Forgotten Dimension). They register themselves in the
 * shared enemy tables, so the game spawns them like any other type.
 *  - Null: an entity that was never rendered. Physical hits pass straight
 *    through its wireframe; an energy hit renders it for a few seconds, and
 *    while rendered it can be hurt by anything.
 *  - Sand Soldier: the Storm Sand King's guard. When its target keeps its
 *    distance it burrows, travels under the sand (a moving dust trail) and
 *    erupts under them after a telegraphed ring.
 */
Object.assign(ENEMY_TYPES, {
  null: { name: 'Null', hp: 85, speed: 5.6, poise: 20, xp: 26, look: 'nullForm', attack: { anim: 'claw', range: 2.0, windup: 0.45, dur: 0.75, dmg: 15, knock: 3, cd: [1.1, 2.0] } },
  sandsoldier: { name: 'Sand Soldier', hp: 150, speed: 4.8, poise: 46, xp: 34, look: 'sandSoldier', radius: 0.5, attack: { anim: 'heavySwing', range: 2.5, windup: 0.55, dur: 1.0, dmg: 18, knock: 6, cd: [1.4, 2.4] } },
});

const WIRE = 0x9ad0ff, SAND = 0xc8a868, SANDGLOW = 0xffb040;
export const RENDER_TIME = 6;

export class NullEnemy extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'null', opts);
    this.renderT = 0;
    this.rig.wireify(WIRE);
    this.stepCd = rand(2, 4);
  }

  get rendered() { return this.renderT > 0; }

  receive(hit) {
    const g = this.game;
    if (this.alive && this.iframes <= 0 && !this.rendered) {
      if (hit.type !== 'energy') {
        // the hit passes straight through the wireframe
        g.fx.burst(this.center, 6, WIRE, { speed: 3, size: 0.25, tri: true });
        g.audio.play('block', { at: this.pos, pitch: 1.8, vol: 0.35, minGap: 60 });
        if (hit.attacker === g.player && (!g._nullTip || g.time - g._nullTip > 8)) { g._nullTip = g.time; g.popup('Unrendered — hit Nulls with energy (E) first', 'warn'); }
        return 'immune';
      }
      this.renderNow();
    }
    return super.receive(hit);
  }

  /** Become real for a few seconds (energy hits, Spencer's drone, the King's storm…). */
  renderNow(dur = RENDER_TIME) {
    const g = this.game;
    const fresh = !this.rendered;
    this.renderT = Math.max(this.renderT, dur);
    if (!fresh) return;
    this.rig.unwire();
    g.fx.burst(this.center, 24, 0xe8f4ff, { speed: 6, size: 0.35, tri: true });
    g.fx.flash(this.center, 0xcfe8ff, 0.3, 2, 0.25);
    g.audio.play('portalOpen', { at: this.pos, pitch: 1.9, vol: 0.35, minGap: 60 });
    g.events.emit('nullRendered', this);
  }

  update(dt) {
    const g = this.game;
    if (this.alive && this.renderT > 0) {
      this.renderT -= dt;
      if (this.renderT <= 0) { this.rig.wireify(WIRE); g.fx.burst(this.center, 10, WIRE, { speed: 4, size: 0.25, tri: true }); }
      else if (this.renderT < 1.2) this.rig.root.visible = Math.sin(g.time * 30) > -0.6;
    } else this.rig.root.visible = true;
    // unrendered Nulls skip short distances sideways, like a frame that did not load
    if (this.alive && !this.rendered && this.spawnT <= 0 && !this.attack && this.state === 'idle' && this.target) {
      this.stepCd -= dt;
      if (this.stepCd <= 0) {
        this.stepCd = rand(2.5, 4.5);
        const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(rand(-1, 1) < 0 ? -1.8 : 1.8);
        const p = this.pos.clone().add(side);
        const gy = g.col.groundHeight(p.x, p.z, this.pos.y + 0.6, 0.4);
        if (Math.abs(gy - this.pos.y) < 0.4) { g.fx.burst(this.center, 8, WIRE, { speed: 3, size: 0.2, tri: true }); this.pos.set(p.x, gy, p.z); }
      }
    }
    super.update(dt);
  }
}

export class SandSoldier extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'sandsoldier', opts);
    this.burrowCd = rand(2.5, 5);
    this.dig = null;
    this.rig.setGlow(0.9, SANDGLOW);
  }

  update(dt) {
    if (this.dig && this.alive) { this.tickDig(dt); return; }
    super.update(dt);
    if (!this.alive || this.spawnT > 0) return;
    this.burrowCd -= dt;
    const t = this.target;
    if (this.burrowCd <= 0 && t?.alive && !this.attack && this.state === 'idle' && this.grounded) {
      const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      if (d > 6 && d < 26 && Math.abs(t.pos.y - this.pos.y) < 1) this.startDig();
      else this.burrowCd = 1;
    }
  }

  startDig() {
    const g = this.game;
    this.releaseToken();
    this.dig = { t: 0, phase: 'sink' };
    this.untargetable = true;
    this.vel.set(0, 0, 0);
    g.fx.dust(this.pos, 0.8, SAND);
    g.audio.play('crumble', { at: this.pos, pitch: 1.4, vol: 0.5, minGap: 80 });
  }

  tickDig(dt) {
    const g = this.game, D = this.dig;
    this.tickCommon(dt);
    D.t += dt;
    if (D.phase === 'sink') {
      const k = Math.min(1, D.t / 0.5);
      this.rig.pose(P.land(), 10);
      this.rig.update(dt);
      this.rig.root.position.set(this.pos.x, this.pos.y - k * 2.2, this.pos.z);
      if (Math.random() < 0.5) g.fx.dust(this.pos, 0.3, SAND);
      if (k >= 1) { D.phase = 'move'; D.t = 0; this.rig.root.visible = false; }
      return;
    }
    if (D.phase === 'move') {
      const t = this.target?.alive ? this.target : g.player;
      const to = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z);
      const d = to.length();
      if (d > 0.5) {
        to.normalize();
        const nx = this.pos.x + to.x * 10 * dt, nz = this.pos.z + to.z * 10 * dt;
        const gy = g.col.groundHeight(nx, nz, this.pos.y + 0.6, 0.3);
        // never tunnel off the edge of the world: surface where you are instead
        if (Math.abs(gy - this.pos.y) < 0.7) { this.pos.x = nx; this.pos.z = nz; this.pos.y = gy; } else D.t = 99;
      }
      if (Math.random() < dt * 14) g.fx.dust(this.pos, 0.35, SAND);
      if (D.t > 1.3 || d < 1.5) {
        D.phase = 'tele'; D.t = 0;
        D.at = this.pos.clone();
        g.hazards.burst({ pos: D.at, r: 2.4, delay: 0.8, color: SANDGLOW, owner: this, spec: { dmg: 17, knock: 5, launch: 7, poise: 40, type: 'heavy' } });
        g.audio.play('rumble', { at: D.at, vol: 0.5, minGap: 100 });
      }
      return;
    }
    if (Math.random() < dt * 10) g.fx.dust(D.at, 0.4, SAND);
    if (D.t >= 0.8) {
      this.pos.copy(D.at);
      this.vel.set(0, 7, 0); this.grounded = false;
      this.rig.root.visible = true;
      this.untargetable = false;
      this.dig = null;
      this.burrowCd = rand(5, 8);
      this.cd = 0.6;
      g.fx.dust(this.pos, 1, SAND);
      this.syncRig();
    }
  }

  die(hit) {
    if (this.dig) { this.dig = null; this.rig.root.visible = true; this.untargetable = false; }
    super.die(hit);
  }
}

Object.assign(ENEMY_CLASSES, { null: NullEnemy, sandsoldier: SandSoldier });

/**
 * Boadie's ward line (Chapter 4 story): a hero-team target the Sand King's
 * soldiers try to break. It never dies; its hp is the ward's integrity and the
 * mission reacts when it runs out.
 */
export class WardPost extends Actor {
  constructor(game, pos) {
    super(game, { team: 'hero', name: 'Boadie\'s Ward', hp: 100, radius: 1.4, height: 2.4, poise: 9999 });
    this.isWardPost = true;
    this.pos.copy(pos);
    this.hitT = 0;
  }
  receive(hit) {
    if (!this.alive) return 'immune';
    this.hp = Math.max(0, this.hp - (hit.dmg || 0) * 0.55);
    this.hitT = 0.25;
    const g = this.game;
    g.fx.burst(this.center, 8, 0x7affa0, { speed: 4, size: 0.3, tri: true });
    g.audio.play('shield', { at: this.pos, pitch: 1.3, vol: 0.5 });
    g.events.emit('wardHit', this);
    return 'hit';
  }
  react() {}
  update(dt) {
    this.vel.set(0, 0, 0);
    this.hitT = Math.max(0, this.hitT - dt);
    const dome = this.game.forgotten?.wardDome;
    if (dome?.visible) dome.material.color.setHex(this.hitT > 0 ? 0xffffff : this.hp < 35 ? 0xff9a7a : 0x7affa0);
  }
  dispose() {
    const dome = this.game.forgotten?.wardDome;
    if (dome) dome.material.color.setHex(0x7affa0);
  }
}
