import * as THREE from 'three';
import { LINES12, BONDS12, BONDS_NEEDED } from '../data/story12.js';
import { Seq12 } from './cinematics12.js';
import { GATE_CITY_ZP, ZP_RIFTS } from '../world/zeropoint.js';
import { spawnZero, RiftHeart } from '../entities/zero-enemies.js';
import { spawnChampion } from '../entities/war-enemies.js';

const toGate = () => GATE_CITY_ZP.clone().setY(3);
const foesOf = (g, i) => g.actors.filter((a) => a.team === 'enemy' && a.alive && a.riftIdx === i && !a.isHeart).length;
function clearEncounter(g) { for (const a of g.actors) if (a.team === 'enemy' && a.alive && !a.isBoss && !a.isBossPart) { a.alive = false; a.removeMe = true; } }
function ensureZone(g) { g.unlocks.zeropoint = true; if (!g.zeropoint.inside) g.zeropoint.setZone('zeropoint'); }
const zpCp = (name, yaw = Math.PI) => (g) => { const p = g.zeropoint.spot(name); return [p.x, p.y, p.z, yaw]; };

/** Choices as the story (or, in free roam, the profile) has them. */
export function choices12(g) { return g.mode === 'story' ? g.choices || {} : g.profile?.data.choices || {}; }
/** Which bonds hold (Chapter 12's decision reads these). */
export function bonds12(g, c = choices12(g)) { return BONDS12.map((b) => ({ ...b, held: !!b.test(c, g) })); }
export function bondCount(g, c) { return bonds12(g, c).filter((b) => b.held).length; }
/** Friends who can come through the closed rifts (their earlier choice allows it). */
export function friendsOf(c, closed = null) {
  return ZP_RIFTS.filter((r) => (closed ? closed.includes(r.i) : true) && r.need(c || {})).map((r) => r.champion);
}
export function wrenCampLines(P) { return LINES12.wrenCamp[P.choices?.ch12] || LINES12.wrenCamp.none; }

/** Phase IV: every friend Colton earned through a closed rift fights beside him; Wren holds the save. */
export function ensureFriends12(g) {
  const Z = g.zeropoint, c = choices12(g);
  const closed = Z.rifts.filter((r) => r.closed).map((r) => r.i);
  const have = new Set(g.actors.filter((a) => a.isAlly && a.alive).map((a) => a.champ));
  const pl = g.player;
  friendsOf(c, closed).forEach((id, k) => {
    if (have.has(id)) return;
    const a = Math.PI * 0.6 + (k / 6) * Math.PI * 0.8;
    spawnChampion(g, id, pl.pos.clone().add(new THREE.Vector3(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2)));
  });
  g._wrenHolds = c.ch10 === 'promise';
}

/** A rift fight: what comes through (its world's natives, plus something from ZERO) and the heart holding it open. */
function startRift(g, i) {
  const Z = g.zeropoint, r = Z.rifts[i], pl = g.player;
  if (r.heart?.alive) return;
  const list = [...r.natives, i % 2 ? 'singularity' : 'collapsed'];
  if (pl.level >= 37 || Z.riftsClosed >= 3) list.push(i % 2 ? 'collapsed' : 'singularity');
  for (const t of list) {
    const p = Z.spotOn(i, pl.pos, 3, 8);
    const e = ['singularity', 'collapsed'].includes(t) ? spawnZero(g, t, p, { encounter: true }) : g.spawnEnemy(t, p, { fromRift: true, encounter: true });
    e.riftIdx = i; e.aggro = 40;
  }
  const hp = Z.heartPos(i);
  const h = new RiftHeart(g, hp, { idx: i, color: r.color, hp: g.mode === 'sandbox' ? 400 : 520 });
  h.pos.y = g.col.groundHeight(hp.x, hp.z, hp.y + 2, 0.4);
  g.actors.push(h);
  g.refreshActorList?.();
  r.heart = h;
  g.popup(`THE RIFT TO ${r.world.toUpperCase()} SPILLS OVER`, 'warn');
  g.audio.play('glitch', { pitch: 0.6, vol: 0.7 });
}
function clearRifts(g) {
  const Z = g.zeropoint;
  for (const r of Z.rifts) if (r.heart && !r.closed) { r.heart.alive = false; r.heart.removeMe = true; r.heart = null; }
  clearEncounter(g);
}

/**
 * Chapter 12 — "The Final Decision". Every triangle over Battle City goes
 * dark; a white door opens on the far north-west road; at the Zero Point six
 * rifts pour the worlds Colton saved into ZERO. Close the rifts (three wake
 * the Core), fight the Collapse through four universes, then decide.
 */
export const CH12_RESUME = {
  c12_open: 'c12_gate', c12_arrive: 'c12_rifts', c12_bossIntro: 'c12_core', c12_boss: 'c12_core', c12_decision: 'c12_core',
};

export const CH12_STEPS = {
  c12_open: {
    obj: '…',
    loc: 'Battle City — The Plaza',
    cp: [-40, 0, -20, Math.PI * 1.75],
    enter(m, g) { g.director.run(Seq12.open(g), { onEnd: () => m.go('c12_gate') }); },
  },

  c12_gate: {
    obj: 'Go through the white door',
    sub: 'On the far north-west road — walk up to it and press G',
    loc: 'Battle City — The North-West Road',
    cp: [-40, 0, -20, Math.PI * 1.75],
    wp: (g) => (g.zeropoint.inside ? null : toGate()),
    enter(m, g, opts) {
      g.unlocks.zeropoint = true;
      if (!opts.resumed) g.ui.hint(LINES12.gateTip, 9);
    },
    update(m, g) {
      if (!g.zeropoint.inside || g.director.active || m.flags.go) return;
      m.flags.go = true;
      m.step = 'c12_arrive';
      g.director.run(Seq12.arrive(g), { onEnd: () => { m.go('c12_rifts'); g.ui.hint(LINES12.arriveTip, 15); g.autosave('The Zero Point'); } });
    },
  },
  c12_arrive: { obj: '…', cp: zpCp('landing') },

  c12_rifts: {
    obj: 'Close the rifts',
    loc: 'The Zero Point',
    cp: (g) => zpCp(g.zeropoint.riftsClosed ? 'heroes' : 'landing')(g),
    wp: (g) => {
      const Z = g.zeropoint;
      if (!Z.inside) return toGate();
      const fight = Z.rifts.find((r) => r.heart?.alive);
      if (fight) return Z.heartPos(fight.i).setY(Z.floorY + 3);
      if (Z.coreAwake && Z.riftsClosed >= 6) return Z.spot('core').setY(Z.floorY + 3);
      const pl = g.player;
      const open = Z.rifts.filter((r) => !r.closed).sort((a, b) => Z.riftFront(a.i).distanceTo(pl.pos) - Z.riftFront(b.i).distanceTo(pl.pos));
      return open.length ? Z.riftFront(open[0].i).setY(Z.floorY + 3) : null;
    },
    enter(m, g) {
      ensureZone(g);
      const Z = g.zeropoint;
      Z.locked = false; Z.wrenOn = true; Z.campOn = true;
      m.flags.seen = Z.riftsClosed;
      for (const r of Z.rifts) r.told = r.closed;
      if (Z.riftsClosed >= 3) Z.wakeCore();
    },
    update(m, g, dt) {
      const Z = g.zeropoint, pl = g.player;
      if (!Z.inside || g.director.active) return;
      // a rift closed: who comes through?
      if (Z.riftsClosed > m.flags.seen) {
        m.flags.seen = Z.riftsClosed;
        const i = Z.rifts.find((r) => r.closed && !r.told)?.i ?? 0;
        Z.rifts[i].told = true;
        if (Z.riftsClosed === 1) g.unlock('rift_first');
        if (Z.riftsClosed >= 6) g.unlock('rifts_all');
        const wake = Z.riftsClosed >= 3 && !Z.coreAwake;
        g.director.run(Seq12.rift(g, i, { wake, all: Z.riftsClosed >= 6 }), { onEnd: () => { if (wake) Z.wakeCore(); g.autosave(`Rift closed (${Z.riftsClosed}/6)`); } });
        return;
      }
      // step onto an island with an open rift: it spills over
      const i = Z.islandAt(pl.pos);
      if (i >= 0 && !Z.rifts[i].closed && !Z.rifts[i].heart?.alive) startRift(g, i);
      const fight = Z.rifts.find((r) => r.heart?.alive);
      // the Core
      if (Z.coreAwake && !fight && Z.atCentre(pl.pos) && !g.inCombat && !m.flags.go) {
        m.flags.go = true;
        clearEncounter(g);
        m.go('c12_core');
        return;
      }
      let sub;
      if (fight) sub = foesOf(g, fight.i) ? `${fight.world.replace(/^the /, 'The ')}: beat what came through (${foesOf(g, fight.i)} left) — the Rift Heart is shielded` : 'Break the Rift Heart!';
      else if (Z.coreAwake) sub = Z.riftsClosed >= 6 ? 'Every rift is closed · step into the light on the Core' : `Step into the light on the Core — or close more rifts first (${Z.riftsClosed}/6) · more rifts, more friends at the end`;
      else sub = `Cross to a rift island and close its rift · ${Z.riftsClosed}/6 closed · three wake the Core`;
      m.obj(Z.coreAwake ? 'Close the rifts — or step into the Core' : 'Close the rifts', sub);
    },
    respawn(m, g) { clearRifts(g); },
  },

  c12_core: {
    obj: 'Step into the light on the Core',
    sub: 'In the middle of the round white floor',
    loc: 'The Zero Point — The Core',
    cp: zpCp('heroes'),
    wp: (g) => (g.zeropoint.inside ? g.zeropoint.spot('core').setY(g.zeropoint.floorY + 3) : toGate()),
    enter(m, g) {
      ensureZone(g);
      const Z = g.zeropoint;
      Z.wakeCore(); Z.wrenOn = true; Z.campOn = true; Z.locked = false;
      clearRifts(g);
    },
    update(m, g) {
      const Z = g.zeropoint, pl = g.player;
      if (!Z.inside || g.director.active || m.flags.go || g.inCombat) return;
      if (!Z.atCentre(pl.pos) && !m.flags.auto) return;
      m.flags.go = true;
      m.step = 'c12_bossIntro';
      g.director.run(Seq12.bossIntro(g), { onEnd: () => { m.go('c12_boss'); g.beginBossFight(); } });
    },
    respawn(m, g) { clearEncounter(g); },
  },
  c12_bossIntro: { obj: '…', cp: zpCp('heroes') },

  c12_boss: {
    obj: 'Defeat the Collapse',
    loc: 'The Zero Point — The Core',
    // the checkpoint follows the fight from universe to universe
    cp: (g) => { const S = g.collapseStage(g.boss?.kind === 'collapse' ? g.boss.phase : 1); return [S.heroes.x, S.heroes.y, S.heroes.z, S.yaw]; },
    enter(m, g) { g.ui.hint(LINES12.bossTip, 14); },
    update(m, g) {
      const b = g.boss;
      if (!b || b.kind !== 'collapse') return;
      const where = ['the Zero Point', 'Battle City', 'the Gaming Afterlife', 'the Convergence'][b.phase - 1];
      m.loc = ['The Zero Point — The Core', 'Battle City — The Plaza', 'The Gaming Afterlife — The Throne', 'The Convergence — The Collision Point'][b.phase - 1];
      let sub;
      if (b.channel) sub = `THE PULL — land hits to break it (${b.channel.hits}/${b.channel.need}) · run outward`;
      else if (b.move?.name === 'gameover') sub = 'GAME OVER — get onto a white triangle!';
      else if (b.count) sub = `ZERO IN ${Math.max(0, Math.ceil(b.count.t))} — break the world orbs (${b.orbsUp()} left)`;
      else if (b.exposedT > 0) sub = 'EXPOSED — hit it with everything!';
      else if (b.phase === 1) sub = 'Phase I — Zero · dodge the shard rain · break THE PULL';
      else if (b.phase === 2) sub = 'Phase II — Battle City Falls · keep out of the falling worlds';
      else if (b.phase === 3) sub = 'Phase III — Game Over · when it counts, stand on a white triangle';
      else sub = `Phase IV — Every World at Once · ${g.actors.filter((a) => a.isAlly && a.alive).length ? 'your friends are here' : 'just the two of you'}`;
      if (b.adapted) sub += ` · it has ADAPTED to ${b.adapted === 'base' ? 'Base Form' : b.adapted} — switch forms`;
      m.obj(`Defeat the Collapse — ${where}`, sub);
    },
  },
  c12_decision: { obj: 'Decide what happens to the multiverse', loc: 'The Convergence — The Collision Point', cp: (g) => { const S = g.collapseStage(4); return [S.heroes.x, S.heroes.y, S.heroes.z, S.yaw]; } },

  complete: {
    obj: 'The story is complete — explore',
    sub: 'The fire is lit on the Landing · Keepsakes are still out there · the white door leads home',
    loc: 'The Zero Point',
    cp: zpCp('camp'),
    enter(m, g) {
      g.freeRoamEncounters = true; g.encounterT = 40; g.atmo.cycle = true;
      Object.assign(g.unlocks, { lab: true, workshop: true, switch: true, atomic: true, maxpower: true, fractured: true, forgotten: true, temple: true, spored: true, shorts: true, afterlife: true, afterlifeForm: true, convergence: true, omnigod: true, lostsave: true, ascent: true, forgottenGod: true, zeropoint: true });
      const Z = g.zeropoint;
      Z.locked = false;
      Z.restoreAll(friendsOf(g.choices || {}, Z.rifts.filter((r) => r.closed).map((r) => r.i)));
      Z.onWren = () => g.talk(LINES12.wrenCamp[g.choices?.ch12] || LINES12.wrenCamp.none);
      if (Z.inside) g.col.extraBound = Z.zoneBound();
    },
  },
};

/** The decision. TOGETHER needs enough bonds (the earlier choices and the rifts closed). */
export function openChoice12(g, boss) {
  const n = bondCount(g), held = bonds12(g).filter((b) => b.held).map((b) => b.name);
  g.switchLocked = 'Not now';
  g.player.locked = true;
  const short = BONDS_NEEDED - n;
  g.app.menus.choiceModal({
    title: 'The Final Decision',
    text: `Every fragment of the Zero Point is in Colton's hands. Whatever he decides is the ending of this story. Bonds: ${n}/${BONDS12.length}${held.length ? ` (${held.join(', ')})` : ''}.`,
    options: [
      { id: 'restore', label: 'Restore the multiverse', desc: 'Put the Zero Point back together. Every world goes back to the way it was before it broke, each in its own place.' },
      { id: 'recreate', label: 'Recreate the multiverse', desc: 'Use the fragments to draw every world again, fresh, with nothing underneath to fall into. Some things come out different.' },
      { id: 'together', label: 'Hold it up together', desc: 'Share the Zero Point out — one fragment to every world — so nobody holds it alone.', locked: short > 0 ? `Needs ${BONDS_NEEDED} bonds — you have ${n}. Bonds come from earlier choices and from closing all six rifts.` : null },
    ],
  }, (id) => {
    g.player.locked = false;
    g.switchLocked = null;
    g.choices.ch12 = id;
    const P = g.profile.data;
    P.choices = { ...(P.choices || {}), ch12: id };
    P.endingsSeen = [...new Set([...(P.endingsSeen || []), id])];
    P.bondsBest = Math.max(P.bondsBest || 0, n);
    g.profile.save();
    g.unlock('end_' + id);
    if (P.endingsSeen.length >= 3) g.unlock('all_endings');
    if (n >= BONDS12.length) g.unlock('all_bonds');
    g.director.run(Seq12.ending(g, boss, id), { skippable: true });
  });
}
