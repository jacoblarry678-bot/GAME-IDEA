// Input, camera, HUD and the flow between menu, chart, match and results.
import { Sim, GUNS, TIERS } from './sim.js';
import { HALF, GN, clamp, lerp } from './world.js';
import { Stage } from './stage.js';
import { PIECES, pieceMatrix } from './art.js';
import { sound, startAudio, setVolume } from './audio.js';
const $ = id => document.getElementById(id), PI = Math.PI;
const touch = matchMedia('(pointer:coarse)').matches, BUILD = ['wall', 'floor', 'ramp', 'door'], BUILD_LABEL = ['Wall', 'Floor', 'Stairs', 'Doorway'], BUILD_KEY = ['Z', 'X', 'C', 'V'];
document.body.classList.toggle('phone', touch);
let stage, sim, me, mode = 'menu', yaw = 0, pitch = 0, keys = {}, mouse = {}, kick = 0, zoom = 0, piece = null, camDist = 4.4, hurtT = 0, bannerT = 0, hitT = 0, last = 0, acc = 0, T = 0, spec = null, mapSpot = null, slowT = 0, startedAt = 0, damage = 0, stepAcc = 0, locked = false, tap = false; // tap: a press shorter than a frame still counts
const store = { get(k, d) { try { return localStorage.getItem('kingtide.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('kingtide.' + k, v); } catch { } } };
for (const id of ['level', 'sens', 'vol']) { $(id).value = store.get(id, $(id).value); $(id).addEventListener('input', () => { store.set(id, $(id).value); if (id === 'vol') setVolume(+$(id).value); }); } setVolume(+$('vol').value);
$('keys').innerHTML = (touch ? [['Left thumb', 'Move (push far to sprint)'], ['Right thumb', 'Look around'], ['Build', 'Show building pieces, then tap one and press Fire'], ['Slots', 'Tap to switch weapon or piece'], ['Heal', 'Eat chowder or put on a patch']] :
  [['W A S D', 'Move'], ['Mouse', 'Look, left to fire, right to aim'], ['Shift / Space', 'Sprint / jump (hold Shift to dive the kite)'], ['1 to 4', 'Boathook and three weapons'], ['Q', 'Switch building on or off'], ['Z X C V', 'Wall, floor, stairs, doorway'], ['E', 'Open a chest or swap a weapon'], ['R', 'Reload'], ['5 / 6', 'Chowder (health) / patch (armour)'], ['Esc', 'Menu']]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');

function show(id) { for (const s of ['menu', 'chart', 'end']) $(s).hidden = s !== id; $('hud').hidden = !(mode === 'play' && !id || id === 'end'); }
function newIsland() { const seed = (Math.random() * 2 ** 31) | 0; sim = new Sim(seed, { bots: 29, level: $('level').value }); sim.events.length = 0; me = null; stage.load(sim); chart(); }

// ---------- maps ----------
let base, tmp;
function paint(ctx, size, sea, next) {
  const n = 160; if (!tmp) { tmp = document.createElement('canvas'); tmp.width = tmp.height = n; base = tmp.getContext('2d').createImageData(n, n); }
  const d = base.data, W = sim.world; for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
    const y = W.h[Math.round(j / (n - 1) * (GN - 1)) * GN + Math.round(i / (n - 1) * (GN - 1))]; let c;
    if (y < sea) c = y < sea - 5 ? [22, 84, 92] : [47, 156, 152]; else { const l = Math.floor(y / 3), t = clamp(y / W.summit.y, 0, 1); c = y < 1.6 ? [238, 210, 154] : [lerp(143, 235, t), lerp(174, 200, t), lerp(93, 160, t)]; if (l % 2) c = c.map(v => v * .93); if (y < next) c = [lerp(c[0], 228, .4), lerp(c[1], 71, .4), lerp(c[2], 43, .4)]; }
    d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; }
  tmp.getContext('2d').putImageData(base, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(tmp, 0, 0, size, size);
}
function chart() {
  const c = $('map'), g = c.getContext('2d'), k = c.width / 480, X = v => (v + HALF) * k; paint(g, c.width, 0, -1);
  g.textAlign = 'center'; g.lineJoin = 'round'; for (const p of sim.world.places) { g.fillStyle = '#0c3a40'; g.beginPath(); g.arc(X(p.x), X(p.z), 5, 0, 7); g.fill(); g.font = '700 23px "Barlow Semi Condensed",sans-serif'; g.strokeStyle = '#fff5e2'; g.lineWidth = 6; g.strokeText(p.name, X(p.x), X(p.z) - 12); g.fillText(p.name, X(p.x), X(p.z) - 12); }
  const s = sim.world.summit; g.fillStyle = '#e4472b'; g.beginPath(); g.moveTo(X(s.x), X(s.z) - 13); g.lineTo(X(s.x) + 11, X(s.z) + 8); g.lineTo(X(s.x) - 11, X(s.z) + 8); g.fill(); g.strokeText('Summit', X(s.x), X(s.z) + 30); g.fillText('Summit', X(s.x), X(s.z) + 30);
  if (!mapSpot) mapSpot = { ...sim.world.places[0] }; g.strokeStyle = '#e4472b'; g.lineWidth = 5; g.beginPath(); g.arc(X(mapSpot.x), X(mapSpot.z), 20, 0, 7); g.stroke();
  let near = null, nd = 32; for (const p of sim.world.places) { const d = Math.hypot(p.x - mapSpot.x, p.z - mapSpot.z); if (d < nd) { nd = d; near = p; } }
  const h = sim.world.height(mapSpot.x, mapSpot.z); $('maptext').textContent = `${near ? near.name : h < 0 ? 'Open water' : 'Wild ground'}, ${Math.max(0, Math.round(h))} m above the sea. Low ground floods first; the summit goes last.`;
}
$('map').addEventListener('click', e => { const r = $('map').getBoundingClientRect(), b = 6; mapSpot = { x: clamp(((e.clientX - r.left - b) / (r.width - 2 * b) - .5) * 480, -215, 215), z: clamp(((e.clientY - r.top - b) / (r.height - 2 * b) - .5) * 480, -215, 215) }; chart(); });

// ---------- flow ----------
$('play').onclick = () => { startAudio(); mapSpot = null; mode = 'chart'; newIsland(); show('chart'); };
$('again').onclick = () => { startAudio(); mapSpot = null; mode = 'chart'; newIsland(); show('chart'); };
$('drop').onclick = () => {
  startAudio(); const lvl = $('level').value, seed = sim.world.seed; sim = new Sim(seed, { bots: 29, level: lvl }); const a = Math.random() * 6.28;
  me = sim.addActor('You', false, mapSpot.x + Math.cos(a) * 30, mapSpot.z + Math.sin(a) * 30); sim.events.length = 0; yaw = Math.atan2(me.x - mapSpot.x, me.z - mapSpot.z); pitch = -.5; stage.load(sim);
  piece = null; spec = null; damage = 0; startedAt = sim.time; keys = {}; mouse = {}; mode = 'play'; show(null); $('feed').textContent = ''; $('dmg').textContent = ''; banner('Steer with the kite. The first rise is in a minute.', 5); grab();
};
$('resume').onclick = () => { mode = 'play'; last = 0; show(null); grab(); }; $('quit').onclick = () => { me = null; mode = 'menu'; menuButtons(); newIsland(); show('menu'); };
$('watch').onclick = () => { mode = 'play'; show(null); };
function menuButtons() { const p = !!me && mode === 'pause'; $('resume').hidden = $('quit').hidden = !p; $('play').hidden = p; }
function pause() { if (mode !== 'play') return; if (me.dead || sim.over) { document.exitPointerLock?.(); $('end').hidden = false; mode = 'end'; return; } mode = 'pause'; keys = {}; mouse = {}; menuButtons(); show('menu'); document.exitPointerLock?.(); }
function grab() { if (touch || !$('view').requestPointerLock) return; try { const p = $('view').requestPointerLock(); p?.catch?.(() => { }); } catch { } }
document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === $('view'); if (locked && !l) pause(); locked = l; });
addEventListener('blur', () => { keys = {}; mouse = {}; });

// ---------- keyboard, mouse, touch ----------
const select = i => { if (!me || me.dead) return; piece = null; sim.equip(me, i); };
const pick = i => { piece = BUILD[i]; if (me) me.using = null; };
const heal = () => { if (me.hp < 100 && me.chowder) sim.use(me, 'chowder'); else sim.use(me, 'patch'); };
addEventListener('keydown', e => {
  if (mode !== 'play') return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'Escape' || e.code === 'KeyP') return pause(); if (me.dead) return;
  const n = /^Digit([1-6])$/.exec(e.code)?.[1]; if (n) n < 5 ? select(n - 1) : sim.use(me, n === '5' ? 'chowder' : 'patch');
  else if (e.code === 'KeyQ') piece = piece ? null : 'wall'; else if (e.code === 'KeyE') sim.interact(me); else if (e.code === 'KeyR') sim.startReload(me);
  else { const i = ['KeyZ', 'KeyX', 'KeyC', 'KeyV'].indexOf(e.code); if (i >= 0) pick(i); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
const look = (dx, dy, k) => { const s = +$('sens').value * k * (zoom > .5 ? me?.cur && GUNS[me.slots[me.cur - 1]?.gun]?.scope ? .3 : .6 : 1); yaw -= dx * s; pitch = clamp(pitch - dy * s, -1.45, 1.4); };
addEventListener('mousemove', e => { if (mode === 'play' && !touch && Math.abs(e.movementX) + Math.abs(e.movementY) < 500) look(e.movementX, e.movementY, .0023); });
$('view').addEventListener('mousedown', e => { if (mode !== 'play' || touch) return; if (!locked) grab(); mouse[e.button] = true; if (!e.button) tap = true; }); addEventListener('mouseup', e => { mouse[e.button] = false; }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (mode !== 'play' || !me || me.dead) return; const d = Math.sign(e.deltaY); if (piece) return pick((BUILD.indexOf(piece) + d + 4) % 4); for (let i = 1; i < 4; i++) { const n = (me.cur + d * i + 8) % 4; if (!n || me.slots[n - 1]) return select(n); } }, { passive: true });
$('slots').addEventListener('pointerdown', e => { const b = e.target.closest('.slot'); if (!b) return; const i = +b.dataset.i; if (piece) pick(i); else if (i < 4) select(i); else sim.use(me, i === 4 ? 'chowder' : 'patch'); });
if (touch) {
  $('touch').hidden = false; let mv = null, lk = null; const st = $('stick'), nub = st.firstElementChild; keys.sx = keys.sz = 0;
  const V = $('view'), end = e => { if (e.pointerId === mv?.id) { mv = null; keys.sx = keys.sz = 0; nub.style.transform = ''; } if (e.pointerId === lk?.id) lk = null; };
  V.addEventListener('pointerdown', e => { if (mode !== 'play') return; V.setPointerCapture(e.pointerId); if (e.clientX < innerWidth * .42 && !mv) mv = { id: e.pointerId, x: e.clientX, y: e.clientY }; else if (!lk) lk = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  V.addEventListener('pointermove', e => { if (e.pointerId === mv?.id) { const dx = (e.clientX - mv.x) / 50, dy = (e.clientY - mv.y) / 50, l = Math.max(1, Math.hypot(dx, dy)); keys.sx = dx / l; keys.sz = dy / l; keys.far = Math.hypot(dx, dy) > .95; nub.style.transform = `translate(${keys.sx * 38}px,${keys.sz * 38}px)`; } else if (e.pointerId === lk?.id) { look(e.clientX - lk.x, e.clientY - lk.y, .006); lk.x = e.clientX; lk.y = e.clientY; } });
  V.addEventListener('pointerup', end); V.addEventListener('pointercancel', end);
  for (const b of $('touch').querySelectorAll('button')) { const k = b.dataset.k; let p = null; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); p = [e.clientX, e.clientY]; if (k === 'fire') mouse[0] = tap = true; if (k === 'jump') keys.Space = true; if (k === 'menu') return pause(); if (!me || me.dead) return; if (k === 'aim') { mouse[2] = !mouse[2]; b.classList.toggle('on', mouse[2]); } if (k === 'reload') sim.startReload(me); if (k === 'use') sim.interact(me); if (k === 'heal') heal(); if (k === 'build') { piece = piece ? null : 'wall'; b.classList.toggle('on', !!piece); } });
    b.addEventListener('pointermove', e => { if (p && k === 'fire') { look(e.clientX - p[0], e.clientY - p[1], .006); p = [e.clientX, e.clientY]; } }); const up = () => { p = null; if (k === 'fire') mouse[0] = false; if (k === 'jump') keys.Space = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); }
}
addEventListener('resize', () => stage?.resize());

// ---------- per frame ----------
const fwd = (y, p) => [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
function control() {
  const I = me.in, x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + (keys.sx || 0), z = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + (keys.sz || 0), s = Math.sin(yaw), c = Math.cos(yaw);
  I.mx = x * c + z * s; I.mz = -x * s + z * c; I.jump = !!keys.Space; const sh = keys.ShiftLeft || keys.ShiftRight; I.aim = !!mouse[2] && !piece && me.cur > 0; I.sprint = (sh || keys.far) && z < 0 && !I.aim; I.dive = !!sh || touch && !!keys.Space;
  me.yaw = yaw; me.pitch = pitch; me.build = !!piece; I.fire = !!mouse[0] && !piece; const s0 = me.slots[me.cur - 1]; if (s0 && !GUNS[s0.gun].auto) { if (!mouse[0]) me.trig = false; else if (me.trig) I.fire = false; else if (me.cool <= 0 && me.reload <= 0) me.trig = true; }
  if (piece && (mouse[0] || tap)) sim.build(me, piece); else if (tap && me.cool <= 0 && me.reload <= 0) I.fire = true;
  tap = false;
}
function camera(dt) {
  const cam = stage.camera, a = me && !me.dead ? me : spec; if (!a) return;
  const gun = a === me && a.cur ? GUNS[a.slots[a.cur - 1]?.gun] : null, aim = a === me && a.in.aim && gun && a.reload <= 0; zoom = lerp(zoom, aim ? 1 : 0, 1 - Math.exp(-14 * dt)); kick *= Math.exp(-9 * dt);
  const scoped = aim && gun.scope && zoom > .8; $('scope').style.display = scoped ? 'block' : 'none'; if (me) me.hide = scoped && a === me;
  const d = fwd(yaw, pitch + kick), r = [Math.cos(yaw), 0, -Math.sin(yaw)], side = a.glide ? 0 : lerp(.75, .6, zoom), head = [a.x, a.y + (a.glide ? 2 : 1.62), a.z];
  const W = sim.world, clearTo = (o, v, max) => { const l = Math.hypot(...v); return l < 1e-6 ? 0 : Math.min(max, Math.max(.05, W.ray(o[0], o[1], o[2], v[0] / l, v[1] / l, v[2] / l, max + .3).t - .3)); };
  const sd = clearTo(head, r, side), piv = [head[0] + r[0] * sd, head[1] + .12, head[2] + r[2] * sd], want = a.glide ? 9 : lerp(piece ? 5.2 : 4.1, 2.1, zoom), cd = clearTo(piv, [-d[0], -d[1], -d[2]], want); camDist = cd < camDist ? cd : lerp(camDist, cd, 1 - Math.exp(-8 * dt));
  if (scoped) cam.position.set(a.x, a.y + 1.5, a.z); else cam.position.set(piv[0] - d[0] * camDist, piv[1] - d[1] * camDist, piv[2] - d[2] * camDist);
  cam.rotation.set(pitch + kick, yaw, 0, 'YXZ'); const f = scoped ? 16 : lerp(a.in.sprint && a === me ? 75 : 70, 52, zoom); if (Math.abs(cam.fov - f) > .05) { cam.fov = lerp(cam.fov, f, scoped ? 1 : 1 - Math.exp(-12 * dt)); cam.updateProjectionMatrix(); } stage.focus = a;
  if (a === me) { // shoot from the body toward whatever the crosshair covers
    const o = [cam.position.x, cam.position.y, cam.position.z], skip = scoped ? 0 : camDist, p0 = [o[0] + d[0] * skip, o[1] + d[1] * skip, o[2] + d[2] * skip], h = sim.castAll(p0, d, 400, me), e = [p0[0] + d[0] * h.t - a.x, p0[1] + d[1] * h.t - a.y - 1.45, p0[2] + d[2] * h.t - a.z], l = Math.hypot(...e); me.dir = h.t < .6 ? d : e.map(v => v / l); }
}
function banner(t, s = 3) { $('banner').textContent = t; $('banner').style.opacity = 1; bannerT = s; }
function feed(t) { const e = document.createElement('div'); e.textContent = t; $('feed').append(e); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => e.remove(), 7000); }
function number(a, n, head, armor) { const v = stage.camera.position.clone().set(a.x + Math.random() * .6 - .3, a.y + 2.1, a.z).project(stage.camera); if (v.z > 1) return; const e = document.createElement('b'); e.textContent = Math.max(1, Math.round(n)); e.style.cssText = `left:${(v.x + 1) * 50}%;top:${(1 - v.y) * 50}%;color:${head ? '#f5b83d' : armor ? '#8fe0ea' : '#fff5e2'}`; $('dmg').append(e); e.animate?.([{ marginTop: 0, opacity: 1 }, { marginTop: '-46px', opacity: 0 }], 800); setTimeout(() => e.remove(), 780); }
function heard(name, x, y, z, v = 1, range = 90) { const c = stage.camera.position, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, y - c.y, dz); if (d < range) sound(name, v * (1 - d / range) ** 2, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(8, d)); }
function events() {
  let builds = 0;
  for (const e of sim.events) {
    const a = e.actor;
    if (e.t === 'place') { stage.addPiece(e.piece); if (builds++ < 2) heard('build', e.piece.cx * 4 - HALF, e.piece.lv * 3, e.piece.cz * 4 - HALF, .8, 60); }
    else if (e.t === 'break') { stage.dropPiece(e.piece); if (builds++ < 3) heard('break', e.piece.cx * 4 - HALF, e.piece.lv * 3, e.piece.cz * 4 - HALF, .8, 70); }
    else if (e.t === 'piecehp') { e.piece.grow = false; stage.tint(e.piece); }
    else if (e.t === 'prop') { const [m, i] = stage.propAt.get(e.prop); stage.burst(e.prop.x, e.prop.y + 2, e.prop.z, e.prop.kind === 'tree' ? 0xd9563a : 0xe8e2d2, 16, 5, .4); m.setMatrixAt(i, stage.lineMesh.matrixWorld.clone().makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true; heard('break', e.prop.x, e.prop.y, e.prop.z); }
    else if (e.t === 'item') { if (!stage.items.has(e.item)) stage.addItem(e.item); } else if (e.t === 'itemgone') { const g = stage.items.get(e.item); if (g) { stage.scene.remove(g); stage.items.delete(e.item); } }
    else if (e.t === 'shot') { const s = Math.sin(a.yaw), c = Math.cos(a.yaw), o = [a.x + c * .2 - s * 1, a.y + 1.2 + a.pitch * .8, a.z - s * .2 - c * 1]; for (const p of e.ends) { stage.tracer(o, p); if (p[3] === 1 && Math.random() < .6) stage.burst(p[0], p[1], p[2], 0xf3e9d6, 2, 2, .1); } heard(e.gun, a.x, a.y, a.z, 1, 150); if (a === me) { kick += GUNS[e.gun].kick; pitch = clamp(pitch + GUNS[e.gun].kick * .25, -1.45, 1.4); stage.flash.position.set(...o); stage.flash.intensity = 30; } }
    else if (e.t === 'boom') { stage.burst(e.x, e.y, e.z, 0xf5b83d, 26, 9, .5); stage.burst(e.x, e.y, e.z, 0x33494d, 18, 6, .6); heard('boom', e.x, e.y, e.z, 1.2, 180); }
    else if (e.t === 'chop') { stage.burst(e.x, e.y, e.z, e.obj.kind === 'rock' ? 0xe8e2d2 : 0xc79a63, 5, 3, .16); heard('chop', e.x, e.y, e.z, .9, 40); if (a === me) hit(false); } else if (e.t === 'swing') { if (a === me) sound('swing'); }
    else if (e.t === 'hit') { if (e.by === me && a !== me) { damage += e.dmg; number(a, e.dmg, e.head, e.armor); hit(e.head); sound(e.head ? 'head' : 'hit'); } if (a === me) { hurtT = Math.min(1, hurtT + e.dmg / 35); sound('hurt'); } if (!e.armor) stage.burst(a.x, a.y + 1.1, a.z, 0xfff5e2, 3, 2.5, .13); }
    else if (e.t === 'kill') { feed(e.by ? `${e.by.name} beat ${a.name} (${e.how})` : e.how === 'tide' ? `The tide took ${a.name}` : `${a.name} fell`); stage.burst(a.x, a.y + 1, a.z, 0xf0c53a, 22, 5, .3); if (e.by === me) { banner(`You beat ${a.name}`, 2); sound('kill'); } if (a === me) { spec = e.by && !e.by.dead ? e.by : sim.actors.find(b => !b.dead); finish(false, e); } else if (a === spec) spec = e.by && !e.by.dead ? e.by : sim.actors.find(b => !b.dead); }
    else if (e.t === 'over') { if (e.winner === me) finish(true); else if (e.winner) banner(`${e.winner.name} is the last one dry`, 6); }
    else if (e.t === 'chest') { stage.openChest(e.chest); heard('chest', e.chest.x, e.chest.y, e.chest.z, 1, 50); } else if (e.t === 'buoy') { stage.addChest(e.chest); banner('A bell buoy is falling. Look for the red light.', 4); }
    else if (e.t === 'pickup') { if (a === me) sound('pickup'); } else if (e.t === 'bell') { banner(e.stage >= 5 ? 'The summit is going under. Build up!' : `The tide is rising to ${Math.round(sim.seaNext)} m`, 5); sound('bell'); }
    else if (a === me && ['reload', 'used', 'land'].includes(e.t)) { sound(e.t); if (e.t === 'land') pitch = Math.max(pitch, -.15); }
  }
  sim.events.length = 0;
}
function hit(head) { hitT = .16; $('hitmark').style.color = head ? '#f5b83d' : '#fff5e2'; }
function finish(won, e) {
  mode = 'end'; document.exitPointerLock?.(); if (won) sound('win'); mouse = {}; piece = null;
  const t = Math.round(sim.time), best = +store.get('best', 0); if (won) store.set('best', best + 1);
  $('endtitle').textContent = won ? 'Last one dry' : `You placed ${me.place} of ${sim.actors.length}`; $('endtext').textContent = won ? 'The island is yours, what’s left of it.' : e.by ? `${e.by.name} got you with the ${e.how}.` : e.how === 'tide' ? 'The cold water got you. Move uphill before the bell rings.' : 'That was a long way down.';
  $('stats').innerHTML = [['Beaten', me.kills], ['Damage dealt', Math.round(damage)], ['Survived', `${t / 60 | 0} min ${t % 60} s`], ['Total wins', best + (won ? 1 : 0)]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); $('watch').hidden = won || sim.over; show('end');
}
let slotHtml = '', hudT = 0;
function hud(dt) {
  bannerT -= dt; if (bannerT <= 0) $('banner').style.opacity = 0; hurtT = Math.max(0, hurtT - dt * 1.4); $('hurt').style.opacity = hurtT; hitT -= dt; $('hitmark').style.opacity = hitT > 0 ? 1 : 0; $('wet').style.opacity = stage.camera.position.y < sim.sea ? 1 : 0;
  const s = me.slots[me.cur - 1], g = s && GUNS[s.gun], sp = piece ? 0 : g ? (me.in.aim ? g.ads : g.hip) * (1 + me.bloom) * (me.onGround ? 1 : 1.6) * innerHeight * .62 : 5; $('cross').style.display = me.dead || g?.scope && me.in.aim ? 'none' : ''; [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([x, y], i) => { $('cross').children[i].style.transform = `translate(${x * (sp + 6)}px,${y * (sp + 6)}px) rotate(${i * 90}deg)`; });
  if ((hudT -= dt) > 0) return; hudT = .08;
  const top = sim.world.summit.y * 1.1, pc = v => clamp(v / top, 0, 1) * 100 + '%'; $('tidesea').style.height = pc(sim.sea); $('tidenext').style.height = pc(sim.seaNext); $('tideme').style.bottom = pc((me.dead ? spec : me)?.y ?? 0);
  const m = Math.max(0, Math.ceil(sim.left)), clock = `${m / 60 | 0}:${String(m % 60).padStart(2, '0')}`; $('tidetext').innerHTML = `<b>${sim.stage > 5 ? 'Flood' : clock}</b>${sim.stage > 5 ? 'No ground left' : sim.phase === 'rise' ? 'Tide rising' : 'Until the tide'}\nSea to ${Math.round(sim.seaNext)} m\nYou ${Math.round(me.y)} m`; $('tidetext').style.color = !me.dead && me.y < sim.seaNext && !me.glide ? '#ffb199' : '';
  $('heading').textContent = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'][((Math.round(yaw / (PI / 4)) % 8) + 8) % 8]; $('count').textContent = `${sim.alive} left, ${me.kills} beaten`;
  const v = $('vitals'); v.querySelector('.hp i').style.transform = `scaleX(${me.hp / 100})`; v.querySelector('.hp span').textContent = `${Math.ceil(me.hp)} health`; v.querySelector('.armor i').style.transform = `scaleX(${me.armor / 100})`; v.querySelector('.armor span').textContent = `${Math.ceil(me.armor)} armour`;
  $('ammo').textContent = piece ? `${Math.floor(me.wood / 10)} pieces` : g ? `${s.mag} / ${me.ammo[g.pool]}` : ''; $('wood').textContent = `${Math.floor(me.wood)} driftwood`;
  const html = piece ? BUILD.map((b, i) => `<div class="slot ${b === piece ? 'on' : ''}" data-i="${i}"><u>${BUILD_KEY[i]}</u>${BUILD_LABEL[i]}</div>`).join('') : `<div class="slot ${me.cur ? '' : 'on'}" data-i="0"><u>1</u>Boathook</div>` + me.slots.map((q, i) => q ? `<div class="slot t${q.tier} ${me.cur === i + 1 ? 'on' : ''}" data-i="${i + 1}"><u>${i + 2}</u>${GUNS[q.gun].name}</div>` : `<div class="slot off" data-i="${i + 1}"><u>${i + 2}</u></div>`).join('') + [['chowder', 'Chowder'], ['patch', 'Patch']].map(([k, l], i) => `<div class="slot ${me[k] ? '' : 'off'}" data-i="${4 + i}"><u>${5 + i}</u><em>${me[k] || ''}</em>${l}</div>`).join(''); if (html !== slotHtml) $('slots').innerHTML = slotHtml = html;
  const n = !me.dead && !me.glide && sim.nearest(me), E = touch ? 'Use' : 'E'; $('prompt').textContent = me.dead ? spec ? `Watching ${spec.name}` : '' : piece && me.wood < 10 ? 'Out of driftwood. Hit trees with the boathook.' : n ? n.chest ? `${E}: open ${n.chest.special ? 'the buoy' : 'chest'}` : `${E}: ${me.slots.includes(null) ? 'take' : 'swap for'} ${TIERS[n.item.tier].name} ${GUNS[n.item.gun].name}` : me.swim ? 'Freezing! Get out of the water.' : '';
  const pr = me.using ? 1 - me.using.t / (me.using.kind === 'chowder' ? 2.6 : 2.2) : me.reload > 0 && g ? 1 - me.reload / g.reload : -1; $('progress').style.display = pr < 0 || me.dead ? 'none' : 'block'; $('progress').firstElementChild.style.width = pr * 100 + '%'; mini();
}
let miniBase, miniT = -9;
function mini() {
  const a = me.dead ? spec : me; if (!a) return; if (!miniBase) { miniBase = document.createElement('canvas'); miniBase.width = miniBase.height = 480; } if (Math.abs(T - miniT) > 1) { miniT = T; paint(miniBase.getContext('2d'), 480, sim.sea, sim.seaNext); }
  const g = $('mini').getContext('2d'), k = 1.5; g.save(); g.fillStyle = '#16545c'; g.fillRect(0, 0, 180, 180); g.translate(90, 90); g.scale(k, k); g.translate(-a.x - HALF, -a.z - HALF); g.drawImage(miniBase, 0, 0);
  g.fillStyle = '#0c3a40'; for (const p of sim.world.pieces.values()) if (p.type === 'floor' && Math.abs(p.cx * 4 - HALF - a.x) < 64 && Math.abs(p.cz * 4 - HALF - a.z) < 64) g.fillRect(p.cx * 4, p.cz * 4, 4, 4); const s = sim.world.summit; g.fillStyle = '#e4472b'; g.beginPath(); g.arc(s.x + HALF, s.z + HALF, 4, 0, 7); g.fill(); g.fillStyle = '#f5b83d'; for (const c of sim.world.chests) if (c.special && !c.open) { g.beginPath(); g.arc(c.x + HALF, c.z + HALF, 4, 0, 7); g.fill(); } g.restore();
  g.save(); g.translate(90, 90); const dx = (s.x - a.x) * k, dz = (s.z - a.z) * k, d = Math.hypot(dx, dz); if (d > 78) { g.fillStyle = '#e4472b'; g.beginPath(); g.arc(dx / d * 78, dz / d * 78, 7, 0, 7); g.fill(); } g.rotate(-(a === me ? yaw : a.yaw)); g.fillStyle = '#fff5e2'; g.strokeStyle = '#0c3a40'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore();
}
function frame(now) {
  requestAnimationFrame(frame); const raw = last ? (now - last) / 1000 : 0; last = now; const dt = Math.min(.1, raw); T += dt; if (!sim || document.hidden) return;
  if (mode === 'menu' || mode === 'chart') { const a = T * .05, s = sim.world.summit, c = stage.camera; c.position.set(s.x + Math.cos(a) * 120, s.y + 22, s.z + Math.sin(a) * 120); c.fov = 55; c.updateProjectionMatrix(); c.lookAt(s.x, s.y * .62, s.z); stage.focus = { x: s.x, y: s.y, z: s.z }; stage.ghost.visible = false; if (mode === 'menu') stage.update(dt, T); return; }
  if (mode !== 'pause') {
    if (!me.dead && mode === 'play') control(); else if (!me.dead) { me.in.mx = me.in.mz = 0; me.in.fire = false; }
    acc = Math.min(.1, acc + dt); while (acc >= 1 / 60) { sim.over ? sim.actors.forEach(a => { if (!a.dead && !a.bot) sim.move(a, 1 / 60); }) : sim.update(1 / 60); acc -= 1 / 60; }
    camera(dt); events(); if (!me.dead && me.onGround) { stepAcc += Math.hypot(me.vx, me.vz) * dt; if (stepAcc > 2.3) { stepAcc = 0; sound('step'); } } hud(dt);
    const G = stage.ghost; G.visible = !!piece && !me.dead && !me.glide; if (G.visible) { const p = sim.planBuild(me, piece); G.geometry = PIECES[piece]; pieceMatrix(p, HALF, G.matrix); G.matrixWorldNeedsUpdate = true; G.material.color.set(p.ok ? 0x7df0dc : 0xe4472b); }
  }
  // Drop resolution on slow machines; resizing clears the canvas, so do it just before drawing.
  if (raw > .03 && raw < .3) slowT += raw; else slowT = Math.max(0, slowT - raw * .5); if (slowT > 3 && stage.quality > .5) { slowT = 0; stage.quality -= .17; stage.resize(); }
  stage.update(mode === 'pause' ? 0 : dt, T);
}
try { stage = new Stage($('view'), touch); newIsland(); show('menu'); menuButtons(); requestAnimationFrame(frame); } catch (e) { console.error(e); $('menu').hidden = true; $('fail').hidden = false; $('failtext').textContent = 'It needs WebGL 2. Turn on hardware acceleration or try a current version of Chrome, Edge, Firefox or Safari.'; }
if (/[?&]debug/.test(location.search)) window.kt = { get sim() { return sim; }, get me() { return me; }, get mode() { return mode; }, stage, look: (y, p) => { yaw = y; pitch = p; }, set piece(p) { piece = p; } };
