/**
 * Chapter 11 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ how Chapter 10 ended) → opening (skip) → the beam on the
 *   east road → the Ascent (arrival skip) → a Level Well → Level Gate III read
 *   through Omnipotent God's level → a Limiter (damage cap, level lock) → a
 *   Hollow Crown (stolen levels come back) → the Cap Field and its pylon →
 *   gates VI/IX/XII → the Summit → the Limit (Phase I cap, Phase II Cap Pylons
 *   hold you at Maximum Power, Phase III: let go → the Forgotten God — Erase,
 *   Unseen Step, a Forgotten Strike, UNWRITE, Fading, UNMEASURED, Re-measure
 *   broken) → the choice → end card → free roam extras → save/quit/continue →
 *   menus → sandbox at the Summit → free roam in the Ascent → the "shatter" branch.
 * Test hooks (debugDamage / debugTeleport / director.skip) only shorten fights
 * and walks; every step transition in the first run goes through the real
 * mission code.
 * Usage: node tools/e2e11.mjs [url] [outDir]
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
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isBossPart && !x.isPylon)) { a.untargetable = false; a.phased = false; a.spawnT = 0; a.iframes = 0; if (a.isTri) a.shatter(); else { a.hp = 1; g.debugDamage(a, 99999); } } return g.enemiesAlive((a) => !a.isPylon); });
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
const boss = () => ev(() => { const b = window.__battles.game.boss; return b ? { kind: b.kind, phase: b.phase, hp: b.hp, max: b.maxHp, alive: b.alive, trans: b.transitioning, pylons: b.pylonsUp, move: b.move?.name || null } : null; });
// the Limit caps hits, so the test sets its health just above a threshold and lands one more hit
const bossTo = async (frac) => {
  for (let i = 0; i < 40; i++) {
    const r = await ev((frac) => { const g = window.__battles.game, b = g.boss; if (!b || !b.alive) return 'gone'; if (g.director.active || b.transitioning) return 'busy'; if (b.hp <= b.maxHp * frac + 1) return 'done'; b.iframes = 0; b.hp = Math.min(b.hp, Math.ceil(b.maxHp * frac) + 20); g.debugDamage(b, 200); return 'hit'; }, frac);
    if (r !== 'hit') return r;
    await wait(150);
  }
  return 'timeout';
};
const A = (fn, arg) => ev(fn, arg);
const toSpot = (name, dz = 0) => ev(([name, dz]) => { const g = window.__battles.game, s = g.ascent.spot(name); g.debugTeleport(s.x, s.y + 0.2, s.z + dz, Math.PI); }, [name, dz]);
const omni = (lvl) => ev((lvl) => { const g = window.__battles.game, pl = g.player; if (pl.form !== 'omnigod') pl.setForm('omnigod'); pl.omniLevel = lvl; pl.syncCrown?.(); pl.energy = pl.maxEnergy; }, lvl);

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));
check('menu footer lists Chapters 1–12', await ev(() => /Chapters 1–12/.test(document.querySelector('.menu-footer')?.textContent || '') && /Beyond Omnipotence/.test(document.querySelector('.menu-footer')?.textContent || '')));

// ---- chapter select with how Chapter 10 ended
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 11', await ev(() => !!document.querySelector('[data-ch="11"]')));
await p.click('[data-ch="11"]'); await wait(300);
check('chapter 11 asks how Chapter 10 ended (promise by default)', await ev(() => document.querySelectorAll('[data-c10]').length === 2 && !!document.querySelector('[data-c10=promise].sel')));
await S('c11-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 11 starts at level 32 with Omnipotent God and every earlier choice filled in', await ev(() => { const g = window.__battles.game, c = g.choices; return g.chapter === 11 && g.player.level === 32 && c.ch10 === 'promise' && c.ch9 === 'recruit' && c.ch8 === 'remember' && g.unlocks.omnigod && g.unlocks.lostsave && !g.unlocks.forgottenGod && g.upgrades.earned >= 960; }));
check('the opening plays', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → beam step', await reach('c11_gate'));
check('the beam stands on the east road', await ev(() => { const g = window.__battles.game; return g.unlocks.ascent && g.ascent.cityGate.visible && g.secrets.items.find((i) => i.id === 'asGateCity').active(); }));
await S('c11-gate');

// ---- into the beam (G)
await ev(() => { const g = window.__battles.game, it = g.secrets.items.find((i) => i.id === 'asGateCity'); g.debugTeleport(it.pos.x + 1.2, null, it.pos.z - 1.2, Math.PI * 1.25); });
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.ascent.inside, null, 15000).catch(() => {});
check('G in the beam → the Ascent, above the sky', await ev(() => { const g = window.__battles.game; return g.ascent.inside && !g.city.group.visible && g.player.pos.y > 400; }));
await skipAll(() => window.__battles.game.mission.step === 'c11_climb' && !window.__battles.game.director.active);
check('arrival → open-the-gates step', await reach('c11_climb'));
check('achievement: the Ascent; ascent music', (await ach('ascent')) && /ascent/.test(await music() || ''));
check('the Ascent rules: Omnipotent God drains half and levels twice as fast; a Cap Pylon stands', await ev(() => { const g = window.__battles.game; return g.omniDrainMul() === 0.5 && g.omniGainMul() === 2 && g.ascent.pylon?.alive && g.ascent.gatesOpen === 0; }));
await S('c11-ascent');

// ---- a Level Well
await calm();
await ev(() => { const g = window.__battles.game; g.player.energy = 10; });
await toItem('asWell0'); await wait(500);
await press('KeyG'); await wait(600);
check('a Level Well refills energy (achievement)', await ev(() => window.__battles.game.player.energy >= window.__battles.game.player.maxEnergy - 1) && await ach('well'));

// ---- Level Gate III reads Omnipotent God's level
await toSpot('tier1');
await omni(2);
await wait(2500);
check('Gate III stays shut at Level 2', await ev(() => !window.__battles.game.ascent.gates[0].open));
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.ascent.gatesOpen >= 1)); i++) { await killAll(); await omni(3); await wait(400); }
check('Omnipotent God at Level 3 opens Gate III (achievement)', await ev(() => window.__battles.game.ascent.gates[0].open) && await ach('gate3'));
await skipAll();
await killAll();

// ---- a Limiter and a Hollow Crown (tier 2 trials)
await toSpot('tier2');
await until(() => window.__battles.game.actors.some((a) => a.type === 'limiter' && a.alive), null, 20000).catch(() => {});
check('the Sixth Level trial brings a Limiter and a Hollow Crown', await ev(() => { const g = window.__battles.game; return g.actors.some((a) => a.type === 'limiter' && a.alive) && g.actors.some((a) => a.type === 'hollowCrown' && a.alive); }));
await omni(6);
await ev(() => { const g = window.__battles.game, l = g.actors.find((a) => a.type === 'limiter' && a.alive); l.pos.set(g.player.pos.x + 2, g.player.pos.y + 1.6, g.player.pos.z); l.vel?.set(0, 0, 0); });
await wait(200);
check('inside a Limiter\'s ring the level is locked', await ev(() => { const g = window.__battles.game, pl = g.player; return g.levelLocked(pl) && g.omniLevelCap(pl) === pl.omniLevel; }));
check('a Limiter caps every hit at 35', await ev(() => { const g = window.__battles.game, l = g.actors.find((a) => a.type === 'limiter' && a.alive); l.iframes = 0; const h0 = l.hp; g.debugDamage(l, 500); const d = h0 - l.hp; return d > 0 && d <= 35; }));
check('a Hollow Crown steals a level', await ev(() => { const g = window.__battles.game, pl = g.player, c = g.actors.find((a) => a.type === 'hollowCrown' && a.alive); pl.omniLevel = 6; c.onLandedHit(pl); return pl.omniLevel === 5 && c.stolen === 1; }));
await ev(() => { const g = window.__battles.game, c = g.actors.find((a) => a.type === 'hollowCrown' && a.alive); c.iframes = 0; c.hp = 1; g.debugDamage(c, 999); });
await wait(300);
check('breaking it gives the level back (achievement)', await ev(() => window.__battles.game.player.omniLevel === 6) && await ach('crowns_back'));
await killAll();
check('achievement: a Limiter destroyed', await ach('limiter'));

// ---- the Cap Field
await ev(() => { const g = window.__battles.game, py = g.ascent.pylon; g.debugTeleport(py.pos.x + 2.5, py.pos.y + 0.5, py.pos.z, Math.PI); });
await omni(9);
await wait(300);
check('in the Cap Field Omnipotent God is capped at Level 6', await ev(() => { const g = window.__battles.game; return g.ascent.inField(g.player.pos) && g.omniLevelCap(g.player) === 6; }));
await ev(() => { const g = window.__battles.game, py = g.ascent.pylon; py.iframes = 0; g.debugDamage(py, 99999); });
await wait(300);
check('breaking the Cap Pylon lifts the field (achievement)', await ev(() => { const g = window.__battles.game; return !g.ascent.inField(g.player.pos) && g.omniLevelCap(g.player) === 12; }) && await ach('pylon'));

// ---- gates VI and IX, then XII read at the top
await ev(() => window.__battles.game.ascent.openGate(2));
await wait(500);
await skipAll(() => !window.__battles.game.director.active && window.__battles.game.ascent.gatesOpen === 3);
check('gates VI and IX (achievements)', (await ach('gate6')) && (await ach('gate9')));
await toSpot('tier4');
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.ascent.gatesOpen >= 4)); i++) { await killAll(); await omni(12); await wait(400); }
check('Omnipotent God at Level 12 opens Gate XII (achievement)', await ev(() => window.__battles.game.ascent.gatesOpen === 4) && await ach('gate12'));
await skipAll(() => window.__battles.game.mission.step === 'c11_summit' && !window.__battles.game.director.active);
check('→ climb to the Summit', await reach('c11_summit'));
await ev(() => { const g = window.__battles.game, pl = g.player; pl.setForm('base'); });

// ---- the Summit and the Limit
await calm();
await toSpot('summit');
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.mission.step === 'c11_boss' && !window.__battles.game.director.active);
check('the Limit descends (Phase I)', await ev(() => { const g = window.__battles.game, b = g.boss; return g.mission.step === 'c11_boss' && b?.kind === 'limit' && b.phase === 1 && g.bossFight; }));
check('boss music (Limit I)', /limit1/.test(await music() || ''));
await S('c11-limit');
let capOk = false;
for (let i = 0; i < 6 && !capOk; i++) { capOk = await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; const h0 = b.hp; g.debugDamage(b, 1500); const d = h0 - b.hp; return d > 0 && d <= 60; }); await wait(200); }
check('Phase I: no hit deals more than 60', capOk);
await heal();
check('→ Phase II', await bossTo(0.66) !== 'timeout');
await skipAll(() => { const b = window.__battles.game.boss; return b?.phase === 2 && !b.transitioning && !window.__battles.game.director.active; });
check('Phase II: three Cap Pylons; Limit II music', await ev(() => window.__battles.game.boss.pylonsUp === 3) && /limit2/.test(await music() || ''));
await omni(8);
await wait(800);
check('while a Cap Pylon stands nothing above Maximum Power holds', await ev(() => { const g = window.__battles.game; return g.formCapped() && g.player.form === 'maxpower'; }));
const hitBoss = () => ev(() => { const g = window.__battles.game, b = g.boss, pl = g.player; pl.setForm('maxpower'); b.iframes = 0; b.guardT = 0; const h0 = b.hp; g.debugDamage(b, 100); return h0 - b.hp; });
const dCapped = await hitBoss();
await ev(() => { const g = window.__battles.game; for (const py of g.boss.pylons) if (py.alive) { py.iframes = 0; g.debugDamage(py, 99999); } });
await wait(500);
check('pylons broken → the cap is lifted', await ev(() => { const g = window.__battles.game; return g.boss.pylonsUp === 0 && !g.formCapped(); }));
await wait(300);
const dFree = await hitBoss();
check('while the pylons stood the Limit took half damage', dCapped > 0 && Math.abs(dFree / dCapped - 2) < 0.15, `${dCapped} vs ${dFree}`);
await heal();
check('→ Phase III', await bossTo(0.33) !== 'timeout');
await skipAll(() => { const b = window.__battles.game.boss; return b?.phase === 3 && !b.transitioning && !window.__battles.game.director.active; });
check('Colton lets go: the Forgotten God (achievement), Limit III music', await ev(() => { const g = window.__battles.game, pl = g.player; return pl.form === 'forgottengod' && g.unlocks.forgottenGod && window.__battles.profile.data.forgottenGodForm && pl.fgCrown; }) && (await ach('forgotten_god')) && /limit3/.test(await music() || ''));
await S('c11-forgottengod');
check('UNMEASURED: nothing can make the Forgotten God forget', await ev(() => window.__battles.game.forgetting.forget('dodge', 10) === null));
check('the HUD lists the Forgotten God kit', await ev(() => /ERASE|Erase/.test(document.body.textContent) && /UNWRITE|Unwrite/.test(document.body.textContent)));
// Erase
await ev(() => { const g = window.__battles.game, b = g.boss, pl = g.player; b.move = null; b.stagger?.(3); g.debugTeleport(b.pos.x, b.pos.y + 0.3, b.pos.z + 4, Math.PI); pl.lockTarget = b; pl.energy = pl.maxEnergy; pl.startErase(); });
await wait(1500);
check('ERASE strips the Limit\'s ceiling', await ev(() => { const g = window.__battles.game, b = g.boss; return b.erasedUntil > g.time && b.ceilingOff > 0 && (window.__battles.profile.data.stats.erased || 0) >= 1; }));
check('the Forgotten God hits past the cap', await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; const h0 = b.hp; g.debugDamage(b, 300); return h0 - b.hp > 60; }));
// Unseen Step → Forgotten Strike
const fade0 = await ev(() => window.__battles.game.player.fadeT);
await ev(() => window.__battles.game.player.startUnseen());
check('Unseen Step: untargetable', await ev(() => window.__battles.game.player.untargetable));
await until(() => window.__battles.game.player.strikeReady, null, 8000).catch(() => {});
await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; g.debugDamage(b, 50); });
await wait(200);
check('a Forgotten Strike buys fade time (achievement)', await ev((f0) => window.__battles.game.player.fadeT > f0, fade0) && await ach('unseen'));
// Fading
await ev(() => { window.__battles.game.player.fadeT = 0.05; });
await until(() => window.__battles.game.forgetting.faded().length >= 1, null, 8000).catch(() => {});
check('FADING: the form forgets an ability; the HUD shows FADED', await ev(() => window.__battles.game.forgetting.faded().length >= 1) && await ev(() => /FADED|\(faded\)/.test(document.body.textContent)));
// an erased kill brings one back
await ev(() => { const g = window.__battles.game; g.boss.callLimiters(1, 'hollowCrown'); });
await wait(600);
const fadedN = await ev(() => window.__battles.game.forgetting.faded().length);
await ev(() => { const g = window.__battles.game, e = g.actors.find((a) => a.type === 'hollowCrown' && a.alive); e.spawnT = 0; g.player.erase(e, 6); e.iframes = 0; e.hp = 1; g.debugDamage(e, 999); });
await wait(300);
check('killing an erased enemy remembers a faded ability (achievement)', await ev((n) => window.__battles.game.forgetting.faded().length === n - 1, fadedN) && await ach('remember_me'));
// Re-measure, broken by an Unseen Step
await ev(() => { const g = window.__battles.game, b = g.boss; b.erasedUntil = 0; b.staggerT = 0; b.stagger = b.stagger; b.move = null; b.cd = 0; b.remeasureCd = 0; g.player.unseenCd = 0; });
await until(() => window.__battles.game.boss?.move?.name === 'remeasure', null, 12000).catch(() => {});
check('Phase III: the Limit tries to RE-MEASURE you', await ev(() => window.__battles.game.boss.move?.name === 'remeasure'));
await wait(500);
await ev(() => { const pl = window.__battles.game.player; pl.unseenCd = 0; pl.startUnseen(); });
await wait(600);
check('an Unseen Step breaks the lock-on (achievement)', await ev(() => window.__battles.game.boss.remeasureBroken >= 1) && await ach('remeasure'));
// UNWRITE
await ev(() => { const g = window.__battles.game, pl = g.player; pl.ult = 100; pl.action = null; pl.tryUltimate(); });
await wait(3000);
check('UNWRITE (achievement)', await ach('unwrite'));
await S('c11-unwrite');
// defeat
await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; b.hp = 50; g.debugDamage(b, 3000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
check('the Limit is defeated (achievement)', await ach('limit_boss'));
await skipAll(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'));
await choiceOpen();
check('the choice: raise or shatter the ceiling', await ev(() => document.querySelectorAll('.choice [data-o]').length === 2 && /ceiling/i.test(document.querySelector('.choice').textContent)));
await S('c11-choice');
await p.click('.choice [data-o="0"]');
await wait(500);
check('raise the ceiling (achievement)', await ev(() => window.__battles.game.choices.ch11 === 'raise') && await ach('raise'));
await skipAll(() => window.__battles.state === 'modal' && /CHAPTER 11 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 40000);
const end = await modalText();
check('chapter 11 end card', await ev(() => window.__battles.profile.data.chapter11Complete && window.__battles.game.mission.step === 'complete') && /CHAPTER 11 COMPLETE/.test(end) && /Raised the ceiling/.test(end) && /Level Gates opened/.test(end) && /Chapter 12 — the last chapter — continues the story/.test(end), end.slice(0, 160));
check('achievement: chapter11', await ach('chapter11'));
check('the end card offers Chapter 12', await ev(() => /Continue to Chapter 12/.test(document.querySelector('.modal:not(#pause) [data-i="0"]')?.textContent || '')));
await S('c11-endcard');
await p.click('.modal:not(#pause) [data-i="1"]');
await wait(800);
check('keep exploring: the Ascent restored, the way home open, Wren at the camp', await ev(() => { const g = window.__battles.game, A = g.ascent; return window.__battles.state === 'playing' && A.inside && !A.locked && !g.boss && A.gatesOpen === 4 && g.secrets.items.find((i) => i.id === 'asGateHome').active() && !!A.wrenFig?.root.visible; }));

// ---- free roam extras
await calm();
await toItem('asWren'); await wait(500);
await press('KeyG'); await wait(600);
check('talk to Wren', await ev(() => { const g = window.__battles.game; return [g.talkCur, ...g.talkQ].some((n) => n && n.who === 'wren'); }));
await toItem('asHalo0'); await wait(1200);
check('a Halo Fragment is collected on touch', await ev(() => window.__battles.game.ascent.halosFound >= 1));
await toItem('levelzero'); await wait(500);
await press('KeyG'); await wait(800);
check('secret: Level 0, under the stair', await ev(() => window.__battles.game.secrets.found.has('levelzero')) && await ach('secret_levelzero'));
await ev(() => { const a = window.__battles; if (a.menus.modalOpen) a.menus.closeModal?.(0); });
await wait(300);
check('lore pages 30 and 31 are out', await ev(() => ['lore30', 'lore31'].every((id) => { const it = window.__battles.game.secrets.items.find((i) => i.id === id); return it && (!it.active || it.active()); })));

// ---- save / quit / continue
await calm();
await ev(() => { const a = window.__battles; if (a.state !== 'playing' && a.menus.modalOpen) a.menus.closeModal?.(0); });
await ev(() => { const g = window.__battles.game; g.ascent.liftUp(); });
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
check('continue restores chapter 11 in the Ascent', await ev(() => { const g = window.__battles.game, A = g.ascent; return g.chapter === 11 && g.mission.step === 'complete' && A.inside && A.gatesOpen === 4 && A.wrenOn && g.choices.ch11 === 'raise' && A.halosFound >= 1 && g.unlocks.forgottenGod; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 11
await p.click('[data-id=characters]'); await wait(400);
check('character collection: the Limit, Limiters & Hollow Crowns', await ev(() => /Summit/.test(document.querySelector('#screen [data-id=limit]')?.textContent || '') && !!document.querySelector('#screen [data-id=ascentenemies]')));
await p.click('#screen [data-id=limit]'); await wait(800);
check('a 3D preview of the Limit', await ev(() => window.__battles.game.previews?.limit?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=forms]'); await wait(400);
check('the forms screen shows the Forgotten God unlocked', await ev(() => /Forgotten God\s*Unlocked/.test(document.querySelector('#screen [data-f=forgottengod]')?.textContent || '')));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers the Limit, Limiters, Hollow Crowns and the Forgotten God', await ev(() => !!document.querySelector('select[data-k=boss] option[value=limit]') && !!document.querySelector('select[data-k=startMax] option[value=forgottengod]') && ['limiter', 'hollowCrown'].every((k) => !!document.querySelector(`input[data-k=${k}]`))));
await p.selectOption('#screen select[data-k=boss]', 'limit');
await p.selectOption('#screen select[data-k=bossPhase]', '3');
await ev(() => { for (const [k, v] of [['limiter', '1'], ['hollowCrown', '1'], ['glitchling', '0'], ['sentry', '0']]) { const i = document.querySelector(`#screen input[data-k=${k}]`); i.value = v; i.dispatchEvent(new Event('input')); } });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(3000);
check('sandbox: Phase III Limit at the Summit, a Limiter and a Hollow Crown', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.ascent.inside && g.boss?.kind === 'limit' && g.boss.phase === 3 && g.actors.some((a) => a.type === 'limiter' && a.alive) && g.actors.some((a) => a.type === 'hollowCrown' && a.alive); }));
// a hit cancels a charging transformation, so clear the field and stagger the Limit first
await killAll();
for (let i = 0; i < 3 && !(await ev(() => window.__battles.game.player.form === 'forgottengod')); i++) {
  await ev(() => { const g = window.__battles.game, b = g.boss; b.move = null; b.stagger?.(6); g.projectiles.clear(); g.hazards.clear(); g.player.action = null; g.player.vel.set(0, 0, 0); });
  await p.keyboard.down('KeyT'); await wait(3500); await p.keyboard.up('KeyT');
  await until(() => window.__battles.game.player.form === 'forgottengod', null, 12000).catch(() => {});
}
check('sandbox: hold T in Base Form → let go into the Forgotten God', await ev(() => window.__battles.game.player.form === 'forgottengod'));
await S('c11-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=multiverse]'); await wait(300);
check('the Ascent is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=ascent]')));
await p.click('#screen [data-zone=ascent]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the Ascent with the field pylon up', await ev(() => { const g = window.__battles.game, A = g.ascent; return g.mode === 'freeroam' && A.inside && A.gatesOpen === 4 && A.pylon?.alive && g.unlocks.forgottenGod; }));
check('raised the ceiling → Omnipotent God levels four times as fast up here', await ev(() => window.__battles.game.omniGainMul() === 4));
await omni(12);
await p.keyboard.down('KeyT'); await wait(3500); await p.keyboard.up('KeyT');
await wait(1000);
check('free roam: at Level 12, hold T → the Forgotten God', await ev(() => window.__battles.game.player.form === 'forgottengod'));
await ev(() => { const g = window.__battles.game; g.player.setForm('base'); });
await calm();
await ev(() => window.__battles.game.ascent.travel('city'));
await wait(1500);
check('the beam takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.ascent.inside && g.city.group.visible && g.player.pos.y < 50; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- the "shatter" branch, after "took the fragments back" in Chapter 10
await ev(() => window.__battles.newGame(11, { ch10: 'stop' }));
await until(() => window.__battles.state === 'playing');
await skipCine();
await reach('c11_gate');
check('took the fragments back → Chapter 10 ending carried', await ev(() => window.__battles.game.choices.ch10 === 'stop'));
await ev(() => { const g = window.__battles.game; g.ascent.setZone('ascent', { move: true }); g.mission.go('c11_summit'); });
await wait(800);
check('jump to the summit step: every gate open', await ev(() => { const g = window.__battles.game; return g.mission.step === 'c11_summit' && g.ascent.gatesOpen === 4; }));
await calm();
await toSpot('summit');
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.mission.step === 'c11_boss' && !window.__battles.game.director.active);
await ev(() => { const g = window.__battles.game, b = g.boss; b.phase = 3; b.iframes = 0; b.hp = 50; g.debugDamage(b, 5000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipAll(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'));
await choiceOpen();
const shards0 = await ev(() => window.__battles.game.upgrades.earned);
await p.click('.choice [data-o="1"]');
await wait(500);
check('shatter the ceiling → +400 shards (achievement)', await ev((s0) => { const g = window.__battles.game; return g.choices.ch11 === 'shatter' && g.upgrades.earned >= s0 + 400; }, shards0) && await ach('shatter'));
await skipAll(() => /CHAPTER 11 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 40000);
check('shatter end card', /Shattered the ceiling/.test(await modalText()) && /shattered the ceiling/.test(await modalText()));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=multiverse]'); await wait(300);
check('the Multiverse screen says the ceiling is gone', await ev(() => /ceiling over the Summit is gone/.test(document.querySelector('#screen')?.textContent || '')));
await p.click('#screen [data-zone=ascent]');
await until(() => window.__battles.state === 'playing');
await wait(1200);
check('shattered: no ceiling over the Summit, and the Forgotten God fades every 12 s in free roam', await ev(() => { const g = window.__battles.game, A = g.ascent; return g.mode === 'freeroam' && A.inside && A.summitBroken && A.ceiling.every((m) => !m.visible) && g.player.fadeInterval === 12; }));

console.log('\nerrors:', errors.length ? errors.slice(0, 8).join('\n') : 'none');
check('no console errors', errors.length === 0);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
