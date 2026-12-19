import * as THREE from 'three';
import { P } from '../entities/rig.js';
import { LINES8 } from '../data/story8.js';
import { shots, rel } from './cinematics.js';
import { GATE_CITY_AF, AF, afPos as W, AF_MEMS } from '../world/afterlife.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = AF.top;

function relR(rig, r, u, f) {
  const y = rig.root.rotation.y, fw = V(Math.sin(y), 0, Math.cos(y)), rt = V(-fw.z, 0, fw.x);
  return rig.root.position.clone().addScaledVector(rt, r).addScaledVector(fw, f).add(V(0, u, 0));
}
/** Is Gavin still with the team after Chapter 7? */
export const gavinHere = (g) => (g.choices?.ch7 || 'rig') !== 'exile';
function closeOn(g, who) {
  const pl = g.player, is = g.companion, A = g.afterlife;
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah') return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  const b = g.boss;
  if (who === 'altcolton' && b?.kind === 'omni' && b.rig.root.visible) return shots.still(rel(b, 1.2, 2.2, 3.4), rel(b, 0, 2, 0), 44);
  if (who === 'gavin' && g.shorts?.cityGavin?.rig.root.visible && !A.inside) { const r = g.shorts.cityGavin.rig; return shots.still(relR(r, 0.9, 1.6, 2.6), relR(r, 0, 1.6, 0), 44); }
  const ghost = { memcolton: 'colton', memfriend: 'friend', altcolton: 'omni' }[who];
  if (ghost && A.ghosts[ghost]?.rig.root.visible) { const r = A.ghosts[ghost].rig; return shots.still(relR(r, 0.9, 1.7, 2.8), relR(r, 0, 1.6, 0), 42); }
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
/** Where each memory is replayed: the two ghosts, facing each other, near the fragment. */
const MEM_STAGE = [
  { c: [-62, 26], col: [-63.5, 24.5, 0.8, 'idle'], fr: [-60.5, 24.5, -0.8, 'relaxed'] },
  { c: [62, 26], col: [60.5, 24, 0.9, 'idle'], fr: [63.5, 24, -0.9, 'idle'] },
  { c: [0, -12], col: [-1.4, -14, 0.6, 'block'], fr: [1.4, -15, -2.4, 'down'], omni: [0, -8.5, Math.PI, 'power'] },
  { c: [69, 49], col: [68, 50, 1.2, 'sit'], fr: [70.5, 50.5, -1.6, 'idle'] },
  { c: [-6, 112], col: [-7.5, 112.5, 1.5, 'idle'], fr: [-4.5, 112.5, -1.5, 'victory'] },
];

/**
 * Chapter 8 cutscenes. Every script leaves the world in the same state whether
 * it is watched or skipped (a skipped script runs to its end instantly).
 */
export const Seq8 = {
  /** Battle City: something is missing, and a triangle gate opens on the west road. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    const gp = GATE_CITY_AF.clone();
    const withGavin = gavinHere(g);
    if (withGavin) S.showCityGavin(V(-80, 0, 50), Math.atan2(pl.pos.x + 80, pl.pos.z - 50));
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 8 — THE GAMING AFTERLIFE');
    d.sfx('triangle');
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(-62, 12, 36), V(-70, 8, 42), V(-80, 4, 48), V(-84, 3, 48), 6, 58, 50), 6, { blend: 0 });
    const first = withGavin ? LINES8.openGavin : LINES8.openAlone;
    yield d.say('game', first[0][1], 3.4);
    yield* converse(g, first.slice(1));
    // the gate opens
    g.unlocks.afterlife = true;
    d.sfx('portalOpen', { pitch: 0.7 });
    g.fx.burst(gp.clone().setY(2.4), 60, 0x38b6ff, { speed: 6, size: 0.4, tri: true });
    d.shot(shots.still(gp.clone().add(V(7, 3, -5)), gp.clone().setY(2.4), 44), 999, { blend: 0.4, hold: true });
    yield d.say('game', LINES8.openRest[0][1], 4.4);
    yield* converse(g, LINES8.openRest.slice(1));
    S.hideCityGavin();
    g.ui.overlay.hide();
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** First look: the Respawn Point, the void, the Menu. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES8.arrive;
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, T, 30) };
    d.sfx('pickup', { pitch: 0.7 });
    d.shot(shots.dolly(W(-12, T + 4, 106), W(-8, T + 9, 100), W(0, T + 2, 92), W(0, T + 6, 30), 5, 54, 50), 5, { blend: 0 });
    yield d.say('game', L[0][1], 4);
    yield* converse(g, L.slice(1, 5));
    d.shot(shots.dolly(W(10, T + 14, 70), W(6, T + 22, 60), W(0, T + 2, 30), W(0, T + 4, -40), 5, 54, 50), 999, { blend: 0.4, hold: true });
    yield d.say('game', L[5][1], 5);
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** A memory fragment plays back as ghosts. */
  *memory(g, i) {
    const d = g.director, pl = g.player, is = g.companion, A = g.afterlife;
    const S = MEM_STAGE[i], L = LINES8.mem[i];
    const c = W(S.c[0], (A.platAt(AF.x + S.c[0], AF.z + S.c[1])?.top ?? T), S.c[1]);
    g.musicOverride = 'emotional';
    A.placeGhost('colton', S.col);
    A.placeGhost('friend', S.fr);
    if (S.omni) A.placeGhost('omni', S.omni);
    pl.lockedPose = (t) => P.idle(t);
    if (pl.pos.distanceTo(c) > 9) putHeroes(g, c.clone().add(V(0, 0, 6)), c);
    is.scripted = { face: c.clone() };
    g.glitch(0.6); g.flash(0x8fd0ff, 0.3);
    d.sfx('fragment', { pitch: 0.8 });
    d.shot(shots.orbit(c.clone(), 6, 2.2, 0.4, 1.2, 4, 46, 1.2), 999, { blend: 0.3, hold: true });
    yield d.say('game', L[0][1], 3.2);
    const ghostLines = L.slice(1).filter((l) => l[0] !== 'colton' && l[0] !== 'isaiah');
    const after = L.slice(1).filter((l) => l[0] === 'colton' || l[0] === 'isaiah');
    for (const l of ghostLines) {
      if (l[0] === 'game') { d.shot(shots.orbit(c.clone(), 7, 3, 1.2, 1.8, 4, 46, 1.2), 999, { blend: 0.3, hold: true }); yield d.say('game', l[1], 3.6); continue; }
      yield* converse(g, [l]);
      if (i === 2 && l[0] === 'altcolton') { A.ghosts.friend.rig.root.visible = false; g.fx.burst(A.ghostPos('colton').setY(c.y + 1.2), 40, 0xffffff, { speed: 6, size: 0.3, tri: true }); d.sfx('glitch'); }
    }
    A.hideGhosts();
    g.glitch(0.4);
    yield* converse(g, after);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** The Memory Core: the fragments go in, a transformation comes out. */
  *core(g) {
    const d = g.director, pl = g.player, is = g.companion, A = g.afterlife;
    const L = LINES8.core;
    const c = A.core.pos.clone();
    g.musicOverride = 'silence';
    putHeroes(g, c.clone().add(V(-1, 0, 7)), c);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: c.clone() };
    d.shot(shots.dolly(W(8, T + 4, -36), W(5, T + 5, -39), c.clone().setY(T + 3), c.clone().setY(T + 4), 4, 50, 44), 4, { blend: 0.2 });
    yield d.say('game', L[0][1], 3.4);
    A.syncSockets();
    for (const m of A.sockets) g.fx.burst(m.position.clone(), 20, 0xbfe8ff, { speed: 4, size: 0.3, tri: true });
    d.sfx('fragment');
    yield d.say('game', L[1][1], 4);
    yield* converse(g, L.slice(2, 4));
    // the Core gives back a transformation
    d.shot(shots.orbit(pl.pos.clone(), 5, 1.6, pl.yaw + 2.4, pl.yaw + 3.4, 4, 46, 1.2), 999, { blend: 0.3, hold: true });
    pl.lockedPose = (t) => P.power(t);
    for (let k = 0; k < 3; k++) g.fx.ring(pl.pos.clone().setY(pl.pos.y + 0.3 + k), 0x38b6ff, 0.6, 6, 0.7);
    g.fx.burst(pl.center, 80, 0x38b6ff, { speed: 10, size: 0.5, tri: true });
    g.flash(0x38b6ff, 0.5);
    d.sfx('transform', { pitch: 1.25 });
    g.unlocks.afterlifeForm = true;
    g.profile.data.afterlifeForm = true;
    g.profile.unlockForm?.('afterlife');
    g.profile.save();
    yield d.say('game', L[4][1], 3.6);
    A.openCore({ quiet: d.skipping });
    d.shot(shots.still(W(5, T + 4, -40), W(0, T + 3, -60), 46), 999, { blend: 0.4, hold: true });
    yield d.say('game', L[5][1], 3.2);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** The Throne of Triangles: the other Colton. */
  *throne(g) {
    const d = g.director, pl = g.player, is = g.companion, A = g.afterlife;
    const L = LINES8.throne;
    const Ar = A.arena(0);
    g.musicOverride = 'silence';
    const b = g.spawnOmni(V(Ar.x, T, Ar.z - 8));
    b.scripted = { pose: (t) => P.float(t) };
    putHeroes(g, V(Ar.x - 1, T, Ar.z + 12), b.pos);
    b.yaw = Math.atan2(pl.pos.x - b.pos.x, pl.pos.z - b.pos.z);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: b.pos.clone() };
    d.shot(shots.dolly(V(Ar.x + 12, T + 10, Ar.z + 18), V(Ar.x + 6, T + 6, Ar.z + 10), V(Ar.x, T + 6, Ar.z - 16), b.center, 5, 56, 46), 5, { blend: 0.2 });
    d.sfx('triangle');
    yield 1.2;
    yield* converse(g, L.slice(0, 3));
    b.scripted = { pose: (t) => P.power(t) };
    b.startPhase1();
    g.flash(0xffffff, 0.3);
    yield* converse(g, L.slice(3));
    g.musicOverride = null;
    g.ui.bossCard('ALTERNATE OMNIPOTENT COLTON', 'The Colton who reached Level Twelve.');
    yield 2;
    b.scripted = null;
    b.cd = 1.2;
    is.scripted = null;
    pl.lockedPose = null;
    A.locked = true;
  },

  *omniPhase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 3, 2.2, 7), rel(b, 2, 2.8, 5.5), rel(b, 0, 1.8, 0), rel(b, 0, 2, 0), 3, 52, 46), 3, { blend: 0.4 });
    yield d.line(LINES8.phase2[0]);
    g.setupOmniPhase2(b);
    d.sfx('portalOpen', { pitch: 1.3 });
    yield d.say('game', LINES8.phase2[1][1], 2.6);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.6;
    g.ui.hint(LINES8.phase2Tip, 9);
  },

  *omniPhase3(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.endRewrite();
    b.scripted = { pose: (t) => P.victory(t) };
    d.shot(shots.dolly(rel(b, 2, 2.4, 7), rel(b, 1.4, 3, 5), rel(b, 0, 2, 0), rel(b, 0, 2.6, 0), 3, 50, 44), 3, { blend: 0.4 });
    yield d.line(LINES8.phase3[0]);
    b.scripted = { pose: (t) => P.power(t) };
    d.sfx('transform', { pitch: 0.6 }); g.shake(0.6);
    g.setupOmniPhase3(b);
    d.shot(shots.orbit(b.pos.clone(), 7, 3, 0, 1.4, 3, 50, 2.4), 999, { blend: 0.3, hold: true });
    yield d.line(LINES8.phase3[1]);
    yield d.say('game', LINES8.phase3[2][1], 3.4);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint(LINES8.phase3Tip, 12);
  },

  /** He goes down; the decision follows. */
  *omniDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion, A = g.afterlife;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 7, 2.2, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 42, 1.4), 2.2, { blend: 0.1 });
    g.flash(0xffffff, 0.7); g.shake(0.8);
    d.sfx('explosion', { size: 1.2, pitch: 0.8 });
    g.fx.burst(b.center, 90, 0xffffff, { speed: 12, size: 0.45, up: 1.2, tri: true });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    b.clearHazards(true);
    for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss) { a.alive = false; a.removeMe = true; }
    A.setSafeGlow(false);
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
    yield* converse(g, LINES8.defeat.slice(0, 2));
    d.sfx('fragment', { pitch: 0.7 });
    yield d.say('game', LINES8.defeat[2][1], 3.6);
    yield* converse(g, LINES8.defeat.slice(3));
    pl.lockedPose = (t) => P.idle(t);
  },

  /** After the decision: the memories come back or stay; then the camp at the Respawn Point. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, A = g.afterlife;
    const L = LINES8[choice + 'After'];
    pl.lockedPose = (t) => P.idle(t);
    d.shot(shots.orbit(b.pos.clone(), 7, 2.4, pl.yaw + 2.2, pl.yaw + 2.9, 5, 46, 1.4), 5, { blend: 0.3 });
    if (choice === 'remember') {
      yield d.say('game', L[0][1], 3);
      for (let k = 0; k < 5; k++) { g.fx.burst(pl.center.add(V(0, 0.5, 0)), 20, k % 2 ? 0x8fd0ff : 0xffffff, { speed: 5, size: 0.3, tri: true }); }
      g.flash(0x8fd0ff, 0.4); g.glitch(0.6);
      d.sfx('levelup', { pitch: 0.8 });
      yield* converse(g, L.slice(1, 6));
      b.rig.root.visible = false;
      g.fx.burst(b.center, 60, 0xffffff, { speed: 6, size: 0.35, tri: true });
      d.sfx('portalEnter', { pitch: 0.6 });
      yield d.say('game', L[6][1], 3);
    } else {
      yield* converse(g, L.slice(0, 4));
      b.rig.root.visible = false;
      g.fx.burst(b.center, 60, 0xffffff, { speed: 6, size: 0.35, tri: true });
      g.fx.burst(A.core.crystal.position.clone(), 40, 0x8fd0ff, { speed: 4, size: 0.3, tri: true });
      d.sfx('portalEnter', { pitch: 0.6 });
      yield d.say('game', L[4][1], 3.4);
    }
    g.removeBoss();
    A.locked = false;
    // the camp at the Respawn Point, later
    const fire = A.spot('fire');
    const place = () => { pl.pos.copy(fire).add(V(3, 0, 3)); is.pos.copy(fire).add(V(4, 0, 0.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z); };
    if (!d.skipping && g.ui.fade) { g.ui.fade(0.4, () => { place(); g.camera.snap(); }); yield 0.8; } else place();
    A.campOn = true;
    is.scripted = { face: fire.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    g.musicOverride = 'emotional';
    d.shot(shots.orbit(fire.clone(), 8, 3, 0.2, 1.4, 8, 48, 0.8), 8, { blend: 0.4 });
    yield* converse(g, LINES8.ending.slice(0, 4));
    d.shot(shots.dolly(W(-10, T + 6, 100), W(0, T + 30, 120), fire, W(0, T + 12, 0), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES8.ending[4][1], 3);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(8);
  },
};

/** Free roam: a memory fragment picked up again replays a line or two. */
export function memoryLines(i) { return LINES8.memShort[i] || []; }
export { AF_MEMS };
