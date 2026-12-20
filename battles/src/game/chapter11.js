import { LINES11 } from '../data/story11.js';
import { Seq11 } from './cinematics11.js';
import { GATE_CITY_AS } from '../world/ascent.js';
import { spawnAscent, CapPylon } from '../entities/ascent-enemies.js';

const toGate = () => GATE_CITY_AS.clone().setY(3);
const foesLeft = (g) => g.actors.filter((a) => a.team === 'enemy' && a.alive && a.encounter).length;
function clearEncounter(g) { for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss && !a.isBossPart && !a.isPylon) { a.alive = false; a.removeMe = true; } }
function ensureZone(g) { g.unlocks.ascent = true; if (!g.ascent.inside) g.ascent.setZone('ascent'); }
const asCp = (name, yaw = Math.PI) => (g) => { const p = g.ascent.spot(name); return [p.x, p.y, p.z, yaw]; };

/** The trial waves on each tier (index = tier). They come back while the tier's gate is closed. */
const TRIALS = {
  1: [['glitchling', 'glitchling', 'hollowCrown'], ['glitchling', 'glitchling', 'glitchling', 'sentry']],
  2: [['limiter', 'glitchling', 'glitchling', 'hollowCrown'], ['glitchling', 'glitchling', 'hollowCrown', 'glitchling']],
  3: [['limiter', 'hollowCrown', 'glitchling', 'glitchling'], ['glitchling', 'glitchling', 'glitchling', 'hollowCrown']],
  4: [['limiter', 'limiter', 'hollowCrown', 'glitchling', 'glitchling'], ['glitchling', 'glitchling', 'glitchling', 'hollowCrown', 'glitchling']],
};
const TIER_NAMES = ['the Threshold', 'the Third Level', 'the Sixth Level', 'the Ninth Level', 'the Twelfth Level'];

/** The Cap Pylon on the Ninth Level (story and free roam until broken). */
export function raiseFieldPylon(g) {
  const A = g.ascent;
  if (A.pylon?.alive) return A.pylon;
  const p = A.spot('pylon');
  const py = new CapPylon(g, p, { hp: 700 });
  py.pos.y = g.col.groundHeight(p.x, p.z, p.y + 2, 0.4);
  g.actors.push(py);
  g.refreshActorList?.();
  A.pylon = py;
  return py;
}

/**
 * Chapter 11 — "Beyond Omnipotence". A thirteenth, empty triangle over Battle
 * City; a beam of light on the east road; the Ascent above the sky. Open the
 * four Level Gates (III, VI, IX, XII) as Omnipotent God, climb to the Summit,
 * fight the Limit — and let go of the count to become the Forgotten God.
 */
export const CH11_RESUME = {
  c11_open: 'c11_gate', c11_arrive: 'c11_climb', c11_bossIntro: 'c11_summit', c11_boss: 'c11_summit', c11_choice: 'c11_summit',
};

export const CH11_STEPS = {
  c11_open: {
    obj: '…',
    loc: 'Battle City — The Plaza',
    cp: [60, 0, 40, Math.PI / 2],
    enter(m, g) { g.director.run(Seq11.open(g), { onEnd: () => m.go('c11_gate') }); },
  },

  c11_gate: {
    obj: 'Step into the beam of light',
    sub: 'On the east road — walk into it and press G',
    loc: 'Battle City — The East Road',
    cp: [60, 0, 40, Math.PI / 2],
    wp: (g) => (g.ascent.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.ascent = true;
      if (!opts.resumed) g.ui.hint(LINES11.gateTip, 8);
    },
    update(m, g) {
      if (!g.ascent.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c11_arrive';
      g.director.run(Seq11.arrive(g), { onEnd: () => { m.go('c11_climb'); g.ui.hint(LINES11.arriveTip, 14); g.autosave('The Ascent'); } });
    },
  },
  c11_arrive: { obj: '…', cp: asCp('landing') },

  c11_climb: {
    obj: 'Open the Level Gates',
    loc: 'The Ascent',
    cp: (g) => { const n = g.ascent.gatesOpen; return asCp(n === 0 ? 'landing' : 'tier' + Math.min(4, n + 1))(g); },
    wp: (g) => {
      const A = g.ascent;
      if (!A.inside) return toGate();
      const G = A.gates.find((x) => !x.open);
      if (!G) return null;
      return G.grp.position.clone().setY(G.grp.position.y + 3);
    },
    enter(m, g, opts) {
      ensureZone(g);
      const A = g.ascent;
      A.gatesOn = true; A.campOn = true; A.wrenOn = true; A.locked = false;
      m.flags.waves = {};
      m.flags.seen = m.flags.seen || {};
      m.flags.open = A.gatesOpen;
      if (A.gatesOpen < 3) raiseFieldPylon(g);
      if (A.gatesOpen >= 4) { m.go('c11_summit'); return; }
      if (opts.resumed) g.ui.hint(LINES11.ogTip, 8);
      else setTimeout(() => { if (m.step === 'c11_climb') g.ui.hint(LINES11.ogTip, 10); }, 15000);
    },
    update(m, g, dt) {
      const A = g.ascent, pl = g.player;
      if (!A.inside || g.director.active) return;
      // a gate opened
      if (A.gatesOpen > m.flags.open) {
        const k = A.gatesOpen - 1;
        m.flags.open = A.gatesOpen;
        if (A.gatesOpen >= 4) {
          clearEncounter(g);
          g.director.run(Seq11.gate(g, 3), { onEnd: () => { m.go('c11_summit'); g.ui.hint(LINES11.summitTip, 8); g.autosave('The Twelfth Gate'); } });
          return;
        }
        g.director.run(Seq11.gate(g, k), { onEnd: () => g.autosave(`Level Gate ${['III', 'VI', 'IX'][k]}`) });
        return;
      }
      // the trials on the tier Colton stands on
      const ti = A.tierAt(pl.pos);
      if (ti >= 1 && ti <= 4 && !A.gates[ti - 1].open) {
        if (ti === 3 && !m.flags.seen.field && A.pylon?.alive) { m.flags.seen.field = true; g.talk(LINES11.field); g.ui.hint(LINES11.fieldTip, 11); }
        const W2 = m.flags.waves;
        const left = foesLeft(g);
        if (!left) {
          W2.wait = (W2.wait ?? 1.5) - dt;
          if (W2.wait <= 0) {
            W2.wait = 4;
            const n = (W2[ti] = (W2[ti] || 0) + 1);
            const list = TRIALS[ti][(n - 1) % TRIALS[ti].length];
            for (const t of list) { const e = spawnAscent(g, t, A.spotOn(ti, pl.pos, 6, 14), { encounter: true }); e.aggro = 40; }
            if (n > 1) g.popup(`TRIAL — ${TIER_NAMES[ti]}, wave ${n}`, 'info');
            if (list.includes('limiter') && !m.flags.seen.limiter) { m.flags.seen.limiter = true; g.talk(LINES11.limiter); g.ui.hint(LINES11.limiterTip, 11); }
            else if (list.includes('hollowCrown') && !m.flags.seen.crown) { m.flags.seen.crown = true; g.talk(LINES11.crown); g.ui.hint(LINES11.crownTip, 11); }
          }
        } else W2.wait = 1.5;
      }
      const need = A.gates.find((x) => !x.open);
      const lvl = pl.form === 'omnigod' ? `you: LEVEL ${pl.omniLevel}` : pl.form === 'forgottengod' ? 'you: unmeasured' : 'transform into Omnipotent God';
      m.obj('Open the Level Gates', `Gate ${['III', 'VI', 'IX', 'XII'][need.i]} needs Omnipotent God at Level ${need.need} on ${TIER_NAMES[need.tier]} · ${lvl} · gates ${A.gatesOpen}/4${A.pylon?.alive ? ' · Cap Pylon standing' : ''}`);
    },
    respawn(m, g) { clearEncounter(g); m.flags.waves = {}; },
  },

  c11_summit: {
    obj: 'Climb to the Summit',
    sub: 'Up the last stair, past the Twelfth Gate',
    loc: 'The Ascent — The Twelfth Level',
    cp: asCp('tier4'),
    wp: (g) => (g.ascent.inside ? g.ascent.spot('summit').setY(g.ascent.summitY + 3) : toGate()),
    enter(m, g) {
      ensureZone(g);
      const A = g.ascent;
      A.openGate(3, true);
      A.gatesOn = true; A.campOn = true; A.wrenOn = true; A.locked = false;
      A.setCeiling(30);
    },
    update(m, g) {
      const A = g.ascent, pl = g.player;
      if (!A.inside || g.director.active || m.flags.go || g.inCombat) return;
      if (!A.onSummit(pl.pos)) return;
      m.flags.go = true;
      clearEncounter(g);
      m.step = 'c11_bossIntro';
      g.director.run(Seq11.bossIntro(g), { onEnd: () => { m.go('c11_boss'); g.beginBossFight(); } });
    },
    respawn(m, g) { clearEncounter(g); },
  },
  c11_bossIntro: { obj: '…', cp: asCp('heroes') },

  c11_boss: {
    obj: 'Defeat the Limit',
    loc: 'The Ascent — The Summit',
    cp: asCp('heroes'),
    enter(m, g) { g.ui.hint(LINES11.bossTip, 13); },
    update(m, g) {
      const b = g.boss;
      if (!b || b.kind !== 'limit') return;
      let sub;
      if (b.move?.name === 'remeasure') sub = 'REMEASURE — dodge (Unseen Step) to break the lock-on!';
      else if (b.phase === 1) sub = 'Phase I — The Ceiling · no hit deals more than 60 · dodge the white circles';
      else if (b.phase === 2) sub = b.pylonsUp ? `Phase II — Level Cap · break the Cap Pylons (${b.pylonsUp} left)` : 'Phase II — the cap is broken · transform and hit it hard';
      else sub = `Phase III — Level Thirteen · ERASE it (E) to strip its ceiling${b.ceilingOff > 0 ? ' — CEILING ERASED' : ''} · ${g.player.form === 'forgottengod' ? `fading in ${Math.max(0, Math.ceil(g.player.fadeT))}s` : 'hold T to let go'}`;
      m.obj('Defeat the Limit', sub);
    },
  },
  c11_choice: { obj: 'Decide what happens to the ceiling', loc: 'The Ascent — The Summit', cp: asCp('heroes') },

  complete: {
    obj: 'Chapter 11 complete — explore',
    sub: 'The beam at the Threshold leads home · Halo Fragments are still out there',
    loc: 'The Ascent',
    cp: (g) => { const p = g.ascent.spot('camp'); return [p.x, p.y, p.z, Math.PI]; },
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true, convergence: true, omnigod: true, lostsave: true, ascent: true, forgottenGod: true });
      const A = g.ascent;
      A.locked = false;
      A.restoreAll();
      if (A.inside) g.col.extraBound = A.zoneBound();
    },
  },
};
