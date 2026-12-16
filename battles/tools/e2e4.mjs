/**
 * Chapter 4 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ Chapter 3 choice) → opening (skip) → draft gate → the
 *   Forgotten Dimension → render a wireframe bridge with a real energy blast →
 *   Nulls (immune until rendered) → Spencer's cage and save nodes → friend
 *   assist (drone) → Paisley's mirages → the camp → Boadie's ward defence
 *   (ward breaks and rebuilds) → save/load inside the zone → the Storm Sand
 *   King (burrow, storm eye + shield, ward assist, Sandfall shelter) → the
 *   choice → end card → collectibles and the TODO secret → save/quit/continue
 *   → menus → sandbox in the Deleted Desert → free roam in the zone.
 * Test hooks (debugDamage / debugTeleport / flushTalk / a shorter ward timer)
 * only shorten fights and walks; every step transition runs through the real
 * mission code.
 * Usage: node tools/e2e4.mjs [url] [outDir]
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
// Nulls are immune until rendered: the helper renders them first, like an energy hit would
const killAll = async () => {
  for (let i = 0; i < 8; i++) {
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isElite && !x.isAnchor && !x.isBossPart)) { a.untargetable = false; a.spawnT = 0; a.iframes = 0; if (a.dig) { a.dig = null; a.rig.root.visible = true; } a.renderNow?.(); g.debugDamage(a, 9999); } return g.enemiesAlive(); });
    if (!left) return;
    await wait(400);
  }
};
// teleport to a point in the Forgotten Dimension (coordinates relative to the zone origin)
const ztp = (x, z, yaw = Math.PI, y = null) => ev(([x, z, yaw, y]) => { window.__battles.game.debugTeleport(-420 + x, y, z, yaw); }, [x, z, yaw, y]);
const press = async (key, ms = 90) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
const music = () => ev(() => { const m = window.__battles.music; return m.pending || m.cur?.id || m.wanted; });
const calm = async () => { for (let i = 0; i < 40 && await ev(() => window.__battles.game.inCombat); i++) { await killAll(); await wait(500); } };

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));

// ---- chapter select with the Chapter 3 choice
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 4', await ev(() => !!document.querySelector('[data-ch="4"]')));
await p.click('[data-ch="4"]'); await wait(300);
check('chapter 4 asks for the Chapter 3 choice when none is saved', await ev(() => document.querySelectorAll('[data-fr]').length === 2 && !!document.querySelector('[data-fr=give].sel')));
await p.click('[data-fr=keep]'); await wait(300);
await S('c4-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 4 starts at level 11, keep choice → Corrupted form available', await ev(() => { const g = window.__battles.game; return g.chapter === 4 && g.player.level === 11 && g.unlocks.atomic && g.unlocks.workshop && g.choices.fragment === 'keep' && g.unlocks.corrupted; }));
check('the opening reacts to the Chapter 3 choice', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → draft gate step', await reach('c4_gate'));
check('draft gate is open at the west intersection', await ev(() => { const g = window.__battles.game; return g.forgotten.cityGate.visible && g.secrets.items.find((i) => i.id === 'draftGateCity').active(); }));
await S('c4-gate');

// ---- through the gate (G)
await ev(() => window.__battles.game.debugTeleport(-46, null, 46, -Math.PI * 0.75));
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.forgotten.inside, null, 15000).catch(() => {});
check('G at the gate → Forgotten Dimension', await ev(() => { const g = window.__battles.game; return g.forgotten.inside && g.col.floor < -100 && g.col.edgeGuard && !g.city.group.visible && g.player.pos.x < -400; }));
await skipCine(20000);
check('arrival cutscene → render step', await reach('c4_render'));
check('forgotten music', (await music()) === 'forgotten');
check('achievement: Missing Textures', await ev(() => !!window.__battles.profile.data.achievements.forgotten));
check('the bridge starts as an unsolid wireframe', await ev(() => { const D = window.__battles.game.forgotten.draft('b1'); return !D.on && D.box.disabled && D.wire.visible; }));
await S('c4-arrive');

// ---- render the bridge with a real energy blast
await ztp(0, 86, Math.PI);
await wait(500);
let rendered = false;
for (let i = 0; i < 4 && !rendered; i++) {
  await ev(() => { const pl = window.__battles.game.player; pl.energy = pl.maxEnergy; pl.yaw = Math.PI; window.__battles.game.camera.yaw = Math.PI; });
  await press('KeyE');
  await wait(1800);
  rendered = await ev(() => window.__battles.game.forgotten.draft('b1').on);
}
check('an energy blast renders the wireframe bridge', rendered);
await wait(1500);
check('the rendered bridge is solid', await ev(() => { const D = window.__battles.game.forgotten.draft('b1'); return D.r > 0.6 && !D.box.disabled; }));
check('achievement: Rendered', await ev(() => !!window.__battles.profile.data.achievements.render));
await ztp(0, 65, Math.PI, 12.2);
await wait(1200);
check('you can stand on it', await ev(() => { const pl = window.__battles.game.player; return pl.pos.y > 11.5 && pl.pos.y < 13; }));
await S('c4-bridge');
await ztp(0, 52, Math.PI);
check('across the bridge → Nulls', await reach('c4_nulls', 15000));
await wait(1500);
const nl = await ev(() => {
  const g = window.__battles.game, n = g.actors.find((a) => a.type === 'null' && a.alive);
  if (!n) return null;
  n.spawnT = 0; n.iframes = 0; n.untargetable = false;
  const dir = new (g.player.pos.constructor)(0, 0, 1);
  const hp0 = n.hp;
  const r1 = n.receive({ attacker: g.player, dmg: 20, poise: 0, knock: 0, dir, type: 'heavy' });
  const hp1 = n.hp; n.iframes = 0;
  const r2 = n.receive({ attacker: g.player, dmg: 20, poise: 0, knock: 0, dir, type: 'energy' });
  const rend = n.rendered; n.iframes = 0; n.hitstop = 0;
  const r3 = n.receive({ attacker: g.player, dmg: 20, poise: 0, knock: 0, dir, type: 'light' });
  return { count: g.actors.filter((a) => a.type === 'null' && a.alive).length, r1, same: hp1 === hp0, r2, rend, r3, hp: n.hp, hp0 };
});
check('three Nulls appear', nl?.count >= 3, JSON.stringify(nl));
check('a physical hit passes through an unrendered Null', nl?.r1 === 'immune' && nl.same);
check('energy renders it, then any hit hurts it', nl?.rend && nl.r3 !== 'immune' && nl.hp < nl.hp0);
await S('c4-nulls');
await killAll();
check('Nulls cleared → find who is calling', await reach('c4_cage', 20000));

// ---- Spencer
await ztp(0, 36);
await skipCine(20000);
check('Spencer in his corrupted save → save nodes', await reach('c4_nodes', 10000));
check('Spencer is in the cage', await ev(() => { const F = window.__battles.game.forgotten; return F.npcState.spencer === 'cage' && F.cageClosed && F.npcs.spencer.rig.root.visible; }));
await S('c4-cage');
for (const id of ['n1', 'n2', 'n3']) {
  await ev((id) => window.__battles.game.forgotten.render(id), id);
  await wait(300);
  await killAll();
}
await skipCine(25000);
check('three nodes → Spencer is free → archive step', await reach('c4_toArchive', 20000));
check('Spencer is an assist and sits at the camp', await ev(() => { const g = window.__battles.game, F = g.forgotten; return g.assists.has('spencer') && !F.cageClosed && F.npcState.spencer === 'camp' && F.nodesDone === 3 && g.profile.data.assists.includes('spencer'); }));
check('HUD shows the friend assist chip', await ev(() => document.querySelectorAll('#hud .assists .as').length === 1 && !document.querySelector('#hud .assists').classList.contains('hidden')));
await press('Digit1');
await wait(800);
check('press 1 → Spencer\'s drone joins the fight', await ev(() => { const a = window.__battles.game.assists; return !!a.drone && a.cd.spencer > 0; }));
check('achievement: Little Help', await ev(() => !!window.__battles.profile.data.achievements.assist));
await S('c4-drone');
await press('Digit1');
await wait(300);
check('a recharging friend cannot be called twice', await ev(() => window.__battles.game.assists.uses === 1));

// ---- Paisley
await ev(() => window.__battles.game.forgotten.render('b2'));
await wait(1200);
await ztp(-62, 24, -Math.PI / 2);
await skipCine(20000);
check('four Paisleys → find the real one', await reach('c4_paisley', 10000));
const mi = await ev(() => { const F = window.__battles.game.forgotten; return { on: F.mirage.on, copies: F.mirage.rigs.filter((r) => r.root.visible).length, labels: F.mirage.labels.filter((l) => l.visible).length, real: F.mirage.real }; });
check('three labelled copies and the real Paisley', mi.on && mi.copies === 3 && mi.labels === 4, JSON.stringify(mi));
await S('c4-mirages');
await ev(() => { const F = window.__battles.game.forgotten; F.pickMirage((F.mirage.real + 1) % 4); });
await wait(800);
check('picking a copy breaks it and Nulls come out', await ev(() => { const g = window.__battles.game, F = g.forgotten; return F.mirage.broken.size === 1 && !F.mirage.solved && g.actors.some((a) => a.type === 'null' && a.alive); }));
await ev(() => { const F = window.__battles.game.forgotten; F.pickMirage(F.mirage.real); });
await killAll();
await skipCine(20000);
check('the real Paisley → camp step', await reach('c4_toCamp', 15000));
check('Paisley is an assist', await ev(() => window.__battles.game.assists.has('paisley')));

// ---- the camp
await ev(() => window.__battles.game.forgotten.render('b3'));
await ztp(-77, 5, Math.PI);
await wait(1500);
check('something tries to stop you at the bridge', await ev(() => window.__battles.game.enemiesAlive() >= 2));
await killAll();
await calm();
await ztp(-77, -27, Math.PI);
await skipCine(25000);
check('Jluws and Chaos\'s camp → find Boadie', await reach('c4_toWard', 15000));
check('everyone rescued so far sits at the camp', await ev(() => { const s = window.__battles.game.forgotten.npcState; return ['jluws', 'chaos', 'spencer', 'paisley'].every((id) => s[id] === 'camp') && s.boadie === 'ward'; }));
await S('c4-camp');

// ---- Boadie's ward
await ev(() => window.__battles.game.forgotten.render('b4'));
await ztp(-41, -28, Math.PI / 2);
await skipCine(20000);
check('Boadie → defend the ward', await reach('c4_ward', 10000));
await wait(2000);
const wd = await ev(() => { const g = window.__battles.game, F = g.forgotten; return { post: !!F.post?.alive, dome: F.wardDome.visible, soldiers: g.actors.filter((a) => a.type === 'sandsoldier' && a.alive).length }; });
check('the ward stands and Sand Soldiers come for it', wd.post && wd.dome && wd.soldiers >= 1, JSON.stringify(wd));
await S('c4-ward');
const brk = await ev(async () => {
  const g = window.__battles.game, F = g.forgotten, m = g.mission;
  m.flags.el = 20;
  F.post.receive({ attacker: null, dmg: 500 });
  await new Promise((r) => setTimeout(r, 900));
  return { hp: F.post.hp, el: m.flags.el };
});
check('if the ward breaks, Boadie rebuilds it and the clock slips back', brk.hp === 70 && brk.el < 12, JSON.stringify(brk));
await ev(() => { window.__battles.game.mission.flags.el = 41.8; window.__battles.game.mission.flags.wave = 3; });
for (let i = 0; i < 20 && (await step()) === 'c4_ward'; i++) { await killAll(); await wait(500); }
await skipCine(20000);
check('the line holds → face the King', await reach('c4_toKing', 15000));
check('Boadie is an assist; the ward post is gone', await ev(() => { const g = window.__battles.game; return g.assists.has('boadie') && !g.forgotten.post && !g.actors.some((a) => a.isWardPost); }));

// ---- save / load inside the zone
await calm();
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
await ev(() => { const a = window.__battles, g = a.game; window.__snap4 = g.snapshot(); a.loadSave(window.__snap4); });
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('a save made in the Forgotten Dimension loads there', await ev(() => { const g = window.__battles.game, F = g.forgotten; return g.chapter === 4 && F.inside && g.mission.step === 'c4_toKing' && F.nodesDone === 3 && F.mirage.solved && !F.cageClosed && ['spencer', 'paisley', 'boadie'].every((id) => g.assists.has(id)) && g.player.pos.x < -300 && g.player.pos.y > 10; }));

// ---- the Storm Sand King
await ztp(0, -40, Math.PI);
await skipCine(25000);
check('King intro → boss fight', await reach('c4_boss', 10000));
check('boss is the Storm Sand King, phase I, fenced arena', await ev(() => { const g = window.__battles.game; return g.boss?.kind === 'sandking' && g.boss.phase === 1 && g.bossFight && g.col.extraBound?.r < 30 && g.forgotten.locked; }));
check('King music and boss bar', (await music()) === 'king1' && await ev(() => document.querySelector('.bossbar').classList.contains('king')));
const bur = await ev(() => {
  const g = window.__battles.game, bo = g.boss; bo.spawnT = 0; bo.move = null;
  bo.burrow();
  const was = bo.burrowed;
  const r = bo.receive({ attacker: g.player, dmg: 10, poise: 0, knock: 0, dir: new (g.player.pos.constructor)(0, 0, 1), type: 'heavy' });
  return { was, now: bo.burrowed, state: bo.state, r };
});
check('a heavy hit drags him out of the sand and stuns him', bur.was && !bur.now && bur.state === 'stunned', JSON.stringify(bur));
check('achievement: Unearthed', await ev(() => !!window.__battles.profile.data.achievements.unearthed));
await S('c4-king1');
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; g.debugDamage(bo, Math.ceil(bo.hp - bo.maxHp * 0.6)); });
await skipCine(20000);
await wait(1000);
const ph2 = await ev(() => {
  const g = window.__battles.game, bo = g.boss;
  bo.exposedT = 0; bo.iframes = 0; bo.state = 'idle';
  // stand him outside the Eye: the storm shields him
  bo.eye.pos.set(bo.arena.x + 12, bo.eye.pos.y, bo.arena.z); bo.pos.set(bo.arena.x - 12, bo.pos.y, bo.arena.z);
  const hp = bo.hp;
  bo.receive({ attacker: g.player, dmg: 100, poise: 0, knock: 0, dir: new (g.player.pos.constructor)(0, 0, 1), type: 'heavy' });
  return { phase: bo.phase, eye: !!bo.eye, storm: g.forgotten.stormTarget, lost: hp - bo.hp, tornadoes: bo.tornadoes.length };
});
check('phase II: the storm, the Eye and tornadoes', ph2.phase === 2 && ph2.eye && ph2.storm === 1 && ph2.tornadoes >= 1, JSON.stringify(ph2));
check('the storm shields him outside the Eye', ph2.lost > 0 && ph2.lost <= 26, JSON.stringify(ph2));
check('King music phase II', (await music()) === 'king2');
const storm = await ev(async () => {
  const g = window.__battles.game, bo = g.boss, pl = g.player;
  bo.eye.vel.set(0, 0, 0); bo.eye.turnT = 99;
  g.debugTeleport(bo.eye.pos.x - 13, null, bo.eye.pos.z);
  pl.hp = pl.maxHp;
  await new Promise((r) => setTimeout(r, 2500));
  return { lost: pl.maxHp - pl.hp };
});
check('the storm grinds you down outside the Eye', storm.lost > 0, JSON.stringify(storm));
await press('Digit3');
await wait(800);
check('press 3 → Boadie\'s Ward covers you', await ev(() => { const g = window.__battles.game; return !!g.assists.ward && g.player.wardMul < 1 && g.assists.wardCovers(g.player.pos); }));
await S('c4-king2');
await ev(() => { const g = window.__battles.game; g.assists.clearActive(); const bo = g.boss; bo.iframes = 0; bo.exposedT = 1; g.debugDamage(bo, Math.ceil((bo.hp - bo.maxHp * 0.3) / 1.5) + 5); });
await skipCine(20000);
await wait(1000);
check('phase III: the hourglass turns', await ev(() => { const g = window.__battles.game, bo = g.boss; return bo.phase === 3 && bo.sandfallT > 0 && !bo.eye; }));
const shel = await ev(async () => {
  const g = window.__battles.game, bo = g.boss, F = g.forgotten, pl = g.player;
  F.render('sh1');
  await new Promise((r) => setTimeout(r, 1500));
  g.debugTeleport(-420, null, -40, Math.PI);
  pl.hp = pl.maxHp;
  bo.sandfallT = 0.05;
  await new Promise((r) => setTimeout(r, 1500));
  return { sheltered: F.sheltered(pl.pos), hp: pl.hp, max: pl.maxHp, exposed: bo.exposedT };
});
check('a rendered shelter keeps the Sandfall off you', shel.hp === shel.max && shel.exposed > 0, JSON.stringify(shel));
check('achievement: Any Port in a Storm', await ev(() => !!window.__battles.profile.data.achievements.shelter));
const open = await ev(async () => {
  const g = window.__battles.game, bo = g.boss, pl = g.player;
  g.debugTeleport(-420 + 10, null, -58, Math.PI);
  pl.hp = pl.maxHp; pl.iframes = 0;
  bo.exposedT = 0; bo.sandfallT = 0.05;
  await new Promise((r) => setTimeout(r, 1500));
  return { hp: pl.hp, max: pl.maxHp };
});
check('caught in the open, Sandfall takes a big bite', open.hp <= open.max * 0.65, JSON.stringify(open));
await S('c4-king3');
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; bo.exposedT = 0; g.player.hp = g.player.maxHp; g.debugDamage(bo, 99999); });
await skipCine(20000);
await until(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'), null, 20000).catch(() => {});
check('choice appears after the King', await ev(() => !!document.querySelector('.choice') && window.__battles.game.mission.step === 'c4_choice'));
await S('c4-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !window.__battles.game.choices.king));
await p.click('.choice [data-o="0"]');
await wait(500);
check('choice recorded (ally) and the King is a friend assist', await ev(() => { const a = window.__battles, g = a.game; return g.choices.king === 'ally' && a.profile.data.choices.king === 'ally' && g.assists.has('king') && a.profile.data.assists.includes('king'); }));
await skipCine(25000);
await until(() => window.__battles.state === 'modal' && /CHAPTER 4 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent), null, 25000).catch(() => {});
check('chapter 4 end card', await ev(() => window.__battles.profile.data.chapter4Complete && window.__battles.game.mission.step === 'complete' && /CHAPTER 4 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent)));
check('achievements: sandking, chapter4, ally_king', await ev(() => { const a = window.__battles.profile.data.achievements; return ['sandking', 'chapter4', 'ally_king', 'forgotten', 'render', 'assist', 'unearthed', 'shelter'].every((k) => a[k]); }));
await S('c4-endcard');
await p.click('.modal:not(#pause) [data-i="0"]');
await wait(800);
check('keep exploring: the camp, the shortcut rendered, gate home open', await ev(() => { const g = window.__battles.game, F = g.forgotten; return window.__battles.state === 'playing' && F.inside && !F.locked && !g.boss && F.draft('b5').on && !F.draft('b5').locked && ['spencer', 'paisley', 'boadie', 'jluws', 'chaos'].every((id) => F.npcState[id] === 'camp') && g.secrets.items.find((i) => i.id === 'draftGateFd').active(); }));
check('HUD shows four friends', await ev(() => document.querySelectorAll('#hud .assists .as').length === 4));
await press('Digit4');
await wait(800);
check('press 4 → the King\'s Sandstorm', await ev(() => !!window.__battles.game.assists.storm));

// ---- collectibles and the TODO secret
await ztp(-93, 2, 0, 13.2);
await wait(1200);
check('a Lost Save File is collected', await ev(() => window.__battles.game.forgotten.savesFound === 1));
await ev(() => { const g = window.__battles.game; g.secrets.use(g.secrets.items.find((i) => i.id === 'fdmem_party')); });
await wait(600);
check('an Abandoned Memory replays', await ev(() => { const F = window.__battles.game.forgotten; return F.memoriesViewed === 1 && !!F.playing; }));
await S('c4-memory');
await ev(() => window.__battles.game.flushTalk());
await ev(() => window.__battles.game.forgotten.render('b6'));
await wait(1500);
await ztp(-112, 37, 0);
await wait(800);
await press('KeyG');
await wait(800);
check('the TODO note (secret)', await ev(() => !!window.__battles.profile.data.achievements.secret_todo));
await S('c4-todo');
await p.keyboard.press('Escape'); await wait(400);
await ev(() => { if (window.__battles.menus.modalOpen) window.__battles.menus.closeModal?.(); });
await wait(300);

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
check('continue restores chapter 4 state in the zone', await ev(() => { const g = window.__battles.game, F = g.forgotten; return g.chapter === 4 && g.mission.step === 'complete' && F.inside && g.choices.king === 'ally' && g.choices.fragment === 'keep' && g.assists.list().length === 4 && F.savesFound === 1 && F.memoriesViewed === 1; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 4
await p.click('[data-id=characters]'); await wait(400);
check('character collection lists the friends as assists', await ev(() => /Friend assist/.test(document.querySelector('#screen [data-id=spencer]')?.textContent || '') && /Boss variant/.test(document.querySelector('#screen [data-id=sandking]')?.textContent || '')));
await p.click('#screen [data-id=paisley]'); await wait(800);
check('a 3D preview of Paisley', await ev(() => window.__battles.game.previews?.paisley?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- sandbox in the Deleted Desert
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers the King, Nulls, Sand Soldiers and assists', await ev(() => !!document.querySelector('select[data-k=boss] option[value=king]') && !!document.querySelector('input[data-k=null]') && !!document.querySelector('input[data-k=sandsoldier]') && !!document.querySelector('input[data-k=assists]')));
await p.selectOption('#screen select[data-k=boss]', 'king');
await p.selectOption('#screen select[data-k=bossPhase]', '2');
await ev(() => { const i = document.querySelector('#screen input[data-k=null]'); i.value = '2'; i.dispatchEvent(new Event('input')); });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(2500);
check('sandbox: the King in phase II in the desert, Nulls, friends callable', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.forgotten.inside && g.boss?.kind === 'sandking' && g.boss.phase === 2 && g.actors.some((a) => a.type === 'null' && a.alive) && g.assists.list().length === 4; }));
await S('c4-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- free roam starting in the Forgotten Dimension
await p.click('[data-id=multiverse]'); await wait(300);
check('Forgotten Dimension is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=forgotten]')));
await p.click('#screen [data-zone=forgotten]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the zone with everyone at the camp', await ev(() => { const g = window.__battles.game, F = g.forgotten; return g.mode === 'freeroam' && F.inside && g.unlocks.forgotten && F.nodesDone === 3 && F.npcState.boadie === 'camp' && g.assists.list().length === 4; }));
await ev(() => { const g = window.__battles.game; g.forgotten.render('b1'); });
await wait(1200);
await ev(() => { const g = window.__battles.game; g.encounterT = 0; g.debugTeleport(-420, null, 40, Math.PI); });
await wait(2500);
check('free roam: unrendered things load in (Null encounter)', await ev(() => { const g = window.__battles.game; return !!g.encounter && g.actors.some((a) => a.type === 'null' && a.alive); }));
await S('c4-freeroam');
await killAll();
await calm();
await ev(() => window.__battles.game.forgotten.travel('city'));
await wait(1500);
check('the gate takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.forgotten.inside && g.city.group.visible && g.col.floor === 0 && g.player.pos.x > -60; }));

const fps = await ev(() => window.__battles.engine.fps);
console.log(`\nfps (software renderer): ${fps.toFixed(1)}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
console.log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].slice(0, 20).join('\n') : 'none');
await b.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
