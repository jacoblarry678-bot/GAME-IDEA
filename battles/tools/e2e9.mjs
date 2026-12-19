/**
 * Chapter 9 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ how Chapter 8 ended) → opening (skip) → convergence gate
 *   → the Convergence → a front at war (natives and War Variants fight each
 *   other) → capturing an anchor (counter-attack, capture) → a champion joins
 *   → Omnipotent God (hold T in the Gaming Afterlife form: levels 1–12, energy
 *   drain, a broken triangle, a Reality Rewrite, collapse) → two more fronts
 *   → the barrier falls → Variant Prime (war banners, a splice and an engine
 *   overheat hit from behind, the war, Total Convergence interrupted) → the
 *   Reality Engine choice → end card → free roam extras (a Reality Shard, the
 *   ceasefire secret) → save/quit/continue → menus → sandbox at the Collision
 *   Point → free roam (recruited variants fight beside you) → the break branch.
 * Test hooks (debugDamage / debugTeleport / director.skip) only shorten fights
 * and walks; every step transition in the first run goes through the real
 * mission code.
 * Usage: node tools/e2e9.mjs [url] [outDir]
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
// stand inside front i's anchor ring (4 m from the pylon, towards the centre)
const toRing = (i, r = 4) => ev(([i, r]) => { const g = window.__battles.game, C = g.convergence, A = C.front(i).anchor.pos; const dx = C.CVx - A.x, dz = C.CVz - A.z, l = Math.hypot(dx, dz) || 1; g.debugTeleport(A.x + (dx / l) * r, null, A.z + (dz / l) * r, Math.atan2(-dx, -dz)); }, [i, r]);
const boss = () => ev(() => { const b = window.__battles.game.boss; return b ? { kind: b.kind, phase: b.phase, hp: b.hp, max: b.maxHp, standing: b.standing, dr: b.dr, over: b.overheatT, conv: !!b.converge, alive: b.alive, trans: b.transitioning, alliance: b.alliance } : null; });
const hurtBossTo = async (frac) => {
  for (let i = 0; i < 60; i++) {
    const r = await ev((frac) => { const g = window.__battles.game, b = g.boss; if (!b || !b.alive) return 'gone'; if (g.director.active || b.transitioning) return 'busy'; if (b.hp <= b.maxHp * frac + 1) return 'done'; b.iframes = 0; for (const x of b.banners) if (x.alive) g.debugDamage(x, 9999); g.debugDamage(b, 1500); return 'hit'; }, frac);
    if (r === 'done' || r === 'gone' || r === 'busy') return r;
    await wait(120);
  }
  return 'timeout';
};
// capture front i the quick way: start its war, clear it, stand in the ring
const capture = async (i, label) => {
  await heal();
  await toRing(i, 12); await wait(1500);
  const war = await ev((i) => { const g = window.__battles.game, f = g.convergence.front(i); return { natives: g.actors.filter((a) => a.alive && a.team === 'enemy' && a.faction === f.id).length, variants: g.actors.filter((a) => a.alive && a.team === 'enemy' && a.faction === 'variant').length }; }, i);
  check(`${label}: the front goes to war (natives and War Variants)`, war.natives >= 1 && war.variants >= 3, JSON.stringify(war));
  await ev((i) => { window.__battles.game.mission.flags.counter[i] = true; }, i);
  await killAll(); await calm(); await wait(400);
  await toRing(i); await wait(300);
  await ev((i) => { window.__battles.game.convergence.front(i).progress = 0.97; }, i);
  await until(() => window.__battles.game.mission.step === 'c9_capture' || window.__battles.game.director.active, null, 20000).catch(() => {});
  check(`${label}: captured`, await ev((i) => window.__battles.game.convergence.front(i).state === 'held', i));
};

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));
check('menu footer lists Chapters 1–10', await ev(() => /Chapters 1–10/.test(document.querySelector('.menu-footer')?.textContent || '')));

// ---- chapter select with how Chapter 8 ended
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 9', await ev(() => !!document.querySelector('[data-ch="9"]')));
await p.click('[data-ch="9"]'); await wait(300);
check('chapter 9 asks how Chapter 8 ended (remember by default) and lists who can join', await ev(() => document.querySelectorAll('[data-c8]').length === 2 && !!document.querySelector('[data-c8=remember].sel') && /Raylee/.test(document.querySelector('#screen').textContent)));
await S('c9-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 9 starts at level 26 with every earlier choice filled in', await ev(() => { const g = window.__battles.game, c = g.choices; return g.chapter === 9 && g.player.level === 26 && c.ch8 === 'remember' && c.raylee === 'restore' && c.king === 'seal' && c.hand === 'destroy' && c.ch7 === 'rig' && g.unlocks.afterlifeForm && !g.unlocks.omnigod; }));
check('the opening plays', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → convergence gate step', await reach('c9_gate'));
check('the convergence gate is open on the east road', await ev(() => { const g = window.__battles.game; return g.unlocks.convergence && g.convergence.cityGate.visible && g.secrets.items.find((i) => i.id === 'cvGateCity').active(); }));
await S('c9-gate');

// ---- through the gate (G)
await ev(() => { const g = window.__battles.game, it = g.secrets.items.find((i) => i.id === 'cvGateCity'); g.debugTeleport(it.pos.x - 1.5, null, it.pos.z + 1.5, Math.PI * 0.75); });
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.convergence.inside, null, 15000).catch(() => {});
check('G at the gate → the Convergence', await ev(() => { const g = window.__battles.game; return g.convergence.inside && !g.city.group.visible && g.atmo.convergence && g.player.pos.y > 6; }));
await skipCine();
check('arrival → capture-the-fronts step', await reach('c9_fronts'));
check('achievement: the Convergence', await ach('convergence'));
await wait(1500);
check('the Convergence plays its own music', (await music()) === 'convergence', await music());
check('the other gates stay hidden in the Convergence', await ev(() => { const g = window.__battles.game; return !g.shorts.cityGate.visible && !g.afterlife.cityGate.visible && !g.fractured.cityGate.visible; }));
check('six fronts, none held, the core sealed', await ev(() => { const C = window.__battles.game.convergence; return C.fronts.length === 6 && C.captured === 0 && C.coreLocked; }));
await S('c9-arrive');

// ---- front 0 (the Fractured Multiverse): a three-way war
await ev(() => { const C = window.__battles.game.convergence; C.CVx = C.spot('core').x; C.CVz = C.spot('core').z; });
await heal();
await toRing(0, 12); await wait(1500);
const war0 = await ev(() => { const g = window.__battles.game, f = g.convergence.front(0); return { natives: g.actors.filter((a) => a.alive && a.team === 'enemy' && a.faction === f.id).length, variants: g.actors.filter((a) => a.alive && a.team === 'enemy' && a.faction === 'variant').length, splicer: g.actors.some((a) => a.alive && a.type === 'splicer') }; });
check('the Fractured front goes to war: natives, War Variants and a Reality Splicer', war0.natives >= 1 && war0.variants >= 3 && war0.splicer, JSON.stringify(war0));
await ev(() => { const g = window.__battles.game; g.player.invuln = true; });
const infight = await until(() => window.__battles.game.actors.some((a) => a.alive && a.team === 'enemy' && a.target && a.target.team === 'enemy' && a.target.faction !== a.faction), null, 20000).then(() => true).catch(() => false);
check('natives and War Variants target each other (factions)', infight);
await ev(() => { const g = window.__battles.game; g.player.invuln = false; });
await S('c9-war');
await killAll(); await calm(); await wait(400);
await toRing(0); await wait(300);
await until(() => window.__battles.game.convergence.front(0).progress > 0.02, null, 20000).catch(() => {});
check('standing in an empty ring fills the anchor', await ev(() => window.__battles.game.convergence.front(0).progress > 0.02));
await ev(() => { window.__battles.game.convergence.front(0).progress = 0.52; });
await until(() => window.__battles.game.mission.flags.counter[0], null, 10000).catch(() => {});
await wait(800);
check('halfway → the Variants counter-attack', await ev(() => window.__battles.game.actors.filter((a) => a.alive && a.team === 'enemy' && a.faction === 'variant').length >= 3));
await killAll(); await calm(); await wait(300);
await toRing(0); await wait(200);
await ev(() => { window.__battles.game.convergence.front(0).progress = 0.97; });
await until(() => window.__battles.game.director.active, null, 20000).catch(() => {});
check('front captured → a capture scene', await ev(() => { const g = window.__battles.game; return g.convergence.front(0).state === 'held' && g.mission.step === 'c9_capture'; }));
await skipAll(() => window.__battles.game.mission.step === 'c9_fronts' && !window.__battles.game.director.active);
check('first capture → Omnipotent God awakens (unlocked)', await ev(() => { const g = window.__battles.game; return g.unlocks.omnigod && g.profile.data.omniGodForm; }));
check('achievement: first front', await ach('front_first'));
check('Darth Raylee restored → she joins the alliance as a champion', await ev(() => window.__battles.game.actors.some((a) => a.alive && a.isAlly && a.team === 'hero' && a.champ === 'raylee')));

// ---- Omnipotent God: hold T in the Gaming Afterlife form
await calm();
await ev(() => { const pl = window.__battles.game.player; pl.setForm('afterlife'); pl.hp = pl.maxHp; pl.energy = pl.maxEnergy; pl.action = null; });
await wait(300);
await p.keyboard.down('KeyT');
await until(() => window.__battles.game.player.form === 'omnigod', null, 20000).catch(() => {});
await p.keyboard.up('KeyT');
const og = await ev(() => { const pl = window.__battles.game.player; return { form: pl.form, level: pl.omniLevel, label: pl.formLabel }; });
check('hold T in the Gaming Afterlife → Omnipotent God, Level 1', og.form === 'omnigod' && og.level === 1 && /LEVEL 1/.test(og.label), JSON.stringify(og));
await until(() => window.__battles.game.player.action?.kind !== 'transform', null, 10000).catch(() => {});
check('achievement: Omnipotent God', await ach('omnigod'));
check('the HUD names the level', await ev(() => /OMNIPOTENT GOD — LEVEL 1/.test(document.body.textContent)));
const rate = async () => { await ev(() => { const g = window.__battles.game, pl = g.player; pl.energy = pl.maxEnergy; window.__e0 = [g.time, pl.energy]; }); await wait(900); return ev(() => { const g = window.__battles.game, pl = g.player; return (window.__e0[1] - pl.energy) / Math.max(0.01, g.time - window.__e0[0]); }); };
const r1 = await rate();
const lv = async (n) => ev((n) => { const pl = window.__battles.game.player; for (let k = 0; k < 200 && pl.omniLevel < n; k++) { pl.omniGain(1); pl.energy = pl.maxEnergy; } return { level: pl.omniLevel, tris: pl.omniCrown.children.filter((m) => m.visible).length }; }, n);
let L = await lv(6);
check('hits level him up — Level 6, six triangles', L.level === 6 && L.tris === 6, JSON.stringify(L));
check('achievement: Level Six', await ach('omni6'));
L = await lv(12);
check('Level Twelve: twelve glowing white triangles', L.level === 12 && L.tris === 12, JSON.stringify(L));
check('achievement: Twelve', await ach('omni12'));
await S('c9-omni12');
const r12 = await rate();
check('higher levels drain energy much faster', r12 > r1 * 2 && r1 > 0, `L1 ${r1.toFixed(1)}/s · L12 ${r12.toFixed(1)}/s`);
const down = await ev(() => { const g = window.__battles.game, pl = g.player; pl.energy = pl.maxEnergy; pl.iframes = 0; pl.invuln = false; pl.action = null; pl.blocking = false; const e = g.actors.find((a) => a.alive && a.isAlly) || pl; const dir = pl.pos.clone().sub(e.pos).setY(0); if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); pl.receive({ dmg: 20, attacker: e, type: 'heavy', unblockable: true, dir: dir.normalize(), knock: 10, poise: 80 }); return pl.omniLevel; });
check('a heavy hit breaks a triangle (Level 11)', down === 11, `level ${down}`);
await lv(12);
for (let k = 0; k < 6 && !(await ev(() => window.__battles.game.player.action?.kind === 'rewrite')); k++) {
  await wait(1200);
  await ev(() => { const pl = window.__battles.game.player; pl.ult = 100; pl.energy = pl.maxEnergy; if (pl.omniLevel < 12) for (let i = 0; i < 40 && pl.omniLevel < 12; i++) pl.omniGain(1); });
  await press('KeyR', 150);
  await until(() => window.__battles.game.player.action?.kind === 'rewrite', null, 3000).catch(() => {});
}
check('Ultimate at Level Twelve → Reality Rewrite', await ev(() => window.__battles.game.player.action?.kind === 'rewrite'));
await until(() => window.__battles.game.player.action?.kind !== 'rewrite', null, 15000).catch(() => {});
check('…it drops him to Level 8 (achievement: Rewrite)', await ev(() => window.__battles.game.player.omniLevel === 8) && await ach('rewrite'));
await ev(() => { const pl = window.__battles.game.player; pl.energy = 0.5; });
await until(() => window.__battles.game.player.form !== 'omnigod', null, 10000).catch(() => {});
check('out of energy → OMNIPOTENCE COLLAPSED (back to base, exhausted)', await ev(() => { const pl = window.__battles.game.player; return pl.form === 'base' && pl.omniLevel === 0 && pl.exhausted > 0; }));
await ev(() => { const pl = window.__battles.game.player; pl.exhausted = 0; pl.energy = pl.maxEnergy; });

// ---- two more fronts → the barrier
await capture(1, 'Forgotten front');
await skipAll(() => window.__battles.game.mission.step === 'c9_fronts' && !window.__battles.game.director.active);
check('the Sand King was sealed → no champion from the Forgotten front', await ev(() => !window.__battles.game.actors.some((a) => a.alive && a.isAlly && a.champ === 'king')));
await capture(2, 'Temple front');
await skipAll(() => window.__battles.game.mission.step === 'c9_toCore' && !window.__battles.game.director.active);
check('three fronts → the barrier falls → go to the Collision Point', await ev(() => { const g = window.__battles.game; return g.mission.step === 'c9_toCore' && !g.convergence.coreLocked; }));
check('Brady (Hand destroyed) joins: two champions now', await ev(() => { const g = window.__battles.game; const ids = g.actors.filter((a) => a.alive && a.isAlly).map((a) => a.champ).sort().join(); return ids === 'brady,raylee'; }));
await S('c9-fronts');

// ---- the Collision Point
await calm(); await heal();
await ev(() => { const C = window.__battles.game.convergence; window.__battles.game.debugTeleport(C.CVx, null, C.CVz + 14, Math.PI); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
check('the Collision Point → Variant Prime\'s entrance', await ev(() => window.__battles.game.mission.step === 'c9_bossIntro'));
await skipAll(() => window.__battles.game.mission.step === 'c9_boss' && !window.__battles.game.director.active);
let B = await boss();
check('Variant Prime, Phase I, three War Banners', B?.kind === 'prime' && B.phase === 1 && B.standing === 3, JSON.stringify(B));
check('each standing banner makes him harder to hurt', Math.abs(B.dr - 1 / (1 + 0.35 * 3)) < 0.01, `dr ${B?.dr}`);
check('boss bar shows the phase subtitle', await ev(() => /COMMAND/.test(document.querySelector('#bossbar')?.textContent || document.body.textContent)));
await wait(1500);
check('boss music phase I', (await music()) === 'prime1', await music());
await S('c9-boss1');
await ev(() => { const g = window.__battles.game; for (const x of g.boss.banners) if (x.alive) g.debugDamage(x, 9999); });
await wait(300);
B = await boss();
check('banners broken → full damage (achievement)', B.standing === 0 && Math.abs(B.dr - 1) < 0.01 && await ach('banners'), JSON.stringify(B));
// Phase II
await heal();
let r = await hurtBossTo(0.66);
await until(() => window.__battles.game.director.active || window.__battles.game.boss?.phase === 2, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.boss?.phase === 2 && !window.__battles.game.director.active);
B = await boss();
check('Phase II: SPLICE', B.phase === 2, JSON.stringify(B) + ' ' + r);
await wait(1500);
check('boss music phase II', (await music()) === 'prime2', await music());
await ev(() => { const b = window.__battles.game.boss; b.move = null; b.state = 'idle'; b.stunT = 0; b.spliceCd = 0; });
await until(() => !!window.__battles.game.boss?.splice, null, 15000).catch(() => {});
check('the engine splices another world into the arena', await ev(() => !!window.__battles.game.boss?.splice));
await S('c9-splice');
await until(() => window.__battles.game.boss?.overheatT > 0, null, 30000).catch(() => {});
const eng = await ev(() => { const g = window.__battles.game, b = g.boss, pl = g.player; if (!(b.overheatT > 0)) return null; b.overheatT = 4; const f = b.forward.clone().setY(0).normalize(); const hit = (side) => { pl.pos.copy(b.pos).addScaledVector(f, side * 2.2); b.iframes = 0; b.state = 'idle'; const h0 = b.hp; g.debugDamage(b, 100); return h0 - b.hp; }; return { front: hit(1), back: hit(-1) }; });
check('engine overheats → hits from behind do double damage', !!eng && eng.back > eng.front * 1.8, JSON.stringify(eng));
check('achievement: engine hit', await ach('engine_hit'));
// Phase III
await heal();
r = await hurtBossTo(0.33);
await until(() => window.__battles.game.director.active || window.__battles.game.boss?.phase === 3, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.boss?.phase === 3 && !window.__battles.game.director.active);
await wait(800);
B = await boss();
const war = await ev(() => { const g = window.__battles.game; return { allies: g.actors.filter((a) => a.alive && a.isAlly).length, army: g.actors.filter((a) => a.alive && a.team === 'enemy' && a.faction === 'variant' && !a.isBoss).length }; });
check('Phase III: the war — the champions arrive and his army charges', B.phase === 3 && war.allies >= 2 && war.army >= 3, JSON.stringify(war));
check('achievement: All Hands', await ach('war'));
await wait(1000);
check('boss music phase III', (await music()) === 'prime3', await music());
await S('c9-boss3');
await heal();
await ev(() => { const b = window.__battles.game.boss; b.move = null; b.splice = null; b.state = 'idle'; b.stunT = 0; b.convergeCd = 0; });
await until(() => !!window.__battles.game.boss?.converge, null, 15000).catch(() => {});
const cv = await ev(() => { const b = window.__battles.game.boss; return b.converge ? { n: b.converge.n, nodes: b.nodes.filter((x) => x.alive).length, alliance: b.alliance } : null; });
check('Total Convergence: one node fewer per ally (2 allies → 2 nodes)', !!cv && cv.n === Math.max(1, 4 - Math.min(3, cv.alliance)) && cv.nodes === cv.n && cv.alliance >= 2, JSON.stringify(cv));
await ev(() => { const g = window.__battles.game; for (const x of g.boss.nodes) if (x.alive) g.debugDamage(x, 9999); });
await wait(400);
check('every node broken → CONVERGENCE BROKEN, he is stunned', await ev(() => { const b = window.__battles.game.boss; return !b.converge && b.state === 'stunned'; }) && await ach('converge_break'));
// the finish
await heal();
await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; b.hp = 50; g.debugDamage(b, 5000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
check('Variant Prime defeated', await ev(() => !window.__battles.game.boss?.alive) && await ach('prime_boss'));
await skipAll(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'));
await choiceOpen();
check('the Reality Engine choice: recruit or break', await ev(() => document.querySelectorAll('.choice [data-o]').length === 2 && /engine/i.test(document.querySelector('.choice').textContent)));
await S('c9-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !window.__battles.game.choices.ch9));
await p.click('.choice [data-o="0"]');
await wait(500);
check('choice recorded (recruit)', await ev(() => { const a = window.__battles, g = a.game; return g.choices.ch9 === 'recruit' && a.profile.data.choices.ch9 === 'recruit'; }));
await skipAll(() => window.__battles.state === 'modal' && /CHAPTER 9 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 40000);
const end = await modalText();
check('chapter 9 end card', await ev(() => window.__battles.profile.data.chapter9Complete && window.__battles.game.mission.step === 'complete') && /CHAPTER 9 COMPLETE/.test(end) && /Recruited the variants/.test(end) && /Fronts held/.test(end) && /Chapter 10 continues the story/.test(end), end.slice(0, 160));
check('the end card offers Chapter 10', await ev(() => /Continue to Chapter 10/.test(document.querySelector('.modal:not(#pause) [data-i="0"]')?.textContent || '')));
check('PLAYER_UNKNOWN appears but is not identified', /PLAYER_UNKNOWN/.test(end) && !/Forgotten Player is|PLAYER_UNKNOWN is /.test(end));
check('achievements: chapter9, recruit', (await ach('chapter9')) && (await ach('recruit')));
await S('c9-endcard');
await p.click('.modal:not(#pause) [data-i="1"]');
await wait(800);
check('keep exploring: every front held, allies dismissed, the way home open', await ev(() => { const g = window.__battles.game, C = g.convergence; return window.__battles.state === 'playing' && C.inside && !C.locked && !g.boss && C.captured === 6 && !C.coreLocked && !g.actors.some((a) => a.alive && a.isAlly) && g.secrets.items.find((i) => i.id === 'cvGateHome').active(); }));

// ---- free roam extras
await calm();
await toItem('cvShard0'); await wait(1200);
check('a Reality Shard is collected on touch', await ev(() => window.__battles.game.convergence.shardsFound >= 1));
await calm();
await toItem('ceasefire'); await wait(500);
await press('KeyG'); await wait(800);
check('secret: the ceasefire table', await ev(() => window.__battles.game.secrets.found.has('ceasefire')) && await ach('secret_ceasefire'));
await ev(() => { const a = window.__battles; if (a.menus.modalOpen) a.menus.closeModal?.(0); });
await ev(() => { const a = window.__battles; if (a.state === 'paused') a.resume?.(); });
await wait(300);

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
check('continue restores chapter 9 in the Convergence', await ev(() => { const g = window.__battles.game, C = g.convergence; return g.chapter === 9 && g.mission.step === 'complete' && C.inside && C.captured === 6 && !C.coreLocked && g.choices.ch9 === 'recruit' && g.unlocks.omnigod && C.shardsFound >= 1; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 9
await p.click('[data-id=characters]'); await wait(400);
check('character collection: Variant Prime is a boss, War Variants listed', await ev(() => /Boss/.test(document.querySelector('#screen [data-id=variantprime]')?.textContent || '') && /Reality Engine/.test(document.querySelector('#screen [data-id=variantprime]')?.textContent || '') && !!document.querySelector('#screen [data-id=warvariant]')));
await p.click('#screen [data-id=variantprime]'); await wait(800);
check('a 3D preview of Variant Prime', await ev(() => window.__battles.game.previews?.variantprime?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=forms]').catch(() => {}); await wait(400);
check('forms screen: Omnipotent God, unlocked', await ev(() => /Omnipotent God/.test(document.querySelector('#screen')?.textContent || '') && /Unlocked/.test(document.querySelector('#screen [data-f=omnigod]')?.textContent || '')));
await ev(() => window.__battles.toMenu()); await wait(500);
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers Variant Prime, War Variants, Splicers and Omnipotent God', await ev(() => !!document.querySelector('select[data-k=boss] option[value=prime]') && !!document.querySelector('select[data-k=startMax] option[value=omnigod]') && ['warVariant', 'splicer'].every((k) => !!document.querySelector(`input[data-k=${k}]`))));
await p.selectOption('#screen select[data-k=boss]', 'prime');
await p.selectOption('#screen select[data-k=bossPhase]', '3');
await p.selectOption('#screen select[data-k=startMax]', 'omnigod');
await ev(() => { for (const [k, v] of [['warVariant', '1'], ['splicer', '1'], ['glitchling', '0'], ['sentry', '0']]) { const i = document.querySelector(`#screen input[data-k=${k}]`); i.value = v; i.dispatchEvent(new Event('input')); } });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(3000);
check('sandbox: Phase III Variant Prime at the Collision Point, a War Variant and a Splicer, Colton as Omnipotent God', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.convergence.inside && g.boss?.kind === 'prime' && g.boss.phase === 3 && g.actors.some((a) => a.type === 'warVariant' && a.alive) && g.actors.some((a) => a.type === 'splicer' && a.alive) && (g.player.form === 'omnigod' || g.player.action?.form === 'omnigod'); }));
await S('c9-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=multiverse]'); await wait(300);
check('the Convergence is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=convergence]')));
await p.click('#screen [data-zone=convergence]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the Convergence with every front held', await ev(() => { const g = window.__battles.game, C = g.convergence; return g.mode === 'freeroam' && C.inside && C.captured === 6 && g.unlocks.omnigod; }));
await ev(() => { const g = window.__battles.game, C = g.convergence, A = C.front(3).anchor.pos; g.encounterT = 0; g.debugTeleport(A.x, null, A.z + 8, Math.PI); });
await until(() => window.__battles.game.actors.some((a) => a.alive && a.team === 'enemy'), null, 15000).catch(() => {});
await wait(1500);
check('free roam: skirmishes drift in, and recruited War Variants fight beside you', await ev(() => { const g = window.__battles.game; return g.actors.some((a) => a.alive && a.team === 'enemy') && g.actors.some((a) => a.alive && a.team === 'hero' && a.type === 'warVariant'); }));
await killAll();
await calm();
await ev(() => window.__battles.game.convergence.travel('city'));
await wait(1500);
check('the gate takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.convergence.inside && g.city.group.visible && g.col.floor === 0 && Math.abs(g.player.pos.x) < 110 && !g.atmo.convergence; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- the break branch, memories released in Chapter 8
await ev(() => window.__battles.newGame(9, { ch8: 'release', king: 'ally' }));
await until(() => window.__battles.state === 'playing');
check('released in Chapter 8 → 720 shards carried over', await ev(() => window.__battles.game.upgrades.earned >= 720));
await skipCine();
await reach('c9_gate');
check('the Sand King as an ally → he can join; released → Omnipotent Colton cannot', await ev(() => { const C = window.__battles.game.convergence, c = window.__battles.game.choices; return C.championOf(1, c) === 'king' && C.championOf(5, c) === null; }));
await ev(() => { const g = window.__battles.game, C = g.convergence; C.setZone('convergence', { move: true }); for (const i of [0, 1, 5]) C.setHeld(i, true); g.unlocks.omnigod = true; g.mission.go('c9_toCore'); });
await wait(800);
check('jump to the Collision Point step (champions follow)', await ev(() => { const g = window.__battles.game; return g.mission.step === 'c9_toCore' && !g.convergence.coreLocked && g.actors.filter((a) => a.alive && a.isAlly).length === 2; }));
await ev(() => { const g = window.__battles.game, C = g.convergence, c = C.spot('core'); g.debugTeleport(c.x, null, c.z + 14, Math.PI); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.mission.step === 'c9_boss' && !window.__battles.game.director.active);
await ev(() => { const g = window.__battles.game, b = g.boss; b.phase = 3; b.clearParts(); b.iframes = 0; b.hp = 50; g.debugDamage(b, 5000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipAll(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'));
await choiceOpen();
const shards0 = await ev(() => window.__battles.game.upgrades.earned);
await p.click('.choice [data-o="1"]');
await wait(500);
check('break → +300 shards (achievement)', await ev((s0) => { const g = window.__battles.game; return g.choices.ch9 === 'break' && g.upgrades.earned >= s0 + 300; }, shards0) && await ach('break_engine'));
await skipAll(() => /CHAPTER 9 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 40000);
check('break end card', /Broke the Reality Engine/.test(await modalText()));

console.log('\nerrors:', errors.length ? errors.slice(0, 8).join('\n') : 'none');
check('no console errors', errors.length === 0);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
