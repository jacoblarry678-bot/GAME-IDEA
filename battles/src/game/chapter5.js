import { LINES5 } from '../data/story5.js';
import { Seq5 } from './cinematics5.js';
import { TP, GATE_CITY_TP, tpPos as W } from '../world/temple.js';
import { raiseGrasps } from '../entities/temple-enemies.js';

const T = TP.top;
const inRoom = (g, id) => g.temple.inside && g.temple.roomAt(g.player.pos.x, g.player.pos.z)?.id === id;
const near = (g, x, z, r) => Math.hypot(g.player.pos.x - (TP.x + x), g.player.pos.z - (TP.z + z)) < r;
const toGate = () => GATE_CITY_TP.clone().setY(2.5);
/** Waypoint inside the temple; in the city it points back to the temple gate. */
const zwp = (x, z, y = T + 1.5) => (g) => (g.temple.inside ? W(x, y, z) : toGate());
const cp = (x, z, yaw, y = T) => [TP.x + x, y, TP.z + z, yaw];

/**
 * Chapter 5 — "The Devil's Hand". Brady finds that an ancient artifact is
 * reacting to the Zero Point fragments. Through a temple gate at the
 * north-west intersection: Brady's camp, the Hall of Glyphs (flashlight), the
 * Mirror Gallery (sunlight puzzle), the Guardian Court, and Corrupted Brady in
 * the Sanctum of the Hand. Same step format as the earlier chapters.
 */
export const CH5_RESUME = {
  c5_open: 'c5_gate', c5_arrive: 'c5_camp', c5_campTalk: 'c5_camp',
  c5_guardIntro: 'c5_toCourt', c5_guardians: 'c5_toCourt', c5_guardDone: 'c5_toSanctum',
  c5_bossIntro: 'c5_toSanctum', c5_boss: 'c5_toSanctum', c5_choice: 'c5_toSanctum',
};

function ensureZone(g) {
  if (!g.temple.inside) g.temple.setZone('temple');
}
/** Story state that must hold past each beat (also used when a save is resumed). */
function prepLantern(g) {
  const Tm = g.temple;
  Tm.lantern = true;
  if (!['hall', 'gallery', 'court', 'sanctum'].includes(Tm.npcState.brady)) Tm.placeNpc('brady', 'hall');
}
function prepGlyphs(g) {
  const Tm = g.temple;
  for (const id of ['s1', 's2', 's3']) Tm.revealGlyph(id, { quiet: true });
  Tm.openDoor('glyph', { quiet: true });
}
function prepSeal(g) {
  const Tm = g.temple;
  if (!Tm.seal.solved) { Tm.solveMirrors(); Tm.solveSeal({ quiet: true }); }
}
function wpEvery(m, g, dt, fn) {
  m.flags.wpT = (m.flags.wpT ?? 0) - dt;
  if (m.flags.wpT > 0) return;
  m.flags.wpT = 0.5;
  g.ui.waypoint(g.temple.inside ? fn() : toGate());
}
const guardiansLeft = (g) => g.actors.filter((a) => a.alive && a.type === 'guardian').length;

export const CH5_STEPS = {
  c5_open: {
    obj: '…',
    loc: 'Battle City — North-West Intersection',
    cp: [-24, 0, -48, -Math.PI / 2],
    enter(m, g) { g.director.run(Seq5.open(g), { onEnd: () => m.go('c5_gate') }); },
  },

  c5_gate: {
    obj: 'Step through the temple gate',
    sub: 'At the north-west intersection — walk up to it and press G',
    loc: 'Battle City — North-West Intersection',
    cp: [-24, 0, -48, -Math.PI / 2],
    wp: (g) => (g.temple.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.temple = true;
      if (!opts.resumed) g.ui.hint(LINES5.gateTip, 8);
    },
    update(m, g) {
      if (!g.temple.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c5_arrive';
      g.director.run(Seq5.arrive(g), { onEnd: () => { m.go('c5_camp'); g.autosave('The Ancient Temple'); } });
    },
  },
  c5_arrive: { obj: '…', cp: cp(0, 94, Math.PI) },

  c5_camp: {
    obj: 'Talk to Brady',
    sub: 'His camp is by the fire in the Sun Court',
    loc: 'Ancient Temple — The Sun Court',
    cp: cp(0, 94, Math.PI),
    wp: zwp(-12, 80),
    enter(m, g, opts) {
      ensureZone(g); g.unlocks.temple = true;
      g.temple.placeNpc('brady', 'camp');
      if (opts.resumed) g.ui.hint(LINES5.campTip, 6);
    },
    update(m, g) {
      if (!near(g, -12, 80, 7) || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c5_campTalk';
      g.director.run(Seq5.camp(g), { onEnd: () => { m.go('c5_glyphs'); g.ui.hint(LINES5.lanternTip, 11); } });
    },
  },
  c5_campTalk: { obj: '…', cp: cp(-8, 84, Math.PI) },

  c5_glyphs: {
    obj: 'Reveal the Sun Glyphs',
    loc: 'Ancient Temple — The Hall of Glyphs',
    cp: cp(0, 66, Math.PI),
    enter(m, g, opts) {
      ensureZone(g); prepLantern(g);
      if (opts.resumed) g.ui.hint(LINES5.lanternTip, 11);
    },
    update(m, g, dt) {
      const Tm = g.temple, n = Tm.sunGlyphsLit;
      wpEvery(m, g, dt, () => (inRoom(g, 'hall') ? null : W(0, T + 1.5, 58)));
      m.obj('Reveal the Sun Glyphs', inRoom(g, 'hall') ? `${n}/3 — aim the flashlight at the walls and hold it still` : `${n}/3 — in the Hall of Glyphs, north of the camp`);
      if (Tm.doors.glyph.open && !m.flags.done && !g.director.active) {
        m.flags.done = true;
        g.talk(LINES5.glyphDoor);
        g.unlock('glyphs');
        m.go('c5_gallery');
        g.autosave('The Glyph Door');
      }
    },
    on: {
      glyph(m, g) { if (g.temple.sunGlyphsLit === 1) g.bark('brady', 'glyph'); },
      hiddenRoom(m, g) { if (!m.flags.hid) { m.flags.hid = true; g.talk(LINES5.hiddenRoom); } },
    },
  },

  c5_gallery: {
    obj: 'Carry the sunlight to the Sun Seal',
    sub: 'Through the Glyph Door, in the Mirror Gallery',
    loc: 'Ancient Temple — The Mirror Gallery',
    cp: cp(0, 26, Math.PI),
    wp: zwp(0, 14),
    enter(m, g) {
      ensureZone(g); prepLantern(g); prepGlyphs(g);
      g.temple.placeNpc('brady', 'gallery');
    },
    update(m, g) {
      const Tm = g.temple;
      if (inRoom(g, 'gallery') && !m.flags.intro) {
        m.flags.intro = true;
        g.ui.waypoint(W(10, T + 1.6, -21));
        g.talk(LINES5.gallery);
        g.ui.hint(LINES5.mirrorTip, 12);
      }
      if (m.flags.intro && !Tm.seal.solved) m.obj('Carry the sunlight to the Sun Seal', Tm.seal.lit ? 'The light is on the seal — hold it there' : 'Turn the mirrors (G, or an energy blast) — follow the arrows');
      if (Tm.seal.solved && !m.flags.done && !g.director.active) {
        m.flags.done = true;
        g.talk(LINES5.sunDoor);
        m.go('c5_toCourt');
        g.autosave('The Sun Door');
      }
    },
  },

  c5_toCourt: {
    obj: 'Go through the Sun Door',
    sub: 'North of the Mirror Gallery',
    loc: 'Ancient Temple — The Guardian Court',
    cp: cp(-4, 12, Math.PI),
    wp: zwp(0, -30),
    enter(m, g) {
      ensureZone(g); prepLantern(g); prepGlyphs(g); prepSeal(g);
      const Tm = g.temple;
      Tm.sleepStatues();
      Tm.closeDoor('court');
      Tm.placeNpc('brady', 'gallery');
    },
    update(m, g) {
      if (!inRoom(g, 'guard') || !near(g, 0, -34, 14) || g.director.active || g.inCombat || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c5_guardIntro';
      g.temple.placeNpc('brady', 'court');
      g.director.run(Seq5.guardians(g), { onEnd: () => { m.go('c5_guardians'); } });
    },
  },
  c5_guardIntro: { obj: '…', cp: cp(0, -27, Math.PI) },

  c5_guardians: {
    obj: 'Defeat the Ancient Guardians',
    loc: 'Ancient Temple — The Guardian Court',
    cp: cp(0, -27, Math.PI),
    enter(m, g) {
      ensureZone(g);
      g.temple.placeNpc('brady', 'court');
      g.ui.hint(LINES5.guardianTip, 12);
      m.flags.graspT = 6;
    },
    update(m, g, dt) {
      if (m.flags.done) return;
      const left = guardiansLeft(g);
      // the Hand reaches up through the floor while they fight
      if (!g.director.active && left > 0) {
        m.flags.graspT -= dt;
        if (m.flags.graspT <= 0 && g.player.alive) {
          m.flags.graspT = 9;
          raiseGrasps(g, g.player.pos.clone(), 2, { dmg: 14, life: 5, bound: { x: TP.x, z: TP.z - 42, r: 24 } });
          g.bark('isaiah', 'grasp');
        }
      }
      m.obj('Defeat the Ancient Guardians', left ? `${left} left — crack the stone: parry a swipe, or a heavy hit while their fists are stuck` : 'The court is quiet');
      if (left === 0 && m.t > 2 && !g.director.active) {
        for (const a of g.actors) if (a.isGrasp && a.alive) { a.alive = false; a.phase = 'sink'; }
        m.flags.done = true;
        m.step = 'c5_guardDone';
        g.director.run(Seq5.guardiansDone(g), { onEnd: () => { m.go('c5_toSanctum'); g.autosave('The Guardian Court'); } });
      }
    },
    respawn(m, g) {
      // back from a knock-out: the guardians reset
      if (m.flags.done) return;
      for (const a of g.actors) if (a.team === 'enemy' && a.alive) { a.alive = false; a.removeMe = true; }
      for (let i = 0; i < 2; i++) g.spawnEnemy('guardian', g.temple.spotIn('guard', g.player.pos, 8, 16), { fromRift: true });
      m.flags.graspT = 8;
    },
  },
  c5_guardDone: { obj: '…', cp: cp(0, -27, Math.PI) },

  c5_toSanctum: {
    obj: 'Follow Brady into the Sanctum',
    sub: 'Through the gate at the north end of the Guardian Court',
    loc: 'Ancient Temple — The Sanctum of the Hand',
    cp: cp(0, -56, Math.PI),
    wp: zwp(0, -80),
    enter(m, g, opts) {
      ensureZone(g); prepLantern(g); prepGlyphs(g); prepSeal(g);
      const Tm = g.temple;
      Tm.openDoor('court', { quiet: true });
      Tm.locked = false;
      if (Tm.statues.every((s) => !s.awake)) Tm.wakeStatues(2);
      Tm.setHandOnAltar(true);
      Tm.placeNpc('brady', 'sanctum');
      if (!opts.resumed) g.ui.hint(LINES5.toSanctumTip, 6);
    },
    update(m, g) {
      if (!inRoom(g, 'sanctum') || !near(g, 0, -90, 16) || g.inCombat || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c5_bossIntro';
      g.temple.locked = true;
      g.director.run(Seq5.sanctum(g), { onEnd: () => { m.go('c5_boss'); g.beginBossFight(); } });
    },
  },
  c5_bossIntro: { obj: '…', cp: cp(0, -72, Math.PI) },

  c5_boss: {
    obj: 'Free Brady from the Devil\'s Hand',
    loc: 'Ancient Temple — The Sanctum of the Hand',
    cp: cp(0, -72, Math.PI),
    enter(m, g) { g.ui.hint(LINES5.bossTip, 11); },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      let sub;
      if (b.phase === 1) sub = 'Phase I — The Grip: dodge the red rings and the long reach';
      else if (b.phase === 2) sub = b.exposedT > 0 ? 'Phase II — BRADY IS EXPOSED: hit him now!' : b.handOut ? `Phase II — break the Hand first (${Math.ceil(b.handPart.hpFrac * 100)}%)${b.handPart.stuck ? ' — it is STUCK' : ''}` : 'Phase II — the Hand is reforming';
      else sub = b.resistT > 0 ? 'Phase III — BRADY IS RESISTING: double damage!' : 'Phase III — mind the falling stones; wait for Brady to resist';
      m.obj('Free Brady from the Devil\'s Hand', sub);
    },
  },
  c5_choice: { obj: 'Decide what happens to the Devil\'s Hand', loc: 'Ancient Temple — The Sanctum of the Hand', cp: cp(0, -72, Math.PI) },

  complete: {
    obj: 'Chapter 5 complete — explore',
    sub: 'The temple gate at the north-west intersection leads back · Temple Relics and hidden chambers wait inside',
    loc: 'Ancient Temple',
    cp: cp(-6, 84, Math.PI),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true, temple: true });
      const Tm = g.temple;
      Tm.locked = false;
      Tm.restoreAll();
      if (Tm.inside) g.col.extraBound = Tm.zoneBound();
    },
  },
};

export { guardiansLeft };
