import * as THREE from 'three';
import { TAU } from '../core/util.js';

/**
 * Shared hit resolution for melee arcs, area blasts and beams. Damage scales
 * with the difficulty setting; results are reported back to the game for
 * combo counting, meters, damage numbers and achievements.
 */
const _v = new THREE.Vector3();

/**
 * Everything that can be hurt by `team`. Chapter 9 adds factions inside the
 * enemy team (the Variant army and each world's natives fight each other too):
 * two actors on the same team are still hostile if both have a faction and the
 * factions differ.
 */
export function hostiles(game, team, faction = null) {
  return game.actors.filter((a) => a.alive && !a.untargetable && (a.team !== team || (faction && a.faction && a.faction !== faction)));
}
export function isHostile(a, b) { return a.team !== b.team || (!!a.faction && !!b.faction && a.faction !== b.faction); }

function scaleDamage(game, attacker, target, dmg, type) {
  const d = game.settings.diff;
  // level scaling, then Bryar's workshop upgrades (energy vs physical)
  if (attacker?.team === 'hero') dmg *= d.dmgDealt * (attacker.dmgMul || 1) * ((type === 'energy' ? attacker.energyMul : attacker.meleeMul) || 1);
  if (target.team === 'hero') dmg *= d.dmgTaken;
  // Gaming Afterlife: a Triangle Blast marks its target (+25% damage taken)
  if (attacker?.team === 'hero' && target.markUntil > game.time) dmg *= 1.25;
  // the war between factions (Chapter 9) is slower than the war on you
  if (attacker?.team === 'enemy' && target.team === 'enemy') dmg *= 0.55;
  // Omnipotent God (Chapter 9): every level hits a little harder
  if (attacker?.omniLevel) dmg *= 1 + attacker.omniLevel * 0.05;
  // Forgotten God (Chapter 11): erased enemies take more; a Forgotten Strike lands harder
  if (attacker?.team === 'hero' && target.erasedUntil > game.time) dmg *= 1.25;
  if (attacker?.strikeReady) dmg *= 1.5;
  return Math.round(dmg);
}

export function applyHit(game, attacker, target, spec, dir) {
  const hit = {
    attacker, dmg: scaleDamage(game, attacker, target, spec.dmg, spec.type), poise: spec.poise ?? spec.dmg, knock: spec.knock ?? 2,
    launch: spec.launch ?? 0, juggle: spec.juggle, stun: spec.stun, dir: dir.clone().setY(0).normalize(), type: spec.type || 'light',
    unblockable: !!spec.unblockable, parryable: spec.parryable !== false, flashColor: spec.flash ?? 0xffffff, spike: spec.spike,
  };
  const res = target.receive(hit);
  game.onHitResult(attacker, target, res, hit, spec);
  return res;
}

/** Melee arc in front of the attacker. Returns targets hit. */
export function melee(game, attacker, spec, already = null) {
  const fwd = attacker.forward;
  const origin = attacker.pos;
  const out = [];
  for (const t of hostiles(game, attacker.team, attacker.faction)) {
    if (already && already.has(t.id)) continue;
    _v.set(t.pos.x - origin.x, 0, t.pos.z - origin.z);
    const d = _v.length() - t.radius;
    if (d > spec.range) continue;
    const dy = (t.pos.y + t.height * 0.5) - (origin.y + attacker.height * 0.5);
    if (Math.abs(dy) > (spec.vrange ?? 2.2) + t.height * 0.3) continue;
    if ((spec.arc ?? TAU) < TAU - 0.01 && d > 0.4) {
      const ang = Math.acos(Math.max(-1, Math.min(1, _v.normalize().dot(fwd))));
      if (ang > (spec.arc ?? TAU) / 2) continue;
    }
    const dir = d > 0.05 ? new THREE.Vector3(t.pos.x - origin.x, 0, t.pos.z - origin.z).normalize() : fwd.clone();
    const res = applyHit(game, attacker, t, spec, dir);
    already?.add(t.id);
    out.push({ target: t, res });
  }
  // the environment reacts to anything with weight behind it
  const strike = origin.clone().addScaledVector(fwd, Math.min(spec.range, 2)).setY(origin.y + 1);
  game.props.damageSphere(strike, spec.propR ?? 1.6, spec.propPower ?? spec.dmg * 0.6, fwd);
  if (spec.destroy) game.city.damageSphere(strike, spec.destroyR ?? 2.5, spec.destroy, { dir: fwd });
  game.shorts?.onStrike(strike, spec.propR ?? 1.6, attacker);
  return out;
}

/** Radial blast. */
export function blast(game, attacker, team, center, radius, spec, already = null) {
  const out = [];
  for (const t of hostiles(game, team, attacker?.faction)) {
    if (already && already.has(t.id)) continue;
    const c = t.center;
    const d = c.distanceTo(center) - t.radius;
    if (d > radius) continue;
    const dir = new THREE.Vector3(c.x - center.x, 0, c.z - center.z);
    if (dir.lengthSq() < 1e-4) dir.copy(attacker?.forward || new THREE.Vector3(0, 0, 1));
    const fall = spec.falloff === false ? 1 : 1 - Math.min(0.6, Math.max(0, d) / radius) ;
    const res = applyHit(game, attacker, t, { ...spec, dmg: spec.dmg * fall }, dir.normalize());
    already?.add(t.id);
    out.push({ target: t, res });
  }
  if (spec.propPower !== 0) game.props.damageSphere(center, radius, spec.propPower ?? spec.dmg, null);
  game.shorts?.onStrike(center, radius, attacker || { team });
  if (spec.destroy) game.city.damageSphere(center, spec.destroyR ?? radius, spec.destroy, {});
  return out;
}

/** Capsule (beam / dash path) from a to b. */
export function sweep(game, attacker, team, a, b, width, spec, already = null) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const len2 = ab.lengthSq() || 1;
  const out = [];
  for (const t of hostiles(game, team, attacker?.faction)) {
    if (already && already.has(t.id)) continue;
    const c = t.center;
    const k = Math.max(0, Math.min(1, new THREE.Vector3().subVectors(c, a).dot(ab) / len2));
    const p = a.clone().addScaledVector(ab, k);
    if (p.distanceTo(c) - t.radius > width) continue;
    const dir = ab.clone().setY(0).normalize();
    const res = applyHit(game, attacker, t, spec, dir);
    already?.add(t.id);
    out.push({ target: t, res });
  }
  return out;
}
