import json, sys, wave
import numpy as np

SR = 44100
DUR = float(sys.argv[3]) if len(sys.argv) > 3 else 56.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)

def lp(x, a):  # one-pole lowpass, a in (0,1): smaller = darker
    y = np.empty_like(x); s = 0.0
    for i in range(len(x)):
        s += a * (x[i] - s); y[i] = s
    return y

def lp_fast(x, cutoff):
    # FFT brick-ish lowpass (fast for long signals)
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / (1 + (f / cutoff) ** 4)
    return np.fft.irfft(X, len(x))

def bp_fast(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= (1 / (1 + (f / hi) ** 4)) * (1 / (1 + (lo / np.maximum(f, 1)) ** 4))
    return np.fft.irfft(X, len(x))

def add(sig, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N: return
    sig = sig[: N - i]
    L[i:i + len(sig)] += sig * gain * np.sqrt(0.5 * (1 - pan))
    R[i:i + len(sig)] += sig * gain * np.sqrt(0.5 * (1 + pan))

def env(n, a, d):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)

def footstep():
    n = int(SR * 2.2); t = np.arange(n) / SR
    f = 38 * np.exp(-t * 3) + 24
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.005, 0.45)
    crunch = lp_fast(rng.standard_normal(n), 900) * env(n, 0.002, 0.18) * 0.6
    rumble = lp_fast(rng.standard_normal(n), 120) * env(n, 0.05, 0.8) * 1.5
    return boom * 1.2 + crunch + rumble

def crash(big=1.0):
    n = int(SR * 3.0)
    x = rng.standard_normal(n)
    # crumbling: noise modulated by random grain bursts
    grains = np.zeros(n)
    for _ in range(int(40 * big)):
        p = int(rng.uniform(0, 0.6 * n)); m = int(SR * rng.uniform(0.01, 0.08))
        grains[p:p + m] += rng.uniform(0.3, 1.0) * np.exp(-np.arange(min(m, n - p)) / (m / 3))
    body = bp_fast(x, 150, 3500) * (0.25 + grains) * env(n, 0.01, 0.9)
    low = lp_fast(rng.standard_normal(n), 150) * env(n, 0.02, 1.0) * 2.0
    glass = bp_fast(rng.standard_normal(n), 3000, 9000) * grains * 0.25
    return body * 0.6 + low + glass

def explosion():
    n = int(SR * 4.0); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    e = env(n, 0.003, 0.9)
    s = lp_fast(x, 600) * e * 3 + bp_fast(x, 600, 4000) * env(n, 0.001, 0.25) * 0.8
    sub = np.sin(2 * np.pi * np.cumsum(55 * np.exp(-t * 2) + 20) / SR) * env(n, 0.002, 0.6) * 1.2
    return s + sub

def roar(length=3.4):
    n = int(SR * length); t = np.arange(n) / SR
    u = t / length
    f0 = 95 + 70 * np.sin(np.pi * np.minimum(1, u * 1.4)) - 30 * u + 3 * np.sin(2 * np.pi * 7 * t)
    ph = 2 * np.pi * np.cumsum(f0) / SR
    saw = sum(np.sin(ph * k) / k for k in range(1, 40))
    rough = 1 + 0.5 * lp_fast(rng.standard_normal(n), 60)
    src = saw * rough + 0.6 * rng.standard_normal(n)
    # formants (rough vowel "aaa" -> "ooo"), screechy top
    out = bp_fast(src, 300, 1200) * 1.0 + bp_fast(src, 1800, 3200) * 0.6 + bp_fast(src, 80, 300) * 0.8
    # metallic screech layer (classic kaiju), detuned pair
    f1 = 620 + 220 * np.sin(np.pi * np.minimum(1, u * 1.2)) - 150 * u
    scr = np.sign(np.sin(2 * np.pi * np.cumsum(f1) / SR)) * 0.25 + np.sign(np.sin(2 * np.pi * np.cumsum(f1 * 1.013) / SR)) * 0.25
    scr = bp_fast(scr, 500, 5000) * 0.5
    a = np.minimum(1, t / 0.25) * np.minimum(1, (length - t) / 0.9)
    return (out + scr) * a * 0.7

def splash():
    n = int(SR * 2.0)
    x = rng.standard_normal(n)
    return bp_fast(x, 300, 6000) * env(n, 0.02, 0.5) * 0.7 + lp_fast(rng.standard_normal(n), 200) * env(n, 0.02, 0.6)

def emerge(length=8.0):
    n = int(SR * length); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    a = np.minimum(1, t / 2.0) * np.minimum(1, (length - t) / 2.5)
    churn = bp_fast(x, 200, 3000) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * t) ** 2)
    return (churn * 0.8 + lp_fast(rng.standard_normal(n), 120) * 2) * a

def charge(length=2.8):
    n = int(SR * length); t = np.arange(n) / SR; u = t / length
    f = 80 + 900 * u ** 2
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.5 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)
    crackle = (rng.random(n) < 0.002 * (1 + 8 * u)) * rng.standard_normal(n) * 4
    crackle = bp_fast(crackle, 1000, 8000)
    hum = np.sin(2 * np.pi * 50 * t) * 0.5
    return (tone * 0.35 + crackle * 0.5 + hum) * u ** 1.5

def beam(length=6.3):
    n = int(SR * length); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    a = np.minimum(1, t / 0.08) * np.minimum(1, (length - t) / 0.4)
    roar_ = lp_fast(x, 1500) * 1.6 + bp_fast(x, 2000, 7000) * 0.4
    whine = np.sin(2 * np.pi * np.cumsum(1400 + 80 * np.sin(2 * np.pi * 5 * t)) / SR) * 0.12
    sub = np.sin(2 * np.pi * 42 * t) * 0.8
    return (roar_ * (0.8 + 0.2 * np.sin(2 * np.pi * 13 * t)) + whine + sub) * a


def jet(length=5.5):
    n = int(SR * length); t = np.arange(n) / SR; u = t / length
    x = rng.standard_normal(n)
    # doppler-ish: loudness peaks mid-pass, whine pitch falls through the pass
    a = np.exp(-((u - 0.45) / 0.18) ** 2)
    roar_ = lp_fast(x, 2500) * 1.2
    f = 2200 - 1400 * np.tanh((u - 0.45) * 8)
    whine = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.15
    return (roar_ + whine) * a

def missile_launch():
    n = int(SR * 1.6); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    return (bp_fast(x, 400, 5000) * env(n, 0.01, 0.6) + lp_fast(rng.standard_normal(n), 300) * env(n, 0.005, 0.2) * 1.5) * 0.8

def pulse_boom():
    n = int(SR * 7.0); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    suck = bp_fast(x, 200, 4000) * np.exp(-((t - 0.0) / 0.05) ** 2)
    blast = lp_fast(x, 500) * env(n, 0.005, 2.2) * 4 + bp_fast(x, 500, 6000) * env(n, 0.002, 0.6) * 1.2
    sub = np.sin(2 * np.pi * np.cumsum(40 * np.exp(-t * 0.8) + 18) / SR) * env(n, 0.01, 2.5) * 2
    rumble = lp_fast(rng.standard_normal(n), 100) * env(n, 0.5, 3.0) * 3
    return blast + sub + rumble + suck

def cannon():
    n = int(SR * 2.5); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    crack = bp_fast(x, 300, 6000) * env(n, 0.001, 0.06) * 1.5
    body = lp_fast(x, 400) * env(n, 0.002, 0.5) * 2.5
    echo = np.zeros(n); d = int(SR * 0.35); echo[d:] = body[:-d] * 0.35
    return crack + body + echo

def tank_engine(length):
    n = int(SR * length); t = np.arange(n) / SR
    rumble = lp_fast(rng.standard_normal(n), 90) * 2.5
    chug = np.sin(2 * np.pi * 28 * t) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 9 * t))) * 0.4
    clank = bp_fast(rng.standard_normal(n), 1500, 5000) * (np.sin(2 * np.pi * 6 * t) > 0.9) * 0.4
    a = np.minimum(1, t / 1.5) * np.minimum(1, (length - t) / 2)
    return (rumble + chug + clank) * a

def heli(length):
    n = int(SR * length); t = np.arange(n) / SR
    chop = (0.5 + 0.5 * np.sin(2 * np.pi * 11 * t)) ** 6
    x = lp_fast(rng.standard_normal(n), 700) * chop * 2.0 + lp_fast(rng.standard_normal(n), 120) * 0.6
    whine = np.sin(2 * np.pi * 1900 * t) * 0.03
    a = np.minimum(1, t / 5) * np.minimum(1, (length - t) / 1)
    return (x + whine) * a

def maser(length):
    n = int(SR * length); t = np.arange(n) / SR
    hum = np.sin(2 * np.pi * 120 * t) * 0.6 + np.sin(2 * np.pi * 240.7 * t) * 0.3 + np.sin(2 * np.pi * 361 * t) * 0.2
    zap = (rng.random(n) < 0.004) * rng.standard_normal(n) * 6
    zap = bp_fast(zap, 800, 9000)
    buzz = bp_fast(np.sign(np.sin(2 * np.pi * 60 * t)) * 1.0, 200, 3000) * 0.4
    hiss = bp_fast(rng.standard_normal(n), 3000, 10000) * 0.25
    a = np.minimum(1, t / 0.15) * np.minimum(1, (length - t) / 0.3)
    return (hum + zap + buzz + hiss) * a

def pain_roar():
    r = roar(4.0)
    # pitch-wobble by resampling chunks for a strained, wavering cry
    idx = np.arange(len(r)) * (1.0 + 0.04 * np.sin(np.arange(len(r)) / SR * 2 * np.pi * 5))
    idx = np.clip(idx, 0, len(r) - 1).astype(int)
    return r[idx]


def heartbeat():
    n = int(SR * 1.0); t = np.arange(n) / SR
    def thump(f, d): return np.sin(2 * np.pi * np.cumsum(f * np.exp(-t * 6) + 32) / SR) * env(n, 0.004, d)
    b = thump(45, 0.12) + 0.7 * np.roll(thump(40, 0.1), int(SR * 0.28))
    return lp_fast(b, 180) * 1.6
def eggcrack(g):
    n = int(SR * 0.6); x = rng.standard_normal(n)
    clicks = (rng.random(n) < 0.004) * rng.standard_normal(n) * 6
    return bp_fast(x, 800, 7000) * env(n, 0.001, 0.03 + 0.05 * g) * 0.8 + bp_fast(clicks, 1500, 9000) * env(n, 0.001, 0.25) * 0.6 + lp_fast(x, 200) * env(n, 0.002, 0.15) * g
def hatch():
    c = crash(1.6); e = explosion() * 0.5
    m = max(len(c), len(e)); o = np.zeros(m); o[:len(c)] += c; o[:len(e)] += e; return o
def squeak(length=1.6):
    n = int(SR * length); t = np.arange(n) / SR; u = t / length
    f0 = 260 + 160 * np.sin(np.pi * np.minimum(1, u * 1.3)) - 60 * u + 12 * np.sin(2 * np.pi * 9 * t)
    ph = 2 * np.pi * np.cumsum(f0) / SR
    saw = sum(np.sin(ph * k) / k for k in range(1, 18))
    src = saw * (1 + 0.3 * lp_fast(rng.standard_normal(n), 40)) + 0.25 * rng.standard_normal(n)
    out = bp_fast(src, 500, 2200) + bp_fast(src, 2600, 4200) * 0.5
    a = np.minimum(1, t / 0.08) * np.minimum(1, (length - t) / 0.5)
    return out * a * 0.6
def pat():
    n = int(SR * 0.5); t = np.arange(n) / SR
    return np.sin(2 * np.pi * np.cumsum(70 * np.exp(-t * 10) + 40) / SR) * env(n, 0.003, 0.08) + lp_fast(rng.standard_normal(n), 1500) * env(n, 0.001, 0.04) * 0.4
def puff():
    n = int(SR * 1.2); t = np.arange(n) / SR
    return bp_fast(rng.standard_normal(n), 200, 3000) * env(n, 0.02, 0.3) * 0.8 + np.sin(2 * np.pi * 90 * t) * env(n, 0.01, 0.15) * 0.4

events = json.load(open(sys.argv[1]))
fs = footstep(); rs = roar(3.4)
crashes = [crash(rng.uniform(0.6, 1.4)) for _ in range(8)]
exps = [explosion() for _ in range(5)]
last_crash = -1
for e in events:
    t, ty, g = e['t'], e['type'], e['gain']
    pan = float(np.clip(e.get('x', 0) / 10, -0.8, 0.8))
    if ty == 'step': add(lp_fast(fs, 300) if e.get('far') else fs * rng.uniform(0.9, 1.1), t, 0.9 * g, -0.15 if e.get('side') == 'L' else 0.15)
    elif ty == 'crash':
        if t - last_crash < 0.06: continue
        last_crash = t; add(crashes[rng.integers(8)], t + rng.uniform(0, 0.05), 0.28 * g, pan)
    elif ty == 'explode': add(exps[rng.integers(5)], t, 0.35 * g, pan)
    elif ty == 'roar':
        if e.get('pain'): add(pain_roar(), t, 0.85)
        elif e.get('far'): add(lp_fast(roar(4.2), 1500), t, 0.75)
        else: add(lp_fast(roar(3.8), 2200) if e.get('soft') else roar(4.2 if g > 1 else 3.4), t, 0.95)
    elif ty == 'splash': add(splash(), t, 0.7)
    elif ty == 'emerge': add(emerge(8.0), t, 0.8)
    elif ty == 'charge': add(charge(2.0 if e.get('small') else 5.8 if e.get('long') else 2.8), t, 0.7 * g)
    elif ty == 'beam': add(beam(e.get('dur', 6.3)), t, 0.6)
    elif ty == 'jet': add(jet(e.get('dur', 5.5)), t, 0.55, float(np.clip(e.get('x', 0) / 30, -0.7, 0.7)))
    elif ty == 'missile': add(missile_launch(), t, 0.35, pan)
    elif ty == 'hit': add(exps[rng.integers(5)], t, 0.4, pan)
    elif ty == 'jetboom': add(exps[rng.integers(5)], t, 0.6, pan)
    elif ty == 'bigboom': add(explosion(), t, 0.75, pan)
    elif ty == 'pulse': add(pulse_boom(), t, 0.9)
    elif ty == 'cannon': add(cannon(), t, 0.3, float(np.clip(e.get('x', 0) / 10, -0.8, 0.8)))
    elif ty == 'tank': add(tank_engine(e.get('dur', 9) + 2), t, 0.35)
    elif ty == 'heli': add(heli(e.get('dur', 60)), t, 0.16, rng.uniform(-0.6, 0.6))
    elif ty == 'heartbeat': add(heartbeat(), t, 0.9 * g)
    elif ty == 'crack': add(eggcrack(g), t, 0.5 * g, rng.uniform(-0.4, 0.4))
    elif ty == 'hatch': add(hatch(), t, 0.8)
    elif ty == 'squeak': add(squeak(1.4 + 0.3 * g), t, 0.6 * g)
    elif ty == 'pat': add(pat(), t, 0.35 * g)
    elif ty == 'thump': add(pat() * 2, t, 0.5)
    elif ty == 'puff': add(puff(), t, 0.6)
    elif ty == 'minibeam': add(beam(e.get('dur', 2.4)) * 0.5, t, 0.5)
    elif ty == 'tankboom': add(exps[rng.integers(5)], t, 0.45, pan)
    elif ty == 'maser': add(maser(e.get('dur', 20)), t, 0.32, float(np.clip(e.get('x', 0) / 10, -0.8, 0.8)))

# score for part IV: soft mysterious pad -> lullaby motif -> warm brass
t = np.arange(N) / SR
pad = np.zeros(N)
for f in [55.0, 82.4, 110.0, 130.8, 164.8]:
    pad += np.sin(2 * np.pi * f * t + 0.4 * np.sin(2 * np.pi * 0.13 * t + f))
pad = lp_fast(pad, 500) * 0.07 * np.clip(t / 6, 0, 1) * (1 - 0.6 * np.clip((t - 44) / 4, 0, 1) * np.clip((66 - t) / 4, 0, 1))
L += pad; R += pad
def bell(f, length=2.5):
    n = int(SR * length); tt = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * tt) + 0.4 * np.sin(2 * np.pi * f * 2.01 * tt) + 0.15 * np.sin(2 * np.pi * f * 3.02 * tt)) * env(n, 0.005, 0.7)
# a small original music-box motif (A minor), after the hatch and at the end
motif = [440.0, 523.3, 659.3, 587.3, 523.3, 493.9, 440.0, 329.6]
for start in [55.0, 66.0, 92.0]:
    for k, f in enumerate(motif):
        add(bell(f), start + k * 0.55, 0.05, -0.3 + 0.6 * (k % 2))
def brass(f, length):
    n = int(SR * length); tt = np.arange(n) / SR
    ph = 2 * np.pi * f * tt
    s_ = sum(np.sin(ph * k * (1 + 0.002 * k)) / k ** 1.2 for k in range(1, 14))
    a = np.minimum(1, tt / 0.3) * np.minimum(1, (length - tt) / 1.2)
    return lp_fast(s_, 900) * a
for tb, f in [(46.0, 55.0), (84.3, 73.4), (104.2, 65.4), (108.2, 98.0), (112.2, 87.3), (116.3, 65.4)]:
    add(brass(f, 4.0), tb, 0.22); add(brass(f * 1.25 if tb > 104 else f * 1.2, 4.0), tb, 0.1); add(brass(f * 1.5, 4.0), tb, 0.1)
warm = np.zeros(N)
for f in [130.8, 164.8, 196.0, 261.6]:
    warm += np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * 0.2 * t)) * 0.2
warm = lp_fast(warm, 1100) * np.clip((t - 104) / 4, 0, 1) * np.clip((DUR - t) / 3, 0, 1) * 0.3
L += warm; R += warm
# wind bed
wind = lp_fast(rng.standard_normal(N), 400) * 0.05 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.07 * t))
L += wind; R += lp_fast(rng.standard_normal(N), 400) * 0.05

st = np.stack([L, R], 1)
st = np.tanh(st * 0.9 / max(1e-6, np.percentile(np.abs(st), 99.9))) * 0.89
st[: int(SR * 0.6)] *= np.linspace(0, 1, int(SR * 0.6))[:, None]
pcm = (st * 32767).astype(np.int16)
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
print('ok', len(events))
