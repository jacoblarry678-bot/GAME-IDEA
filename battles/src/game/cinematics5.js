import * as THREE from 'three';
import { P } from '../entities/rig.js';
import { LINES5 } from '../data/story5.js';
import { shots, rel } from './cinematics.js';
import { GATE_CITY_TP, TP, tpPos as W } from '../world/temple.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = TP.top;
function relR(rig, r, u, f) {
  const y = rig.root.rotation.y, fw = V(Math.sin(y), 0, Math.cos(y)), rt = V(-fw.z, 0, fw.x);
  return rig.root.position.clone().addScaledVector(rt, r).addScaledVector(fw, f).add(V(0, u, 0));
}
/** Brady's rig: the one in the temple, or the one standing in the city for the opening. */
function bradyRig(g) {
  const Tm = g.temple;
  if (Tm.cityBrady?.root.visible) return Tm.cityBrady;
  const r = Tm.npcs.brady?.rig;
  return r?.root.visible ? r : null;
}
function closeOn(g, who) {
  const pl = g.player, is = g.companion;
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah') return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  if ((who === 'bradyC' || who === 'hand') && g.boss?.kind === 'brady' && g.boss.rig.root.visible) { const b = g.boss; return shots.still(rel(b, 1.4, 2.2, 3.6), rel(b, 0, 2.0, 0), 44); }
  if (who === 'hand' && g.temple.altarHand.visible) { const h = g.temple.altarHand.position; return shots.still(h.clone().add(V(2.2, 0.6, 3.2)), h.clone(), 40); }
  if (who === 'brady') {
    const r = bradyRig(g);
    if (r) { const sit = g.temple.npcs.brady?.pose === 'sit' && r === g.temple.npcs.brady.rig; return shots.still(relR(r, 0.9, sit ? 1.2 : 1.6, 2.4), relR(r, 0, sit ? 0.9 : 1.5, 0), 44); }
  }
  return null;
}
function* converse(g, lines) {
  const d = g.director;
  for (const l of lines) {
    const s = closeOn(g, l[0]);
    if (s) d.shot(s, 999, { blend: 0.35, hold: true });
    yield l[0] === 'game' ? d.say('game', l[1], 3.4) : d.line(l);
  }
}

/**
 * Chapter 5 cutscenes. Every script leaves the world in the same state whether
 * it is watched or skipped (a skipped script runs to its end instantly).
 */
export const Seq5 = {
  /** Battle City at sunset. Brady catches up; the temple rises out of the road. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion, Tm = g.temple;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    const br = Tm.showCityBrady(V(-30.5, 0, -46.6), Math.PI / 2);
    is.scripted = { face: br.root.position.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    pl.yaw = -Math.PI / 2;
    yield 0.8;
    g.ui.overlay.text('CHAPTER 5 — THE DEVIL\'S HAND');
    d.sfx('triangle');
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(-8, 14, -28), V(-14, 6, -38), V(-44, 10, -62), pl.center, 6, 60, 50), 6, { blend: 0 });
    const first = g.choices.king === 'seal' ? LINES5.openSeal : LINES5.openAlly;
    yield d.say('game', first[0][1], 3.4);
    yield* converse(g, first.slice(1));
    Tm.cityBradyPose = 'relaxed';
    yield* converse(g, LINES5.openRest.slice(0, 5));
    // the temple gate rises out of the road
    g.unlocks.temple = true;
    d.sfx('rumble', { dur: 3 }); d.sfx('portalOpen', { pitch: 0.7 });
    g.shake(0.5);
    const gp = GATE_CITY_TP.clone();
    g.fx.dust(gp, 2, 0xb8916a);
    g.fx.ring(gp.clone().setY(0.2), 0xffb060, 0.5, 8, 1);
    d.shot(shots.dolly(V(gp.x + 10, 3, gp.z + 6), V(gp.x + 7, 2.6, gp.z + 4), V(gp.x, 2.6, gp.z), V(gp.x, 3, gp.z), 5, 50, 42), 5, { blend: 0.4 });
    yield d.say('game', LINES5.openRest[5][1], 3.4);
    yield* converse(g, LINES5.openRest.slice(6));
    g.ui.overlay.hide();
    Tm.hideCityBrady();
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** First look at the temple from the Sun Court. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES5.arrive;
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, T, 60) };
    d.shot(shots.dolly(W(14, T + 14, 112), W(6, T + 7, 100), W(0, T + 2, 30), W(0, T + 2, 66), 6, 58, 50), 6, { blend: 0 });
    yield d.say('game', L[0][1], 4);
    yield* converse(g, L.slice(1, 2));
    yield* converse(g, L.slice(2));
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Brady's camp: he hands over his flashlight. */
  *camp(g) {
    const d = g.director, pl = g.player, is = g.companion, Tm = g.temple;
    const fire = Tm.spot('fire');
    Tm.placeNpc('brady', 'camp');
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z);
    is.scripted = { face: fire.clone() };
    d.shot(shots.orbit(fire.clone(), 7, 2.6, 0.6, 1.4, 6, 48, 1), 6, { blend: 0.3 });
    yield* converse(g, LINES5.camp.slice(0, 1));
    Tm.lantern = true;
    d.sfx('pickup', { pitch: 0.9 });
    g.fx.burst(pl.rig.handPos('R'), 20, 0xfff0c0, { speed: 4, size: 0.3 });
    yield* converse(g, LINES5.camp.slice(1));
    Tm.placeNpc('brady', 'hall');
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** The Guardian Court: the Hand wakes two statues. */
  *guardians(g) {
    const d = g.director, pl = g.player, is = g.companion, Tm = g.temple;
    const L = LINES5.guardians;
    const mid = W(0, T, -42);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: mid.clone() };
    d.sfx('rumble', { dur: 3 });
    d.shot(shots.orbit(mid.clone(), 18, 7, 2.4, 3.2, 6, 52, 1.4), 6, { blend: 0.3 });
    yield* converse(g, L.slice(0, 1));
    const st = Tm.statues.filter((s) => !s.awake).slice(0, 2);
    for (const s of st) s.rig.setGlow(2.4, 0xff9a3a);
    d.sfx('roar', { pitch: 0.5, vol: 0.6 });
    yield d.line(L[1]);
    yield* converse(g, L.slice(2));
    for (const s of st) s.rig.setGlow(0, 0xff9a3a);
    for (const p of Tm.wakeStatues(2)) g.spawnEnemy('guardian', p, { fromRift: true });
    is.scripted = null;
    pl.lockedPose = null;
  },

  *guardiansDone(g) {
    const d = g.director, pl = g.player, is = g.companion, Tm = g.temple;
    const gate = W(0, T, -62);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: gate.clone() };
    Tm.placeNpc('brady', 'court');
    yield* converse(g, LINES5.guardiansDone.slice(0, 1));
    Tm.openDoor('court', { quiet: d.skipping });
    d.shot(shots.dolly(W(8, T + 4, -36), W(6, T + 3, -44), gate.clone().add(V(0, 3, 0)), gate.clone().add(V(0, 2, -6)), 4, 50, 46), 4, { blend: 0.3 });
    yield* converse(g, LINES5.guardiansDone.slice(1));
    Tm.placeNpc('brady', 'sanctum');
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** The Sanctum: Brady takes hold of the Hand, and it takes hold of him. */
  *sanctum(g) {
    const d = g.director, pl = g.player, is = g.companion, Tm = g.temple;
    const L = LINES5.sanctum;
    const al = Tm.spot('altar');
    g.musicOverride = 'silence';
    Tm.placeNpc('brady', 'altar');
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(al.x - pl.pos.x, al.z - pl.pos.z);
    is.scripted = { face: al.clone() };
    d.sfx('heartbeat', { vol: 0.7 });
    d.shot(shots.dolly(al.clone().add(V(6, 3, 16)), al.clone().add(V(3, 3.6, 9)), al.clone().add(V(0, 3.4, 0)), al.clone().add(V(0, 3.6, 0)), 5, 52, 42), 5, { blend: 0.3 });
    yield d.line(L[0]);
    yield* converse(g, L.slice(1, 6));
    // he reaches for it
    Tm.npcs.brady.pose = 'aim';
    const hp = Tm.altarHand.position.clone();
    d.shot(shots.still(hp.clone().add(V(3, 0.2, 4)), hp.clone().add(V(0, -0.6, 1)), 40), 999, { blend: 0.3, hold: true });
    yield d.line(L[6]);
    g.flash(0xff3a2a, 0.8); g.shake(0.8);
    d.sfx('transform', { pitch: 0.5 }); d.sfx('roar', { pitch: 0.7 });
    g.fx.burst(hp, 80, 0xff3a2a, { speed: 12, size: 0.5, tri: true });
    // the swap: the NPC and the altar's Hand are gone; Corrupted Brady stands there
    const at = Tm.npcPos('brady');
    Tm.placeNpc('brady', 'hidden');
    Tm.setHandOnAltar(false);
    const b = g.spawnBrady(at);
    b.yaw = Math.atan2(pl.pos.x - at.x, pl.pos.z - at.z);
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, -2, 1.6, 5), rel(b, -1.2, 2.2, 3.6), rel(b, 0, 2.2, 0), rel(b, 0, 2.4, 0), 3.4, 46, 38), 3.4, { blend: 0.2 });
    yield d.line(L[7]);
    g.musicOverride = null;
    g.ui.bossCard('CORRUPTED BRADY', 'The Hand that took him');
    g.fx.aura(b.pos, 1.4, 0xff3a2a, 40, { h: 3, rise: 3 });
    yield 2.2;
    b.scripted = null;
    is.scripted = null;
    pl.lockedPose = null;
  },

  *bradyPhase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 3, 2, 7), rel(b, 2, 3, 6), rel(b, 0, 2, 0), rel(b, 0, 2.4, 0), 3.4, 52, 48), 3.4, { blend: 0.4 });
    yield d.line(LINES5.bradyPhase2[0]);
    g.setupBradyPhase2(b);
    yield d.say('game', LINES5.bradyPhase2[1][1], 3);
    yield d.line(LINES5.bradyPhase2[2]);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 1;
    g.ui.hint(LINES5.phase2Tip, 11);
  },

  *bradyPhase3(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: () => P.hit() };
    d.shot(shots.dolly(rel(b, 2, 2, 6), rel(b, 1.4, 2.4, 4), rel(b, 0, 1.8, 0), rel(b, 0, 2, 0), 3, 50, 44), 3, { blend: 0.4 });
    yield d.line(LINES5.bradyPhase3[0]);
    d.sfx('transform', { pitch: 0.45 }); g.flash(0xff3a2a, 0.5); g.shake(0.6);
    g.setupBradyPhase3(b);
    b.scripted = { pose: (t) => P.power(t) };
    yield d.line(LINES5.bradyPhase3[1]);
    b.scripted = { pose: () => P.hit() };
    yield d.line(LINES5.bradyPhase3[2]);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint(LINES5.phase3Tip, 10);
  },

  /** Brady falls; the fragments pull the Hand off him; the choice follows. */
  *bradyDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion, Tm = g.temple;
    const L = LINES5.bradyDefeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 6, 2, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 42, 1.6), 2.2, { blend: 0.1 });
    g.flash(0xff3a2a, 0.6); g.shake(1);
    d.sfx('explosion', { size: 1.4 }); d.sfx('roar', { pitch: 0.6 });
    g.fx.burst(b.center, 120, 0xff3a2a, { speed: 13, size: 0.5, tri: true });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    b.clearHazards(true);
    if (pl.transformed) pl.setForm('base');
    pl.vel.set(0, 0, 0);
    const toB = V(b.pos.x - pl.pos.x, 0, b.pos.z - pl.pos.z);
    if (toB.length() > 7 || toB.length() < 3) { pl.pos.copy(b.pos).addScaledVector(b.forward, 4.4); pl.pos.y = g.col.groundHeight(pl.pos.x, pl.pos.z, b.pos.y + 2, 0.4); }
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    b.yaw = pl.yaw + Math.PI;
    is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.pos.y = pl.pos.y; is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.sit() };
    g.musicOverride = 'emotional';
    yield* converse(g, L.slice(0, 2));
    // the fragments answer
    pl.lockedPose = (t) => P.power(t);
    d.sfx('fragment'); d.sfx('portalOpen', { pitch: 0.6 });
    g.fx.beam(pl.rig.handPos('R'), b.rig.handPos('R'), 0.25, 0x8fd0ff, 2.5);
    yield d.say('game', L[2][1], 2.6);
    yield* converse(g, L.slice(3, 4));
    // the Hand comes away and hangs in the air between them
    b.hand.visible = false;
    const loose = Tm.altarHand;
    Tm.setHandOnAltar(false);
    loose.visible = true;
    loose.position.copy(b.center.clone().lerp(pl.center, 0.5)).add(V(0, 1.2, 0));
    g.fx.burst(loose.position, 50, 0xff3a2a, { speed: 7, size: 0.4 });
    d.sfx('roar', { pitch: 0.8, vol: 0.6 });
    d.shot(shots.still(loose.position.clone().add(V(2.6, 0.4, 3.4)), loose.position.clone(), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[4]);
    yield* converse(g, L.slice(5, 6));
    b.setLook?.('brady');
    yield* converse(g, L.slice(6));
    pl.lockedPose = (t) => P.idle(t);
  },

  /** After the choice: the Hand is destroyed or bound, then the camp. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, Tm = g.temple;
    const L = choice === 'destroy' ? LINES5.destroyAfter : LINES5.bindAfter;
    const loose = Tm.altarHand;
    is.scripted = { face: loose.position.clone() };
    pl.lockedPose = (t) => P.idle(t);
    d.shot(shots.orbit(loose.position.clone(), 5, 1, pl.yaw + 2.4, pl.yaw + 3.2, 5, 46, 1.6), 5, { blend: 0.3 });
    yield d.line(L[0]);
    if (choice === 'destroy') {
      pl.lockedPose = (t) => P.charge(t);
      d.sfx('charge');
      yield 0.6;
      g.fx.flash(loose.position, 0xbfe6ff, 1, 6, 0.5);
      g.fx.burst(loose.position, 140, 0xff3a2a, { speed: 14, size: 0.5, tri: true });
      g.fx.debrisBurst?.(loose.position, 30, 0x2a0e0e, V(0, 1, 0));
      d.sfx('explosion', { size: 1.2 }); d.sfx('glitch');
      g.shake(0.7);
      loose.visible = false;
      pl.lockedPose = (t) => P.idle(t);
      yield d.say('game', L[1][1], 3);
      yield* converse(g, L.slice(2, 4));
      yield d.say('game', L[4][1], 3.4);
    } else {
      yield* converse(g, L.slice(1, 3));
      pl.lockedPose = (t) => P.power(t);
      d.sfx('fragment'); d.sfx('transform', { pitch: 0.6 });
      const from = loose.position.clone();
      g.tween(1.4, (k) => { loose.position.lerpVectors(from, pl.rig.handPos('R'), k); loose.scale.setScalar(1.6 * (1 - k) + 0.001); if (k >= 1) loose.visible = false; });
      g.fx.beam(from, pl.rig.handPos('R'), 0.3, 0xff6a4a, 1.6);
      yield 1.6;
      loose.visible = false; loose.scale.setScalar(1.6);
      pl.lockedPose = (t) => P.idle(t);
      yield d.say('game', L[3][1], 3.6);
      yield* converse(g, L.slice(4));
    }
    // Brady, himself again, leaves the arena with them
    const bp = b.pos.clone();
    g.removeBoss();
    Tm.locked = false;
    Tm.setHandOnAltar(false);
    loose.position.copy(Tm.spot('altar').setY(T + 3.6));
    loose.scale.setScalar(1.6);
    // the camp, that evening
    const fire = Tm.spot('fire');
    Tm.placeNpc('brady', 'camp');
    if (!d.skipping) {
      g.ui.fade?.(0.4, () => { pl.pos.copy(fire).add(V(3, 0, 4)); is.pos.copy(fire).add(V(4.5, 0, 1.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z); g.camera.snap(); });
      yield 0.8;
    } else {
      pl.pos.copy(fire).add(V(3, 0, 4)); is.pos.copy(fire).add(V(4.5, 0, 1.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z);
    }
    void bp;
    is.scripted = { face: fire.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    g.musicOverride = 'emotional';
    d.shot(shots.orbit(fire.clone(), 8, 3, 0.2, 1.4, 8, 48, 0.8), 8, { blend: 0.4 });
    yield* converse(g, LINES5.ending.slice(0, 5));
    d.shot(shots.dolly(W(-10, T + 6, 90), W(0, T + 26, 110), fire, W(0, T + 12, 20), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES5.ending[5][1], 3);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(5);
  },
};
