import * as THREE from 'three';
import { LINES9 } from '../data/story9.js';
import { Seq9, alliesOf } from './cinematics9.js';
import { CV, GATE_CITY_CV, FRONTS, cvPos as W } from '../world/convergence.js';
import { spawnWar, spawnChampion } from '../entities/war-enemies.js';

const F0 = CV.floor;
const toGate = () => GATE_CITY_CV.clone().setY(2.6);
const cp = (x, z, yaw) => [CV.x + x, F0, CV.z + z, yaw];
const foesLeft = (g) => g.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;
function clearEncounter(g) { for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss && !a.isBossPart) { a.alive = false; a.removeMe = true; } }
function ensureZone(g) { if (!g.convergence.inside) g.convergence.setZone('convergence'); g.unlocks.convergence = true; }

/** The champions earned so far: one per captured front whose choice allows it. */
export function earnedChampions(g) {
  const C = g.convergence;
  return C.fronts.filter((f) => f.state === 'held').map((f) => C.championOf(f.i, g.choices)).filter(Boolean);
}
/** Make sure every earned champion is fighting beside Colton (after a load or a respawn). */
export function ensureChampions(g) {
  const have = new Set(g.actors.filter((a) => a.isAlly && a.alive).map((a) => a.champ));
  const pl = g.player;
  earnedChampions(g).forEach((id, k) => {
    if (have.has(id)) return;
    const a = (k / 6) * Math.PI * 2;
    spawnChampion(g, id, pl.pos.clone().add(new THREE.Vector3(Math.cos(a) * 3, 0, Math.sin(a) * 3)));
  });
}

/**
 * One front's war: its natives (their own faction) and a Variant squad (the
 * 'variant' faction), all fighting each other and Colton, around the anchor.
 */
function startWar(g, i, extra = 0) {
  const C = g.convergence, f = C.front(i), A = f.anchor.pos;
  for (const t of f.natives) spawnWar(g, t, C.spotOn(i, A, 3, 14), { fromRift: true, encounter: true, faction: f.id });
  const squad = ['warVariant', 'warVariant', 'warVariant', 'splicer'];
  if (extra) squad.push('warCaptain');
  for (const t of squad) spawnWar(g, t, C.spotOn(i, A, 6, 16), { fromRift: true, encounter: true, faction: 'variant' });
}
/** Halfway through a capture the Variants counter-attack the ring. */
function counterAttack(g, i) {
  const C = g.convergence, A = C.front(i).anchor.pos;
  const list = C.captured >= 1 ? ['warVariant', 'warVariant', 'splicer', 'warCaptain'] : ['warVariant', 'warVariant', 'splicer'];
  for (const t of list) spawnWar(g, t, C.spotOn(i, A, 10, 20), { fromRift: true, encounter: true, faction: 'variant' });
}
/** A captured front stops fighting: its natives stand down. */
function standDown(g, i) {
  const f = g.convergence.front(i);
  for (const a of g.actors) if (a.alive && a.team === 'enemy' && a.faction === f.id) { a.alive = false; a.removeMe = true; g.fx.burst(a.center, 18, f.color, { speed: 5, size: 0.3, tri: true }); }
}

/** A front is captured: its world stands down, its champion (if earned) joins; the first one wakes Omnipotent God. */
function captureFront(m, g, i, back) {
  const C = g.convergence, f = C.front(i);
  standDown(g, i);
  const champ = C.championOf(i, g.choices);
  m.step = 'c9_capture';
  g.ui.waypoint?.(null);
  const first = !g.unlocks.omnigod;
  g.director.run(Seq9.captured(g, i, champ), { skippable: true, onEnd: () => {
    const after = () => { m.step = back; g.autosave(`${f.name} captured`); };
    if (first) g.director.run(Seq9.ascend(g), { skippable: true, onEnd: () => { g.ui.hint(LINES9.ascendTip, 16); after(); } });
    else after();
  } });
}

/**
 * Chapter 9 — "War of Realities". The worlds Colton has visited are pulled
 * together into the Convergence and go to war. Capture three of the six fronts
 * (any order) to open the Collision Point, where Variant Prime and his Reality
 * Engine wait. Every captured front can add a champion to the alliance, if an
 * earlier choice made them a friend. Same step format as the earlier chapters.
 */
export const CH9_RESUME = {
  c9_open: 'c9_gate', c9_arrive: 'c9_fronts', c9_capture: 'c9_fronts', c9_barrier: 'c9_toCore',
  c9_bossIntro: 'c9_toCore', c9_boss: 'c9_toCore', c9_choice: 'c9_toCore',
};

export const CH9_STEPS = {
  c9_open: {
    obj: '…',
    loc: 'Battle City — The East Road',
    cp: [86, 0, -40, Math.PI * 0.75],
    enter(m, g) { g.director.run(Seq9.open(g), { onEnd: () => m.go('c9_gate') }); },
  },

  c9_gate: {
    obj: 'Step through the convergence gate',
    sub: 'On the east road, south of the signal tower block — walk up to it and press G',
    loc: 'Battle City — The East Road',
    cp: [86, 0, -40, Math.PI * 0.75],
    wp: (g) => (g.convergence.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.convergence = true;
      if (!opts.resumed) g.ui.hint(LINES9.gateTip, 8);
    },
    update(m, g) {
      if (!g.convergence.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c9_arrive';
      g.director.run(Seq9.arrive(g), { onEnd: () => { m.go('c9_fronts'); g.ui.hint(LINES9.frontsTip, 13); g.autosave('The Convergence'); } });
    },
  },
  c9_arrive: { obj: '…', cp: cp(0, 84, Math.PI) },

  c9_fronts: {
    obj: 'Capture three fronts',
    loc: 'The Convergence',
    cp: cp(0, 84, Math.PI),
    wp: (g) => {
      const C = g.convergence;
      if (!C.inside) return toGate();
      const pl = g.player.pos;
      let best = null, bd = 1e9;
      for (const f of C.fronts) {
        if (f.state === 'held') continue;
        const d = f.anchor.pos.distanceTo(pl);
        if (d < bd) { bd = d; best = f.anchor.pos.clone().setY(F0 + 7); }
      }
      return best;
    },
    enter(m, g) {
      ensureZone(g);
      m.flags.wars = m.flags.wars || {};
      m.flags.counter = m.flags.counter || {};
      ensureChampions(g);
      if (g.convergence.captured >= 3) { m.flags.done = true; m.go('c9_toCore'); }
    },
    update(m, g, dt) {
      const C = g.convergence;
      if (!C.inside || g.director.active) return;
      if (C.captured >= 3 && !m.flags.done) { m.flags.done = true; m.step = 'c9_barrier'; g.director.run(Seq9.barrier(g), { skippable: true, onEnd: () => { m.go('c9_toCore'); g.autosave('The barrier is down'); } }); return; }
      const pl = g.player.pos;
      let near = null;
      for (const f of C.fronts) {
        if (f.state === 'held') continue;
        const d = Math.hypot(pl.x - f.anchor.pos.x, pl.z - f.anchor.pos.z);
        if (d < 40 && !m.flags.wars[f.i]) {
          m.flags.wars[f.i] = true;
          startWar(g, f.i, C.captured >= 2 ? 1 : 0);
          g.talk(LINES9.frontWar[f.id]);
          if (!m.flags.warTip) { m.flags.warTip = true; g.ui.hint('Natives (their own world\'s enemies) and War Variants fight EACH OTHER as well as you. Thin them out, then stand in the anchor ring with nobody hostile inside it.', 11); }
        }
        if (d < 30) near = f;
      }
      // capture: every anchor ticks; the ring only fills while a hero is in it and nobody hostile is
      for (const f of C.fronts) {
        if (f.state === 'held') continue;
        const wasContested = f.contested;
        const got = C.tickCapture(f.i, dt);
        if (f.contested && !wasContested && !m.flags['ct' + f.i]) { m.flags['ct' + f.i] = true; g.talk(LINES9.contested); }
        if (f.progress >= 0.5 && !m.flags.counter[f.i] && m.flags.wars[f.i]) { m.flags.counter[f.i] = true; counterAttack(g, f.i); g.talk(LINES9.counter); }
        if (got) return captureFront(m, g, f.i, 'c9_fronts');
      }
      const n = C.captured;
      if (near) {
        const { foes } = C.ringCount(near.i);
        const pct = Math.round(near.progress * 100);
        m.obj(`Capture three fronts (${n}/3)`, `${near.name} — ${near.contested ? 'CONTESTED: clear the ring' : foes ? `${foes} hostile in the ring` : C.inRing(near.i, pl) ? `CAPTURING ${pct}%` : `Stand in the anchor ring (${pct}%)`}`);
      } else m.obj(`Capture three fronts (${n}/3)`, `Fronts held ${n}/6 · champions ${alliesOf(g).length} · the gold arrow points to the nearest anchor`);
    },
    respawn(m, g) {
      clearEncounter(g);
      m.flags.wars = {}; m.flags.counter = {};
      ensureChampions(g);
    },
  },
  c9_capture: { obj: '…', cp: cp(0, 84, Math.PI) },
  c9_barrier: { obj: '…', cp: cp(0, 40, Math.PI) },

  c9_toCore: {
    obj: 'Go to the Collision Point',
    sub: 'The centre of the Convergence — more fronts first means more champions',
    loc: 'The Convergence — The Collision Point',
    cp: cp(0, 30, Math.PI),
    wp: (g) => (g.convergence.inside ? W(0, F0 + 3, 0) : toGate()),
    enter(m, g, opts) {
      ensureZone(g);
      const C = g.convergence;
      C.openCore();
      C.locked = false;
      ensureChampions(g);
      if (!opts.resumed) g.ui.hint(LINES9.coreTip, 10);
      m.flags.wars = m.flags.wars || {};
    },
    update(m, g, dt) {
      const C = g.convergence;
      if (!C.inside || g.director.active || m.flags.go) return;
      // the other fronts can still be captured on the way
      const pl = g.player.pos;
      for (const f of C.fronts) {
        if (f.state === 'held') continue;
        const d = Math.hypot(pl.x - f.anchor.pos.x, pl.z - f.anchor.pos.z);
        if (d < 40 && !m.flags.wars[f.i]) { m.flags.wars[f.i] = true; startWar(g, f.i, 1); g.talk(LINES9.frontWar[f.id]); }
        if (C.tickCapture(f.i, dt)) return captureFront(m, g, f.i, 'c9_toCore');
      }
      m.obj('Go to the Collision Point', `Fronts held ${C.captured}/6 · champions ${alliesOf(g).length} · Total Convergence nodes: ${Math.max(1, 4 - Math.min(3, alliesOf(g).length))}`);
      if (g.inCombat) return;
      if (Math.hypot(pl.x - CV.x, pl.z - CV.z) > 17) return;
      m.flags.go = true;
      clearEncounter(g);
      m.step = 'c9_bossIntro';
      g.director.run(Seq9.prime(g), { onEnd: () => { m.go('c9_boss'); g.beginBossFight(); } });
    },
    respawn(m, g) { clearEncounter(g); m.flags.wars = {}; ensureChampions(g); },
  },
  c9_bossIntro: { obj: '…', cp: cp(0, 14, Math.PI) },

  c9_boss: {
    obj: 'Defeat Variant Prime',
    loc: 'The Convergence — The Collision Point',
    cp: cp(0, 14, Math.PI),
    enter(m, g) { g.ui.hint(LINES9.bossTip, 12); },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      let sub;
      if (b.converge) sub = `TOTAL CONVERGENCE — break the ${b.nodes.filter((n) => n.alive).length} engine node(s)!`;
      else if (b.overheatT > 0) sub = 'ENGINE OVERHEATED — get behind him!';
      else if (b.phase === 1) sub = b.standing ? `Break the War Banners (${b.standing} standing)` : 'Banners down — hit him!';
      else sub = b.phase === 2 ? 'Phase II — dodge the splice, then hit the engine' : `Phase III — the war · allies ${alliesOf(g).length}`;
      m.obj('Defeat Variant Prime', sub);
    },
  },
  c9_choice: { obj: 'Decide what happens to the Reality Engine', loc: 'The Convergence — The Collision Point', cp: cp(0, 14, Math.PI) },

  complete: {
    obj: 'Chapter 9 complete — explore',
    sub: 'The gate at the landing leads home · Reality Shards and a quiet seam are still out there',
    loc: 'The Convergence',
    cp: cp(4, 82, Math.PI),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true, convergence: true, omnigod: true });
      const C = g.convergence;
      C.locked = false;
      C.restoreAll();
      for (const a of g.actors) if (a.isAlly) { a.alive = false; a.removeMe = true; a.rig.root.visible = false; }
      if (C.inside) g.col.extraBound = C.zoneBound();
    },
  },
};

export { FRONTS };
