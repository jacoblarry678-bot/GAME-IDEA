import * as THREE from 'three';
import { P } from '../entities/rig.js';
import { LINES, BARKS } from '../data/story.js';
import { LANDMARKS } from '../world/layout.js';
import { clamp, lerp, smooth } from '../core/util.js';

export { BARKS };

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const readTime = (text) => clamp(1.3 + text.length * 0.055, 2.2, 6.5);

/**
 * Runs generator-based cutscenes. A sequence yields:
 *   number            wait that many (real) seconds
 *   { until: fn }     wait until fn() is true (ignored while skipping)
 * Skipping runs the remaining script instantly, so the world always ends up in
 * the same state whether a scene was watched or skipped.
 */
export class Director {
  constructor(game) {
    this.game = game;
    this.cur = null;
    this.skipping = false;
  }
  get active() { return !!this.cur; }
  get skippable() { return !!this.cur?.skippable; }

  run(gen, { skippable = true, lock = true, letterbox = true, onEnd = null } = {}) {
    if (this.cur) this.finish(false);
    const g = this.game;
    g.flushTalk();
    g.party?.forceColton(); // scripts address g.player as Colton and g.companion as Isaiah
    this.cur = { gen, wait: 0, until: null, skippable, lock, onEnd };
    if (lock) {
      const pl = g.player;
      pl.locked = true; pl.invuln = true;
      pl.action = null; pl.aiming = false; pl.blocking = false; pl.portalHold = -1;
      g.camera.setAim(false);
      if (pl.alive && pl.state !== 'idle') pl.setState('idle');
      pl.vel.x = 0; pl.vel.z = 0;
      g.camera.lock = null; pl.lockTarget = null;
    }
    g.ui.cinematic(true, letterbox, skippable);
    this.step(0);
  }

  update(dt) {
    if (!this.cur) return;
    const c = this.cur;
    if (c.wait > 0) { c.wait -= dt; if (c.wait > 0) return; }
    if (c.until) { if (!c.until()) return; c.until = null; }
    this.step(dt);
  }

  step(dt) {
    const c = this.cur;
    for (let guard = 0; guard < (this.skipping ? 400 : 20); guard++) {
      if (this.cur !== c) return;
      const r = c.gen.next(dt);
      if (r.done) { this.finish(true); return; }
      const v = r.value;
      if (this.skipping) continue;
      if (typeof v === 'number') { if (v > 0) { c.wait = v; return; } continue; }
      if (v && v.until) { if (!v.until()) { c.until = v.until; return; } continue; }
    }
  }

  skip() {
    if (!this.cur?.skippable || this.skipping) return;
    const g = this.game;
    this.skipping = true;
    g.voice.cancel();
    g.ui.clearSubtitle();
    this.step(0);
    this.skipping = false;
    g.finishTasks();
    g.camera.stopShot();
  }

  stop() { if (this.cur) this.finish(false); }

  finish(completed) {
    const c = this.cur;
    this.cur = null;
    const g = this.game;
    if (c.lock) { g.player.locked = false; g.player.invuln = false; g.player.lockedPose = null; }
    g.camera.stopShot();
    g.camera.snap();
    g.ui.cinematic(false);
    if (completed) c.onEnd?.();
  }

  // --------------------------------------------------------- helpers for scripts
  say(who, text, dur) {
    const g = this.game;
    const d = dur ?? readTime(text);
    if (!this.skipping) {
      g.ui.subtitle({ who, text }, d);
      if (who === 'game') g.voice.say(text);
    }
    return d + 0.15;
  }
  line([who, text], dur) { return this.say(who, text, dur); }
  sfx(name, opts) { if (!this.skipping) this.game.audio.play(name, opts); }
  shot(fn, dur, opts) { if (!this.skipping) this.game.camera.play(fn, dur, opts); }
}

// ------------------------------------------------------------------ camera shot helpers
export const shots = {
  still: (pos, look, fov) => () => ({ pos, look, fov }),
  dolly: (p0, p1, l0, l1, dur, fov0, fov1) => (t) => {
    const k = smooth(clamp(t / dur, 0, 1));
    return { pos: p0.clone().lerp(p1, k), look: l0.clone().lerp(l1, k), fov: fov0 && fov1 ? lerp(fov0, fov1, k) : fov0 };
  },
  orbit: (center, r, h, a0, a1, dur, fov, lookH = 0) => (t) => {
    const k = clamp(t / dur, 0, 1);
    const a = lerp(a0, a1, smooth(k));
    return { pos: V(center.x + Math.sin(a) * r, center.y + h, center.z + Math.cos(a) * r), look: V(center.x, center.y + lookH, center.z), fov };
  },
  follow: (actor, off, lookH, fov) => () => {
    const p = actor.pos;
    return { pos: V(p.x + off.x, p.y + off.y, p.z + off.z), look: V(p.x, p.y + lookH, p.z), fov };
  },
};

/** Position relative to an actor's facing: (right, up, forward). */
export function rel(actor, r, u, f) {
  const fw = actor.forward, rt = V(-fw.z, 0, fw.x);
  return actor.pos.clone().addScaledVector(rt, r).addScaledVector(fw, f).add(V(0, u, 0));
}

// ================================================================== sequences
export const Seq = {
  /** The scripted opening from the design brief, beat for beat. */
  *opening(g) {
    const d = g.director, ui = g.ui, pl = g.player, is = g.companion, at = g.atmo;
    const L = LINES.opening;
    ui.overlay.show();
    at.setFracture(0.36);
    pl.lockedPose = () => P.down();
    is.scripted = { face: pl.pos.clone() };
    g.musicOverride = 'silence';
    yield 1.4;
    ui.overlay.text(`GAME VOICE: ${L.connect}`); d.sfx('blip'); if (!d.skipping) g.voice.say(L.connect);
    yield 2.8;
    ui.overlay.triangle(true); d.sfx('triangle');
    yield 1.8;
    ui.overlay.text(L.detected); if (!d.skipping) g.voice.say(L.detected); d.sfx('blip', { pitch: 1.2 });
    yield 2.4;
    ui.overlay.glitch(1.4); d.sfx('glitch'); g.glitch(1.4);
    yield 0.6;
    ui.overlay.text(L.corrupted, 'corrupt'); if (!d.skipping) g.voice.say(L.corrupted); d.sfx('glitch', { pitch: 0.7 });
    yield 2.6;
    // Battle City
    const head = pl.pos.clone().add(V(0, 0.4, 0));
    d.shot(shots.dolly(rel(pl, 1.2, 1.6, 1.6), rel(pl, 1.6, 2.4, 2.6), head, head.clone().add(V(0, 0.3, 0)), 6, 50, 56), 6, { blend: 0 });
    ui.overlay.fadeOut(2.6);
    d.sfx('heartbeat');
    g.musicOverride = 'emotional';
    // Isaiah approaches
    const meet = pl.pos.clone().add(V(1.5, 0, -1.6));
    is.scripted = { to: meet, speed: 3.4, face: pl.pos.clone() };
    yield 2.0;
    d.shot(shots.dolly(rel(pl, 2.6, 1.0, 1.2), rel(pl, 2.8, 1.3, 0.2), is.pos.clone().add(V(0, 1.4, 0)), meet.clone().add(V(0, 1.6, 0)), 3, 50, 46), 3, { blend: 0.5 });
    const t0 = g.realTime;
    yield { until: () => is.pos.distanceTo(meet) < 0.9 || g.realTime - t0 > 5 };
    yield 0.3;
    yield d.line(L.wake1);
    pl.lockedPose = (t) => P.relaxed(t);
    d.sfx('land', { vol: 0.4 });
    yield 1.0;
    d.shot(shots.dolly(rel(pl, 1.4, 1.5, -2.4), rel(pl, 1.0, 1.2, -3.4), rel(pl, -2, 6, 10), rel(pl, -4, 14, 20), 5, 62, 70), 5, { blend: 0.6 });
    yield d.line(L.wake2);
    yield d.line(L.wake3);
    // the fracture tears open
    const look = V(0, 150, -60);
    d.shot(shots.dolly(rel(pl, 2.5, 1.2, -3.5), rel(pl, 3, 0.8, -5.5), look, look.clone().add(V(0, 15, 0)), 5.5, 70, 80), 5.5, { blend: 0.8 });
    d.sfx('rumble', { dur: 5, vol: 1 }); d.sfx('glitch', { vol: 0.8, pitch: 0.5 });
    g.tween(4.2, (k) => at.setFracture(lerp(0.36, 1, smooth(k))));
    g.shake(0.6);
    yield 1.2;
    g.flash(0xb08cff, 0.5); g.shake(0.5); g.glitch(0.8);
    yield 3.4;
    // title reveal
    g.musicOverride = 'menu';
    if (!d.skipping) g.music.play('menu', { now: true });
    d.shot(shots.dolly(V(30, 30, 140), V(24, 46, 126), V(0, 120, -40), V(0, 140, -60), 6, 60, 58), 6, { blend: 0.5 });
    ui.overlay.title(true); d.sfx('triangle', { pitch: 0.5 }); d.sfx('explosion', { size: 1.5, vol: 0.5 });
    yield 5.2;
    ui.overlay.title(false);
    yield 0.6;
    yield d.say('game', L.newgame, 2.6);
    ui.overlay.hide();
    at.setFracture(1);
    g.musicOverride = null;
    is.scripted = null;
    pl.lockedPose = null;
    g.profile.unlockTrack('menu');
  },

  /** Picking up the Zero Point fragment on the Signal Tower roof. */
  *fragment(g, pos) {
    const d = g.director, pl = g.player;
    pl.lockedPose = (t) => P.power(t);
    d.shot(shots.orbit(pl.pos.clone(), 4.2, 1.6, pl.yaw + 0.6, pl.yaw + 2.2, 5, 55, 1.2), 5, { blend: 0.5 });
    d.sfx('fragment'); d.sfx('charge');
    g.fx.flash(pos, 0x9fd0ff, 1, 5, 0.6);
    g.fx.burst(pos, 60, 0x9fd0ff, { speed: 8, size: 0.4, tri: true });
    g.glitch(0.5);
    g.musicOverride = 'emotional';
    yield 1.6;
    g.fx.ring(pl.pos.clone().setY(pl.pos.y + 0.2), 0xbfe6ff, 0.5, 9, 1.2);
    g.flash(0xbfe6ff, 0.5);
    yield d.say('game', LINES.fragment.voice, 3.4);
    g.unlocks.maxpower = true;
    g.profile.unlockForm('maxpower');
    pl.charge = 100;
    yield d.line(LINES.fragment.c1);
    pl.lockedPose = (t) => P.relaxed(t);
    d.shot(shots.dolly(rel(pl, 2.4, 2, 3), rel(pl, 3, 3.5, 5), V(48, 8, 48), V(48, 22, 48), 4, 60, 60), 4, { blend: 0.5 });
    g.atmo.riftTarget = 0;
    yield d.line(LINES.fragment.i1);
    g.musicOverride = null;
    pl.lockedPose = null;
  },

  /** Ezra arrives in the plaza. */
  *bossIntro(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES.bossIntro;
    g.musicOverride = 'silence';
    // stand the heroes at the plaza edge
    const pp = V(0, 0, 26), ip = V(3, 0, 28);
    pl.pos.copy(pp); pl.vel.set(0, 0, 0); pl.yaw = Math.PI; pl.lockedPose = (t) => P.idle(t);
    is.pos.copy(ip); is.vel.set(0, 0, 0); is.scripted = { face: V(0, 0, 0) };
    for (const a of g.actors) if (a.team === 'enemy' && a.alive) { a.alive = false; a.removeMe = true; }
    const b = g.spawnBoss(V(0, 16, -4), 1);
    b.flying = true; b.hoverGoal = V(0, 16, -4);
    b.scripted = { pose: (t) => P.float(t) };
    b.transitioning = true;
    b.yaw = 0;
    b.rig.root.visible = false;
    const rift = V(0, 16, -4);
    d.shot(shots.dolly(V(6, 3, 34), V(4, 4, 30), V(0, 10, -4), V(0, 15, -4), 4, 60, 52), 4, { blend: 0.4 });
    d.sfx('rumble', { dur: 3 });
    g.fx.ring(rift, 0xb04cff, 0.5, 9, 1.5, V(0, 0, 1));
    yield 1.2;
    d.sfx('portalOpen', { vol: 1 }); d.sfx('glitch');
    g.fx.flash(rift, 0xc080ff, 1.2, 8, 0.8);
    g.fx.burst(rift, 80, 0xb04cff, { speed: 10, size: 0.5, tri: true });
    b.rig.root.visible = true;
    g.glitch(0.8);
    yield 1.6;
    // descent
    b.hoverGoal = V(0, 1.6, -4);
    d.shot(shots.dolly(V(-5, 2, 8), V(-4, 1.6, 6), V(0, 8, -4), V(0, 2.6, -4), 3.2, 50, 46), 3.2, { blend: 0.4 });
    yield d.line(L[0]);
    yield 0.6;
    b.flying = false; b.hoverGoal = null; b.vel.set(0, 0, 0); b.pos.y = 0;
    b.scripted = { pose: (t) => P.idle(t) };
    g.fx.ring(V(0, 0.2, -4), 0xb04cff, 0.5, 8, 0.6);
    d.sfx('land', { vol: 1 }); g.shake(0.4);
    // dialogue
    d.shot(shots.still(rel(b, 1.4, 2.0, 3.4), rel(b, 0, 2.0, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.still(rel(pl, -1.2, 1.9, 2.6), rel(pl, 0, 1.7, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[2]);
    d.shot(shots.still(rel(b, -1.0, 2.1, 3.0), rel(b, 0, 2.1, 0), 40), 999, { blend: 0.3, hold: true });
    yield d.line(L[3]);
    yield d.line(L[4]);
    d.shot(shots.still(V(9, 3, 16), V(0, 1.6, 10), 55), 999, { blend: 0.4, hold: true });
    yield d.line(L[5]);
    d.shot(shots.dolly(rel(b, 0.8, 1.8, 2.6), rel(b, 0.6, 1.9, 2.0), rel(b, 0, 2, 0), rel(b, 0, 2.1, 0), 4, 40, 34), 4, { blend: 0.3 });
    b.scripted = { pose: (t) => P.power(t) };
    d.sfx('charge');
    yield d.line(L[6]);
    d.shot(shots.still(rel(pl, 0.9, 1.7, 2.2), rel(pl, 0, 1.7, 0), 40), 999, { blend: 0.25, hold: true });
    pl.lockedPose = () => P.block();
    yield d.line(L[7]);
    // name card
    d.shot(shots.orbit(b.pos.clone(), 6, 1.4, 0.4, -0.4, 3.4, 48, 1.6), 3.4, { blend: 0.3 });
    g.ui.bossCard('RIFT MASTER EZRA', 'Echo of an erased timeline');
    d.sfx('roar'); g.shake(0.5);
    g.fx.aura(b.pos, 1.2, 0xc040ff, 40, { h: 3, rise: 3 });
    yield 3.2;
    b.scripted = null;
    b.transitioning = false;
    b.cd = 1.5;
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.camera.yaw = Math.PI;
    g.beginBossFight();
  },

  /** Phase II: Ezra takes to the sky behind a shield fed by rooftop anchors. */
  *bossPhase2(g, b) {
    const d = g.director;
    g.shake(0.5); d.sfx('roar', { at: b.pos });
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.float(t) };
    b.flying = true; b.hoverGoal = V(0, 14, 0);
    d.shot(shots.dolly(V(10, 3, 18), V(8, 5, 16), b.center, V(0, 13, 0), 3.5, 55, 60), 3.5, { blend: 0.4 });
    yield d.line(LINES.phase2[0]);
    g.setupPhase2(b);
    g.flash(0xb04cff, 0.4); d.sfx('portalOpen');
    for (const a of g.anchors) {
      const toC = V(-a.pos.x, 0, -a.pos.z).normalize();
      const cam = a.pos.clone().addScaledVector(toC, 11).add(V(0, 4, 0));
      d.shot(shots.dolly(cam, cam.clone().addScaledVector(toC, -3), a.center, a.center, 1.4, 55, 50), 1.4, { blend: 0.15 });
      d.sfx('crumble', { at: a.pos });
      yield 1.4;
    }
    d.shot(shots.still(V(0, 4, 30), V(0, 12, 0), 62), 999, { blend: 0.3, hold: true });
    yield d.line(LINES.phase2[1]);
    b.scripted = null;
    b.transitioning = false;
    g.ui.hint('Ezra is shielded. Destroy the 3 Rift Anchors on the surrounding rooftops — hold F to aim a portal up there.', 8);
  },

  /** Phase III: the rift swallows the plaza. */
  *bossPhase3(g, b) {
    const d = g.director, city = g.city;
    b.move = null;
    b.scripted = { pose: (t) => P.power(t) };
    if (b.flying) { b.flying = false; }
    b.state = 'idle';
    d.shot(shots.dolly(rel(b, 2, 1.6, 5), rel(b, 1.2, 2.2, 3.4), rel(b, 0, 1.8, 0), rel(b, 0, 2.2, 0), 3, 50, 42), 3, { blend: 0.4 });
    d.sfx('roar', { vol: 1, pitch: 0.8 });
    g.glitch(1.2);
    yield d.line(LINES.phase3[0]);
    g.musicOverride = 'boss3';
    g.setupPhase3(b);
    d.shot(shots.dolly(V(24, 18, 44), V(30, 30, 50), V(0, 6, 0), V(0, 30, -20), 5, 65, 72), 5, { blend: 0.5 });
    d.sfx('rumble', { dur: 5, vol: 1 }); d.sfx('explosion', { size: 2, vol: 0.8 });
    // the plaza ring cracks apart: tear chunks out of the nearest buildings
    const hits = [V(-26, 10, -26), V(26, 14, -26), V(-26, 8, 26), V(26, 12, 26), V(-22, 22, -30), V(30, 20, -22)];
    for (let i = 0; i < hits.length; i++) {
      const p = hits[i];
      g.tween(0.15 * (i + 1), (k) => { if (k >= 1) { city.damageSphere(p, 5.5, 400); g.fx.flash(p, 0xff3a6a, 1, 6, 0.4); g.fx.burst(p, 30, 0xff3a6a, { speed: 10, tri: true }); } });
    }
    g.shake(0.8); g.flash(0xff3a6a, 0.4);
    yield 2.4;
    yield d.line(LINES.phase3[1]);
    yield d.line(LINES.phase3[2]);
    g.musicOverride = null;
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint('Phase III: Ezra is enraged. The arena has shrunk — keep moving and punish his recovery.', 6);
  },

  /** Finisher, Ezra's warning and the end of the slice. */
  *bossDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES.defeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 5, 1.4, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 40, 1.4), 2.2, { blend: 0.1 });
    g.flash(0xffffff, 0.7); g.shake(1);
    d.sfx('explosion', { size: 2 }); d.sfx('glitch', { pitch: 0.6 });
    g.fx.burst(b.center, 120, 0xc080ff, { speed: 16, size: 0.5, tri: true });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    if (pl.transformed) pl.setForm('base');
    pl.vel.set(0, 0, 0);
    const toB = V(b.pos.x - pl.pos.x, 0, b.pos.z - pl.pos.z);
    if (toB.length() > 5 || toB.length() < 2) { pl.pos.copy(b.pos).addScaledVector(b.forward, 3.4); pl.pos.y = g.col.groundHeight(pl.pos.x, pl.pos.z, b.pos.y + 2, 0.4); }
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    b.yaw = pl.yaw + Math.PI;
    is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    g.musicOverride = 'emotional';
    d.shot(shots.still(rel(b, 1.6, 1.2, 2.6), rel(b, 0, 0.6, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[0]);
    d.shot(shots.still(rel(pl, -1.0, 1.8, 2.4), rel(pl, 0, 1.6, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.still(rel(b, -1.4, 1.0, 2.4), rel(b, 0, 0.7, 0), 38), 999, { blend: 0.3, hold: true });
    yield d.line(L[2]);
    d.shot(shots.dolly(rel(b, 1.0, 1.0, 2.2), rel(b, 0.6, 0.9, 1.6), rel(b, 0, 0.7, 0), rel(b, 0, 0.7, 0), 6, 36, 30), 6, { blend: 0.3 });
    yield d.line(L[3]);
    yield d.line(L[4]);
    // Ezra dissolves back into the rift
    d.sfx('portalEnter'); d.sfx('glitch');
    const bp = b.center.clone();
    g.tween(1.6, (k) => { b.rig.root.scale.setScalar((b.rig.scale || 1) * (1 - k) + 0.001); if (k < 1 && Math.random() < 0.6) g.fx.burst(b.center, 6, 0xc080ff, { speed: 4, tri: true }); });
    g.fx.ring(bp, 0xc080ff, 0.4, 6, 1.4, V(0, 1, 0));
    d.shot(shots.still(V(bp.x + 5, bp.y + 1.5, bp.z + 5), bp, 50), 999, { blend: 0.4, hold: true });
    yield 0.6;
    yield d.line(L[5], 2.2);
    yield 0.8;
    g.removeBoss();
    g.atmo.riftTarget = 0;
    g.col.extraBound = null;
    g.enraged = false;
    // outro
    d.shot(shots.dolly(V(-8, 2.4, 10), V(-12, 5, 16), pl.center, V(0, 40, -60), 8, 55, 70), 8, { blend: 0.5 });
    is.scripted = { face: V(0, 60, -70) };
    yield d.line(LINES.outro[0]);
    yield d.line(LINES.outro[1]);
    yield d.line(LINES.outro[2]);
    yield d.say('game', LINES.complete, 3.2);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete();
  },
};

export { LANDMARKS };
