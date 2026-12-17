import numpy as np, wave
SR=48000; FPS=24; N=int(620/FPS*SR)+SR//2
rng=np.random.default_rng(3)
L=np.zeros(N); R=np.zeros(N)
def t_(n): return np.arange(n)/SR
def at(f): return int(f/FPS*SR)
def add(sig,f,pan=0.0,g=1.0):
    i=at(f); n=min(len(sig),N-i)
    if n<=0: return
    L[i:i+n]+=sig[:n]*g*np.sqrt((1-pan)/2); R[i:i+n]+=sig[:n]*g*np.sqrt((1+pan)/2)
def lp(x,a):  # one-pole lowpass, a in (0,1)
    y=np.empty_like(x); acc=0.0
    for i in range(len(x)): acc+=a*(x[i]-acc); y[i]=acc
    return y
def lp_fast(x,cut):
    # FFT brickwall-ish lowpass
    X=np.fft.rfft(x); fr=np.fft.rfftfreq(len(x),1/SR); X*=1/(1+(fr/cut)**4); return np.fft.irfft(X,len(x))
def hp_fast(x,cut):
    X=np.fft.rfft(x); fr=np.fft.rfftfreq(len(x),1/SR); X*=1-1/(1+(fr/cut)**4); return np.fft.irfft(X,len(x))
def env(n,a,d):
    e=np.ones(n); na=int(a*SR); 
    if na: e[:na]=np.linspace(0,1,na)
    e[na:]=np.exp(-np.arange(n-na)/(d*SR)); return e
def noise(n): return rng.standard_normal(n)
def boom(dur=1.5,f0=60,f1=28,g=1.0):
    n=int(dur*SR); t=t_(n); f=f1+(f0-f1)*np.exp(-t*6); ph=2*np.pi*np.cumsum(f)/SR
    s=np.sin(ph)*env(n,0.002,0.35)+lp_fast(noise(n),900)*env(n,0.001,0.08)*0.8
    return s*g
def thud(g=0.7): return boom(0.5,120,50,g)+hp_fast(noise(int(0.08*SR)),2000).tolist().__len__()*0 if False else boom(0.45,130,55,g)+np.pad(hp_fast(noise(int(0.06*SR)),1500)*env(int(0.06*SR),0.0005,0.015)*0.6,(0,int(0.45*SR)-int(0.06*SR)))
def whoosh(dur=0.35,g=0.5,lo=300,hi=3000):
    n=int(dur*SR); x=noise(n); t=t_(n)
    # sweep via chunked band emphasis
    out=np.zeros(n); k=8
    for c in range(k):
        a=c*n//k; b=(c+1)*n//k; fc=lo+(hi-lo)*np.sin(np.pi*(c+0.5)/k)
        seg=lp_fast(x,fc)[a:b]; out[a:b]=seg
    return out*np.sin(np.pi*t/dur)**2*g
def shing(g=0.6,f=2400):
    n=int(0.9*SR); t=t_(n)
    s=sum(np.sin(2*np.pi*f*m*t+rng.random()*6)*(0.6/m) for m in (1,1.51,2.03,2.76))*env(n,0.001,0.18)
    s+=hp_fast(noise(n),3000)*env(n,0.0005,0.04)*1.2
    return s*g
def zap(dur=1.0,g=0.6):
    n=int(dur*SR); t=t_(n)
    f=1800*np.exp(-t*5)+220; ph=2*np.pi*np.cumsum(f)/SR
    s=np.sign(np.sin(ph))*0.3+np.sin(ph*0.5)*0.5
    return lp_fast(s,4000)*env(n,0.002,0.4)*g+boom(dur,90,40,0.6)[:n]
def buzz(dur,g=0.25,f=110):
    n=int(dur*SR); t=t_(n)
    s=(np.sin(2*np.pi*f*t)+0.5*np.sin(2*np.pi*f*2.01*t)+0.3*np.sign(np.sin(2*np.pi*f*1.003*t)))*(0.7+0.3*np.sin(2*np.pi*13*t))
    e=np.minimum(1,np.minimum(t/0.05,(dur-t)/0.15)); return lp_fast(s,2500)*e*g
def charge(dur,g=0.3,f0=70,f1=320):
    n=int(dur*SR); t=t_(n); f=f0+(f1-f0)*(t/dur)**2; ph=2*np.pi*np.cumsum(f)/SR
    s=(np.sin(ph)+0.4*np.sin(2*ph)+0.2*np.sin(3.01*ph))*(0.75+0.25*np.sin(2*np.pi*(6+20*t/dur)*t))
    return s*(t/dur)**1.2*g
def zip_(g=0.25):
    n=int(0.12*SR); t=t_(n); f=4000*np.exp(-t*25)+600; ph=2*np.pi*np.cumsum(f)/SR
    return (np.sin(ph)*0.5+hp_fast(noise(n),2500)*0.5)*env(n,0.001,0.04)*g
def crumble(dur=2.0,g=0.5):
    n=int(dur*SR); x=np.zeros(n)
    for k in range(70):
        i=int(rng.random()**1.8*n*0.9); m=int(0.03*SR)
        x[i:i+m]+=lp_fast(noise(m),rng.uniform(500,3000))*env(m,0.0005,0.01)*rng.uniform(0.2,1)
    return x*g
def shatter(g=0.5):
    n=int(1.2*SR); t=t_(n); s=hp_fast(noise(n),2500)*env(n,0.0005,0.15)
    for k in range(25):
        f=rng.uniform(2500,7000); st=int(rng.random()*0.4*SR)
        s[st:]+=np.sin(2*np.pi*f*t[:n-st])*env(n-st,0.0005,0.08)*0.25
    return s*g

# ---- music bed: dark drone + pulse
n=N; t=t_(n)
drone=(np.sin(2*np.pi*36.7*t)+0.6*np.sin(2*np.pi*55*t+0.3)+0.35*np.sin(2*np.pi*73.4*t*1.002))
drone=lp_fast(drone,300)*0.18*(0.8+0.2*np.sin(2*np.pi*0.15*t))
fade=np.minimum(1,t/2.0)*np.clip((N/SR-t)/2.0,0,1)
L+=drone*fade; R+=drone*fade*0.95
for f in range(1,70,14): add(boom(0.6,70,40,0.35),f)           # heartbeat intro
for f in range(176,250,12): add(boom(0.35,95,50,0.18),f)        # tension drums in melee
for f in range(290,334,6): add(boom(0.3,110,60,0.12),f)
for f in range(480,600,24): add(boom(0.8,55,30,0.25),f)

# ---- SFX
add(charge(40/FPS,0.35),72,-0.3)
add(zap(1.3,0.75),113,-0.2); add(buzz(20/FPS,0.25,95),113,0.1); add(whoosh(0.5,0.6,800,6000),114,0.6)
add(whoosh(0.3,0.5),112,0.5)
add(whoosh(0.45,0.7,200,2500),160,0.3)
for f,p in ((178,0),(191,-0.2),(197,0.1),(204,0)): add(whoosh(0.22,0.45,500,4000),f,p)
add(thud(0.8),183,-0.1); add(boom(1.0,90,40,0.9),209); add(thud(0.6),209)
add(whoosh(0.9,0.5,150,1500),210,-0.5)
add(crumble(0.7,0.4),233,-0.6); add(lp_fast(noise(int(0.6*SR)),1200)*0.25*np.hanning(int(0.6*SR)),234,-0.6)
add(charge(32/FPS,0.25,60,260),258,-0.6); add(charge(32/FPS,0.2,90,400),262,-0.4)
for k in range(25): add(zip_(0.22),291+k*0.8,rng.uniform(-0.6,0.6))
for f in (293,301,310): add(shing(0.55,rng.uniform(2000,2800)),f,0.4); add(whoosh(0.18,0.4,1000,6000),f,0.4)
for f in range(295,315,2): add(hp_fast(noise(int(0.05*SR)),3000)*env(int(0.05*SR),0.0005,0.01)*0.3,f,0.3)
add(charge(8/FPS,0.15,200,600),342,0.3)
for f in (351,354,357): add(shing(0.6,rng.uniform(1500,2200)),f,0.0); add(whoosh(0.5,0.55,300,5000),f,0)
add(shatter(0.6),363,-0.3); add(boom(1.0,80,35,0.6),363,-0.3)
add(whoosh(0.6,0.6,200,3000),416,0.2)
add(boom(2.5,70,22,1.3),444); add(thud(0.9),444); add(shatter(0.25),444); add(whoosh(1.0,0.6,100,1200),446,-0.4)
add(boom(1.8,60,25,1.0),457,-0.5); add(crumble(2.5,0.7),457,-0.5)
add(crumble(1.5,0.3),470,-0.5)
# ember crackle
for k in range(60): 
    f=rng.uniform(470,610); m=int(0.01*SR); add(hp_fast(noise(m),2000)*env(m,0.0002,0.003)*0.15,f,rng.uniform(-0.8,0.8))
# silence-duck right before the big punch
i0,i1=at(440),at(444); L[i0:i1]*=np.linspace(1,0.15,i1-i0); R[i0:i1]*=np.linspace(1,0.15,i1-i0)
m=max(np.abs(L).max(),np.abs(R).max()); L/=m/0.9; R/=m/0.9
# soft limiter
L=np.tanh(L*1.3)/np.tanh(1.3); R=np.tanh(R*1.3)/np.tanh(1.3)
st=np.stack([L,R],1); st=(st*32000).astype(np.int16)
with wave.open('/tmp/work/sfx.wav','wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(st.tobytes())
print('ok',len(L)/SR)
