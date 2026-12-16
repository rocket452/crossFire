"""Original feedback sounds. Run with Python 3, no sample libraries required."""
from math import exp, pi, sin
from pathlib import Path
from random import Random
import struct
import wave

OUT = Path(__file__).resolve().parents[1] / 'dist/audio/sfx'
RATE = 48000


def render(length, notes, seed=1, grit=0):
    """Layer soft FM bells, swept fundamentals and filtered sole noise."""
    rng = Random(seed)
    samples = []
    low = mid = 0
    for i in range(round(length * RATE)):
        t = i / RATE
        white = rng.uniform(-1, 1)
        mid += .31 * (white - mid)
        low += .06 * (white - low)
        value = grit * (mid - low) * (exp(-60*t) + .33 * exp(-95*abs(t-.038)))
        for start, freq, sweep, decay, amp in notes:
            u = t - start
            if u < 0:
                continue
            phase = 2*pi*(freq*u + sweep*.032*(1-exp(-u/.032)))
            env = min(1, u/.004) * exp(-u/decay)
            value += amp * env * sin(phase + .28 * env * sin(2.01*phase))
        samples.append(value * min(1, t/.002, (length-t)/.018))
    scale = 22000 / max(map(abs, samples))
    return struct.pack('<%dh' % len(samples), *(round(v*scale) for v in samples))


def generate(out=OUT):
    out.mkdir(parents=True, exist_ok=True)
    cues = {
        'ui_focus': (.072, [(0, 1070, 210, .017, 1)]),
        'ui_confirm': (.19, [(0, 660, -55, .041, .8), (.052, 990, -55, .046, 1)]),
        'ui_back': (.16, [(0, 660, 90, .032, .7), (.042, 440, 50, .041, 1)]),
        'step_1': (.126, [(0, 98, 96, .024, .57), (.037, 205, 35, .014, .19)], 51, 1.35),
        'step_2': (.135, [(0, 111, 81, .027, .53), (.035, 184, 48, .016, .21)], 52, 1.25),
        'jump': (.23, [(0, 290, -215, .052, .9), (.025, 520, -330, .048, .32)], 70, .65),
        'land': (.24, [(0, 72, 127, .053, 1), (.033, 139, 65, .033, .36)], 71, 1.65),
    }
    for name, chord in [('victory', (330, 415, 494, 659, 988)), ('defeat', (392, 330, 294, 233, 196))]:
        notes = [(0, chord[0]/2, 56, .16, .72)]
        for j, freq in enumerate(chord):
            notes += [(j*.103, freq, 8, .15, .63), (j*.103, freq/2, 0, .21, .35)]
        cues['mission_'+name] = (1.12, notes)
    for name, args in cues.items():
        path = out / (name+'.wav')
        if path.exists():
            continue
        data = render(*args)
        with path.open('xb') as stream, wave.open(stream, 'wb') as wav:
            wav.setparams((1, 2, RATE, 0, 'NONE', ''))
            wav.writeframes(data)


if __name__ == '__main__':
    generate()
