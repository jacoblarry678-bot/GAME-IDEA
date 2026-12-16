import * as THREE from 'three';
import { P } from '../entities/rig.js';
import { LINES4 } from '../data/story4.js';
import { shots, rel } from './cinematics.js';
import { GATE_CITY_FD, FD, fdPos as W } from '../world/forgotten.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** rel() for a story NPC (a plain rig, not an actor). */
function relR(rig, r, u, f) {
  const y = rig.root.rotation.y, fw = V(Math.sin(y), 0, Math.cos(y)), rt = V(-fw.z, 0, fw.x);
  return rig.root.position.clone().addScaledVector(rt, r).addScaledVector(fw, f).add(V(0, u, 0));
}
const npc = (g, id) => g.forgotten.npcs[id]?.rig;
/** A close shot of whoever is speaking: heroes, story NPCs, or the King. */
function closeOn(g, who) {
  const pl = g.player, is = g.companion;
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah') return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  if ((who === 'king' || who === 'kingQ') && g.boss?.kind === 'sandking') { const b = g.boss; return shots.still(rel(b, 1.8, 2.6, 4.6), rel(b, 0, 2.4, 0), 44); }
  const r = npc(g, who);
  if (r?.root.visible) { const sit = g.forgotten.npcs[who].pose === 'sit'; return shots.still(relR(r, 0.9, sit ? 1.2 : 1.6, 2.4), relR(r, 0, sit ? 0.9 : 1.5, 0), 44); }
  return null;
}
/** Play lines, cutting to each speaker when we can see them. */
function* converse(g, lines) {
  const d = g.director;
  for (const l of lines) {
    const s = closeOn(g, l[0]);
    if (s) d.shot(s, 999, { blend: 0.35, hold: true });
    yield l[0] === 'game' ? d.say('game', l[1], 3.4) : d.line(l);
  }
}

/**
 * Chapter 4 cutscenes. As before, every script leaves the world in the same
 * state whether it is watched or skipped.
 */
export const Seq4 = {
  /** Battle City, early morning. The fragment talks; a draft gate loads at the west intersection. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 4 — FORGOTTEN FRIENDS');
    d.sfx('triangle');
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(-10, 16, 70), V(-18, 6, 58), V(-40, 10, 20), pl.center, 6, 60, 50), 6, { blend: 0 });
    const first = g.choices.fragment === 'keep' ? LINES4.openKeep : LINES4.openGive;
    yield d.say('game', first[0][1], 3.4);
    yield* converse(g, first.slice(1));
    // the gate loads in, line by line
    g.unlocks.forgotten = true;
    d.sfx('portalOpen', { pitch: 1.4 }); d.sfx('glitch', { pitch: 1.3 });
    g.glitch(0.6);
    g.fx.ring(GATE_CITY_FD.clone().setY(2.3), 0x9ad0ff, 0.5, 6, 0.8, V(1, 0, 1).normalize());
    const gp = GATE_CITY_FD.clone();
    d.shot(shots.dolly(V(gp.x + 9, 3, gp.z + 2), V(gp.x + 6, 2.6, gp.z + 4), V(gp.x, 2.4, gp.z), V(gp.x, 2.6, gp.z), 5, 50, 42), 5, { blend: 0.4 });
    yield d.line(LINES4.openRest[0]);
    yield d.say('game', LINES4.openRest[1][1], 3.6);
    yield d.line(LINES4.openRest[2]);
    g.ui.overlay.hide();
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** First look at the Forgotten Dimension from the Loading Edge. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES4.arrive;
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, FD.top, 40) };
    d.shot(shots.dolly(W(14, FD.top + 14, 110), W(6, FD.top + 7, 96), W(0, FD.top + 2, 30), W(0, FD.top + 1, 64), 6, 58, 50), 6, { blend: 0 });
    yield d.say('game', L[0][1], 4);
    yield* converse(g, L.slice(1, 3));
    d.shot(shots.still(W(5, FD.top + 3.5, 76), W(0, FD.top, 62), 50), 999, { blend: 0.4, hold: true });
    yield d.line(L[3]);
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Spencer, stuck inside a corrupted save file. */
  *cage(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const c = g.forgotten.spot('cage');
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(c.x - pl.pos.x, c.z - pl.pos.z);
    is.scripted = { face: c.clone() };
    d.sfx('glitch', { pitch: 1.2 });
    d.shot(shots.dolly(c.clone().add(V(6, 3, 7)), c.clone().add(V(3.5, 2, 4.5)), c.clone().add(V(0, 1.4, 0)), c.clone().add(V(0, 1.2, 0)), 4, 50, 42), 4, { blend: 0.3 });
    yield d.line(LINES4.cage[0]);
    yield* converse(g, LINES4.cage.slice(1));
    is.scripted = null;
    pl.lockedPose = null;
  },

  *spencerFree(g) {
    const d = g.director, pl = g.player, is = g.companion, F = g.forgotten;
    const c = F.spot('cage');
    F.openCage();
    F.placeNpc('spencer', 'cage');
    F.npcs.spencer.pose = 'victory';
    g.assists.unlock('spencer', { quiet: true });
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(c.x - pl.pos.x, c.z - pl.pos.z);
    is.scripted = { face: c.clone() };
    d.sfx('fragment'); d.sfx('portalOpen', { pitch: 1.5 });
    d.shot(shots.orbit(c.clone(), 5, 2, 0.4, 1.2, 5, 46, 1.3), 5, { blend: 0.3 });
    yield d.line(LINES4.spencerFree[0]);
    F.npcs.spencer.pose = 'relaxed';
    yield* converse(g, LINES4.spencerFree.slice(1));
    F.placeNpc('spencer', 'camp');
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Four Paisleys in the Memory Archive. */
  *paisleyIntro(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const mid = W(-75, FD.top, 24);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: mid.clone() };
    d.sfx('glitch', { pitch: 1.4 });
    d.shot(shots.orbit(mid.clone(), 16, 6, 1.6, 2.4, 6, 50, 1), 6, { blend: 0.3 });
    yield d.line(LINES4.paisleyIntro[0]);
    yield d.line(LINES4.paisleyIntro[1]);
    yield* converse(g, LINES4.paisleyIntro.slice(2, 3));
    d.shot(shots.still(mid.clone().add(V(0, 7, 18)), mid.clone().add(V(0, 1, 0)), 48), 999, { blend: 0.4, hold: true });
    yield d.line(LINES4.paisleyIntro[3]);
    is.scripted = null;
    pl.lockedPose = null;
  },

  *paisleyFound(g) {
    const d = g.director, pl = g.player, is = g.companion, F = g.forgotten;
    g.assists.unlock('paisley', { quiet: true });
    const r = npc(g, 'paisley');
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: r.root.position.clone() };
    d.sfx('fragment');
    yield* converse(g, LINES4.paisleyFound);
    F.placeNpc('paisley', 'camp');
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Jluws and Chaos's camp. */
  *camp(g) {
    const d = g.director, pl = g.player, is = g.companion, F = g.forgotten;
    const fire = F.spot('fire');
    g.musicOverride = 'emotional';
    pl.lockedPose = (t) => P.relaxed(t);
    pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z);
    is.scripted = { face: fire.clone() };
    d.shot(shots.orbit(fire.clone(), 9, 3.4, -0.6, 0.6, 7, 48, 0.8), 7, { blend: 0.3 });
    yield d.line(LINES4.camp[0]);
    yield* converse(g, LINES4.camp.slice(1, 4));
    // names scratched into the slab, glowing
    d.shot(shots.still(fire.clone().add(V(-2.5, 2.6, 4)), fire.clone().add(V(-3, 0, 1)), 40), 999, { blend: 0.4, hold: true });
    yield d.line(LINES4.camp[4]);
    // the desert, from the camp's edge
    d.shot(shots.dolly(W(-56, FD.top + 6, -30), W(-50, FD.top + 9, -36), W(0, FD.top + 6, -58), W(0, FD.top + 12, -58), 7, 52, 46), 7, { blend: 0.4 });
    yield d.line(LINES4.camp[5]);
    yield* converse(g, LINES4.camp.slice(6));
    g.musicOverride = null;
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Boadie, holding the line on the border of the desert. */
  *boadie(g) {
    const d = g.director, pl = g.player, is = g.companion, F = g.forgotten;
    F.placeNpc('boadie', 'ward');
    F.setWard(true);
    const w = F.spot('ward');
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(w.x - pl.pos.x, w.z - pl.pos.z);
    is.scripted = { face: w.clone() };
    d.shot(shots.dolly(w.clone().add(V(-10, 6, 8)), w.clone().add(V(-7, 3.4, 6)), w.clone().add(V(0, 2, 0)), w.clone().add(V(0, 1.4, 0)), 4, 52, 44), 4, { blend: 0.3 });
    d.sfx('rumble', { dur: 2 });
    yield* converse(g, LINES4.boadie);
    is.scripted = null;
    pl.lockedPose = null;
  },

  *boadieDone(g) {
    const d = g.director, pl = g.player, is = g.companion, F = g.forgotten;
    g.assists.unlock('boadie', { quiet: true });
    F.setWard(false);
    pl.lockedPose = (t) => P.relaxed(t);
    is.scripted = { face: F.spot('ward') };
    yield* converse(g, LINES4.boadieDone.slice(0, 3));
    // a voice from the storm
    g.musicOverride = 'silence';
    d.sfx('rumble', { dur: 3 });
    F.setStorm(0.35);
    const k = F.spot('king');
    d.shot(shots.dolly(k.clone().add(V(-16, 4, 22)), k.clone().add(V(-10, 8, 18)), k.clone().add(V(0, 6, 0)), k.clone().add(V(0, 10, 0)), 5, 50, 44), 5, { blend: 0.4 });
    yield d.line(LINES4.boadieDone[3]);
    F.setStorm(0);
    F.placeNpc('boadie', 'camp');
    g.musicOverride = null;
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** The Storm Sand King rises from the hourglass. */
  *kingIntro(g) {
    const d = g.director, pl = g.player, is = g.companion, b = g.boss;
    const L = LINES4.kingIntro;
    g.musicOverride = 'silence';
    b.scripted = { pose: (t) => P.float(t) };
    b.faceTowards(pl.pos.x, pl.pos.z, 1);
    is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    d.sfx('rumble', { dur: 4 });
    g.forgotten.setStorm(0.3);
    const top = b.pos.clone().add(V(0, 12, 0));
    d.shot(shots.dolly(b.pos.clone().add(V(4, 2, 18)), b.pos.clone().add(V(2, 4, 10)), top, b.center, 5, 58, 46), 5, { blend: 0.3 });
    yield 2.4;
    yield* converse(g, L.slice(0, 2));
    yield* converse(g, L.slice(2, 4));
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, -2, 1.6, 5), rel(b, -1.2, 2.2, 3.6), rel(b, 0, 2.6, 0), rel(b, 0, 2.8, 0), 3.4, 46, 38), 3.4, { blend: 0.3 });
    yield d.line(L[4]);
    g.forgotten.setStorm(0);
    g.musicOverride = null;
    g.ui.bossCard('THE STORM SAND KING', 'Ruler of the Deleted Desert');
    d.sfx('roar', { pitch: 0.7, vol: 0.7 });
    g.fx.aura(b.pos, 1.6, 0xffc860, 40, { h: 4, rise: 3 });
    yield 2.2;
    b.scripted = null;
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Phase II: the storm. */
  *kingPhase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.sfx('rumble', { dur: 2 });
    d.shot(shots.dolly(rel(b, 3, 2, 7), rel(b, 2, 4, 8), rel(b, 0, 2.4, 0), rel(b, 0, 3.2, 0), 3.5, 52, 58), 3.5, { blend: 0.4 });
    yield d.line(LINES4.kingPhase2[0]);
    g.setupKingPhase2(b);
    d.shot(shots.dolly(b.pos.clone().add(V(0, 10, 18)), b.pos.clone().add(V(0, 16, 22)), b.center, V(b.arena.x, b.arena.y, b.arena.z), 3.6, 55, 62), 3.6, { blend: 0.3 });
    yield d.say('game', LINES4.kingPhase2[1][1], 3.4);
    yield d.line(LINES4.kingPhase2[2]);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 1;
    g.ui.hint('Phase II: the storm hurts you anywhere outside the Eye (the clear circle) — follow it as it drifts. He is shielded by the sand while he is in the storm: hit him when he stands in the Eye, or after a storm dash.', 11);
  },

  /** Phase III: the hourglass. */
  *kingPhase3(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 2, 2, 6), rel(b, 1.4, 3, 4.4), rel(b, 0, 2.6, 0), rel(b, 0, 3, 0), 3, 50, 44), 3, { blend: 0.4 });
    d.sfx('transform', { pitch: 0.45 }); g.flash(0xffc860, 0.5); g.shake(0.6);
    yield d.line(LINES4.kingPhase3[0]);
    g.setupKingPhase3(b);
    const H = g.forgotten.hourglass.g.position;
    d.shot(shots.dolly(V(H.x + 12, H.y + 4, H.z + 14), V(H.x + 8, H.y + 10, H.z + 10), V(H.x, H.y + 6, H.z), V(H.x, H.y + 10, H.z), 3.6, 52, 46), 3.6, { blend: 0.3 });
    yield d.say('game', LINES4.kingPhase3[1][1], 3);
    yield d.line(LINES4.kingPhase3[2]);
    if (g.assists.has('boadie')) yield d.line(LINES4.kingPhase3[3]);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint(LINES4.sandfallTip, 10);
  },

  /** The King falls; the choice follows. */
  *kingDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES4.kingDefeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 7, 2, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 42, 2), 2.2, { blend: 0.1 });
    g.flash(0xffc860, 0.6); g.shake(1);
    d.sfx('explosion', { size: 1.6 }); d.sfx('rumble', { dur: 2 });
    g.fx.burst(b.center, 140, 0xe8c070, { speed: 14, size: 0.5 });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    b.clearHazards(true);
    g.forgotten.setStorm(0);
    if (pl.transformed) pl.setForm('base');
    pl.vel.set(0, 0, 0);
    const toB = V(b.pos.x - pl.pos.x, 0, b.pos.z - pl.pos.z);
    if (toB.length() > 7 || toB.length() < 3) { pl.pos.copy(b.pos).addScaledVector(b.forward, 4.6); pl.pos.y = g.col.groundHeight(pl.pos.x, pl.pos.z, b.pos.y + 2, 0.4); }
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    b.yaw = pl.yaw + Math.PI;
    is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.pos.y = pl.pos.y; is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.sit() };
    g.musicOverride = 'emotional';
    yield* converse(g, L.slice(0, 2));
    yield* converse(g, L.slice(2, 3));
    d.shot(shots.still(rel(b, 2.2, 2.0, 4.4), rel(b, 0, 1.6, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[3]);
    yield* converse(g, L.slice(4, 5));
    d.shot(shots.still(rel(b, 2.0, 1.8, 4.0), rel(b, 0, 1.6, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[5]);
  },

  /** After the choice: the ally or the seal, then the camp. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, F = g.forgotten;
    const L = choice === 'ally' ? LINES4.allyAfter : LINES4.sealAfter;
    is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    const col = choice === 'ally' ? 0xffc860 : 0x5affe0;
    d.shot(shots.orbit(b.pos.clone(), 6, 2, pl.yaw + 2.4, pl.yaw + 3.2, 5, 46, 1.6), 5, { blend: 0.3 });
    if (choice === 'ally') {
      b.scripted = { pose: (t) => P.relaxed(t) };
      d.sfx('fragment');
      g.tween(2.5, (k) => { if (k < 1 && Math.random() < 0.5) g.fx.aura(pl.pos, 1, col, 3, { h: 2.2, rise: 1.4 }); });
      yield d.line(L[0]);
      yield d.line(L[1]);
      yield d.say('game', L[2][1], 3.4);
    } else {
      b.scripted = { pose: () => P.sit() };
      yield d.line(L[0]);
      d.sfx('portalEnter'); d.sfx('glitch', { pitch: 1.4 });
      g.fx.beam(b.center, pl.rig.handPos('R'), 0.3, col, 2);
      yield d.line(L[1]);
      yield d.say('game', L[2][1], 3.6);
    }
    // the King folds back into the sand (either way he leaves the arena)
    d.sfx('rumble', { dur: 2 });
    const bp = b.center.clone();
    g.tween(1.6, (k) => { if (b.rig) b.rig.root.scale.setScalar((b.rig.scale || 1) * (1 - k) + 0.001); if (k < 1 && Math.random() < 0.6) g.fx.burst(b.center, 6, choice === 'ally' ? 0xe8c070 : 0x5affe0, { speed: 4 }); });
    g.fx.ring(bp, col, 0.4, 7, 1.4, V(0, 1, 0));
    d.shot(shots.still(V(bp.x + 6, bp.y + 2, bp.z + 6), bp, 50), 999, { blend: 0.4, hold: true });
    yield 1.8;
    g.removeBoss();
    // the shortcut home renders for good
    F.unlockDraft('b5');
    F.render('b5', { quiet: true, perm: true });
    F.locked = false;
    for (const id of ['spencer', 'paisley', 'boadie', 'jluws', 'chaos']) F.placeNpc(id, 'camp');
    // the camp, the next morning
    const fire = F.spot('fire');
    if (!d.skipping) {
      g.ui.fade?.(0.4, () => { pl.pos.copy(fire).add(V(3, 0, 5)); is.pos.copy(fire).add(V(5, 0, 3)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z); g.camera.snap(); });
      yield 0.8;
    } else {
      pl.pos.copy(fire).add(V(3, 0, 5)); is.pos.copy(fire).add(V(5, 0, 3)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z);
    }
    is.scripted = { face: fire.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    if (choice === 'ally') yield* converse(g, L.slice(3));
    d.shot(shots.orbit(fire.clone(), 8, 3, 0.2, 1.4, 8, 48, 0.8), 8, { blend: 0.4 });
    yield* converse(g, LINES4.ending.slice(0, 5));
    d.shot(shots.dolly(W(-77, FD.top + 6, -20), W(-60, FD.top + 24, 10), fire, W(-20, FD.top + 10, -40), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES4.ending[5][1], 3);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(4);
  },
};
