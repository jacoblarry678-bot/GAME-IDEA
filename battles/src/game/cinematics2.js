import * as THREE from 'three';
import { P } from '../entities/rig.js';
import { LINES2 } from '../data/story2.js';
import { shots, rel } from './cinematics.js';
import { LAB } from '../world/lab.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * Chapter 2 cutscenes. Same rules as Chapter 1: every script ends in the same
 * world state whether it is watched or skipped (Enter).
 */
export const Seq2 = {
  /** Return to Battle City: dusk, a city back on its feet, and Echo signatures. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES2.open;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 2 — RETURN TO BATTLE CITY');
    d.sfx('triangle');
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(pl.pos.x + 8, 14, pl.pos.z + 10), V(pl.pos.x + 4, 4, pl.pos.z + 6), V(0, 30, -40), pl.center, 6, 62, 52), 6, { blend: 0 });
    yield d.say('game', L[0][1], 3.2);
    d.shot(shots.still(rel(pl, 1.2, 1.6, 2.6), rel(pl, 0, 1.5, 0), 46), 999, { blend: 0.4, hold: true });
    yield d.line(L[1]);
    d.shot(shots.still(rel(is, -1.0, 1.6, 2.4), rel(is, 0, 1.5, 0), 46), 999, { blend: 0.4, hold: true });
    yield d.line(L[2]);
    d.shot(shots.dolly(rel(pl, 2.4, 2.2, -3), rel(pl, 3, 3, -5), V(-62, 10, 62), V(-62, 6, 62), 5, 58, 50), 5, { blend: 0.5 });
    yield d.say('game', L[3][1], 4);
    yield d.line(L[4]);
    // a crash from the construction site
    d.sfx('explosion', { size: 1.4, vol: 0.6 }); d.sfx('roar', { pitch: 0.6, vol: 0.6 });
    g.shake(0.4); g.glitch(0.6);
    yield 0.8;
    yield d.line(L[5]);
    d.shot(shots.still(rel(is, 0.8, 1.6, 2.2), rel(is, 0, 1.6, 0), 42), 999, { blend: 0.4, hold: true });
    yield d.line(L[6]);
    g.ui.overlay.hide();
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** A short reveal of an Echo before its fight. */
  *echoIntro(g, echo, lines) {
    const d = g.director, pl = g.player;
    echo.scripted = { pose: (t) => P.power(t) };
    echo.faceTowards(pl.pos.x, pl.pos.z, 1);
    d.sfx('glitch'); g.glitch(0.8);
    d.shot(shots.dolly(rel(echo, 1.6, 1.4, 4.2), rel(echo, 1.0, 1.8, 3.0), rel(echo, 0, 1.6, 0), rel(echo, 0, 1.8, 0), 3, 48, 42), 3, { blend: 0.4 });
    yield d.line(lines[0]);
    d.shot(shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46), 999, { blend: 0.3, hold: true });
    yield d.line(lines[1]);
    d.shot(shots.still(rel(echo, 1.2, 1.6, 3.4), rel(echo, 0, 1.7, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(lines[2]);
    g.ui.bossCard(echo.name.toUpperCase(), 'Echo from a lost timeline');
    d.sfx('roar', { pitch: 1.1, vol: 0.6 });
    yield 1.2;
    echo.scripted = null;
  },

  /** Meeting Bryar in the underground workshop. */
  *bryarMeet(g) {
    const d = g.director, pl = g.player, is = g.companion, lab = g.lab;
    const L = LINES2.bryarMeet;
    const br = lab.bryar.root;
    g.unlocks.workshop = true;
    br.visible = true;
    pl.pos.set(LAB.x - 5, 0, LAB.z - 6); pl.yaw = Math.atan2(br.position.x - pl.pos.x, br.position.z - pl.pos.z); pl.vel.set(0, 0, 0);
    is.pos.set(LAB.x - 3, 0, LAB.z - 5); is.scripted = { face: br.position.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    const bp = br.position.clone();
    d.shot(shots.dolly(bp.clone().add(V(3, 2.2, 4)), bp.clone().add(V(2, 1.8, 3)), bp.clone().add(V(0, 1.4, 0)), bp.clone().add(V(0, 1.5, 0)), 4, 46, 40), 4, { blend: 0.2 });
    yield d.line(L[0]);
    d.shot(shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.still(bp.clone().add(V(2.2, 1.8, 2.6)), bp.clone().add(V(0, 1.5, 0)), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[2]);
    yield d.line(L[3]);
    g.upgrades.add(60, 'Bryar\'s starter pile');
    d.sfx('pickup');
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.4), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[4]);
    d.shot(shots.still(bp.clone().add(V(2.2, 1.8, 2.6)), bp.clone().add(V(0, 1.5, 0)), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[5]);
    d.shot(shots.dolly(V(LAB.x + 6, 5, LAB.z - 2), V(LAB.x + 4, 4, LAB.z - 4), V(LAB.x, 3, LAB.z - 12), V(LAB.x, 3, LAB.z - 12), 5, 55, 50), 5, { blend: 0.4 });
    yield d.line(L[6]);
    is.scripted = null;
    pl.lockedPose = null;
    g.profile.data.labFound = true; g.profile.save();
  },

  /** The scanner finds the second fragment. */
  *scanner(g) {
    const d = g.director, lab = g.lab;
    const L = LINES2.scanner;
    lab.setPowered(true);
    d.sfx('portalOpen'); d.sfx('fragment', { pitch: 0.7 });
    g.flash(0x9fd0ff, 0.3);
    d.shot(shots.orbit(V(LAB.x, 3.2, LAB.z - 12), 7, 0.6, 0.4, -0.4, 6, 52, 0), 6, { blend: 0.3 });
    yield d.say('game', L[0][1], 3.8);
    yield d.line(L[1]);
    yield d.say('game', L[2][1], 3.8);
    yield d.line(L[3]);
    yield d.line(L[4]);
    lab.locked = false;
  },

  /** The second Zero Point fragment and the reveal over the park. */
  *fragment(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES2.fragment;
    g.secrets.removeFragment();
    g.unlocks.atomic = true;
    g.musicOverride = 'emotional';
    is.pos.copy(pl.pos).add(V(1.6, 0, 1.2)); is.pos.y = g.col.groundHeight(is.pos.x, is.pos.z, pl.pos.y + 1, 0.4);
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.power(t);
    d.shot(shots.orbit(pl.pos.clone(), 4.2, 1.5, pl.yaw + 0.6, pl.yaw + 1.8, 5, 46, 1.2), 5, { blend: 0.3 });
    d.sfx('fragment'); d.sfx('transform', { pitch: 0.8 });
    g.tween(2.5, (k) => { pl.rig.setHairGlow(0x6ffff0, k * 2.6, 1 + k * 0.5); pl.rig.setGlow(0.8 + k * 3.5, 0x6ffff0); if (k < 1 && Math.random() < 0.4) g.fx.aura(pl.pos, 0.8, 0x6ffff0, 3, { h: 2, rise: 1.5 }); });
    yield d.say('game', L[0][1], 3.4);
    yield d.line(L[1]);
    g.flash(0xc8fff8, 0.5); g.glitch(0.6);
    yield d.say('game', L[2][1], 2.8);
    pl.setForm('base');
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[3]);
    // the park: a rift opens and something drops in
    const park = V(72, 0, -72);
    d.shot(shots.dolly(pl.pos.clone().add(V(0, 4, 0)), pl.pos.clone().add(V(4, 6, 4)), park.clone().add(V(0, 10, 0)), park.clone().add(V(0, 4, 0)), 6, 40, 32), 6, { blend: 0.5 });
    d.sfx('portalOpen', { pitch: 0.6 }); d.sfx('rumble', { dur: 3 });
    g.fx.ring(park.clone().setY(25), 0xfff0a0, 2, 18, 2, V(0, 1, 0), 0.9);
    g.fx.flash(park.clone().setY(20), 0x9a4cff, 2, 12, 1.2, 0.6);
    yield d.say('game', L[4][1], 3.4);
    yield d.line(L[5]);
    yield d.line(L[6]);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** Darth Raylee arrives in the park. */
  *rayleeIntro(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES2.rayleeIntro;
    g.musicOverride = 'silence';
    const b = g.boss;
    b.scripted = { pose: (t) => P.float(t) };
    b.flying = true; b.pos.y = 9; b.hoverGoal = b.pos.clone().setY(1.2);
    b.faceTowards(pl.pos.x, pl.pos.z, 1);
    is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    d.shot(shots.dolly(b.pos.clone().add(V(4, -4, 6)), b.pos.clone().add(V(3, -5, 4)), b.pos.clone().add(V(0, 1, 0)), b.pos.clone().add(V(0, -6, 0)), 4, 50, 44), 4, { blend: 0.4 });
    d.sfx('transform', { pitch: 0.6 }); d.sfx('glitch', { pitch: 1.4 });
    yield 2.6;
    b.flying = false; b.pos.y = g.col.groundHeight(b.pos.x, b.pos.z, 2, 0.4);
    g.fx.ring(b.pos.clone().setY(b.pos.y + 0.1), 0xfff0a0, 0.5, 8, 0.6);
    g.fx.dust(b.pos, 1.5);
    d.sfx('land');
    d.shot(shots.still(rel(b, 1.2, 1.6, 2.8), rel(b, 0, 1.7, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[0]);
    d.shot(shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.dolly(rel(b, -1.4, 1.5, 3.0), rel(b, -1.0, 1.6, 2.2), rel(b, 0, 1.7, 0), rel(b, 0, 1.7, 0), 6, 40, 34), 6, { blend: 0.3 });
    yield d.line(L[2]);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[3]);
    d.shot(shots.still(rel(b, 1.0, 1.4, 2.4), rel(b, 0, 1.7, 0), 38), 999, { blend: 0.3, hold: true });
    yield d.line(L[4]);
    g.musicOverride = null;
    g.ui.bossCard('DARTH RAYLEE', 'Light and dark, torn apart');
    d.sfx('roar', { pitch: 1.3, vol: 0.6 });
    g.fx.aura(b.pos, 1.2, 0xfff0a0, 40, { h: 3, rise: 3 });
    yield 2.4;
    b.scripted = null;
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Phase II: darkness falls and the shroud goes up. */
  *rayleePhase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.float(t) };
    g.atmo.veilTarget = 1;
    d.sfx('rumble', { dur: 3 }); d.sfx('glitch', { pitch: 0.5 });
    d.shot(shots.dolly(rel(b, 3, 1.4, 6), rel(b, 2, 3, 5), rel(b, 0, 1.8, 0), rel(b, 0, 4, 0), 3.5, 52, 58), 3.5, { blend: 0.4 });
    yield d.line(LINES2.phase2[0]);
    g.setupRayleePhase2(b);
    for (const bc of g.beacons) {
      const cam = bc.pos.clone().add(V(4, 3.5, 4));
      d.shot(shots.dolly(cam, cam.clone().add(V(-1, 0, -1)), bc.center, bc.center, 1.2, 55, 50), 1.2, { blend: 0.15 });
      d.sfx('blip', { pitch: 0.6 });
      yield 1.2;
    }
    yield d.say('game', LINES2.phase2[1][1], 3.4);
    b.scripted = null;
    b.transitioning = false;
    g.ui.hint('Raylee is shrouded. Ignite the 3 Light Beacons around the park — energy attacks charge them fastest (E, energy volleys, shockwaves).', 8);
  },

  /** Phase III: twilight. */
  *rayleePhase3(g, b) {
    const d = g.director;
    b.move = null;
    b.scripted = { pose: (t) => P.power(t) };
    b.flying = false; b.shrouded = false; b.shroud.visible = false;
    b.state = 'idle';
    d.shot(shots.dolly(rel(b, 2, 1.6, 5), rel(b, 1.2, 2.0, 3.4), rel(b, 0, 1.8, 0), rel(b, 0, 2.0, 0), 3, 50, 42), 3, { blend: 0.4 });
    b.setLook('dusk');
    d.sfx('transform', { pitch: 0.9 }); g.flash(0xff7ab8, 0.4); g.glitch(0.8);
    yield d.line(LINES2.phase3[0]);
    g.setupRayleePhase3(b);
    yield d.line(LINES2.phase3[1]);
    b.setLook(b.stance);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    g.ui.hint('Phase III: Raylee switches stance every few seconds. LIGHT stance counters melee — use energy. DARK stance absorbs energy — use melee.', 8);
  },

  /** Raylee falls; the choice follows once this scene ends. */
  *rayleeDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES2.defeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 5, 1.4, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 40, 1.4), 2.2, { blend: 0.1 });
    g.flash(0xfff0a0, 0.6); g.shake(1);
    d.sfx('explosion', { size: 1.6 }); d.sfx('glitch', { pitch: 0.6 });
    g.fx.burst(b.center, 120, 0xfff0a0, { speed: 16, size: 0.5 });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    g.atmo.veilTarget = 0;
    if (pl.transformed) pl.setForm('base');
    pl.vel.set(0, 0, 0);
    const toB = V(b.pos.x - pl.pos.x, 0, b.pos.z - pl.pos.z);
    if (toB.length() > 5 || toB.length() < 2) { pl.pos.copy(b.pos).addScaledVector(b.forward, 3.4); pl.pos.y = g.col.groundHeight(pl.pos.x, pl.pos.z, b.pos.y + 2, 0.4); }
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    b.yaw = pl.yaw + Math.PI;
    b.setLook('dusk');
    is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.down() };
    g.musicOverride = 'emotional';
    d.shot(shots.still(rel(b, 1.6, 1.0, 2.6), rel(b, 0, 0.5, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[0]);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.still(rel(pl, -1.2, 1.8, 2.8), rel(pl, 0, 1.4, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.say('game', L[2][1], 4.4);
  },

  /** After the choice. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = choice === 'restore' ? LINES2.restore : LINES2.absorb;
    pl.lockedPose = (t) => P.cast(t);
    is.scripted = { face: b.pos.clone() };
    b.scripted = { pose: (t) => (choice === 'restore' ? P.relaxed(t) : P.down()) };
    const col = choice === 'restore' ? 0xfff0a0 : 0x9a4cff;
    d.shot(shots.orbit(b.pos.clone(), 4.5, 1.6, pl.yaw + 2.4, pl.yaw + 3.2, 5, 44, 1.0), 5, { blend: 0.3 });
    d.sfx('fragment'); d.sfx('transform', { pitch: choice === 'restore' ? 1.3 : 0.6 });
    g.fx.beam(pl.rig.handPos('R'), b.center, 0.4, col, 2.5);
    g.tween(2.5, (k) => { if (k < 1 && Math.random() < 0.5) g.fx.aura(b.pos, 0.8, col, 3, { h: 2.2, rise: 1.4 }); });
    if (choice === 'restore') b.setLook('light'); else { b.setLook('dark'); pl.rig.eyeMat.emissive.set(0xc080ff); }
    yield d.line(L[0]);
    yield d.line(L[1]);
    d.shot(shots.still(rel(b, 1.2, 1.2, 2.6), rel(b, 0, 1.0, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[2]);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[3]);
    // Raylee leaves through a rift of her own colour
    d.sfx('portalEnter');
    const bp = b.center.clone();
    g.tween(1.6, (k) => { if (b.rig) b.rig.root.scale.setScalar((b.rig.scale || 1) * (1 - k) + 0.001); if (k < 1 && Math.random() < 0.6) g.fx.burst(b.center, 6, col, { speed: 4 }); });
    g.fx.ring(bp, col, 0.4, 6, 1.4, V(0, 1, 0));
    d.shot(shots.still(V(bp.x + 5, bp.y + 1.5, bp.z + 5), bp, 50), 999, { blend: 0.4, hold: true });
    yield 1.8;
    g.removeBoss();
    pl.rig.eyeMat.emissive.set(0x8fd0ff);
    // outro
    d.shot(shots.dolly(V(80, 3, -56), V(84, 8, -50), pl.center, V(0, 60, -60), 8, 55, 66), 8, { blend: 0.5 });
    is.scripted = { face: V(0, 60, -70) };
    for (const l of LINES2.outro) yield l[0] === 'game' ? d.say('game', l[1], 3.6) : d.line(l);
    yield d.say('game', LINES2.complete, 3);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(2);
  },
};

