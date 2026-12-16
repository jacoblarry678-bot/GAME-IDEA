import * as THREE from 'three';
import { LINES2 } from '../data/story2.js';
import { Seq2 } from './cinematics2.js';
import { ELEVATOR_TOP, LAB } from '../world/lab.js';
import { rand, lerp } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const near = (g, x, z, r) => Math.hypot(g.player.pos.x - x, g.player.pos.z - z) < r;
const PARK = V(72, 0, -72);

/**
 * Chapter 2 — "Return to Battle City". Alternate-timeline Echoes of Zander,
 * Gabe and Mason appear across the city; Bryar's underground workshop; the
 * second Zero Point fragment (Atomic Zero); Darth Raylee; and a choice that is
 * saved for later chapters. Same step format as Chapter 1 (see mission.js).
 */
export const CH2_RESUME = {
  c2_open: 'c2_switch', c2_zanderIntro: 'c2_toSite', c2_zander: 'c2_toSite', c2_bryar: 'c2_elevator',
  c2_scanner: 'c2_toTower', c2_gabeIntro: 'c2_toTower', c2_gabe: 'c2_toTower', c2_fragment: 'c2_climb',
  c2_masonIntro: 'c2_toPark', c2_mason: 'c2_toPark', c2_rayleeIntro: 'c2_toPark', c2_boss: 'c2_toPark', c2_choice: 'c2_toPark',
};

function echoFight(kind, lines, next, cp, loc) {
  return {
    obj: `Defeat ${kind === 'zander' ? 'Echo Zander' : kind === 'gabe' ? 'Echo Gabe' : 'Echo Mason'}`,
    loc, cp,
    enter(m, g) {
      const e = g.elite;
      if (e) g.ui.hint(e.T.tip, 9);
    },
    update(m, g) {
      const e = g.elite;
      if (!e) return;
      m.obj(`Defeat ${e.name}`, e.alive ? `${Math.ceil((e.hp / e.maxHp) * 100)}% — ${kind === 'mason' ? 'heavy attacks or Atomic Zero break his guard' : kind === 'gabe' ? 'parry his combo to stun him' : 'dodge the haymaker, then punish'}` : '');
    },
    on: {
      echoDown(m, g) {
        g.talk(lines, () => { next(m, g); });
      },
    },
    respawn(m, g) {
      const e = g.elite;
      if (e?.alive) { e.hp = e.maxHp; e.move = null; e.setState('idle'); }
    },
  };
}

export const CH2_STEPS = {
  c2_open: {
    obj: '…',
    loc: 'Battle City — Main Street',
    cp: [10, 0, 97, Math.PI],
    enter(m, g) { g.director.run(Seq2.open(g), { onEnd: () => m.go('c2_switch') }); },
  },

  c2_switch: {
    obj: 'Switch to Isaiah',
    sub: 'Press C (or the gamepad\'s D-pad right)',
    loc: 'Battle City — Main Street',
    cp: [10, 0, 97, Math.PI],
    enter(m, g) {
      g.unlocks.switch = true;
      g.ui.hint(LINES2.switchTip, 8);
      if (g.party.active === 'isaiah') m.go('c2_street');
    },
    update(m, g) {
      if (g.party.active === 'isaiah') { g.talk(LINES2.switched); m.go('c2_street'); }
    },
  },

  c2_street: {
    obj: 'Clear the shades on Main Street',
    loc: 'Battle City — Main Street',
    cp: [10, 0, 97, Math.PI],
    wp: () => V(14, 1, 84),
    enter(m, g) {
      g.ui.hint(LINES2.isaiahKit, 9);
      m.spawnGroup(['glitchling', 'glitchling', 'glitchling', 'sentry'], V(14, 0, 84), 7);
      m.spawned = true;
    },
    update(m, g) {
      const left = g.enemiesAlive();
      m.obj('Clear the shades on Main Street', `${left} left`);
      if (left === 0 && m.t > 1 && !m.flags.done) {
        m.flags.done = true;
        g.talk(LINES2.streetClear, () => { m.go('c2_toSite'); g.autosave('Main Street'); });
      }
    },
    respawn(m, g) { if (g.enemiesAlive() === 0 && !m.flags.done) m.spawnGroup(['glitchling', 'glitchling', 'sentry'], V(14, 0, 84), 7); },
  },

  c2_toSite: {
    obj: 'Follow the noise to the construction site',
    sub: 'West along the avenue',
    loc: 'Battle City — Construction Site',
    cp: [-30, 0, 96, -Math.PI / 2],
    wp: () => V(-48, 1, 62),
    update(m, g) {
      if (near(g, -48, 62, 22) && !g.inCombat && !g.director.active) {
        m.step = 'c2_zanderIntro';
        const e = g.spawnEcho('zander', V(-48, 0, 70));
        g.director.run(Seq2.echoIntro(g, e, LINES2.zanderIntro), { onEnd: () => { m.go('c2_zander'); g.beginEliteFight(e); } });
      }
    },
  },
  c2_zanderIntro: { obj: '…', cp: [-48, 0, 50, 0] },
  c2_zander: echoFight('zander', LINES2.zanderDown, (m, g) => { g.unlocks.lab = true; m.go('c2_elevator'); g.autosave('Echo Zander'); }, [-48, 0, 50, 0], 'Battle City — Construction Site'),

  c2_elevator: {
    obj: 'Take the freight elevator under the construction site',
    sub: 'Walk onto the platform and press G',
    loc: 'Battle City — Construction Site',
    cp: [-58, 0, 66, Math.PI * 0.75],
    wp: (g) => (g.lab.inside ? null : ELEVATOR_TOP.clone().setY(1)),
    enter(m, g) { g.unlocks.lab = true; },
    update(m, g) {
      if (g.lab.inside && !g.director.active) {
        m.step = 'c2_bryar';
        g.director.run(Seq2.bryarMeet(g), { onEnd: () => m.go('c2_power') });
      }
    },
  },
  c2_bryar: { obj: '…', cp: [LAB.x, 0, LAB.z + 10, Math.PI] },

  c2_power: {
    obj: 'Restore power to the Zero Point scanner',
    loc: 'Underground Facility',
    cp: [LAB.x, 0, LAB.z + 10, Math.PI],
    enter(m, g, opts) {
      if (!g.lab.inside) g.lab.setZone('lab', { move: true });
      g.lab.switchesActive = true; g.lab.locked = true;
      g.unlocks.workshop = true;
      if (!opts.resumed) g.ui.hint(LINES2.workshopTip, 9);
      m.flags.n = g.lab.poweredCount;
    },
    update(m, g) {
      const n = g.lab.poweredCount;
      const left = g.enemiesAlive();
      m.obj('Restore power to the Zero Point scanner', `${n}/3 switches${left ? ` — ${left} shades in the lab` : ''} · optional: upgrades at Bryar's bench (G)`);
      if (n >= 3 && left === 0 && !m.flags.done && !g.director.active) {
        m.flags.done = true;
        m.step = 'c2_scanner';
        g.lab.switchesActive = false;
        g.director.run(Seq2.scanner(g), { onEnd: () => { m.go('c2_toTower'); g.autosave('Scanner online'); } });
      }
    },
    on: {
      labSwitch(m, g) {
        const n = g.lab.poweredCount;
        if (n === 1) g.talk([LINES2.switchLeak]);
        const spots = [V(LAB.x + 6, 0, LAB.z + 2), V(LAB.x - 6, 0, LAB.z - 2), V(LAB.x, 0, LAB.z + 6)];
        const list = n === 3 ? ['glitchling', 'glitchling', 'brute'] : ['glitchling', 'glitchling', 'glitchling'];
        list.forEach((t, i) => g.spawnEnemy(t, spots[i % 3].clone().add(V(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))), { fromRift: true }));
      },
    },
  },
  c2_scanner: { obj: '…', cp: [LAB.x, 0, LAB.z + 10, Math.PI] },

  c2_toTower: {
    obj: 'Head for Battle City Tower',
    sub: 'Ride the elevator up, then go north-west',
    loc: 'Battle City — North-West',
    cp: [-58, 0, 66, Math.PI * 0.75],
    wp: (g) => (g.lab.inside ? V(LAB.x, 1, LAB.z + 14.5) : V(-72, 1, -48)),
    enter(m, g) { g.lab.locked = false; g.lab.setPowered(true); },
    update(m, g) {
      if (g.lab.inside) { m.flags.out = 0; return; }
      m.flags.out = (m.flags.out || 0) + 1 / 60;
      const close = Math.hypot(g.player.pos.x + 72, g.player.pos.z + 72) < 70;
      if ((close || m.t > 45) && !g.inCombat && !g.director.active && !m.flags.ambush) {
        m.flags.ambush = true;
        m.step = 'c2_gabeIntro';
        const pl = g.player;
        const to = V(-72 - pl.pos.x, 0, -72 - pl.pos.z).normalize();
        const spot = g.findStreetSpot(pl.pos.clone().addScaledVector(to, 12), 2, 8);
        const e = g.spawnEcho('gabe', spot);
        g.fx.ring(spot.clone().setY(0.2), 0x2aff7a, 0.5, 4, 0.5);
        g.director.run(Seq2.echoIntro(g, e, LINES2.gabeIntro), { onEnd: () => { m.go('c2_gabe'); g.beginEliteFight(e); } });
      }
    },
  },
  c2_gabeIntro: { obj: '…', cp: [-48, 0, -20, Math.PI] },
  c2_gabe: echoFight('gabe', LINES2.gabeDown, (m, g) => { m.go('c2_climb'); g.autosave('Echo Gabe'); }, [-48, 0, -20, Math.PI], 'Battle City — North-West'),

  c2_climb: {
    obj: 'Reach the roof of Battle City Tower',
    sub: 'Portals and Blink get you up there — Colton only',
    loc: 'Battle City Tower',
    cp: [-48, 0, -60, -Math.PI / 2],
    wp: (g) => { const r = g.city.roofOf('tower'); return r ? r.clone().add(V(3, 1, 3)) : V(-72, 70, -72); },
    enter(m, g) {
      const r = g.city.roofOf('tower');
      const p = r ? r.clone().add(V(3, 0, 3)) : V(-69, 0, -69);
      if (r) p.y = g.col.groundHeight(p.x, p.z, r.y + 2, 0.4, 300);
      g.secrets.placeFragment(p);
      g.ui.hint(LINES2.climbTip, 9);
    },
    on: {
      fragment(m, g) {
        m.step = 'c2_fragment';
        g.director.run(Seq2.fragment(g), { onEnd: () => { m.go('c2_toPark'); g.ui.hint(LINES2.atomicTip, 10); g.autosave('Second fragment'); } });
      },
    },
  },
  c2_fragment: { obj: '…', cp: [-48, 0, -60, -Math.PI / 2] },

  c2_toPark: {
    obj: 'Get to the park',
    sub: 'Something came through over the trees',
    loc: 'Battle City — Park',
    cp: [48, 0, -40, Math.PI / 2],
    wp: () => V(72, 1, -46),
    enter(m, g) {
      g.unlocks.atomic = true;
      const t0 = g.atmo.time;
      if (t0 < 0.84 && t0 > 0.3) g.tween(6, (k) => g.atmo.setTime(lerp(t0, 0.86, k)));
    },
    update(m, g) {
      if (near(g, 72, -46, 20) && !g.inCombat && !g.director.active && !g.lab.inside) {
        m.step = 'c2_masonIntro';
        const e = g.spawnEcho('mason', V(72, 0, -54));
        e.yaw = 0;
        g.director.run(Seq2.echoIntro(g, e, LINES2.masonIntro), { onEnd: () => { m.go('c2_mason'); g.beginEliteFight(e); } });
      }
    },
  },
  c2_masonIntro: { obj: '…', cp: [72, 0, -38, Math.PI] },
  c2_mason: echoFight('mason', LINES2.masonDown, (m, g) => {
    m.step = 'c2_rayleeIntro';
    g.spawnRaylee(V(72, 0, -64));
    g.director.run(Seq2.rayleeIntro(g), { onEnd: () => { m.go('c2_boss'); g.beginBossFight(); } });
  }, [72, 0, -38, Math.PI], 'Battle City — Park'),
  c2_rayleeIntro: { obj: '…', cp: [72, 0, -46, Math.PI] },

  c2_boss: {
    obj: 'Defeat Darth Raylee',
    loc: 'Battle City — Park',
    cp: [72, 0, -50, Math.PI],
    enter(m, g) {
      g.ui.hint('Darth Raylee: dodge her radiant dashes (Shift), parry her light lances (tap Q as they arrive) to send them back, and step out of the gold rings.', 9);
    },
    update(m, g) {
      const b = g.boss;
      if (!b) return;
      const lit = g.beacons.filter((x) => x.lit).length;
      const sub = b.phase === 1 ? 'Phase I — Light' : b.phase === 2 ? (b.shrouded ? `Phase II — ignite the Light Beacons (${lit}/3)` : 'Phase II — the shroud is down!') : `Phase III — ${b.stance === 'light' ? 'LIGHT stance: use energy attacks' : 'DARK stance: use melee'}`;
      m.obj('Defeat Darth Raylee', sub);
    },
  },
  c2_choice: { obj: 'Decide Raylee\'s fate', loc: 'Battle City — Park', cp: [72, 0, -50, Math.PI] },

  complete: {
    obj: 'Chapter 2 complete — explore Battle City',
    sub: 'Bryar\'s workshop is under the construction site · close Glitch Rifts for shards',
    loc: 'Battle City',
    cp: [72, 0, -40, Math.PI],
    enter(m, g) { g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true; g.unlocks.lab = true; g.unlocks.workshop = true; g.unlocks.switch = true; g.unlocks.atomic = true; },
  },
};

export { PARK };
