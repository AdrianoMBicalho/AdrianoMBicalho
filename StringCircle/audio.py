"""
Sintetiza a trilha/SFX a partir do events.json gerado pelo render.js.
Nada de sample externo (sem problema de direitos autorais): tudo é gerado aqui.

uso: python3 audio.py <events.json> <saida.wav>

Camadas:
  - pulso de grave que ACELERA conforme os países morrem (tensão crescente)
  - "plim" afinado em cada batida na parede (cada país tem a sua nota)
  - "estalo" em cada corda cortada (mais cordas = mais alto)
  - riser ANTES de cada eliminação (o áudio antecipa o que vai acontecer)
  - boom grave + chiado na eliminação, alarme no "por um fio"
  - acorde de vitória no final
"""
import json
import sys

import numpy as np
from scipy.signal import butter, lfilter

SR = 48000
rng = np.random.default_rng(7)
# pentatônica de Lá menor (soa bem em qualquer combinação)
PENTA = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99]


def env(n, a=0.002, d=0.2):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
    return e


def lp(x, f):
    b, a = butter(2, min(f / (SR / 2), 0.99), 'low')
    return lfilter(b, a, x)


def hp(x, f):
    b, a = butter(2, f / (SR / 2), 'high')
    return lfilter(b, a, x)


_PC = {}


def pluck(freq, dur=0.35, bright=0.5):
    key = (freq, dur, bright)
    if key in _PC: return _PC[key]
    n = int(SR * dur)
    p = max(2, int(SR / freq))
    buf = rng.uniform(-1, 1, p)
    out = np.empty(n)
    for i in range(n):  # Karplus-Strong
        out[i] = buf[i % p]
        buf[i % p] = (buf[i % p] + buf[(i + 1) % p]) * (0.5 * (0.996 + 0.003 * bright))
    _PC[key] = out * env(n, 0.001, dur / 2.5)
    return _PC[key]


def kick(f0=110, f1=42, dur=0.4):
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, dur / 3)


def noise(dur, lo=None, hi=None, d=None):
    n = int(SR * dur)
    x = rng.uniform(-1, 1, n)
    if hi: x = lp(x, hi)
    if lo: x = hp(x, lo)
    return x * env(n, 0.001, d or dur / 3)


def riser(dur=0.7):
    n = int(SR * dur)
    t = np.arange(n) / SR
    x = rng.uniform(-1, 1, n)
    # varredura de filtro subindo, feita em blocos
    out = np.zeros(n)
    blk = 1024
    for i in range(0, n, blk):
        f = 300 + 7000 * (i / n) ** 2
        out[i:i + blk] = lp(x[i:i + blk], f)
    tone = np.sin(2 * np.pi * np.cumsum(200 + 600 * (t / dur) ** 2) / SR) * 0.3
    return (out + tone) * (t / dur) ** 2


def saw(freq, dur):
    t = np.arange(int(SR * dur)) / SR
    return 2 * ((t * freq) % 1) - 1


def chord(freqs, dur=3.0):
    n = int(SR * dur)
    x = sum(saw(f, dur) + saw(f * 1.004, dur) for f in freqs)
    x = lp(x, 2400)
    e = np.minimum(1, np.arange(n) / (0.03 * SR)) * np.exp(-np.arange(n) / (SR * 1.4))
    return x * e / len(freqs)


def main(evp, outp):
    data = json.load(open(evp))
    dur = data['duration'] + 0.5
    N = int(SR * dur)
    L = np.zeros(N); Rch = np.zeros(N)
    nteams = len(data['teams'])

    def put(sig, t, g=1.0, pan=0.0):
        i = int(t * SR)
        if i >= N or i + len(sig) <= 0: return
        if i < 0: sig = sig[-i:]; i = 0
        j = min(N, i + len(sig))
        s = sig[:j - i] * g
        L[i:j] += s * (1 - max(0, pan)); Rch[i:j] += s * (1 + min(0, pan))

    ev = data['events']
    elims = [e for e in ev if e['type'] == 'elim']
    win = next((e for e in ev if e['type'] == 'win'), None)
    end_t = win['t'] if win else data['duration']

    # pulso de grave: BPM sobe conforme sobram menos países
    t = 0.0
    while t < end_t:
        alive = nteams - sum(1 for e in elims if e['t'] <= t)
        bpm = 96 + (nteams - alive) * 12 + (12 if alive == 2 else 0)
        put(kick(90, 40, 0.35), t, 0.32)
        t += 60 / bpm

    # gancho: impacto no 0s
    put(kick(160, 35, 0.9), 0, 0.9); put(noise(0.8, hi=3000), 0, 0.25)

    last_cut = -1
    pk = {}
    for e in ev:
        ty, tt = e['type'], e['t']
        if ty == 'wall':
            b = e['b']
            # throttle: no máx 1 plim por país a cada 80ms
            if tt - pk.get(b, -1) < 0.08: continue
            pk[b] = tt
            f = PENTA[(b * 2) % len(PENTA)]
            put(pluck(f, 0.3), tt, 0.16, pan=(b / max(1, nteams - 1)) * 1.2 - 0.6)
        elif ty == 'cut':
            if tt - last_cut < 0.03: continue
            last_cut = tt
            k = e['k']
            snap = pluck(PENTA[min(9, 5 + k)] * 2, 0.12, 1) * 0.6
            snap[:2400] += hp(noise(0.05, d=0.012), 2500)
            put(snap, tt, min(0.55, 0.18 + 0.06 * k))
        elif ty == 'elim':
            put(riser(0.6), tt - 0.6, 0.22)
            put(kick(130, 28, 1.4), tt, 1.0)
            put(noise(1.2, hi=1800, d=0.35), tt, 0.5)
            put(hp(noise(0.6, d=0.2), 4000), tt, 0.2)
        elif ty == 'low':
            for i in range(2):
                n = int(SR * 0.09); s = np.sin(2 * np.pi * 1320 * np.arange(n) / SR) * env(n, 0.002, 0.05)
                put(s, tt + i * 0.13, 0.22)
        elif ty == 'lead':
            put(pluck(523.25, 0.25), tt, 0.22); put(pluck(783.99, 0.35), tt + 0.09, 0.22)
        elif ty == 'duel':
            put(noise(1.5, lo=200, hi=6000, d=0.6), tt + 0.3, 0.18)
            put(chord([110, 130.81, 164.81], 2.0), tt + 0.3, 0.35)
        elif ty == 'win':
            for i, f in enumerate([261.63, 329.63, 392.0, 523.25]):
                put(pluck(f, 0.6), tt + 0.5 + i * 0.11, 0.35)
            put(chord([130.81, 261.63, 329.63, 392.0, 523.25], 3.5), tt + 0.95, 0.75)
            put(noise(2.5, lo=5000, d=1.0), tt + 0.95, 0.15)
            put(kick(150, 30, 1.2), tt + 0.95, 0.8)

    st = np.stack([L, Rch], 1)
    st = np.tanh(st * 1.3) / np.tanh(1.3)  # cola + limita
    st /= max(1e-6, np.abs(st).max()) / 0.92
    pcm = (st * 32767).astype('<i2')
    import wave
    w = wave.open(outp, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
    print('ok:', outp, f'{dur:.1f}s')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
