/**
 * Chapter 10 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ how Chapter 9 ended) → opening (skip) → pixel door → the
 *   Lost Save (LOADING 25%) → the arcade beacon (Attract Ghosts learn a hit
 *   type) → the rooftop (two-player pads: switch, the partner holds a pad) →
 *   Rain Street (Erasers make you forget abilities; killing one gives it back;
 *   the HUD shows FORGOTTEN) → the bridge → the Forgotten Player (FORGET and a
 *   Memory, a remembered strike, a Save State that loads and one that breaks,
 *   a remix, the plaza breaking, NOBODY CAME pulled and broken) → the reveal →
 *   the choice → end card → free roam extras (Wren on the bench, the high
 *   score, a Lost Token) → save/quit/continue → menus → sandbox on the plaza →
 *   free roam (the promise halves forgetting) → the "take them back" branch.
 * Test hooks (debugDamage / debugTeleport / director.skip) only shorten fights
 * and walks; every step transition in the first run goes through the real
 * mission code.
 * Usage: node tools/e2e10.mjs [url] [outDir]
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const url = process.argv[2] || 'http://localhost:4190/';
const out = process.argv[3] || 'shots';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()); });
p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 4).join('\n')));
await p.addInitScript(() => {
  if (sessionStorage.getItem('init')) return;
  sessionStorage.setItem('init', '1');
  localStorage.clear();
  localStorage.setItem('battles.settings.v1', JSON.stringify({ graphics: 'minimal', gameVoice: false, tutorialHints: true }));
});
const S = (n) => p.screenshot({ path: `${out}/${n}.png` });
const ev = (fn, arg) => p.evaluate(fn, arg);
const wait = (ms) => p.waitForTimeout(ms);
const until = (fn, arg, ms = 60000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 100 });
const step = () => ev(() => window.__battles.game.mission?.step);
const skipCine = async (ms = 30000) => {
  await until(() => window.__battles.game.director.active, null, ms);
  await wait(400);
  await p.keyboard.press('Enter');
  await until(() => !window.__battles.game.director.active, null, 15000);
};
// skip every cutscene in a chain until cond() holds (or, without cond, until none is playing)
const skipAll = async (cond = null, ms = 40000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await ev(() => { const d = window.__battles.game.director; return { a: d.active, sk: d.skippable }; });
    if (s.a && s.sk) { await ev(() => window.__battles.game.director.skip()); await wait(350); continue; }
    if (cond ? await ev(cond) : !s.a) return true;
    await wait(250);
  }
  console.log('   skipAll timed out at step', await step());
  return false;
};
const reach = async (id, ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await ev(() => { const g = window.__battles.game; if (!g.director.active) g.flushTalk(); return g.mission?.step; });
    if (s === id) return true;
    await wait(250);
  }
  console.log('   step is', await step(), 'wanted', id);
  return false;
};
const killAll = async () => {
  for (let i = 0; i < 10; i++) {
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isBossPart)) { a.untargetable = false; a.phased = false; a.spawnT = 0; a.iframes = 0; if (a.isTri) a.shatter(); else g.debugDamage(a, 99999); } return g.enemiesAlive(); });
    if (!left) return;
    await wait(400);
  }
};
const press = async (key, ms = 90) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
const music = () => ev(() => { const m = window.__battles.music; return m.pending || m.cur?.id || m.wanted; });
const calm = async () => { for (let i = 0; i < 40 && await ev(() => window.__battles.game.inCombat); i++) { await killAll(); await wait(500); } };
const ach = (k) => ev((k) => !!window.__battles.profile.data.achievements[k], k);
const heal = () => ev(() => { const g = window.__battles.game; g.player.hp = g.player.maxHp; g.player.energy = g.player.maxEnergy; });
const choiceOpen = (ms = 20000) => until(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'), null, ms).catch(() => {});
const modalText = () => ev(() => document.querySelector('.modal:not(#pause) .box')?.textContent || '');
const toItem = (id) => ev((id) => { const g = window.__battles.game, it = g.secrets.items.find((i) => i.id === id); g.debugTeleport(it.pos.x, it.pos.y - 0.6, it.pos.z, Math.PI); return [it.pos.x, it.pos.y, it.pos.z]; }, id);
const boss = () => ev(() => { const b = window.__battles.game.boss; return b ? { kind: b.kind, phase: b.phase, hp: b.hp, max: b.maxHp, alive: b.alive, trans: b.transitioning, state: b.state, mem: b.memories.length, save: !!b.save, chan: !!b.channel, arenaR: b.arenaR } : null; });
const hurtBossTo = async (frac) => {
  for (let i = 0; i < 60; i++) {
    const r = await ev((frac) => { const g = window.__battles.game, b = g.boss; if (!b || !b.alive) return 'gone'; if (g.director.active || b.transitioning) return 'busy'; if (b.hp <= b.maxHp * frac + 1) return 'done'; b.iframes = 0; b.empowered = 0; g.debugDamage(b, 1500); return 'hit'; }, frac);
    if (r === 'done' || r === 'gone' || r === 'busy') return r;
    await wait(120);
  }
  return 'timeout';
};
const L = (fn, arg) => ev(fn, arg);
const toBeacon = (i, off = 2.5) => ev(([i, off]) => { const g = window.__battles.game, p = g.lostsave.beaconPos(i); g.debugTeleport(p.x, null, p.z + off, Math.PI); }, [i, off]);
const toPad = (i) => ev((i) => { const g = window.__battles.game, p = g.lostsave.pads[i].pos; g.player.pos.set(p.x, p.y, p.z); g.player.vel.set(0, 0, 0); g.camera.snap(); }, i);

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));
check('menu footer lists Chapters 1–10', await ev(() => /Chapters 1–10/.test(document.querySelector('.menu-footer')?.textContent || '')));

// ---- chapter select with how Chapter 9 ended
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 10', await ev(() => !!document.querySelector('[data-ch="10"]')));
await p.click('[data-ch="10"]'); await wait(300);
check('chapter 10 asks how Chapter 9 ended (spared by default)', await ev(() => document.querySelectorAll('[data-c9]').length === 2 && !!document.querySelector('[data-c9=recruit].sel')));
await S('c10-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 10 starts at level 29 with Omnipotent God and every earlier choice filled in', await ev(() => { const g = window.__battles.game, c = g.choices; return g.chapter === 10 && g.player.level === 29 && c.ch9 === 'recruit' && c.ch8 === 'remember' && c.raylee === 'restore' && g.unlocks.omnigod && g.unlocks.convergence && g.upgrades.earned >= 660 && g.assists.any; }));
check('the opening plays', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → pixel door step', await reach('c10_gate'));
check('the pixel door is open on the south-west road', await ev(() => { const g = window.__battles.game; return g.unlocks.lostsave && g.lostsave.cityGate.visible && g.secrets.items.find((i) => i.id === 'lsGateCity').active(); }));
await S('c10-gate');

// ---- through the door (G)
await ev(() => { const g = window.__battles.game, it = g.secrets.items.find((i) => i.id === 'lsGateCity'); g.debugTeleport(it.pos.x + 1.5, null, it.pos.z - 1.5, Math.PI * 1.25); });
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.lostsave.inside, null, 15000).catch(() => {});
check('G at the door → the Lost Save', await ev(() => { const g = window.__battles.game; return g.lostsave.inside && !g.city.group.visible && g.atmo.lostsave === 1 && g.player.pos.z > 500; }));
await skipCine();
check('arrival → load-the-town step', await reach('c10_town'));
check('achievement: Press Start', await ach('lostsave'));
await wait(1500);
check('the Lost Save plays its own music', (await music()) === 'lostsave', await music());
check('the other gates stay hidden in the Lost Save', await ev(() => { const g = window.__battles.game; return !g.convergence.cityGate.visible && !g.afterlife.cityGate.visible && !g.fractured.cityGate.visible; }));
check('LOADING 25%: no beacon lit, the bridge shut, the stairs unloaded', await ev(() => { const L = window.__battles.game.lostsave; return L.loadPct === 25 && L.loaded === 0 && !L.bridgeOpen && !L.stairsLoaded && L.stairBoxes.every((b) => b.disabled); }));
await S('c10-arrive');

// ---- the arcade: Attract Ghosts
await heal();
await toBeacon(0); await wait(1200);
check('the arcade wakes up: three Attract Ghosts', await ev(() => window.__battles.game.actors.filter((a) => a.alive && a.type === 'attractGhost').length === 3));
await press('KeyG'); await wait(300);
check('the beacon refuses while ghosts remain', await ev(() => !window.__battles.game.lostsave.beacons[0].on));
const learn = await ev(() => {
  const g = window.__battles.game, gh = g.actors.find((a) => a.alive && a.type === 'attractGhost');
  gh.spawnT = 0; gh.maxHp = gh.hp = 9999;
  const hit = (type) => { gh.iframes = 0; gh.state = 'idle'; const h0 = gh.hp; gh.receive({ attacker: g.player, dmg: 40, poise: 1, knock: 1, type, dir: gh.forward.clone() }); return h0 - gh.hp; };
  for (let i = 0; i < 4; i++) hit('light');
  return { learned: gh.learned, light: hit('light'), heavy: hit('heavy') };
});
check('four light hits in a row → it READS light (15% damage), heavy still lands', learn.learned === 'light' && learn.light < learn.heavy * 0.25, JSON.stringify(learn));
check('achievement: Demo Mode', await ach('ghost_learned'));
await S('c10-ghost');
await killAll(); await calm(); await wait(500);
await toBeacon(0); await wait(400);
await press('KeyG'); await wait(800);
check('ghosts cleared → G lights the arcade beacon (LOADING 50%)', await ev(() => { const L = window.__battles.game.lostsave; return L.beacons[0].on && L.loadPct === 50 && L.blocks.filter((B) => B.group === 0).every((B) => B.mesh.material === B.loaded); }));

// ---- the rooftop: two players
await calm();
await ev(() => { const g = window.__battles.game, p = g.lostsave.pads[0].pos; g.debugTeleport(p.x - 4, null, p.z + 4, Math.PI); });
await wait(800);
check('the pads are explained', await ev(() => window.__battles.game.mission.flags.ev.roof === 'pads'));
await toPad(0); await wait(400);
await ev(() => { const g = window.__battles.game; g.party.cd = 0; g.companion.pos.set(g.player.pos.x + 6, g.player.pos.y, g.player.pos.z + 6); });
await wait(300);
await press('KeyC'); await wait(900);
const hold = await ev(() => { const g = window.__battles.game, c = g.companion; return { active: g.party.active, hold: c.scripted?.padHold, holder: g.lostsave.padHolder(0)?.name }; });
check('switch on the 1P pad → Isaiah in control, Colton holds the pad', hold.active === 'isaiah' && hold.hold === 0, JSON.stringify(hold));
await toPad(1); await wait(800);
check('both pads held → the stairs load', await ev(() => { const L = window.__battles.game.lostsave; return L.stairsLoaded && L.stairBoxes.every((b) => !b.disabled) && !window.__battles.game.companion.scripted; }));
check('achievement: 2 Players', await ach('two_player'));
await S('c10-pads');
await toBeacon(1); await wait(500);
check('up on the roof', await ev(() => window.__battles.game.player.pos.y > 5.5));
await press('KeyG'); await wait(800);
check('the rooftop beacon (LOADING 75%)', await ev(() => { const L = window.__battles.game.lostsave; return L.beacons[1].on && L.loadPct === 75; }));
await ev(() => window.__battles.game.party.forceColton());

// ---- Rain Street: Erasers
await heal();
await toBeacon(2, 4); await wait(1200);
check('Rain Street: Erasers (and a ghost)', await ev(() => window.__battles.game.actors.filter((a) => a.alive && a.type === 'eraser').length >= 2));
const fg = await ev(() => {
  const g = window.__battles.game, e = g.actors.find((a) => a.alive && a.type === 'eraser');
  e.spawnT = 0;
  g.onHitResult(e, g.player, 'hit', { dmg: 1, type: 'light' }, {});
  return { took: e.took, has: !!e.took && g.forgetting.has(e.took), id: e.id };
});
check('an Eraser\'s hit makes Colton FORGET an ability; the Eraser holds it', fg.has, JSON.stringify(fg));
await ev((id) => { const g = window.__battles.game, e = g.actors.find((a) => a.id === id); e.iframes = 0; g.debugDamage(e, 99999); }, fg.id);
await wait(300);
check('destroying that Eraser gives the ability back', await ev((ab) => !window.__battles.game.forgetting.has(ab), fg.took) && await ach('remembered'));
await ev(() => window.__battles.game.forgetting.forget('energy', 4));
await wait(300);
const hud = await ev(() => { const el = document.querySelector('.abilities .ab.forgot'); return { forgot: !!el, label: el?.querySelector('.l')?.textContent, list: document.querySelector('.forgotlist')?.textContent }; });
check('the HUD shows FORGOTTEN on the energy tile', hud.forgot && hud.label === 'FORGOTTEN' && /ENERGY/.test(hud.list || ''), JSON.stringify(hud));
await S('c10-forgot');
const en0 = await ev(() => { const g = window.__battles.game; g.player.energy = g.player.maxEnergy; return g.player.energy; });
await press('KeyE'); await wait(500);
check('E does nothing while energy attacks are forgotten', await ev((en0) => { const pl = window.__battles.game.player; return pl.energy >= en0 - 0.5 && pl.action?.kind !== 'blast'; }, en0));
await until(() => !window.__battles.game.forgetting.has('energy'), null, 8000).catch(() => {});
check('it comes back on its own', await ev(() => !window.__battles.game.forgetting.has('energy')));
await killAll(); await wait(1200);
check('a second wave of Erasers', await ev(() => window.__battles.game.mission.flags.ev.rain === 'fight2'));
await killAll(); await calm(); await wait(500);
await toBeacon(2); await wait(400);
await press('KeyG'); await wait(600);
check('the third beacon → LOADING 100% → the bridge opens', await until(() => { const g = window.__battles.game; return g.lostsave.bridgeOpen || g.director.active; }, null, 10000).then(() => true).catch(() => false));
await skipAll(() => window.__battles.game.mission.step === 'c10_toPlaza' && !window.__battles.game.director.active);
check('cross-the-bridge step; the wall is gone', await ev(() => { const g = window.__battles.game, L = g.lostsave; return g.mission.step === 'c10_toPlaza' && L.bridgeOpen && L.gateBox.disabled && L.loadPct === 100; }));
check('achievement: Loading Complete', await ach('beacons'));

// ---- the Forgotten Player
await heal();
await ev(() => { const g = window.__battles.game, A = g.lostsave.arena(0); g.debugTeleport(A.x, null, A.z + 16, Math.PI); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
check('the plaza → the boss intro', await ev(() => window.__battles.game.mission.step === 'c10_bossIntro'));
await S('c10-intro');
await skipAll(() => window.__battles.game.mission.step === 'c10_boss' && !window.__battles.game.director.active);
let B = await boss();
check('the Forgotten Player: three-phase boss, faceless', B?.kind === 'player2' && B.phase === 1 && await ev(() => { const g = window.__battles.game; return g.bossFight && g.boss.name === 'The Forgotten Player' && !g.lostsave.revealed; }), JSON.stringify(B));
await wait(1500);
check('boss music phase I', (await music()) === 'player2_1', await music());
check('the boss is not identified yet', await ev(() => !/Wren/.test(document.body.textContent)));
// FORGET → a Memory on the plaza
await heal();
await ev(() => { const g = window.__battles.game, b = g.boss; b.move = null; b.state = 'idle'; b.cd = 9; b.forgetCd = 0; g.player.pos.copy(b.pos).addScaledVector(b.forward, 3); g.player.iframes = 0; g.player.invuln = false; });
await until(() => window.__battles.game.boss?.memories.length > 0, null, 15000).catch(() => {});
B = await boss();
check('FORGET pulse → an ability forgotten and a MEMORY dropped on the plaza', B.mem >= 1 && await ev(() => window.__battles.game.forgetting.count >= 1), JSON.stringify(B));
await S('c10-memory');
await ev(() => { const g = window.__battles.game, m = g.boss.memories[0]; g.player.pos.set(m.pos.x, m.pos.y, m.pos.z); g.player.vel.set(0, 0, 0); });
await wait(500);
check('picking the Memory up → remembered, next hit empowered', await ev(() => { const g = window.__battles.game; return g.boss.memories.length === 0 && g.boss.empowered > 0; }) && await ach('memory_caught'));
const st = await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; b.move = null; b.state = 'idle'; const h0 = b.hp; g.debugDamage(b, 100); return { dmg: h0 - b.hp, state: b.state }; });
check('the remembered strike: double damage and a stagger', st.state === 'stunned' && st.dmg >= 150, JSON.stringify(st));
check('achievement: Remembered Strike', await ach('memory_strike'));
// Phase II
await heal();
let r = await hurtBossTo(0.66);
await until(() => window.__battles.game.director.active || window.__battles.game.boss?.phase === 2, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.boss?.phase === 2 && !window.__battles.game.director.active);
B = await boss();
check('Phase II: EVERY DELETED WORLD', B.phase === 2, JSON.stringify(B) + ' ' + r);
await wait(1500);
check('boss music phase II', (await music()) === 'player2_2', await music());
await ev(() => { const b = window.__battles.game.boss; b.move = null; b.state = 'idle'; b.stunT = 0; b.saveCd = 0; b.forgetCd = 99; b.remixCd = 99; b.erasersCd = 99; });
await ev(() => { const g = window.__battles.game; window.__dbgSave = []; g.events.on('saveState', () => window.__dbgSave.push('made ' + g.time.toFixed(1))); g.events.on('saveBroken', () => window.__dbgSave.push('broken ' + g.time.toFixed(1))); g.events.on('saveLoaded', () => window.__dbgSave.push('loaded ' + g.time.toFixed(1))); });
await until(() => !!window.__battles.game.boss?.save, null, 15000).catch(() => {});
check('SAVE STATE: a crystal appears on the plaza', await ev(() => { const g = window.__battles.game; return !!g.boss.save && g.actors.some((a) => a.alive && a.name === 'Save State'); }), JSON.stringify(await ev(() => { const g = window.__battles.game, b = g.boss; return { st: window.__battles.state, dir: g.director.active, move: b.move?.name, state: b.state, trans: b.transitioning, scr: !!b.scripted, saveCd: b.saveCd, hitstop: b.hitstop, ts: g.timeScale, ev: window.__dbgSave, crystals: g.actors.filter((a) => a.name === 'Save State').map((a) => [a.alive, a.hp, a.pos.y.toFixed(1)]) }; })));
await ev(() => { const b = window.__battles.game.boss; if (!b.save) b.makeSave(); });
const ld = await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; const h0 = b.hp; g.debugDamage(b, 400); const hurt = b.hp; b.save.t = b.save.dur; return { h0, hurt }; });
await wait(400);
const ld2 = await ev(() => { const b = window.__battles.game.boss; return { hp: b.hp, loads: b.loads, save: !!b.save }; });
check('the crystal survives → the boss LOADS its saved health', ld2.loads === 1 && !ld2.save && ld2.hp > ld.hurt + 100, JSON.stringify({ ...ld, ...ld2 }));
await ev(() => { const b = window.__battles.game.boss; b.move = null; b.state = 'idle'; b.saveCd = 0; });
await until(() => !!window.__battles.game.boss?.save, null, 15000).catch(() => {});
await ev(() => { const g = window.__battles.game; g.debugDamage(g.boss.save.crystal, 9999); });
await wait(300);
check('break the crystal → SAVE CORRUPTED, the boss staggers', await ev(() => { const b = window.__battles.game.boss; return !b.save && b.state === 'stunned'; }) && await ach('save_broken'));
await ev(() => { const b = window.__battles.game.boss; b.move = null; b.state = 'idle'; b.stunT = 0; b.cd = 9; b.remixCd = 0; b.saveCd = 99; b.forgetCd = 99; b.erasersCd = 99; });
await until(() => window.__battles.game.hazards.list.length > 0, null, 15000).catch(() => {});
check('a REMIX: hazards from the worlds you saved', await ev(() => window.__battles.game.hazards.list.length >= 3));
await S('c10-boss2');
// Phase III
await heal();
r = await hurtBossTo(0.33);
await until(() => window.__battles.game.director.active || window.__battles.game.boss?.phase === 3, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.boss?.phase === 3 && !window.__battles.game.director.active);
B = await boss();
check('Phase III: THE LAST DAY — the outer rings fall away', B.phase === 3 && await ev(() => { const g = window.__battles.game, L = g.lostsave; return L.arenaR === 14 && g.col.extraBound?.r === 14 && L.arenaRings.filter((m) => m.visible).length < L.arenaRings.length; }), JSON.stringify(B));
await wait(1000);
check('boss music phase III', (await music()) === 'player2_3', await music());
await heal();
await ev(() => { const g = window.__battles.game, b = g.boss; b.move = null; b.state = 'idle'; b.stunT = 0; b.lastDayCd = 0; b.erasersCd = 99; b.forgetCd = 99; b.remixCd = 99; for (const a of g.actors) if (a.summonedBy === b && !a.isBossPart) { a.alive = false; a.removeMe = true; } g.player.pos.set(b.arena.x + 6, b.arena.y, b.arena.z); g.player.vel.set(0, 0, 0); });
await until(() => !!window.__battles.game.boss?.channel, null, 15000).catch(() => {});
await ev(() => { const c = window.__battles.game.boss.channel; if (c) c.dur = 60; });
const d0 = await ev(() => { const g = window.__battles.game, b = g.boss; return Math.hypot(g.player.pos.x - b.arena.x, g.player.pos.z - b.arena.z); });
await wait(1200);
const d1 = await ev(() => { const g = window.__battles.game, b = g.boss; return Math.hypot(g.player.pos.x - b.arena.x, g.player.pos.z - b.arena.z); });
check('NOBODY CAME pulls you toward the edge', !!(await boss()).chan && d1 > d0 + 1, `${d0.toFixed(1)} → ${d1.toFixed(1)}`);
await S('c10-channel');
await ev(() => { const g = window.__battles.game, b = g.boss; for (let i = 0; i < (b.channel?.need || 0); i++) { b.iframes = 0; g.debugDamage(b, 10); } });
await wait(300);
check('enough hits break the channel', await ev(() => { const b = window.__battles.game.boss; return !b.channel && b.state === 'stunned'; }) && await ach('channel_break'));
// the finish and the reveal
await heal();
await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; b.hp = 50; g.debugDamage(b, 5000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
check('the Forgotten Player defeated', await ev(() => !window.__battles.game.boss?.alive) && await ach('player2_boss'));
await skipAll(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'));
await choiceOpen();
check('the reveal: row two loads (WRN), the face loads (Wren)', await ev(() => { const g = window.__battles.game; return g.lostsave.revealed && g.boss?.revealed && g.boss.name === 'Wren'; }) && await ach('reveal'));
check('the fragments choice: promise or take them back', await ev(() => document.querySelectorAll('.choice [data-o]').length === 2 && /fragments/i.test(document.querySelector('.choice').textContent)));
await S('c10-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !window.__battles.game.choices.ch10));
await p.click('.choice [data-o="0"]');
await wait(500);
check('choice recorded (promise)', await ev(() => { const a = window.__battles, g = a.game; return g.choices.ch10 === 'promise' && a.profile.data.choices.ch10 === 'promise'; }));
await skipAll(() => window.__battles.state === 'modal' && /CHAPTER 10 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 40000);
const end = await modalText();
check('chapter 10 end card', await ev(() => window.__battles.profile.data.chapter10Complete && window.__battles.game.mission.step === 'complete') && /CHAPTER 10 COMPLETE/.test(end) && /Kept the promise/.test(end) && /Save beacons lit/.test(end) && /Chapters 11–12 are not in this build/.test(end), end.slice(0, 160));
check('the Forgotten Player is named; no Forgotten God yet', /Wren/.test(end) && await ev(() => !window.__battles.game.unlocks.forgottenGod && !window.__battles.profile.data.forms?.forgotten));
check('achievements: chapter10, promise', (await ach('chapter10')) && (await ach('promise')));
await S('c10-endcard');
await p.click('.modal:not(#pause) [data-i="0"]');
await wait(800);
check('keep exploring: the save fully loaded, the way home open', await ev(() => { const g = window.__battles.game, L = g.lostsave; return window.__battles.state === 'playing' && L.inside && !L.locked && !g.boss && L.loaded === 3 && L.arenaR === 20 && g.secrets.items.find((i) => i.id === 'lsGateHome').active(); }));

// ---- free roam extras
await calm();
check('Wren waits on the bench', await ev(() => !!window.__battles.game.lostsave.wrenFig?.root.visible));
await toItem('wrenBench'); await wait(500);
await press('KeyG'); await wait(600);
check('talk to Wren', await ev(() => { const g = window.__battles.game; return [g.talkCur, ...g.talkQ].some((n) => n && n.who === 'wren'); }));
await toItem('highscore'); await wait(500);
await press('KeyG'); await wait(800);
check('secret: the high score table', await ev(() => window.__battles.game.secrets.found.has('highscore')) && await ach('secret_highscore'));
await ev(() => { const a = window.__battles; if (a.menus.modalOpen) a.menus.closeModal?.(0); });
await wait(300);
await toItem('lsToken2'); await wait(1200);
check('a Lost Token is collected on touch', await ev(() => window.__battles.game.lostsave.tokensFound >= 1));
check('lore page 29 appears after the reveal', await ev(() => { const it = window.__battles.game.secrets.items.find((i) => i.id === 'lore29'); return it.active() && it.mesh.visible; }));

// ---- save / quit / continue
await calm();
await ev(() => { const a = window.__battles; if (a.state !== 'playing' && a.menus.modalOpen) a.menus.closeModal?.(0); });
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
await ev(() => window.__battles.pause()); await wait(300);
await p.click('#pause [data-p=save]'); await wait(300);
await p.click('#pause [data-s=slot3]'); await wait(300);
check('save to slot 3', await ev(() => !!localStorage.getItem('battles.save.slot3')));
await p.click('#pause [data-p=quit]'); await wait(200);
await p.click('#pause [data-y]'); await wait(800);
await p.click('[data-id=continue]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('continue restores chapter 10 in the Lost Save', await ev(() => { const g = window.__battles.game, L = g.lostsave; return g.chapter === 10 && g.mission.step === 'complete' && L.inside && L.loaded === 3 && L.stairsLoaded && L.bridgeOpen && L.revealed && g.choices.ch10 === 'promise' && L.tokensFound >= 1; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 10
await p.click('[data-id=characters]'); await wait(400);
check('character collection: the Forgotten Player (Wren), Erasers & Attract Ghosts', await ev(() => /Wren/.test(document.querySelector('#screen [data-id=forgottenplayer]')?.textContent || '') && !!document.querySelector('#screen [data-id=lostenemies]')));
await p.click('#screen [data-id=forgottenplayer]'); await wait(800);
check('a 3D preview of the Forgotten Player', await ev(() => window.__battles.game.previews?.forgottenplayer?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers the Forgotten Player, Erasers and Attract Ghosts', await ev(() => !!document.querySelector('select[data-k=boss] option[value=player2]') && ['eraser', 'attractGhost'].every((k) => !!document.querySelector(`input[data-k=${k}]`))));
await p.selectOption('#screen select[data-k=boss]', 'player2');
await p.selectOption('#screen select[data-k=bossPhase]', '3');
await ev(() => { for (const [k, v] of [['eraser', '1'], ['attractGhost', '1'], ['glitchling', '0'], ['sentry', '0']]) { const i = document.querySelector(`#screen input[data-k=${k}]`); i.value = v; i.dispatchEvent(new Event('input')); } });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(3000);
check('sandbox: Phase III Forgotten Player on the broken plaza, an Eraser and a ghost', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.lostsave.inside && g.boss?.kind === 'player2' && g.boss.phase === 3 && g.lostsave.arenaR === 14 && g.actors.some((a) => a.type === 'eraser' && a.alive) && g.actors.some((a) => a.type === 'attractGhost' && a.alive); }));
await S('c10-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=multiverse]'); await wait(300);
check('the Lost Save is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=lostsave]')));
await p.click('#screen [data-zone=lostsave]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the Lost Save, fully loaded', await ev(() => { const g = window.__battles.game, L = g.lostsave; return g.mode === 'freeroam' && L.inside && L.loaded === 3 && L.revealed; }));
check('kept the promise → forgetting lasts half as long in free roam', await ev(() => { const g = window.__battles.game; g.forgetting.forget('dodge', 10); const t = g.forgetting.t.dodge; g.forgetting.reset(); return t > 4.9 && t < 5.1; }));
await ev(() => { const g = window.__battles.game, s = g.lostsave.spot('street'); g.encounterT = 0; g.debugTeleport(s.x, null, s.z, Math.PI); });
await until(() => window.__battles.game.actors.some((a) => a.alive && a.team === 'enemy'), null, 15000).catch(() => {});
check('free roam: Erasers and Attract Ghosts still turn up', await ev(() => window.__battles.game.actors.some((a) => a.alive && (a.type === 'eraser' || a.type === 'attractGhost'))));
await killAll();
await calm();
await ev(() => window.__battles.game.lostsave.travel('city'));
await wait(1500);
check('the pixel door takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.lostsave.inside && g.city.group.visible && g.col.floor === 0 && Math.abs(g.player.pos.z) < 120 && !g.atmo.lostsave; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- the "take them back" branch, Reality Engine broken in Chapter 9
await ev(() => window.__battles.newGame(10, { ch9: 'break' }));
await until(() => window.__battles.state === 'playing');
check('broke the engine in Chapter 9 → 960 shards carried over', await ev(() => window.__battles.game.upgrades.earned >= 960));
await skipCine();
await reach('c10_gate');
await ev(() => { const g = window.__battles.game; g.lostsave.setZone('lostsave', { move: true }); g.mission.go('c10_toPlaza'); });
await wait(800);
check('jump to the bridge step: every beacon lit', await ev(() => { const g = window.__battles.game, L = g.lostsave; return g.mission.step === 'c10_toPlaza' && L.loaded === 3 && L.bridgeOpen; }));
await ev(() => { const g = window.__battles.game, A = g.lostsave.arena(0); g.debugTeleport(A.x, null, A.z + 16, Math.PI); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.mission.step === 'c10_boss' && !window.__battles.game.director.active);
await ev(() => { const g = window.__battles.game, b = g.boss; b.phase = 3; b.iframes = 0; b.hp = 50; g.debugDamage(b, 5000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipAll(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'));
await choiceOpen();
const shards0 = await ev(() => window.__battles.game.upgrades.earned);
await p.click('.choice [data-o="1"]');
await wait(500);
check('take them back → +350 shards (achievement)', await ev((s0) => { const g = window.__battles.game; return g.choices.ch10 === 'stop' && g.upgrades.earned >= s0 + 350; }, shards0) && await ach('take_back'));
await skipAll(() => /CHAPTER 10 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 40000);
check('take-back end card', /Took the fragments back/.test(await modalText()));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=multiverse]'); await wait(300);
check('the Multiverse screen mentions the unloading plaza', await ev(() => /slowly unloading/.test(document.querySelector('#screen')?.textContent || '')));
await p.click('#screen [data-zone=lostsave]');
await until(() => window.__battles.state === 'playing');
await wait(1200);
check('took them back: the plaza\'s outer ring stays unloaded in free roam', await ev(() => { const g = window.__battles.game, L = g.lostsave; return g.mode === 'freeroam' && L.inside && L.arenaBroken === 1 && L.arenaR === 17; }));

console.log('\nerrors:', errors.length ? errors.slice(0, 8).join('\n') : 'none');
check('no console errors', errors.length === 0);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
