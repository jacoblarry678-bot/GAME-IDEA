import * as THREE from 'three';
import { P, Rig, CHARACTER_LOOKS } from '../entities/rig.js';
import { LINES12 } from '../data/story12.js';
import { shots, rel } from './cinematics.js';
import { GATE_CITY_ZP, zpPos as W } from '../world/zeropoint.js';
// (a cycle with chapter12.js is fine: these are only called while a cutscene runs)
import { bonds12, bondCount, friendsOf } from './chapter12.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WHITE = 0xf4f6ff;
const LOOK = { raylee: 'raylee', king: 'sandKing', brady: 'brady', queen: 'fungusQueen', gavin: 'gavin', omni: 'omniColton', wren: 'wren' };
const SPEAKER_OF = { raylee: 'rayleeLight', king: 'king', brady: 'brady', queen: 'queen', gavin: 'gavin', omni: 'altcolton' };

/** Cutscene figures (not actors: they do not fight). */
function fig(g, key, pos, look) {
  const r = new Rig(CHARACTER_LOOKS[LOOK[key] || key]);
  r.root.position.copy(pos);
  r.root.rotation.y = Math.atan2(look.x - pos.x, look.z - pos.z);
  r.pose(P.idle(0), 1); r.update(0.016);
  g.scene.add(r.root);
  (g._figs12 = g._figs12 || {})[key]?.dispose();
  g._figs12[key] = r;
  return r;
}
export function dropFigures12(g) { for (const r of Object.values(g._figs12 || {})) r.dispose(); g._figs12 = {}; }
function dropFig(g, key) { g._figs12?.[key]?.dispose(); if (g._figs12) delete g._figs12[key]; }

function closeOn(g, who) {
  const pl = g.player, is = g.companion, b = g.boss, F = g._figs12 || {};
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah' && is?.enabled) return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  if (who === 'collapse' && b?.kind === 'collapse') return shots.still(rel(b, 2.0, 3.4, 6.2), rel(b, 0, 2.7, 0), 46);
  const key = who === 'wren' ? 'wren' : Object.keys(SPEAKER_OF).find((k) => SPEAKER_OF[k] === who);
  const f = key && F[key];
  if (f) { const p = f.root.position, fy = f.root.rotation.y; const fw = V(Math.sin(fy), 0, Math.cos(fy)); const h = key === 'king' || key === 'queen' ? 2.4 : 1.5; return shots.still(p.clone().addScaledVector(fw, 2.6 + h * 0.4).add(V(-fw.z * 0.9, h + 0.2, fw.x * 0.9)), p.clone().setY(p.y + h), 46); }
  const ally = key && g.actors.find((a) => a.isAlly && a.alive && a.champ === key);
  if (ally) return shots.still(rel(ally, 1.0, 1.8, 2.8), rel(ally, 0, 1.6, 0), 46);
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
const ch = (g, k, d) => g.choices?.[k] || g.profile?.data.choices?.[k] || d;
/** Overlay cards (epilogue, credits): each one is read, then the next. */
function* cards(g, list, dur) {
  for (const t of list) { g.ui.overlay.text(t); yield dur ?? Math.max(3, Math.min(6, t.length / 28)); }
}

/**
 * Chapter 12 cutscenes. Every script leaves the world in the same state whether
 * it is watched or skipped (a skipped script runs to its end instantly).
 */
export const Seq12 = {
  /** Battle City: every triangle goes dark. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 12 — THE FINAL DECISION');
    d.sfx('triangle', { pitch: 0.4 });
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    d.shot(shots.dolly(V(-20, 3, 0), V(-24, 8, -6), V(0, 20, 0), V(-60, 30, -80), 6, 58, 52), 6, { blend: 0 });
    yield d.say('game', LINES12.open[0][1], 3.2);
    g.atmo.rift = g.atmo.riftTarget = 0.6;
    g.glitch(0.6);
    d.sfx('revert', { pitch: 0.4 });
    yield d.say('game', LINES12.open[1][1], 4.2);
    yield* converse(g, LINES12.open.slice(2, 4));
    g.flash(0x000000, 0.4); g.shake(0.4);
    d.sfx('rumble', { pitch: 0.5 });
    d.shot(shots.dolly(pl.pos.clone().add(V(4, 3, 6)), pl.pos.clone().add(V(6, 4, 8)), GATE_CITY_ZP.clone().setY(30), V(-200, 80, -300), 5, 50, 44), 5, { blend: 0.3 });
    yield d.say('game', LINES12.open[4][1], 4.6);
    const wp = pl.pos.clone().add(V(-3, 0, 2.5));
    fig(g, 'wren', wp, pl.pos);
    g.fx.burst(wp.clone().setY(wp.y + 1), 30, 0x5affd8, { speed: 4, size: 0.3, tri: true });
    yield* converse(g, LINES12.openWren[ch(g, 'ch10', 'promise')] || LINES12.openWren.promise);
    yield* converse(g, LINES12.openRest.slice(0, 1));
    g.unlocks.zeropoint = true;
    const gp = GATE_CITY_ZP.clone();
    d.sfx('portalOpen', { pitch: 0.6 });
    g.fx.burst(gp.clone().setY(3), 60, WHITE, { speed: 6, size: 0.4, up: 1, tri: true });
    d.shot(shots.dolly(gp.clone().add(V(10, 3, 12)), gp.clone().add(V(7, 4, 9)), gp.clone().setY(2.5), gp.clone().setY(3.5), 5, 50, 46), 5, { blend: 0.4 });
    yield* converse(g, LINES12.openRest.slice(1));
    dropFig(g, 'wren');
    g.atmo.riftTarget = 0.25;
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.ui.overlay.hide();
  },

  /** The Landing: six rifts, one black sphere. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion, Z = g.zeropoint;
    g.musicOverride = 'silence';
    const land = Z.spot('landing');
    putHeroes(g, land, Z.spot('core'));
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: Z.spot('core') };
    fig(g, 'wren', land.clone().add(V(-2.4, 0, 1.2)), Z.spot('core'));
    d.shot(shots.dolly(W(14, 6, 96), W(20, 30, 110), W(0, 2, 60), W(0, 10, 0), 6, 56, 62), 6, { blend: 0.2 });
    d.sfx('portalEnter', { pitch: 0.5 });
    yield d.say('game', LINES12.arrive[0][1], 4.2);
    g.musicOverride = 'zeropoint';
    d.shot(shots.orbit(W(0, 0, 0), 70, 34, 0.4, 1.4, 6, 56, 6), 6, { blend: 0.5 });
    yield* converse(g, LINES12.arrive.slice(1, 2));
    yield* converse(g, LINES12.arrive.slice(2));
    dropFig(g, 'wren');
    Z.wrenOn = true; Z.campOn = true;
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** A rift closes: maybe a friend comes through it. */
  *rift(g, i, { wake = false, all = false } = {}) {
    const d = g.director, Z = g.zeropoint, r = Z.rifts[i], pl = g.player;
    const id = Z.friendOf(i, g.choices);
    const from = Z.spot('rift' + i);
    d.shot(shots.orbit(from, 13, 5, pl.yaw + 2.6, pl.yaw + 3.3, 3, 52, 2), 3, { blend: 0.3 });
    if (id && LINES12.friend[id]) {
      const p = from.clone().add(V(0, 0, 0)).lerp(pl.pos, 0.35);
      const f = fig(g, id, p, pl.pos);
      f.pose(P.power(0), 1); f.update(0.016);
      g.fx.burst(p.clone().setY(p.y + 1.2), 40, r.color, { speed: 6, size: 0.4, tri: true, up: 1 });
      d.sfx('portalEnter', { pitch: 0.9 });
      yield 0.8;
      f.pose(P.idle(0), 1); f.update(0.016);
      yield* converse(g, LINES12.friend[id]);
      g.fx.burst(p.clone().setY(p.y + 1.2), 30, WHITE, { speed: 5, size: 0.35, tri: true });
      dropFig(g, id);
      g.popup(`${({ raylee: 'Raylee', king: 'The Storm Sand King', brady: 'Brady', queen: 'The Fungus Queen', gavin: 'Gavin', omni: 'Omnipotent Colton' })[id]} will fight beside you at the end`, 'perfect');
    } else {
      yield d.say('game', LINES12.noFriend[0][1], 3.4);
    }
    if (wake) {
      d.shot(shots.dolly(W(0, 14, 40), W(0, 10, 30), W(0, 2, 0), W(0, 18, 0), 4, 54, 50), 4, { blend: 0.4 });
      Z.wakeCore();
      d.sfx('charge', { pitch: 0.6 });
      yield* converse(g, LINES12.coreAwake.slice(0, 1));
      yield* converse(g, LINES12.coreAwake.slice(1));
    }
    if (all) yield* converse(g, LINES12.allRifts);
  },

  /** The Core: ZERO opens; the Collapse steps out. */
  *bossIntro(g) {
    const d = g.director, pl = g.player, is = g.companion, Z = g.zeropoint;
    const T = LINES12.bossIntro;
    g.musicOverride = 'silence';
    Z.locked = true;
    const hp = Z.spot('heroes'), core = Z.spot('core');
    putHeroes(g, hp, core);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: core };
    fig(g, 'wren', hp.clone().add(V(-3, 0, 2)), core);
    d.shot(shots.dolly(W(12, 6, 30), W(8, 4, 22), W(0, 12, 0), W(0, 4, -6), 5, 56, 50), 5, { blend: 0.2 });
    yield 0.6;
    yield d.say('game', T[0][1], 3.6);
    Z.hideZero = true;
    g.flash(0x000000, 0.5); g.shake(0.5);
    d.sfx('rumble', { pitch: 0.4 });
    const b = g.spawnCollapse(Z.spot('boss').add(V(0, 12, 0)), 1);
    b.scripted = { pose: (t) => P.power(t) };
    face(b, pl.pos);
    yield d.say('game', T[1][1], 4.2);
    b.pos.copy(Z.spot('boss')); b.vel.set(0, 0, 0); face(b, pl.pos); b.syncRig();
    g.fx.ring(b.pos.clone().setY(b.pos.y + 0.1), WHITE, 1, 14, 0.8);
    g.fx.burst(b.center, 80, WHITE, { speed: 10, size: 0.4, tri: true });
    d.sfx('explosion', { size: 1, pitch: 0.5 });
    yield 0.6;
    b.scripted = { pose: (t) => P.idle(t) };
    yield* converse(g, T.slice(2));
    b.scripted = { pose: (t) => P.power(t) };
    g.flash(WHITE, 0.3);
    g.musicOverride = null;
    g.ui.bossCard('THE COLLAPSE', 'What happens when nobody decides.');
    yield 2;
    // Wren steps back to the edge of the Core and watches
    const w = g._figs12?.wren; if (w) { w.root.position.copy(Z.spot('heroes').add(V(-8, 0, 6))); w.root.rotation.y = Math.atan2(-w.root.position.x + core.x, -w.root.position.z + core.z); }
    g.setupCollapsePhase(b, 1, { place: false });
    b.scripted = null;
    b.cd = 1.2;
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Between phases: the fight falls into the next universe (and the music changes with it). */
  *phase(g, b, n) {
    const d = g.director, pl = g.player, is = g.companion;
    const T = LINES12['phase' + n];
    b.move = null; b.state = 'idle'; b.channel = null;
    b.scripted = { pose: (t) => P.power(t) };
    pl.lockedPose = (t) => P.idle(t);
    g.musicOverride = 'silence';
    d.shot(shots.dolly(rel(b, 4, 3, 9), rel(b, 3, 3.6, 7), rel(b, 0, 2.6, 0), rel(b, 0, 2.8, 0), 3, 52, 46), 3, { blend: 0.4 });
    yield d.line(T[0]);
    g.flash(0xffffff, 0.7); g.glitch(1.2); g.shake(0.6);
    d.sfx('portalEnter', { pitch: 0.4 + n * 0.1 });
    g.ui.fade?.(0.3, () => {});
    yield 0.3;
    dropFigures12(g);
    g.setupCollapsePhase(b, n);
    b.scripted = { pose: (t) => P.power(t) };
    if (n === 4 && g.mode === 'story' && ch(g, 'ch10', 'promise') === 'promise') fig(g, 'wren', pl.pos.clone().add(V(-4, 0, 3)), b.pos);
    g.musicOverride = 'collapse' + n;
    const c = b.arena.clone();
    d.shot(shots.orbit(c, b.arenaR + 6, 10, pl.yaw + 2.4, pl.yaw + 3.4, 4.2, 56, 2), 4.2, { blend: 0 });
    yield d.say('game', T[1][1], 4.2);
    yield* converse(g, T.slice(2));
    if (n === 4) {
      const friends = g.actors.filter((a) => a.isAlly && a.alive);
      if (friends.length) {
        yield* converse(g, LINES12.phase4Friends);
        d.shot(shots.still(pl.pos.clone().add(V(0, 4, 9)), pl.pos.clone().setY(pl.pos.y + 1.5), 58), 999, { blend: 0.3, hold: true });
        for (const a of friends) g.fx.burst(a.center, 30, WHITE, { speed: 5, size: 0.35, tri: true, up: 1 });
        yield 1.4;
        for (const a of friends.slice(0, 3)) { const k = a.champ, l = LINES12.friend[k]; if (l) yield d.line([SPEAKER_OF[k], ({ raylee: 'Told you. At the end.', king: 'I ANSWER.', brady: 'Flashlight\'s on.', queen: 'Roots.', gavin: 'Surprise!', omni: 'Together, then.' })[k]]); }
      } else yield* converse(g, LINES12.phase4Alone);
      if (g._figs12?.wren) yield* converse(g, LINES12.phase4Wren);
    }
    g.musicOverride = null;
    b.scripted = null;
    b.transitioning = false;
    b.cd = 1;
    pl.lockedPose = null;
    g.ui.hint(LINES12['phase' + n + 'Tip'], 13);
  },

  /** The Collapse kneels at the Collision Point. */
  *defeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion;
    const T = LINES12.defeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 8, 2.6, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 44, 2), 2.2, { blend: 0.1 });
    g.flash(0xffffff, 0.8); g.shake(0.9);
    d.sfx('explosion', { size: 1.4, pitch: 0.6 });
    g.fx.burst(b.center, 120, WHITE, { speed: 14, size: 0.5, up: 1.2, tri: true });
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
    face(pl, b.pos);
    b.yaw = pl.yaw + Math.PI;
    if (is?.enabled) { is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.pos.y = pl.pos.y; is.scripted = { face: b.pos.clone() }; }
    fig(g, 'wren', pl.pos.clone().add(V(-2.4, 0, 1.6)), b.pos);
    // friends who fought stand back and watch
    for (const a of g.actors) if (a.isAlly && a.alive) { a.scripted = { face: b.pos.clone() }; a.vel.set(0, 0, 0); }
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.hit() };
    g.musicOverride = 'emotional';
    yield d.say('game', T[0][1], 3.4);
    yield* converse(g, T.slice(1, 3));
    yield d.say('game', T[3][1], 4.4);
    g.fx.flash(pl.center, 0x000000, 0.5, 3, 0.6);
    yield* converse(g, T.slice(4));
    if (bondCount(g) >= 7) {
      // everyone who came is standing there
      yield* converse(g, LINES12.defeatTogether.slice(0, 1));
      d.shot(shots.orbit(pl.pos.clone(), 10, 4, pl.yaw + 2.6, pl.yaw + 3.6, 4, 56, 1), 4, { blend: 0.3 });
      yield d.say('game', LINES12.defeatTogether[1][1], 4);
    }
    pl.lockedPose = (t) => P.idle(t);
  },

  /** After the decision: the aftermath, the epilogue, the credits, then the camp on the Landing. */
  *ending(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, Z = g.zeropoint;
    const T = LINES12[choice];
    g.ui.clearHint?.();
    pl.lockedPose = (t) => P.idle(t);
    g.musicOverride = choice === 'restore' ? 'endRestore' : choice === 'recreate' ? 'endRecreate' : 'endTogether';
    d.shot(shots.orbit(b.pos.clone(), 8, 2.6, pl.yaw + 2.2, pl.yaw + 2.9, 5, 48, 2), 5, { blend: 0.3 });
    yield* converse(g, T.slice(0, 1));
    if (choice === 'restore') {
      pl.lockedPose = (t) => P.power(t);
      g.fx.burst(pl.center, 120, WHITE, { speed: 3, size: 0.4, tri: true });
      g.flash(0xffffff, 0.4);
      d.sfx('fragment', { pitch: 0.6 });
    } else if (choice === 'recreate') {
      g.flash(0xffffff, 1); g.glitch(1.4); g.shake(0.6);
      d.sfx('transform', { pitch: 0.5 });
      g.fx.burst(pl.center, 200, WHITE, { speed: 18, size: 0.5, tri: true });
    } else {
      for (const a of g.actors) if (a.isAlly && a.alive) { a.pos.copy(pl.pos).add(V(Math.sin(a.id) * 2.6, 0, Math.cos(a.id) * 2.6)); a.scripted = { face: pl.pos.clone() }; }
      d.shot(shots.orbit(pl.pos.clone(), 7, 3.4, pl.yaw + 2.2, pl.yaw + 4.2, 6, 56, 1.4), 6, { blend: 0.3 });
      d.sfx('achievement', { pitch: 0.7 });
    }
    yield d.say('game', T[1][1], 4.6);
    b.scripted = { pose: (t) => P.idle(t) };
    yield* converse(g, T.slice(2));
    pl.lockedPose = (t) => P.idle(t);
    // the epilogue: one card for every bond, one for the ceiling, one for the ending
    g.ui.overlay.show();
    g.ui.overlay.text(LINES12.endingTitle[choice]);
    d.sfx('triangle', { pitch: 0.5 });
    yield 3.4;
    const c = { ...(g.profile?.data.choices || {}), ...(g.choices || {}) };
    const list = bonds12(g, c).map((bd) => LINES12.epilogue[bd.id][bd.held ? 'yes' : 'no']);
    list.push(LINES12.epilogue11[c.ch11 || 'raise'] || LINES12.epilogue11.raise);
    yield* cards(g, list);
    // the last word, over black
    for (const l of LINES12.last[choice]) yield d.line(l);
    // the credits roll
    g.musicOverride = 'credits';
    yield* cards(g, LINES12.credits, 2.6);
    // later, at the camp on the Landing
    g.removeBoss();
    g.ui.clearHint?.();
    g.combatT = 0; g.inCombat = false;
    for (const a of g.actors) if (a.isAlly) { a.alive = false; a.removeMe = true; }
    dropFigures12(g);
    const closed = Z.rifts.filter((r) => r.closed).map((r) => r.i);
    Z.setZone('zeropoint');
    Z.restoreAll(friendsOf(c, closed));
    Z.hideZero = choice === 'recreate';
    Z.locked = false;
    const fire = Z.spot('fire');
    pl.pos.copy(fire).add(V(3, 0, 3)); pl.vel.set(0, 0, 0);
    if (is?.enabled) { is.pos.copy(fire).add(V(4, 0, 0.5)); is.scripted = { face: fire.clone() }; }
    face(pl, fire);
    g.camera.snap();
    g.ui.overlay.fadeOut(2);
    pl.lockedPose = (t) => P.relaxed(t);
    g.musicOverride = 'zeropointStill';
    d.shot(shots.dolly(W(-8, 5, 92), W(0, 30, 110), fire, W(0, 20, -60), 7, 55, 62), 7, { blend: 0 });
    yield d.say('game', LINES12.postCamp[0][1], 3.6);
    yield d.say('game', LINES12.postCamp[1][1], 3.2);
    if (is) is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.ui.overlay.hide();
    g.onChapterComplete(12);
  },
};
