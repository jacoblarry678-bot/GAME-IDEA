import * as THREE from 'three';
import { P, Rig, CHARACTER_LOOKS } from '../entities/rig.js';
import { LINES10 } from '../data/story10.js';
import { shots, rel } from './cinematics.js';
import { LS, GATE_CITY_LS, lsPos as W } from '../world/lostsave.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const F0 = LS.floor;
const AZ = -96; // the Last Day plaza, relative to the Lost Save

function closeOn(g, who) {
  const pl = g.player, is = g.companion, b = g.boss;
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah' && is?.enabled) return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  if ((who === 'unknown' || who === 'wren') && b?.kind === 'player2' && b.rig.root.visible) return shots.still(rel(b, 1.0, 1.9, 3.0), rel(b, 0, 1.6, 0), 42);
  return null;
}
function* converse(g, lines) {
  const d = g.director;
  for (const l of lines) {
    const s = closeOn(g, l[0]);
    if (s) d.shot(s, 999, { blend: 0.35, hold: true });
    yield l[0] === 'game' ? d.say('game', l[1], 3.8) : d.line(l);
  }
}
function face(a, p) { a.yaw = Math.atan2(p.x - a.pos.x, p.z - a.pos.z); }
function putHeroes(g, p, look, side = 2.2) {
  const pl = g.player, is = g.companion;
  pl.pos.copy(p); pl.vel.set(0, 0, 0); face(pl, look);
  if (is?.enabled) { is.pos.copy(p).add(V(side, 0, 0.8)); is.vel.set(0, 0, 0); face(is, look); }
}

/** Swap the Forgotten Player's faceless body for Wren's: the face loads. */
export function revealFace(g, b) {
  if (!b || b.revealed) return;
  b.revealed = true;
  const old = b.rig;
  const r = new Rig(CHARACTER_LOOKS.wren);
  r.root.position.copy(old.root.position);
  r.root.rotation.copy(old.root.rotation);
  g.scene.add(r.root);
  old.dispose();
  b.rig = r;
  b.name = 'Wren';
  b.syncRig?.();
}

/**
 * Chapter 10 cutscenes. Every script leaves the world in the same state whether
 * it is watched or skipped (a skipped script runs to its end instantly).
 */
export const Seq10 = {
  /** Battle City: the fragments went somewhere unfinished. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    const gp = GATE_CITY_LS.clone();
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 10 — THE FORGOTTEN PLAYER');
    d.sfx('blip', { pitch: 0.6 });
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(-20, 8, 60), V(-30, 16, 70), V(-40, 4, 90), V(-48, 3, 96), 6, 58, 50), 6, { blend: 0 });
    yield d.say('game', LINES10.open[0][1], 3.4);
    yield* converse(g, LINES10.open.slice(1));
    g.unlocks.lostsave = true;
    d.sfx('portalOpen', { pitch: 1.4 });
    g.fx.burst(gp.clone().setY(2.6), 60, 0x5affd8, { speed: 6, size: 0.4 });
    d.shot(shots.still(gp.clone().add(V(6, 3, -6)), gp.clone().setY(2.6), 44), 999, { blend: 0.4, hold: true });
    yield d.say('game', LINES10.openRest[0][1], 4.2);
    yield* converse(g, LINES10.openRest.slice(1));
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.ui.overlay.hide();
  },

  /** SAVE 00 — LOADING 25%. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion, L = g.lostsave;
    g.musicOverride = 'silence';
    const land = L.spot('landing');
    putHeroes(g, land, W(0, F0, 0));
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, F0, 0) };
    d.shot(shots.dolly(W(0, F0 + 3, 90), W(0, F0 + 22, 100), W(0, F0 + 4, 60), W(0, F0 + 4, 10), 6, 56, 58), 6, { blend: 0.2 });
    d.sfx('blip', { pitch: 0.8 });
    yield d.say('game', LINES10.arrive[0][1], 3.6);
    g.musicOverride = 'lostsave';
    yield* converse(g, LINES10.arrive.slice(1, 4));
    d.shot(shots.orbit(W(0, F0, 20), 46, 20, 0.3, 1.2, 7, 54, 3), 7, { blend: 0.5 });
    g.glitch(0.5);
    yield* converse(g, LINES10.arrive.slice(4));
    d.shot(shots.still(W(8, F0 + 5, 66), W(-34, F0 + 4, 6), 46), 999, { blend: 0.4, hold: true });
    yield* converse(g, LINES10.arriveRest);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** All three beacons: the wall was a bridge. */
  *loaded(g) {
    const d = g.director, L = g.lostsave;
    d.shot(shots.dolly(W(14, F0 + 10, -20), W(8, F0 + 8, -34), W(0, F0 + 4, -54), W(0, F0 + 3, -80), 5, 52, 48), 5, { blend: 0.3 });
    yield d.say('game', LINES10.loaded[0][1], 3);
    L.openBridge();
    g.flash(0xffffff, 0.4); g.glitch(0.6);
    d.sfx('portalOpen', { pitch: 0.7 });
    g.fx.ring(W(0, F0 + 0.3, -54), 0x5affd8, 1, 24, 1);
    yield d.say('game', LINES10.loaded[1][1], 3.6);
    yield d.line(LINES10.loaded[2]);
  },

  /** The plaza: a bench, a lamp, and someone waiting. */
  *bossIntro(g) {
    const d = g.director, pl = g.player, is = g.companion, L = g.lostsave;
    const T = LINES10.bossIntro;
    g.musicOverride = 'silence';
    const b = g.spawnPlayer2(W(-8.6, F0, AZ - 11.4));
    b.scripted = { pose: () => P.sit() };
    face(b, W(0, F0, AZ + 14));
    putHeroes(g, W(-1, F0, AZ + 13), b.pos);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: b.pos.clone() };
    d.shot(shots.dolly(W(10, F0 + 7, AZ + 18), W(4, F0 + 4, AZ + 6), W(-6, F0 + 2, AZ - 8), b.center, 5, 54, 44), 5, { blend: 0.2 });
    yield 1;
    yield d.say('game', T[0][1], 3.6);
    yield* converse(g, T.slice(1, 5));
    b.scripted = { pose: (t) => P.idle(t) };
    b.pos.copy(W(-4, F0, AZ - 6)); face(b, pl.pos); b.syncRig();
    g.fx.burst(b.center, 20, 0xe8f0ff, { speed: 4, size: 0.3 });
    yield* converse(g, T.slice(5, 8));
    d.sfx('rumble', { pitch: 0.7 });
    yield* converse(g, T.slice(8, 10));
    b.scripted = { pose: (t) => P.power(t) };
    g.flash(0x5affd8, 0.3); g.glitch(0.5);
    yield d.line(T[10]);
    g.musicOverride = null;
    g.ui.bossCard('THE FORGOTTEN PLAYER', 'PLAYER_UNKNOWN. Player two.');
    yield 2;
    b.scripted = null;
    b.cd = 1.2;
    is.scripted = null;
    pl.lockedPose = null;
    L.locked = true;
  },

  *phase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 3, 2.2, 7), rel(b, 2, 2.6, 5.5), rel(b, 0, 1.6, 0), rel(b, 0, 1.8, 0), 3, 52, 46), 3, { blend: 0.4 });
    yield d.line(LINES10.phase2[0]);
    g.setupPlayer2Phase2(b);
    d.sfx('glitch', { pitch: 0.6 });
    yield d.say('game', LINES10.phase2[1][1], 2.6);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.6;
    g.ui.hint(LINES10.phase2Tip, 12);
  },

  *phase3(g, b) {
    const d = g.director, pl = g.player;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.victory(t) };
    d.shot(shots.orbit(b.pos.clone(), 10, 3.6, pl.yaw + 2.2, pl.yaw + 3, 3, 52, 2), 3, { blend: 0.4 });
    yield d.line(LINES10.phase3[0]);
    g.setupPlayer2Phase3(b);
    d.sfx('crumble', { pitch: 0.6 });
    g.shake(0.6);
    yield d.say('game', LINES10.phase3[1][1], 2.8);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint(LINES10.phase3Tip, 12);
  },

  /** The reveal: row two of the high score table loads, and so does the face. */
  *defeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion, L = g.lostsave;
    const T = LINES10.defeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 7, 2.2, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 42, 1.4), 2.2, { blend: 0.1 });
    g.flash(0x5affd8, 0.7); g.shake(0.8);
    d.sfx('explosion', { size: 1.1, pitch: 0.9 });
    g.fx.burst(b.center, 90, 0x5affd8, { speed: 12, size: 0.45, up: 1.2 });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    b.clearHazards(true);
    for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss) { a.alive = false; a.removeMe = true; }
    g.forgetting?.rememberAll({ quiet: true });
    if (pl.transformed) pl.setForm('base');
    pl.vel.set(0, 0, 0);
    const toB = V(b.pos.x - pl.pos.x, 0, b.pos.z - pl.pos.z);
    if (toB.length() > 8 || toB.length() < 3) { pl.pos.copy(b.pos).addScaledVector(b.forward, 4.5); pl.pos.y = g.col.groundHeight(pl.pos.x, pl.pos.z, b.pos.y + 2, 0.4); }
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    b.yaw = pl.yaw + Math.PI;
    is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.pos.y = pl.pos.y; is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.sit() };
    g.musicOverride = 'emotional';
    yield d.say('game', T[0][1], 3.4);
    yield* converse(g, T.slice(1, 5));
    // far away, in the arcade, row two loads
    L.reveal();
    d.shot(shots.still(W(-38.5, F0 + 1.9, 6), W(-42.4, F0 + 1.6, 6), 40), 999, { blend: 0.3, hold: true });
    d.sfx('achievement', { pitch: 0.8 });
    yield d.say('game', T[5][1], 4.2);
    yield* converse(g, T.slice(6, 7));
    revealFace(g, b);
    g.flash(0xffffff, 0.5);
    d.sfx('fragment', { pitch: 0.7 });
    g.fx.burst(b.center, 50, 0x5affd8, { speed: 5, size: 0.35 });
    d.shot(shots.still(rel(b, 0.8, 1.6, 2.6), rel(b, 0, 1.4, 0), 40), 999, { blend: 0.4, hold: true });
    yield d.say('game', T[7][1], 3);
    b.scripted = { pose: (t) => P.idle(t) };
    yield* converse(g, LINES10.reveal);
    g.unlock('reveal');
    pl.lockedPose = (t) => P.idle(t);
  },

  /** After the decision; then the camp at the landing. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, L = g.lostsave;
    const T = LINES10[choice + 'After'];
    pl.lockedPose = (t) => P.idle(t);
    d.shot(shots.orbit(b.pos.clone(), 7, 2.4, pl.yaw + 2.2, pl.yaw + 2.9, 5, 46, 1.4), 5, { blend: 0.3 });
    if (choice === 'promise') {
      yield* converse(g, T.slice(0, 4));
      b.scripted = { pose: () => P.sit() };
      b.pos.copy(W(-8.6, F0, AZ - 11.4)); face(b, W(0, F0, AZ + 14)); b.syncRig();
      d.shot(shots.still(W(-2, F0 + 3, AZ - 2), W(-8.6, F0 + 1.2, AZ - 11.4), 44), 999, { blend: 0.4, hold: true });
      yield d.say('game', T[4][1], 3.6);
    } else {
      yield* converse(g, T.slice(0, 2));
      g.fx.beam(b.center, pl.center, 0.3, 0xffd98a, 0.8);
      d.sfx('fragment', { pitch: 0.5 });
      g.fx.burst(pl.center, 50, 0xffd98a, { speed: 6, size: 0.35 });
      yield d.say('game', T[2][1], 3.4);
      yield d.line(T[3]);
      L.breakArena(1);
      g.glitch(0.6);
      yield d.say('game', T[4][1], 3.4);
    }
    yield* converse(g, LINES10.ending.slice(0, 3));
    L.locked = false;
    L.breakArena(0);
    // the camp at the landing, later
    const fire = L.spot('fire');
    const place = () => { pl.pos.copy(fire).add(V(3, 0, 3)); is.pos.copy(fire).add(V(4, 0, 0.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z); };
    if (!d.skipping && g.ui.fade) { g.ui.fade(0.4, () => { place(); g.camera.snap(); }); yield 0.8; } else place();
    g.removeBoss();
    L.campOn = true;
    is.scripted = { face: fire.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    g.musicOverride = 'emotional';
    d.shot(shots.dolly(W(-8, F0 + 5, 92), W(0, F0 + 30, 110), fire, W(0, F0 + 8, 0), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES10.ending[3][1], 3.4);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(10);
  },
};
