/**
 * Forgotten abilities (Chapter 10). Erasers and the Forgotten Player can make
 * the active hero FORGET one ability for a few seconds: its HUD tile reads
 * FORGOTTEN and the button does nothing. An ability comes back when its timer
 * runs out, when the Eraser that took it is destroyed, or when a Memory is
 * picked up. Nothing here is permanent and nothing is saved.
 *
 * Chapter 11: the Forgotten God pays for its power by FADING — it forgets its
 * own abilities one by one (source 'fading', no timer) until it reverts. While
 * in that form nothing else can make Colton forget: he is UNMEASURED.
 */
export const FORGET_ABS = {
  energy: 'Energy attack',
  blink: 'Blink / Portal',
  dodge: 'Dodge',
  transform: 'Transform',
  block: 'Block & parry',
  assist: 'Friend assists',
  team: 'Supernova Breaker',
};

export class Forgetting {
  constructor(game) {
    this.g = game;
    this.t = {};      // ability -> seconds left
    this.src = {};    // ability -> the enemy that took it (or null)
    this.taken = 0;   // abilities forgotten this run (stats)
  }

  reset() { this.t = {}; this.src = {}; }

  has(ab) { return (this.t[ab] || 0) > 0; }
  get count() { let n = 0; for (const k in this.t) if (this.t[k] > 0) n++; return n; }

  /** Abilities the active hero actually has, so a forget always costs something. */
  candidates() {
    const g = this.g, pl = g.player;
    const out = ['energy', 'blink', 'dodge', 'block'];
    if (pl.kit === 'isaiah' || g.unlocks.maxpower) out.push('transform');
    if (g.assists?.any) out.push('assist');
    if (g.companion?.enabled) out.push('team');
    return out.filter((a) => !this.has(a));
  }

  /** Forget one ability. `ab` may be null to pick one at random. Returns the ability or null. */
  forget(ab, dur, source = null, { max = 2, exact = false, quiet = false } = {}) {
    const g = this.g, pl = g.player;
    if (!pl?.alive || g.invincible) return null;
    if (source !== 'fading' && pl.form === 'forgottengod') {
      if ((this._unmT || 0) < g.time) { this._unmT = g.time + 2; g.popup('UNMEASURED — nothing left to take', 'perfect'); g.events.emit('unmeasured'); }
      return null;
    }
    if (this.count >= max) return null;
    const pool = this.candidates();
    if (!pool.length) return null;
    if (!ab || !pool.includes(ab)) ab = pool[Math.floor(Math.random() * pool.length)];
    // keeping the promise (Chapter 10's ending) makes the forgetting shorter
    const mul = !exact && g.mode === 'freeroam' && g.profile?.data.choices?.ch10 === 'promise' ? 0.5 : 1;
    this.t[ab] = dur * mul;
    this.src[ab] = source;
    this.taken++;
    g.profile?.stat('abilitiesForgotten');
    if (ab === 'transform' && pl.transformed) pl.revert?.(false);
    if (ab === 'blink' && pl.aiming) { pl.aiming = false; pl.portalHold = -1; g.camera.setAim?.(false); }
    if (ab === 'block') pl.blocking = false;
    if (quiet) { g.events.emit('forgot', ab); return ab; }
    g.popup(`FORGOTTEN — ${FORGET_ABS[ab]} (${Math.ceil(this.t[ab])}s)`, 'warn');
    g.audio.play('glitch', { pitch: 0.55, vol: 0.55 });
    g.engine.grade.uniforms.uAberration.value = 1.2;
    g.events.emit('forgot', ab);
    if (!g._forgetTip) {
      g._forgetTip = true;
      g.ui.hint('An Eraser made you FORGET an ability. It comes back on its own, or the moment you destroy the Eraser that took it.', 9);
    }
    return ab;
  }

  remember(ab, { quiet = false } = {}) {
    if (!this.has(ab)) return false;
    this.t[ab] = 0; this.src[ab] = null;
    const g = this.g;
    if (!quiet) {
      g.popup(`REMEMBERED — ${FORGET_ABS[ab]}`, 'good');
      g.audio.play('pickup', { pitch: 1.3, vol: 0.5 });
      g.fx.ring(g.player.pos.clone().setY(g.player.pos.y + 0.2), 0x5affd8, 0.4, 2.4, 0.5);
    }
    g.events.emit('remembered', ab);
    return true;
  }

  rememberAll(opts) { let n = 0; for (const k in this.t) if (this.remember(k, opts)) n++; return n; }

  /** Abilities faded by the Forgotten God (Chapter 11). */
  faded() { return Object.keys(this.t).filter((k) => this.t[k] > 0 && this.src[k] === 'fading'); }
  rememberSource(src, opts) { let n = 0; for (const k in this.src) if (this.src[k] === src && this.remember(k, opts)) n++; return n; }

  /** The Eraser that took an ability was destroyed: it gives the ability back. */
  sourceGone(src) { for (const k in this.src) if (this.src[k] === src && this.has(k)) this.remember(k); }

  update(dt) {
    for (const k in this.t) {
      if (this.t[k] <= 0) continue;
      this.t[k] -= dt;
      if (this.t[k] <= 0) this.remember(k);
    }
  }

  /** HUD: one entry per forgotten ability. */
  list() { return Object.keys(this.t).filter((k) => this.t[k] > 0).map((k) => ({ id: k, name: FORGET_ABS[k], t: this.t[k], faded: this.src[k] === 'fading' })); }
}
