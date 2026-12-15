"""Render original sound effects. Run with Python 3, NumPy, SciPy and ffmpeg.
No recordings or external sample libraries are used. Rates in Hz, times in seconds.
"""
from pathlib import Path
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt

OUT = Path(__file__).resolve().parents[1] / 'dist/sfx/arcade'
RATE = 32000
TAU = 2 * np.pi


def voice(family, pitch, length, seed):
    rng = np.random.default_rng(seed)
    t = np.arange(round(RATE * length)) / RATE
    x = t / length
    mix = np.zeros_like(t)

    def layer(start, duration, level, low, high, *, attack=.003, decay=4, fm=0, ratio=2, noise=False, ramp=1):
        hit = t >= start
        u = t[hit] - start
        k = np.minimum(1, u / duration)
        env = np.minimum(1, u / attack) * np.exp(-decay*k) * np.minimum(1, (1-k)*9)
        if noise:
            band = butter(2, [low, high], btype='bandpass', fs=RATE, output='sos')
            wave = sosfilt(band, rng.normal(size=len(u)))
            wave /= max(.02, wave.std())
        else:
            hz = high + (low-high)*(1-k)**ramp
            phase = TAU * np.cumsum(hz) / RATE
            wave = np.sin(phase + fm * np.sin(phase*ratio) * np.exp(-4*k))
        mix[hit] += wave * level * env

    p, d = pitch, length
    if family == 'alarm':
        for i in range(3):
            layer(i*.24,.22,.5,p,p*1.5,fm=.57,decay=1)
            layer(i*.24,.22,.21,p*2,p*3,decay=1)
    elif family == 'drone':
        for i in range(13):
            layer(i*.075,.1,.34,120,1120,noise=True,attack=.001)
            layer(i*.075,.125,.6,p*2.2,p*.55,fm=1.4,ramp=5)
    elif family in ('blade','rush','mist'):
        # A moving band of air with a metallic edge and an after-image.
        for i in range(5):
            f = 260 * (1.61**i)
            layer(i*d*.052,d*.65,.21,f,2.2*f,noise=True,attack=d*.14)
        layer(.02,d*.67,.45,p*2,p*.57,fm=1.3,ratio=2.47,attack=.028)
        if family == 'blade':
            for f in (2.05,3.79,5.22):
                layer(d*.22,d*.78,.13,p*f,p*f*.96,fm=.9,ratio=1.41)
        if family == 'mist':
            for i in range(4):
                layer(i*.043,d*.58,.18,p*(1+i*.67),p*3.2,fm=2.1,attack=.018)
    elif family in ('sun','chime','portal'):
        # Open fifths and delayed glass partials. Portal bends upwards.
        for i, f in enumerate((1,1.5,2,2.52,3)):
            f *= p
            layer(i*d*.056,d*.76,.56/(1+i*.5),f*(.42 if family=='portal' else 1.12),f,
                  fm=1.7,ratio=2.01,ramp=9,decay=3.4)
        layer(0,d*.53,.17,1500,6900,noise=True,attack=.014)
        if family=='sun':
            layer(0,d,.6,240,54,ramp=7)
            layer(.008,d,.35,45,620,noise=True)
    elif family in ('slam','fire','storm','punch'):
        layer(0,d*.84,.78,p*4,p*.63,ramp=10,fm=2.2,ratio=1.48)
        layer(.014,d,.58,38,250,noise=True,decay=3.4)
        layer(0,d*.53,.32,350,3200,noise=True)
        layer(.001,.042,.23,3000,9700,noise=True)
        for i in range(9):
            a = rng.uniform(.02,.52)*d
            layer(a,.04,.16,1400,7500,noise=True,attack=.001)
        if family=='fire':
            layer(0,d,.37,140,790,noise=True,attack=d*.11,decay=2.2)
        if family in ('storm','punch'):
            for i in range(4):
                layer(i*.029+.006,.13,.33,p*(11+i),p*2,fm=3.2,ratio=1.31)
    elif family in ('beam','charge','drain','wind'):
        rise = family in ('charge','wind')
        for f in (1,1.012,2.01):
            layer(0,d,.32,p*.62 if rise else p*1.34,p*2 if rise else p*.83,attack=d*.4 if rise else .012,
                  decay=.14 if rise else 1.55,fm=1.8,ratio=1.5,ramp=1 if rise else 6)
        layer(0,d,.14,490,2800,noise=True,attack=.04,decay=1.3)
        mix *= .72+.25*np.sin(TAU*t*(6+5*x))+.03*np.sin(TAU*t*77)
        if family=='drain':
            layer(.015,d*.8,.55,82,175,fm=1.45)
    else:
        # Laser, ballistic and digital transients have a short percussive
        # body with a pitched tail, so successive rounds remain distinct.
        layer(0,d*.9,.62,p*2.25,p*.62,ramp=5,fm=1.6 if family=='zap' else .6,ratio=1.35)
        layer(0,d,.42,250,57,ramp=8,fm=1.5)
        layer(0,.045,.3,1300,7500,noise=True,attack=.001)
        if family=='metal':
            layer(0,d,.48,145,1500,noise=True)
            layer(.021,d*.62,.16,p*4.5,p*3.3,fm=2.7)
        if family=='zap':
            for i in range(3):
                layer(i*d*.12,d*.22,.27,p*(2+i),p,fm=2.6,ratio=1.47)
    # Short filtered echoes for space, with a bounded tail and click-free ends.
    for delay, level in ((.051,.14),(.091,.08)):
        n = int(RATE*delay)
        mix[n:] += mix[:-n]*level
    mix = np.tanh(mix*1.35)*np.minimum(1,t*850)*np.minimum(1,(length-t)*42)
    return np.float32(mix * min(.88/np.max(np.abs(mix)),.175/np.sqrt(np.mean(mix**2))))


# File stem, synthesis family, fundamental, duration.
SOUNDS = {
    'alarm': ('alarm',740,.83), 'drone': ('drone',165,1.05),
    'claw': ('blade',241,.245), 'finisher': ('blade',153,.41),
    'lunge': ('rush',125,.36), 'dive': ('rush',191,.59),
    'blood': ('slam',92,.77), 'drain': ('drain',114,.34),
    'tag': ('zap',685,.21), 'mist': ('mist',310,.43), 'bloodCast': ('portal',166,.38),
    'punch': ('punch',84,.65), 'bolt': ('zap',508,.19), 'arc': ('beam',197,.86),
    'storm': ('storm',74,1.3), 'voltage': ('charge',230,1.05), 'orb': ('zap',276,.5),
    'sunfall': ('sun',294,1.18), 'sunShot': ('chime',659,.28),
    'sunCast': ('sun',440,.71), 'prism': ('chime',392,.93),
    'joy': ('chime',784,.46), 'rift': ('portal',352,.46), 'riftBolt': ('zap',392,.26),
    'forceOrb': ('portal',247,.4), 'forceBeam': ('beam',165,1.23), 'ember': ('fire',157,.47),
    'star': ('mist',505,.29), 'steel': ('blade',393,.25), 'cut': ('blade',274,.38),
    'ronin': ('blade',166,.59), 'wave': ('mist',148,.67), 'void': ('wind',148,.8),
    'skitter': ('blade',466,.31), 'leap': ('rush',230,.32),
    'skitterLand': ('slam',136,.39), 'mire': ('metal',370,.23),
    'bruiser': ('zap',240,.31), 'sentinel': ('metal',290,.36),
    'pulse': ('slam',69,.86), 'titanFist': ('punch',65,.79),
    'titanBeam': ('beam',92,1.52), 'titanRound': ('metal',185,.38),
    'titanLand': ('slam',50,1.26), 'magma': ('fire',102,.72),
    'vortex': ('wind',75,1.21), 'meteor': ('fire',61,1.03),
    'flameDash': ('rush',88,.55), 'walker': ('beam',74,1.95),
    'cannon': ('metal',115,.68), 'missile': ('rush',101,.77),
    'gatling': ('metal',212,.15), 'eye': ('zap',311,.23), 'plasma': ('zap',152,.71),
    'torpedo': ('metal',128,.58), 'barrage': ('metal',244,.25),
    'charge': ('charge',104,1.5), 'ping': ('chime',988,.18),
}

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, spec in SOUNDS.items():
        pcm = voice(*spec, seed=int.from_bytes(name.encode(), 'little'))
        subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(RATE),'-ac','1',
                        '-i','pipe:0','-b:a','80k',str(OUT / (name+'.mp3'))],input=pcm.tobytes(),check=True)
