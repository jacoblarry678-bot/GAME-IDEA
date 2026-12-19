/**
 * Chapter 6 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ Chapter 5 choice) → opening (skip) → spore gate → the
 *   Spored Universe → spores (cloud fills the meter, Overgrown, a Lumen Spring
 *   washes it off, energy burns a cloud) → Sporewood ambush (a sporeling
 *   bursts into a cloud) → the mycelium wall burned by real energy blasts →
 *   the cocoon and its feeder roots → Gavin joins → a bounce cap throws you up
 *   to a shelf → a Root Lock burned by a real blast → Root Gate → save/load →
 *   the Fungus Queen (hearts shield her, wilt; uprooted, scorched; the Great
 *   Bloom, buds broken, a spring shelters you) → the choice → end card →
 *   Mystery Box (key 6) → save/quit/continue → menus → sandbox in the garden →
 *   free roam in the Spored Universe (encounter, Cap Knight's cap, gate home).
 * Test hooks (debugDamage / debugTeleport / flushTalk) only shorten fights and
 * walks; every step transition runs through the real mission code.
 * Usage: node tools/e2e6.mjs [url] [outDir]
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
// teleport to a point in the Spored Universe (coordinates relative to its origin, 420, 420)
const ztp = (x, z, yaw = Math.PI, y = null) => ev(([x, z, yaw, y]) => { window.__battles.game.debugTeleport(420 + x, y, 420 + z, yaw); }, [x, z, yaw, y]);
const press = async (key, ms = 90) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
const music = () => ev(() => { const m = window.__battles.music; return m.pending || m.cur?.id || m.wanted; });
const calm = async () => { for (let i = 0; i < 40 && await ev(() => window.__battles.game.inCombat); i++) { await killAll(); await wait(500); } };
const ach = (k) => ev((k) => !!window.__battles.profile.data.achievements[k], k);
const heal = () => ev(() => { const g = window.__battles.game; g.player.hp = g.player.maxHp; g.player.energy = g.player.maxEnergy; g.spored.clearSpore(); });

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));

// ---- chapter select with the Chapter 5 choice
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 6', await ev(() => !!document.querySelector('[data-ch="6"]')));
await p.click('[data-ch="6"]'); await wait(300);
check('chapter 6 asks for the Chapter 5 choice when none is saved', await ev(() => document.querySelectorAll('[data-hd]').length === 2 && !!document.querySelector('[data-hd=destroy].sel')));
await p.click('[data-hd=bind]'); await wait(300);
await S('c6-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 6 starts at level 17 with the friends (bind → Devil\'s Grasp, no Sunflare)', await ev(() => { const g = window.__battles.game; return g.chapter === 6 && g.player.level === 17 && g.unlocks.temple && g.unlocks.grasp && g.choices.hand === 'bind' && ['spencer', 'paisley', 'boadie'].every((id) => g.assists.has(id)) && !g.assists.has('brady'); }));
check('the opening plays', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → spore gate step', await reach('c6_gate'));
check('the spore gate is open at the north-east intersection', await ev(() => { const g = window.__battles.game; return g.unlocks.spored && g.spored.cityGate.visible && g.secrets.items.find((i) => i.id === 'sporeGateCity').active(); }));
await S('c6-gate');

// ---- through the gate (G)
await ev(() => window.__battles.game.debugTeleport(46.5, null, -46.5, Math.PI * 0.75));
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.spored.inside, null, 15000).catch(() => {});
check('G at the gate → the Spored Universe', await ev(() => { const g = window.__battles.game; return g.spored.inside && !g.city.group.visible && g.player.pos.x > 300 && g.player.pos.z > 300 && g.zoneName === 'spored'; }));
await skipCine(20000);
check('arrival cutscene → cross the Sporewood', await reach('c6_wood'));
check('spored music', (await music()) === 'spored');
check('achievement: Asleep-Quiet', await ach('spored'));
check('the SPORES bar is on the HUD', await ev(() => !document.querySelector('#hud .bar.spore').classList.contains('hidden')));
await S('c6-arrive');

// ---- spores: a cloud fills the meter, Overgrown, a spring washes it off, energy burns a cloud
await ztp(56, 48, Math.PI);
await ev(() => { window.__battles.game.spored.spore = 90; });
await until(() => window.__battles.game.spored.overgrown, null, 20000).catch(() => {});
check('standing in a spore cloud fills the meter → OVERGROWN (slowed)', await ev(() => { const g = window.__battles.game; return g.spored.overgrown && g.player.slowT > 0 && /OVERGROWN/.test(document.querySelector('#hud .bar.spore .txt').textContent); }));
check('achievement: Overgrown', await ach('overgrown'));
await S('c6-overgrown');
await ztp(10, 76, Math.PI);
await until(() => window.__battles.game.spored.spore < 40, null, 20000).catch(() => {});
check('a Lumen Spring washes the spores off', await ev(() => { const g = window.__battles.game; return !g.spored.overgrown && g.spored.spore < 40; }));
check('achievement: Clean Water', await ach('springs'));
const cl = await ev(() => {
  const g = window.__battles.game, S = g.spored;
  const c = S.staticClouds[0];
  S.onImpact({ team: 'hero', pos: c.pos.clone(), explode: 2.6 });
  return { burnt: c.burntT > 0, hidden: !c.mesh.visible };
});
check('an energy blast burns a spore cloud away for a while', cl.burnt && cl.hidden, JSON.stringify(cl));

// ---- the Sporewood ambush
await ztp(0, 54, Math.PI);
await wait(1500);
const amb = await ev(() => { const g = window.__battles.game; return { sp: g.actors.filter((a) => a.type === 'sporeling' && a.alive).length, spit: g.actors.filter((a) => a.isSpitter && a.alive).length }; });
check('an ambush in the Sporewood: sporelings and a Spore Spitter', amb.sp === 4 && amb.spit === 1, JSON.stringify(amb));
const burst = await ev(() => {
  const g = window.__battles.game, S = g.spored;
  const before = S.clouds.filter((c) => !c.fixed && c.mesh.visible).length;
  const e = g.actors.find((a) => a.type === 'sporeling' && a.alive);
  e.spawnT = 0; e.untargetable = false; e.iframes = 0;
  g.debugDamage(e, 9999);
  return { before, after: S.clouds.filter((c) => !c.fixed && c.mesh.visible).length };
});
check('a sporeling bursts into a spore cloud when it dies', burst.after === burst.before + 1, JSON.stringify(burst));
await S('c6-ambush');
await killAll();
await heal();

// ---- the mycelium wall, burned with real energy blasts (E)
await ztp(0, 27, Math.PI);
check('the wall → burn it', await reach('c6_burn', 15000));
let burned = false;
for (let i = 0; i < 14 && !burned; i++) {
  await ev(() => { const g = window.__battles.game; g.player.energy = g.player.maxEnergy; g.camera.yaw = Math.PI; g.player.yaw = Math.PI; g.camera.pitch = 0.1; });
  await press('KeyE');
  await wait(1400);
  burned = await ev(() => window.__battles.game.spored.burn.w1.burned);
}
check('energy blasts (E) burn the mycelium wall away', burned, JSON.stringify(await ev(() => { const B = window.__battles.game.spored.burn.w1; return { burn: B.burn, box: B.box.disabled }; })));
check('the wall stops blocking → find Gavin', await reach('c6_toHollow', 10000));
check('achievement: Bring Fire', await ach('firestarter'));
await S('c6-wall');

// ---- the cocoon
await calm();
await ztp(-34, -8, -Math.PI / 2);
await skipCine(20000);
check('the cocoon → cut the feeder roots', await reach('c6_cocoon', 10000));
check('three Feeder Roots rise around the cocoon (and guards)', await ev(() => { const g = window.__battles.game; return g.actors.filter((a) => a.isFeeder && a.alive).length === 3 && g.actors.some((a) => a.type === 'capKnight' && a.alive); }));
await S('c6-cocoon');
await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.isFeeder && x.alive)) g.debugDamage(a, 9999); });
await skipCine(20000);
check('roots cut → the cocoon opens → Gavin joins (key 6)', await reach('c6_climb', 15000));
check('Gavin is a friend assist and the cocoon is open', await ev(() => { const g = window.__battles.game; return g.assists.has('gavin') && g.spored.cocoon.open && g.spored.rootsCut === 3 && g.spored.npcState.gavin === 'canopy'; }));
check('achievement: Unwrapped', await ach('unwrapped'));
await killAll();
await heal();

// ---- a bounce cap and a Root Lock
await calm();
await ztp(22, 3.5, Math.PI);
await wait(300);
await ztp(22, 1, Math.PI);
await until(() => { const g = window.__battles.game; return g.player.pos.y > g.spored.shelf('s1').top.y - 0.2 && g.player.grounded; }, null, 20000).catch(() => {});
const sh = await ev(() => { const g = window.__battles.game, s = g.spored.shelf('s1'), pl = g.player.pos; return { y: pl.y, top: s.top.y, d: Math.hypot(pl.x - s.top.x, pl.z - s.top.z) }; });
check('a bounce cap throws you up onto a shelf fungus', Math.abs(sh.y - sh.top) < 0.3 && sh.d < 4.2, JSON.stringify(sh));
check('achievement: Boing', await ach('boing'));
await S('c6-shelf');
let lock = false;
for (let i = 0; i < 10 && !lock; i++) {
  await ev(() => { const g = window.__battles.game, B = g.spored.burn.r1, pl = g.player; pl.energy = pl.maxEnergy; const yaw = Math.atan2(B.pos.x - pl.pos.x, B.pos.z - pl.pos.z) + 0.15; pl.yaw = yaw; g.camera.yaw = yaw; g.camera.pitch = 0.1; });
  await press('KeyE');
  await wait(1400);
  lock = await ev(() => window.__battles.game.spored.burn.r1.burned);
}
check('energy blasts burn a Root Lock on the shelf', lock, JSON.stringify(await ev(() => window.__battles.game.spored.burn.r1.burn)));
await ev(() => { const S = window.__battles.game.spored; for (const id of ['r2', 'r3']) { S.hitBurn(S.burn[id]); S.hitBurn(S.burn[id]); } });
await skipCine(20000);
check('three locks → the Root Gate opens → enter the garden', await reach('c6_toGarden', 15000));
check('achievement: Root and Branch', await ach('rootgate'));
await killAll();

// ---- save / load in the Spored Universe
await calm();
await ztp(0, -36, Math.PI);
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
await ev(() => { const a = window.__battles, g = a.game; window.__snap6 = g.snapshot(); a.loadSave(window.__snap6); });
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('a save made in the Spored Universe loads there with its progress', await ev(() => { const g = window.__battles.game, S = g.spored; return g.chapter === 6 && S.inside && g.mission.step === 'c6_toGarden' && S.burn.w1.burned && S.gateOpen && S.cocoon.open && S.locksBurned === 3 && g.assists.has('gavin') && g.player.pos.z > 300; }));

// ---- the Fungus Queen
await heal();
await ztp(0, -66, Math.PI);
await skipCine(25000);
check('the Queen wakes → boss fight', await reach('c6_boss', 10000));
check('boss is the Fungus Queen, phase I, three Spore Hearts, fenced garden', await ev(() => { const g = window.__battles.game; return g.boss?.kind === 'queen' && g.boss.phase === 1 && g.boss.hearts.length === 3 && g.bossFight && g.col.extraBound?.r < 30 && g.spored.locked; }));
check('Queen music', (await music()) === 'queen1');
await S('c6-queen1');
await until(() => window.__battles.game.boss.hearts.every((h) => !h.untargetable), null, 10000).catch(() => {});
const sh1 = await ev(() => {
  const g = window.__battles.game, bo = g.boss;
  bo.iframes = 0;
  const hp = bo.hp;
  bo.receive({ attacker: g.player, dmg: 100, poise: 0, knock: 0, dir: new (g.player.pos.constructor)(0, 0, 1), type: 'heavy' });
  return { lost: hp - bo.hp, shielded: bo.shielded };
});
check('the Spore Hearts shield her (a fifth of the damage)', sh1.shielded && sh1.lost > 0 && sh1.lost <= 21, JSON.stringify(sh1));
await ev(() => { const g = window.__battles.game; for (const h of g.boss.hearts) { h.iframes = 0; g.debugDamage(h, 9999); } });
await wait(600);
check('breaking all three hearts makes her wilt', await ev(() => { const bo = window.__battles.game.boss; return bo.wiltT > 0 && !bo.shielded; }));
check('achievement: Heartbreaker', await ach('hearts'));
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; g.debugDamage(bo, Math.ceil((bo.hp - bo.maxHp * 0.6) / 1.5) + 5); });
await skipCine(20000);
await wait(800);
const sc = await ev(() => {
  const g = window.__battles.game, bo = g.boss;
  const ph = bo.phase;
  bo.move = null;
  for (let i = 0; i < 4; i++) { bo.iframes = 0; bo.receive({ attacker: g.player, dmg: 10, poise: 0, knock: 0, dir: new (g.player.pos.constructor)(0, 0, 1), type: 'energy' }); }
  return { ph, stunned: bo.state === 'stunned' };
});
check('phase II: uprooted; four energy hits scorch her into a stagger', sc.ph === 2 && sc.stunned, JSON.stringify(sc));
check('Queen music phase II', (await music()) === 'queen2');
await S('c6-queen2');
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; g.debugDamage(bo, Math.ceil(bo.hp - bo.maxHp * 0.3)); });
await skipCine(20000);
await wait(800);
check('phase III: rooted again', await ev(() => window.__battles.game.boss.phase === 3));
await ev(() => { const bo = window.__battles.game.boss; bo.setState('idle'); bo.move = null; bo.bloomCd = 0; });
await until(() => !!window.__battles.game.boss.bloom, null, 15000).catch(() => {});
check('the Great Bloom opens three buds', await ev(() => { const bo = window.__battles.game.boss; return !!bo.bloom && bo.buds.length === 3; }));
check('Queen music phase III', (await music()) === 'queen3');
await S('c6-bloom');
await until(() => window.__battles.game.boss.buds.every((h) => !h.untargetable), null, 10000).catch(() => {});
await ev(() => { const g = window.__battles.game; for (const h of g.boss.buds) { h.iframes = 0; g.debugDamage(h, 9999); } });
await wait(500);
check('breaking the buds interrupts the Bloom (stunned, double damage)', await ev(() => { const bo = window.__battles.game.boss; return !bo.bloom && bo.bloomStunT > 0 && bo.state === 'stunned'; }));
check('achievement: Nipped in the Bud', await ach('bloombreak'));
// a Bloom that finishes: a Lumen Spring in the garden shelters you
await heal();
await ztp(-15, -68, Math.PI);
const shelter = await ev(async () => {
  const g = window.__battles.game, bo = g.boss;
  bo.setState('idle'); bo.stunT = 0; bo.bloomStunT = 0; bo.move = null;
  bo.startBloom();
  bo.bloom.t = bo.bloom.dur - 0.05;
  const hp = g.player.hp;
  for (let i = 0; i < 60 && bo.bloom; i++) await new Promise((r) => setTimeout(r, 100));
  return { done: !bo.bloom, lost: hp - g.player.hp, inSpring: g.spored.inSpring(g.player.pos) };
});
check('a Bloom that completes does not hurt you in a Lumen Spring', shelter.done && shelter.inSpring && shelter.lost < 5, JSON.stringify(shelter));
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; g.player.hp = g.player.maxHp; g.debugDamage(bo, 99999); });
await skipCine(20000);
await until(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'), null, 20000).catch(() => {});
check('choice appears after the Queen', await ev(() => !!document.querySelector('.choice') && window.__battles.game.mission.step === 'c6_choice'));
await S('c6-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !window.__battles.game.choices.queen));
await p.click('.choice [data-o="1"]');
await wait(500);
check('choice recorded (cure): spore immunity, Gavin has doubts', await ev(() => { const a = window.__battles, g = a.game; return g.choices.queen === 'cure' && g.choices.gavinTrust === 'doubted' && a.profile.data.choices.queen === 'cure' && g.unlocks.sporeImmune && a.profile.data.sporeImmune; }));
await skipCine(25000);
await until(() => window.__battles.state === 'modal' && /CHAPTER 6 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent), null, 25000).catch(() => {});
check('chapter 6 end card', await ev(() => window.__battles.profile.data.chapter6Complete && window.__battles.game.mission.step === 'complete' && /CHAPTER 6 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent)));
check('achievements: queen, chapter6, cure_queen', await ev(() => { const a = window.__battles.profile.data.achievements; return ['queen', 'chapter6', 'cure_queen', 'spored', 'firestarter', 'unwrapped', 'rootgate', 'hearts', 'bloombreak'].every((k) => a[k]); }));
await S('c6-endcard');
check('the Chapter 6 end card offers Chapter 7', await ev(() => /Continue to Chapter 7/.test(document.querySelector('.modal:not(#pause) [data-i="0"]')?.textContent || '')));
await p.click('.modal:not(#pause) [data-i="1"]');
await wait(800);
check('keep exploring: the world healed, the Queen at her throne, Gavin at the camp, gate home', await ev(() => { const g = window.__battles.game, S = g.spored; return window.__battles.state === 'playing' && S.inside && !S.locked && !g.boss && S.healed && S.npcState.queen === 'throne' && S.npcState.gavin === 'camp' && g.secrets.items.find((i) => i.id === 'sporeGateHome').active(); }));
check('spore immunity: no spore meter any more', await ev(() => window.__battles.game.spore == null && document.querySelector('#hud .bar.spore').classList.contains('hidden')));
check('HUD shows four friends (Spencer, Paisley, Boadie, Gavin)', await ev(() => document.querySelectorAll('#hud .assists .as').length === 4));
await calm();
await ztp(0, 60, Math.PI);
await wait(400);
await press('Digit6');
await wait(300);
check('press 6 → Gavin throws a Mystery Box', await ev(() => { const g = window.__battles.game; return !!g.assists.box && g.assists.cd.gavin > 0; }));
await until(() => !window.__battles.game.assists.box, null, 15000).catch(() => {});
check('the box opens with one of five results', await ev(() => { const a = window.__battles; return !a.game.assists.box && (a.profile.data.boxResults || []).length >= 1 && ['confetti', 'snacks', 'spring', 'decoy', 'chicken'].includes(a.game.assists.lastBox); }));
await S('c6-box');
await killAll();

// ---- save / quit / continue
await calm();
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
check('continue restores chapter 6 state in the Spored Universe', await ev(() => { const g = window.__battles.game, S = g.spored; return g.chapter === 6 && g.mission.step === 'complete' && S.inside && S.healed && g.choices.queen === 'cure' && g.choices.hand === 'bind' && g.assists.has('gavin') && S.npcState.queen === 'throne'; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 6
await p.click('[data-id=characters]'); await wait(400);
check('character collection: Gavin is a friend assist, the Fungus Queen a boss', await ev(() => /Friend assist|Assist/i.test(document.querySelector('#screen [data-id=gavin]')?.textContent || '') && /Boss variant/.test(document.querySelector('#screen [data-id=fungusqueen]')?.textContent || '')));
await p.click('#screen [data-id=fungusqueen]'); await wait(800);
check('a 3D preview of the Fungus Queen', await ev(() => window.__battles.game.previews?.fungusqueen?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- sandbox in the Queen's Garden
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers the Queen, sporelings, Cap Knights and spitters', await ev(() => !!document.querySelector('select[data-k=boss] option[value=queen]') && ['sporeling', 'capKnight', 'spitter'].every((k) => !!document.querySelector(`input[data-k=${k}]`))));
await p.selectOption('#screen select[data-k=boss]', 'queen');
await p.selectOption('#screen select[data-k=bossPhase]', '3');
await ev(() => { for (const [k, v] of [['capKnight', '1'], ['spitter', '1'], ['glitchling', '0'], ['sentry', '0']]) { const i = document.querySelector(`#screen input[data-k=${k}]`); i.value = v; i.dispatchEvent(new Event('input')); } });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(2500);
check('sandbox: the Queen in phase III in her garden, a Cap Knight and a spitter', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.spored.inside && g.boss?.kind === 'queen' && g.boss.phase === 3 && g.actors.some((a) => a.type === 'capKnight' && a.alive) && g.actors.some((a) => a.isSpitter && a.alive); }));
await S('c6-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- free roam starting in the Spored Universe
await p.click('[data-id=multiverse]'); await wait(300);
check('the Spored Universe is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=spored]')));
await p.click('#screen [data-zone=spored]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the Spored Universe, healed, with the way open', await ev(() => { const g = window.__battles.game, S = g.spored; return g.mode === 'freeroam' && S.inside && g.unlocks.spored && S.burn.w1.burned && S.gateOpen && S.healed && S.npcState.gavin === 'camp' && g.assists.has('gavin'); }));
await ev(() => { const g = window.__battles.game; g.encounterT = 0; g.debugTeleport(420 - 30, null, 420 + 40, Math.PI); });
await wait(2500);
check('free roam: things crawl out from under the caps', await ev(() => { const g = window.__battles.game; return !!g.encounter && g.actors.some((a) => (a.type === 'sporeling' || a.isSpitter || a.type === 'capKnight') && a.alive); }));
await S('c6-freeroam');
const cap = await ev(() => {
  const g = window.__battles.game, pl = g.player;
  const e = g.spawnEnemy('capKnight', pl.pos.clone().add(new (pl.pos.constructor)(0, 0, -4)), {});
  e.yaw = 0; e.syncRig();
  const dir = new (pl.pos.constructor)(0, 0, -1);
  e.iframes = 0;
  let hp = e.hp;
  e.receive({ attacker: pl, dmg: 40, poise: 0, knock: 0, dir, type: 'light' });
  const front = hp - e.hp;
  e.iframes = 0; e.hitstop = 0; hp = e.hp;
  e.receive({ attacker: pl, dmg: 10, poise: 0, knock: 0, dir, type: 'energy' });
  e.iframes = 0; e.hitstop = 0; hp = e.hp;
  e.receive({ attacker: pl, dmg: 40, poise: 0, knock: 0, dir, type: 'light' });
  return { front, lit: e.burnT > 0, afterLit: hp - e.hp };
});
check('a Cap Knight\'s cap turns light hits from the front until energy sets it alight', cap.front <= 14 && cap.lit && cap.afterLit >= 40, JSON.stringify(cap));
await killAll();
await calm();
await ev(() => window.__battles.game.spored.travel('city'));
await wait(1500);
check('the gate takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.spored.inside && g.city.group.visible && g.col.floor === 0 && g.player.pos.z < 100 && g.player.pos.x < 100; }));

const fps = await ev(() => window.__battles.engine.fps);
console.log(`\nfps (software renderer): ${fps.toFixed(1)}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
console.log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].slice(0, 20).join('\n') : 'none');
await b.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
