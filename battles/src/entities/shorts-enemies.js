import * as THREE from 'three';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';
import { Actor } from './actor.js';
import { melee } from '../combat/combat.js';
import { rand, damp } from '../core/util.js';

/**
 * Chapter 7 enemies (the Animated Shorts Universe). Original designs for this
 * non-canon continuity.
 *  - Wind-up Bot: Ezra Industries security, a tin toy with a key in its back.
 *    Every attack uses up some of its spring; when it runs down it stops to
 *    rewind for a few seconds and takes double damage while it does.
 *  - Box Mimic: looks like a mystery box until you get close (or open it).
 *    Real boxes sit still; mimics breathe. It hops after you and bites.
 *  - Cartoon Chicken: what comes out of the wrong kind of box. Quick, weak,
 *    and it pecks.
 */
const YELLOW = 0xffd040, PINK = 0xff5ad8;

Object.assign(ENEMY_TYPES, {
  windupBot: { name: 'Wind-up Bot', hp: 210, speed: 4.8, poise: 70, xp: 42, look: 'windupBot', radius: 0.6, height: 2.1, armor: 12, attack: { anim: 'cross', range: 2.3, windup: 0.45, dur: 0.85, dmg: 16, knock: 5, cd: [0.7, 1.4] } },
});

// ------------------------------------------------------------------ Wind-up Bot
export class WindupBot extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'windupBot', opts);
    this.wind = 1;
    this.rewindT = 0;
    this.rig.setGlow?.(0.8, YELLOW);
  }
  get rewinding() { return this.rewindT > 0; }
  startAttack() { super.startAttack(); this.wind -= 0.34; }
  react(hit) { if (this.rewindT > 0) return; super.react(hit); }
  receive(hit) {
    const g = this.game;
    if (this.alive && this.rewindT > 0 && !this.untargetable) {
      hit.dmg *= 2;
      if (hit.attacker === g.player && (!g._windTip || g.time - g._windTip > 10)) { g._windTip = g.time; g.popup('REWINDING — double damage', 'perfect'); }
    }
    return super.receive(hit);
  }
  update(dt) {
    const g = this.game;
    if (this.alive && this.spawnT <= 0) {
      if (this.rewindT > 0) {
        this.rewindT -= dt;
        this.state = 'hitstun';
        this.stun = Math.max(this.stun || 0, 0.1);
        this.attack = null;
        if (this.rig.windKey) this.rig.windKey.rotation.z -= dt * 16;
        if (Math.random() < dt * 6) g.fx.aura(this.pos.clone().setY(this.pos.y + 1.6), 0.4, YELLOW, 1, { h: 0.4, rise: 1 });
        if (this.rewindT <= 0) { this.wind = 1; this.stun = 0; this.rig.setGlow?.(0.8, YELLOW); g.audio.play('charge', { at: this.pos, pitch: 2.2, vol: 0.3 }); }
      } else if (this.wind <= 0 && !this.attack && this.state === 'idle') {
        this.rewindT = 3;
        this.releaseToken();
        this.rig.setGlow?.(0.1, YELLOW);
        g.audio.play('charge', { at: this.pos, pitch: 0.6, vol: 0.4 });
        g.events.emit('botRewind');
        if (!g._rewindTip) { g._rewindTip = true; g.popup('A Wind-up Bot ran down — hit it while it rewinds', 'info'); }
      } else if (this.rig.windKey) this.rig.windKey.rotation.z += dt * (2 + this.wind * 5);
    }
    super.update(dt);
  }
  die(hit) {
    const g = this.game;
    super.die(hit);
    if (this.rewindT > 0) { g.profile.stat('botsUnwound'); g.events.emit('botUnwound'); }
    g.fx.burst(this.center, 18, YELLOW, { speed: 6, size: 0.3 });
    g.audio.play('dodge', { at: this.pos, pitch: 2.4, vol: 0.4 });
  }
}

Object.assign(ENEMY_CLASSES, { windupBot: WindupBot });

// ------------------------------------------------------------------ shared box look
let _boxTex = null;
export function boxTexture() {
  if (_boxTex) return _boxTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#7a3ac8'; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = '#1a1020'; x.lineWidth = 5; x.strokeRect(2.5, 2.5, 59, 59);
  x.fillStyle = '#ffe04a'; x.fillRect(28, 0, 8, 64);
  x.fillStyle = '#9aff3a'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 32, 35);
  _boxTex = new THREE.CanvasTexture(c); _boxTex.colorSpace = THREE.SRGBColorSpace;
  return _boxTex;
}

// ------------------------------------------------------------------ Box Mimic
export class BoxMimic extends Actor {
  constructor(game, pos, opts = {}) {
    super(game, { team: 'enemy', name: 'Box Mimic', hp: Math.round(130 * (opts.hpMul ?? 1)), radius: 0.7, height: 1.3, poise: 40 });
    this.type = 'mimic';
    this.T = { xp: 32 };
    this.isMimic = true;
    this.encounter = opts.encounter;
    this.summonedBy = opts.summonedBy || null;
    this.pos.copy(pos);
    this.pos.y = game.col.groundHeight(pos.x, pos.z, pos.y + 1.5, 0.3);
    this.disguised = !!opts.disguised;
    this.untargetable = this.disguised;
    this.hopT = rand(0.3, 0.8);
    this.biteT = 0;
    this.cd = 0.8;
    const root = new THREE.Group();
    this.mat = new THREE.MeshToonMaterial({ map: boxTexture(), emissive: 0x000000 });
    const ink = new THREE.MeshBasicMaterial({ color: 0x141018, side: THREE.BackSide });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 1.2), this.mat); body.position.y = 0.35;
    const bodyInk = new THREE.Mesh(body.geometry, ink); bodyInk.scale.set(1.08, 1.12, 1.08); body.add(bodyInk);
    const lid = new THREE.Group(); lid.position.set(0, 0.7, -0.6);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), this.mat); lidM.position.set(0, 0.25, 0.6);
    const lidInk = new THREE.Mesh(lidM.geometry, ink); lidInk.scale.set(1.08, 1.14, 1.08); lidM.add(lidInk);
    lid.add(lidM);
    // teeth and a tongue, hidden while the lid is shut
    const toothMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.teeth = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 4), toothMat);
      t.position.set(-0.4 + i * 0.2, 0.62, 0.55); t.rotation.x = Math.PI;
      this.teeth.add(t);
    }
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: PINK }));
    tongue.scale.set(1, 0.35, 1.4); tongue.position.set(0, 0.68, 0.2);
    this.teeth.add(tongue);
    root.add(body, lid, this.teeth);
    this.lid = lid; this.body = body;
    this.flashT = 0;
    this.rig = { root, flash: (c) => { this.mat.emissive.set(c); this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.setOpen(this.disguised ? 0 : 0.4);
    this.syncRig();
  }
  setOpen(k) { this.lid.rotation.x = -k * 1.1; this.teeth.visible = k > 0.05; }
  reveal() {
    if (!this.disguised) return;
    const g = this.game;
    this.disguised = false;
    this.untargetable = false;
    this.cd = 0.5;
    g.popup('IT\'S A MIMIC!', 'warn');
    g.audio.play('roar', { at: this.pos, pitch: 2.2, vol: 0.5 });
    g.fx.burst(this.center, 16, PINK, { speed: 5, size: 0.35 });
    g.events.emit('mimicRevealed');
  }
  react(hit) {
    if (this.disguised) this.reveal();
    const dir = hit.dir || new THREE.Vector3();
    this.vel.x = dir.x * (hit.knock || 3); this.vel.z = dir.z * (hit.knock || 3);
    this.vel.y = Math.max(this.vel.y, 3);
    this.grounded = false;
    this.cd = Math.max(this.cd, 0.4);
  }
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.mat.emissive.set(0x000000); }
    if (!this.alive) {
      this.deadT = (this.deadT || 0) + dt;
      this.rig.root.scale.setScalar(Math.max(0.01, 1 - this.deadT * 2.5));
      if (this.deadT > 0.4) this.removeMe = true;
      return;
    }
    const pl = g.player;
    if (this.disguised) {
      // a mimic breathes; a real box does not
      const k = 1 + Math.sin(g.time * 2.4 + this.id) * 0.035;
      this.body.scale.set(k, 1 / k, k);
      if (pl.alive && pl.pos.distanceTo(this.pos) < 3.2) this.reveal();
      this.physicsDamp(dt);
      this.physics(dt);
      this.syncRig();
      return;
    }
    const t = g.assists?.decoyFor(this.pos, 30) || (pl.alive ? pl : g.companion?.alive ? g.companion : null);
    this.cd -= dt;
    if (t) {
      const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      this.faceTowards(t.pos.x, t.pos.z, damp(8, dt));
      if (this.biteT > 0) {
        this.biteT -= dt;
        this.setOpen(this.biteT > 0.2 ? 1 : this.biteT * 5);
        if (this.biteT < 0.25 && !this.bit) { this.bit = true; melee(g, this, { range: 1.7, arc: 2.2, dmg: 14, knock: 5, poise: 30 }); g.audio.play('swing', { at: this.pos, pitch: 1.8, vol: 0.5 }); }
      } else if (d < 1.9 && this.cd <= 0 && this.grounded) {
        this.biteT = 0.55; this.bit = false; this.cd = rand(1.1, 1.7);
        g.audio.play('charge', { at: this.pos, pitch: 1.8, vol: 0.3 });
      } else if (this.grounded) {
        this.setOpen(0.25 + Math.sin(g.time * 10) * 0.1);
        this.hopT -= dt;
        if (this.hopT <= 0 && d > 1.6) {
          this.hopT = rand(0.45, 0.7);
          const dir = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
          this.vel.set(dir.x * 6, 6.5, dir.z * 6);
          this.grounded = false;
          g.audio.play('land', { at: this.pos, pitch: 1.8, vol: 0.25, minGap: 80 });
        } else this.physicsDamp(dt);
      }
    } else this.physicsDamp(dt);
    this.physics(dt);
    this.syncRig();
  }
  physicsDamp(dt) { if (this.grounded) { const f = Math.exp(-8 * dt); this.vel.x *= f; this.vel.z *= f; } }
  die(hit) {
    const g = this.game;
    super.die(hit);
    g.fx.burst(this.center, 40, PINK, { speed: 8, size: 0.35, tri: true });
    g.fx.burst(this.center, 30, 0x9aff3a, { speed: 6, size: 0.3 });
    g.audio.play('crumble', { at: this.pos, pitch: 1.9, vol: 0.5 });
    g.profile.stat('mimicsBeaten'); g.events.emit('mimicBeaten');
    g.onEnemyKilled(this, hit);
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

// ------------------------------------------------------------------ Cartoon Chicken
export class ToonChicken extends Actor {
  constructor(game, pos, opts = {}) {
    super(game, { team: 'enemy', name: 'Chicken', hp: Math.round(34 * (opts.hpMul ?? 1)), radius: 0.4, height: 0.9, poise: 5 });
    this.type = 'chicken';
    this.T = { xp: 6 };
    this.isChicken = true;
    this.encounter = opts.encounter;
    this.summonedBy = opts.summonedBy || null;
    this.pos.copy(pos);
    this.pos.y = game.col.groundHeight(pos.x, pos.z, pos.y + 1.5, 0.3);
    this.cd = rand(0.4, 1);
    this.peckT = 0;
    this.runPh = rand(0, 6);
    const root = new THREE.Group();
    this.mat = new THREE.MeshToonMaterial({ color: 0xffffff });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), this.mat); body.scale.set(1, 0.85, 1.25); body.position.y = 0.55;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), this.mat); head.position.set(0, 0.95, 0.3);
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.2), new THREE.MeshBasicMaterial({ color: 0xff3a3a })); comb.position.set(0, 1.15, 0.3);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 5), new THREE.MeshBasicMaterial({ color: 0xffa020 })); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.93, 0.52);
    const eyeM = new THREE.MeshBasicMaterial({ color: 0x111111 });
    for (const ex of [0.09, -0.09]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), eyeM); e.position.set(ex, 1.0, 0.46); root.add(e); }
    this.legs = [];
    for (const lx of [0.12, -0.12]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 4), new THREE.MeshBasicMaterial({ color: 0xffa020 })); l.position.set(lx, 0.2, 0); root.add(l); this.legs.push(l); }
    const ink = new THREE.MeshBasicMaterial({ color: 0x141018, side: THREE.BackSide });
    const bi = new THREE.Mesh(body.geometry, ink); bi.scale.setScalar(1.1); body.add(bi);
    const hi = new THREE.Mesh(head.geometry, ink); hi.scale.setScalar(1.12); head.add(hi);
    root.add(body, head, comb, beak);
    this.headM = head;
    this.flashT = 0;
    this.rig = { root, flash: (c) => { this.mat.emissive.set(c); this.flashT = 0.08; }, pose() {}, update() {}, dispose: () => root.removeFromParent() };
    game.scene.add(root);
    this.syncRig();
  }
  react(hit) {
    const dir = hit.dir || new THREE.Vector3();
    this.vel.set(dir.x * 7, 5, dir.z * 7);
    this.grounded = false;
  }
  update(dt) {
    const g = this.game;
    this.tickCommon(dt);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.mat.emissive.set(0x000000); }
    if (!this.alive) {
      this.deadT = (this.deadT || 0) + dt;
      this.rig.root.scale.setScalar(Math.max(0.01, 1 - this.deadT * 3));
      if (this.deadT > 0.3) this.removeMe = true;
      return;
    }
    const pl = g.player;
    const t = g.assists?.decoyFor(this.pos, 25) || (pl.alive ? pl : null);
    this.cd -= dt;
    if (t && this.grounded) {
      const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      this.faceTowards(t.pos.x, t.pos.z, damp(10, dt));
      if (this.peckT > 0) {
        this.peckT -= dt;
        this.headM.position.z = 0.3 + Math.sin((0.4 - this.peckT) * 30) * 0.15;
        if (this.peckT < 0.15 && !this.pecked) { this.pecked = true; melee(g, this, { range: 1.2, arc: 2, dmg: 6, knock: 2, poise: 8 }); }
        this.vel.x *= 0.8; this.vel.z *= 0.8;
      } else if (d < 1.3 && this.cd <= 0) {
        this.peckT = 0.4; this.pecked = false; this.cd = rand(0.6, 1.1);
        g.audio.play('ui_click', { at: this.pos, pitch: 2.6, vol: 0.4, minGap: 80 });
      } else {
        const dir = new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize();
        const sp = 7.5;
        this.vel.x += (dir.x * sp - this.vel.x) * damp(6, dt);
        this.vel.z += (dir.z * sp - this.vel.z) * damp(6, dt);
        this.runPh += dt * 20;
        this.legs[0].rotation.x = Math.sin(this.runPh) * 0.7; this.legs[1].rotation.x = -Math.sin(this.runPh) * 0.7;
      }
    }
    this.physics(dt);
    this.syncRig();
  }
  die(hit) {
    const g = this.game;
    super.die(hit);
    g.fx.burst(this.center, 26, 0xffffff, { speed: 6, size: 0.3, up: 0.8 });
    g.audio.play('ui_click', { at: this.pos, pitch: 3, vol: 0.5 });
    g.onEnemyKilled(this, hit);
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

/** Spawn a Chapter 7 enemy at a point. */
export function spawnShorts(game, type, pos, opts = {}) {
  let e;
  if (type === 'mimic') e = new BoxMimic(game, pos, opts);
  else if (type === 'chicken') e = new ToonChicken(game, pos, opts);
  else return game.spawnEnemy(type, pos, opts);
  e.yaw = Math.atan2(game.player.pos.x - e.pos.x, game.player.pos.z - e.pos.z);
  e.syncRig();
  game.actors.push(e);
  return e;
}
