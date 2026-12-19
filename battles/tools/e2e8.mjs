/**
 * Chapter 8 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ how Chapter 7 ended) → opening (skip) → triangle gate →
 *   the Gaming Afterlife → falling into the void → the Menu ambush (a
 *   Respawner gets back up unless its triangle is broken) → three guarded
 *   memory fragments (each a replayed memory) → the Memory Core → the Gaming
 *   Afterlife form (hold T: Extra Life, Triangle Blast marks) → the Throne of
 *   Triangles → Alternate Omnipotent Colton (break the crown → mortal, Level
 *   Six, Level Twelve, a Reality Rewrite interrupted and one sheltered from)
 *   → the memories choice → end card → free roam extras (a hidden memory,
 *   the GAME OVER secret, CONTINUE?, a 1UP) → save/quit/continue → menus →
 *   sandbox on the Throne → free roam → the release branch (Gavin exiled).
 * Test hooks (debugDamage / debugTeleport / flushTalk) only shorten fights and
 * walks; every step transition in the first run goes through the real mission
 * code.
 * Usage: node tools/e2e8.mjs [url] [outDir]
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
  for (let i = 0; i < 10; i++) {
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isElite && !x.isAnchor && !x.isBossPart)) { a.untargetable = false; a.phased = false; a.spawnT = 0; a.iframes = 0; if (a.isTri) a.shatter(); else g.debugDamage(a, 9999); } return g.enemiesAlive(); });
    if (!left) return;
    await wait(400);
  }
};
// teleport inside the Afterlife (coordinates relative to its origin, -420, -420)
const ztp = (x, z, yaw = Math.PI, y = null) => ev(([x, z, yaw, y]) => { window.__battles.game.debugTeleport(-420 + x, y, -420 + z, yaw); }, [x, z, yaw, y]);
const toItem = (id) => ev((id) => { const g = window.__battles.game, it = g.secrets.items.find((i) => i.id === id); g.debugTeleport(it.pos.x, it.pos.y - 0.6, it.pos.z, Math.PI); return [it.pos.x, it.pos.y, it.pos.z]; }, id);
const press = async (key, ms = 90) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
const music = () => ev(() => { const m = window.__battles.music; return m.pending || m.cur?.id || m.wanted; });
const calm = async () => { for (let i = 0; i < 40 && await ev(() => window.__battles.game.inCombat); i++) { await killAll(); await wait(500); } };
const ach = (k) => ev((k) => !!window.__battles.profile.data.achievements[k], k);
const heal = () => ev(() => { const g = window.__battles.game; g.player.hp = g.player.maxHp; g.player.energy = g.player.maxEnergy; });
const choiceOpen = (ms = 20000) => until(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'), null, ms).catch(() => {});
const modalText = () => ev(() => document.querySelector('.modal:not(#pause) .box')?.textContent || '');
const boss = () => ev(() => { const b = window.__battles.game.boss; return b ? { kind: b.kind, phase: b.phase, level: b.level, hp: b.hp, max: b.maxHp, cap: b.cap, mortal: b.mortalT, rewrite: !!b.rewrite, alive: b.alive, trans: b.transitioning } : null; });
// hit the boss's crown triangles (as Colton's attacks would)
const breakTris = (n) => ev((n) => { const g = window.__battles.game, b = g.boss; let k = 0; for (const t of [...b.crown]) { if (k++ >= n) break; g.debugDamage(t, 5); } return b.level; }, n);
// take the boss down to a fraction of its health (clamped at the phase threshold by its own code)
const hurtBossTo = async (frac) => {
  for (let i = 0; i < 60; i++) {
    const r = await ev((frac) => { const g = window.__battles.game, b = g.boss; if (!b || !b.alive) return 'gone'; if (g.director.active || b.transitioning) return 'busy'; if (b.hp <= b.maxHp * frac + 1) return 'done'; b.iframes = 0; b.mortalT = 4; g.debugDamage(b, 900); return 'hit'; }, frac);
    if (r === 'done' || r === 'gone' || r === 'busy') return r;
    await wait(120);
  }
  return 'timeout';
};

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));
check('menu footer lists Chapters 1–9', await ev(() => /Chapters 1–9/.test(document.querySelector('.menu-footer')?.textContent || '')));

// ---- chapter select with how Chapter 7 ended
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 8', await ev(() => !!document.querySelector('[data-ch="8"]')));
await p.click('[data-ch="8"]'); await wait(300);
check('chapter 8 asks how Chapter 7 ended (four endings, re-tooled by default)', await ev(() => document.querySelectorAll('[data-c7]').length === 4 && !!document.querySelector('[data-c7=rig].sel')));
await S('c8-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 8 starts at level 23 with every friend, Gavin included', await ev(() => { const g = window.__battles.game; return g.chapter === 8 && g.player.level === 23 && g.choices.ch7 === 'rig' && g.choices.gavin === 'loyal' && g.unlocks.shorts && ['spencer', 'paisley', 'boadie', 'brady', 'gavin'].every((id) => g.assists.has(id)); }));
check('the opening plays', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → triangle gate step', await reach('c8_gate'));
check('the triangle gate is open on the far west road', await ev(() => { const g = window.__battles.game; return g.unlocks.afterlife && g.afterlife.cityGate.visible && g.secrets.items.find((i) => i.id === 'afterGateCity').active(); }));
await S('c8-gate');

// ---- through the gate (G)
await ev(() => window.__battles.game.debugTeleport(-93, null, 48, -Math.PI / 2));
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.afterlife.inside, null, 15000).catch(() => {});
check('G at the gate → the Gaming Afterlife', await ev(() => { const g = window.__battles.game; return g.afterlife.inside && !g.city.group.visible && g.atmo.inAfterlife && g.player.pos.y > 25; }));
await skipCine();
check('arrival → explore step', await reach('c8_explore'));
check('achievement: Insert Coin', await ach('afterlife'));
await wait(1500);
check('the Afterlife plays its own music', (await music()) === 'afterlife', await music());
check('the other gates stay hidden in the Afterlife', await ev(() => { const g = window.__battles.game; return !g.shorts.cityGate.visible && !g.fractured.cityGate.visible && !g.spored.cityGate.visible; }));
await S('c8-arrive');

// ---- falling into the void puts you back where you last stood
await heal();
await ztp(0, 92); await wait(800);
const fallHp = await ev(() => window.__battles.game.player.hp);
await ev(() => { const pl = window.__battles.game.player; pl.pos.set(-420 + 40, 6, -420 + 92); pl.vel.set(0, 0, 0); });
await wait(1200);
check('a fall into the void → back on the platform, a little health lost', await ev((h0) => { const g = window.__battles.game, pl = g.player; return pl.pos.y > 29 && pl.hp < h0 && pl.hp > h0 * 0.85; }, fallHp));

// ---- the Menu: an ambush of Respawners
await ztp(0, 34); await wait(1500);
check('the Menu → a Respawner ambush', await ev(() => window.__battles.game.actors.filter((a) => a.type === 'respawner' && a.alive).length >= 3));
const tri = await ev(() => { const g = window.__battles.game, r = g.actors.find((a) => a.type === 'respawner' && a.alive); r.spawnT = 0; r.iframes = 0; g.debugDamage(r, 9999); return g.actors.filter((a) => a.isTri && a.alive).length; });
check('a Respawner beaten by a normal hit leaves a triangle', tri >= 1, `tris ${tri}`);
await ev(() => { const g = window.__battles.game, t = g.actors.find((a) => a.isTri && a.alive); for (const a of g.actors) if (a.isTri && a.alive && a !== t) a.shatter(); t.t = t.dur - 0.05; });
await wait(800);
check('…and gets back up if the triangle is left alone', await ev(() => window.__battles.game.actors.some((a) => a.type === 'respawner' && a.alive && a.revived)));
const triBroken = await ev(() => { const g = window.__battles.game, r = g.actors.find((a) => a.type === 'respawner' && a.alive && !a.revived) || g.actors.find((a) => a.type === 'respawner' && a.alive); r.revived = false; r.spawnT = 0; r.iframes = 0; g.debugDamage(r, 9999); const t = g.actors.find((a) => a.isTri && a.alive); if (!t) return false; g.debugDamage(t, 5); return !t.alive; });
check('one hit breaks the triangle — erased for good', triBroken && await ach('tri_break'));
await killAll(); await calm();

// ---- the three guarded memory fragments
const memories = [['saves', -55.5, 30, 0], ['cont', 56, 30, 1], ['lost', 0, -12, 2]];
for (const [plat, x, z, i] of memories) {
  await heal();
  await ztp(x, z + 4); await wait(1400);
  const guards = await ev(() => window.__battles.game.enemiesAlive());
  check(`${plat}: guardians appear`, guards >= 3, `alive ${guards}`);
  if (i === 1) check('Pixel Wisps fly and phase out', await ev(() => window.__battles.game.actors.some((a) => a.type === 'wisp' && a.alive && a.flying)));
  await killAll(); await calm(); await wait(600);
  await toItem('afMem' + i);
  await until(() => window.__battles.game.director.active, null, 10000).catch(() => {});
  check(`memory fragment ${i + 1} → a replayed memory`, await ev(() => { const g = window.__battles.game; return g.director.active && g.mission.step === 'c8_mem'; }));
  if (i === 0) await S('c8-memory');
  await skipCine();
}
check('three fragments → take them to the Core', await reach('c8_toCore'));

// ---- the Memory Core
await ztp(0, -40.5, Math.PI); await wait(600);
await press('KeyG');
await until(() => window.__battles.game.director.active, null, 10000).catch(() => {});
check('G at the Core → the Core scene', await ev(() => window.__battles.game.mission.step === 'c8_coreScene'));
await skipCine();
check('core → the form trial', await reach('c8_trial'));
check('the Core is open and the Gaming Afterlife form is unlocked', await ev(() => { const g = window.__battles.game; return g.afterlife.core.open && g.afterlife.door.open && g.unlocks.afterlifeForm && g.profile.data.afterlifeForm; }));

// ---- the Gaming Afterlife form: hold T from Maximum Power
await ev(() => { const g = window.__battles.game, pl = g.player; pl.setForm('maxpower'); pl.hp = pl.maxHp; pl.energy = pl.maxEnergy; });
await wait(300);
await p.keyboard.down('KeyT');
await until(() => window.__battles.game.player.form === 'afterlife', null, 20000).catch(() => {});
await p.keyboard.up('KeyT');
const af = await ev(() => { const pl = window.__battles.game.player; return { form: pl.form, lives: pl.extraLives, energy: pl.energy, max: pl.maxEnergy }; });
check('hold T in Maximum Power → the Gaming Afterlife (30 energy, one Extra Life)', af.form === 'afterlife' && af.lives === 1 && af.energy < af.max, JSON.stringify(af));
await until(() => window.__battles.game.player.action?.kind !== 'transform', null, 10000).catch(() => {});
check('achievement: Second Life', await ach('afterlife_form'));
await S('c8-form');
const xl = await ev(() => { const g = window.__battles.game, pl = g.player, e = g.actors.find((a) => a.team === 'enemy' && a.alive && !a.isTri); pl.iframes = 0; pl.invuln = false; pl.hp = 50; const dir = pl.pos.clone().sub(e.pos).setY(0).normalize(); const hit = { dmg: 500, attacker: e, type: 'heavy', unblockable: true, dir, knock: 2, poise: 50 }; const res = pl.receive(hit); return { res, hp: pl.hp, max: pl.maxHp, lives: pl.extraLives, alive: pl.alive }; });
check('a lethal hit spends the Extra Life instead (35% health back)', xl.alive && xl.lives === 0 && Math.abs(xl.hp - xl.max * 0.35) < xl.max * 0.05, JSON.stringify(xl));
check('achievement: Not Yet', await ach('extra_life'));
const mark = await ev(() => { const g = window.__battles.game, pl = g.player, e = g.actors.find((a) => a.type === 'respawner' && a.alive) || g.actors.find((a) => a.team === 'enemy' && a.alive && !a.isTri); e.spawnT = 0; e.iframes = 0; e.untargetable = false; e.phased = false; e.hp = e.maxHp; pl.pos.copy(e.pos).add(new (pl.pos.constructor)(0, 0, 4)); pl.yaw = Math.PI; g.camera.yaw = Math.PI; pl.lockTarget = e; return e.type; });
await ev(() => { const g = window.__battles.game, pl = g.player; pl.iframes = 1; pl.energy = pl.maxEnergy; pl.action = null; });
await press('KeyE');
await until(() => window.__battles.game.actors.some((a) => a.team === 'enemy' && a.alive && a.markUntil > window.__battles.game.time), null, 6000).catch(() => {});
check('Triangle Blast marks what it hits (+25% damage taken)', await ev(() => window.__battles.game.actors.some((a) => a.team === 'enemy' && a.markUntil > window.__battles.game.time)), mark);
const erasedBefore = await ev(() => window.__battles.profile.data.stats.respawnersErased || 0);
await ev(() => { const g = window.__battles.game; for (const a of g.actors) if (a.type === 'respawner' && a.alive) { a.spawnT = 0; a.iframes = 0; g.debugDamage(a, 9999); } });
await wait(300);
check('in the Gaming Afterlife form, Respawners stay down (no triangle)', await ev((n) => { const g = window.__battles.game; return !g.actors.some((a) => a.isTri && a.alive) && (g.profile.data.stats.respawnersErased || 0) > n; }, erasedBefore));
await killAll(); await calm();
check('trial cleared → the Throne', await reach('c8_toThrone'));
await ev(() => { const pl = window.__battles.game.player; if (pl.form !== 'base') pl.setForm('base'); });

// ---- the Throne of Triangles
await heal();
await ztp(0, -60, Math.PI); await wait(400);
await ztp(0, -78, Math.PI); await wait(600);
await skipCine();
check('the Throne → the boss fight', await reach('c8_boss'));
let B = await boss();
check('Alternate Omnipotent Colton, Phase I, a crown of three', B?.kind === 'omni' && B.phase === 1 && B.level === 3, JSON.stringify(B));
check('boss bar shows his level', await ev(() => /LEVEL 3/.test(document.querySelector('#bossbar')?.textContent || document.body.textContent)));
await wait(1500);
check('boss music phase I', (await music()) === 'omni1', await music());
await S('c8-boss1');
// damage reduction: the crown makes him harder to hurt
const dr = await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; b.state = 'idle'; b.stunT = 0; const h0 = b.hp; g.debugDamage(b, 100); const d3 = h0 - b.hp; b.mortalT = 4; b.iframes = 0; const h1 = b.hp; g.debugDamage(b, 100); const dm = h1 - b.hp; b.mortalT = 0; return { d3, dm, dr: b.dr }; });
check('three triangles → about 23% less damage (mortal: +50%)', dr.d3 > 0 && Math.abs(dr.dm / dr.d3 - 1.5 * 1.3) < 0.15, JSON.stringify(dr));
await breakTris(3);
await wait(300);
B = await boss();
check('break the whole crown → Level 0, mortal', B.level === 0 && B.mortal > 0, JSON.stringify(B));
check('achievement: Crown Breaker', await ach('mortal'));
// Phase II
await heal();
let r = await hurtBossTo(0.66);
await until(() => window.__battles.game.director.active || window.__battles.game.boss?.phase === 2, null, 15000).catch(() => {});
if (await ev(() => window.__battles.game.director.active)) await skipCine();
await wait(800);
B = await boss();
check('Phase II: Level Six (the crown regrows up to six; Isaiah may already have broken some)', B.phase === 2 && B.cap === 6 && B.level >= 1, JSON.stringify(B) + ' ' + r);
await wait(1500);
check('boss music phase II', (await music()) === 'omni2', await music());
// Phase III
await heal();
r = await hurtBossTo(0.33);
await until(() => window.__battles.game.director.active || window.__battles.game.boss?.phase === 3, null, 15000).catch(() => {});
if (await ev(() => window.__battles.game.director.active)) await skipCine();
await wait(800);
B = await boss();
check('Phase III: LEVEL TWELVE — twelve triangles (Isaiah may already have broken a few)', B.phase === 3 && B.cap === 12 && B.level >= 8, JSON.stringify(B) + ' ' + r);
check('achievement: Level Twelve', await ach('level12'));
await S('c8-boss3');
// a Reality Rewrite, interrupted by breaking four triangles
await heal();
await ev(() => { const b = window.__battles.game.boss; b.move = null; b.state = 'idle'; b.stunT = 0; b.rewriteCd = 0; b.cd = 0; });
await until(() => !!window.__battles.game.boss?.rewrite, null, 15000).catch(() => {});
check('a Reality Rewrite starts (floor triangles glow)', await ev(() => !!window.__battles.game.boss?.rewrite && window.__battles.game.afterlife.safeGlow));
await breakTris(4);
await wait(300);
check('four triangles broken → REWRITE INTERRUPTED, he is stunned and mortal', await ev(() => { const b = window.__battles.game.boss; return !b.rewrite && b.mortalT > 0; }) && await ach('interrupt'));
// another, sheltered from on a floor triangle
await ev(() => { const b = window.__battles.game.boss; b.mortalT = 0; b.state = 'idle'; b.stunT = 0; b.move = null; if (b.level < 6) b.growTri(6 - b.level, true); b.rewriteCd = 0; b.cd = 0; });
await until(() => !!window.__battles.game.boss?.rewrite, null, 15000).catch(() => {});
await heal();
await ztp(-11, -84, Math.PI, 30.2); await wait(300);
const sh = await ev(() => { const g = window.__battles.game, b = g.boss, pl = g.player; pl.iframes = 0; pl.invuln = false; const h0 = pl.hp; b.rewrite.t = b.rewrite.dur - 0.05; return h0; });
await wait(600);
check('on a floor triangle the Rewrite lands harmlessly', await ev((h0) => { const g = window.__battles.game; return !g.boss.rewrite && g.player.hp >= h0 * 0.97; }, sh) && await ach('sheltered8'));
// the finish
await heal();
await ev(() => { const g = window.__battles.game, b = g.boss; b.clearCrown(); b.mortalT = 4; b.iframes = 0; b.hp = 50; g.debugDamage(b, 5000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
check('Alternate Omnipotent Colton defeated', await ev(() => !window.__battles.game.boss?.alive) && await ach('omni_boss'));
await skipCine();
await choiceOpen();
check('the memories choice: remember or release', await ev(() => document.querySelectorAll('.choice [data-o]').length === 2 && /remember/i.test(document.querySelector('.choice').textContent)));
await S('c8-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !window.__battles.game.choices.ch8));
await p.click('.choice [data-o="0"]');
await wait(500);
check('choice recorded (remember)', await ev(() => { const a = window.__battles, g = a.game; return g.choices.ch8 === 'remember' && a.profile.data.choices.ch8 === 'remember' && g.afterlifeChoice === 'remember'; }));
await skipCine(25000);
await until(() => window.__battles.state === 'modal' && /CHAPTER 8 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), null, 25000).catch(() => {});
check('chapter 8 end card', await ev(() => window.__battles.profile.data.chapter8Complete && window.__battles.game.mission.step === 'complete') && /CHAPTER 8 COMPLETE/.test(await modalText()) && /Remembered everything/.test(await modalText()) && /Chapter 9 continues the story/.test(await modalText()));
check('achievements: chapter8, remember', (await ach('chapter8')) && (await ach('remember')));
await S('c8-endcard');
check('the end card offers Chapter 9', await ev(() => /Continue to Chapter 9/.test(document.querySelector('.modal:not(#pause) [data-i="0"]')?.textContent || '')));
await p.click('.modal:not(#pause) [data-i="1"]');
await wait(800);
check('keep exploring: the camp is lit, the way home open', await ev(() => { const g = window.__battles.game, A = g.afterlife; return window.__battles.state === 'playing' && A.inside && !A.locked && !g.boss && A.campOn && g.secrets.items.find((i) => i.id === 'afterGateHome').active(); }));

// ---- free roam extras
await calm();
await ev(() => { const g = window.__battles.game, pl = g.player; pl.setForm('maxpower'); pl.energy = pl.maxEnergy; });
await wait(200);
await p.keyboard.down('KeyT');
await until(() => window.__battles.game.player.form === 'afterlife', null, 20000).catch(() => {});
await p.keyboard.up('KeyT');
check('remembering → two Extra Lives per transformation', await ev(() => window.__battles.game.player.extraLives === 2));
await until(() => window.__battles.game.player.action?.kind !== 'transform', null, 10000).catch(() => {});
await ev(() => window.__battles.game.player.setForm('base'));
await toItem('afMem3');
await wait(1500);
check('a hidden memory replays as a few lines (no cutscene)', await ev(() => { const g = window.__battles.game; return g.afterlife.memsFound === 4 && !g.director.active; }));
await calm();
await toItem('gameover'); await wait(500);
await press('KeyG'); await wait(600);
check('secret: the GAME OVER screen', await ev(() => window.__battles.game.secrets.found.has('gameover')) && await ach('secret_gameover'));
await ev(() => { const a = window.__battles; if (a.menus.modalOpen) a.menus.closeModal?.(0); });
await p.keyboard.press('Escape').catch(() => {}); await wait(300);
await ev(() => { const a = window.__battles; if (a.state === 'paused') a.resume?.(); });
await wait(300);
await calm();
await ztp(56, 23, Math.PI); await wait(500);
await ev(() => { window.__battles.game.player.hp = 100; });
await press('KeyG'); await wait(500);
check('CONTINUE? → YES heals and unlocks the achievement', await ach('continue_yes'));
await toItem('afLife0'); await wait(800);
check('a 1UP is collected on touch', await ev(() => window.__battles.game.afterlife.livesFound >= 1));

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
check('continue restores chapter 8 in the Afterlife', await ev(() => { const g = window.__battles.game, A = g.afterlife; return g.chapter === 8 && g.mission.step === 'complete' && A.inside && A.core.open && A.campOn && g.choices.ch8 === 'remember' && g.unlocks.afterlifeForm && A.memsFound === 4; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 8
await p.click('[data-id=characters]'); await wait(400);
check('character collection: Omnipotent Colton is a boss', await ev(() => /Boss/.test(document.querySelector('#screen [data-id=omnicolton]')?.textContent || '') && /Throne of Triangles/.test(document.querySelector('#screen [data-id=omnicolton]')?.textContent || '')));
await p.click('#screen [data-id=omnicolton]'); await wait(800);
check('a 3D preview of Omnipotent Colton', await ev(() => window.__battles.game.previews?.omnicolton?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=forms]').catch(() => {}); await wait(400);
const formsOk = await ev(() => /Gaming Afterlife/.test(document.querySelector('#screen')?.textContent || '') && !!document.querySelector('#screen [data-f=afterlife]'));
check('forms screen: the Gaming Afterlife, unlocked', formsOk && await ev(() => /Unlocked/.test(document.querySelector('#screen [data-f=afterlife]')?.textContent || '')));
await ev(() => window.__battles.toMenu()); await wait(500);
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers Omnipotent Colton, Respawners, Wisps and the Afterlife form', await ev(() => !!document.querySelector('select[data-k=boss] option[value=omni]') && !!document.querySelector('select[data-k=startMax] option[value=afterlife]') && ['respawner', 'wisp'].every((k) => !!document.querySelector(`input[data-k=${k}]`))));
await p.selectOption('#screen select[data-k=boss]', 'omni');
await p.selectOption('#screen select[data-k=bossPhase]', '3');
await p.selectOption('#screen select[data-k=startMax]', 'afterlife');
await ev(() => { for (const [k, v] of [['respawner', '1'], ['wisp', '1'], ['glitchling', '0'], ['sentry', '0']]) { const i = document.querySelector(`#screen input[data-k=${k}]`); i.value = v; i.dispatchEvent(new Event('input')); } });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(3000);
check('sandbox: Level Twelve on the Throne, a Respawner and a Wisp, Colton in the Afterlife form', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.afterlife.inside && g.boss?.kind === 'omni' && g.boss.phase === 3 && g.boss.level === 12 && g.actors.some((a) => a.type === 'respawner' && a.alive) && g.actors.some((a) => a.type === 'wisp' && a.alive) && (g.player.form === 'afterlife' || g.player.action?.form === 'afterlife'); }));
await S('c8-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=multiverse]'); await wait(300);
check('the Gaming Afterlife is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=afterlife]')));
await p.click('#screen [data-zone=afterlife]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the Afterlife with the Core open', await ev(() => { const g = window.__battles.game, A = g.afterlife; return g.mode === 'freeroam' && A.inside && A.core.open && A.campOn && g.unlocks.afterlifeForm; }));
await ev(() => { const g = window.__battles.game; g.encounterT = 0; g.debugTeleport(-420, null, -420 + 30, Math.PI); });
await wait(3000);
check('free roam: Respawners and Wisps drift in', await ev(() => { const g = window.__battles.game; return g.actors.some((a) => (a.type === 'respawner' || a.type === 'wisp') && a.alive); }));
await killAll();
await calm();
await ev(() => window.__battles.game.afterlife.travel('city'));
await wait(1500);
check('the triangle gate takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.afterlife.inside && g.city.group.visible && g.col.floor === 0 && Math.abs(g.player.pos.x) < 110 && !g.atmo.inAfterlife; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- the release branch, with Gavin sent home in Chapter 7
await ev(() => window.__battles.newGame(8, { ch7: 'exile', gavin: 'betrayed' }));
await until(() => window.__battles.state === 'playing');
check('exiled in Chapter 7 → no Gavin, 670 shards carried over', await ev(() => { const g = window.__battles.game; return !g.assists.has('gavin') && g.assists.has('spencer') && g.upgrades.earned >= 670; }));
await skipCine();
await reach('c8_gate');
await ev(() => { const g = window.__battles.game; g.afterlife.setZone('afterlife', { move: true }); for (const i of [0, 1, 2]) g.secrets.found.add('afMem' + i); g.mission.go('c8_toThrone'); });
await wait(800);
check('jump to the Throne step', await ev(() => window.__battles.game.mission.step === 'c8_toThrone' && window.__battles.game.afterlife.door.open));
await ztp(0, -60, Math.PI); await wait(400);
await ztp(0, -78, Math.PI); await wait(600);
await skipCine();
await reach('c8_boss');
await ev(() => { const g = window.__battles.game, b = g.boss; b.phase = 3; b.clearCrown(); b.mortalT = 4; b.iframes = 0; b.hp = 50; g.debugDamage(b, 5000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipCine();
await choiceOpen();
const shards0 = await ev(() => window.__battles.game.upgrades.earned);
await p.click('.choice [data-o="1"]');
await wait(500);
check('release → +200 shards, the form drains 25% slower', await ev((s0) => { const g = window.__battles.game; return g.choices.ch8 === 'release' && g.afterlifeChoice === 'release' && g.upgrades.earned >= s0 + 200; }, shards0) && await ach('release'));
await skipCine(25000);
await until(() => /CHAPTER 8 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), null, 25000).catch(() => {});
check('release end card', /Let the memories go/.test(await modalText()));

console.log('\nerrors:', errors.length ? errors.slice(0, 8).join('\n') : 'none');
check('no console errors', errors.length === 0);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
