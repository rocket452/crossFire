"""Render optional CrossFire public-address audio from local Kokoro ONNX assets.
Run with a directory containing model.onnx and voices.bin. Requires kokoro-onnx,
numpy and scipy. Existing private takes are preserved.
"""
from pathlib import Path
import json
import sys
import numpy as np
from scipy import signal
from scipy.io.wavfile import write
from kokoro_onnx import Kokoro

root = Path(__file__).resolve().parents[1] / 'dist'
assets = Path(sys.argv[1])
synth = Kokoro(str(assets/'model.onnx'), str(assets/'voices.bin'))
voice = .68*synth.get_voice_style('af_heart') + .32*synth.get_voice_style('af_bella')
out = root/'audio/sfx'
out.mkdir(parents=True, exist_ok=True)
for i, line in enumerate(json.loads((root/'city-pa.json').read_text()), 1):
    path = out/f'city-pa-{i}.wav'
    if path.exists():
        continue
    x, sr = synth.create(line, voice, speed=1.02, lang='en-us', sentence_pause=.13)
    # A band-limited municipal horn, with two short reflections from the street.
    x = signal.sosfilt(signal.butter(3, [330, 4200], fs=sr, btype='bandpass', output='sos'), x)
    x = np.tanh(3*x)
    y = np.pad(x, (0, sr//4))
    for t, gain in [(.071,.23), (.19,.11)]:
        at = int(t*sr)
        y[at:at+len(x)] += gain*x
    y *= .8 / max(.001, np.max(np.abs(y)))
    write(path, sr, (y*32767).astype('<i2'))
    print(path.name, round(len(y)/sr,2), round(np.mean(y*y)**.5,3))
