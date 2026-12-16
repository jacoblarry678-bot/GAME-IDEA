import * as THREE from 'three';
import { P, Rig, CHARACTER_LOOKS } from '../entities/rig.js';
import { LINES3 } from '../data/story3.js';
import { shots, rel } from './cinematics.js';
import { GATE_CITY } from '../world/fractured.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * Chapter 3 cutscenes. Same rules as before: every script leaves the world in
 * the same state whether it is watched or skipped.
 */
export const Seq3 = {
  /** Battle City at night; a late reflection; a gate opens in the plaza. */
  *open(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES3.open;
    g.musicOverride = 'silence';
    g.ui.overlay.show();
    is.scripted = { face: pl.pos.clone() };
    pl.lockedPose = (t) => P.relaxed(t);
    yield 0.8;
    g.ui.overlay.text('CHAPTER 3 — THE BROKEN TIMELINE');
    d.sfx('triangle');
    yield 2.4;
    g.ui.overlay.fadeOut(2);
    g.musicOverride = 'explore2';
    d.shot(shots.dolly(V(14, 18, 52), V(6, 6, 42), V(0, 30, -40), pl.center, 6, 60, 50), 6, { blend: 0 });
    yield d.say('game', L[0][1], 3.4);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.4), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.4, hold: true });
    yield d.line(L[1]);
    d.shot(shots.still(rel(pl, -1.1, 1.7, 2.5), rel(pl, 0, 1.5, 0), 44), 999, { blend: 0.4, hold: true });
    yield d.line(L[2]);
    // a flicker of something wearing Colton's face, standing in the plaza
    const ghost = new Rig(CHARACTER_LOOKS.zeroColton);
    ghost.ghostify(0xff4f8a, 0.45);
    ghost.root.position.copy(GATE_CITY).add(V(0, 0, 3));
    ghost.root.rotation.y = 0;
    ghost.pose(P.idle(0), 100); ghost.update(0.016);
    g.scene.add(ghost.root);
    d.sfx('glitch', { pitch: 0.6 }); g.glitch(1);
    d.shot(shots.dolly(V(3, 2, -6), V(2, 1.9, -8), V(0, 1.6, -13), V(0, 1.7, -13), 4, 40, 34), 4, { blend: 0.3 });
    yield d.line(L[3]);
    ghost.dispose();
    // the gate tears open where it stood
    g.unlocks.fractured = true;
    d.sfx('portalOpen', { pitch: 0.6 }); d.sfx('rumble', { dur: 2 });
    g.flash(0xb04cff, 0.4); g.shake(0.4);
    g.fx.ring(GATE_CITY.clone().setY(2.6), 0xb04cff, 0.5, 6, 0.8, V(0, 0, 1));
    d.shot(shots.dolly(V(6, 3, 6), V(4, 2.6, 2), V(0, 2.6, -16), V(0, 2.6, -16), 5, 50, 44), 5, { blend: 0.4 });
    yield d.line(L[4]);
    yield d.say('game', L[5][1], 3.4);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[6]);
    d.shot(shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[7]);
    g.ui.overlay.hide();
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
  },

  /** First look at the Fractured Multiverse. */
  *arrive(g) {
    const d = g.director, pl = g.player, is = g.companion, F = g.fractured;
    const L = LINES3.arrive;
    is.scripted = { face: F.centre('frozen') };
    pl.lockedPose = (t) => P.idle(t);
    const c = F.centre('frozen');
    d.shot(shots.orbit(c.clone().setY(c.y + 2), 48, 22, Math.PI * 0.95, Math.PI * 0.6, 7, 55, -4), 7, { blend: 0 });
    yield d.say('game', L[0][1], 4);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 46), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.dolly(rel(pl, -2, 2.2, 3), rel(pl, -1.4, 2.4, 4), rel(pl, 0, 1.5, -6), rel(pl, 0, 1.2, -12), 5, 50, 46), 5, { blend: 0.4 });
    yield d.line(L[2]);
    yield d.line(L[3]);
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Reveal of a corrupted Colton before his fight. */
  *variantIntro(g, v, lines, sub) {
    const d = g.director, pl = g.player;
    v.scripted = { pose: (t) => P.power(t) };
    v.faceTowards(pl.pos.x, pl.pos.z, 1);
    pl.yaw = Math.atan2(v.pos.x - pl.pos.x, v.pos.z - pl.pos.z);
    d.sfx('glitch'); g.glitch(0.8);
    d.shot(shots.dolly(rel(v, 1.6, 1.4, 4.2), rel(v, 1.0, 1.8, 3.0), rel(v, 0, 1.6, 0), rel(v, 0, 1.8, 0), 3, 48, 42), 3, { blend: 0.4 });
    yield d.line(lines[0]);
    d.shot(shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46), 999, { blend: 0.3, hold: true });
    yield d.line(lines[1]);
    d.shot(shots.still(rel(v, 1.2, 1.6, 3.4), rel(v, 0, 1.7, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(lines[2]);
    g.ui.bossCard(v.name.toUpperCase(), sub);
    d.sfx('roar', { pitch: 1.1, vol: 0.6 });
    yield 1.2;
    v.scripted = null;
  },

  /** Corrupted Zero Colton at the Zero Point. */
  *zeroIntro(g) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES3.zeroIntro;
    const b = g.boss;
    g.musicOverride = 'silence';
    b.scripted = { pose: (t) => P.idle(t) };
    b.faceTowards(pl.pos.x, pl.pos.z, 1);
    is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    const sky = V(b.arena.x, b.arena.y + 26, b.arena.z - 30);
    d.shot(shots.dolly(b.pos.clone().add(V(0, 6, 16)), b.pos.clone().add(V(0, 3, 8)), sky, b.center, 5, 58, 46), 5, { blend: 0.3 });
    d.sfx('rumble', { dur: 3 });
    yield 2.2;
    d.shot(shots.still(rel(b, 1.2, 1.6, 2.8), rel(b, 0, 1.7, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[0]);
    d.shot(shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.dolly(rel(b, -1.4, 1.5, 3.0), rel(b, -1.0, 1.6, 2.2), rel(b, 0, 1.7, 0), rel(b, 0, 1.7, 0), 5, 40, 34), 5, { blend: 0.3 });
    yield d.line(L[2]);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[3]);
    d.shot(shots.still(rel(b, 1.0, 1.4, 2.4), rel(b, 0, 1.7, 0), 38), 999, { blend: 0.3, hold: true });
    yield d.line(L[4]);
    yield d.line(L[5]);
    g.musicOverride = null;
    g.ui.bossCard('CORRUPTED ZERO COLTON', 'Colton at the Zero Point');
    d.sfx('roar', { pitch: 0.9, vol: 0.6 });
    g.fx.aura(b.pos, 1.2, 0xa040ff, 40, { h: 3, rise: 3 });
    yield 2.2;
    b.scripted = null;
    is.scripted = null;
    pl.lockedPose = null;
  },

  /** Phase II: the timeline splits. */
  *zeroPhase2(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.sfx('glitch', { pitch: 0.5 }); d.sfx('rumble', { dur: 2 });
    d.shot(shots.dolly(rel(b, 3, 1.6, 6), rel(b, 2, 3, 7), rel(b, 0, 1.8, 0), rel(b, 0, 2.4, 0), 3.5, 52, 58), 3.5, { blend: 0.4 });
    yield d.line(LINES3.phase2[0]);
    g.flash(0x9a4cff, 0.5); g.glitch(1);
    g.setupZeroPhase2(b);
    d.shot(shots.dolly(b.pos.clone().add(V(0, 8, 14)), b.pos.clone().add(V(0, 12, 16)), b.center, V(b.arena.x, b.arena.y + 18, b.arena.z - 30), 3.6, 55, 60), 3.6, { blend: 0.3 });
    yield d.say('game', LINES3.phase2[1][1], 3.6);
    b.scripted = null;
    b.transitioning = false;
    b.cd = 1;
    g.ui.hint('Two copies appeared. The real Zero Colton is tethered to the broken clock and takes half damage while a copy stands. Shatter the copies to stun him.', 9);
  },

  /** Phase III: Corrupted Atomic. */
  *zeroPhase3(g, b) {
    const d = g.director;
    b.move = null; b.state = 'idle';
    b.scripted = { pose: (t) => P.power(t) };
    d.shot(shots.dolly(rel(b, 2, 1.6, 5), rel(b, 1.2, 2.0, 3.4), rel(b, 0, 1.8, 0), rel(b, 0, 2.0, 0), 3, 50, 42), 3, { blend: 0.4 });
    d.sfx('transform', { pitch: 0.5 }); g.flash(0xff6a8a, 0.5); g.glitch(1);
    yield d.line(LINES3.phase3[0]);
    g.setupZeroPhase3(b);
    yield d.line(LINES3.phase3[1]);
    if (g.choices.raylee === 'restore' && b.ally) {
      const a = b.ally.root.position.clone();
      d.shot(shots.still(a.clone().add(V(2.5, 1, 3)), a.clone().add(V(0, 1.4, 0)), 44), 999, { blend: 0.3, hold: true });
      yield d.line(LINES3.phase3Restore[0]);
    } else if (g.choices.raylee === 'absorb') {
      const pl = g.player;
      d.shot(shots.still(rel(pl, -1.0, 1.7, 2.4), rel(pl, 0, 1.5, 0), 46), 999, { blend: 0.3, hold: true });
      yield d.line(LINES3.phase3Absorb[0]);
    }
    b.scripted = null;
    b.transitioning = false;
    b.cd = 0.8;
    const extra = g.choices.raylee === 'restore' ? ' Raylee strikes him from the light and cleanses your corruption.' : g.choices.raylee === 'absorb' ? ' The dark half you took turns your corruption bursts against him instead of you.' : '';
    g.ui.hint(`Phase III: purple pools and his attacks fill your Corruption meter — at 100% it bursts. Jump or dodge his beam. After Zero Nova he overheats: punish him.${extra}`, 11);
  },

  /** Zero Colton falls; the choice follows. */
  *zeroDefeat(g, b) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = LINES3.defeat;
    g.slowmo(0.2, 1.2, 0.2);
    d.shot(shots.orbit(b.pos.clone(), 5, 1.4, pl.yaw + 1.2, pl.yaw + 2.2, 2.2, 40, 1.4), 2.2, { blend: 0.1 });
    g.flash(0xff6a8a, 0.6); g.shake(1);
    d.sfx('explosion', { size: 1.6 }); d.sfx('glitch', { pitch: 0.6 });
    g.fx.burst(b.center, 120, 0xa040ff, { speed: 16, size: 0.5, tri: true });
    g.musicOverride = 'silence';
    yield 2.2;
    g.slow = null;
    g.corruption = null;
    b.clearPools();
    if (pl.transformed) pl.setForm('base');
    pl.vel.set(0, 0, 0);
    const toB = V(b.pos.x - pl.pos.x, 0, b.pos.z - pl.pos.z);
    if (toB.length() > 5 || toB.length() < 2) { pl.pos.copy(b.pos).addScaledVector(b.forward, 3.4); pl.pos.y = g.col.groundHeight(pl.pos.x, pl.pos.z, b.pos.y + 2, 0.4); }
    pl.yaw = Math.atan2(b.pos.x - pl.pos.x, b.pos.z - pl.pos.z);
    b.yaw = pl.yaw + Math.PI;
    b.setLook('mirror');
    is.pos.copy(pl.pos).add(V(2.2, 0, 1.4)); is.pos.y = pl.pos.y; is.scripted = { face: b.pos.clone() };
    pl.lockedPose = (t) => P.idle(t);
    b.scripted = { pose: () => P.down() };
    g.musicOverride = 'emotional';
    d.shot(shots.still(rel(b, 1.6, 1.0, 2.6), rel(b, 0, 0.5, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[0]);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.still(rel(pl, -1.2, 1.8, 2.8), rel(pl, 0, 1.4, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.say('game', L[2][1], 3.6);
  },

  /** After the choice. */
  *aftermath(g, b, choice) {
    const d = g.director, pl = g.player, is = g.companion;
    const L = choice === 'keep' ? LINES3.keep : LINES3.give;
    pl.lockedPose = (t) => P.cast(t);
    is.scripted = { face: b.pos.clone() };
    b.scripted = { pose: (t) => P.relaxed(t) };
    const col = choice === 'keep' ? 0xb04cff : 0x5affc8;
    d.shot(shots.orbit(b.pos.clone(), 4.5, 1.6, pl.yaw + 2.4, pl.yaw + 3.2, 5, 44, 1.0), 5, { blend: 0.3 });
    d.sfx('fragment'); d.sfx('transform', { pitch: choice === 'keep' ? 0.6 : 1.2 });
    g.fx.beam(b.center, pl.rig.handPos('R'), 0.4, col, 2.5);
    g.tween(2.5, (k) => { if (k < 1 && Math.random() < 0.5) g.fx.aura(pl.pos, 0.8, col, 3, { h: 2.2, rise: 1.4 }); });
    if (choice === 'keep') pl.rig.eyeMat.emissive.set(0xff4fd8);
    yield d.line(L[0]);
    d.shot(shots.still(rel(is, 1.0, 1.6, 2.2), rel(is, 0, 1.6, 0), 44), 999, { blend: 0.3, hold: true });
    yield d.line(L[1]);
    d.shot(shots.still(rel(b, 1.2, 1.4, 2.6), rel(b, 0, 1.4, 0), 42), 999, { blend: 0.3, hold: true });
    yield d.line(L[2]);
    yield d.line(L[3]);
    for (const l of LINES3.outro.slice(0, 2)) yield d.line(l);
    // Zero Colton fades back into the Zero Point
    d.sfx('portalEnter');
    const bp = b.center.clone();
    g.tween(1.6, (k) => { if (b.rig) b.rig.root.scale.setScalar((b.rig.scale || 1) * (1 - k) + 0.001); if (k < 1 && Math.random() < 0.6) g.fx.burst(b.center, 6, 0xa040ff, { speed: 4, tri: true }); });
    g.fx.ring(bp, 0xa040ff, 0.4, 6, 1.4, V(0, 1, 0));
    d.shot(shots.still(V(bp.x + 5, bp.y + 1.5, bp.z + 5), bp, 50), 999, { blend: 0.4, hold: true });
    yield 1.8;
    g.removeBoss();
    pl.rig.eyeMat.emissive.set(0x8fd0ff);
    const F = g.fractured;
    const z = F.centre('zero');
    d.shot(shots.dolly(V(z.x + 20, z.y + 8, z.z + 30), V(z.x + 26, z.y + 18, z.z + 40), pl.center, V(z.x, z.y + 26, z.z - 30), 7, 55, 62), 7, { blend: 0.5 });
    yield d.say('game', LINES3.outro[2][1], 3.6);
    yield d.say('game', LINES3.complete, 3);
    is.scripted = null;
    pl.lockedPose = null;
    g.musicOverride = null;
    g.onChapterComplete(3);
  },
};
