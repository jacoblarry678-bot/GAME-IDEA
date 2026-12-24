// All sound is synthesised; there are no audio files.
let ctx, out, buf; export let volume = .6;
export function setVolume(v) { volume = v; if (out) out.gain.value = v; }
export function startAudio() {
  if (ctx) return void ctx.resume?.();
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination);
    buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); // surf
    s.buffer = buf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .05; l.frequency.value = .11; lg.gain.value = .03; l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(out); s.start(); l.start();
  } catch { ctx = null; }
}
function noise(v, dur, freq, type = 'lowpass', pan = 0, q = .7) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime;
  s.buffer = buf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * .25), t + dur);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); p.pan.value = pan; s.connect(f).connect(g).connect(p).connect(out); s.start(t, Math.random()); s.stop(t + dur);
}
function tone(v, dur, a, b = a, type = 'sine', pan = 0, at = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur); p.pan.value = pan; o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + dur);
}
const S = {
  carbine: (v, p) => { noise(v * .8, .16, 3200, 'lowpass', p); tone(v * .5, .09, 210, 70, 'square', p); },
  chatter: (v, p) => { noise(v * .55, .08, 4600, 'bandpass', p); tone(v * .3, .05, 320, 120, 'square', p); },
  foghorn: (v, p) => { noise(v, .38, 1700, 'lowpass', p); tone(v * .8, .25, 120, 45, 'sawtooth', p); },
  longglass: (v, p) => { noise(v, .6, 5200, 'lowpass', p); tone(v * .6, .3, 170, 40, 'square', p); },
  mortar: (v, p) => { tone(v, .22, 180, 60, 'sine', p); noise(v * .4, .15, 700, 'lowpass', p); },
  boom: (v, p) => { noise(v, .9, 900, 'lowpass', p); tone(v, .6, 90, 28, 'sine', p); },
  hit: v => tone(v * .4, .06, 900, 700, 'triangle'), head: v => { tone(v * .5, .16, 1500, 1450, 'triangle'); }, hurt: v => { tone(v * .5, .14, 170, 80, 'triangle'); noise(v * .25, .08, 900); },
  build: (v, p) => { tone(v * .45, .07, 240, 150, 'triangle', p); noise(v * .35, .07, 1500, 'bandpass', p); }, break: (v, p) => { noise(v * .7, .28, 1300, 'bandpass', p); tone(v * .3, .12, 140, 70, 'triangle', p); },
  chop: (v, p) => { tone(v * .5, .09, 320, 170, 'triangle', p); noise(v * .3, .05, 2200, 'bandpass', p); }, swing: v => noise(v * .15, .14, 1100, 'bandpass'),
  chest: (v, p) => [392, 494, 587, 784].forEach((f, i) => tone(v * .3, .4, f, f, 'triangle', p, i * .07)), pickup: v => { tone(v * .25, .09, 520, 700, 'triangle'); }, reload: v => { noise(v * .3, .04, 3000, 'highpass'); tone(v * .2, .05, 700, 500, 'square', 0, .12); },
  used: v => [440, 554, 659].forEach((f, i) => tone(v * .25, .3, f, f, 'sine', 0, i * .08)), bell: v => { for (let i = 0; i < 3; i++) for (const [m, q] of [[1, .5], [2.4, .2], [3.9, .1]]) tone(v * q, 2, 220 * m, 219 * m, 'sine', 0, i * .9); },
  step: (v, p) => noise(v * .14, .06, 520, 'lowpass', p), land: v => noise(v * .4, .16, 420), kill: v => { tone(v * .35, .14, 660); tone(v * .35, .3, 990, 990, 'sine', 0, .1); }, win: v => [262, 330, 392, 523, 659].forEach((f, i) => tone(v * .3, .8, f, f, 'triangle', 0, i * .13)),
};
export function sound(name, v = 1, pan = 0) { if (!ctx || ctx.state !== 'running' || v < .015 || volume === 0) return; S[name]?.(Math.min(1, v) * .6, Math.max(-.9, Math.min(.9, pan))); }
