"""
Trilha + efeitos do ÚLTIMO FIO, sintetizados a partir do events.json.
Tudo gerado aqui (sem samples => sem direito autoral).

Direção sonora: quente, grave e contínua (nada estridente).
  - Base de acordes (pad) contínua que muda de acorde a cada 2 s:
    nunca fica silêncio picotado.
  - Pulso de grave suave cujo andamento sobe conforme os países caem.
  - Batida na parede: nota de "marimba" macia (senoidal), afinada na escala.
  - Corte de fio: "tic" abafado e curto, grave/médio.
  - Contagem 3·2·1: notas graves; VALENDO: acorde + impacto.
  - Eliminação: boom grave + "respiro" de ar filtrado (sem chiado agudo).
  - Vitória: acorde maior aberto + arpejo de marimba.
  - Tudo passa por um reverb e um filtro passa-baixa no master.

uso: python3 audio.py <events.json> <saida.wav>
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, lfilter, fftconvolve

SR = 48000
rng = np.random.default_rng(7)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


# Lá menor pentatônica em registro médio-grave (A2..E5)
SCALE = [midi(n) for n in (45, 48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72, 74, 76)]
# progressão: Am - F - C - G (voicing fechado e grave)
PROG = [(45, 52, 57, 60), (41, 48, 53, 57), (36, 48, 52, 55), (43, 50, 55, 59)]


def lp(x, f, order=2):
    b, a = butter(order, min(f / (SR / 2), 0.99), 'low')
    return lfilter(b, a, x)


def adsr(n, a=0.005, d=0.3):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)


_cache = {}


def marimba(f, dur=0.6, bright=1.0):
    """nota macia: fundamental + parciais fracos, ataque levemente arredondado"""
    key = ('m', round(f, 2), dur, bright)
    if key in _cache: return _cache[key]
    n = int(SR * dur); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) * adsr(n, 0.004, dur / 3)
    x += 0.12 * bright * np.sin(2 * np.pi * f * 3.99 * t) * adsr(n, 0.002, dur / 12)
    x += 0.25 * np.sin(2 * np.pi * f * 2 * t) * adsr(n, 0.003, dur / 6)
    _cache[key] = x
    return x


def soft_tick(f):
    """corte de fio: toque curto e abafado"""
    key = ('t', round(f, 2))
    if key in _cache: return _cache[key]
    n = int(SR * 0.12); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) * adsr(n, 0.002, 0.03)
    x += lp(rng.uniform(-1, 1, n), 1200) * adsr(n, 0.001, 0.01) * 0.6
    _cache[key] = x
    return x


def string_snap(f):
    """corte de fio: corda beliscada (Karplus-Strong) + estalo curto e abafado.
    Soa como uma corda de verdade arrebentando, em registro médio (nada estridente)."""
    key = ('s', round(f, 2))
    if key in _cache: return _cache[key]
    n = int(SR * 0.45); p = max(2, int(round(SR / f)))
    buf = lp(rng.uniform(-1, 1, p), 2500)  # excitação já filtrada => timbre macio
    out = np.empty(n); idx = 0
    for i in range(n):
        out[i] = buf[idx]
        nxt = (idx + 1) % p
        buf[idx] = 0.497 * (buf[idx] + buf[nxt])
        idx = nxt
    out = out / (np.abs(out).max() + 1e-9) * adsr(n, 0.001, 0.09)
    m = int(SR * 0.03)
    click = lp(rng.uniform(-1, 1, m), 3000) * adsr(m, 0.0005, 0.006)
    out[:m] += click * 0.7
    # leve queda de afinação = sensação de "arrebentou"
    _cache[key] = out
    return out


def kick(f0=90, f1=45, dur=0.45):
    n = int(SR * dur); t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 22)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * adsr(n, 0.003, dur / 3.2)


def air(dur, cutoff=900, d=None):
    n = int(SR * dur)
    return lp(rng.uniform(-1, 1, n), cutoff, 2) * adsr(n, 0.02, d or dur / 3)


def swell(dur, f_end=1400):
    """subida de ar filtrado (antecipação), sem agudo"""
    n = int(SR * dur); t = np.arange(n) / SR
    x = rng.uniform(-1, 1, n); out = np.zeros(n); blk = 1024
    for i in range(0, n, blk):
        out[i:i + blk] = lp(x[i:i + blk], 150 + f_end * (i / n) ** 2)
    return out * (t / dur) ** 2


def pad_chord(notes, dur, gain=1.0, cutoff=700):
    n = int(SR * dur); t = np.arange(n) / SR
    x = np.zeros(n)
    for m in notes:
        f = midi(m)
        for det in (-0.12, 0.0, 0.11):  # leve desafinação => som "largo"
            ph = rng.uniform(0, 2 * np.pi)
            fd = f * 2 ** (det / 12)
            x += np.sin(2 * np.pi * fd * t + ph) + 0.18 * np.sin(2 * np.pi * 3 * fd * t + ph)
    x = lp(x, cutoff, 2) / (len(notes) * 3)
    a = int(0.35 * SR); r = int(0.45 * SR)
    e = np.ones(n); e[:a] = np.linspace(0, 1, a) ** 1.5; e[-r:] *= np.linspace(1, 0, r) ** 1.5
    return x * e * gain


def reverb_ir(seconds=2.2):
    n = int(SR * seconds); t = np.arange(n) / SR
    irs = []
    for pre in (0.012, 0.017):
        ir = lp(rng.uniform(-1, 1, n), 3500) * np.exp(-t * 3.0)
        ir[:int(pre * SR)] = 0
        irs.append(ir / np.abs(ir).sum() * 40)
    return irs


def main(evp, outp):
    data = json.load(open(evp))
    dur = data['duration'] + 0.8
    N = int(SR * dur)
    dry = np.zeros((N, 2)); wet = np.zeros((N, 2)); bass = np.zeros(N)
    nteams = len(data['teams'])

    def put(sig, t, g=1.0, pan=0.0, send=0.35, bus=None):
        i = int(t * SR)
        if i >= N: return
        if i < 0: sig = sig[-i:]; i = 0
        j = min(N, i + len(sig)); s = sig[:j - i] * g
        if bus is not None: bus[i:j] += s; return
        l, r = np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)
        dry[i:j, 0] += s * l; dry[i:j, 1] += s * r
        wet[i:j, 0] += s * l * send; wet[i:j, 1] += s * r * send

    ev = data['events']
    elims = [e for e in ev if e['type'] == 'elim']
    win = next((e for e in ev if e['type'] == 'win'), None)
    go = next((e['t'] for e in ev if e['type'] == 'go'), 0.0)
    end_t = win['t'] if win else data['duration']
    alive_at = lambda t: nteams - sum(1 for e in elims if e['t'] <= t)

    # pad contínuo (troca de acorde a cada 2 s; filtro abre com a tensão)
    t, k = 0.0, 0
    while t < end_t + 0.6:
        put(pad_chord(PROG[k % 4], 2.6, 0.3, 650 + (nteams - alive_at(t)) * 120), t, 1.0, send=0.5)
        t += 2.0; k += 1

    # pulso grave a partir do VALENDO, acelera com as eliminações
    t = go
    while t < end_t:
        alive = alive_at(t)
        bpm = 92 + (nteams - alive) * 8 + (10 if alive == 2 else 0)
        put(kick(80, 44, 0.42), t, 0.4, bus=bass)
        root = PROG[int(t / 2.0) % 4][0] - 12
        n = int(SR * 0.3)
        put(np.sin(2 * np.pi * midi(root) * np.arange(n) / SR) * adsr(n, 0.01, 0.12), t + 30 / bpm, 0.22, bus=bass)
        t += 60 / bpm

    last_wall, last_cut, wall_i, cut_i = {}, -1, 0, 0
    for e in ev:
        ty, tt = e['type'], e['t']
        if ty == 'tick':
            put(marimba(midi(45 + (3 - e['n']) * 2), 0.9), tt, 0.5, send=0.5)
            put(kick(70, 40, 0.5), tt, 0.35, bus=bass)
        elif ty == 'go':
            put(kick(110, 38, 0.9), tt, 0.9, bus=bass)
            put(pad_chord((45, 52, 57, 64), 1.6, 0.9, 1100), tt, 1.0, send=0.6)
            put(air(1.0, 1200), tt, 0.25, send=0.6)
        elif ty == 'wall':
            b = e['b']
            if tt - last_wall.get(b, -1) < 0.12: continue
            last_wall[b] = tt; wall_i += 1
            f = SCALE[3 + (b * 2 + wall_i) % 9]
            put(marimba(f, 0.5, 0.6), tt, 0.13, pan=(b / max(1, nteams - 1)) * 1.2 - 0.6, send=0.45)
        elif ty == 'cut':
            # um "plim" por fio cortado (até 4 por evento), subindo na escala -> soa como um arpejo
            kk = e['k']
            for j in range(min(kk, 4)):
                tj = max(tt + j * 0.03, last_cut + 0.03)
                last_cut = tj
                cut_i += 1
                f = SCALE[3 + (cut_i * 3 + j) % 8]  # D3..A4 aprox.
                put(string_snap(f), tj, 0.85, pan=float(rng.uniform(-0.5, 0.5)), send=0.25)
        elif ty == 'elim':
            put(swell(0.7), tt - 0.7, 0.18, send=0.5)
            put(kick(120, 30, 1.6), tt, 1.0, bus=bass)
            put(air(1.4, 600, 0.5), tt, 0.45, send=0.6)
            put(marimba(midi(40), 1.4, 0.3), tt, 0.35, send=0.6)
        elif ty == 'low':
            put(marimba(midi(52), 0.5), tt, 0.25, send=0.5)
            put(marimba(midi(48), 0.7), tt + 0.16, 0.25, send=0.5)
        elif ty == 'lead':
            put(marimba(midi(57), 0.5), tt, 0.2, send=0.5)
            put(marimba(midi(64), 0.7), tt + 0.1, 0.2, send=0.5)
        elif ty == 'duel':
            put(swell(1.2, 1000), tt - 0.2, 0.2, send=0.6)
            put(pad_chord((40, 47, 52, 55), 2.4, 0.9, 900), tt + 0.3, 1.0, send=0.6)
        elif ty == 'win':
            for i, m in enumerate((60, 64, 67, 72, 76)):
                put(marimba(midi(m), 1.2), tt + 0.5 + i * 0.12, 0.3, send=0.6)
            put(pad_chord((36, 48, 52, 55, 60, 64), 4.5, 1.1, 1500), tt + 0.9, 1.0, send=0.7)
            put(kick(110, 32, 1.4), tt + 0.9, 0.9, bus=bass)
            put(air(2.0, 1500, 0.8), tt + 0.9, 0.2, send=0.7)

    irL, irR = reverb_ir()
    rv = np.stack([fftconvolve(wet[:, 0], irL)[:N], fftconvolve(wet[:, 1], irR)[:N]], 1)
    mixd = dry + rv * 0.7 + lp(bass, 220)[:, None] * 0.8
    mixd = np.stack([lp(mixd[:, 0], 5500), lp(mixd[:, 1], 5500)], 1)  # corta o que é estridente
    mixd = np.tanh(mixd * 1.1) / np.tanh(1.1)
    fade = int(0.6 * SR); mixd[-fade:] *= np.linspace(1, 0, fade)[:, None]
    mixd /= max(1e-6, np.abs(mixd).max()) / 0.9
    pcm = (mixd * 32767).astype('<i2')
    w = wave.open(outp, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
    print('ok:', outp, f'{dur:.1f}s')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
