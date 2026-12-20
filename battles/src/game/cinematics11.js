import * as THREE from 'three';
import { P, Rig, CHARACTER_LOOKS } from '../entities/rig.js';
import { LINES11 } from '../data/story11.js';
import { shots, rel } from './cinematics.js';
import { GATE_CITY_AS, asPos as W } from '../world/ascent.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GOLD = 0xffd98a;
const SUM = { x: 0, y: 40, z: -82 }; // the Summit, relative to the Ascent

/** A cutscene figure for Wren (not an actor: Wren does not fight). */
function wrenFigure(g, pos, look) {
  const r = new Rig(CHARACTER_LOOKS.wren);
  r.root.position.copy(pos);
  r.root.rotation.y = Math.atan2(look.x - pos.x, look.z - pos.z);
  r.pose(P.idle(0), 1); r.update(0.016);
  g.scene.add(r.root);
  return r;
}
function dropWren(g) { if (g._wren11) { g._wren11.dispose(); g._wren11 = null; } }

function closeOn(g, who) {
  const pl = g.player, is = g.companion, b = g.boss, w = g._wren11;
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah' && is?.enabled) return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  if (who === 'wren' && w) { const p = w.root.position, fy = w.root.rotation.y; const f = V(Math.sin(fy), 0, Math.cos(fy)); return shots.still(p.clone().addScaledVector(f, 2.4).add(V(-f.z * 0.9, 1.6, f.x * 0.9)), p.clone().setY(p.y + 1.5), 46); }
  if (who === 'limit' && b?.kind === 'limit') return shots.still(rel(b, 2.0, 3.2, 6.0), rel(b, 0, 2.6, 0), 46);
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
/** Which Chapter 10 ending this story follows (story choice, or the profile's). */
function ch10(g) { return g.choices?.ch10 || g.profile?.data.choices?.ch10 || 'promise'; }

/** Colton lets go: Omnipotent God (or nothing at all) becomes the Forgotten God. */
export function letGo(g) {
  const pl = g.player;
  g.unlocks.forgottenGod = true;
  g.profile.data.forgottenGodForm = true;
  g.profile.unlockForm?.('forgottengod');
  if (pl.form !== 'forgottengod') {
    pl.setForm('forgottengod');
    pl.invuln = false; pl.action = null;
    const c = pl.center;
    for (let i = 0; i < 6; i++) g.fx.ring(pl.pos.clone().setY(pl.pos.y + 0.3 + i * 0.7), i % 2 ? 0xdfe4f0 : 0xffffff, 0.4, 6 + i * 4, 1);
    g.fx.burst(c, 140, 0xffffff, { speed: 20, size: 0.5, tri: true });
    g.flash(0xffffff, 0.9); g.glitch(2);
  }
  g.unlock('forgotten_god');
  g.profile.stat('transformations');
  g.events.emit('transformed', { form: 'forgottengod' });
}

/**
 * Chapter 11 cutscenes. Every script leaves the world in the same state whether
 * it is watched or skipped (a skipped script runs to its end instantly).
 */
export const Seq11 = {
  /** Battle City: a thirteenth triangle, only an outline. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 11 — BEYOND OMNIPOTENCE');
    d.sfx('triangle', { pitch: 0.6 });
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(0, 3, 30), V(0, 6, 24), V(0, 10, 0), V(0, 60, -40), 6, 58, 50), 6, { blend: 0 });
    yield d.say('game', LINES11.open[0][1], 3.2);
    yield d.say('game', LINES11.open[1][1], 4.2);
    g.glitch(0.4);
    d.sfx('glitch', { pitch: 0.5 });
    yield d.say('game', LINES11.open[2][1], 3.2);
    yield* converse(g, LINES11.open.slice(3));
    // Wren, either way
    const wp = pl.pos.clone().add(V(-3, 0, 2.5));
    g._wren11 = wrenFigure(g, wp, pl.pos);
    g.fx.burst(wp.clone().setY(wp.y + 1), 30, 0x5affd8, { speed: 4, size: 0.3, tri: true });
    yield* converse(g, LINES11.openWren[ch10(g)] || LINES11.openWren.promise);
    yield* converse(g, LINES11.openRest.slice(0, 2));
    g.unlocks.ascent = true;
    const gp = GATE_CITY_AS.clone();
    d.sfx('portalOpen', { pitch: 0.8 });
    g.fx.burst(gp.clone().setY(3), 60, GOLD, { speed: 6, size: 0.4, up: 1, tri: true });
    d.shot(shots.dolly(gp.clone().add(V(-14, 3, 10)), gp.clone().add(V(-10, 6, 8)), gp.clone().setY(3), gp.clone().setY(40), 5, 50, 56), 5, { blend: 0.4 });
    yield* converse(g, LINES11.openRest.slice(2));
    dropWren(g);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.ui.overlay.hide();
  },

  /** The Threshold: gates with numbers on them. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion, A = g.ascent;
    g.musicOverride = 'silence';
    const land = A.spot('landing');
    putHeroes(g, land, W(0, 8, 19));
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, 8, 19) };
    g._wren11 = wrenFigure(g, land.clone().add(V(-2.4, 0, 1.2)), W(0, 8, 19));
    d.shot(shots.dolly(W(10, 4, 86), W(16, 30, 96), W(0, 4, 60), W(-20, 30, -40), 6, 56, 60), 6, { blend: 0.2 });
    d.sfx('triangle', { pitch: 0.8 });
    yield d.say('game', LINES11.arrive[0][1], 3.6);
    g.musicOverride = 'ascent';
    yield* converse(g, LINES11.arrive.slice(1, 5));
    d.shot(shots.still(W(6, 12, 40), W(0, 40, -82), 52), 999, { blend: 0.4, hold: true });
    g.glitch(0.4);
    yield d.line(LINES11.arrive[5]);
    dropWren(g);
    A.wrenOn = true;
    A.campOn = true;
    A.gatesOn = true;
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** A gate opens: a short look up at the next tier. */
  *gate(g, i) {
    const d = g.director, A = g.ascent;
    const G = A.gates[i];
    const c = G.grp.position.clone().setY(G.grp.position.y + G.h / 2);
    d.shot(shots.orbit(c, 9, 2, g.player.yaw + 2.6, g.player.yaw + 3.2, 2.4, 50, 0), 2.4, { blend: 0.3 });
    yield d.say('game', LINES11.gate[i], 2.4);
    if (i === 3) yield* converse(g, LINES11.twelve);
  },

  /** The Summit: the Limit comes down, carrying the ceiling. */
  *bossIntro(g) {
    const d = g.director, pl = g.player, is = g.companion, A = g.ascent;
    const T = LINES11.bossIntro;
    g.musicOverride = 'silence';
    A.locked = true;
    const hp = A.spot('heroes');
    putHeroes(g, hp, W(SUM.x, SUM.y, SUM.z));
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(SUM.x, SUM.y, SUM.z) };
    g._wren11 = wrenFigure(g, hp.clone().add(V(-3, 0, 2)), W(SUM.x, SUM.y, SUM.z));
    d.shot(shots.dolly(W(14, SUM.y + 6, SUM.z + 22), W(8, SUM.y + 3, SUM.z + 14), W(0, SUM.y + 2, SUM.z), W(0, SUM.y + 14, SUM.z), 5, 56, 52), 5, { blend: 0.2 });
    yield 0.8;
    yield d.say('game', T[0][1], 4);
    const b = g.spawnLimit(A.spot('boss').add(V(0, 18, 0)));
    b.scripted = { pose: (t) => P.power(t) };
    face(b, pl.pos);
    d.sfx('rumble', { pitch: 0.6 });
    d.shot(shots.dolly(W(10, SUM.y + 3, SUM.z + 6), W(8, SUM.y + 2, SUM.z + 2), W(0, SUM.y + 20, SUM.z - 10), W(0, SUM.y + 3, SUM.z - 10), 3.6, 52, 46), 3.6, { blend: 0.3 });
    yield d.say('game', T[1][1], 3.6);
    b.pos.copy(A.spot('boss')); b.vel.set(0, 0, 0); face(b, pl.pos); b.syncRig();
    g.fx.ring(b.pos.clone().setY(b.pos.y + 0.1), GOLD, 1, 14, 0.8);
    g.fx.burst(b.center, 60, GOLD, { speed: 10, size: 0.4, tri: true });
    g.shake(0.6); g.flash(0xfff0c0, 0.3);
    d.sfx('explosion', { size: 0.9, pitch: 0.7 });
    yield 0.6;
    b.scripted = { pose: (t) => P.idle(t) };
    yield* converse(g, T.slice(2, 10));
    b.scripted = { pose: (t) => P.power(t) };
    g.flash(GOLD, 0.3);
    g.musicOverride = null;
    g.ui.bossCard('THE LIMIT', 'Everything stops at Twelve.');
    yield 2;
    // Wren steps back to the edge of the Summit and watches
    if (g._wren11) { g._wren11.root.position.copy(A.spot('heroes').add(V(-7, 0, 7))); g._wren11.root.rotation.y = Math.atan2(SUM.x - (-7), SUM.z - (SUM.z + 21)); }
    b.scripted = null;
    b.cd = 1.2;
    is.scripted = null;
    pl.lockedPose = null;
  },

  *phase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 4, 3, 9), rel(b, 3, 3.4, 7), rel(b, 0, 2.4, 0), rel(b, 0, 2.6, 0), 3, 52, 46), 3, { blend: 0.4 });
    yield d.line(LINES11.phase2[0]);
    g.setupLimitPhase2(b);
    d.sfx('rumble', { pitch: 0.8 });
    yield d.say('game', LINES11.phase2[1][1], 2.6);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint(LINES11.phase2Tip, 12);
  },

  /** LEVEL THIRTEEN: the Limit takes every level — and Colton lets go of the count. */
  *phase3(g, b) {
    const d = g.director, pl = g.player, is = g.companion, A = g.ascent;
    const T = LINES11.phase3;
    b.move = null; b.state = 'idle';
    b.clearPylons();
    g.forgetting?.reset();
    g.party?.forceColton?.();
    const P0 = g.player;
    b.scripted = { pose: (t) => P.power(t) };
    P0.lockedPose = (t) => P.idle(t);
    g.musicOverride = 'silence';
    d.shot(shots.dolly(rel(b, 4, 3, 9), rel(b, 2, 4, 7), rel(b, 0, 2.6, 0), rel(b, 0, 3.4, 0), 3, 52, 44), 3, { blend: 0.4 });
    yield d.line(T[0]);
    // the ceiling comes down on him: every level, every form
    g.fx.beam(b.center.add(V(0, 2, 0)), P0.center, 0.8, GOLD, 1.2);
    if (P0.transformed) P0.setForm('base');
    P0.omniLevel = 0;
    P0.exhausted = 0;
    g.flash(GOLD, 0.5); g.shake(0.5);
    d.sfx('revert', { pitch: 0.5 });
    d.shot(shots.still(rel(P0, -1.4, 1.6, 3), rel(P0, 0, 1.4, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.say('game', T[1][1], 3.4);
    yield d.line(T[2]);
    yield* converse(g, T.slice(3, 4));
    yield* converse(g, T.slice(4, 7));
    // he lets go
    P0.lockedPose = (t) => P.power(t);
    d.shot(shots.orbit(P0.pos.clone(), 5, 1.6, P0.yaw + 2.6, P0.yaw + 4.2, 4.2, 48, 1.2), 4.2, { blend: 0.3 });
    yield d.say('game', T[7][1], 2.4);
    g.musicOverride = 'limit3';
    letGo(g);
    d.sfx('transform', { pitch: 0.35 });
    yield d.say('game', T[8][1], 2.6);
    b.scripted = { pose: () => P.hit() };
    yield* converse(g, LINES11.letGo);
    g.setupLimitPhase3(b);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 1;
    P0.lockedPose = null;
    g.musicOverride = null;
    g.ui.hint(LINES11.phase3Tip, 16);
  },

  /** The Limit kneels; its ceiling cracks. */
  *defeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion, A = g.ascent;
    const T = LINES11.defeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 8, 2.6, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 44, 2), 2.2, { blend: 0.1 });
    g.flash(0xffffff, 0.7); g.shake(0.8);
    d.sfx('explosion', { size: 1.2, pitch: 0.8 });
    g.fx.burst(b.center, 90, GOLD, { speed: 12, size: 0.45, up: 1.2, tri: true });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    b.clearHazards(true);
    for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss) { a.alive = false; a.removeMe = true; }
    if (pl.transformed) pl.setForm('base');
    g.forgetting?.rememberAll({ quiet: true });
    pl.vel.set(0, 0, 0);
    const toB = V(b.pos.x - pl.pos.x, 0, b.pos.z - pl.pos.z);
    if (toB.length() > 9 || toB.length() < 3.5) { pl.pos.copy(b.pos).addScaledVector(b.forward, 5); pl.pos.y = g.col.groundHeight(pl.pos.x, pl.pos.z, b.pos.y + 2, 0.4); }
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    b.yaw = pl.yaw + Math.PI;
    if (is?.enabled) { is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.pos.y = pl.pos.y; is.scripted = { face: b.pos.clone() }; }
    if (g._wren11) { g._wren11.root.position.copy(pl.pos).add(V(-2.4, 0, 1.6)); g._wren11.root.rotation.y = Math.atan2(b.pos.x - g._wren11.root.position.x, b.pos.z - g._wren11.root.position.z); }
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.hit() };
    g.musicOverride = 'emotional';
    yield d.say('game', T[0][1], 3.4);
    yield* converse(g, T.slice(1));
    pl.lockedPose = (t) => P.idle(t);
  },

  /** After the decision; then the camp at the Threshold. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, A = g.ascent;
    const T = LINES11[choice + 'After'];
    pl.lockedPose = (t) => P.idle(t);
    d.shot(shots.orbit(b.pos.clone(), 8, 2.6, pl.yaw + 2.2, pl.yaw + 2.9, 5, 48, 2), 5, { blend: 0.3 });
    yield* converse(g, T.slice(0, 2));
    if (choice === 'raise') {
      b.scripted = { pose: (t) => P.power(t) };
      d.shot(shots.dolly(W(10, SUM.y + 3, SUM.z + 12), W(8, SUM.y + 4, SUM.z + 10), b.center, W(0, SUM.y + 30, SUM.z), 4, 50, 56), 4, { blend: 0.3 });
      d.sfx('triangle', { pitch: 0.6 });
      b.pos.y += 4; b.syncRig();
      A.setCeiling(36);
      yield d.say('game', T[2][1], 4);
      yield d.line(T[3]);
    } else {
      yield d.line(T[2]);
      g.flash(0xffffff, 0.8); g.glitch(1.2); g.shake(0.9);
      d.sfx('explosion', { size: 1.5, pitch: 0.6 });
      A.summitBroken = true;
      A.ceiling.forEach((m) => { m.visible = false; });
      g.fx.burst(W(SUM.x, SUM.y + 20, SUM.z), 200, GOLD, { speed: 18, size: 0.5, tri: true });
      b.rig.root.visible = false;
      d.shot(shots.still(W(10, SUM.y + 4, SUM.z + 16), W(0, SUM.y + 30, SUM.z), 58), 999, { blend: 0.4, hold: true });
      yield d.say('game', T[3][1], 4);
    }
    yield* converse(g, LINES11.ending.slice(0, 4));
    // the camp at the Threshold, later
    const fire = A.spot('fire');
    const place = () => { pl.pos.copy(fire).add(V(3, 0, 3)); if (is?.enabled) is.pos.copy(fire).add(V(4, 0, 0.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z); };
    if (!d.skipping && g.ui.fade) { g.ui.fade(0.4, () => { place(); g.camera.snap(); }); yield 0.8; } else place();
    dropWren(g);
    g.removeBoss();
    A.locked = false;
    A.campOn = true;
    A.wrenOn = true;
    if (is?.enabled) is.scripted = { face: fire.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    g.musicOverride = 'emotional';
    d.shot(shots.dolly(W(-8, 5, 92), W(0, 30, 110), fire, W(0, 30, -60), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES11.ending[4][1], 4);
    if (is) is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(11);
  },
};

export { dropWren as dropWren11 };
