"""Exercise both private generators in isolation, even on a public checkout."""
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import wave

source = Path(__file__).resolve().parents[1] / 'source'
with tempfile.TemporaryDirectory() as temp:
    scripts = Path(temp) / 'source'
    scripts.mkdir()
    out = scripts.parent / 'dist/audio/sfx'
    names = ['generate_feedback_sounds.py', 'generate_sunlance_sounds.py']
    for name in names:
        shutil.copyfile(source / name, scripts / name)

    def run():
        for name in names:
            subprocess.run([sys.executable, scripts / name], check=True)
        return {p.stem: p.read_bytes() for p in out.glob('*.wav')}

    clips = run()
    assert len(clips) == len(set(clips.values())) == 11
    for name in clips:
        path = out / (name + '.wav')
        with wave.open(str(path)) as wav:
            n = wav.getnframes()
            assert (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (48000, 1, 2)
            limit = 1.35 if name.startswith(('mission_', 'luxmancer_')) else .3
            assert .05 < n / 48000 < limit, name
            data = struct.unpack('<%dh' % n, wav.readframes(n))
            assert .35 < max(map(abs, data)) / 32768 < .92, name
            assert .025 < (sum(v*v for v in data) / n)**.5 / 32768 < .32, name
            assert abs(data[0]) < 5 and abs(data[-1]) < 50, name
        path.unlink()
    assert run() == clips
    for path in out.glob('*.wav'):
        path.write_bytes(b'private')
    assert set(run().values()) == {b'private'}
print('PASS 11 distinct, deterministic, non-clipping cues, clean endpoints and no overwrites')
