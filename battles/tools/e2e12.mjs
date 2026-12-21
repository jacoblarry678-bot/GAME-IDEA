/**
 * Chapter 12 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ how Chapter 11 ended) → opening (skip) → the white door
 *   on the north-west road → the Zero Point (arrival skip) → a rift spills over
 *   (the Collapsed split, the Rift Heart is shielded) → a Singularity's pull is
 *   broken → rifts closed (friends come through, three wake the Core, six is
 *   a bond) → a Keepsake → the Core → the Collapse across four universes
 *   (I Zero: THE PULL, adaptation · II Battle City · III the Gaming Afterlife:
 *   GAME OVER · IV the Convergence: friends, the ZERO COUNTDOWN, Wren holds the
 *   save) → the decision (TOGETHER) → the ending, epilogue and credits → the
 *   end card → the camp → free roam extras → save/quit/continue → menus →
 *   sandbox → free roam at the Zero Point → RESTORE with TOGETHER locked →
 *   RECREATE (all three endings).
 * Test hooks (debugDamage / debugTeleport / director.skip) only shorten fights
 * and walks; every step transition in the first run goes through the real
 * mission code.
 * Usage: node tools/e2e12.mjs [url] [outDir]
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
// every enemy but bosses, boss parts, pylons and Rift Hearts
const killAll = async () => {
  for (let i = 0; i < 12; i++) {
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isBossPart && !x.isPylon && !x.isHeart)) { a.untargetable = false; a.phased = false; a.spawnT = 0; a.iframes = 0; if ('renderT' in a) a.renderT = 5; if (a.isTri) a.shatter(); else { a.hp = 1; g.debugDamage(a, 99999); } } return g.enemiesAlive((a) => !a.isPylon && !a.isHeart); });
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
const bossTo = async (frac) => {
  for (let i = 0; i < 40; i++) {
    const r = await ev((frac) => { const g = window.__battles.game, b = g.boss; if (!b || !b.alive) return 'gone'; if (g.director.active || b.transitioning) return 'busy'; if (b.hp <= b.maxHp * frac + 1) return 'done'; b.iframes = 0; b.hp = Math.min(b.hp, Math.ceil(b.maxHp * frac) + 20); g.debugDamage(b, 200); return 'hit'; }, frac);
    if (r !== 'hit') return r;
    await wait(150);
  }
  return 'timeout';
};
const Zto = (name, dz = 0) => ev(([name, dz]) => { const g = window.__battles.game, s = g.zeropoint.spot(name); g.debugTeleport(s.x, s.y + 0.3, s.z + dz, Math.PI); }, [name, dz]);
const toRift = (i) => ev((i) => { const g = window.__battles.game, s = g.zeropoint.riftFront(i); g.debugTeleport(s.x, s.y + 0.3, s.z, Math.PI); }, i);
const phaseDone = (n) => skipAll(new Function(`const b = window.__battles.game.boss; return b?.phase === ${n} && !b.transitioning && !window.__battles.game.director.active;`));

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));
check('menu footer lists Chapters 1–12', await ev(() => /Chapters 1–12/.test(document.querySelector('.menu-footer')?.textContent || '') && /The Final Decision/.test(document.querySelector('.menu-footer')?.textContent || '')));

// ---- chapter select with how Chapter 11 ended
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 12', await ev(() => !!document.querySelector('[data-ch="12"]')));
await p.click('[data-ch="12"]'); await wait(300);
check('chapter 12 asks how Chapter 11 ended (raise by default)', await ev(() => document.querySelectorAll('[data-c11]').length === 2 && !!document.querySelector('[data-c11=raise].sel')));
await S('c12-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 12 starts at level 35 with every form and every earlier choice filled in', await ev(() => { const g = window.__battles.game, c = g.choices; return g.chapter === 12 && g.player.level === 35 && c.ch11 === 'raise' && c.ch10 === 'promise' && c.ch9 === 'recruit' && g.unlocks.forgottenGod && g.unlocks.ascent && g.upgrades.earned >= 1100; }));
check('the opening plays', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → white door step', await reach('c12_gate'));
check('the white door stands on the north-west road', await ev(() => { const g = window.__battles.game; return g.unlocks.zeropoint && g.secrets.items.find((i) => i.id === 'zpGateCity').active(); }));
await S('c12-gate');

// ---- through the door (G)
await ev(() => { const g = window.__battles.game, it = g.secrets.items.find((i) => i.id === 'zpGateCity'); g.debugTeleport(it.pos.x + 1.2, null, it.pos.z + 1.2, Math.PI * 1.25); });
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.zeropoint.inside, null, 15000).catch(() => {});
check('G at the door → the Zero Point', await ev(() => { const g = window.__battles.game; return g.zeropoint.inside && !g.city.group.visible && g.player.pos.y > 50 && g.player.pos.z < -700; }));
await skipAll(() => window.__battles.game.mission.step === 'c12_rifts' && !window.__battles.game.director.active);
check('arrival → close-the-rifts step', await reach('c12_rifts'));
check('achievement: the Zero Point; Zero Point music', (await ach('zeropoint')) && /zeropoint/.test(await music() || ''));
check('six open rifts; the Core asleep', await ev(() => { const Z = window.__battles.game.zeropoint; return Z.rifts.length === 6 && Z.riftsClosed === 0 && !Z.coreAwake; }));
await S('c12-zeropoint');

// ---- rift 0: it spills over; the Collapsed split; the heart is shielded
await calm();
await toRift(0);
await until(() => window.__battles.game.zeropoint.rifts[0].heart?.alive, null, 15000).catch(() => {});
check('stepping onto a rift island: it spills over (a Collapsed and a Rift Heart)', await ev(() => { const g = window.__battles.game; return g.zeropoint.rifts[0].heart?.alive && g.actors.some((a) => a.type === 'collapsed' && a.alive && a.riftIdx === 0); }));
check('the Rift Heart is shielded while anything from its rift stands', await ev(() => { const g = window.__battles.game, h = g.zeropoint.rifts[0].heart; h.iframes = 0; const h0 = h.hp; g.debugDamage(h, 200); return h.shielded && h.hp === h0; }));
await ev(() => { const g = window.__battles.game, c = g.actors.find((a) => a.type === 'collapsed' && a.alive); c.spawnT = 0; c.iframes = 0; c.hp = 1; g.debugDamage(c, 9999); });
await wait(400);
check('a Collapsed splits into the two enemies it was made of (achievement)', await ev(() => window.__battles.game.actors.filter((a) => a.alive && a.riftIdx === 0 && !a.isHeart && a.type !== 'collapsed').length >= 2) && await ach('collapsed_split'));
await S('c12-rift');
await killAll();
check('the field is clear → the heart is open', await ev(() => !window.__battles.game.zeropoint.rifts[0].heart.shielded));
await ev(() => { const g = window.__battles.game, h = g.zeropoint.rifts[0].heart; h.iframes = 0; g.debugDamage(h, 9999); });
await wait(500);
check('breaking the Rift Heart closes the rift', await ev(() => window.__battles.game.zeropoint.rifts[0].closed));
await until(() => window.__battles.game.director.active, null, 10000).catch(() => {});
check('a friend comes through (cutscene, achievement)', await ev(() => window.__battles.game.director.active) && await ach('rift_first'));
await skipAll();

// ---- rift 1: a Singularity's pull is broken
await calm();
await toRift(1);
await until(() => window.__battles.game.actors.some((a) => a.type === 'singularity' && a.alive), null, 15000).catch(() => {});
check('rift 1 brings a Singularity', await ev(() => window.__battles.game.actors.some((a) => a.type === 'singularity' && a.alive && a.riftIdx === 1)));
const d0 = await ev(() => { const g = window.__battles.game, s = g.actors.find((a) => a.type === 'singularity' && a.alive); if (g.companion) g.companion.pos.set(g.player.pos.x - 6, g.player.pos.y, g.player.pos.z); s.spawnT = 0; s.pos.set(g.player.pos.x + 4, s.pos.y, g.player.pos.z); s.vel.set(0, 0, 0); s.startPull(); return Math.hypot(s.pos.x - g.player.pos.x, s.pos.z - g.player.pos.z); });
await wait(300);
const d1 = await ev(() => { const g = window.__battles.game, s = g.actors.find((a) => a.type === 'singularity' && a.alive); return Math.hypot(s.pos.x - g.player.pos.x, s.pos.z - g.player.pos.z); });
check('a Singularity drags you in', d1 < d0 - 0.2, `${d0.toFixed(2)} → ${d1.toFixed(2)}`);
await ev(() => { const g = window.__battles.game, s = g.actors.find((a) => a.type === 'singularity' && a.alive); if (!s.pull) s.startPull(); });
await ev(() => { const g = window.__battles.game, s = g.actors.find((a) => a.type === 'singularity' && a.alive); s.iframes = 0; g.debugDamage(s, 30); });
await wait(300);
check('a hit breaks the pull (achievement)', await ev(() => !window.__battles.game.actors.find((a) => a.type === 'singularity' && a.alive)?.pull) && await ach('pull_break'));
await killAll();
await ev(() => { const g = window.__battles.game, h = g.zeropoint.rifts[1].heart; h.iframes = 0; g.debugDamage(h, 9999); });
await until(() => window.__battles.game.director.active, null, 10000).catch(() => {});
await skipAll();
check('two rifts closed', await ev(() => window.__battles.game.zeropoint.riftsClosed === 2));

// ---- the other four: the Core wakes; every world is a bond
await ev(() => { const Z = window.__battles.game.zeropoint; for (const i of [2, 3, 4, 5]) Z.closeRift(i); });
await until(() => window.__battles.game.director.active, null, 10000).catch(() => {});
await skipAll(() => !window.__battles.game.director.active && window.__battles.game.zeropoint.coreAwake);
check('every rift closed: the Core wakes (achievement)', await ev(() => { const Z = window.__battles.game.zeropoint; return Z.riftsClosed === 6 && Z.coreAwake; }) && await ach('rifts_all'));
check('the objective points at the Core', await ev(() => /Core/.test(document.body.textContent)));

// ---- a Keepsake
await toItem('zpKeep0'); await wait(1200);
check('a Keepsake is collected on touch', await ev(() => window.__battles.game.zeropoint.keepsFound >= 1));

// ---- the Core → the Collapse
await calm();
await Zto('core');
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
await skipAll(() => window.__battles.game.mission.step === 'c12_boss' && !window.__battles.game.director.active);
check('the Collapse rises (Phase I, the Zero Point)', await ev(() => { const g = window.__battles.game, b = g.boss; return g.mission.step === 'c12_boss' && b?.kind === 'collapse' && b.phase === 1 && g.bossFight && g.zeropoint.inside; }));
check('boss music (I. Zero)', /collapse1/.test(await music() || ''));
await S('c12-collapse');
// THE PULL
await ev(() => { const g = window.__battles.game, b = g.boss; b.move = null; b.state = 'idle'; b.startChannel(); });
check('THE PULL: the Collapse channels', await ev(() => !!window.__battles.game.boss.channel));
for (let i = 0; i < 12 && await ev(() => !!window.__battles.game.boss.channel); i++) { await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; g.debugDamage(b, 10); }); await wait(60); }
check('enough hits break THE PULL', await ev(() => { const b = window.__battles.game.boss; return !b.channel && b.state === 'stunned'; }));
// adaptation
await heal();
const hitB = (raw) => ev((raw) => { const g = window.__battles.game, b = g.boss; b.hp = b.maxHp; b.iframes = 0; const h0 = b.hp; g.debugDamage(b, raw); return h0 - b.hp; }, raw);
await ev(() => window.__battles.game.player.setForm('base'));
const dBase = await hitB(150);
for (let i = 0; i < 20 && !(await ev(() => window.__battles.game.boss.adapted)); i++) await hitB(300);
check('it ADAPTS to the form that hurts it most', await ev(() => window.__battles.game.boss.adapted === 'base'));
const dAd = await hitB(150);
check('an adapted form deals about half', dBase > 0 && Math.abs(dAd / dBase - 0.55) < 0.08, `${dBase} → ${dAd}`);
await ev(() => { const pl = window.__battles.game.player; pl.energy = pl.maxEnergy; pl.setForm('maxpower'); });
for (let i = 0; i < 10 && (await ev(() => !!window.__battles.game.boss.adapted)); i++) await hitB(150);
check('another form makes it lose track (achievement)', await ev(() => !window.__battles.game.boss.adapted) && await ach('adapt_break'));
await ev(() => { const b = window.__battles.game.boss; b.hp = b.maxHp; });
await ev(() => window.__battles.game.player.setForm('base'));

// ---- Phase II: Battle City
await heal();
check('→ Phase II', await bossTo(0.75) !== 'timeout');
await phaseDone(2);
check('Phase II moves the fight to Battle City (II. Battle City Falls)', await ev(() => { const g = window.__battles.game, b = g.boss; return b.phase === 2 && !g.zeropoint.inside && g.city.group.visible && Math.hypot(g.player.pos.x, g.player.pos.z - 12) < 12; }) && /collapse2/.test(await music() || ''));
await ev(() => { const b = window.__battles.game.boss; b.move = null; b.debrisCd = 0; b.cd = 0; });
await until(() => window.__battles.profile.data.achievements && window.__battles.game.boss?.move?.name === 'debris', null, 12000).catch(() => {});
check('FALLING WORLDS', await ev(() => window.__battles.game.boss?.move?.name === 'debris' || window.__battles.game.boss.debrisCd > 5));
await S('c12-phase2');

// ---- Phase III: the Gaming Afterlife
await heal();
check('→ Phase III', await bossTo(0.5) !== 'timeout');
await phaseDone(3);
check('Phase III moves the fight to the Gaming Afterlife (III. Game Over)', await ev(() => { const g = window.__battles.game; return g.boss.phase === 3 && g.afterlife.inside; }) && /collapse3/.test(await music() || ''));
await ev(() => { const g = window.__battles.game, b = g.boss; b.move = null; b.state = 'idle'; b.overCd = 0; b.cd = 0; b.erasedUntil = 0; });
await until(() => window.__battles.game.boss?.move?.name === 'gameover' && window.__battles.game.boss.move.safe, null, 12000).catch(() => {});
check('GAME OVER marks three safe triangles', await ev(() => window.__battles.game.boss.move?.safe?.length === 3));
await ev(() => { const g = window.__battles.game, s = g.boss.move.safe[0]; g.debugTeleport(s.x, s.y + 0.3, s.z, Math.PI); });
await S('c12-gameover');
await until(() => window.__battles.game.boss?.move?.fired || window.__battles.game.boss?.move?.name !== 'gameover', null, 12000).catch(() => {});
await wait(300);
check('standing on a triangle: CONTINUE? (achievement)', await ach('game_over_safe'));

// ---- Phase IV: the Convergence, everyone who came
await heal();
check('→ Phase IV', await bossTo(0.25) !== 'timeout');
await phaseDone(4);
check('Phase IV moves the fight to the Convergence (IV. Every World at Once)', await ev(() => { const g = window.__battles.game; return g.boss.phase === 4 && g.convergence.inside; }) && /collapse4/.test(await music() || ''));
check('friends from the closed rifts fight beside you; Wren holds the save', await ev(() => { const g = window.__battles.game; return g.actors.filter((a) => a.isAlly && a.alive).length >= 3 && g.wrenHolds; }));
await S('c12-phase4');
await ev(() => { const g = window.__battles.game, b = g.boss; b.move = null; b.state = 'idle'; b.channel = null; b.countCd = 0; b.cd = 0; b.erasedUntil = 0; });
await until(() => !!window.__battles.game.boss?.count, null, 12000).catch(() => {});
check('ZERO COUNTDOWN: three world orbs', await ev(() => window.__battles.game.boss.orbsUp() === 3));
await ev(() => { const g = window.__battles.game; for (const o of g.boss.orbs) if (o.alive) { o.iframes = 0; g.debugDamage(o, 9999); } });
await wait(300);
check('breaking the orbs stops the countdown and exposes it (achievement)', await ev(() => { const b = window.__battles.game.boss; return !b.count && b.exposedT > 0; }) && await ach('countdown_stop'));
// let a countdown run out: Wren's promise halves ZERO
await ev(() => { const g = window.__battles.game; g.events.on('wrenHeld', () => { window.__wrenHeld = true; }); const b = g.boss; b.stunT = 0; b.state = 'idle'; b.move = null; b.startCountdown(); b.count.t = 0.2; });
await until(() => !window.__battles.game.boss?.count, null, 8000).catch(() => {});
check('ZERO lands — half, because Wren holds the save', await ev(() => !!window.__wrenHeld && window.__battles.game.player.hp > 0));

// ---- defeat → the decision
await heal();
await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; b.hp = 50; g.debugDamage(b, 3000); });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
check('the Collapse falls (achievement)', await ach('collapse_boss'));
await skipAll(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'));
await choiceOpen();
check('the decision: restore, recreate, or together (7 bonds: unlocked)', await ev(() => { const o = document.querySelectorAll('.choice [data-o]'); return o.length === 3 && !o[2].disabled && /Bonds: 7\/9/.test(document.querySelector('.choice').textContent); }));
await S('c12-choice');
await p.click('.choice [data-o="2"]');
await wait(500);
check('hold it up together (achievement)', await ev(() => window.__battles.game.choices.ch12 === 'together') && await ach('end_together'));
check('the ending plays with its own music', await ev(() => window.__battles.game.director.active) && /endTogether|together/i.test(await music() || ''));
await skipAll(() => window.__battles.state === 'modal' && /CHAPTER 12 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 60000);
const end = await modalText();
check('chapter 12 end card: THE END, TOGETHER', await ev(() => window.__battles.profile.data.chapter12Complete && window.__battles.game.mission.step === 'complete') && /THE END/.test(end) && /TOGETHER/.test(end) && /Bonds/.test(end) && /1 of 3 endings/.test(end), end.slice(0, 200));
check('achievement: chapter12', await ach('chapter12'));
await S('c12-endcard');
await p.click('.modal:not(#pause) [data-i="0"]');
await wait(800);
check('keep exploring: the camp on the Landing, friends by the fire, Wren there, the way home open', await ev(() => { const g = window.__battles.game, Z = g.zeropoint; return window.__battles.state === 'playing' && Z.inside && !Z.locked && !g.boss && Z.stilled && Z.friendFigs.length >= 3 && !!Z.wrenFig?.root.visible && g.secrets.items.find((i) => i.id === 'zpGateHome').active(); }));
const mCamp = await music();
check('free roam music at the camp', /zeropoint/.test(mCamp || ''), String(mCamp));
await S('c12-camp');

// ---- free roam extras
await calm();
await toItem('zpWren'); await wait(500);
await press('KeyG'); await wait(600);
check('talk to Wren (she remembers the ending)', await ev(() => { const g = window.__battles.game; return [g.talkCur, ...g.talkQ].some((n) => n && n.who === 'wren'); }));
await ev(() => window.__battles.game.flushTalk());
await toItem('firstsave'); await wait(500);
await press('KeyG'); await wait(800);
check('secret: SAVE 01, under the Landing', await ev(() => window.__battles.game.secrets.found.has('firstsave')) && await ach('secret_firstsave'));
await ev(() => { const a = window.__battles; if (a.menus.modalOpen) a.menus.closeModal?.(0); });
await wait(300);
await toItem('zpLift'); await wait(400);
await press('KeyG'); await wait(600);
check('the light carries you back up to the Landing', await ev(() => { const g = window.__battles.game; return g.zeropoint.areaAt(g.player.pos).id === 'landing'; }));
check('lore pages 32 and 33 are out', await ev(() => ['lore32', 'lore33'].every((id) => { const it = window.__battles.game.secrets.items.find((i) => i.id === id); return it && (!it.active || it.active()); })));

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
check('continue restores chapter 12 at the Zero Point', await ev(() => { const g = window.__battles.game, Z = g.zeropoint; return g.chapter === 12 && g.mission.step === 'complete' && Z.inside && Z.riftsClosed === 6 && Z.wrenOn && g.choices.ch12 === 'together' && Z.keepsFound >= 1; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 12
await p.click('[data-id=characters]'); await wait(400);
check('character collection: the Collapse, Singularities & the Collapsed', await ev(() => !!document.querySelector('#screen [data-id=collapse]') && !!document.querySelector('#screen [data-id=zeroenemies]')));
await p.click('#screen [data-id=collapse]'); await wait(800);
check('a 3D preview of the Collapse', await ev(() => window.__battles.game.previews?.collapse?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=extras]'); await wait(300);
await p.click('#screen [data-tab=endings]'); await wait(300);
check('Extras → Endings: 1 / 3 seen, TOGETHER seen, the bonds listed', await ev(() => { const t = document.querySelector('#screen .tabbody')?.textContent || ''; return /1 \/ 3 endings seen/.test(t) && /Together — Everyone Came\s*Seen/.test(t) && /Most bonds brought to the decision: 7/.test(t); }));
await p.click('#screen [data-tab=music]'); await wait(300);
check('the soundtrack lists the finale', await ev(() => ['IV. Every World at Once', 'Zero Point'].every((n) => (document.querySelector('#screen .tabbody')?.textContent || '').includes(n))));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers the Collapse, Singularities and the Collapsed', await ev(() => !!document.querySelector('select[data-k=boss] option[value=collapse]') && ['singularity', 'collapsed'].every((k) => !!document.querySelector(`input[data-k=${k}]`))));
await p.selectOption('#screen select[data-k=boss]', 'collapse');
await p.selectOption('#screen select[data-k=bossPhase]', '3');
await ev(() => { for (const [k, v] of [['singularity', '1'], ['collapsed', '1'], ['glitchling', '0'], ['sentry', '0']]) { const i = document.querySelector(`#screen input[data-k=${k}]`); if (i) { i.value = v; i.dispatchEvent(new Event('input')); } } });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(3000);
check('sandbox: a Phase III Collapse in the Gaming Afterlife', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.boss?.kind === 'collapse' && g.boss.phase === 3 && g.afterlife.inside; }));
await S('c12-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=multiverse]'); await wait(300);
check('the Zero Point is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=zeropoint]')));
await p.click('#screen [data-zone=zeropoint]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts at the Zero Point, every rift closed, friends at the fire', await ev(() => { const g = window.__battles.game, Z = g.zeropoint; return g.mode === 'freeroam' && Z.inside && Z.riftsClosed === 6 && Z.friendFigs.length >= 3 && !Z.hideZero; }));
await ev(() => window.__battles.game.zeropoint.travel('city'));
await wait(1500);
check('the white door takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.zeropoint.inside && g.city.group.visible && g.player.pos.y < 50; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- RESTORE, with too few bonds for TOGETHER (no rifts closed)
const quickEnd = async (ch11) => {
  await ev((ch11) => window.__battles.newGame(12, { ch11 }), ch11);
  await until(() => window.__battles.state === 'playing');
  await skipCine();
  await reach('c12_gate');
  await ev(() => { const g = window.__battles.game; g.zeropoint.setZone('zeropoint', { move: true }); g.mission.go('c12_core'); });
  await wait(800);
  await calm();
  await Zto('core');
  await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
  await skipAll(() => window.__battles.game.mission.step === 'c12_boss' && !window.__battles.game.director.active);
  await ev(() => { const g = window.__battles.game, b = g.boss; b.phase = 4; b.iframes = 0; b.hp = 50; g.debugDamage(b, 5000); });
  await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
  await skipAll(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'));
  await choiceOpen();
};
await quickEnd('shatter');
check('no rifts closed: 6 bonds, TOGETHER is locked and says why', await ev(() => { const o = document.querySelectorAll('.choice [data-o]'); return o.length === 3 && o[2].disabled && /Needs 7 bonds — you have 6/.test(o[2].textContent) && /Bonds: 6\/9/.test(document.querySelector('.choice').textContent); }));
await p.click('.choice [data-o="2"]', { force: true }).catch(() => {});
await wait(400);
check('clicking the locked option does nothing', await ev(() => !!document.querySelector('.choice') && !window.__battles.game.choices.ch12));
await p.click('.choice [data-o="0"]');
await wait(500);
check('restore the multiverse (achievement)', await ev(() => window.__battles.game.choices.ch12 === 'restore') && await ach('end_restore'));
await skipAll(() => /CHAPTER 12 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 60000);
check('restore end card', /RESTORE/.test(await modalText()) && /2 of 3 endings/.test(await modalText()));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- RECREATE: the third ending, ZERO is gone from the sky
await quickEnd('raise');
await p.click('.choice [data-o="1"]');
await wait(500);
check('recreate the multiverse (achievements: recreate, all endings)', await ev(() => window.__battles.game.choices.ch12 === 'recreate') && await ach('end_recreate') && await ach('all_endings'));
await skipAll(() => /CHAPTER 12 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), 60000);
check('recreate end card', /RECREATE/.test(await modalText()) && /3 of 3 endings/.test(await modalText()));
await p.click('.modal:not(#pause) [data-i="0"]');
await wait(800);
check('recreated: ZERO is gone from over the Core', await ev(() => { const Z = window.__battles.game.zeropoint; return Z.inside && Z.hideZero; }));

console.log('\nerrors:', errors.length ? errors.slice(0, 8).join('\n') : 'none');
check('no console errors', errors.length === 0);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
