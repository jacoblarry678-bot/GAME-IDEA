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

events = json.load(open(sys.argv[1]))
fs = footstep(); rs = roar(3.4)
crashes = [crash(rng.uniform(0.6, 1.4)) for _ in range(8)]
exps = [explosion() for _ in range(5)]
last_crash = -1
for e in events:
    t, ty, g = e['t'], e['type'], e['gain']
    pan = float(np.clip(e.get('x', 0) / 10, -0.8, 0.8))
    if ty == 'step': add(fs * rng.uniform(0.9, 1.1), t, 0.9, -0.15 if e.get('side') == 'L' else 0.15)
    elif ty == 'crash':
        if t - last_crash < 0.06: continue
        last_crash = t; add(crashes[rng.integers(8)], t + rng.uniform(0, 0.05), 0.28 * g, pan)
    elif ty == 'explode': add(exps[rng.integers(5)], t, 0.35 * g, pan)
    elif ty == 'roar':
        if e.get('pain'): add(pain_roar(), t, 0.85)
        elif e.get('far'): add(lp_fast(roar(4.2), 1500), t, 0.75)
        else: add(roar(4.2 if g > 1 else 3.4), t, 0.95)
    elif ty == 'splash': add(splash(), t, 0.7)
    elif ty == 'emerge': add(emerge(8.0), t, 0.8)
    elif ty == 'charge': add(charge(5.8 if e.get('long') else 2.8), t, 0.7)
    elif ty == 'beam': add(beam(e.get('dur', 6.3)), t, 0.6)
    elif ty == 'jet': add(jet(e.get('dur', 5.5)), t, 0.55, float(np.clip(e.get('x', 0) / 30, -0.7, 0.7)))
    elif ty == 'missile': add(missile_launch(), t, 0.35, pan)
    elif ty == 'hit': add(exps[rng.integers(5)], t, 0.4, pan)
    elif ty == 'jetboom': add(exps[rng.integers(5)], t, 0.6, pan)
    elif ty == 'bigboom': add(explosion(), t, 0.75, pan)
    elif ty == 'pulse': add(pulse_boom(), t, 0.9)
    elif ty == 'cannon': add(cannon(), t, 0.3, float(np.clip(e.get('x', 0) / 10, -0.8, 0.8)))
    elif ty == 'tank': add(tank_engine(e.get('dur', 9) + 2), t, 0.35)
    elif ty == 'heli': add(heli(max(1, 64.5 - t)), t, 0.18, rng.uniform(-0.6, 0.6))
    elif ty == 'tankboom': add(exps[rng.integers(5)], t, 0.45, pan)
    elif ty == 'maser': add(maser(e.get('dur', 20)), t, 0.32, float(np.clip(e.get('x', 0) / 10, -0.8, 0.8)))

# score: ominous drone + low brass-like pulses + taiko hits
t = np.arange(N) / SR
drone = np.zeros(N)
for f, a in [(36.7, 1.0), (55.0, 0.6), (73.4, 0.4), (77.8, 0.25)]:
    drone += a * np.sin(2 * np.pi * f * t + 0.3 * np.sin(2 * np.pi * 0.11 * t))
swell = np.clip(t / 6, 0, 1) * (0.5 + 0.5 * np.clip((t - 13) / 20, 0, 1))
swell *= np.clip((DUR - t) / 2.5, 0, 1)
drone = lp_fast(drone, 300) * swell * 0.18
# brass stabs (D minor-ish) at key beats
def brass(f, length):
    n = int(SR * length); tt = np.arange(n) / SR
    ph = 2 * np.pi * f * tt
    s = sum(np.sin(ph * k * (1 + 0.002 * k)) / k ** 1.2 for k in range(1, 14))
    a = np.minimum(1, tt / 0.15) * np.minimum(1, (length - tt) / 0.8)
    return lp_fast(s, 900) * a
STABS = [(26, 73.4), (35.6, 69.3), (56.2, 65.4), (59.2, 73.4), (80, 61.7), (90.5, 55.0), (100, 65.4), (106, 73.4), (113.8, 82.4), (121.5, 98.0)] if DUR > 100 else [(13.6, 73.4), (17.2, 69.3), (29.6, 65.4), (32.3, 73.4), (48.6, 73.4), (53.4, 55.0)] if DUR < 58 else [(12.8, 73.4), (23.3, 69.3), (28.4, 65.4), (31.4, 73.4), (44.6, 61.7), (47.6, 55.0), (53.6, 73.4), (57.4, 55.0)]
for tb, f in STABS:
    add(brass(f, 3.5), tb, 0.25); add(brass(f * 1.5, 3.5), tb, 0.12); add(brass(f * 0.5, 3.5), tb, 0.2)
music = np.zeros(N)
if DUR > 100:
    # war drums 26-66 and 100-114
    def taiko():
        n = int(SR * 1.2); tt = np.arange(n) / SR
        return np.sin(2 * np.pi * np.cumsum(70 * np.exp(-tt * 9) + 45) / SR) * env(n, 0.002, 0.25) + lp_fast(rng.standard_normal(n), 400) * env(n, 0.001, 0.05) * 0.5
    tk = taiko(); bpm = 92; beat = 60 / bpm
    for a, b in [(26, 66), (100.5, 114)]:
        k = 0; tb = a
        while tb < b:
            pat = [1, 0, 0.6, 0, 1, 0.5, 0.7, 0][k % 8]
            if pat: add(tk, tb, 0.32 * pat)
            k += 1; tb += beat / 2
    # dawn: warm major pad 118-180
    tt = np.arange(N) / SR
    pad = np.zeros(N)
    for f in [130.8, 164.8, 196.0, 261.6, 329.6]:
        pad += np.sin(2 * np.pi * f * tt + np.sin(2 * np.pi * 0.2 * tt)) * 0.2
    pad = lp_fast(pad, 1200) * np.clip((tt - 118) / 10, 0, 1) * np.clip((DUR - tt) / 4, 0, 1) * 0.35
    L += pad; R += pad
L += drone; R += drone
# wind bed
wind = lp_fast(rng.standard_normal(N), 400) * 0.05 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.07 * t))
L += wind; R += lp_fast(rng.standard_normal(N), 400) * 0.05

st = np.stack([L, R], 1)
st = np.tanh(st * 0.9 / max(1e-6, np.percentile(np.abs(st), 99.9))) * 0.89
st[: int(SR * 0.6)] *= np.linspace(0, 1, int(SR * 0.6))[:, None]
pcm = (st * 32767).astype(np.int16)
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
print('ok', len(events))
