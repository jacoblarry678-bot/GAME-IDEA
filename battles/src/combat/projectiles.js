import * as THREE from 'three';
import { blast, applyHit, hostiles } from './combat.js';

/**
 * Energy projectiles: Colton's blasts, Isaiah's bolts, enemy and boss shards.
 * They travel through portals, can be reflected by a parry, explode on
 * buildings and hit anything on the other team.
 */
const sphereGeo = new THREE.SphereGeometry(1, 14, 10);
const octaGeo = new THREE.OctahedronGeometry(1, 0);

export class Projectiles {
  constructor(game) {
    this.game = game;
    this.list = [];
  }

  spawn(o) {
    const p = {
      pos: o.pos.clone(), vel: o.vel.clone(), yaw: 0, team: o.team, faction: o.faction ?? o.owner?.faction ?? null, owner: o.owner, dmg: o.dmg, radius: o.radius ?? 0.35,
      life: o.life ?? 3, color: o.color ?? 0x5aa8ff, explode: o.explode ?? 0, destroy: o.destroy ?? 0, pierce: !!o.pierce,
      knock: o.knock ?? 4, launch: o.launch ?? 0, homing: o.homing ?? 0, target: o.target || null, portalCd: 0, hit: new Set(),
      parryable: o.parryable !== false, kind: o.kind || 'orb', size: o.size ?? 0.35, gravity: o.gravity ?? 0, spin: 0, shooter: o.owner, onEnd: o.onEnd || null, mark: !!o.mark,
    };
    const mat = new THREE.MeshBasicMaterial({ color: p.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.Mesh(p.kind === 'shard' || o.tri ? octaGeo : sphereGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const glow = new THREE.Mesh(sphereGeo, mat);
    core.scale.setScalar(p.size * 0.45);
    if (p.kind === 'shard') core.scale.set(p.size * 0.3, p.size * 0.3, p.size * 0.9);
    glow.scale.setScalar(p.size);
    p.mesh = new THREE.Group(); p.mesh.add(core, glow);
    p.mesh.position.copy(p.pos);
    this.game.scene.add(p.mesh);
    this.list.push(p);
    return p;
  }

  update(dt) {
    const g = this.game;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.portalCd > 0) p.portalCd -= dt;
      if (p.homing && p.target?.alive) {
        const want = p.target.center.sub(p.pos).normalize().multiplyScalar(p.vel.length());
        p.vel.lerp(want, Math.min(1, p.homing * dt));
      }
      p.vel.y -= p.gravity * dt;
      const prev = p.pos.clone();
      p.pos.addScaledVector(p.vel, dt);
      // portals
      const body = { pos: p.pos, vel: p.vel, yaw: 0, portalCd: p.portalCd };
      body.pos.y -= 1.2;
      if (g.portals.check(body)) { p.portalCd = body.portalCd; p.pos.y += 1.2; p.life += 1; }
      else body.pos.y += 1.2;
      let dead = p.life <= 0;
      // world
      if (!dead) {
        const d = p.pos.clone().sub(prev); const len = d.length();
        if (len > 0) {
          const hitW = g.col.raycast(prev, d.divideScalar(len), len + p.radius * 0.5);
          if (hitW) { p.pos.set(hitW.point.x, hitW.point.y, hitW.point.z); dead = true; }
        }
      }
      // actors
      if (!dead) {
        for (const t of hostiles(g, p.team, p.faction)) {
          if (p.hit.has(t.id)) continue;
          const c = t.center;
          const dx = c.x - p.pos.x, dz = c.z - p.pos.z;
          const dy = Math.max(0, Math.abs(c.y - p.pos.y) - t.height * 0.4);
          if (Math.hypot(dx, dz, dy) > t.radius + p.radius) continue;
          // parry reflect
          if (t.parryWindow > 0 && p.parryable) {
            const shooter = p.shooter;
            p.team = t.team; p.faction = t.faction || null; p.owner = t; p.vel.multiplyScalar(-1.4); p.dmg *= 2; p.hit.clear(); p.life = 3;
            p.target = shooter?.alive ? shooter : null;
            p.homing = p.target ? 4 : 0;
            g.onParry?.(t, p);
            break;
          }
          p.hit.add(t.id);
          const dir = p.vel.clone().setY(0).normalize();
          applyHit(g, p.owner, t, { dmg: p.dmg, knock: p.knock, launch: p.launch, type: 'energy', poise: p.dmg * 1.2, flash: p.color, mark: p.mark }, dir);
          if (!p.pierce) { dead = true; break; }
        }
      }
      if (p.kind === 'shard') p.mesh.lookAt(p.pos.clone().add(p.vel));
      p.mesh.position.copy(p.pos);
      if (Math.random() < 0.9) g.fx.trail(p.pos, p.color, p.size * 0.9, 0.25);
      if (dead) {
        this.impact(p);
        g.scene.remove(p.mesh);
        p.mesh.children.forEach((m) => m.material.dispose());
        this.list.splice(i, 1);
      }
    }
  }

  impact(p) {
    const g = this.game;
    if (p.team === 'hero') { g.spored?.onImpact(p); g.shorts?.onImpact(p); } // energy burns fungus (Chapter 6); buttons and buzzers (Chapter 7)
    else p.onEnd?.(p);
    g.fx.burst(p.pos, 18 + p.explode * 6, p.color, { speed: 6 + p.explode * 2, size: 0.45 });
    if (p.explode > 0) {
      g.fx.flash(p.pos, p.color, 0.5, p.explode, 0.35);
      g.fx.ring(p.pos.clone().setY(Math.max(0.15, p.pos.y - 1)), p.color, 0.5, p.explode * 1.6, 0.45);
      g.fx.light(p.pos, p.color, 40, 0.4, 20);
      g.audio.play('explosion', { at: p.pos, vol: 0.6 + p.explode * 0.12, size: p.explode / 4 });
      blast(g, p.owner, p.team, p.pos, p.explode, { dmg: p.dmg * 0.5, knock: p.knock, type: 'energy', destroy: p.destroy, propPower: p.dmg }, p.hit);
      g.shake(Math.min(0.5, p.explode * 0.08), p.pos);
    } else {
      g.audio.play('hit', { at: p.pos, vol: 0.5, pitch: 1.6 });
      if (p.destroy) g.city.damageSphere(p.pos, 1.5, p.destroy, {});
      g.props.damageSphere(p.pos, 1.2, p.dmg, p.vel.clone().setY(0).normalize());
    }
  }

  clear() { for (const p of this.list) this.game.scene.remove(p.mesh); this.list = []; }
}
