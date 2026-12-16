import * as THREE from 'three';
import { clamp, damp, wrapAngle, lerp, screenFov } from '../core/util.js';

/**
 * Third-person orbit camera: mouse/stick look, wall collision, lock-on
 * framing, over-the-shoulder portal aiming, trauma-based shake, FOV kicks and
 * scripted cinematic shots that blend in and out of gameplay.
 */
export class CameraRig {
  constructor(engine, game) {
    this.cam = engine.camera;
    this.game = game;
    this.yaw = Math.PI;
    this.pitch = 0.22;
    this.dist = 6;
    this.curDist = 6;
    this.aim = false;
    this.aimBlend = 0;
    this.trauma = 0;
    this.fovKick = 0;
    this.pivot = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.shot = null; // cinematic
    this.shotBlend = 0;
    this.lock = null;
    this.extraDist = 0;
    this.ray = new THREE.Raycaster();
  }

  setAim(on) { this.aim = on; }
  snap() { this.snapNext = true; }

  /** Start a cinematic shot: fn(t) => { pos, look, fov? }. */
  play(fn, dur, { blend = 0.35, hold = false } = {}) {
    this.shot = { fn, dur, t: 0, blend, hold };
  }
  stopShot() { this.shot = null; }

  toggleLock() {
    const g = this.game, pl = g.player;
    if (this.lock) { this.lock = null; pl.lockTarget = null; return; }
    // nearest visible hostile within 35 m, weighted toward screen centre
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    let best = null, bs = Infinity;
    for (const a of g.actors) {
      if (!a.alive || a.team === 'hero' || a.untargetable) continue;
      const d = a.pos.distanceTo(pl.pos);
      if (d > 35) continue;
      const to = new THREE.Vector3(a.pos.x - pl.pos.x, 0, a.pos.z - pl.pos.z).normalize();
      const s = d * (2 - to.dot(fwd)) + (a.isBoss ? -10 : 0);
      if (s < bs) { bs = s; best = a; }
    }
    this.lock = best;
    pl.lockTarget = best;
  }

  shake(amount) { this.trauma = Math.min(1, this.trauma + amount * this.game.settings.get('cameraShake')); }

  aimDir() { const d = new THREE.Vector3(); this.cam.getWorldDirection(d); return d; }

  /** Raycast from the camera through the screen centre. */
  aimHit(maxDist = 70) {
    const g = this.game;
    const o = this.cam.position.clone();
    const d = this.aimDir();
    // start the ray at the player's depth so it can't hit things behind him
    const skip = Math.max(0, this.curDist - 0.5);
    o.addScaledVector(d, skip);
    const hit = g.col.raycast(o, d, maxDist);
    if (!hit) return null;
    return { point: new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z), normal: new THREE.Vector3(hit.nx, hit.ny, hit.nz), dist: hit.t, box: hit.box };
  }

  update(dt, rawDt) {
    const g = this.game, pl = g.player, s = g.settings;
    // look input (works in slow motion at full speed)
    const look = g.input.consumeLook(rawDt);
    if (!this.shot || !this.shot.hold) {
      const sens = 0.0024 * s.get('sensitivity') * (this.aim ? 0.6 : 1);
      this.yaw -= look.x * sens;
      this.pitch += look.y * sens * (s.get('invertY') ? -1 : 1);
      // aiming may look steeply up at rooftops; afterwards the view eases back down
      const minP = this.aim ? -1.3 : -0.62;
      this.pitch = Math.min(this.pitch, 1.25);
      if (this.pitch < -1.3) this.pitch = -1.3;
      if (this.pitch < minP) this.pitch += (minP - this.pitch) * damp(5, rawDt);
    }
    if (this.lock && (!this.lock.alive || this.lock.untargetable || this.lock.pos.distanceTo(pl.pos) > 45)) { this.lock = null; pl.lockTarget = null; }
    if (this.lock && !this.aim) {
      const t = this.lock;
      const want = Math.atan2(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z);
      this.yaw += wrapAngle(want - this.yaw) * damp(4, rawDt);
      const dy = (t.pos.y + t.height * 0.5) - (pl.pos.y + 1.6);
      const dd = Math.max(2, t.pos.distanceTo(pl.pos));
      const wantP = clamp(0.2 - Math.atan2(dy, dd) * 0.6, -0.4, 0.9);
      this.pitch += (wantP - this.pitch) * damp(2.5, rawDt);
    }
    this.aimBlend += ((this.aim ? 1 : 0) - this.aimBlend) * damp(12, rawDt);
    const ab = this.aimBlend;

    // pivot follows the player smoothly (snappier vertically on landings)
    const target = new THREE.Vector3(pl.pos.x, pl.pos.y + 1.65, pl.pos.z);
    if (this.snapNext) { this.pivot.copy(target); this.snapNext = false; }
    else {
      this.pivot.x += (target.x - this.pivot.x) * damp(18, rawDt);
      this.pivot.z += (target.z - this.pivot.z) * damp(18, rawDt);
      this.pivot.y += (target.y - this.pivot.y) * damp(10, rawDt);
    }
    const baseDist = (g.boss?.alive ? 7.6 : pl.transformed ? 6.8 : 6) + this.extraDist;
    const want = lerp(baseDist, 2.4, ab);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, -sp, Math.cos(this.yaw) * cp);
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const shoulder = lerp(0.45, 0.85, ab);
    const piv = this.pivot.clone().addScaledVector(right, shoulder).add(new THREE.Vector3(0, lerp(0, 0.15, ab), 0));
    // collision: pull in when a wall is between pivot and camera
    const back = dir.clone().multiplyScalar(-1);
    const hit = g.col.raycast(piv, back, want + 0.4);
    let allowed = want;
    if (hit) allowed = Math.max(0.9, hit.t - 0.4);
    this.curDist = allowed < this.curDist ? allowed : this.curDist + (allowed - this.curDist) * damp(3, rawDt);
    const camPos = piv.clone().addScaledVector(back, this.curDist);
    const groundY = g.col.groundHeight(camPos.x, camPos.z, camPos.y, 0.2, 0.2);
    if (camPos.y < groundY + 0.4) camPos.y = groundY + 0.4;
    const lookAt = piv.clone().addScaledVector(dir, 10);

    // shake
    this.trauma = Math.max(0, this.trauma - rawDt * 1.5);
    const sh = this.trauma * this.trauma;
    const tt = g.realTime * 40;
    const off = new THREE.Vector3(Math.sin(tt * 1.1) * 0.5, Math.sin(tt * 1.7 + 1) * 0.4, Math.sin(tt * 1.3 + 2) * 0.5).multiplyScalar(sh * 0.6);

    // FOV
    const sprintKick = pl.sprinting ? 6 : 0;
    const dashKick = pl.action?.kind === 'dodge' ? 8 : 0;
    this.fovKick += ((sprintKick + dashKick) - this.fovKick) * damp(6, rawDt);
    let fov = s.get('fov') + this.fovKick - ab * 14;

    // cinematic override
    if (this.shot) {
      const sh2 = this.shot;
      sh2.t += rawDt;
      const r = sh2.fn(Math.min(sh2.t, sh2.dur));
      const bIn = clamp(sh2.t / Math.max(0.001, sh2.blend), 0, 1);
      const k = bIn * bIn * (3 - 2 * bIn);
      camPos.lerp(r.pos, k);
      lookAt.lerp(r.look, k);
      if (r.fov) fov = lerp(fov, r.fov, k);
      if (sh2.t >= sh2.dur && !sh2.hold) { this.shot = null; this.curDist = camPos.distanceTo(piv); }
    }
    this.cam.position.copy(camPos).add(off);
    this.cam.lookAt(lookAt);
    this.cam.rotateZ(Math.sin(tt * 0.9) * sh * 0.05);
    fov = screenFov(fov, this.cam.aspect);
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    this.pos.copy(camPos);
    this.look.copy(lookAt);
  }
}
