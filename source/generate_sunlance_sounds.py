"""Build the private, original Sunlance release and impact WAVs (standard library only)."""
from math import exp, pi, sin
from pathlib import Path
import random
import struct
import wave

RATE = 48_000
OUT = Path(__file__).resolve().parents[1] / "dist" / "audio" / "sfx"


def write_clip(name, duration, sample_at):
    if (OUT / name).exists():
        return
    count = round(RATE * duration)
    rng = random.Random(7319 if "fire" in name else 24681)
    samples = []
    peak = 0.0
    for i in range(count):
        t = i / RATE
        value = sample_at(t, rng)
        fade_in = min(1.0, t / .003)
        fade_out = min(1.0, max(0.0, (duration - t) / .085))
        value *= fade_in * fade_out
        samples.append(value)
        peak = max(peak, abs(value))
    gain = .9 / max(peak, 1e-9)
    OUT.mkdir(parents=True, exist_ok=True)
    with (OUT / name).open("xb") as stream, wave.open(stream, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(RATE)
        wav.writeframes(b"".join(struct.pack("<h", round(max(-1, min(1, x * gain)) * 32767)) for x in samples))


def release(t, rng):
    snap = rng.uniform(-1, 1) * exp(-t / .012) * .25
    body = sin(2*pi*(118*t - 85*t*t)) * exp(-t / .09) * .28
    beam = sin(2*pi*(510*t + 920*t*t)) * exp(-t / .105) * .33
    overtone = sin(2*pi*(1510*t + 430*t*t)) * exp(-t / .065) * .13
    return snap + body + beam + overtone


def impact(t, rng):
    crack = rng.uniform(-1, 1) * exp(-t / .018) * .23
    sub = sin(2*pi*(68*t - 13*t*t)) * exp(-t / .36) * .4
    thump = sin(2*pi*(112*t - 34*t*t)) * exp(-t / .17) * .2
    shimmer = 0.0
    for freq, amp, decay, drop in ((520,.23,.48,90),(785,.19,.72,125),(1190,.16,.9,170),(1740,.105,.55,230),(2460,.055,.34,310)):
        shimmer += amp * sin(2*pi*(freq*t - drop*t*t/2)) * exp(-t/decay)
    air = rng.uniform(-1, 1) * exp(-t / .32) * .055
    return crack + sub + thump + shimmer + air


if __name__ == "__main__":
    write_clip("luxmancer_sunlance_fire.wav", .32, release)
    write_clip("luxmancer_sunlance_impact.wav", 1.24, impact)
    print(f"Checked original Sunlance release and impact sounds to {OUT}")
