import * as THREE from 'three';
import { Enemy, ENEMY_TYPES, ENEMY_CLASSES } from './enemy.js';
import { rand } from '../core/util.js';

/**
 * Chapter 10 enemies (the Lost Save). Original designs for this non-canon
 * continuity.
 *  - Eraser: a white, faceless figure with a pink smudge for hands. A landed
 *    hit makes the hero FORGET one ability (see game/forget.js). The Eraser
 *    carries what it took above its head; destroy it and the ability returns.
 *  - Attract Ghost: the "demo mode" player of an old arcade cabinet. It
 *    LEARNS: four hits of the same kind in a row (light, heavy or energy) and
 *    it reads that kind for six seconds, taking almost no damage from it.
 *    Mixing attacks beats it.
 */
const PINK = 0xff7aa8, TEAL = 0x5affd8;
const KEYS = { energy: 'E', blink: 'F', dodge: '⇧', transform: 'T', block: 'Q', assist: '1-5', team: 'V' };
const KIND = { light: 'LIGHT', heavy: 'HEAVY', energy: 'ENERGY' };

Object.assign(ENEMY_TYPES, {
  eraser: { name: 'Eraser', hp: 150, speed: 6.1, poise: 30, xp: 38, look: 'eraser', attack: { anim: 'cross', range: 2.3, windup: 0.42, dur: 0.75, dmg: 12, knock: 3, cd: [1.1, 2.0] } },
  attractGhost: { name: 'Attract Ghost', hp: 175, speed: 6.4, poise: 40, xp: 36, look: 'attractGhost', attack: { anim: 'claw', range: 2.2, windup: 0.36, dur: 0.7, dmg: 13, knock: 3.5, cd: [0.9, 1.8] } },
});

/** A small text tag that floats over an enemy's head. */
class Tag {
  constructor(parent, color) {
    this.c = document.createElement('canvas'); this.c.width = 256; this.c.height = 64;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, depthTest: false }));
    this.sp.scale.set(2.4, 0.6, 1);
    this.sp.renderOrder = 5;
    this.color = color;
    this.text = null;
    parent.add(this.sp);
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
    x.fillStyle = 'rgba(8,8,20,0.7)'; x.fillRect(0, 10, 256, 44);
    x.fillStyle = '#' + new THREE.Color(color).getHexString();
    x.fillText(text, 128, 33);
    this.tex.needsUpdate = true;
  }
  dispose() { this.sp.removeFromParent(); this.sp.material.dispose(); this.tex.dispose(); }
}

// ------------------------------------------------------------------ Eraser
export class Eraser extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'eraser', opts);
    this.tag = new Tag(game.scene, PINK);
    this.took = null;      // the ability this Eraser is holding
    this.smudgeT = 0;
  }
  /** Called by the game when one of this Eraser's hits lands on a hero. */
  onLandedHit(target) {
    const g = this.game;
    if (target !== g.player || this.took) return;
    const ab = g.forgetting?.forget(null, this.forgetDur ?? 13, this);
    if (ab) {
      this.took = ab;
      g.fx.burst(target.center, 18, PINK, { speed: 5, size: 0.3, tri: true });
      g.fx.flash(target.center, PINK, 0.2, 1.4, 0.3, 0.7);
    }
  }
  update(dt) {
    const g = this.game;
    if (this.took && !g.forgetting?.has(this.took)) this.took = null;
    if (this.alive) {
      this.tag.set(this.took ? `HOLDS ${KEYS[this.took]}` : '');
      this.tag.sp.position.set(this.pos.x, this.pos.y + this.height + 0.7, this.pos.z);
      this.smudgeT -= dt;
      if (this.smudgeT <= 0 && this.spawnT <= 0) {
        this.smudgeT = this.took ? 0.12 : 0.35;
        g.fx.aura(this.pos, 0.5, this.took ? PINK : 0xffffff, 1, { h: this.height * 0.7, rise: 0.4 });
      }
    } else this.tag.set('');
    super.update(dt);
  }
  die(hit) {
    super.die(hit);
    const g = this.game;
    g.fx.burst(this.center, 30, 0xffffff, { speed: 7, size: 0.35, tri: true });
    g.fx.burst(this.center, 14, PINK, { speed: 4, size: 0.3 });
    g.forgetting?.sourceGone(this);
    this.took = null;
    this.tag.set('');
    if (this.team === 'enemy') { g.profile.stat('erasersDown'); g.events.emit('eraserDown', this); }
  }
  dispose() { this.tag.dispose(); super.dispose?.(); }
}

// ------------------------------------------------------------------ Attract Ghost
export class AttractGhost extends Enemy {
  constructor(game, type, opts = {}) {
    super(game, 'attractGhost', opts);
    this.tag = new Tag(game.scene, TEAL);
    this.lastKind = null; this.streak = 0;
    this.learned = null; this.learnT = 0;
    this.flick = rand(0, 6);
  }
  receive(hit) {
    const g = this.game;
    if (this.alive && hit.attacker === g.player) {
      const kind = KIND[hit.type] ? hit.type : 'light';
      if (this.learned === kind) {
        hit.dmg *= 0.15; hit.poise = 0; hit.knock = Math.min(hit.knock || 0, 1); hit.launch = 0; hit.spike = false;
        if ((this._readT || 0) < g.time) {
          this._readT = g.time + 1.2;
          g.fx.ring(this.pos.clone().setY(this.pos.y + 1), TEAL, 0.3, 1.6, 0.3);
          g.audio.play('block', { at: this.pos, pitch: 1.5, vol: 0.5 });
          g.events.emit('ghostRead', this);
          if (!g._ghostTip) { g._ghostTip = true; g.ui.hint(`The Attract Ghost LEARNED your ${KIND[kind]} attacks. Switch it up: light, heavy (hold), energy (E).`, 9); }
        }
      } else {
        this.streak = kind === this.lastKind ? this.streak + 1 : 1;
        this.lastKind = kind;
        if (this.streak >= 4) {
          this.learned = kind; this.learnT = 6; this.streak = 0;
          g.fx.burst(this.center, 16, TEAL, { speed: 5, size: 0.3, tri: true });
          g.audio.play('blip', { at: this.pos, pitch: 0.7, vol: 0.6 });
          g.popup(`Attract Ghost learned ${KIND[kind]}`, 'warn');
          g.events.emit('ghostLearned', this, kind);
        }
      }
    }
    return super.receive(hit);
  }
  update(dt) {
    const g = this.game;
    if (this.learnT > 0) { this.learnT -= dt; if (this.learnT <= 0) this.learned = null; }
    if (this.alive) {
      this.tag.set(this.learned ? `READS ${KIND[this.learned]}` : (Math.floor(g.time * 1.2 + this.flick) % 4 === 0 ? 'DEMO' : ''), this.learned ? 0xffe04a : TEAL);
      this.tag.sp.position.set(this.pos.x, this.pos.y + this.height + 0.7, this.pos.z);
      // demo-mode flicker: the ghost is a recording, not quite here
      this.rig.root.visible = !(this.spawnT <= 0 && Math.random() < dt * 2);
    } else { this.tag.set(''); this.rig.root.visible = true; }
    super.update(dt);
  }
  die(hit) {
    super.die(hit);
    const g = this.game;
    this.rig.root.visible = true;
    g.fx.burst(this.center, 26, TEAL, { speed: 6, size: 0.35, tri: true });
    this.tag.set('');
    if (this.team === 'enemy') { g.profile.stat('ghostsDown'); g.events.emit('ghostDown', this); }
  }
  dispose() { this.tag.dispose(); super.dispose?.(); }
}

Object.assign(ENEMY_CLASSES, { eraser: Eraser, attractGhost: AttractGhost });

/** Spawn a Chapter 10 enemy with a pixel "loading in" effect. */
export function spawnLost(game, type, pos, opts = {}) {
  const e = game.spawnEnemy(type, pos, opts);
  const p = e.pos.clone().setY(e.pos.y + 1);
  game.fx.burst(p, 20, type === 'eraser' ? 0xffffff : TEAL, { speed: 4, size: 0.4, up: 1 });
  game.fx.ring(e.pos.clone().setY(e.pos.y + 0.1), type === 'eraser' ? PINK : TEAL, 0.3, 2.2, 0.6);
  game.audio.play('blip', { at: e.pos, pitch: 0.8, vol: 0.4, minGap: 60 });
  return e;
}
