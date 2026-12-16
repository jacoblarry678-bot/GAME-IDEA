import * as THREE from 'three';
import { clamp, wrapAngle } from '../core/util.js';

export const GRAVITY = 26;

/**
 * Base for every combatant: body physics against the collision world, health
 * and poise, hit reactions (hitstun, launch, knockdown), hitstop, portals.
 */
export class Actor {
  constructor(game, opts = {}) {
    this.game = game;
    this.team = opts.team || 'enemy';
    this.name = opts.name || 'Actor';
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.radius = opts.radius ?? 0.45;
    this.height = opts.height ?? 1.8;
    this.maxHp = opts.hp ?? 100;
    this.hp = this.maxHp;
    this.maxPoise = opts.poise ?? 20;
    this.poise = this.maxPoise;
    this.alive = true;
    this.grounded = true;
    this.flying = false;
    this.gravityScale = 1;
    this.hitstop = 0;
    this.iframes = 0;
    this.stun = 0;
    this.downT = 0;
    this.portalCd = 0;
    this.armor = 0; // >0 ignores hitstun from hits below this poise damage
    this.dmgTakenMul = 1;
    this.wardMul = 1; // Boadie's Ward (Chapter 4 friend assist); kept apart from Isaiah's dome, which resets dmgTakenMul
    this.rig = null;
    this.state = 'idle';
    this.stateT = 0;
    this.lastHitBy = null;
    this.lastHitT = -99;
    this.airHits = 0;
    this.id = Actor.nextId++;
  }

  get center() { return new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }
  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  setState(s) { this.state = s; this.stateT = 0; }

  faceTowards(x, z, rate = 1) {
    const target = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.yaw += wrapAngle(target - this.yaw) * clamp(rate, 0, 1);
  }

  physics(dt) {
    const col = this.game.col;
    if (!this.flying) this.vel.y -= GRAVITY * this.gravityScale * dt;
    const wasGrounded = this.grounded;
    const px = this.pos.x, pz = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    // on floating islands, AI-driven walkers stop at the edge instead of strolling into the void
    if (col.edgeGuard && wasGrounded && !this.flying && this.guardsEdges() && col.groundHeight(this.pos.x, this.pos.z, this.pos.y, this.radius * 0.5, 0.7) < this.pos.y - 2.5) {
      this.pos.x = px; this.pos.z = pz; this.vel.x = 0; this.vel.z = 0;
    }
    this.pos.y += this.vel.y * dt;
    if (this.vel.y > 0) {
      const ceil = col.ceiling(this.pos.x, this.pos.z, this.pos.y + 0.5, this.radius * 0.8);
      if (this.pos.y + this.height > ceil) { this.pos.y = ceil - this.height; this.vel.y = 0; }
    }
    const ground = col.groundHeight(this.pos.x, this.pos.z, this.pos.y, this.radius * 0.7, wasGrounded ? 0.7 : 0.35);
    if (!this.flying) {
      if (this.pos.y <= ground + (wasGrounded && this.vel.y <= 0 ? 0.6 : 0)) {
        if (this.pos.y > ground && wasGrounded && this.vel.y <= 0 && this.pos.y - ground < 0.6) this.pos.y = ground; // step down
        if (this.pos.y <= ground) {
          const impact = -this.vel.y;
          this.pos.y = ground;
          if (this.vel.y < 0) this.vel.y = 0;
          if (!wasGrounded) this.onLand(impact);
          this.grounded = true;
        }
      } else this.grounded = false;
    } else {
      if (this.pos.y < ground) this.pos.y = ground;
      this.grounded = false;
    }
    col.resolve(this.pos, this.radius, this.height);
    if (this.pos.y < col.floor - 20) { this.pos.y = col.floor + 2; this.vel.set(0, 0, 0); }
  }

  /** Whether ledge-guarding applies right now (never to the hero you control, nor to anyone sent flying). */
  guardsEdges() {
    return this !== this.game.player && this.alive && !['hitstun', 'launched', 'down', 'dead'].includes(this.state);
  }

  onLand() { this.airHits = 0; }

  /** Gets called by combat. Returns 'hit' | 'blocked' | 'parried' | 'dodged' | 'immune'. */
  receive(hit) {
    if (!this.alive) return 'immune';
    if (this.iframes > 0) return 'dodged';
    const dmg = hit.dmg * this.dmgTakenMul * this.wardMul;
    this.hp = Math.max(0, this.hp - dmg);
    this.lastHitBy = hit.attacker;
    this.lastHitT = this.game.time;
    this.poise -= hit.poise ?? hit.dmg;
    this.rig?.flash(hit.flashColor ?? 0xffffff, 0.07);
    if (this.hp <= 0) { this.die(hit); return 'hit'; }
    this.react(hit);
    return 'hit';
  }

  react(hit) {
    const dir = hit.dir || new THREE.Vector3();
    const heavy = (hit.knock || 0) >= 9 || hit.launch > 0 || this.poise <= 0;
    if (this.armor > 0 && (hit.poise ?? hit.dmg) < this.armor && !hit.launch && this.poise > 0) return;
    if (hit.spike && !this.grounded) {
      this.vel.set(dir.x * 2, -22, dir.z * 2);
      this.setState('down');
      this.downT = 1.2;
    } else if (hit.launch > 0) {
      this.vel.y = hit.launch;
      this.vel.x = dir.x * (hit.knock || 2) * 0.4; this.vel.z = dir.z * (hit.knock || 2) * 0.4;
      this.grounded = false;
      this.setState('launched');
      this.stun = 1.2;
    } else if (!this.grounded && !this.flying) {
      // juggle: keep them up
      this.vel.y = Math.max(this.vel.y, hit.juggle ?? 3.2);
      this.vel.x = dir.x * 1.5; this.vel.z = dir.z * 1.5;
      this.setState('launched');
      this.stun = 0.8;
    } else if (heavy) {
      this.vel.x = dir.x * (hit.knock || 8); this.vel.z = dir.z * (hit.knock || 8);
      this.vel.y = 4;
      this.grounded = false;
      this.setState('down');
      this.downT = 1.1;
      this.poise = this.maxPoise;
    } else {
      this.vel.x = dir.x * (hit.knock || 2); this.vel.z = dir.z * (hit.knock || 2);
      this.setState('hitstun');
      this.stun = hit.stun ?? 0.38;
    }
    if (dir.lengthSq() > 0) this.yaw = Math.atan2(-dir.x, -dir.z);
  }

  die() {
    this.alive = false;
    this.setState('dead');
  }

  tickCommon(dt) {
    this.stateT += dt;
    if (this.iframes > 0) this.iframes -= dt;
    if (this.portalCd > 0) this.portalCd -= dt;
    if (this.poise < this.maxPoise && this.game.time - this.lastHitT > 2) this.poise = Math.min(this.maxPoise, this.poise + dt * this.maxPoise * 0.5);
    // portals carry anyone (heroes and enemies alike)
    const tp = this.game.portals.check(this);
    if (tp) this.onTeleport?.(tp);
  }

  syncRig() {
    if (!this.rig) return;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }
}
Actor.nextId = 1;
