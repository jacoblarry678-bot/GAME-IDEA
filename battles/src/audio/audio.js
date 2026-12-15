/**
 * Procedural audio: every sound effect is synthesised with WebAudio when it
 * plays, so the game ships with no audio files. Buses: music, sfx, ui, with a
 * shared reverb send. Positional SFX use distance attenuation + stereo pan.
 */
import { clamp } from '../core/util.js';

export class AudioSys {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.listener = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
    this.lastPlay = new Map();
    settings.onChange(() => this.applyVolumes());
  }

  /** Must be called from a user gesture (click / key). Safe to call repeatedly. */
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch { this.ctx = null; return; }
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp).connect(c.destination);
    this.music = c.createGain(); this.music.connect(this.master);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.ui = c.createGain(); this.ui.connect(this.master);
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.impulse(2.6, 2.4);
    this.reverbSend = c.createGain(); this.reverbSend.gain.value = 0.9;
    this.reverbSend.connect(this.reverb).connect(this.master);
    this.noise = this.makeNoise(2);
    this.dist = c.createWaveShaper();
    this.dist.curve = this.distCurve(60);
    this.applyVolumes();
    this.onReady?.();
  }

  get ready() { return !!this.ctx && this.ctx.state !== 'closed'; }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.get('masterVolume'), t, 0.05);
    this.music.gain.setTargetAtTime(s.get('musicVolume') * 0.55, t, 0.05);
    this.sfx.gain.setTargetAtTime(s.get('sfxVolume'), t, 0.05);
    this.ui.gain.setTargetAtTime(s.get('sfxVolume') * 0.6, t, 0.05);
  }

  makeNoise(sec) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  impulse(sec, decay) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return b;
  }
  distCurve(k) {
    const n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i * 2) / n - 1; curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x)); }
    return curve;
  }

  setListener(pos, yaw) {
    this.listener.x = pos.x; this.listener.y = pos.y; this.listener.z = pos.z;
    this.listener.rx = Math.cos(yaw); this.listener.rz = -Math.sin(yaw);
  }

  /** Output node for a one-shot: handles volume, distance and stereo pan. */
  out(bus, vol = 1, at = null, rev = 0.15) {
    const c = this.ctx;
    const g = c.createGain();
    let v = vol;
    let node = g;
    if (at) {
      const dx = at.x - this.listener.x, dy = at.y - this.listener.y, dz = at.z - this.listener.z;
      const d = Math.hypot(dx, dy, dz);
      v *= 1 / (1 + Math.max(0, d - 4) / 14);
      if (v < 0.015) return null;
      if (c.createStereoPanner) {
        const p = c.createStereoPanner();
        const side = d > 0.01 ? (dx * this.listener.rx + dz * this.listener.rz) / d : 0;
        p.pan.value = clamp(side * 0.8, -0.8, 0.8);
        g.connect(p); node = p;
      }
    }
    g.gain.value = v;
    node.connect(bus);
    if (rev > 0) { const s = c.createGain(); s.gain.value = rev; node.connect(s).connect(this.reverbSend); }
    return g;
  }

  osc(type, f, t, dur, dest) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (dest) o.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  noiseSrc(t, dur, dest) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise; s.loop = true;
    if (dest) s.connect(dest);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
    return s;
  }
  env(t, a, peak, d, sustain = 0) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + d);
    return g;
  }
  filter(type, f, q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

  /** Play a named effect. opts: { at, vol, pitch } */
  play(name, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const fn = SFX[name];
    if (!fn) return;
    // simple voice limiting so 12 simultaneous hits don't clip
    const nowMs = performance.now();
    const last = this.lastPlay.get(name) || 0;
    if (nowMs - last < (opts.minGap ?? 28)) return;
    this.lastPlay.set(name, nowMs);
    const bus = name.startsWith('ui') ? this.ui : this.sfx;
    const out = this.out(bus, opts.vol ?? 1, opts.at || null, opts.rev ?? 0.18);
    if (!out) return;
    try { fn(this, this.ctx.currentTime + 0.005, out, opts.pitch ?? 1, opts); } catch (e) { console.warn('sfx', name, e); }
  }
}

const SFX = {
  swing(a, t, out, p) {
    const n = a.noiseSrc(t, 0.22, null);
    const bp = a.filter('bandpass', 500 * p, 1.2);
    bp.frequency.exponentialRampToValueAtTime(2400 * p, t + 0.14);
    const g = a.env(t, 0.04, 0.45, 0.16);
    n.disconnect(); n.connect(bp).connect(g).connect(out);
  },
  hit(a, t, out, p) {
    const g = a.env(t, 0.002, 0.9, 0.16);
    const o = a.osc('sine', 170 * p, t, 0.18, g); o.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    g.connect(out);
    const n = a.noiseSrc(t, 0.07, null), hp = a.filter('highpass', 1400), g2 = a.env(t, 0.001, 0.5, 0.06);
    n.disconnect(); n.connect(hp).connect(g2).connect(out);
  },
  heavyHit(a, t, out, p) {
    const g = a.env(t, 0.002, 1.1, 0.35);
    const o = a.osc('sine', 120 * p, t, 0.4, g); o.frequency.exponentialRampToValueAtTime(32, t + 0.3);
    g.connect(out);
    const n = a.noiseSrc(t, 0.25, null), lp = a.filter('lowpass', 2600), g2 = a.env(t, 0.001, 0.8, 0.22);
    lp.frequency.exponentialRampToValueAtTime(300, t + 0.22);
    n.disconnect(); n.connect(lp).connect(g2).connect(out);
    const g3 = a.env(t, 0.001, 0.25, 0.08), lp3 = a.filter('lowpass', 900);
    a.osc('square', 90 * p, t, 0.1, lp3); lp3.connect(g3).connect(out);
  },
  block(a, t, out) {
    const g = a.env(t, 0.001, 0.6, 0.18);
    const o = a.osc('triangle', 520, t, 0.2, g); o.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    g.connect(out);
    const n = a.noiseSrc(t, 0.05, null), bp = a.filter('bandpass', 3000, 2), g2 = a.env(t, 0.001, 0.35, 0.05);
    n.disconnect(); n.connect(bp).connect(g2).connect(out);
  },
  parry(a, t, out) {
    const g = a.env(t, 0.001, 0.7, 0.9);
    const car = a.osc('sine', 1320, t, 1, g);
    const mod = a.osc('sine', 1320 * 1.41, t, 1, null);
    const mg = a.ctx.createGain(); mg.gain.setValueAtTime(900, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.8);
    mod.disconnect(); mod.connect(mg).connect(car.frequency);
    g.connect(out);
  },
  dodge(a, t, out) {
    const n = a.noiseSrc(t, 0.2, null), bp = a.filter('bandpass', 2400, 0.8);
    bp.frequency.exponentialRampToValueAtTime(700, t + 0.18);
    const g = a.env(t, 0.02, 0.35, 0.17);
    n.disconnect(); n.connect(bp).connect(g).connect(out);
  },
  perfect(a, t, out) {
    const g = a.env(t, 0.25, 0.5, 1.0);
    const o = a.osc('sine', 880, t, 1.3, g); o.frequency.exponentialRampToValueAtTime(110, t + 1.2);
    const o2 = a.osc('triangle', 1320, t, 1.3, g); o2.frequency.exponentialRampToValueAtTime(165, t + 1.2);
    g.connect(out);
  },
  energy(a, t, out, p) {
    const g = a.env(t, 0.005, 0.55, 0.35);
    const o = a.osc('sawtooth', 900 * p, t, 0.4, null); o.frequency.exponentialRampToValueAtTime(160 * p, t + 0.3);
    const lp = a.filter('lowpass', 3000); lp.frequency.exponentialRampToValueAtTime(500, t + 0.3);
    o.disconnect(); o.connect(lp).connect(g).connect(out);
    const s = a.osc('sine', 220 * p, t, 0.35, g); s.frequency.exponentialRampToValueAtTime(60, t + 0.3);
  },
  bolt(a, t, out, p) {
    const g = a.env(t, 0.003, 0.35, 0.22);
    const o = a.osc('square', 700 * p, t, 0.25, null); o.frequency.exponentialRampToValueAtTime(220 * p, t + 0.2);
    const lp = a.filter('lowpass', 2200); o.disconnect(); o.connect(lp).connect(g).connect(out);
  },
  explosion(a, t, out, p, o = {}) {
    const size = o.size ?? 1;
    const dur = 0.8 + size * 0.6;
    const n = a.noiseSrc(t, dur, null), lp = a.filter('lowpass', 3200);
    lp.frequency.exponentialRampToValueAtTime(90, t + dur);
    const g = a.env(t, 0.005, 1.0, dur);
    n.disconnect(); n.connect(lp).connect(g).connect(out);
    const gb = a.env(t, 0.005, 1.2, 0.7);
    const b = a.osc('sine', 75 * p, t, 0.8, gb); b.frequency.exponentialRampToValueAtTime(28, t + 0.7); gb.connect(out);
  },
  rumble(a, t, out, p, o = {}) {
    const dur = o.dur ?? 2.5;
    const n = a.noiseSrc(t, dur, null), lp = a.filter('lowpass', 260);
    const g = a.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.disconnect(); n.connect(lp).connect(g).connect(out);
    const n2 = a.noiseSrc(t + 0.1, dur * 0.7, null), bp = a.filter('bandpass', 900, 0.7), g2 = a.env(t + 0.1, 0.05, 0.35, dur * 0.7);
    n2.disconnect(); n2.connect(bp).connect(g2).connect(out);
  },
  crumble(a, t, out, p) {
    for (let i = 0; i < 4; i++) {
      const tt = t + i * 0.05 + Math.random() * 0.04;
      const n = a.noiseSrc(tt, 0.1, null), bp = a.filter('bandpass', (600 + Math.random() * 1200) * p, 1.5), g = a.env(tt, 0.002, 0.4, 0.09);
      n.disconnect(); n.connect(bp).connect(g).connect(out);
    }
  },
  portalOpen(a, t, out) {
    const g = a.env(t, 0.15, 0.5, 1.1);
    const o = a.osc('sine', 180, t, 1.3, g); o.frequency.exponentialRampToValueAtTime(720, t + 0.9);
    const m = a.osc('sine', 7, t, 1.3, null); const mg = a.ctx.createGain(); mg.gain.value = 40; m.disconnect(); m.connect(mg).connect(o.frequency);
    const o2 = a.osc('triangle', 1080, t + 0.25, 0.9, g); o2.frequency.exponentialRampToValueAtTime(2160, t + 1.0);
    g.connect(out);
  },
  portalEnter(a, t, out) {
    const n = a.noiseSrc(t, 0.4, null), bp = a.filter('bandpass', 300, 1);
    bp.frequency.exponentialRampToValueAtTime(4000, t + 0.3);
    const g = a.env(t, 0.25, 0.5, 0.12);
    n.disconnect(); n.connect(bp).connect(g).connect(out);
    const g2 = a.env(t + 0.28, 0.003, 0.35, 0.6);
    a.osc('sine', 1568, t + 0.28, 0.7, g2); a.osc('sine', 2093, t + 0.32, 0.7, g2); g2.connect(out);
  },
  transform(a, t, out) {
    // riser
    const n = a.noiseSrc(t, 1.3, null), bp = a.filter('bandpass', 200, 2);
    bp.frequency.exponentialRampToValueAtTime(6000, t + 1.2);
    const g = a.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 1.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    n.disconnect(); n.connect(bp).connect(g).connect(out);
    const r = a.osc('sawtooth', 110, t, 1.25, null), rl = a.filter('lowpass', 800), rg = a.ctx.createGain();
    r.frequency.exponentialRampToValueAtTime(440, t + 1.2);
    rg.gain.setValueAtTime(0.0001, t); rg.gain.exponentialRampToValueAtTime(0.3, t + 1.15); rg.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    r.disconnect(); r.connect(rl).connect(rg).connect(out);
    // impact + chord
    const ti = t + 1.25;
    SFX.explosion(a, ti, out, 1, { size: 1.4 });
    const cg = a.env(ti, 0.05, 0.5, 2.6);
    const lp = a.filter('lowpass', 600); lp.frequency.exponentialRampToValueAtTime(4000, ti + 0.6);
    for (const f of [110, 164.8, 220, 277.2, 329.6]) for (const d of [-6, 6]) { const o = a.osc('sawtooth', f, ti, 2.8, lp); o.detune.value = d; }
    lp.connect(cg).connect(out);
  },
  revert(a, t, out) {
    const g = a.env(t, 0.02, 0.4, 0.8);
    const o = a.osc('sawtooth', 440, t, 0.9, null); o.frequency.exponentialRampToValueAtTime(80, t + 0.8);
    const lp = a.filter('lowpass', 1800); lp.frequency.exponentialRampToValueAtTime(200, t + 0.8);
    o.disconnect(); o.connect(lp).connect(g).connect(out);
  },
  glitch(a, t, out) {
    const g = a.ctx.createGain(); g.gain.value = 0.25; g.connect(out);
    for (let i = 0; i < 9; i++) {
      const tt = t + i * 0.035;
      const o = a.osc('square', 80 + Math.random() * 1600, tt, 0.03, null);
      const gg = a.env(tt, 0.001, 0.8, 0.03); o.disconnect(); o.connect(gg).connect(g);
    }
    const n = a.noiseSrc(t, 0.3, null), hp = a.filter('highpass', 3000), gn = a.env(t, 0.001, 0.5, 0.3);
    n.disconnect(); n.connect(hp).connect(gn).connect(g);
  },
  roar(a, t, out, p) {
    const dur = 1.6;
    const g = a.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.7, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f1 = a.filter('bandpass', 500, 4), f2 = a.filter('bandpass', 1100, 5);
    for (const [f, d] of [[70 * p, 0], [70.7 * p, 8], [105 * p, -5]]) {
      const o = a.osc('sawtooth', f, t, dur, null); o.detune.value = d;
      o.frequency.linearRampToValueAtTime(f * 0.8, t + dur);
      o.disconnect(); o.connect(f1); o.connect(f2);
    }
    const dist = a.ctx.createWaveShaper(); dist.curve = a.dist.curve;
    f1.connect(dist); f2.connect(dist); dist.connect(g).connect(out);
    SFX.rumble(a, t, out, 1, { dur: 1.8 });
  },
  pickup(a, t, out) {
    const notes = [880, 1108.7, 1318.5, 1760];
    notes.forEach((f, i) => { const g = a.env(t + i * 0.06, 0.003, 0.3, 0.3); a.osc('triangle', f, t + i * 0.06, 0.35, g); g.connect(out); });
  },
  fragment(a, t, out) {
    const notes = [440, 554.4, 659.3, 880, 1108.7, 1318.5];
    notes.forEach((f, i) => { const g = a.env(t + i * 0.09, 0.01, 0.28, 1.4); a.osc('sine', f, t + i * 0.09, 1.5, g); a.osc('triangle', f * 2, t + i * 0.09, 0.4, g); g.connect(out); });
  },
  achievement(a, t, out) {
    [[659.3, 0], [880, 0.1], [1318.5, 0.2]].forEach(([f, d]) => { const g = a.env(t + d, 0.004, 0.3, 0.7); a.osc('sine', f, t + d, 0.8, g); g.connect(out); });
  },
  levelup(a, t, out) {
    [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => { const g = a.env(t + i * 0.07, 0.004, 0.25, 0.9); a.osc('triangle', f, t + i * 0.07, 1, g); g.connect(out); });
  },
  shield(a, t, out) {
    const g = a.env(t, 0.2, 0.4, 1.4);
    for (const f of [329.6, 440, 659.3]) { const o = a.osc('sine', f, t, 1.6, g); o.frequency.linearRampToValueAtTime(f * 1.5, t + 0.4); }
    g.connect(out);
  },
  charge(a, t, out) {
    const g = a.env(t, 0.003, 0.3, 0.25);
    a.osc('sine', 1760, t, 0.3, g); a.osc('sine', 2637, t + 0.05, 0.3, g); g.connect(out);
  },
  land(a, t, out) {
    const g = a.env(t, 0.002, 0.45, 0.15);
    const o = a.osc('sine', 110, t, 0.18, g); o.frequency.exponentialRampToValueAtTime(40, t + 0.14); g.connect(out);
  },
  step(a, t, out, p) {
    const n = a.noiseSrc(t, 0.05, null), lp = a.filter('lowpass', 700 * p), g = a.env(t, 0.002, 0.12, 0.05);
    n.disconnect(); n.connect(lp).connect(g).connect(out);
  },
  beam(a, t, out, p, o = {}) {
    const dur = o.dur ?? 1.6;
    const g = a.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.1); g.gain.setValueAtTime(0.5, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = a.filter('lowpass', 2500);
    for (const [f, d] of [[110 * p, 0], [110.5 * p, 12], [220 * p, -7]]) { const os = a.osc('sawtooth', f, t, dur, lp); os.detune.value = d; }
    const n = a.noiseSrc(t, dur, null), bp = a.filter('bandpass', 1800, 0.8); n.disconnect(); n.connect(bp).connect(g);
    lp.connect(g).connect(out);
  },
  blip(a, t, out, p) {
    const g = a.env(t, 0.003, 0.18, 0.06);
    const o = a.osc('square', 300 * p, t, 0.07, null), bp = a.filter('bandpass', 1200, 2);
    o.disconnect(); o.connect(bp).connect(g).connect(out);
  },
  heartbeat(a, t, out) {
    for (const d of [0, 0.22]) { const g = a.env(t + d, 0.005, 0.6, 0.16); const o = a.osc('sine', 60, t + d, 0.2, g); o.frequency.exponentialRampToValueAtTime(35, t + d + 0.15); g.connect(out); }
  },
  ui_hover(a, t, out) { const g = a.env(t, 0.002, 0.12, 0.05); a.osc('triangle', 1400, t, 0.06, g); g.connect(out); },
  ui_click(a, t, out) { const g = a.env(t, 0.002, 0.25, 0.12); const o = a.osc('square', 660, t, 0.13, a.filter('lowpass', 2400)); o.disconnect(); o.connect(g); a.osc('sine', 1320, t + 0.03, 0.1, g); g.connect(out); },
  ui_back(a, t, out) { const g = a.env(t, 0.002, 0.2, 0.12); const o = a.osc('triangle', 520, t, 0.13, g); o.frequency.exponentialRampToValueAtTime(300, t + 0.1); g.connect(out); },
  ui_deny(a, t, out) { const g = a.env(t, 0.002, 0.25, 0.18), lp = a.filter('lowpass', 900); a.osc('square', 140, t, 0.2, lp); lp.connect(g).connect(out); },
  triangle(a, t, out) {
    const g = a.env(t, 0.4, 0.35, 2.4);
    for (const f of [220, 330, 440.5]) a.osc('sine', f, t, 2.8, g);
    g.connect(out);
  },
};
