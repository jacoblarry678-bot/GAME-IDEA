import * as THREE from 'three';
import { Actor } from './actor.js';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';

/**
 * Chapter 11 enemies (the Ascent). Original designs for this non-canon
 * continuity.
 *  - Limiter: a floating gold measuring ring with a single eye. It CAPS every
 *    hit it takes at 35 damage, and inside its 7 m aura Omnipotent God cannot
 *    gain levels ("LEVEL LOCKED"). The Forgotten God ignores the cap, and an
 *    erased Limiter forgets to measure anything.
 *  - Hollow Crown: an empty, see-through figure wearing a crown with no head
 *    under it. Its hits STEAL an Omnipotent God level (and grow its crown and
 *    damage); against any other transformation they drain energy. Destroy it
 *    and every stolen level comes back.
 *  - Cap Pylon: a gold obelisk that projects a Cap Field. The Ninth Level has
 *    one; the Limit raises three in its second phase.
 */
const GOLD = 0xffd98a, WHITE = 0xf4f6ff, PALE = 0xdfe4f0;

Object.assign(ENEMY_TYPES, {
  limiter: { name: 'Limiter', hp: 260, speed: 5.4, poise: 60, xp: 44, flying: true, hover: 1.6, attack: { range: 22, windup: 0.7, dmg: 12, cd: [1.8, 2.8], color: GOLD, tri: true, boltSpeed: 22 } },
  hollowCrown: { name: 'Hollow Crown', hp: 340, speed: 5.8, poise: 70, armor: 10, xp: 52, look: 'hollowCrown', attack: { anim: 'heavySwing', range: 2.5, windup: 0.5, dur: 0.85, dmg: 16, knock: 4, cd: [1.1, 2.0] } },
});

/** The Limiter's body: a gold ring, a measuring scale and one eye. Same small interface as Rig. */
class LimiterModel {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.goldMat = new THREE.MeshStandardMaterial({ color: GOLD, emissive: 0x7a5a1a, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.8, flatShading: true });
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: WHITE, emissiveIntensity: 2 });
    this.coreMat = new THREE.MeshStandardMaterial({ color: 0xf8f2e0, roughness: 0.4, flatShading: true });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 6, 24), this.goldMat);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 20), this.goldMat);
    ring2.rotation.x = Math.PI / 2;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), this.coreMat);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this.eyeMat); eye.position.set(0, 0, 0.3);
    // tick marks around the ring: it measures
    const ticks = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.04, i % 3 ? 0.14 : 0.26, 0.04), this.goldMat);
      const a = (i / 12) * Math.PI * 2;
      t.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0);
      t.rotation.z = a - Math.PI / 2;
      ticks.add(t);
    }
    this.body.add(ring, ring2, core, eye, ticks);
    this.ring2 = ring2; this.ticks = ticks; this.eye = eye;
    this.meshes = [ring, ring2, core, eye, ...ticks.children];
    for (const m of this.meshes) m.castShadow = true;
    this.flashT = 0;
  }
  pose() {}
  update(dt) {
    this.ring2.rotation.z += dt * 2.4;
    this.ticks.rotation.z -= dt * 0.8;
    this.body.position.y = Math.sin(performance.now() * 0.0025) * 0.12;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.coreMat.emissive.set(0x000000); }
  }
  flash(color = 0xffffff, dur = 0.08) { this.flashT = dur; this.coreMat.emissive.set(color); }
  setGlow(v) { this.eyeMat.emissiveIntensity = 2 + v; this.goldMat.emissiveIntensity = 0.6 + v * 0.3; }
  handPos(side, out = new THREE.Vector3()) { return this.eye.getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); for (const m of this.meshes) m.geometry.dispose(); this.goldMat.dispose(); this.eyeMat.dispose(); this.coreMat.dispose(); }
}

/** A text tag over an enemy's head (CAP 35, LEVEL +2…). */
class Tag {
  constructor(scene, color) {
    this.c = document.createElement('canvas'); this.c.width = 256; this.c.height = 64;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, depthTest: false }));
    this.sp.scale.set(2.2, 0.55, 1); this.sp.renderOrder = 5;
    this.color = color; this.text = null;
    scene.add(this.sp);
    this.set('');
  }
  set(text, color = this.color) {
    if (text === this.text) return;
    this.text = text;
    const x = this.c.getContext('2d');
    x.clearRect(0, 0, 256, 64);
    this.sp.visible = !!text;
    if (!text) return;
    x.font = 'bold 30px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(20,16,8,0.65)'; x.fillRect(0, 10, 256, 44);
    x.fillStyle = '#' + new THREE.Color(color).getHexString();
    x.fillText(text, 128, 33);
    this.tex.needsUpdate = true;
  }
  dispose() { this.sp.removeFromParent(); this.sp.material.dispose(); this.tex.dispose(); }
}

// ------------------------------------------------------------------ Limiter
export class Limiter extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'limiter', opts);
    this.isLimiter = true;
    this.auraR = 7;
    this.rig.dispose();
    this.rig = new LimiterModel();
    game.scene.add(this.rig.root);
    this.tag = new Tag(game.scene, GOLD);
    this.tagT = 0;
    const ringMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    this.auraRing = new THREE.Mesh(new THREE.RingGeometry(this.auraR - 0.18, this.auraR, 48), ringMat);
    this.auraRing.rotation.x = -Math.PI / 2;
    game.scene.add(this.auraRing);
  }
  get measuring() { return this.alive && !(this.erasedUntil > this.game.time); }
  /** Is this hero inside a working Limiter aura? */
  locks(p) { return this.measuring && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < this.auraR && Math.abs(p.y - this.pos.y) < 6; }
  receive(hit) {
    const g = this.game;
    if (this.alive && hit.attacker?.team === 'hero' && this.measuring && hit.attacker.form !== 'forgottengod' && hit.dmg > 35) {
      hit.dmg = 35;
      this.tagT = 0.9;
      if (!g._limiterTip) { g._limiterTip = true; g.ui.hint('A Limiter CAPS every hit at 35 damage. Many quick hits beat it — or erase it, or hit it as the Forgotten God.', 9); }
      g.events.emit('capped', this);
    }
    return super.receive(hit);
  }
  update(dt) {
    const g = this.game;
    if (this.alive) {
      this.tagT -= dt;
      this.tag.set(this.tagT > 0 ? 'CAP 35' : !this.measuring ? 'ERASED' : '', this.measuring ? GOLD : PALE);
      this.tag.sp.position.set(this.pos.x, this.pos.y + 1.6, this.pos.z);
      const gy = g.col.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.5, 0.4, 20);
      this.auraRing.visible = this.measuring;
      this.auraRing.position.set(this.pos.x, gy + 0.08, this.pos.z);
      this.auraRing.material.opacity = 0.22 + 0.12 * Math.sin(g.time * 3 + this.id);
    } else { this.tag.set(''); this.auraRing.visible = false; }
    super.update(dt);
  }
  die(hit) {
    super.die(hit);
    const g = this.game;
    this.auraRing.visible = false;
    this.tag.set('');
    g.fx.burst(this.center, 30, GOLD, { speed: 8, size: 0.35, tri: true });
    if (this.team === 'enemy') { g.profile.stat('limitersDown'); g.events.emit('limiterDown', this); }
  }
  dispose() { this.tag.dispose(); this.auraRing.removeFromParent(); this.auraRing.geometry.dispose(); this.auraRing.material.dispose(); super.dispose?.(); }
}

// ------------------------------------------------------------------ Hollow Crown
export class HollowCrown extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'hollowCrown', opts);
    this.rig.ghostify(0xc8d0e8, 0.42);
    this.stolen = 0;
    this.baseDmg = this.T.attack.dmg;
    this.T = { ...this.T, attack: { ...this.T.attack } };
    // a crown floating over an empty collar
    const grp = new THREE.Group();
    this.crownMat = new THREE.MeshStandardMaterial({ color: GOLD, emissive: 0x8a6a1a, emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.3, flatShading: true });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.12, 12, 1, true), this.crownMat);
    grp.add(band);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), this.crownMat);
      const a = (i / 5) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.28, 0.14, Math.sin(a) * 0.28);
      grp.add(sp);
    }
    this.crown = grp;
    game.scene.add(grp);
    this.tag = new Tag(game.scene, GOLD);
  }
  /** Called by the game when one of its hits lands on a hero. */
  onLandedHit(target) {
    const g = this.game, pl = g.player;
    if (target !== pl) return;
    if (pl.form === 'forgottengod') {
      if ((this._umT || 0) < g.time) { this._umT = g.time + 2; g.popup('UNMEASURED — the crown finds nothing to take', 'perfect'); }
      return;
    }
    if (pl.form === 'omnigod' && pl.omniLevel > 1) {
      pl.omniLevel--; pl.omniXp = 0; pl.syncCrown();
      this.stolen++;
      this.T.attack.dmg = this.baseDmg * (1 + 0.15 * this.stolen);
      g.fx.burst(pl.center.add(new THREE.Vector3(0, 1, 0)), 14, WHITE, { speed: 6, size: 0.3, tri: true });
      g.popup(`A HOLLOW CROWN STOLE A LEVEL — LEVEL ${pl.omniLevel}`, 'warn');
      g.audio.play('glitch', { at: this.pos, pitch: 1.3, vol: 0.5 });
      if (!g._crownTip) { g._crownTip = true; g.ui.hint('A Hollow Crown STEALS Omnipotent God levels. Destroy it to get every stolen level back.', 9); }
      g.events.emit('levelStolen', this);
    } else if (pl.transformed) {
      pl.energy = Math.max(0, pl.energy - 8);
      g.fx.burst(pl.center, 8, GOLD, { speed: 4, size: 0.25 });
    }
  }
  update(dt) {
    const g = this.game;
    if (this.alive) {
      const s = 1 + 0.18 * this.stolen;
      this.crown.scale.setScalar(s);
      this.crown.position.set(this.pos.x, this.pos.y + this.height + 0.18 + Math.sin(g.time * 2 + this.id) * 0.05, this.pos.z);
      this.crown.rotation.y += dt * 1.2;
      this.crownMat.emissiveIntensity = 0.8 + this.stolen * 0.5;
      this.tag.set(this.stolen ? `+${this.stolen} LEVEL${this.stolen > 1 ? 'S' : ''}` : '', WHITE);
      this.tag.sp.position.set(this.pos.x, this.pos.y + this.height + 0.9, this.pos.z);
    } else this.tag.set('');
    super.update(dt);
  }
  die(hit) {
    super.die(hit);
    const g = this.game, pl = g.player;
    this.crown.visible = false;
    this.tag.set('');
    g.fx.burst(this.center, 30, GOLD, { speed: 7, size: 0.35, tri: true });
    if (this.stolen && pl.form === 'omnigod') {
      pl.omniLevel = Math.min(12, pl.omniLevel + this.stolen); pl.omniXp = 0; pl.syncCrown();
      g.popup(`LEVELS RETURNED — LEVEL ${pl.omniLevel}`, 'perfect');
      g.fx.burst(pl.center.add(new THREE.Vector3(0, 1, 0)), 20, WHITE, { speed: 6, size: 0.35, tri: true });
      g.events.emit('crownsBack', this.stolen);
    }
    this.stolen = 0;
    if (this.team === 'enemy') { g.profile.stat('crownsDown'); g.events.emit('crownDown', this); }
  }
  dispose() { this.tag.dispose(); this.crown.removeFromParent(); this.crown.children.forEach((m) => m.geometry.dispose()); this.crownMat.dispose(); super.dispose?.(); }
}

Object.assign(ENEMY_CLASSES, { limiter: Limiter, hollowCrown: HollowCrown });

// ------------------------------------------------------------------ Cap Pylon
export class CapPylon extends Actor {
  constructor(game, pos, { boss = null, hp = 700 } = {}) {
    super(game, { team: 'enemy', name: 'Cap Pylon', hp, radius: 0.9, height: 4, poise: 9999 });
    this.isBossPart = !!boss;
    this.isPylon = true;
    this.boss = boss;
    this.pos.copy(pos);
    const root = new THREE.Group();
    this.mat = new THREE.MeshStandardMaterial({ color: 0xf2e6c4, emissive: GOLD, emissiveIntensity: 0.9, metalness: 0.5, roughness: 0.35, flatShading: true });
    const obel = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.75, 3.6, 4), this.mat);
    obel.position.y = 1.8; obel.rotation.y = Math.PI / 4;
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.mat);
    tip.position.y = 4.1;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 0.35, 8), new THREE.MeshStandardMaterial({ color: 0x3a3428, flatShading: true }));
    base.position.y = 0.18;
    // the number it caps at, written on its face
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#2a2418'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#ffd98a'; x.font = 'bold 34px serif'; x.textAlign = 'center'; x.fillText(boss ? 'MAX' : 'VI', 64, 46);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), new THREE.MeshBasicMaterial({ map: tex }));
    sign.position.set(0, 1.4, 0.48);
    root.add(obel, tip, base, sign);
    this.tip = tip;
    this.rig = { root, flash: () => { this.mat.emissive.set(0xffffff); setTimeout(() => this.mat.emissive.set(GOLD), 70); }, pose() {}, update() {}, dispose: () => { root.removeFromParent(); for (const m of [obel, tip, base, sign]) m.geometry.dispose(); tex.dispose(); } };
    game.scene.add(root);
    this.syncRig();
  }
  react() {}
  receive(hit) {
    if (!this.alive || hit.attacker?.team !== 'hero' || this.boss?.transitioning) return 'immune';
    return super.receive(hit);
  }
  die() {
    const g = this.game;
    this.alive = false; this.removeMe = true;
    g.fx.burst(this.center, 50, GOLD, { speed: 10, size: 0.45, tri: true });
    g.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), GOLD, 0.5, 8, 0.6);
    g.audio.play('crumble', { at: this.pos });
    g.audio.play('explosion', { at: this.pos, size: 0.8, vol: 0.6 });
    g.shake(0.4, this.pos);
    g.profile.stat('pylonsDown');
    g.events.emit('pylonDown', this);
    this.boss?.pylonBroken?.(this);
  }
  update(dt) {
    this.tickCommon(dt);
    const g = this.game;
    this.tip.rotation.y += dt * 2;
    this.tip.position.y = 4.1 + Math.sin(g.time * 2.5 + this.id) * 0.12;
    this.mat.emissiveIntensity = 0.8 + 0.4 * Math.sin(g.time * 4 + this.id);
    if (Math.random() < dt * 3) g.fx.aura(this.pos, 0.6, GOLD, 1, { h: 4, rise: 1 });
    this.syncRig();
  }
  dispose() { this.rig.dispose(); this.mat.dispose(); }
}

/** Spawn a Chapter 11 enemy: it is "measured in" with a gold ring. */
export function spawnAscent(game, type, pos, opts = {}) {
  const e = game.spawnEnemy(type, pos, opts);
  const p = e.pos.clone().setY(e.pos.y + 1);
  game.fx.burst(p, 18, type === 'limiter' ? GOLD : PALE, { speed: 4, size: 0.4, up: 1, tri: true });
  game.fx.ring(e.pos.clone().setY(e.pos.y + 0.1), GOLD, 0.3, 2.4, 0.6);
  game.audio.play('triangle', { at: e.pos, pitch: 0.7, vol: 0.4, minGap: 60 });
  return e;
}
