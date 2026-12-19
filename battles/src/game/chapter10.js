import * as THREE from 'three';
import { LINES10 } from '../data/story10.js';
import { Seq10 } from './cinematics10.js';
import { LS, GATE_CITY_LS, LS_PADS, lsPos as W } from '../world/lostsave.js';
import { spawnLost } from '../entities/lost-enemies.js';

const F0 = LS.floor;
const AZ = -96;
const toGate = () => GATE_CITY_LS.clone().setY(2.6);
const cp = (x, z, yaw) => [LS.x + x, F0, LS.z + z, yaw];
const foesLeft = (g) => g.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;
function clearEncounter(g) { for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss && !a.isBossPart) { a.alive = false; a.removeMe = true; } }
function ensureZone(g) { if (!g.lostsave.inside) g.lostsave.setZone('lostsave'); g.unlocks.lostsave = true; }
const NAMES = ['Highscore', 'the rooftop', 'Rain Street'];

/** A wave of Lost Save enemies around a point. */
function wave(g, list, at, rMin = 5, rMax = 12) {
  for (const t of list) spawnLost(g, t, g.lostsave.spotNear(at, rMin, rMax), { encounter: true });
}

/**
 * The three beacons each have their own event: the arcade's Attract Ghosts,
 * the rooftop's two-player pads, Rain Street's Erasers. A beacon can only be
 * lit once its event is done.
 */
function beaconReady(m, g, i) {
  const ev = m.flags.ev;
  if (i === 0 && ev.arcade !== 'clear') return ev.arcade ? 'Clear the Attract Ghosts first' : 'The cabinets are waking up…';
  if (i === 2 && ev.rain !== 'clear') return ev.rain ? 'Survive the Erasers first' : 'Something is rubbing out the street…';
  return null;
}

/**
 * Chapter 10 — "The Forgotten Player". Through a pixel door in Battle City
 * into the Lost Save (SAVE 00), the world PLAYER_UNKNOWN came from. Light its
 * three save beacons (any order) to load the town and open the bridge; at the
 * plaza at the end of the save, fight the Forgotten Player and learn who they
 * are. Same step format as the earlier chapters.
 */
export const CH10_RESUME = {
  c10_open: 'c10_gate', c10_arrive: 'c10_town', c10_loaded: 'c10_toPlaza',
  c10_bossIntro: 'c10_toPlaza', c10_boss: 'c10_toPlaza', c10_choice: 'c10_toPlaza',
};

export const CH10_STEPS = {
  c10_open: {
    obj: '…',
    loc: 'Battle City — The South-West Road',
    cp: [-40, 0, 84, Math.PI * 1.25],
    enter(m, g) { g.director.run(Seq10.open(g), { onEnd: () => m.go('c10_gate') }); },
  },

  c10_gate: {
    obj: 'Step through the pixel door',
    sub: 'On the south-west road — walk up to it and press G',
    loc: 'Battle City — The South-West Road',
    cp: [-40, 0, 84, Math.PI * 1.25],
    wp: (g) => (g.lostsave.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.lostsave = true;
      if (!opts.resumed) g.ui.hint(LINES10.gateTip, 8);
    },
    update(m, g) {
      if (!g.lostsave.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c10_arrive';
      g.director.run(Seq10.arrive(g), { onEnd: () => { m.go('c10_town'); g.ui.hint(LINES10.townTip, 13); g.autosave('The Lost Save'); } });
    },
  },
  c10_arrive: { obj: '…', cp: cp(0, 80, Math.PI) },

  c10_town: {
    obj: 'Load the town',
    loc: 'The Lost Save',
    cp: cp(0, 80, Math.PI),
    wp: (g) => {
      const L = g.lostsave;
      if (!L.inside) return toGate();
      const pl = g.player.pos;
      let best = null, bd = 1e9;
      L.beacons.forEach((b, i) => {
        if (b.on) return;
        // the rooftop beacon needs the stairs first: point at the pads
        const p = i === 1 && !L.stairsLoaded ? (L.padHolder(0) ? W(LS_PADS[1][0], F0 + 1, LS_PADS[1][1]) : W(LS_PADS[0][0], F0 + 1, LS_PADS[0][1])) : L.beaconPos(i).setY(F0 + b.y + 3);
        const d = p.distanceTo(pl);
        if (d < bd) { bd = d; best = p; }
      });
      return best;
    },
    enter(m, g) {
      ensureZone(g);
      const L = g.lostsave;
      L.beaconsOpen = true;
      L.canLoad = (i) => beaconReady(m, g, i);
      m.flags.ev = m.flags.ev || {};
      m.flags.lit = L.loaded;
      if (L.stairsLoaded) m.flags.ev.roof = 'done';
      if (L.beacons[0].on) m.flags.ev.arcade = 'clear';
      if (L.beacons[2].on) m.flags.ev.rain = 'clear';
      if (L.loaded >= 3) { m.flags.done = true; m.go('c10_toPlaza'); }
    },
    update(m, g) {
      const L = g.lostsave, ev = m.flags.ev, pl = g.player.pos;
      if (!L.inside || g.director.active || m.flags.done) return;
      const near = (i, r) => L.beaconPos(i).distanceTo(new THREE.Vector3(pl.x, L.beaconPos(i).y, pl.z)) < r;
      // the arcade: Attract Ghosts climb out of the cabinets
      if (!ev.arcade && !L.beacons[0].on && near(0, 15)) {
        ev.arcade = 'fight';
        wave(g, ['attractGhost', 'attractGhost', 'attractGhost'], L.beaconPos(0), 3, 9);
        g.talk(LINES10.arcade);
        g.ui.hint(LINES10.ghostTip, 11);
      }
      if (ev.arcade === 'fight' && foesLeft(g) === 0) { ev.arcade = 'clear'; g.popup('Arcade clear — light the beacon (G)', 'perfect'); }
      // the rooftop: two players
      const pd = Math.hypot(pl.x - (LS.x + LS_PADS[0][0]), pl.z - (LS.z + LS_PADS[0][1]));
      if (!ev.roof && !L.stairsLoaded && (pd < 12 || near(1, 14))) {
        ev.roof = 'pads';
        g.talk(LINES10.roof);
        g.ui.hint(g.companion?.enabled && g.unlocks.switch ? LINES10.padTip : LINES10.padNoSwitch, 12);
      }
      if (ev.roof === 'pads' && L.stairsLoaded) { ev.roof = 'done'; g.talk(LINES10.roofDone); g.unlock('two_player'); }
      // Rain Street: Erasers, in two waves
      if (!ev.rain && !L.beacons[2].on && near(2, 17)) {
        ev.rain = 'fight';
        wave(g, ['eraser', 'eraser', 'attractGhost'], L.beaconPos(2), 4, 10);
        g.talk(LINES10.rain);
        g.ui.hint(LINES10.eraserTip, 12);
      }
      if (ev.rain === 'fight' && foesLeft(g) === 0) { ev.rain = 'fight2'; wave(g, ['eraser', 'eraser', 'eraser'], L.beaconPos(2), 6, 12); g.popup('More Erasers!', 'warn'); }
      if (ev.rain === 'fight2' && foesLeft(g) === 0) { ev.rain = 'clear'; g.popup('Rain Street clear — light the beacon (G)', 'perfect'); }
      // a beacon was lit
      if (L.loaded > m.flags.lit) {
        m.flags.lit = L.loaded;
        const i = [0, 1, 2].find((k) => L.beacons[k].on && !m.flags['b' + k]);
        if (i != null) {
          m.flags['b' + i] = true;
          g.popup(LINES10.beaconLit.replace('{n}', L.loaded).replace('{name}', NAMES[i]), 'perfect');
          if (i === 0) g.talk(LINES10.arcadeDone);
          if (i === 2) g.talk(LINES10.rainDone);
        }
        if (L.loaded >= 3) {
          m.flags.done = true;
          m.step = 'c10_loaded';
          g.unlock('beacons');
          g.director.run(Seq10.loaded(g), { onEnd: () => { m.go('c10_toPlaza'); g.autosave('The Lost Save — loaded'); } });
          return;
        }
        g.autosave(`Save beacon ${L.loaded}/3`);
      }
      const st = L.beacons.map((b, k) => `${['Arcade', 'Rooftop', 'Rain Street'][k]} ${b.on ? '✓' : k === 1 && !L.stairsLoaded ? '(2P pads)' : '—'}`).join(' · ');
      m.obj('Load the town — light the save beacons', `LOADING ${L.loadPct}% · ${st}`);
    },
    respawn(m, g) {
      clearEncounter(g);
      const ev = m.flags.ev || {};
      if (ev.arcade === 'fight') ev.arcade = null;
      if (ev.rain === 'fight' || ev.rain === 'fight2') ev.rain = null;
      g.lostsave.releaseHold();
    },
  },
  c10_loaded: { obj: '…', cp: cp(0, -40, Math.PI) },

  c10_toPlaza: {
    obj: 'Cross the bridge',
    sub: 'North, past where the wall was — to the plaza at the end of the save',
    loc: 'The Lost Save — The Bridge',
    cp: cp(0, -46, Math.PI),
    wp: (g) => (g.lostsave.inside ? W(0, F0 + 3, AZ) : toGate()),
    enter(m, g, opts) {
      ensureZone(g);
      const L = g.lostsave;
      for (let i = 0; i < 3; i++) L.loadBeacon(i, true);
      L.setStairs(true, true);
      L.openBridge();
      L.beaconsOpen = true;
      L.canLoad = null;
      L.locked = false;
      L.breakArena(0);
      if (!opts.resumed) g.ui.hint(LINES10.bridgeTip, 8);
    },
    update(m, g) {
      const L = g.lostsave, pl = g.player.pos;
      if (!L.inside || g.director.active || m.flags.go || g.inCombat) return;
      if (Math.hypot(pl.x - LS.x, pl.z - (LS.z + AZ)) > 22) return;
      m.flags.go = true;
      clearEncounter(g);
      m.step = 'c10_bossIntro';
      g.director.run(Seq10.bossIntro(g), { onEnd: () => { m.go('c10_boss'); g.beginBossFight(); } });
    },
    respawn(m, g) { clearEncounter(g); },
  },
  c10_bossIntro: { obj: '…', cp: cp(0, AZ + 14, Math.PI) },

  c10_boss: {
    obj: 'Defeat the Forgotten Player',
    loc: 'The Lost Save — The Last Day',
    cp: cp(0, AZ + 14, Math.PI),
    enter(m, g) { g.ui.hint(LINES10.bossTip, 13); },
    update(m, g) {
      const b = g.boss;
      if (!b || b.kind !== 'player2') return;
      let sub;
      if (b.channel) sub = `NOBODY CAME — land hits to break it (${b.channel.hits}/${b.channel.need}) · keep away from the edge`;
      else if (b.save) sub = `SAVE STATE — break the crystal! (${Math.max(0, Math.ceil(b.save.dur - b.save.t))}s)`;
      else if (b.memories.length) sub = 'A MEMORY is on the plaza — pick it up to remember';
      else if (b.phase === 1) sub = 'Phase I — Player Two · dodge the pink FORGET pulse';
      else sub = b.phase === 2 ? 'Phase II — Every Deleted World · break SAVE STATES' : 'Phase III — The Last Day · stay off the edge';
      m.obj('Defeat the Forgotten Player', sub);
    },
  },
  c10_choice: { obj: 'Decide what happens to the fragments', loc: 'The Lost Save — The Last Day', cp: cp(0, AZ + 14, Math.PI) },

  complete: {
    obj: 'Chapter 10 complete — explore',
    sub: 'The pixel door at the landing leads home · Lost Tokens and the high score are still out there',
    loc: 'The Lost Save',
    cp: cp(4, 78, Math.PI),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true, convergence: true, omnigod: true, lostsave: true });
      const L = g.lostsave;
      L.locked = false;
      L.restoreAll();
      if (L.inside) g.col.extraBound = L.zoneBound();
    },
  },
};
