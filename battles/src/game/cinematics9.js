import * as THREE from 'three';
import { P } from '../entities/rig.js';
import { LINES9 } from '../data/story9.js';
import { shots, rel } from './cinematics.js';
import { CV, GATE_CITY_CV, cvPos as W, CHAMPIONS } from '../world/convergence.js';
import { spawnChampion } from '../entities/war-enemies.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const F0 = CV.floor;

function closeOn(g, who) {
  const pl = g.player, is = g.companion;
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah' && is?.enabled) return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  const b = g.boss;
  if (who === 'prime' && b?.kind === 'prime' && b.rig.root.visible) return shots.still(rel(b, 1.2, 2.4, 3.6), rel(b, 0, 2.1, 0), 44);
  const champ = { rayleeLight: 'raylee', king: 'king', brady: 'brady', queen: 'queen', gavin: 'gavin', altcolton: 'omni' }[who];
  if (champ) { const c = g.actors.find((a) => a.isAlly && a.champ === champ && a.alive); if (c) return shots.still(rel(c, 1.0, 1.7 * (c.rig.scale || 1), 2.6), rel(c, 0, 1.6 * (c.rig.scale || 1), 0), 44); }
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
/** The champions who joined, standing by Colton. */
export function alliesOf(g) { return g.actors.filter((a) => a.isAlly && a.alive); }

/**
 * Chapter 9 cutscenes. Every script leaves the world in the same state whether
 * it is watched or skipped (a skipped script runs to its end instantly).
 */
export const Seq9 = {
  /** Battle City: six skies, and a gate on the east road. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    const gp = GATE_CITY_CV.clone();
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 9 — WAR OF REALITIES');
    d.sfx('rumble');
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(70, 6, -30), V(80, 14, -40), V(90, 30, -60), V(100, 60, -90), 6, 58, 50), 6, { blend: 0 });
    yield d.say('game', LINES9.open[0][1], 3.4);
    yield* converse(g, LINES9.open.slice(1));
    g.unlocks.convergence = true;
    d.sfx('portalOpen', { pitch: 0.6 });
    g.fx.burst(gp.clone().setY(2.6), 60, 0xffd98a, { speed: 6, size: 0.4, tri: true });
    d.shot(shots.still(gp.clone().add(V(-6, 3, 6)), gp.clone().setY(2.6), 44), 999, { blend: 0.4, hold: true });
    yield d.say('game', LINES9.openRest[0][1], 4.2);
    yield* converse(g, LINES9.openRest.slice(1));
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.ui.overlay.hide();
  },

  /** First look: six fronts at war around the Collision Point. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion, C = g.convergence;
    g.musicOverride = 'silence';
    const land = C.spot('landing');
    putHeroes(g, land, W(0, F0, 0));
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, F0, 0) };
    d.shot(shots.dolly(W(0, F0 + 4, 92), W(0, F0 + 40, 110), W(0, F0 + 6, 60), W(0, F0 + 8, 0), 6, 56, 60), 6, { blend: 0.2 });
    d.sfx('rumble');
    yield d.say('game', LINES9.arrive[0][1], 3.6);
    g.musicOverride = 'convergence';
    d.shot(shots.orbit(W(0, F0, 0), 70, 34, 0.3, 1.6, 7, 54, 4), 7, { blend: 0.5 });
    yield* converse(g, LINES9.arrive.slice(1, 3));
    yield d.line(LINES9.arrive[3]);
    yield* converse(g, LINES9.arrive.slice(4));
    d.shot(shots.still(W(10, F0 + 5, 70), C.anchorPos(1).setY(F0 + 4), 46), 999, { blend: 0.4, hold: true });
    yield* converse(g, LINES9.arriveRest);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** A front falls; its champion (if any) walks out of the dust. */
  *captured(g, i, champ) {
    const d = g.director, pl = g.player, C = g.convergence, f = C.front(i);
    const A = f.anchor.pos.clone();
    pl.lockedPose = (t) => P.idle(t);
    d.shot(shots.orbit(A.clone(), 10, 5, pl.yaw + 2.4, pl.yaw + 3.2, 3.2, 48, 3), 3.2, { blend: 0.3 });
    yield d.say('game', `${f.name.toUpperCase()} — CAPTURED. ${LINES9.captured[0][1].replace('The front is yours. ', '')}`, 3.2);
    if (champ) {
      if (!g.actors.some((a) => a.isAlly && a.champ === champ)) {
        const p = pl.pos.clone().add(V(Math.sin(pl.yaw + 0.8) * 3, 0, Math.cos(pl.yaw + 0.8) * 3));
        const c = spawnChampion(g, champ, p);
        c.yaw = Math.atan2(pl.pos.x - c.pos.x, pl.pos.z - c.pos.z); c.syncRig();
        g.fx.burst(c.center, 50, c.C.color, { speed: 8, size: 0.4, tri: true, up: 1 });
        d.sfx('portalEnter', { pitch: 0.9 });
      }
      yield* converse(g, LINES9.champion[champ]);
      g.popup(`${CHAMPIONS[champ].name} joined the alliance — ${CHAMPIONS[champ].why}`, 'perfect');
    } else yield* converse(g, LINES9.noChampion[f.champion] || []);
    pl.lockedPose = null;
  },

  /** The first anchor wakes the twelve levels. */
  *ascend(g) {
    const d = g.director, pl = g.player;
    pl.lockedPose = (t) => P.power(t);
    d.shot(shots.orbit(pl.pos.clone(), 4, 1.8, pl.yaw + 2.6, pl.yaw + 3.6, 4, 44, 1.6), 4, { blend: 0.3 });
    for (let k = 0; k < 12; k++) g.fx.burst(pl.center.add(V(0, 1.2, 0)), 4, 0xffffff, { speed: 3 + k * 0.3, size: 0.35, tri: true });
    g.flash(0xffffff, 0.4);
    d.sfx('triangle', { pitch: 0.7 });
    yield d.say('game', LINES9.ascend[0][1], 3.6);
    yield* converse(g, LINES9.ascend.slice(1));
    g.unlocks.omnigod = true;
    g.profile.data.omniGodForm = true;
    pl.lockedPose = null;
  },

  /** Three anchors: the wall around the Collision Point falls. */
  *barrier(g) {
    const d = g.director, C = g.convergence;
    d.shot(shots.dolly(W(30, F0 + 14, 40), W(20, F0 + 10, 30), W(0, F0 + 6, 0), W(0, F0 + 8, 0), 4, 52, 48), 4, { blend: 0.3 });
    yield d.say('game', LINES9.barrierOpen[0][1], 3.6);
    C.openCore();
    g.flash(0xffffff, 0.4); g.glitch(0.6);
    d.sfx('portalOpen', { pitch: 0.5 });
    g.fx.ring(W(0, F0 + 0.3, 0), 0xffffff, 1, 46, 1);
    yield* converse(g, LINES9.barrierOpen.slice(1));
  },

  /** The Collision Point: Variant Prime and the Reality Engine. */
  *prime(g) {
    const d = g.director, pl = g.player, is = g.companion, C = g.convergence;
    const L = LINES9.primeIntro;
    g.musicOverride = 'silence';
    const b = g.spawnPrime(W(0, F0, -9));
    b.scripted = { pose: (t) => P.idle(t) };
    putHeroes(g, W(-1, F0, 13), b.pos);
    for (const [k, a] of alliesOf(g).entries()) { a.pos.copy(W(-6 + k * 3, F0, 16)); a.vel.set(0, 0, 0); face(a, b.pos); a.syncRig(); }
    b.yaw = Math.atan2(pl.pos.x - b.pos.x, pl.pos.z - b.pos.z);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: b.pos.clone() };
    d.shot(shots.dolly(W(14, F0 + 9, 20), W(7, F0 + 5, 10), W(0, F0 + 8, -20), b.center, 5, 56, 46), 5, { blend: 0.2 });
    d.sfx('rumble');
    yield 1.2;
    yield* converse(g, L.slice(0, 4));
    b.yaw += Math.PI;
    d.shot(shots.still(rel(b, 0.8, 2.2, -3.4), rel(b, 0, 1.6, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.say('game', L[4][1], 3.6);
    b.yaw -= Math.PI;
    yield* converse(g, L.slice(5, 7));
    b.scripted = { pose: (t) => P.victory(t) };
    b.startPhase1();
    g.flash(0xffd98a, 0.3);
    yield* converse(g, L.slice(7));
    g.musicOverride = null;
    g.ui.bossCard('VARIANT PRIME', 'The Colton who won every war.');
    yield 2;
    b.scripted = null;
    b.cd = 1.2;
    is.scripted = null;
    pl.lockedPose = null;
    C.locked = true;
  },

  *primePhase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 3, 2.2, 7), rel(b, 2, 2.8, 5.5), rel(b, 0, 1.8, 0), rel(b, 0, 2, 0), 3, 52, 46), 3, { blend: 0.4 });
    yield d.line(LINES9.phase2[0]);
    g.setupPrimePhase2(b);
    d.sfx('glitch', { pitch: 0.6 });
    yield d.say('game', LINES9.phase2[1][1], 2.6);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.6;
    g.ui.hint(LINES9.phase2Tip, 11);
  },

  *primePhase3(g, b) {
    const d = g.director, pl = g.player;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.victory(t) };
    d.shot(shots.orbit(b.pos.clone(), 9, 3.4, pl.yaw + 2.2, pl.yaw + 3, 3, 52, 2.2), 3, { blend: 0.4 });
    yield d.line(LINES9.phase3[0]);
    g.setupPrimePhase3(b);
    d.sfx('roar', { pitch: 1.2 });
    yield d.say('game', LINES9.phase3[1][1], 2.8);
    const allies = alliesOf(g);
    if (allies.length) {
      d.shot(shots.still(rel(pl, -2.5, 2.4, 5), rel(pl, 0, 1.6, 0), 52), 999, { blend: 0.35, hold: true });
      yield* converse(g, LINES9.phase3Allies);
      yield d.say('game', `${allies.map((a) => a.C.name).join(', ')} — ${allies.length === 1 ? 'one champion' : allies.length + ' champions'} stand with you. TOTAL CONVERGENCE will need ${Math.max(1, 4 - Math.min(3, allies.length))} node${4 - Math.min(3, allies.length) === 1 ? '' : 's'} broken.`, 3.6);
    } else yield* converse(g, LINES9.phase3Alone);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint(LINES9.phase3Tip, 12);
  },

  /** He goes down; the decision follows. */
  *primeDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 7, 2.2, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 42, 1.4), 2.2, { blend: 0.1 });
    g.flash(0xffd98a, 0.7); g.shake(0.8);
    d.sfx('explosion', { size: 1.2, pitch: 0.8 });
    g.fx.burst(b.center, 90, 0xffd98a, { speed: 12, size: 0.45, up: 1.2, tri: true });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    b.clearHazards(true);
    for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss) { a.alive = false; a.removeMe = true; }
    if (pl.transformed) pl.setForm('base');
    pl.vel.set(0, 0, 0);
    const toB = V(b.pos.x - pl.pos.x, 0, b.pos.z - pl.pos.z);
    if (toB.length() > 8 || toB.length() < 3) { pl.pos.copy(b.pos).addScaledVector(b.forward, 5); pl.pos.y = g.col.groundHeight(pl.pos.x, pl.pos.z, b.pos.y + 2, 0.4); }
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    b.yaw = pl.yaw + Math.PI;
    is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.pos.y = pl.pos.y; is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.sit() };
    g.musicOverride = 'emotional';
    yield* converse(g, LINES9.defeat.slice(0, 3));
    d.sfx('glitch', { pitch: 0.5 });
    yield d.say('game', LINES9.defeat[3][1], 3.4);
    yield* converse(g, LINES9.defeat.slice(4));
    pl.lockedPose = (t) => P.idle(t);
  },

  /** After the decision; then PLAYER_UNKNOWN, and the camp at the landing. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, C = g.convergence;
    const L = LINES9[choice + 'After'];
    pl.lockedPose = (t) => P.idle(t);
    d.shot(shots.orbit(b.pos.clone(), 7, 2.4, pl.yaw + 2.2, pl.yaw + 2.9, 5, 46, 1.4), 5, { blend: 0.3 });
    if (choice === 'recruit') {
      b.scripted = { pose: (t) => P.idle(t) };
      yield* converse(g, L.slice(0, 4));
      g.fx.ring(W(0, F0 + 0.3, 0), 0xffd98a, 1, 160, 1.4);
      yield d.say('game', L[4][1], 3.2);
    } else {
      yield d.line(L[0]);
      g.flash(0xffffff, 0.6); g.shake(0.6);
      d.sfx('crumble', { pitch: 0.6 });
      for (const l of b.engineLights) l.visible = false;
      b.engine.visible = false;
      g.fx.burst(b.center, 70, 0xffd98a, { speed: 9, size: 0.4, tri: true });
      yield d.say('game', L[1][1], 3);
      yield* converse(g, L.slice(2, 3));
      yield d.say('game', L[3][1], 3.4);
    }
    // PLAYER_UNKNOWN at the spire
    const sp = C.spot('spire');
    const ghost = C.showUnknown(W(-2.6, F0, -4), sp);
    d.shot(shots.still(W(6, F0 + 3, 8), W(0, F0 + 4, -4), 44), 999, { blend: 0.4, hold: true });
    g.musicOverride = 'silence';
    yield d.say('game', LINES9.unknown[0][1], 3.6);
    yield d.line(LINES9.unknown[1]);
    yield d.line(LINES9.unknown[2]);
    C.drainSpire();
    g.fx.beam(W(0, F0 + 7, -4), W(-2.6, F0 + 1.4, -4), 0.3, 0xffffff, 0.6);
    d.sfx('fragment', { pitch: 0.5 });
    yield d.say('game', LINES9.unknown[3][1], 3.6);
    yield d.line(LINES9.unknown[4]);
    yield d.line(LINES9.unknown[5]);
    if (ghost) { g.fx.burst(ghost.position.clone().setY(F0 + 1.2), 40, 0xc8ccd8, { speed: 6, size: 0.3 }); ghost.removeFromParent(); }
    g.glitch(1);
    yield d.say('game', LINES9.unknown[6][1], 3);
    g.removeBoss();
    C.locked = false;
    // the camp at the landing, later
    const fire = C.spot('fire');
    const place = () => { pl.pos.copy(fire).add(V(3, 0, 3)); is.pos.copy(fire).add(V(4, 0, 0.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z); for (const [k, a] of alliesOf(g).entries()) { a.pos.copy(fire).add(V(-3 + k * 1.6, 0, -2.5)); face(a, fire); a.vel.set(0, 0, 0); a.syncRig(); } };
    if (!d.skipping && g.ui.fade) { g.ui.fade(0.4, () => { place(); g.camera.snap(); }); yield 0.8; } else place();
    C.campOn = true;
    is.scripted = { face: fire.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    g.musicOverride = 'emotional';
    d.shot(shots.orbit(fire.clone(), 8, 3, 0.2, 1.4, 8, 48, 0.8), 8, { blend: 0.4 });
    yield* converse(g, LINES9.ending.slice(0, 4));
    d.shot(shots.dolly(W(-10, F0 + 6, 96), W(0, F0 + 40, 120), fire, W(0, F0 + 12, 0), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES9.ending[4][1], 3);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(9);
  },
};
