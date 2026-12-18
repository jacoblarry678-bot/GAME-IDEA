import * as THREE from 'three';
import { P } from '../entities/rig.js';
import { LINES6 } from '../data/story6.js';
import { shots, rel } from './cinematics.js';
import { GATE_CITY_SP, SP, spPos as W } from '../world/spored.js';
import { FeederRoot } from '../entities/spored-enemies.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = SP.top;
function relR(rig, r, u, f) {
  const y = rig.root.rotation.y, fw = V(Math.sin(y), 0, Math.cos(y)), rt = V(-fw.z, 0, fw.x);
  return rig.root.position.clone().addScaledVector(rt, r).addScaledVector(fw, f).add(V(0, u, 0));
}
function npcRig(g, id) { const r = g.spored.npcs[id]?.rig; return r?.root.visible ? r : null; }
function closeOn(g, who) {
  const pl = g.player, is = g.companion;
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah') return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  if (who === 'queen' && g.boss?.kind === 'queen' && g.boss.rig.root.visible) { const b = g.boss; return shots.still(rel(b, 1.6, 2.8, 4.4), rel(b, 0, 2.6, 0), 44); }
  if (who === 'brady' && g.temple.cityBrady?.root.visible) { const r = g.temple.cityBrady; return shots.still(relR(r, 0.9, 1.6, 2.4), relR(r, 0, 1.5, 0), 44); }
  if (who === 'gavin' || who === 'queen') {
    const r = npcRig(g, who);
    if (r) {
      const sp = g.spored.npcState[who];
      if (sp === 'cocoon') { const c = g.spored.cocoon.mesh.position; return shots.still(c.clone().add(V(2.6, 0.6, 3.4)), c.clone(), 44); }
      const low = g.spored.npcs[who].pose === 'sit';
      return shots.still(relR(r, 0.9, low ? 1.2 : 1.6, 2.4), relR(r, 0, low ? 0.9 : 1.5, 0), 44);
    }
  }
  return null;
}
function* converse(g, lines) {
  const d = g.director;
  for (const l of lines) {
    const s = closeOn(g, l[0]);
    if (s) d.shot(s, 999, { blend: 0.35, hold: true });
    yield l[0] === 'game' ? d.say('game', l[1], 3.6) : d.line(l);
  }
}
/** A purple box with a question mark, for the opening. */
function makeBox() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'); x.fillStyle = '#5a2a8a'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#9aff3a'; x.font = 'bold 22px sans-serif'; x.textAlign = 'center'; x.fillText('?', 16, 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
}

/**
 * Chapter 6 cutscenes. Every script leaves the world in the same state whether
 * it is watched or skipped (a skipped script runs to its end instantly).
 */
export const Seq6 = {
  /** Battle City in the morning; a mushroom gate in the road and one of Gavin's boxes. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion, Tm = g.temple;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    const destroy = g.choices.hand !== 'bind';
    const br = destroy ? Tm.showCityBrady(V(26, 0, -45.4), Math.PI / 2) : null;
    is.scripted = { face: GATE_CITY_SP.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    pl.yaw = Math.PI / 2;
    const box = makeBox();
    box.position.set(42, 0.35, -47); box.rotation.y = 0.5;
    g.scene.add(box);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 6 — THE SPORED WORLD');
    d.sfx('triangle');
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(14, 12, -30), V(18, 5, -40), V(52, 6, -50), pl.center, 6, 60, 50), 6, { blend: 0 });
    const first = destroy ? LINES6.openDestroy : LINES6.openBind;
    yield d.say('game', first[0][1], 3.4);
    if (!destroy) { pl.lockedPose = (t) => P.power(t); g.fx.aura(pl.pos, 0.6, 0xff3a2a, 20, { h: 1.8, rise: 1 }); }
    yield* converse(g, first.slice(1));
    pl.lockedPose = (t) => P.relaxed(t);
    // the gate pushes up through the road
    g.unlocks.spored = true;
    d.sfx('rumble', { dur: 3 }); d.sfx('portalOpen', { pitch: 0.5 });
    g.shake(0.5);
    const gp = GATE_CITY_SP.clone();
    g.fx.dust(gp, 2, 0x4a5a3a);
    g.fx.burst(gp.clone().setY(2), 60, 0xb8e070, { speed: 6, size: 0.45, up: 1 });
    d.shot(shots.dolly(V(gp.x - 12, 3, gp.z + 6), V(gp.x - 8, 2.6, gp.z + 4), V(gp.x, 3, gp.z), V(gp.x, 3.4, gp.z), 5, 50, 42), 5, { blend: 0.4 });
    yield* converse(g, LINES6.openRest.slice(0, 1));
    yield d.say('game', LINES6.openRest[1][1], 3.2);
    d.shot(shots.still(box.position.clone().add(V(-2.4, 1.6, 2.2)), box.position.clone(), 40), 999, { blend: 0.3, hold: true });
    yield* converse(g, LINES6.openRest.slice(2, 4));
    d.sfx('pickup', { pitch: 0.8 });
    yield d.say('game', LINES6.openRest[4][1], 5.2);
    yield* converse(g, LINES6.openRest.slice(5));
    box.removeFromParent(); box.geometry.dispose(); box.material.map.dispose(); box.material.dispose();
    g.ui.overlay.hide();
    if (br) Tm.hideCityBrady();
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** First look at the Spored Universe from the Landing. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES6.arrive;
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, T, 40) };
    d.shot(shots.dolly(W(16, T + 16, 104), W(8, T + 8, 96), W(0, T + 6, 20), W(0, T + 4, 60), 6, 58, 50), 6, { blend: 0 });
    yield d.say('game', L[0][1], 4);
    yield* converse(g, L.slice(1));
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** The cocoon in the Hollow: Gavin inside, and the roots get up. */
  *cocoon(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.spored;
    const L = LINES6.cocoon;
    const c = S.cocoon.mesh.position.clone();
    S.placeNpc('gavin', 'cocoon');
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(c.x - pl.pos.x, c.z - pl.pos.z);
    is.scripted = { face: c.clone() };
    d.shot(shots.orbit(c.clone().setY(T), 11, 4, 0.4, 1.4, 6, 50, 1.6), 6, { blend: 0.3 });
    yield d.say('game', L[0][1], 3.6);
    yield* converse(g, L.slice(1, 5));
    d.sfx('rumble', { dur: 2 });
    g.shake(0.4);
    yield* converse(g, L.slice(5));
    // the three feeder roots rise
    for (const p of S.rootSpots()) {
      const r = new FeederRoot(g, p);
      g.actors.push(r);
      g.fx.dust(p, 1, 0x3a2a30);
    }
    d.sfx('roar', { pitch: 1.3, vol: 0.6 });
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** The cocoon opens; Gavin joins. */
  *freed(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.spored;
    const L = LINES6.freed;
    S.openCocoon({ quiet: d.skipping });
    S.placeNpc('gavin', 'hollow');
    const gv = S.npcPos('gavin');
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(gv.x - pl.pos.x, gv.z - pl.pos.z);
    is.scripted = { face: gv.clone() };
    S.npcs.gavin.pose = 'victory';
    yield* converse(g, L.slice(0, 1));
    S.npcs.gavin.pose = 'idle';
    yield* converse(g, L.slice(1, 7));
    g.assists.unlock('gavin', { quiet: true });
    d.sfx('achievement');
    yield d.say('game', L[7][1], 3.4);
    S.placeNpc('gavin', 'canopy');
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** The Root Gate withers open. */
  *gateOpen(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.spored;
    const gate = W(0, T, -46);
    S.placeNpc('gavin', 'gate');
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: gate.clone() };
    d.shot(shots.dolly(W(10, T + 6, -30), W(6, T + 4, -36), gate.clone().add(V(0, 3, 0)), gate.clone().add(V(0, 2, -8)), 4, 50, 46), 4, { blend: 0.3 });
    yield* converse(g, LINES6.gateOpen);
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** The Queen's Garden: she wakes. */
  *garden(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.spored;
    const L = LINES6.garden;
    const th = S.spot('throne');
    g.musicOverride = 'silence';
    S.placeNpc('gavin', 'garden');
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(th.x - pl.pos.x, th.z - pl.pos.z);
    is.scripted = { face: th.clone() };
    const A = S.arena(0);
    const b = g.spawnQueen(V(A.x, T, A.z - 4));
    b.scripted = { pose: (t) => P.float(t) };
    d.sfx('heartbeat', { vol: 0.7 });
    d.shot(shots.dolly(th.clone().add(V(8, 4, 22)), th.clone().add(V(4, 4, 14)), th.clone().add(V(0, 6, 0)), b.center, 5, 52, 42), 5, { blend: 0.3 });
    yield d.say('game', L[0][1], 3);
    yield* converse(g, L.slice(1, 6));
    b.scripted = { pose: (t) => P.power(t) };
    g.fx.burst(b.center, 80, 0xff7ad8, { speed: 10, size: 0.5 });
    d.sfx('roar', { pitch: 1.3 });
    g.shake(0.5);
    yield* converse(g, L.slice(6));
    g.musicOverride = null;
    g.ui.bossCard('THE FUNGUS QUEEN', 'Gardener of a sleeping world');
    yield 2;
    b.scripted = null;
    b.startPhase1();
    is.scripted = null;
    pl.lockedPose = null;
  },

  *queenPhase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 3, 2.4, 8), rel(b, 2, 3.4, 6.5), rel(b, 0, 2.4, 0), rel(b, 0, 2.8, 0), 3.4, 52, 48), 3.4, { blend: 0.4 });
    yield d.line(LINES6.queenPhase2[0]);
    d.sfx('crumble', { pitch: 0.6 }); g.shake(0.6);
    g.fx.dust(b.pos, 2, 0x3a2a30);
    g.setupQueenPhase2(b);
    yield d.say('game', LINES6.queenPhase2[1][1], 3);
    yield d.line(LINES6.queenPhase2[2]);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 1;
    g.ui.hint(LINES6.phase2Tip, 11);
  },

  *queenPhase3(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    g.setupQueenPhase3(b);
    b.scripted = { pose: (t) => P.float(t) };
    d.shot(shots.dolly(rel(b, 2, 2.4, 7), rel(b, 1.4, 3, 5), rel(b, 0, 2.4, 0), rel(b, 0, 2.6, 0), 3, 50, 44), 3, { blend: 0.4 });
    yield d.line(LINES6.queenPhase3[0]);
    d.sfx('transform', { pitch: 0.6 }); g.flash(0xffd06a, 0.4); g.shake(0.5);
    yield d.say('game', LINES6.queenPhase3[1][1], 2.6);
    yield d.line(LINES6.queenPhase3[2]);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint(LINES6.phase3Tip, 12);
  },

  /** She falls; the heart hangs over the throne; the choice follows. */
  *queenDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion, S = g.spored;
    const L = LINES6.queenDefeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 7, 2.2, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 42, 1.8), 2.2, { blend: 0.1 });
    g.flash(0xff7ad8, 0.6); g.shake(1);
    d.sfx('explosion', { size: 1.4 }); d.sfx('roar', { pitch: 1.1 });
    g.fx.burst(b.center, 120, 0xff7ad8, { speed: 13, size: 0.5 });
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
    S.placeNpc('gavin', 'hidden');
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.sit() };
    g.musicOverride = 'emotional';
    yield* converse(g, L.slice(0, 2));
    const h = S.heart.position.clone();
    d.shot(shots.still(h.clone().add(V(3, -1, 6)), h.clone(), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[2]);
    yield* converse(g, L.slice(3));
    pl.lockedPose = (t) => P.idle(t);
  },

  /** After the choice: the heart burns, or the Queen is cured; then the camp. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, S = g.spored;
    const L = choice === 'burn' ? LINES6.burnAfter : LINES6.cureAfter;
    const h = S.heart.position.clone();
    is.scripted = { face: h.clone() };
    pl.lockedPose = (t) => P.idle(t);
    d.shot(shots.orbit(h.clone().setY(T + 3), 9, 2, pl.yaw + 2.4, pl.yaw + 3.2, 5, 48, 2), 5, { blend: 0.3 });
    yield d.line(L[0]);
    if (choice === 'burn') {
      pl.lockedPose = (t) => P.charge(t);
      d.sfx('charge');
      yield 0.6;
      g.fx.beam(pl.rig.handPos('R'), h, 0.4, 0x8fd0ff, 0.8);
      g.fx.flash(h, 0xffa040, 1.2, 8, 0.6);
      g.fx.burst(h, 160, 0xff9a40, { speed: 14, size: 0.5 });
      d.sfx('explosion', { size: 1.3 });
      g.shake(0.7);
      S.applyEnding('burn');
      b.rig.root.visible = false;
      pl.lockedPose = (t) => P.idle(t);
      yield d.say('game', L[1][1], 3.4);
      yield* converse(g, L.slice(2));
    } else {
      yield* converse(g, L.slice(0, 0));
      pl.lockedPose = (t) => P.power(t);
      is.scripted = { face: h.clone(), pose: (t) => P.power(t) };
      d.sfx('fragment'); d.sfx('portalOpen', { pitch: 1.3 });
      for (const s of S.arenaSprings()) g.fx.beam(s.pos.clone().setY(T + 0.5), h, 0.3, 0x7affe0, 2.2);
      g.fx.beam(pl.rig.handPos('R'), h, 0.3, 0x8fd0ff, 2.2);
      yield 1.2;
      S.applyEnding('cure');
      g.fx.flash(h, 0x9affc0, 1.2, 10, 0.6);
      g.fx.burst(h, 120, 0x9affc0, { speed: 10, size: 0.45 });
      pl.lockedPose = (t) => P.idle(t);
      is.scripted = { face: h.clone() };
      yield d.say('game', L[1][1], 3.4);
      b.rig.root.visible = false;
      S.placeNpc('queen', 'throne');
      yield* converse(g, L.slice(2, 4));
      yield d.say('game', L[4][1], 3.8);
      yield* converse(g, L.slice(5));
    }
    g.removeBoss();
    S.locked = false;
    // the camp at the Landing, later
    const fire = S.fire.clone().setY(T);
    S.placeNpc('gavin', 'camp');
    if (!d.skipping) {
      g.ui.fade?.(0.4, () => { pl.pos.copy(fire).add(V(3, 0, 3)); is.pos.copy(fire).add(V(4, 0, 0.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z); g.camera.snap(); });
      yield 0.8;
    } else {
      pl.pos.copy(fire).add(V(3, 0, 3)); is.pos.copy(fire).add(V(4, 0, 0.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z);
    }
    is.scripted = { face: fire.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    g.musicOverride = 'emotional';
    d.shot(shots.orbit(fire.clone(), 8, 3, 0.2, 1.4, 8, 48, 0.8), 8, { blend: 0.4 });
    yield* converse(g, LINES6.ending.slice(0, 5));
    d.shot(shots.dolly(W(-10, T + 6, 90), W(0, T + 30, 110), fire, W(0, T + 12, 0), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES6.ending[5][1], 3);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(6);
  },
};
