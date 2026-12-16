/**
 * Chapter 3 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ Chapter 2 choice) → opening (skip) → rift gate → the
 *   Fractured Multiverse → void fall → Rewind Wraiths (rewind + broken clock)
 *   → Timeline Lock 1 → phasing bridge → Burnout Colton (overheat) → Hollow
 *   Colton (mimic block) → Rift Colton → Timeline Lock 2 → save/load inside the
 *   zone → Corrupted Zero Colton (adaptive shell, split + tether, corruption,
 *   Raylee's help) → the choice → end card → Corrupted Colton form →
 *   save/quit/continue → sandbox at the Zero Point (absorb answer) → free roam
 *   in the zone.
 * Test hooks (debugDamage / debugTeleport / flushTalk / shorter lock timers)
 * only shorten fights and walks; every step transition runs through the real
 * mission code.
 * Usage: node tools/e2e3.mjs [url] [outDir]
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
  for (let i = 0; i < 8; i++) {
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isElite && !x.isAnchor && !x.isBossPart)) { a.untargetable = false; a.spawnT = 0; a.iframes = 0; g.debugDamage(a, 9999); } return g.enemiesAlive(); });
    if (!left) return;
    await wait(400);
  }
};
const killElite = async () => {
  for (let i = 0; i < 10; i++) {
    const alive = await ev(() => { const g = window.__battles.game, e = g.elite; if (!e || !e.alive) return false; e.iframes = 0; e.untargetable = false; e.memory = []; e.spawnT = 0; g.debugDamage(e, 99999); return e.alive; });
    if (!alive) return;
    await wait(400);
  }
};
// teleport to a point in the Fractured Multiverse (coordinates relative to the zone origin)
const ztp = (x, z, yaw = Math.PI, y = null) => ev(([x, z, yaw, y]) => { const g = window.__battles.game; g.debugTeleport(420 + x, y, z, yaw); }, [x, z, yaw, y]);
const press = async (key, ms = 90) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
const music = () => ev(() => { const m = window.__battles.music; return m.pending || m.cur?.id || m.wanted; });
/** Finish a Timeline Lock quickly: a short timer, the player in the circle, waves cleared. */
const holdLock = async (id, nextStep) => {
  await ev((id) => { const g = window.__battles.game, L = g.fractured.locks[id]; L.dur = 3; g.debugTeleport(L.pos.x, null, L.pos.z + 1, Math.PI); }, id);
  for (let i = 0; i < 60; i++) {
    await killAll();
    const s = await ev(() => { const g = window.__battles.game; if (!g.director.active) g.flushTalk(); return g.mission.step; });
    if (s === nextStep) return true;
    await ev((id) => { const g = window.__battles.game, L = g.fractured.locks[id]; if (Math.hypot(g.player.pos.x - L.pos.x, g.player.pos.z - L.pos.z) > 3) g.debugTeleport(L.pos.x, null, L.pos.z + 1); }, id);
    await wait(500);
  }
  return false;
};
const fightAt = async (x, z, kind, fightStep) => {
  await ztp(x, z);
  await skipCine(20000);
  const ok = await reach(fightStep, 10000);
  return ok && await ev((k) => window.__battles.game.elite?.kind === k && window.__battles.game.elite.alive, kind);
};

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));

// ---- chapter select with the Chapter 2 choice
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 3', await ev(() => !!document.querySelector('[data-ch="3"]')));
await p.click('[data-ch="3"]'); await wait(300);
check('chapter 3 asks for the Chapter 2 choice when none is saved', await ev(() => document.querySelectorAll('[data-rl]').length === 2 && !!document.querySelector('[data-rl=restore].sel')));
await S('c3-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 3 starts at level 8 with Atomic Zero and the restore choice', await ev(() => { const g = window.__battles.game; return g.chapter === 3 && g.player.level === 8 && g.unlocks.atomic && g.unlocks.workshop && g.choices.raylee === 'restore'; }));
await skipCine();
check('opening → rift gate step', await reach('c3_gate'));
check('rift gate is open in the plaza', await ev(() => { const g = window.__battles.game; return g.fractured.cityGate.visible && g.secrets.items.find((i) => i.id === 'riftGateCity').active(); }));
await S('c3-gate');

// ---- through the gate (G)
await ev(() => window.__battles.game.debugTeleport(0, null, -13.5, Math.PI));
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.fractured.inside, null, 15000).catch(() => {});
check('G at the gate → Fractured Multiverse', await ev(() => { const g = window.__battles.game; return g.fractured.inside && g.col.floor < -100 && g.col.edgeGuard && !g.city.group.visible; }));
await skipCine(20000);
check('arrival cutscene → frozen island step', await reach('c3_frozen'));
check('fractured music', (await music()) === 'fractured');
check('achievement: Mind the Gap', await ev(() => !!window.__battles.profile.data.achievements.fractured));
await S('c3-arrive');

// ---- falling into the void
const hp0 = await ev(() => window.__battles.game.player.hp);
await ztp(9, 62, Math.PI, 20.5);
await until(() => { const g = window.__battles.game; return g.player.pos.y > 15 && Math.abs(g.player.pos.x - 420) < 11 && g.player.pos.z > 66; }, null, 20000).catch(() => {});
check('falling off returns you to solid ground and costs health', await ev((hp0) => { const g = window.__battles.game, pl = g.player; return pl.pos.y > 15 && pl.hp < hp0 && g.fractured.islandAt(pl.pos.x, pl.pos.z)?.id === 'landing'; }, hp0));

// ---- frozen island: Rewind Wraiths
await ztp(0, 50);
await wait(1500);
check('Rewind Wraiths ambush on the frozen island', await ev(() => window.__battles.game.actors.filter((a) => a.type === 'wraith' && a.alive).length >= 2));
const rw = await ev(() => {
  const g = window.__battles.game, w = g.actors.find((a) => a.type === 'wraith' && a.alive);
  w.spawnT = 0; w.iframes = 0;
  const full = w.hp;
  w.hist = [{ t: g.time - 3, pos: w.pos.clone(), hp: full }];
  w.hp = Math.round(full * 0.5);
  w.state = 'idle'; w.attack = null;
  w.rewind(w.hist[0]);
  const healed = w.hp === full;
  const r = w.receive({ attacker: g.player, dmg: 5, poise: 5, knock: 1, dir: new (g.player.pos.constructor)(0, 0, 1), type: 'heavy' });
  return { healed, broken: w.clockBroken > 0, r };
});
check('a Wraith rewinds and takes its health back', rw.healed);
check('a heavy hit breaks its clock', rw.broken, JSON.stringify(rw));
await S('c3-wraiths');
await killAll();
check('frozen island cleared → Timeline Lock 1', await reach('c3_lock1', 20000));
check('lock 1 is active', await ev(() => window.__battles.game.fractured.locks.lock1.active));
check('lock 1 stabilised → burnt island step', await holdLock('lock1', 'c3_toBurnt'));
check('phasing bridge to the burning island is back', await ev(() => { const B = window.__battles.game.fractured.bridges.fb; return B.on && B.phase; }));
const phase = await ev(async () => {
  const g = window.__battles.game, B = g.fractured.bridges.fb;
  B.t = 4.6; await new Promise((r) => setTimeout(r, 400)); const gone = B.box.disabled;
  B.t = 0; await new Promise((r) => setTimeout(r, 400)); const solid = !B.box.disabled;
  return gone && solid;
});
check('the phasing bridge flickers out and back', phase);
check('achievement: Rewound', await ev(() => !!window.__battles.profile.data.achievements.lock));

// ---- Burnout Colton
check('Burnout Colton intro → fight', await fightAt(-38, 44, 'burnout', 'c3_burnout'));
check('the fight is fenced in and the return gate is sealed', await ev(() => { const g = window.__battles.game; return g.col.extraBound && g.col.extraBound.r < 20 && g.fractured.locked && !g.secrets.items.find((i) => i.id === 'riftGateFr').active(); }));
check('overheat leaves him open', await ev(() => { const g = window.__battles.game, e = g.elite; e.spawnT = 0; e.move = null; e.addHeat(100); return e.overheatT > 0 && e.dmgTakenMul > 1; }));
await S('c3-burnout');
await killElite();
check('Burnout Colton down → grey island step', await reach('c3_toHollow', 20000));
check('the arena fence and gate seal are lifted', await ev(() => { const g = window.__battles.game; return g.col.extraBound?.r === 125 && !g.fractured.locked && g.fractured.bridges.bh.on; }));

// ---- Hollow Colton
check('Hollow Colton intro → fight', await fightAt(-40, 6, 'hollow', 'c3_hollow'));
const mim = await ev(() => {
  const g = window.__battles.game, e = g.elite; e.spawnT = 0; e.iframes = 0;
  const hit = (type) => { e.iframes = 0; e.hitstop = 0; return e.receive({ attacker: g.player, dmg: 1, poise: 0, knock: 0, dir: new (g.player.pos.constructor)(0, 0, 1), type }); };
  const r = [hit('energy'), hit('energy'), hit('energy'), hit('energy')];
  const mixed = hit('heavy');
  return { r, mixed, mimic: e.mimic };
});
check('he blocks an attack type repeated three times', mim.r[3] === 'blocked' && mim.mixed !== 'blocked', JSON.stringify(mim));
await S('c3-hollow');
await killElite();
check('Hollow Colton down → rift island step', await reach('c3_toRift', 20000));

// ---- Rift Colton
check('Rift Colton intro → fight', await fightAt(30, 0, 'rift', 'c3_rift'));
check('three blinks leave him rift-sick', await ev(() => { const e = window.__battles.game.elite; e.spawnT = 0; e.riftSick(); return e.sickT > 0 && e.dmgTakenMul > 1; }));
await S('c3-rift');
await killElite();
check('Rift Colton down → Timeline Lock 2', await reach('c3_lock2', 20000));
check('achievement: Mirror, Mirror (all three corrupted Coltons)', await ev(() => !!window.__battles.profile.data.achievements.variants));
check('lock 2 stabilised → Zero Point step', await holdLock('lock2', 'c3_toZero'));
check('bridge to the Zero Point', await ev(() => window.__battles.game.fractured.bridges.sz.on));

// ---- save / load inside the zone
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
await ev(() => { const a = window.__battles, g = a.game; window.__snap3 = g.snapshot(); a.loadSave(window.__snap3); });
await until(() => window.__battles.state === 'playing');
await wait(1200);
check('a save made in the Fractured Multiverse loads there', await ev(() => { const g = window.__battles.game; return g.chapter === 3 && g.fractured.inside && g.mission.step === 'c3_toZero' && g.fractured.bridges.sz.on && g.fractured.locks.lock2.done && g.player.pos.x > 300 && g.player.pos.y > 15; }));

// ---- Corrupted Zero Colton
await ztp(0, -32);
await skipCine(20000);
check('Zero Colton intro → boss fight', await reach('c3_boss', 10000));
check('boss is Corrupted Zero Colton, phase I', await ev(() => { const g = window.__battles.game; return g.boss?.kind === 'zero' && g.boss.phase === 1 && g.bossFight && g.col.extraBound?.r < 30; }));
check('boss music', (await music()) === 'zero1');
const adapt = await ev(() => {
  const g = window.__battles.game, bo = g.boss; bo.spawnT = 0;
  const dir = new (g.player.pos.constructor)(0, 0, 1);
  for (let i = 0; i < 6; i++) bo.learn({ type: 'energy' });
  const hp = bo.hp; bo.iframes = 0;
  bo.receive({ attacker: g.player, dmg: 100, poise: 0, knock: 0, dir, type: 'energy' });
  const lost = hp - bo.hp;
  return { type: bo.adapt.type, lost };
});
check('his shell adapts to a repeated attack type', adapt.type === 'energy' && adapt.lost > 0 && adapt.lost <= 31, JSON.stringify(adapt));
await S('c3-zero1');
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; bo.adapt = { hist: [], type: null }; g.debugDamage(bo, Math.ceil(bo.hp - bo.maxHp * 0.6)); });
await skipCine(20000);
await wait(800);
const ph2 = await ev(() => {
  const g = window.__battles.game, bo = g.boss;
  const hp = bo.hp; bo.iframes = 0; bo.adapt = { hist: [], type: null }; bo.state = 'idle';
  bo.receive({ attacker: g.player, dmg: 100, poise: 0, knock: 0, dir: new (g.player.pos.constructor)(0, 0, 1), type: 'heavy' });
  return { phase: bo.phase, ghosts: bo.ghostsAlive, tether: bo.tether.visible, lost: hp - bo.hp };
});
check('phase II: two copies and a tether', ph2.phase === 2 && ph2.ghosts === 2 && ph2.tether, JSON.stringify(ph2));
check('he takes half damage while a copy stands', ph2.lost > 0 && ph2.lost <= 51, JSON.stringify(ph2));
await S('c3-zero2');
await ev(() => { const g = window.__battles.game; for (const gh of g.boss.ghosts) { gh.spawnT = 0; gh.iframes = 0; g.debugDamage(gh, 9999); } });
await wait(1500);
check('shattering the copies staggers him (One of a Kind)', await ev(() => { const g = window.__battles.game; return g.boss.ghostsAlive === 0 && !!window.__battles.profile.data.achievements.split; }));
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; bo.adapt = { hist: [], type: null }; g.debugDamage(bo, Math.ceil(bo.hp - bo.maxHp * 0.3)); });
await skipCine(20000);
await wait(800);
check('phase III: corruption meter, Raylee appears (restore choice)', await ev(() => { const g = window.__battles.game, bo = g.boss; return bo.phase === 3 && g.corruption === 0 && !!bo.ally && !document.querySelector('.bar.cor').classList.contains('hidden'); }));
const burst = await ev(() => { const g = window.__battles.game, pl = g.player; pl.hp = pl.maxHp; const hp = pl.hp; g.boss.corrupt(120); return { before: hp, after: pl.hp, cor: g.corruption }; });
check('a full corruption meter bursts and hurts you', burst.after < burst.before && burst.cor === 0, JSON.stringify(burst));
await ev(() => { const g = window.__battles.game; g.corruption = 70; g.boss.allyT = 0; });
await wait(2500);
check('Raylee strikes from the light and cleanses corruption', await ev(() => { const g = window.__battles.game; return g.corruption < 70 && !!window.__battles.profile.data.achievements.light_ally; }));
await S('c3-zero3');
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; bo.adapt = { hist: [], type: null }; g.debugDamage(bo, 99999); });
await skipCine(20000);
await until(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'), null, 20000).catch(() => {});
check('choice appears after Zero Colton', await ev(() => !!document.querySelector('.choice') && window.__battles.game.mission.step === 'c3_choice'));
await S('c3-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !window.__battles.game.choices.fragment));
await p.click('.choice [data-o="0"]');
await wait(500);
check('choice recorded (keep) and Corrupted Colton unlocked', await ev(() => { const a = window.__battles, g = a.game; return g.choices.fragment === 'keep' && a.profile.data.choices.fragment === 'keep' && g.unlocks.corrupted && a.profile.data.corruptedForm; }));
await skipCine(20000);
await until(() => window.__battles.state === 'modal' && /CHAPTER 3 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent), null, 20000).catch(() => {});
check('chapter 3 end card', await ev(() => window.__battles.profile.data.chapter3Complete && window.__battles.game.mission.step === 'complete' && /CHAPTER 3 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent)));
check('achievements: zero, chapter3, keep_fragment', await ev(() => { const a = window.__battles.profile.data.achievements; return ['zero', 'chapter3', 'keep_fragment', 'fractured', 'lock', 'variants', 'split', 'light_ally'].every((k) => a[k]); }));
await S('c3-endcard');
check('chapter 3 end card offers Chapter 4', await ev(() => /Continue to Chapter 4/.test(document.querySelector('.modal:not(#pause) .box').textContent)));
await p.click('.modal:not(#pause) [data-i="1"]');
await wait(500);
check('keep exploring in the zone, gate home open', await ev(() => { const g = window.__battles.game; return window.__battles.state === 'playing' && g.fractured.inside && !g.fractured.locked && g.secrets.items.find((i) => i.id === 'riftGateFr').active() && !g.boss; }));

// ---- Corrupted Colton form: hold T in Atomic Zero
await ev(() => { const g = window.__battles.game, pl = g.player; pl.setForm('atomic'); pl.hp = pl.maxHp; pl.energy = pl.maxEnergy; });
await wait(300);
await p.keyboard.down('KeyT');
await until(() => window.__battles.game.player.form === 'corrupted', null, 20000).catch(() => {});
await p.keyboard.up('KeyT');
await wait(300);
const corr = await ev(() => { const pl = window.__battles.game.player; return { form: pl.form, hp: pl.hp, max: pl.maxHp }; });
check('hold T in Atomic Zero → Corrupted Colton', corr.form === 'corrupted', JSON.stringify(corr));
await wait(2500);
check('Corrupted Colton burns health, not energy', await ev((h0) => { const pl = window.__battles.game.player; return pl.form === 'corrupted' && pl.hp < h0; }, corr.hp));
check('achievement: Dark Reflection', await ev(() => !!window.__battles.profile.data.achievements.corrupted));
await S('c3-corrupted');
await press('KeyT');
await wait(1500);
check('tap T reverts', await ev(() => window.__battles.game.player.form !== 'corrupted'));

// ---- save / quit / continue
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
await ev(() => window.__battles.pause()); await wait(300);
await p.click('#pause [data-p=save]'); await wait(300);
await p.click('#pause [data-s=slot3]'); await wait(300);
check('save to slot 3', await ev(() => !!localStorage.getItem('battles.save.slot3')));
await p.click('#pause [data-p=quit]'); await wait(200);
await p.click('#pause [data-y]'); await wait(800);
await p.click('[data-id=continue]');
await until(() => window.__battles.state === 'playing');
await wait(1200);
check('continue restores chapter 3 state in the zone', await ev(() => { const g = window.__battles.game; return g.chapter === 3 && g.mission.step === 'complete' && g.fractured.inside && g.choices.fragment === 'keep' && g.choices.raylee === 'restore' && g.unlocks.corrupted && Object.values(g.fractured.bridges).every((x) => x.on); }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 3
await p.click('[data-id=forms]'); await wait(300);
check('forms archive shows Corrupted Colton as unlocked', await ev(() => /Corrupted Colton/.test(document.querySelector('[data-f=corrupted]')?.textContent || '') && /Unlocked/.test(document.querySelector('[data-f=corrupted]').textContent)));
await p.click('[data-f=corrupted]'); await wait(800);
check('forms preview shows the corrupted look', await ev(() => window.__battles.game.player.form === 'corrupted'));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- sandbox at the Zero Point (absorb answer)
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers Zero Colton, corrupted Coltons, Wraiths and Corrupted Colton', await ev(() => !!document.querySelector('select[data-k=boss] option[value=zero]') && !!document.querySelector('select[data-k=echo] option[value=rift]') && !!document.querySelector('input[data-k=wraith]') && !!document.querySelector('select[data-k=startMax] option[value=corrupted]')));
await p.selectOption('#screen select[data-k=boss]', 'zero');
await p.selectOption('#screen select[data-k=bossPhase]', '3');
await p.selectOption('#screen select[data-k=echo]', 'burnout');
await p.selectOption('#screen select[data-k=startMax]', 'corrupted');
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(2500);
check('sandbox: Zero Colton phase III at the Zero Point with Burnout Colton', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.fractured.inside && g.boss?.kind === 'zero' && g.boss.phase === 3 && g.elite?.kind === 'burnout' && g.player.form === 'corrupted' && g.corruption === 0; }));
await S('c3-sandbox-zero');
const dark = await ev(() => { const g = window.__battles.game, bo = g.boss, pl = g.player; g.choices.raylee = 'absorb'; pl.hp = pl.maxHp; const hp = bo.hp, php = pl.hp; bo.corrupt(130); return { boss: hp - bo.hp, player: php - pl.hp }; });
check('absorb choice: the burst hits Zero Colton instead of you', dark.boss > 0 && dark.player <= 0, JSON.stringify(dark));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- free roam starting in the Fractured Multiverse
await p.click('[data-id=multiverse]'); await wait(300);
check('Fractured Multiverse is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=fractured]')));
await p.click('#screen [data-zone=fractured]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the zone with everything restored', await ev(() => { const g = window.__battles.game; return g.mode === 'freeroam' && g.fractured.inside && g.unlocks.fractured && Object.values(g.fractured.locks).every((l) => l.done); }));
await ev(() => { const g = window.__battles.game; g.encounterT = 0; g.debugTeleport(420, null, 44, Math.PI); });
await wait(2500);
check('free roam: a broken timeline shudders (Wraith encounter)', await ev(() => { const g = window.__battles.game; return !!g.encounter && g.actors.some((a) => a.type === 'wraith' && a.alive); }));
await S('c3-freeroam');
await killAll();
await until(() => !window.__battles.game.inCombat, null, 40000).catch(() => {});
await ev(() => window.__battles.game.fractured.travel('city'));
await wait(1500);
check('the gate takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.fractured.inside && g.city.group.visible && g.col.floor === 0; }));

const fps = await ev(() => window.__battles.engine.fps);
console.log(`\nfps (software renderer): ${fps.toFixed(1)}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
console.log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].slice(0, 20).join('\n') : 'none');
await b.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
