import * as THREE from 'three';
import { blast } from './combat.js';

/**
 * Telegraphed area attacks shared by the Chapter 2 enemies (Echoes and Darth
 * Raylee). Every hazard shows a ground marker that fills before it fires, so
 * each one can be read and dodged.
 *   burst  — ring marker, then a blast (optionally with a sky pillar)
 *   wave   — an expanding shockwave ring; jump it or dodge through it
 */
export class Hazards {
  constructor(game) {
    this.g = game;
    this.list = [];
    this.ringGeo = new THREE.RingGeometry(0.8, 1, 40);
    this.discGeo = new THREE.CircleGeometry(1, 40);
  }

  burst(o) {
    const g = this.g;
    const h = { kind: 'burst', t: -(o.delay ?? 1), r: o.r ?? 2.5, pos: o.pos.clone(), color: o.color ?? 0xff3a8a, owner: o.owner, spec: o.spec || { dmg: 20, knock: 5, poise: 30, type: 'energy' }, pillar: !!o.pillar, delay: o.delay ?? 1, onFire: o.onFire };
    h.pos.y = g.col.groundHeight(h.pos.x, h.pos.z, h.pos.y + 1.5, 0.3);
    const mk = (geo, op) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: h.color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.rotation.x = -Math.PI / 2; m.scale.setScalar(h.r); m.position.copy(h.pos).setY(h.pos.y + 0.12);
      g.scene.add(m);
      return m;
    };
    h.marker = mk(this.ringGeo, 0.7);
    h.fill = mk(this.discGeo, 0.16);
    this.list.push(h);
    return h;
  }

  wave(o) {
    const g = this.g;
    const h = { kind: 'wave', t: 0, r: 0.5, pos: o.pos.clone(), speed: o.speed ?? 12, max: o.max ?? 16, color: o.color ?? 0xff3a8a, owner: o.owner, dmg: o.dmg ?? 22, hitIds: new Set() };
    g.fx.ring(h.pos.clone().setY(h.pos.y + 0.3), h.color, 0.5, h.max, h.max / h.speed, null, 0.9, true);
    this.list.push(h);
    return h;
  }

  update(dt) {
    const g = this.g;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const h = this.list[i];
      h.t += dt;
      if (h.kind === 'wave') {
        h.r += h.speed * dt;
        for (const hero of [g.player, g.companion]) {
          if (!hero?.alive || !hero.rig?.root.visible || h.hitIds.has(hero.id)) continue;
          const d = Math.hypot(hero.pos.x - h.pos.x, hero.pos.z - h.pos.z);
          if (Math.abs(d - h.r) < 0.9 && hero.pos.y - h.pos.y < 0.8) {
            h.hitIds.add(hero.id);
            const dir = new THREE.Vector3(hero.pos.x - h.pos.x, 0, hero.pos.z - h.pos.z).normalize();
            const dmg = Math.round(h.dmg * g.settings.diff.dmgTaken);
            const res = hero.receive({ attacker: h.owner, dmg, poise: 60, knock: 9, launch: 6, dir, type: 'heavy', unblockable: true, parryable: false });
            g.onHitResult(h.owner, hero, res, { dmg, type: 'heavy' }, {});
          }
        }
        if (h.r > h.max) this.list.splice(i, 1);
        continue;
      }
      if (h.t < 0) {
        const k = 1 + h.t / h.delay;
        h.fill.scale.setScalar(h.r * Math.max(0.05, Math.min(1, k)));
        h.marker.material.opacity = 0.45 + 0.35 * Math.sin(g.time * 18);
        continue;
      }
      const c = h.pos.clone().setY(h.pos.y + 0.8);
      if (h.pillar) g.fx.beam(h.pos.clone().setY(h.pos.y + 40), h.pos, 0.8, h.color, 0.35);
      blast(g, h.owner, 'enemy', c, h.r, { unblockable: true, parryable: false, ...h.spec });
      g.fx.flash(c, h.color, 0.4, h.r, 0.3);
      g.fx.burst(c, 18, h.color, { speed: 8, up: 1, size: 0.4 });
      g.fx.ring(h.pos.clone().setY(h.pos.y + 0.15), h.color, 0.3, h.r * 1.3, 0.35);
      g.audio.play(h.pillar ? 'bolt' : 'crumble', { at: c, pitch: 0.7, minGap: 30 });
      h.onFire?.(h);
      this.drop(h);
      this.list.splice(i, 1);
    }
  }

  drop(h) {
    if (!h.marker) return;
    this.g.scene.remove(h.marker, h.fill);
    h.marker.material.dispose(); h.fill.material.dispose();
    h.marker = null;
  }

  /** Remove hazards; with owner, only that owner's. */
  clear(owner = null) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const h = this.list[i];
      if (owner && h.owner !== owner) continue;
      this.drop(h);
      this.list.splice(i, 1);
    }
  }
}
