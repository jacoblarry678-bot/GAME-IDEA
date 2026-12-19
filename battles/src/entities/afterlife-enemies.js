import * as THREE from 'three';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';
import { Actor } from './actor.js';
import { rand } from '../core/util.js';

/**
 * Chapter 8 enemies (the Gaming Afterlife). Original designs for this
 * non-canon continuity.
 *  - Respawner: a figure made of a game's leftover save data. Knock it out and
 *    it leaves a blue respawn triangle behind; unless you break the triangle
 *    (one hit) it gets back up a few seconds later. Finishing it with an
 *    energy attack, in the Gaming Afterlife form or by knocking it into the
 *    void erases it for good.
 *  - Pixel Wisp: a flying scrap of a menu cursor. It phases out of existence
 *    every few seconds (it cannot be hit then) and fires triangle bolts.
 */
const BLUE = 0x38b6ff;

Object.assign(ENEMY_TYPES, {
  respawner: { name: 'Respawner', hp: 150, speed: 5.6, poise: 40, xp: 30, look: 'respawner', radius: 0.5, height: 1.9, attack: { anim: 'cross', range: 2.2, windup: 0.4, dur: 0.75, dmg: 15, knock: 4, cd: [0.9, 1.7] } },
  wisp: { name: 'Pixel Wisp', hp: 80, speed: 7, poise: 20, xp: 26, flying: true, hover: 4.2, attack: { range: 22, windup: 0.6, dmg: 12, cd: [1.5, 2.4], color: BLUE, tri: true, boltSpeed: 22 } },
});

// ------------------------------------------------------------------ Respawner
export class Respawner extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'respawner', opts);
    this.revived = !!opts.revived;
    if (this.revived) { this.maxHp = Math.round(this.maxHp * 0.6); this.hp = this.maxHp; }
    this.rig.setGlow?.(this.revived ? 0.4 : 1, BLUE);
  }
  die(hit) {
    const g = this.game;
    const pl = g.player;
    const erased = this.revived || this.voided || hit?.type === 'energy' || hit?.type === 'void' || (hit?.attacker === pl && (pl.form === 'afterlife' || pl.form === 'omnigod'));
    super.die(hit);
    g.fx.burst(this.center, 24, BLUE, { speed: 6, size: 0.35, tri: true });
    if (erased) {
      if (!this.revived) { g.profile.stat('respawnersErased'); g.events.emit('respawnerErased'); }
      return;
    }
    const tri = new RespawnTri(g, this.pos.clone(), { encounter: this.encounter, summonedBy: this.summonedBy });
    g.actors.push(tri);
    if (!g._respawnTip) { g._respawnTip = true; g.ui.hint('RESPAWNERS get back up. Break the blue triangle it left (one hit), or finish them with an energy attack — or in the Gaming Afterlife form — and they stay down.', 10); }
  }
}
Object.assign(ENEMY_CLASSES, { respawner: Respawner });

/** What a Respawner leaves behind: break it, or it respawns. */
export class RespawnTri extends Actor {
  constructor(game, pos, opts = {}) {
    super(game, { team: 'enemy', name: 'Respawn Triangle', hp: 1, radius: 0.7, height: 1.4, poise: 1 });
    this.type = 'respawnTri';
    this.T = { xp: 4 };
    this.isTri = true;
    this.flying = true;
    this.encounter = opts.encounter;
    this.summonedBy = opts.summonedBy || null;
    this.pos.copy(pos);
    this.t = 0;
    this.dur = opts.dur || 4;
    const root = new THREE.Group();
    this.mat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.8, 3), this.mat);
    m.position.y = 0.9; m.rotation.z = Math.PI / 2;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 3), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
    root.add(m, ring);
    this.tri = m; this.ring = ring;
    this.rig = { root, flash: () => {}, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.syncRig();
  }
  react() {}
  receive(hit) {
    if (!this.alive) return 'immune';
    if (hit.attacker?.team !== 'hero') return 'immune';
    this.shatter();
    return 'hit';
  }
  shatter() {
    const g = this.game;
    this.alive = false; this.removeMe = true;
    g.fx.burst(this.center, 30, 0xbfe8ff, { speed: 7, size: 0.3, tri: true });
    g.audio.play('crumble', { at: this.pos, pitch: 1.8, vol: 0.5 });
    g.profile.stat('trisBroken');
    g.profile.stat('respawnersErased');
    g.events.emit('triBroken');
    g.events.emit('respawnerErased');
  }
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (!this.alive) return;
    this.t += dt;
    const k = this.t / this.dur;
    this.tri.rotation.y += dt * (2 + k * 10);
    this.mat.opacity = 0.5 + 0.4 * Math.abs(Math.sin(g.time * (4 + k * 14)));
    this.ring.scale.setScalar(1 + k * 0.6);
    if (this.t >= this.dur) {
      this.alive = false; this.removeMe = true;
      const e = spawnAfterlife(g, 'respawner', this.pos.clone(), { revived: true, encounter: this.encounter, summonedBy: this.summonedBy });
      if (this.summonedBy) e.summonedBy = this.summonedBy;
      g.fx.burst(this.center, 30, BLUE, { speed: 6, size: 0.35, tri: true, up: 1 });
      g.audio.play('portalEnter', { at: this.pos, pitch: 1.6, vol: 0.5 });
      g.popup('A Respawner got back up', 'warn');
    }
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

// ------------------------------------------------------------------ Pixel Wisp
export class PixelWisp extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'wisp', opts);
    const r = this.rig;
    r.coreMat?.color.set(0x0a2450);
    r.eyeMat?.emissive.set(0xffffff);
    r.bladeMat?.emissive.set(BLUE); r.bladeMat?.color.set(0x14306a);
    this.phaseT = rand(2, 4);
    this.phased = false;
  }
  update(dt) {
    const g = this.game;
    if (this.alive && this.spawnT <= 0) {
      this.phaseT -= dt;
      if (this.phaseT <= 0) {
        this.phased = !this.phased;
        this.phaseT = this.phased ? 1.2 : rand(2.6, 3.8);
        this.untargetable = this.phased;
        if (this.phased) { this.attack = null; g.fx.burst(this.center, 10, BLUE, { speed: 4, size: 0.25, tri: true }); }
        g.audio.play('blip', { at: this.pos, pitch: this.phased ? 1.8 : 1.4, vol: 0.25, minGap: 120 });
      }
      this.rig.root.visible = !this.phased || Math.sin(g.time * 40) > 0.6;
    }
    super.update(dt);
  }
  die(hit) {
    this.phased = false; this.untargetable = false; this.rig.root.visible = true;
    super.die(hit);
    this.game.fx.burst(this.center, 26, BLUE, { speed: 7, size: 0.3, tri: true });
    this.game.profile.stat('wispsDown');
    this.game.events.emit('wispDown');
  }
}
Object.assign(ENEMY_CLASSES, { wisp: PixelWisp });

/** Spawn a Chapter 8 enemy at a point. */
export function spawnAfterlife(game, type, pos, opts = {}) {
  return game.spawnEnemy(type, pos, opts);
}
