// Runs whole bot matches with no graphics and checks the rules hold.
import assert from 'node:assert/strict';
import { World, LV, cellMin } from '../src/world.js';
import { Sim, GUNS } from '../src/sim.js';

// Building: support, collapse, collision, rays.
{
  const w = new World(7), { x, z, y } = w.summit, l = Math.round(y / LV);
  for (const p of [...w.pieces.values()]) w.drop(p);
  const cx = (x + 240) / 4, cz = (z + 240) / 4;
  assert(w.canPlace('wall', cx, cz, l, 0)); assert(!w.canPlace('floor', cx, cz, l + 2, 0), 'floating pieces refused');
  const a = w.addPiece('wall', cx, cz, l, 0, 0, 100); w.addPiece('floor', cx, cz, l + 1, 0, 0, 100); w.addPiece('wall', cx, cz, l + 1, 0, 0, 100);
  const mx = cellMin(cx) + 2, wz = cellMin(cz);
  assert.equal(w.blocked(mx, y, wz), a); assert(!w.blocked(mx, y, wz + 1.5));
  assert.equal(w.ray(mx, y + 1.5, wz + 3, 0, 0, -1, 20).obj, a);
  w.damagePiece(a, 500); assert.equal(w.pieces.size, 0, 'unsupported pieces collapse');
  const r = w.addPiece('ramp', cx, cz, l, 1, 0, 100); assert.equal(w.ray(mx, y + 9, wz + 2, 0, -1, 0, 20).obj, r); assert(Math.abs(w.rampY(r, mx, wz) - y - 1.5) < .01);
}
// A player can climb by building stairs.
{
  const s = new Sim(7, { bots: 1 }), a = s.addActor('T', false, s.world.summit.x, s.world.summit.z);
  for (const p of [...s.world.pieces.values()]) s.world.drop(p);
  a.y = s.world.summit.y + 1; a.glide = false; a.wood = 500; a.yaw = 0; const y0 = s.world.summit.y;
  for (let i = 0; i < 300; i++) { a.in.mz = -1; s.build(a, 'ramp'); s.update(1 / 60); }
  console.log('climbed', (a.y - y0).toFixed(1), 'm in 5 s'); assert(a.y - y0 > 9);
}
// Pass seeds as arguments to split the run across processes.
const SEEDS = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [1, 2, 3, 4, 5, 6];
let shot = 0, tide = 0, ok = 0;
for (const seed of SEEDS) {
  const t0 = Date.now(), s = new Sim(seed, { bots: 30 }), how = {}; let built = 0, at = {};
  while (!s.over && s.time < 900) {
    s.update(1 / 30);
    for (const e of s.events) { if (e.t === 'kill') { how[e.how] = (how[e.how] || 0) + 1; } if (e.t === 'place') built++; }
    s.events.length = 0;
    for (const a of s.actors) assert(Number.isFinite(a.x + a.y + a.z + a.hp), 'finite state');
    if (Math.abs(s.time % 60) < 1 / 30) at[Math.round(s.time / 60)] = s.alive;
  }
  const w = s.actors.find(a => !a.dead);
  console.log(`seed ${seed}: ${s.time.toFixed(0)}s, places ${s.world.places.length}, summit ${s.world.summit.y}, chests ${s.world.chests.filter(c => c.open).length}/${s.world.chests.length}, built ${built}, winner ${w?.name} (${w?.kills})`, JSON.stringify(how), 'alive/min', Object.values(at).join(' '), `${Date.now() - t0}ms`);
  assert(s.over, 'match ends'); tide += how.tide || 0; shot += Object.values(how).reduce((a, b) => a + b, 0) - (how.tide || 0) - (how.fall || 0); ok++;
}
assert(shot > tide, 'most eliminations are fights'); console.log('all good', { ok, shot, tide });
