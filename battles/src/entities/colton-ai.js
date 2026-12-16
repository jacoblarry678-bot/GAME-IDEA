import * as THREE from 'three';
import { Companion } from './companion.js';
import { CHARACTER_LOOKS } from './rig.js';
import { melee } from '../combat/combat.js';
import { rand } from '../core/util.js';

/**
 * Colton as an AI teammate, used while the player controls Isaiah. Fights with
 * blue punches and energy blasts, blink-strikes onto distant enemies, and when
 * Isaiah is in trouble fires a heavy Cover Blast at whoever is closest to him.
 * Like Isaiah, he is downed rather than killed. The AI never transforms.
 */
export class ColtonAI extends Companion {
  constructor(game) {
    super(game, { name: 'Colton', hp: 300, look: CHARACTER_LOOKS.colton, speaker: 'colton', color: 0x5aa8ff });
    this.armor = 20;
    this.punchDmg = 16;
    this.boltDmg = 20;
    this.blinkCd = 4;
    this.rig.setGlow(0.8, 0x3fa0ff);
  }

  /** Blink strike: portal-step next to a target that is getting away. */
  special(dt, pl) {
    this.blinkCd -= dt;
    const t = this.target;
    if (!t?.alive || this.blinkCd > 0 || this.action) return false;
    const d = this.pos.distanceTo(t.pos);
    if (d < 8 || d > 24 || Math.abs(t.pos.y - this.pos.y) > 3 || t.flying) return false;
    const g = this.game;
    this.blinkCd = rand(5, 8);
    const from = this.pos.clone();
    const to = t.pos.clone().add(new THREE.Vector3(from.x - t.pos.x, 0, from.z - t.pos.z).normalize().multiplyScalar(1.6));
    to.y = g.col.groundHeight(to.x, to.z, t.pos.y + 1, 0.4);
    for (const p of [from, to]) {
      const c = p.clone().setY(p.y + 1);
      g.fx.ring(c, 0x8a6cff, 0.2, 2.2, 0.3, this.forward);
      g.fx.burst(c, 16, 0x6aa0ff, { speed: 6, size: 0.35, tri: true });
    }
    g.audio.play('portalEnter', { at: to, vol: 0.6 });
    this.pos.copy(to); this.vel.set(0, 0, 0);
    this.faceTowards(t.pos.x, t.pos.z, 1);
    const r = melee(g, this, { range: 2.8, arc: 2.4, dmg: 26, knock: 7, poise: 30, type: 'heavy', flash: 0x9fd0ff });
    if (r.some((h) => h.res === 'hit')) g.player.team2 = Math.min(100, g.player.team2 + 4);
    g.fx.slash(this.center.addScaledVector(this.forward, 0.6), this.yaw, 0x9fd0ff, 1.3, 0.4);
    this.punchCd = 0.5;
    return false;
  }

  /** Replaces Isaiah's barrier: a heavy blast at the enemy nearest the player. */
  castBarrier(pl) {
    const g = this.game;
    this.barrierCd = 18;
    let best = null, bd = 18;
    for (const a of g.actors) {
      if (a.team !== 'enemy' || !a.alive || a.untargetable) continue;
      const d = a.pos.distanceTo(pl.pos);
      if (d < bd) { bd = d; best = a; }
    }
    if (!best) return;
    this.target = best;
    this.action = { kind: 'bolt', t: 0, dur: 0.55, fired: false, target: best, big: true };
    g.bark('colton', 'barrier');
  }
}
