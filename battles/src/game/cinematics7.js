import * as THREE from 'three';
import { P } from '../entities/rig.js';
import { LINES7 } from '../data/story7.js';
import { shots, rel } from './cinematics.js';
import { GATE_CITY_SH, SH, shPos as W } from '../world/shorts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const T = SH.top;

/**
 * Gavin's trust. Earlier chapters' decisions count +1 / −1 each (how the
 * heroes treat people they could have used), then the three moments in
 * Chapter 7 count the same way. A total of 1 or more keeps him on your side.
 */
export const TRUST_PAST = [['raylee', 'restore', 'absorb'], ['fragment', 'give', 'keep'], ['king', 'ally', 'seal'], ['hand', 'destroy', 'bind'], ['queen', 'burn', 'cure']];
export const TRUST_NOW = [['c7fragment', 'give', 'keep'], ['c7footage', 'defend', 'accuse'], ['c7belt', 'saved', 'squashed']];
export function trustOf(c = {}, keys = TRUST_PAST) { let t = 0; for (const [k, up, down] of keys) t += c[k] === up ? 1 : c[k] === down ? -1 : 0; return t; }
export function trust7(g) { const c = g.choices || {}; return trustOf(c, TRUST_PAST) + trustOf(c, TRUST_NOW); }

function relR(rig, r, u, f) {
  const y = rig.root.rotation.y, fw = V(Math.sin(y), 0, Math.cos(y)), rt = V(-fw.z, 0, fw.x);
  return rig.root.position.clone().addScaledVector(rt, r).addScaledVector(fw, f).add(V(0, u, 0));
}
function npcRig(g, id) { const r = g.shorts.npcs[id]?.rig; return r?.root.visible ? r : null; }
/** Line `host` means whoever runs the show: the counterfeit, or Gavin himself. */
const host = (g) => (g.boss?.kind === 'gavin' ? g.boss.voice : 'fake');
const cast = (g, lines) => lines.map((l) => (l[0] === 'host' ? [host(g), l[1]] : l));
function closeOn(g, who) {
  const pl = g.player, is = g.companion, S = g.shorts;
  if (who === 'colton') return shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46);
  if (who === 'isaiah') return shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46);
  const b = g.boss;
  if (b?.kind === 'gavin' && b.voice === who && b.rig.root.visible) return shots.still(rel(b, 1.2, 2.2, 3.4), rel(b, 0, 2, 0), 44);
  if (who === 'gavin' && !S.inside && S.cityGavin?.rig.root.visible) { const r = S.cityGavin.rig; return shots.still(relR(r, 0.9, 1.6, 2.6), relR(r, 0, 1.6, 0), 44); }
  if (who === 'gavin' || who === 'fake') {
    const r = npcRig(g, who);
    if (r) { const low = S.npcs[who].pose === 'sit'; return shots.still(relR(r, 0.9, low ? 1.2 : 1.7, 2.6), relR(r, 0, low ? 0.9 : 1.7, 0), 44); }
  }
  if (who === 'unknown' && S.inside) return shots.still(W(4, T + 3, -8), W(0, T + 3.2, -18), 50);
  return null;
}
function* converse(g, lines) {
  const d = g.director;
  for (const l of cast(g, lines)) {
    const s = closeOn(g, l[0]);
    if (s) d.shot(s, 999, { blend: 0.35, hold: true });
    if (l[0] === 'unknown') { d.sfx('glitch'); g.glitch(0.5); }
    yield l[0] === 'game' ? d.say('game', l[1], 3.8) : d.line(l);
  }
}
function face(g, a, p) { a.yaw = Math.atan2(p.x - a.pos.x, p.z - a.pos.z); }
function putHeroes(g, p, look, side = 2.2) {
  const pl = g.player, is = g.companion;
  pl.pos.copy(p); pl.vel.set(0, 0, 0); face(g, pl, look);
  if (is?.enabled) { is.pos.copy(p).add(V(side, 0, 0.8)); is.vel.set(0, 0, 0); face(g, is, look); }
}

/**
 * Chapter 7 cutscenes. Every script leaves the world in the same state whether
 * it is watched or skipped (a skipped script runs to its end instantly).
 */
export const Seq7 = {
  /** Battle City: a door painted on a wall at the south-east intersection. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    const trusted = trustOf(g.choices) >= 1;
    const gp = GATE_CITY_SH.clone();
    S.showCityGavin(V(40, 0, 42), Math.atan2(gp.x - 40, gp.z - 42));
    is.scripted = { face: gp.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    pl.yaw = Math.PI / 2;
    yield 0.8;
    g.ui.overlay.text('CHAPTER 7 — BETRAYAL');
    d.sfx('triangle');
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    g.unlocks.shorts = true;
    d.shot(shots.dolly(V(14, 10, 30), V(20, 5, 40), V(50, 5, 52), V(44, 3, 46), 6, 60, 50), 6, { blend: 0 });
    const first = trusted ? LINES7.openTrusted : LINES7.openDoubted;
    yield d.say('game', first[0][1], 3.4);
    yield* converse(g, first.slice(1));
    d.sfx('portalOpen', { pitch: 1.4 });
    g.fx.burst(gp.clone().setY(3), 50, 0xffe04a, { speed: 5, size: 0.35, up: 0.6 });
    d.shot(shots.still(gp.clone().add(V(-7, 3, -7)), gp.clone().setY(2.8), 44), 999, { blend: 0.4, hold: true });
    yield d.say('game', LINES7.openRest[0][1], 4.2);
    yield* converse(g, LINES7.openRest.slice(1));
    S.hideCityGavin();
    g.ui.overlay.hide();
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** First look at the cartoon: the title card, Main Street, the factory. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    const L = LINES7.arrive;
    S.placeNpc('gavin', 'title');
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, T, 20) };
    d.sfx('pickup', { pitch: 1.6 });
    d.shot(shots.dolly(W(-10, T + 5, 112), W(-6, T + 7, 106), W(0, T + 6, 100), W(0, T + 8, 20), 5, 52, 50), 5, { blend: 0 });
    yield d.say('game', L[0][1], 3.6);
    yield* converse(g, L.slice(1, 3));
    d.shot(shots.dolly(W(6, T + 10, 60), W(4, T + 14, 50), W(0, T + 8, 0), W(0, T + 12, -20), 5, 50, 44), 999, { blend: 0.4, hold: true });
    yield d.line(L[3]);
    yield* converse(g, L.slice(4));
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** The lobby screens: "Gavin" at the vault last night. */
  *lobby(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    const L = LINES7.lobby;
    S.placeNpc('gavin', 'lobby');
    S.drawScreen('footage', 0);
    const scr = W(0, T + 3.2, -18);
    putHeroes(g, W(-2, T, -4), scr);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: scr.clone() };
    d.shot(shots.dolly(W(-6, T + 3, 2), W(-3, T + 3.2, -6), scr, scr, 4, 50, 40), 4, { blend: 0.2 });
    d.sfx('blip', { pitch: 0.6 });
    yield d.say('game', L[0][1], 3.6);
    yield* converse(g, L.slice(1, 2));
    d.shot(shots.still(W(1.5, T + 3.4, -10), scr, 34), 999, { blend: 0.3, hold: true });
    yield d.say('game', L[2][1], 4.6);
    yield* converse(g, L.slice(3));
    is.scripted = null;
    pl.lockedPose = (t) => P.idle(t);
  },

  /** The factory floor: Gavin gets boxed and put on the belt. */
  *factory(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    const L = LINES7.factory;
    S.placeNpc('gavin', 'factory');
    S.drawScreen('idle');
    putHeroes(g, W(2, T, -26), W(0, T, -40));
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: W(0, T, -40) };
    d.shot(shots.dolly(W(20, T + 9, -26), W(14, T + 10, -30), W(-10, T + 2, -40), W(-40, T + 3, -40), 5, 54, 50), 5, { blend: 0.2 });
    yield d.say('game', L[0][1], 3.6);
    yield* converse(g, L.slice(1, 2));
    const gv = S.npcPos('gavin');
    g.fx.burst(gv.clone().setY(T + 1), 50, 0xff5ad8, { speed: 8, size: 0.35, tri: true });
    d.sfx('pickup', { pitch: 0.6 }); d.sfx('swing', { pitch: 0.5 });
    S.startBelt();
    S.belt.running = false;
    d.shot(shots.still(W(40, T + 5, -30), S.beltPos(0), 44), 999, { blend: 0.4, hold: true });
    yield d.say('game', L[2][1], 4);
    yield d.line(L[3]);
    yield* converse(g, L.slice(4));
    S.belt.running = true;
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** At the press: the counterfeit shows up, PLAYER_UNKNOWN makes an offer, and Gavin picks a side. */
  *reveal(g, result, loyal) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    const L = LINES7;
    g.musicOverride = 'silence';
    S.placeNpc('gavin', 'press');
    const gv = S.npcPos('gavin');
    putHeroes(g, W(-31, T, -36), gv, -1.6);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: gv.clone() };
    if (result === 'squashed') S.npcs.gavin.rig.root.scale.set(1.3, 0.35, 1.3);
    yield* converse(g, result === 'saved' ? L.beltSaved.slice(0, 1) : L.beltSquashed.slice(0, 1));
    S.npcs.gavin.rig.root.scale.setScalar(S.npcs.gavin.rig.scale || 1);
    yield* converse(g, (result === 'saved' ? L.beltSaved : L.beltSquashed).slice(1));
    // the counterfeit
    S.placeNpc('fake', 'press');
    const fk = S.npcPos('fake');
    g.fx.burst(fk.clone().setY(T + 1.2), 70, 0xff5ad8, { speed: 9, size: 0.4, tri: true });
    d.sfx('portalEnter', { pitch: 1.6 });
    S.npcs.fake.pose = 'victory';
    yield* converse(g, L.reveal.slice(0, 1));
    S.npcs.fake.pose = 'idle';
    d.shot(shots.still(W(-36, T + 3, -26), W(-44, T + 1.8, -35), 46), 999, { blend: 0.3, hold: true });
    yield d.say('game', L.reveal[1][1], 3.6);
    yield* converse(g, L.reveal.slice(2));
    // PLAYER_UNKNOWN, through every speaker in the building
    S.drawScreen('faceless');
    g.flash(0xe8e8f0, 0.4);
    yield* converse(g, L.unknown);
    S.drawScreen('idle');
    g.musicOverride = 'silence';
    if (loyal) {
      S.npcs.gavin.pose = 'block';
      yield* converse(g, L.loyalReveal.slice(0, 2));
      S.npcs.gavin.pose = 'idle';
      yield* converse(g, L.loyalReveal.slice(2, 3));
      g.fx.burst(fk.clone().setY(T + 1.2), 50, 0xff5ad8, { speed: 8, size: 0.35, tri: true });
      d.sfx('portalEnter', { pitch: 1.8 });
      S.placeNpc('fake', 'hidden');
      yield* converse(g, L.loyalReveal.slice(3));
    } else {
      yield* converse(g, L.betrayReveal.slice(0, 5));
      g.fx.burst(fk.clone().setY(T + 1.2), 60, 0xb88aff, { speed: 9, size: 0.4, tri: true });
      d.sfx('pickup', { pitch: 0.5 }); d.sfx('heavyHit', { pitch: 1.4 });
      S.placeNpc('fake', 'hidden');
      yield d.say('game', L.betrayReveal[5][1], 5);
      S.npcs.gavin.pose = 'victory';
      yield* converse(g, L.betrayReveal.slice(6));
      g.fx.burst(S.npcPos('gavin').setY(T + 1.2), 60, 0xc84cff, { speed: 9, size: 0.4, tri: true });
      d.sfx('portalEnter', { pitch: 0.8 });
      S.placeNpc('gavin', 'hidden');
      g.assists.lock('gavin');
    }
    S.openDoor('stage', { quiet: d.skipping });
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** BOX OFFICE: the soundstage, the wheel and tonight's host. */
  *stage(g) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    const loyal = g.choices.gavin !== 'betrayed';
    const L = loyal ? LINES7.stageLoyal : LINES7.stageBetray;
    const A = S.arena(0);
    g.musicOverride = 'silence';
    S.placeNpc('fake', 'hidden');
    S.placeNpc('gavin', loyal ? 'stage' : 'hidden');
    if (!loyal) g.assists.lock('gavin');
    const b = g.spawnGavinBoss(V(A.x, T, A.z - 6), loyal ? 'fake' : 'real');
    b.scripted = { pose: (t) => P.victory(t) };
    putHeroes(g, V(A.x - 1, T, A.z + 12), b.pos);
    b.yaw = Math.atan2(pl.pos.x - b.pos.x, pl.pos.z - b.pos.z);
    pl.lockedPose = (t) => P.idle(t);
    is.scripted = { face: b.pos.clone() };
    const wh = S.spot('wheel');
    d.shot(shots.dolly(V(A.x + 14, T + 9, A.z + 16), V(A.x + 6, T + 7, A.z + 10), wh.clone().setY(T + 7), b.center, 5, 56, 46), 5, { blend: 0.2 });
    d.sfx('achievement', { pitch: 0.8 });
    // the wheel turns slowly for the audience (no prizes yet)
    S.wheel.spinning = true; S.wheel.vel = 1.4; S.wheel.friction = 0; S.wheel.onStop = null;
    yield d.say('game', L[0][1], 4.4);
    yield* converse(g, L.slice(1));
    S.wheel.spinning = false; S.wheel.vel = 0;
    g.musicOverride = null;
    g.ui.bossCard(loyal ? 'GAVIN™ — THE COUNTERFEIT' : 'GAVIN, UNBOXED', loyal ? 'Host of BOX OFFICE. Same great boxes.' : 'Your friend. Tonight\'s host.');
    yield 2;
    b.scripted = null;
    b.cd = 1.2;
    b.wheelCd = 7;
    is.scripted = null;
    pl.lockedPose = null;
    S.locked = true;
  },

  *gavinPhase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.victory(t) };
    d.shot(shots.dolly(rel(b, 3, 2.2, 7), rel(b, 2, 2.8, 5.5), rel(b, 0, 1.8, 0), rel(b, 0, 2, 0), 3, 52, 46), 3, { blend: 0.4 });
    const L = cast(g, LINES7.phase2);
    yield d.line(L[0]);
    d.sfx('portalOpen', { pitch: 1.6 });
    yield d.say('game', L[1][1], 3);
    g.setupGavinPhase2(b);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.6;
  },

  *gavinPhase3(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.endShell(true);
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 2, 2.4, 7), rel(b, 1.4, 3, 5), rel(b, 0, 2, 0), rel(b, 0, 2.4, 0), 3, 50, 44), 3, { blend: 0.4 });
    const L = cast(g, LINES7.phase3);
    yield d.line(L[0]);
    d.sfx('transform', { pitch: 1.4 }); g.flash(0xffe04a, 0.4); g.shake(0.4);
    yield d.line(L[1]);
    g.setupGavinPhase3(b);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint(LINES7.phase3Tip, 11);
  },

  /** The host goes down; the decision follows. */
  *gavinDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    const loyal = b.variant === 'fake';
    const L = loyal ? LINES7.defeatLoyal : LINES7.defeatBetray;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 7, 2.2, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 42, 1.4), 2.2, { blend: 0.1 });
    g.flash(0xff5ad8, 0.6); g.shake(0.8);
    d.sfx('explosion', { size: 1.2, pitch: 1.4 });
    for (const c of [0xff5a8a, 0x5affe0, 0xffd04a, 0x9aff3a, 0xb88aff]) g.fx.burst(b.center, 30, c, { speed: 12, size: 0.35, up: 1.2, tri: true });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    b.clearHazards(true);
    S.wheel.spinning = false; S.wheel.onStop = null;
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
    if (loyal) {
      yield* converse(g, L.slice(0, 1));
      g.fx.burst(b.center, 40, 0xd8b070, { speed: 5, size: 0.3 });
      b.rig.root.visible = false;
      d.shot(shots.still(W(-30, T + 6, -50), W(-52, T + 3, -40), 46), 999, { blend: 0.3, hold: true });
      yield d.say('game', L[1][1], 4.4);
      // Gavin walks over from the side of the stage
      S.placeNpc('gavin', 'hidden');
      S.npcs.gavin.rig.root.visible = true;
      S.npcs.gavin.rig.root.position.copy(pl.pos).add(V(-2, 0, 1.2));
      S.npcs.gavin.rig.root.rotation.y = pl.yaw;
      S.npcState.gavin = 'stage';
      yield* converse(g, L.slice(2));
    } else {
      yield* converse(g, L.slice(0, 1));
      g.fx.burst(b.center, 30, 0x9aff3a, { speed: 6, size: 0.35 });
      d.sfx('fragment', { pitch: 1.2 });
      yield d.say('game', L[1][1], 4);
      yield* converse(g, L.slice(2));
    }
    pl.lockedPose = (t) => P.idle(t);
  },

  /** After the decision: the press is re-tooled or smashed, Gavin is forgiven or sent home; then the camp. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion, S = g.shorts;
    const L = LINES7[choice + 'After'];
    pl.lockedPose = (t) => P.idle(t);
    if (choice === 'rig' || choice === 'smash') {
      const press = W(-52, T + 3, -40);
      d.shot(shots.orbit(press.clone().setY(T), 12, 5, 0.6, 1.4, 6, 50, 3), 6, { blend: 0.3 });
      yield d.line(L[0]);
      if (choice === 'smash') { for (let i = 0; i < 3; i++) { g.fx.burst(press, 40, 0xd0d0e0, { speed: 9, size: 0.35 }); d.sfx('heavyHit', { pitch: 0.6 + i * 0.1 }); g.shake(0.3); yield 0.4; } d.sfx('crumble'); }
      else { g.fx.burst(press, 60, 0xb88aff, { speed: 6, size: 0.35, tri: true }); d.sfx('levelup', { pitch: 1.2 }); }
      yield d.say('game', L[1][1], 4.4);
      yield* converse(g, L.slice(2));
    } else {
      d.shot(shots.orbit(b.pos.clone(), 7, 2.4, pl.yaw + 2.2, pl.yaw + 2.9, 5, 46, 1.4), 5, { blend: 0.3 });
      yield* converse(g, L.slice(0, 2));
      if (choice === 'forgive') {
        yield* converse(g, L.slice(2, 3));
        d.sfx('achievement');
        yield d.say('game', L[3][1], 3.4);
      } else {
        b.rig.root.visible = false;
        yield d.say('game', L[2][1], 5.4);
        yield* converse(g, L.slice(3));
      }
    }
    g.removeBoss();
    S.locked = false;
    // the camp by the title card, later
    const fire = S.fire.clone().setY(T);
    S.placeNpc('fake', 'hidden');
    S.placeNpc('gavin', choice === 'exile' ? 'hidden' : 'camp');
    const place = () => { pl.pos.copy(fire).add(V(3, 0, 3)); is.pos.copy(fire).add(V(4, 0, 0.5)); pl.yaw = Math.atan2(fire.x - pl.pos.x, fire.z - pl.pos.z); };
    if (!d.skipping && g.ui.fade) { g.ui.fade(0.4, () => { place(); g.camera.snap(); }); yield 0.8; } else place();
    is.scripted = { face: fire.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    g.musicOverride = 'emotional';
    d.shot(shots.orbit(fire.clone(), 8, 3, 0.2, 1.4, 8, 48, 0.8), 8, { blend: 0.4 });
    yield* converse(g, LINES7.ending.slice(0, 4));
    d.shot(shots.dolly(W(-10, T + 6, 100), W(0, T + 30, 120), fire, W(0, T + 12, 0), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES7.ending[4][1], 3);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(7);
  },
};
