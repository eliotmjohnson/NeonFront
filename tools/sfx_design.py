#!/usr/bin/env python3
"""Build NEON FRONT's sound effects (src/00_sfx.js) from real recordings plus designed sci-fi layers.

    .venv/bin/pip install numpy scipy soundfile      once
    .venv/bin/python tools/sfx_design.py --fetch     once: download the source recordings to tools/sfx-src/ (git-ignored, ~370 MB)
    .venv/bin/python tools/sfx_design.py             build everything, print a table of levels
    ... --wav DIR                                    also save every sound as a WAV

Every source is CC0 (public domain), all from opengameart.org; --fetch refuses a page whose licence isn't CC0.
Guns = a real gunshot (The Free Firearm Sound Library: near and mid microphones) + a sub punch + a transient + moving metal +
an energy layer made here, which is what makes each one sci-fi and different.
Each sound is stored near full scale with its measured loudness (loudest 125 ms, K-weighted), so the game's MIX table
(src/03_audio.js) can say how loud a sound should BE, whatever the recording was like.
"""
import argparse, base64, functools, glob, html, io, json, os, re, subprocess, urllib.parse, zlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np, soundfile as sf
from scipy import signal as sg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools/sfx-src')
SR = 44100
PACKS = '''the-free-firearm-sound-library gun-reload-sound-effects gun-reload-sounds handgun-reload-sound-effect 100-cc0-metal-and-wood-sfx
25-cc0-bang-firework-sfx metal-interactions 100-cc0-sfx 100-cc0-sfx-2 50-cc0-sci-fi-sfx chunky-explosion mechanical-explosion
muffled-distant-explosion metal-footsteps-on-concrete equipment-clicks-iii shotgun-reload-sound-effects electricity-game-sound-pack
sci-fi-sounds scrapes mechanical-sounds steam-release-sounds boost-or-launch-or-thruster-sound-effect jump-landing-sound'''.split()

# ------------------------------------------------------------------ sources
def fetch():
    def cur(u, o): subprocess.run(['curl', '-sL', '-A', 'Mozilla/5.0', u, '-o', o], check=True)
    os.makedirs(SRC, exist_ok=True); tmp = os.path.join(SRC, '_dl')
    for p in PACKS:
        d = os.path.join(SRC, p)
        if os.path.isdir(d): print('have', p); continue
        cur('https://opengameart.org/content/' + p, tmp); t = open(tmp, errors='ignore').read()
        lic = set(re.findall(r'license-name[^>]*>([^<]+)', t))
        if 'CC0' not in lic: print('SKIPPED, not CC0:', p, lic); continue
        os.makedirs(d)
        for u in sorted(set(re.findall(r'href="(https?://[^"]*sites/default/files/[^"]+\.(?:7z|zip|wav|ogg|flac|mp3))"', t))):
            n = re.sub(r'[^\w.\-]', '_', urllib.parse.unquote(os.path.basename(html.unescape(u))))
            if n.endswith(('7z', 'zip')): cur(u, tmp); subprocess.run(['bsdtar', '-xf', tmp, '-C', d], check=True)
            else: cur(u, os.path.join(d, n))
        print('got', p)
    if os.path.exists(tmp): os.remove(tmp)

@functools.lru_cache(None)
def _index():
    ix = {}
    for f in glob.glob(SRC + '/**/*', recursive=True):
        if '__MACOSX' not in f and os.path.isfile(f): ix[os.path.basename(f)] = f
    return ix
@functools.lru_cache(16)
def _raw(name):
    x, sr = sf.read(_index()[name], always_2d=True)
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    if sr != SR:
        g = np.gcd(sr, SR); x = sg.resample_poly(x, SR // g, sr // g, axis=0)
    return x
def n(sec): return int(round(sec * SR))
def pitch(x, r):
    if r == 1: return x
    m = int(len(x) / r); i = np.arange(m) * r; k = np.arange(len(x)); return np.stack([np.interp(i, k, x[:, c]) for c in (0, 1)], 1)
def norm(x, pk=1.0): return x * (pk / (np.abs(x).max() + 1e-12))
def load(name, r=1.0, start=0.0, dur=None):
    """A piece of a recording, pitched (r > 1: higher and shorter), at full scale."""
    x = _raw(name)[n(start):]
    if not dur: return norm(pitch(x, r))
    x = norm(pitch(x[:n(dur * r) + 2], r))[:n(dur)]
    return np.concatenate([x, np.zeros((n(dur) - len(x), 2))])
@functools.lru_cache(None)
def onsets(name, gap=0.6, th=0.3):
    m = np.abs(_raw(name)).max(1); pk = m.max(); out = []; i = 0
    while i < len(m):
        j = np.argmax(m[i:] > th * pk)
        if m[i + j] <= th * pk: break
        out.append(i + j); i += j + n(gap)
    return out
def shot(name, k=0, r=1.0, dur=1.0, pre=0.0015, th=0.3, gap=0.6):
    """The k-th hit in a recording, cut to start just before it."""
    o = onsets(name, gap, th); i = max(0, o[k % len(o)] - n(pre)); x = norm(pitch(_raw(name)[i:i + n(dur * r) + 2], r))[:n(dur)]
    return np.concatenate([x, np.zeros((n(dur) - len(x), 2))])          # always exactly `dur` long

# ------------------------------------------------------------------ building blocks (all stereo arrays)
rng = np.random.default_rng(3000)
def env(L, tau): return np.exp(-np.arange(L) / (tau * SR))[:, None]
def st(x): return np.stack([x, x], 1) if x.ndim == 1 else x
def noise(sec): return rng.normal(0, 0.33, (n(sec), 2))
def filt(x, kind, f, order=2): return sg.sosfilt(sg.butter(order, np.clip(np.array(f) / (SR / 2), 1e-4, 0.98), kind, output='sos'), x, axis=0)
def lp(x, f, o=2): return filt(x, 'low', f, o)
def hp(x, f, o=2): return filt(x, 'high', f, o)
def bp(x, a, b, o=2): return filt(x, 'band', [a, b], o)
def eq(x, f, db, q=1.0):
    """Bell EQ."""
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = -2 * np.cos(w)
    b = np.array([1 + al * A, c, 1 - al * A]); a = np.array([1 + al / A, c, 1 - al / A]); return sg.lfilter(b / a[0], a / a[0], x, axis=0)
def sweep(sec, f0, f1, curve=4.0, shape='sine'):
    t = np.linspace(0, 1, n(sec)); ph = np.cumsum(2 * np.pi * (f1 + (f0 - f1) * (1 - t) ** curve) / SR)
    return st(np.sin(ph) if shape == 'sine' else sg.sawtooth(ph) if shape == 'saw' else np.sign(np.sin(ph)))
def fm(sec, f0, f1, ratio, idx, curve=4.0, tau=0.05):
    """A falling FM tone whose brightness dies faster than its level: a plasma 'zap' with body, not an arcade laser."""
    t = np.linspace(0, 1, n(sec)); f = f1 + (f0 - f1) * (1 - t) ** curve; ph = np.cumsum(2 * np.pi * f / SR); e = env(n(sec), tau)[:, 0]
    return np.stack([np.sin(ph + idx * e * np.sin(ph * ratio + d)) * e for d in (0, 0.5)], 1)
def modes(sec, fs, tau, spread=0.003):
    """Ringing metal / coils: a few inharmonic partials, slightly different left and right."""
    t = np.arange(n(sec)) / SR; o = np.zeros((len(t), 2))
    for i, f in enumerate(fs):
        for c in (0, 1): o[:, c] += np.sin(2 * np.pi * f * (1 + (c - .5) * spread) * t + i) * np.exp(-t / (tau / (1 + 0.45 * i))) / (1 + 0.5 * i)
    return norm(o)
def crackle(sec, rate, tau, lo=2000, hi=11000):
    """Electric arcs: random sparks, denser at the start."""
    L = n(sec); x = np.zeros((L, 2)); p = rate / SR * np.exp(-np.arange(L) / (tau * SR))
    for c in (0, 1): x[:, c] = (rng.random(L) < p) * rng.normal(0, 1, L)
    return norm(bp(x, lo, hi) + 1e-9)
def sub(sec, f0, f1, tau): return sweep(sec, f0, f1, 5) * env(n(sec), tau)
def fade(x, a=0.0, r=0.03):
    x = x.copy(); A, R = n(a), min(n(r), len(x))
    if A: x[:A] *= np.linspace(0, 1, A)[:, None]
    x[len(x) - R:] *= (np.cos(np.linspace(0, np.pi, R)) * .5 + .5)[:, None]; return x
def mix(*layers):
    """(start s, sound, gain) ..."""
    L = max(n(a) + len(x) for a, x, g in layers); o = np.zeros((L, 2))
    for a, x, g in layers: o[n(a):n(a) + len(x)] += x * g
    return o
def sat(x, d): return np.tanh(x * d) / np.tanh(d)
def body(x, cut=140, d=2.0):
    """Saturate lows and highs apart, so the punch gets thick without turning the crack to mush."""
    lo = lp(x, cut); return sat(lo, d) + sat(x - lo, d * .8)
def punch(x, at=0.012, amt=1.8, tail=1.0, tau=0.05):
    """Transient shaper: lift the first milliseconds, scale the rest."""
    t = np.arange(len(x)) / SR; return x * (tail + (amt - tail) * np.where(t < at, 1, np.exp(-(t - at) / tau)))[:, None]
def limit(x, ceil=0.89, rel=0.06):
    """Look-ahead peak limiter: no clipped samples ever leave this file."""
    a = np.abs(x).max(1); k = n(0.0015); a = np.maximum.reduce([np.roll(a, -s) for s in range(0, k, 6)] + [a]); g = np.minimum(1, ceil / (a + 1e-12)); o = np.empty_like(g); c = 1.0; q = 1 - np.exp(-1 / (rel * SR))
    for i, v in enumerate(g): c = v if v < c else c + (v - c) * q; o[i] = c
    return np.clip(x * o[:, None], -ceil, ceil)
def loud(x, win=0.125):
    """K-weighted level (dB) of the loudest `win` seconds. Short sounds count as quieter, as they do to the ear."""
    y = hp(x, 60); y = y + 0.58 * hp(y, 1500); p = (y ** 2).mean(1); w = n(win); p = np.concatenate([p, np.zeros(w)])
    c = np.cumsum(p); return 10 * np.log10((c[w:] - c[:-w]).max() / w + 1e-12)
def shelf(x, f, db, high):
    """Low or high shelf EQ."""
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; c = np.cos(w); al = np.sin(w) / 2 * 2 ** .5; s = 2 * A ** .5 * al; k = -1 if high else 1
    b = np.array([A * ((A + 1) - k * (A - 1) * c + s), k * 2 * A * ((A - 1) - k * (A + 1) * c), A * ((A + 1) - k * (A - 1) * c - s)])
    a = np.array([(A + 1) + k * (A - 1) * c + s, -k * 2 * ((A - 1) + k * (A + 1) * c), (A + 1) + k * (A - 1) * c - s]); return sg.lfilter(b / a[0], a / a[0], x, axis=0)
EDGES = (0, 120, 500, 2000, 6000, 22050)
def bands(x):
    X = (np.abs(np.fft.rfft(x, axis=0)) ** 2).sum(1); f = np.fft.rfftfreq(len(x), 1 / SR); return np.array([X[(f >= a) & (f < b)].sum() for a, b in zip(EDGES, EDGES[1:])]) / (X.sum() + 1e-12)
def balance(x, want, most=14):
    """Broad EQ until the energy sits where it should (sub / low / mid / high / air, in %). Too much sub is mud on headphones and silence
    on a laptop, and it eats the headroom everything else needs."""
    want = np.array(want) / sum(want); g = np.zeros(5); y = x
    for _ in range(8):
        g = np.clip(g + .6 * 10 * np.log10(want / (bands(y) + 1e-5)), -most, most); g -= np.median(g); g = np.clip(g, -most, most * .7)
        y = shelf(x, 110, g[0], False); y = eq(y, 250, g[1], .7); y = eq(y, 1000, g[2], .7); y = eq(y, 3500, g[3], .8); y = shelf(y, 7000, g[4], True)
    return y
def done(x, drive=1.0, r=0.06, tone=None):
    if tone: x = balance(x, tone)
    return limit(norm(fade(x, 0, r)) * drive)

# ------------------------------------------------------------------ guns
# near: (recording, which shot, pitch) x2-3 · mid: the same kind of gun further off (body and tail) · energy(i): the sci-fi layer
def gun(near, mid, energy, dur, i, *, low=(120, 45, .05), sublev=.9, tau=.12, tail=.35, midlev=.45, mech=None, drive=1.9, eqs=(), click=.5, out=1.35, tone=(24, 34, 26, 13, 3), dry=False):
    nm, k, r = near[i % len(near)]; r *= (1, .975, 1.02)[i]
    a = punch(shot(nm, k, r, dur), .010, 1.9, .9); t = np.arange(len(a)) / SR
    a *= (tail + (1 - tail) * np.exp(-t / tau))[:, None]                                        # keep the hit, tuck the field echo
    m, mk, mr = mid; b = hp(shot(m, mk + i, mr, dur), 70) * (tail * 1.2 + (1 - tail) * np.exp(-t / (tau * 1.6)))[:, None]
    c = hp(noise(.02), 3000) * env(n(.02), .0016)
    L = [(0, a, 1), (.002, b, midlev), (0, sub(dur * .7, *low), sublev), (0, c, click), (0, energy(i), 1)]
    if mech: L.append((mech[1], fade(hp(mech[0](i), 900), 0, .02), mech[2]))
    x = body(mix(*L), 140, drive)
    for e in eqs: x = eq(x, *e)
    if dry: T = np.arange(len(x)) / SR; x *= np.exp(-np.maximum(0, T - .08) / (tau * .5 + .03))[:, None]       # close and dry: the map's own reverb is the only echo
    return done(hp(x, 32), out, min(.25, dur * .4), tone)
clk = lambda i: shot('equipment_clicks3.wav', 3 + i * 2, 1.25, .06, gap=.35)
bolt = lambda i: shot('sfx100v2_metal_hit_02.ogg', 0, .8 + .05 * i, .08)
def e_vx9(i): return mix((0, fm(.16, 2600 + 90 * i, 210, 1.5, 3.2, 6, .028), .42), (.004, modes(.2, [930, 1480, 2390], .035), .10), (0, crackle(.1, 900, .02), .10))
def e_kodiak(i): return mix((0, fm(.2, 1200, 95, .5, 4, 5, .045), .5), (.004, modes(.2, [410, 655, 1130], .04), .12))
def e_wasp(i): return mix((0, fm(.09, 4200 + 160 * i, 700, 2.01, 2.6, 5, .015), .42), (0, crackle(.05, 1500, .01, 4000, 14000), .15))
def e_hornet(i): return mix((0, fm(.13, 2000, 260, 1.99, 4, 5, .024), .45), (.006, bp(sweep(.1, 160, 130, 1, 'saw'), 300, 2600) * env(n(.1), .03), .35))
def e_bastion(i): return mix((0, fm(.2, 1050, 75, .5, 3.5, 5, .05), .5), (.003, modes(.22, [255, 517, 880], .05), .16))
def e_cyclone(i): return mix((0, fm(.1, 1800 + 60 * i, 320, 1.5, 3, 4, .02), .42), (0, bp(sweep(.12, 420, 360, 1, 'saw'), 500, 3000) * env(n(.12), .035), .25))
def e_p20(i): return mix((0, fm(.12, 3000 + 100 * i, 380, 1.5, 2.6, 6, .02), .42), (.004, modes(.12, [1650, 2570], .022), .10))
def e_judge(i): return mix((0, fm(.32, 1700, 58, .5, 6, 5, .07), .55), (.01, crackle(.3, 500, .07), .22), (.005, modes(.3, [330, 498, 990], .07), .14))
def e_judgebig(i): return mix((0, fm(.8, 3000, 34, .5, 8, 6, .16), .75), (.01, crackle(1.0, 800, .24), .35), (.01, modes(1.0, [147, 296, 441, 885], .28), .2), (0, load('sfx100v2_thunder_01.ogg', 1.5, .8, .9) * env(n(.9), .3), .3))
A, M = 'D_32P.wav', 'D_24P.wav'
GUNS = {
    'rifle':    lambda i: gun([(A, 0, 1.0), (A, 1, 1.03)], (M, 0, 1), e_vx9, .55, i, low=(150, 52, .038), tau=.07, tail=.22, mech=(clk, .034, .20), eqs=[(3200, 2.5, .8), (420, -2.5, 1)], tone=(18, 35, 28, 15, 4)),
    'kodiak':   lambda i: gun([('C_28P.wav', 0, .92), ('C_28P.wav', 2, .93), ('U_14P.wav', 1, .9)], ('U_19P.wav', 0, .9), e_kodiak, .75, i, low=(120, 40, .07), sublev=1.15, tau=.10, tail=.26, mech=(bolt, .055, .16), drive=2.3, eqs=[(2400, 2, .8)], tone=(29, 34, 24, 11, 2)),
    'wasp':     lambda i: gun([('P_32P.wav', 0, 1.12), ('P_30P.wav', 1, 1.12), ('P_30P.wav', 2, 1.15)], ('P_16P.wav', 0, 1.1), e_wasp, .34, i, low=(200, 80, .024), sublev=.7, tau=.04, tail=.16, midlev=.3, mech=(clk, .022, .22), drive=1.7, eqs=[(5200, 2, .8), (300, -2, 1)], tone=(12, 34, 32, 17, 5)),
    'hornet':   lambda i: gun([('G_31P.wav', 0, .96), ('G_31P.wav', 1, .96), ('G_33P.wav', 0, .97)], ('G_20P.wav', 0, .95), e_hornet, .45, i, low=(160, 58, .035), tau=.06, tail=.2, midlev=.4, mech=(clk, .03, .2), eqs=[(1800, 2, .8)], tone=(18, 35, 28, 15, 4)),
    'bastion':  lambda i: gun([('T_27P.wav', 0, .88), ('T_27P.wav', 1, .88), ('I_22P.wav', 0, .9)], ('C_31P.wav', 0, .85), e_bastion, .65, i, low=(115, 41, .06), sublev=1.2, tau=.085, tail=.24, midlev=.55, mech=(bolt, .045, .2), drive=2.4, eqs=[(2800, 3, .8), (90, 1.5, 1)], tone=(29, 34, 24, 11, 2)),
    'cyclone':  lambda i: gun([('P_34P.wav', 0, .92), ('P_30P.wav', 3, .9), ('P_30P.wav', 4, .92)], ('C_31P.wav', 1, 1.05), e_cyclone, .36, i, low=(140, 58, .028), sublev=.95, tau=.045, tail=.18, midlev=.4, mech=(bolt, .02, .12), drive=2.0, eqs=[(1500, 1.5, .8)], tone=(18, 35, 28, 15, 4)),
    'sidearm':  lambda i: gun([('X_39P.wav', 0, 1), ('X_39P.wav', 1, 1), ('F_47P.wav', 0, .96)], ('X_31P.wav', 0, 1), e_p20, .45, i, low=(190, 70, .03), sublev=.8, tau=.05, tail=.2, mech=(clk, .028, .26), eqs=[(2800, 1.5, .8)], tone=(12, 34, 32, 17, 5)),
    'judge':    lambda i: gun([('A_42P.wav', 0, .85), ('A_42P.wav', 1, .85), ('V_27P.wav', 0, .82)], ('A_34P.wav', 0, .85), e_judge, .85, i, low=(125, 36, .09), sublev=1.35, tau=.12, tail=.3, midlev=.5, mech=(bolt, .08, .14), drive=2.5, eqs=[(2200, 2, .8)], tone=(29, 34, 24, 11, 2)),
    'judgebig': lambda i: gun([('B_24P.wav', 0, .75), ('W_29P.wav', 1, .75)], ('B_16P.wav', 0, .7), e_judgebig, 1.9, i, low=(110, 24, .26), sublev=1.9, tau=.25, tail=.45, midlev=.7, drive=3, eqs=[(60, 2, 1)], out=1.5, tone=(32, 34, 22, 10, 2)),
}
# The same gun from far away: no crack, just the thump.
def far(name, k, r, cut, sec, i, th=.3):
    x = shot(name, k + i, r, sec, th=th); t = np.arange(len(x)) / SR
    x = lp(hp(x, 45), cut, 2) * np.where(t < .02, .55, 1)[:, None] * np.exp(-np.maximum(0, t - .07) / (.05 + .05 * sec))[:, None]; x = mix((0, x, 1), (.004, sub(.35, 95, 38, .07), .35))   # no echo of its own: the map adds that
    return done(sat(norm(x), 1.3), 1.3, sec * .5, (34, 42, 22, 2, .1))
FAR = {
    'farrifle': (lambda i: far(M, 0, .95, 1700, 1.1, i), 2), 'farsmg': (lambda i: far('G_20P.wav', 0, 1, 2000, .8, i), 2), 'farheavy': (lambda i: far('C_31P.wav', 0, .82, 1300, 1.2, i), 2),
    'farshotgun': (lambda i: far('N_26P.wav', 0, .85, 1300, 1.4, i), 2), 'farsniper': (lambda i: far('M_26P.wav', i, .78, 1500, 2.4, i), 2), 'farpistol': (lambda i: far('X_31P.wav', 0, .95, 2000, .8, i), 2),
}

# ------------------------------------------------------------------ explosions
def explode(i):
    a = load('Chunky_Explosion.mp3', (.92, 1.02, .85)[i], .0, 1.65); a = a * env(len(a), .75); b = shot('mechanical_explosion.wav', 0, (.8, .72, .9)[i], 1.0); c = shot(('cannon_01.ogg', 'cannon_04.ogg', 'bang_06.ogg')[i], 0, .7, 1.1)
    deb = mix(*[(.18 + .13 * k + rng.random() * .1, fade(hp(load(f, .7 + rng.random() * .6, 0, .4), 700), 0, .15), .22 * (.8 ** k)) for k, f in enumerate(['sfx100v2_stones_02.ogg', 'metal_falling_02.ogg', 'sfx100v2_stones_01.ogg', 'sfx100v2_metal_04.ogg', 'sfx100v2_metal_01.ogg', 'sfx100v2_stones_03.ogg'])])
    x = mix((0, punch(a, .02, 1.7), .9), (0, b, .6), (0, c, .7), (0, sub(1.3, 90, 25, .3), 1.7), (0, hp(noise(.05), 1800) * env(n(.05), .006), .9), (.05, fm(.5, 700, 40, .5, 5, 5, .1), .25), (0, deb, 1))
    return done(body(x, 130, 2.2), 1.5, .9, (38, 32, 18, 10, 2))
def lance(i):
    a = shot(('cannon_02.ogg', 'cannon_04.ogg')[i], 0, .8, 1.0)
    x = mix((0, fm(.35, 5200, 70, .5, 7, 5, .08), .7), (0, a, .9), (0, load('Chunky_Explosion.mp3', 1.1 + .1 * i, 0, .9) * env(n(.9), .3), .8), (0, sub(.8, 100, 26, .2), 1.6), (.02, crackle(.6, 600, .15), .25), (0, hp(noise(.04), 2000) * env(n(.04), .005), .8))
    return done(body(x, 130, 2.0), 1.4, .5, (34, 30, 20, 13, 3))
def farboom(i): return done(sat(mix((0, lp(load('NenadSimic_-_Muffled_Distant_Explosion.wav', 1.1 + .1 * i, 0, 2.2), 900), 1), (0, lp(shot('cannon_02.ogg', 0, .6, 1.6), 800), .7)), 1.5), 1.3, 1.2, (55, 38, 7, .3, .05))
# ------------------------------------------------------------------ handling, movement, impacts
def foley(*ls, drive=1.2, out=1.15, r=.05, tone=None): return done(sat(norm(mix(*ls)), drive), out, r, tone)
thud = lambda f=130, g=45, tau=.03, s=.2: sub(s, f, g, tau)
def servo(sec, a, b): return bp(sweep(sec, a, b, 1, 'saw') + sweep(sec, a * 1.51, b * 1.49, 1, 'saw'), 500, 5000) * np.sin(np.linspace(0, np.pi, n(sec)))[:, None]
STEPS = [9, 10, 11, 25, 23, 3, 7, 19]
def step(i): return foley((0, shot(f'metal_steps_{STEPS[i]:02d}.wav', 0, .85, .16), .9), (0, thud(105, 46, .026, .16), .4), (.012, hp(shot(f'metal_steps_{STEPS[i - 1]:02d}.wav', 0, 1.7, .08), 1800), .25), (.03, fade(hp(load(('keys_02.ogg', 'keys_03.ogg')[i % 2], .9, .02 + .04 * i, .09), 2500), .01, .04), .07), tone=(20, 40, 28, 10, 2))
def impact(i):
    f = ['metal_hit_01.ogg', 'sfx100v2_metal_hit_02.ogg', 'hammer_04.ogg', 'sfx100v2_metal_03.ogg', 'metal_02.ogg'][i]
    return foley((0, shot(f, 0, .9 + .08 * i, .22), .9), (0, thud(230, 90, .015, .08), .6), (.002, crackle(.22, 700, .05, 3000, 13000), .35), (0, hp(noise(.02), 2500) * env(n(.02), .002), .6), tone=(4, 28, 34, 24, 10))
def whiz(i):
    s = .34; t = np.linspace(-1, 1, n(s)); g = 1 / (1 + (t * 7) ** 2); f = (2600, 3300, 2100, 2900)[i]; dop = f * (1 - .32 * np.tanh(t * 6)); ph = np.cumsum(2 * np.pi * dop / SR)
    k = int(n(s) / 2); crack = hp(noise(.03), 1200) * env(n(.03), .0025)
    return done(mix((0, bp(noise(s), 900, 9000) * g[:, None] ** 1.5, 1), (0, st(np.sin(ph + 2 * np.sin(ph * .5))) * g[:, None] ** 2, .16), (s / 2 - .002, crack, 1.6)), 1.6, .08)
def loopify(x, sec, xf=.25):
    """A seamless loop: the end is cross-faded into the start."""
    x = x[:n(sec + xf)]; k = n(xf); w = np.linspace(0, 1, k)[:, None]; o = x[:n(sec)].copy(); o[:k] = o[:k] * np.sqrt(w) + x[n(sec):n(sec) + k] * np.sqrt(1 - w); o = limit(norm(o)); return np.concatenate([o, o[:n(.15)]])        # a bit extra, so the game can loop exactly `sec` from anywhere early on
def whir():
    s = 1.5; k = np.arange(n(s)) / SR; saw = sum(st(sg.sawtooth(2 * np.pi * f * k)) * g for f, g in ((112, .6), (224, .5), (448, .35), (898, .22)))
    am = (1 + .35 * np.sin(2 * np.pi * 28 * k))[:, None]; return loopify(mix((0, bp(saw, 90, 3200) * am, .5), (0, load('engineCircular_003.ogg', 1.2, .3, s), .6), (0, bp(noise(s), 900, 5000) * am, .3)), 1.2)
def hum():
    s = 1.3; k = np.arange(n(s)) / SR; return loopify(mix((0, bp(st(sg.sawtooth(2 * np.pi * 110 * k)) + st(sg.sawtooth(2 * np.pi * 110.7 * k)), 100, 2600), .5), (0, st(np.sin(2 * np.pi * 440 * k + 2 * np.sin(2 * np.pi * 220 * k))), .3), (0, crackle(s, 90, 9), .4), (0, load('forceField_001.ogg', .7, 0, 1.3), .3)), 1.0)
def pad(): return done(sat(mix((0, load('teleport_1.wav', .9, 0, .75) * env(n(.75), .3), .4), (0, fm(.7, 90, 620, 1.5, 3, .6, .25), .5), (0, sub(.5, 120, 35, .14), 1.3), (0, bp(noise(.7), 600, 6000) * env(n(.7), .17), .6), (0, shot('slam_02.ogg', 0, .8, .4), .6)), 1.5), 1.2, .3, (30, 36, 23, 9, 2))
def land(): return foley((0, shot('slam_02.ogg', 0, .8, .3), .7), (0, shot('metal_steps_25.wav', 0, .7, .3), .8), (.03, shot('metal_steps_10.wav', 0, .75, .2), .5), (0, thud(105, 36, .05, .3), 1.1), (.04, fade(hp(load('keys_03.ogg', .8, .02, .2), 2500), .01, .1), .08), r=.1, tone=(28, 40, 23, 8, 1))
def shield(): return foley((0, shot('shieldhit.wav', 0, 1.4, .5) * env(n(.5), .12), .4), (0, modes(.4, [620, 930, 1570, 2480], .1), .5), (0, crackle(.3, 700, .06), .5), (0, thud(200, 80, .03), .6), r=.2)
def heart(): b = lambda g: lp(sub(.28, 82, 36, .06), 180) * g; return done(sat(mix((0, b(1), 1), (.17, b(.75), .8), (0, bp(noise(.08), 120, 420) * env(n(.08), .02), 1.6), (.17, bp(noise(.08), 120, 380) * env(n(.08), .02), 1.2)), 1.5), 1.1, .1, (62, 36, 2, .1, .05))
def melee(): t = np.linspace(0, 1, n(.24)); return foley((0, bp(noise(.24), 450, 3500) * (np.sin(np.pi * t) ** 3)[:, None], .9), (.02, servo(.16, 500, 1300), .1), (.13, shot('slam_04.ogg', 0, .85, .25), .8), (.13, thud(150, 42, .05, .25), 1.1), (.13, crackle(.16, 600, .04), .3), drive=1.5, r=.1, tone=(20, 34, 28, 14, 4))
def swap(): return foley((0, shot('clipload1.wav', 0, .8, .15), .45), (.09, shot('sfx100v2_door_05.ogg', 0, 1.0, .25), .6), (.05, servo(.2, 420, 1250), .10), (.09, thud(150, 70, .02, .1), .5), r=.08)
def boltsnd(): return foley((0, shot('Rack.mp3', 0, 1, .4), .7), (.0, shot('sfx100v2_door_05.ogg', 0, .9, .25), .5), (.15, shot('shotguncock_0.wav', 0, 1.1, .25), .5), (.15, thud(150, 60, .025, .12), .7), drive=1.2, r=.1, tone=(12, 24, 32, 24, 8))
def shell(): return foley((0, shot('First Shell.mp3', 1, 1, .22), .8), (0, shot('sfx100v2_switch_02.ogg', 0, .9, .15), .5), (0, thud(180, 80, .02, .1), .6), r=.08)
def reload_(): return foley((0, make('magout'), .7), (.55, make('magin'), .9), (.95, boltsnd(), .7), drive=1.0, out=1.0, r=.1)
def empty(): return foley((0, shot('sfx100v2_switch_01.ogg', 0, 1.2, .09), .9), (.0, hp(noise(.01), 3000) * env(n(.01), .001), .5), (.03, fm(.08, 700, 240, 1, 2, 2, .02), .18), r=.03)
# ------------------------------------------------------------------ feedback: what you must never miss, so each owns a clear band
tone = lambda f, s, tau: modes(s, [f, f * 2, f * 2.76, f * 5.4], tau, .002)
def kill(): return done(sat(mix((0, sub(1.6, 75, 28, .5), 1.6), (0, shot('gong_02.ogg', 0, .5, 1.6), .7), *[(0, modes(2.4, [f, f * 2.003, f * 3.01], .9), .3) for f in (110, 164.8, 220, 329.6)], (0, bp(noise(1.8), 300, 3000) * env(n(1.8), .3), .25)), 1.4), 1.1, 1.2, (32, 40, 20, 7, 1))
def streak(): return done(sat(mix(*[(a, tone(f, .7, .2), .5) for a, f in ((0, 587), (.09, 880), (.18, 1175))], (0, sub(.5, 110, 45, .12), .9), (0, servo(.35, 600, 2400), .12), (.18, crackle(.4, 300, .12), .12)), 1.2), 1.0, .4, (18, 22, 42, 15, 3))
def ring(): t = np.arange(n(2.2)) / SR; return done(np.stack([np.sin(2 * np.pi * 5200 * t) + .5 * np.sin(2 * np.pi * 7130 * t), np.sin(2 * np.pi * 5230 * t) + .5 * np.sin(2 * np.pi * 7090 * t)], 1) * (np.minimum(1, t / .05) * np.exp(-t / .6))[:, None], .9, .6)


# ------------------------------------------------------------------ sounds Eliot is still choosing (three ideas each; the board plays them all)
# name: [(what it is, maker(i)) ...]. PICK says which one is in the game (0 = the first). Once he has chosen, keep that one and drop the others.
def c(name, at, dur, r=1.0): return fade(load(name, r, at, dur), .0008, min(.03, dur * .3))
def pop(f0=420, f1=150, tau=.012, s=.06): return sub(s, f0, f1, tau)
def tick_(cut=3500, tau=.0015): return hp(noise(.012), cut) * env(n(.012), tau)
def swell(s, a, b, p=1.0): t = np.linspace(0, 1, n(s)); return bp(noise(s), a, b) * (np.sin(np.pi * t ** p) ** 2)[:, None]
def decay(x, tau, hold=.0): t = np.arange(len(x)) / SR; return x * np.exp(-np.maximum(0, t - hold) / tau)[:, None]
quiet = lambda i: noise(.05) * 0
H, L_ = (30, 34, 23, 11, 2), (18, 33, 29, 16, 4)
def breath_(s, a, b, up): t = np.linspace(0, 1, n(s)); x = noise(s); e = (t ** up * (1 - t) ** (1.6 - up))[:, None]; return norm((bp(x, 350, 900) * .8 + bp(x, a, a * 1.35) * 1 + bp(x, b, b * 1.25) * .6) * e)
# Picked by Eliot on the sound board (2026-12-22), in the game as he heard them: don't change these.
CHOSEN = {
    'ember': lambda i: ember([(A, 0, .93), (A, 1, .95)], (M, 0, .94), lambda i: mix((0, fm(.24, 1900 + 70 * i, 120, 1.41, 5, 5, .045), .6), (0, crackle(.22, 1800, .045, 1200, 7000), .35), (.004, bp(noise(.2), 260, 1500) * env(n(.2), .05), .5)), i, drive=2.2, out=1.35),   # Plasma burner (2026-12-23)
    'gemini': lambda i: twin([('P_32P.wav', 0, 1.02), ('P_30P.wav', 1, 1.02), ('P_30P.wav', 2, 1.05)], ('P_16P.wav', 0, 1), lambda i: mix((0, fm(.09, 3300 + 240 * i, 420, 2.01, 3, 5, .017), .55), (0, crackle(.05, 1500, .01, 3500, 12000), .15)), i, drive=3.6, out=2.7),   # Twin zip (2026-12-23)
    'shotgun': lambda i: gun([('H_21P.wav', 0, 1), ('H_21P.wav', 1, 1), ('N_30P.wav', 0, 1)], ('O_17P.wav', 0, 1), lambda i: mix((0, load('laserLarge_003.ogg', .7 + .04 * i, 0, .35) * env(n(.35), .06), .7), (0, crackle(.35, 2600, .05, 1500, 9000), .7), (0, fm(.25, 2400, 60, 1.41, 7, 6, .05), .45)), .7, i, low=(130, 40, .07), sublev=1.2, tau=.07, tail=.12, midlev=.3, click=.6, tone=(26, 32, 25, 14, 3), dry=True),   # Arc blast
    'hurt': lambda i: foley((0, shot(('wood_hit_04.ogg', 'sfx100v2_hit_02.ogg', 'wood_hit_07.ogg')[i], 0, .7, .2), 1), (0, pop(190, 60, .05, .2), 1.3), (0, bp(noise(.05), 400, 2200) * env(n(.05), .012), .7), drive=1.8, r=.06, tone=(26, 40, 24, 9, 1)),   # Body thud
    'beep': lambda i: foley((0, fm(.13, 740, 740, 1.0, .9, 1, .035), 1), (0, tick_(2500, .001), .3), r=.05, tone=(1, 12, 74, 11, 2)),   # Low pulse
    'ricochet': lambda i: foley((0, shot(('metal_sheet_02.ogg', 'metal_sheet_05.ogg')[i], 0, 1.3, .3), 1), (0, tick_(2500, .003), .7), (0, pop(400, 180, .012), .5), r=.12, tone=(2, 22, 40, 28, 8)),   # Metal ping
    'orbital': lambda i: done(sat(mix(*[(.42 * k, fade(fm(.36, f, f, 1.0, 1.4, 1, .5), .01, .05), .7) for k, f in enumerate((587, 440, 587, 440))], (0, sub(1.6, 60, 45, .6), .8)), 1.4), 1.1, .1, (14, 26, 47, 11, 2)),   # Two-tone alarm
    'throw': lambda i: foley((0, swell(.24, 350, 1800, .7), 1), (.02, c('keys_02.ogg', .02, .1, .7), .10), r=.06, tone=(2, 40, 42, 14, 2)),   # Arm swing
    'magout': lambda i: foley((0, c('gunreload1.wav', .17, .2), 1), (0, pop(220, 110, .015), .4), r=.05, tone=(6, 20, 42, 27, 5)),   # Real rifle
    'magin': lambda i: foley((0, c('assaultriflereload1_0.wav', 1.04, .4, .92), 1), (.15, c('switch on.wav', .485, .15), .7), (.15, pop(170, 60, .03, .12), 1), r=.08, tone=(16, 30, 34, 17, 3)),   # Heavy latch
    'pump': lambda i: foley((0, c('shotguncock_0.wav', .04, .36, .92), 1), (.19, pop(180, 65, .03, .12), .9), r=.06, tone=(12, 26, 36, 21, 5)),   # Real pump, short
    'count': lambda i: foley((0, fm(.3, 660, 660, 1.0, .5, 1, .07), 1), (0, pop(160, 60, .04, .15), .7), r=.1, tone=(10, 18, 62, 9, 1)),   # Clean tone
    'rebound': lambda i: gun([('H_21P.wav', 0, 1.1), ('H_21P.wav', 1, 1.1), ('N_30P.wav', 0, 1.1)], ('O_17P.wav', 0, 1.1), lambda i: mix(*[(a, mix((0, load('laserLarge_003.ogg', 1.0 + .05 * i, 0, .25) * env(n(.25), .045), .7), (0, fm(.2, 2900, 110, 1.41, 6, 6, .035), .45), (0, crackle(.2, 2000, .035, 1500, 9000), .5)), g) for a, g in ((0, 1), (.055, .75))]), .6, i, low=(150, 48, .06), sublev=1.2, tau=.08, tail=.2, midlev=.4, drive=2.3, tone=(24, 34, 26, 13, 3)),   # Double arc
    'longbow': lambda i: gun([('B_24P.wav', 0, .85), ('W_29P.wav', 1, .85), ('M_21P.wav', 0, .85)], ('B_16P.wav', 0, .8), lambda i: mix((0, fm(.6, 4200, 40, .5, 7, 7, .11), .7), (.01, crackle(.6, 900, .14), .3), (0, hp(noise(.04), 1800) * env(n(.04), .007), .6)), 1.6, i, low=(115, 27, .2), sublev=1.7, tau=.2, tail=.35, midlev=.7, mech=(bolt, .12, .1), drive=3, eqs=[(60, 1.5, 1)], out=1.5, tone=(30, 34, 23, 11, 2)),   # Charged Judge, sharper
    'lancer': lambda i: gun([('T_27P.wav', 0, .78), ('T_27P.wav', 1, .78), ('I_22P.wav', 0, .8)], ('C_31P.wav', 0, .8), lambda i: mix((0, fm(.3, 1500, 65, .5, 4.5, 5, .065), .6), (.003, modes(.3, [255, 517, 880], .07), .16), (0, load('laserLarge_003.ogg', .8, 0, .3) * env(n(.3), .04), .3)), .8, i, low=(120, 38, .08), sublev=1.3, tau=.11, tail=.28, midlev=.55, mech=(bolt, .06, .18), drive=2.6, eqs=[(2800, 2.5, .8)], tone=(27, 35, 25, 11, 2)),   # Bastion, one big round
    'magdrop': lambda i: foley((0, shot('slam_02.ogg', 0, 1.4, .18), .6), (0, shot('metal_steps_25.wav', 0, 1.15, .18), .8), (.09, shot('metal_steps_10.wav', 0, 1.35, .12), .4), (0, thud(170, 70, .025, .12), .8), r=.1, tone=(16, 38, 32, 12, 2)),   # Like your landing, small
    'breath': lambda i: done(lp(mix((0, breath_(.6, 800, 1700, .7), 1), (.012, breath_(.6, 800, 1700, .7), .5), (0, sub(.5, 90, 60, .2), .25)), 3200), .9, .15, (6, 38, 44, 11, .5)),   # Breath inside the helmet
    'frag': lambda i: frag(), 'fraghead': lambda i: fraghead(),   # smashed explosion + metal torn open; the same with glass and spark
    'slide': lambda i: done(sat(mix((0, scrape(1, 1.15, .18, .75, .22), 1), (0, scrape(4, .8, .1, .7, .2), .45), (0, shot('slam_02.ogg', 0, 1, .25), .8), (0, pop(140, 50, .05, .2), .9), (.02, gear(), 1)), 2), 1.2, .2, (18, 34, 32, 13, 3)),   # Armour scraping on steel
    'boost': lambda i: done(sat(mix((0, norm(load('boost_0.mp3', .62, 0, .5)), .8), (0, steam(3, .6, .35), .6), (0, c('assaultriflereload1_0.wav', 1.04, .1, .8), .6), (0, pop(200, 52, .05, .25), 1.7)), 3), 1.3, .15, (22, 34, 28, 13, 3)),   # Exo-suit leap
    'jump': lambda i: foley((0, shot('metal_steps_25.wav', 0, .85, .2), 1), (0, pop(160, 64, .03, .14), .8), (.02, servo(.2, 260, 760), .22), (.0, steam(2, .7, .2), .22), drive=1.8, r=.08, tone=(14, 34, 34, 15, 3)),   # Push-off with suit servo
    'hit': lambda i: foley((0, clank('metal_hit_01.ogg', 1.15, 1480, .030, 480, i), 1), drive=1.7, r=.03, tone=(1, 18, 38, 34, 9)),   # Armour plate
    'headhit': lambda i: foley((0, clank('metal_hit_01.ogg', 1.3, 1900, .045, 560, 0, .18), 1), (.030, clank('metal_hit_02.ogg', 1.7, 2500, .04, 700, 0, .15), .8), drive=1.7, r=.05, tone=(1, 14, 33, 40, 12)),   # Armour plate, cracked
    'intro': lambda i: score(),   # Strings and war drums
}
# The match opening: one piece, cut to the sequence in 06z_intro.js. 0 s fade in · 2.2 and 4.6 s camera cuts · 6.6-11.6 s countdown (a tick every second) · 11.6 s GO. Skipping jumps to 6.6 s.
CUTS, COUNT, GO_, END_ = (2.2, 4.6), 6.6, 11.6, 15.0
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def ramp(sec, pts): t = np.arange(n(sec)) / SR; return np.interp(t, [a for a, _ in pts], [b for _, b in pts])[:, None]
def verb(x, sec=3.5, wet=.5, cut=4000):
    k = n(sec); ir = lp(rng.normal(0, 1, (k, 2)), cut) * np.exp(-6.9 * np.arange(k) / k)[:, None]; ir /= np.sqrt((ir ** 2).sum(0)); y = np.zeros((len(x) + k, 2)); y[:len(x)] = x
    return y + wet * np.stack([sg.fftconvolve(np.pad(x[:, c], (0, 1)), ir[:, c]) for c in (0, 1)], 1)[:len(y)]
def bowed(notes, sec, cut, vib=4.5, voices=5):
    """A string section: detuned saws, each with its own slow vibrato, spread left to right."""
    t = np.arange(n(sec)) / SR; o = np.zeros((len(t), 2))
    for m in notes:
        for v in range(voices):
            f = hz(m) * 2 ** ((rng.normal(0, 5) + 6 * np.sin(2 * np.pi * (vib + rng.normal(0, .4)) * t + rng.random() * 6)) / 1200); s = sg.sawtooth(2 * np.pi * np.cumsum(f) / SR + rng.random() * 6); w = rng.random(); o[:, 0] += s * (1 - w) ** .5; o[:, 1] += s * w ** .5
    return lp(o / (voices * len(notes)) ** .5, cut) * .25
def drum(g=1.0): return mix((0, sub(1.0, 88, 38, .22), 1.3), (0, lp(shot('wood_slam_02.ogg', 0, .5, .5), 1800), .8), (0, lp(shot('cannon_02.ogg', 0, .6, .9), 700), .5)) * g
def back(x, sec): return x[::-1][-n(sec):] * np.linspace(0, 1, n(sec))[:, None] ** 2
def note(m, sec=2.2, tau=.6): return modes(sec, [hz(m), hz(m) * 2.001, hz(m) * 3.01, hz(m) * 4.2], tau, .002) * np.minimum(1, np.arange(n(sec)) / 200)[:, None]
def riser(sec): t = np.linspace(0, 1, n(sec)); return (bp(noise(sec), 300, 1200) * (1 - t)[:, None] + bp(noise(sec), 1200, 6000) * t[:, None]) * (t ** 2.5)[:, None]
def score():
    L = []; W = []; add = lambda a, x, g=1: L.append((a, x, g)); wet = lambda a, x, g=1: W.append((a, x, g)); D = GO_ - .07; bed = [(0, 0), (.9, .7), (COUNT, .8), (D - .1, 1.25), (D, 0), (END_, 0)]
    add(0, sweep(GO_, 55, 55) * ramp(GO_, bed), .16)
    wet(0, bowed([33, 45], GO_, 520) * ramp(GO_, bed), .9); wet(.4, bowed([69, 70], 6.6, 2600) * ramp(6.6, [(0, 0), (2, .5), (5.6, .8), (6.6, 0)]), .22)
    for a, m in ((1.0, 76), (2.7, 77), (3.8, 72), (4.95, 71)): wet(a, note(m), .30)
    for a, ch in ((6.6, [45, 52, 57, 60]), (8.6, [46, 53, 58, 61]), (10.1, [44, 52, 56, 59])): d = {6.6: 2.1, 8.6: 1.6, 10.1: D - 10.1}[a]; wet(a, bowed(ch, d, 1500) * ramp(d, [(0, 0), (.25, 1), (d - .08, 1), (d, 0)]), .30 + .05 * (a - 6.6))
    for i in range(20): a = COUNT + i * .25; x = bowed([(33, 45, 33, 45)[i % 4] + (i % 8 == 6)], .2, 700 + 60 * i) * env(n(.2), .07); add(a, x, .75 + .04 * i); wet(a, x, .3)
    for a, g in ((.15, .5), (CUTS[0], .8), (CUTS[1], .95)): wet(a, drum(g), .8)
    for a in (*CUTS, COUNT): d = 1.0; wet(a - d, back(lp(bowed([57, 58], d + .01, 3000) * env(n(d + .01), .3), 3000), d), .5)
    for i in range(5): wet(COUNT + i, drum(.55 + .1 * i), .8)
    for a in (10.85, 11.1, 11.35): wet(a, drum(.55), .7)
    x = mix(*L, (0, verb(mix(*W), 3.2, .55), 1))[:n(END_)]; x = np.pad(x, ((0, n(END_) - len(x)), (0, 0))); x += np.pad(riser(2.4), ((n(D - 2.4), 0), (0, 0)))[:len(x)] .copy() * .35 if n(D - 2.4) + n(2.4) >= len(x) else np.pad(riser(2.4), ((n(D - 2.4), len(x) - n(D - 2.4) - n(2.4)), (0, 0))) * .35
    x *= np.interp(np.arange(len(x)) / SR, [0, D - .03, D, GO_, END_], [1, 1, .12, .12, 0])[:, None]                    # a breath of silence, then the hit
    end = bowed([33, 45, 52, 57], 2.6, 1500) * env(n(2.6), .8)
    hit = verb(mix((0, drum(1.5), 1), (0, end, .8), (0, lp(shot('Chunky_Explosion.mp3', 0, .7, 1.2), 1200), .5)), 2.6, .4)[:n(END_ - GO_)]
    return done(sat(norm(mix((0, x / np.abs(x).max(), .62), (GO_, hit / np.abs(hit).max(), 1))), 1.3), 1.0, 1.0, (24, 36, 28, 9, 3))
# A kill: a hard pound with the slap of an open hand on it, blown up and smashed into a limiter until it's one solid slab. A headshot kill: the same, with a ping on top.
def slap(a, b, tau, claps=(0, .007, .013)): return mix(*[(d, bp(noise(.09), a, b) * env(n(.09), tau if d == claps[-1] else .003), 1 - .15 * k) for k, d in enumerate(claps)])
def smash(x, drive, hold, rel):
    """Saturate, pump up what's left behind the peaks, saturate again: loud and dense instead of peaky."""
    x = sat(norm(x), drive); e = np.sqrt(sg.lfilter([1 - np.exp(-1 / (.004 * SR))], [1, -np.exp(-1 / (.004 * SR))], (x ** 2).mean(1)) + 1e-5); return decay(sat(x * (np.minimum(6, .5 / e) ** .75)[:, None], drive * .7), rel, hold)
def killhit():
    boom = lp(shot('Chunky_Explosion.mp3', 0, 1.1, .5), 5000); bang = shot('cannon_04.ogg', 0, 1.1, .4)
    x = mix((0, slap(900, 4200, .013), 1.3), (0, pop(190, 52, .05, .3), 1.7), (0, shot('slam_04.ogg', 0, 1, .2), .8), (0, tick_(2500, .002), .6), (.002, boom, .9), (0, bang, .6), (0, crackle(.25, 1500, .05, 1500, 8000), .15))
    x = smash(x, 4, .09, .06); return balance(x[:n(.36)], (30, 34, 23, 11, 2))
def frag(): m = torn(); x = balance(mix((0, norm(killhit()), 1), (0, norm(m), .75)), (25, 31, 26, 15, 3)); return limit(fade(hp(sat(norm(x), 8), 35), 0, .08) * 1.3, .89, .03)          # the last stage is meant to be too much
def fraghead(): x = frag(); return limit(mix((0, x, .8), (.018, norm(mix((0, c('sfx100v2_glass_03.ogg', .05, .35, 1.3), .7), (0, modes(.3, [2640, 5290], .05), .5))), .42)), .89, .04)     # glass and spark on top
# Sounds still open, for the board: name: [(what it is, maker(i)) x3]. Empty: everything is picked.
# Metal on the hits and kills (Eliot, 2026-12-22). `torn`: the kill's metal, torn open with bits falling; it goes in before the saturation, so it's part of the slab.
def torn(): return mix((0, decay(shot('metal_sheet_03.ogg', 0, .8, .45), .12), 1), (0, decay(shot('metal_hit_05.ogg', 0, .8, .3), .06), .8), (.05, decay(c('metal_falling_01.ogg', .1, .4, .9), .12), .45))
def clank(f, rate, ring, tau, low, i, s=.13): return mix((0, tick_(2500, .002), .7), (0, norm(decay(shot(f, 0, rate * (1, .96, 1.04)[i], s), .035)), 1), (0, modes(s, [ring * k for k in (1, 1.52, 2.41)], tau), .35), (0, pop(low, low * .4, .008, .05), .5))
# Slide, thruster, jump, round 4 (2026-12-22): he turned down everything built mostly from shaped noise, so these are real scrapes and steam bursts, driven hard.
def steam(k, rate, s): return norm(decay(load(f'steam hisses - Marker #{k}.wav', rate, 0, s), s * .3, .03))
def scrape(k, rate, at, s, tau): return norm(decay(fade(load(f'scrape-{k}.wav', rate, at, s), .006, .08), tau, s * .35))
def gear(g=.3): return mix((0, decay(c('keys_03.ogg', .02, .3, .75), .08), g))
# The Ember and the Gemini (2026-12-23), picked by Eliot. Same recipe as the guns he likes: a real shot, thick and dry, peaks 12-15 dB over the average.
def ember(near, mid, energy, i, **k): return gun(near, mid, energy, .5, i, **{**dict(low=(150, 48, .045), sublev=1.1, tau=.065, tail=.18, midlev=.35, mech=(clk, .03, .16), drive=2.9, click=.35, out=1.75, tone=(22, 36, 27, 12, 3), dry=True), **k})
def twin(near, mid, energy, i, **k): return gun(near, mid, energy, .28, i, **{**dict(low=(210, 78, .026), sublev=.85, tau=.036, tail=.12, midlev=.25, mech=(clk, .02, .2), drive=2.8, click=.4, out=1.9, tone=(13, 35, 32, 16, 4), dry=True), **k})
# The new modes (2026-12-28): three ideas each, waiting for Eliot. Real recordings first, energy made here on top. Loops: 'drone', 'cutter'.
def zap(sec, rate, tau, lo=1500, hi=8000): return crackle(sec, rate, tau, lo, hi)
def rise(sec, a, b, idx=1.6, tau=9, p=1.0): t = np.linspace(0, 1, n(sec)); return fm(sec, a, b, 1.5, idx, .55, tau) * (t ** p)[:, None]
def fall(sec, a, b, idx=2.0, ratio=1.5): return fm(sec, a, b, ratio, idx, 2.2, sec * .45)
def chord(ns, sec, tau, gap=.0): return mix(*[(k * gap, modes(sec, [hz_(m), hz_(m) * 2.003], tau), .6) for k, m in enumerate(ns)])
hz_ = lambda m: 440 * 2 ** ((m - 69) / 12)
def grind(k, r, sec): return norm(decay(fade(load(f'scrape-{k}.wav', r, .1, sec), .02, .1), 9))
ALTS = {
    'fist': [
        ('Suit servo and air', lambda i: foley((0, load('swish-1.wav', .62, 0, .22), 1), (0, bp(noise(.2), 500, 3200) * (np.sin(np.pi * np.linspace(0, 1, n(.2))) ** 2)[:, None], .55), (0, servo(.17, 380, 1050), .28), (.02, shot('metal_steps_25.wav', 0, 1.2, .1), .25), drive=1.6, r=.06, tone=(8, 38, 36, 15, 3))),
        ('Charged swing', lambda i: foley((0, load('swish-4.wav', .55, 0, .24), 1), (0, fm(.2, 160, 520, 1.41, 3, .55, .3), .3), (.02, zap(.18, 700, .06), .4), (0, bp(noise(.2), 400, 2600) * (np.sin(np.pi * np.linspace(0, 1, n(.2))) ** 2)[:, None], .5), drive=1.8, r=.06, tone=(8, 34, 36, 18, 4))),
        ('Heavy arm', lambda i: foley((0, load('metal_swing1.wav', 1.5, .05, .24), .8), (0, load('swish-7.wav', .5, 0, .26), 1), (0, pop(170, 70, .04, .16), .8), (.01, steam(3, .9, .16), .25), drive=1.7, r=.07, tone=(16, 40, 30, 11, 3)))],
    'fisthit': [
        ('Cracked plate and discharge', lambda i: foley((0, clank('metal_hit_05.ogg', .8, 900, .05, 300, i, .25), 1), (0, shot('slam_04.ogg', 0, .8, .35), .9), (0, pop(190, 46, .06, .3), 1.4), (.005, zap(.4, 1500, .07), .7), (0, fm(.25, 1900, 70, 1.41, 6, 6, .05), .4), drive=2.4, r=.1, tone=(26, 34, 25, 12, 3))),
        ('Thunder punch', lambda i: foley((0, shot('impactMetal_004.ogg', 0, .8, .4), 1), (0, shot('slam_02.ogg', 0, .65, .4), .9), (0, pop(150, 36, .09, .4), 1.6), (0, tick_(1800, .004), .8), (.012, zap(.5, 900, .12, 800, 6000), .55), drive=3, r=.14, tone=(32, 36, 21, 9, 2))),
        ('Hammer and arc', lambda i: foley((0, shot('hammer_04.ogg', 0, .7, .3), 1), (0, shot('metal_sheet_03.ogg', 0, .9, .3), .6), (0, pop(210, 58, .045, .25), 1.2), (.0, load('buzz_0.ogg', .7, .08, .22) * env(n(.22), .05), .5), (.004, zap(.25, 2600, .035, 2000, 9000), .6), drive=2.2, r=.08, tone=(22, 32, 27, 15, 4)))],
    'clamp': [
        ('Bolt-lock bite', lambda i: foley((0, shot('metal_interaction2.wav', 0, .8, .3), 1), (.12, c('assaultriflereload1_0.wav', 1.04, .3, .85), 1), (.12, pop(170, 60, .035, .15), 1), (.02, servo(.22, 300, 900), .22), drive=1.5, r=.08, tone=(14, 32, 34, 17, 3))),
        ('Magnet slam', lambda i: foley((0, fm(.14, 90, 240, 1.0, 2, .55, .3), .4), (.1, shot('metal_slam_01.ogg', 0, .9, .4), 1), (.1, pop(160, 48, .05, .2), 1.1), (.18, shot('metal_steps_10.wav', 0, 1.2, .14), .4), drive=1.7, r=.12, tone=(20, 38, 28, 12, 2))),
        ('Hydraulic grip', lambda i: foley((0, steam(2, .8, .3), .6), (0, servo(.3, 220, 640), .35), (.2, shot('Rack.mp3', 0, .8, .25), .9), (.2, pop(180, 62, .03, .14), .9), drive=1.5, r=.08, tone=(12, 32, 34, 18, 4)))],
    'armed': [
        ('Lock, then a rising charge', lambda i: done(sat(mix((0, c('assaultriflereload1_0.wav', 1.04, .3, .9), .9), (.1, rise(.6, 180, 620, 1.8, 9, 1.2), .5), (.1, zap(.6, 300, .5), .2), (.68, shot('metal_steps_25.wav', 0, 1, .2), .6), (.68, pop(200, 60, .05, .2), 1.1)), 1.8), 1.2, .1, (18, 32, 36, 12, 2))),
        ('Two hard knocks', lambda i: foley((0, clank('metal_hit_01.ogg', .75, 620, .06, 220, 0, .22), 1), (.17, clank('metal_hit_01.ogg', .95, 830, .08, 260, 1, .3), 1), (.17, pop(170, 50, .06, .25), 1.2), (.17, fm(.4, 415, 415, 1.0, 1.1, 1, .12), .35), drive=1.8, r=.12, tone=(16, 30, 36, 15, 3))),
        ('Core wakes up', lambda i: done(sat(mix((0, load('powerup.wav', 1.6, .1, .8), .8), (0, shot('slam_02.ogg', 0, .9, .3), .7), (0, pop(140, 48, .06, .25), 1), (.3, load('buzz_0.ogg', .5, .08, .4) * env(n(.4), .14), .25)), 1.7), 1.2, .15, (22, 32, 34, 10, 2)))],
    'fuse': [
        ('Dull clock', lambda i: foley((0, clank('metal_hit_02.ogg', .8, 540, .03, 260, 0, .12), 1), (0, fm(.12, 494, 494, 1.0, 1, 1, .035), .8), (0, pop(180, 90, .02, .08), .5), drive=1.4, r=.04, tone=(5, 28, 52, 13, 2))),
        ('Relay and pulse', lambda i: foley((0, shot('sfx100v2_switch_02.ogg', 0, .8, .1), .8), (.008, fm(.14, 587, 580, 1.5, 1.4, 1, .04), .9), (0, pop(220, 110, .015, .06), .4), drive=1.5, r=.04, tone=(3, 20, 56, 18, 3))),
        ('Deep heartbeat', lambda i: foley((0, pop(130, 58, .05, .18), 1.2), (0, fm(.18, 330, 326, 1.0, 1.6, 1, .05), .8), (0, shot('lightclunk2.wav', 0, .8, .12), .5), drive=1.7, r=.05, tone=(18, 38, 34, 8, 2)))],
    'defused': [
        ('Winds down and unlatches', lambda i: done(sat(mix((0, fall(.55, 620, 90), .55), (0, zap(.3, 700, .08), .3), (.38, shot('Rack.mp3', 0, .9, .3), .8), (.38, pop(170, 60, .035, .16), .9)), 1.6), 1.1, .1, (14, 32, 37, 14, 3))),
        ('Power cut', lambda i: done(sat(mix((0, load('powerdown.wav', 1.7, 0, .8), .9), (0, shot('switch off.wav', 0, .9, .15), .8), (0, pop(150, 48, .05, .25), 1), (.1, steam(1, .9, .4), .25)), 1.6), 1.1, .15, (20, 32, 34, 11, 3))),
        ('Pressure let out', lambda i: foley((0, c('gunreload1.wav', .17, .2, .8), 1), (.06, steam(3, .8, .6), .7), (.06, fall(.4, 380, 80), .35), (.45, shot('metal_steps_10.wav', 0, .9, .2), .5), drive=1.5, r=.12, tone=(12, 32, 35, 17, 4)))],
    'drone': [
        ('Heavy turbine', lambda i: loopify(balance(mix((0, load('spaceEngineLow_000.ogg', .9, .3, 2.6), 1), (0, bp(st(sg.sawtooth(2 * np.pi * 84 * np.arange(n(2.6)) / SR)) * (1 + .3 * np.sin(2 * np.pi * 5 * np.arange(n(2.6)) / SR))[:, None], 120, 1500), .35), (0, bp(noise(2.6), 700, 3200), .14)), (14, 40, 34, 10, 2)), 2.2)),
        ('Turning core', lambda i: loopify(balance(mix((0, load('engineCircular_000.ogg', .8, .3, 2.6), 1), (0, st(np.sin(2 * np.pi * 165 * np.arange(n(2.6)) / SR + 1.6 * np.sin(2 * np.pi * 82.5 * np.arange(n(2.6)) / SR))), .3), (0, zap(2.6, 25, 90, 900, 4000), .12)), (14, 40, 34, 10, 2)), 2.2)),
        ('Machine room', lambda i: loopify(balance(mix((0, load('sfx100v2_loop_machine_01.ogg', .9, .3, 2.6), 1), (0, load('loop_machine_02.ogg', .7, .2, 2.6), .45), (0, bp(noise(2.6), 900, 2600) * (1 + .5 * np.sin(2 * np.pi * 8 * np.arange(n(2.6)) / SR))[:, None], .12)), (14, 40, 34, 10, 2)), 2.2))],
    'cutter': [
        ('Plasma torch', lambda i: loopify(balance(mix((0, load('buzz_0.ogg', .55, .08, .95), .5), (0, bp(noise(1.7), 600, 4200) * (1 + .4 * np.sin(2 * np.pi * 47 * np.arange(n(1.7)) / SR))[:, None], .6), (0, zap(1.7, 600, 90, 1500, 7000), .5), (0, load('spaceEngineLow_000.ogg', 1.4, .5, 1.7), .6)), (7, 26, 37, 24, 6)), 1.3)),
        ('Saw through steel', lambda i: loopify(balance(mix((0, grind(1, .8, 1.7), .8), (0, grind(4, .65, 1.7), .5), (0, bp(st(sg.sawtooth(2 * np.pi * 190 * np.arange(n(1.7)) / SR)), 200, 3000), .3), (0, zap(1.7, 250, 90, 1800, 7000), .35)), (7, 26, 37, 24, 6)), 1.3)),
        ('Electric arc', lambda i: loopify(balance(mix((0, zap(1.7, 1400, 90, 1000, 5500), .8), (0, bp(st(sg.sawtooth(2 * np.pi * 100 * np.arange(n(1.7)) / SR)), 90, 2400), .5), (0, load('shieldloop.wav', 1, 0, .98), .3), (0, bp(noise(1.7), 300, 1400), .25)), (7, 26, 37, 24, 6)), 1.3))],
    'gatecut': [
        ('Shield bursts', lambda i: done(sat(mix((0, shot('metal_slam_01.ogg', 0, .7, .6), .9), (0, torn(), .7), (0, pop(160, 34, .14, .6), 1.5), (0, fall(.7, 900, 60, 5, 1.41), .5), (.02, zap(.9, 900, .22), .5)), 2.6), 1.2, .25, (30, 34, 24, 10, 2))),
        ('Locks fall one by one', lambda i: done(sat(mix(*[(.13 * k, shot(('Rack.mp3', 'sfx100v2_door_05.ogg', 'metal_slam_01.ogg')[k], 0, .8, .4), .7 + .15 * k) for k in range(3)], (.26, pop(150, 36, .12, .5), 1.5), (.26, fall(.7, 500, 50, 3), .5), (.3, zap(.6, 500, .16), .35)), 2.1), 1.2, .25, (26, 34, 26, 12, 2))),
        ('Power collapses', lambda i: done(sat(mix((0, load('powerdown.wav', 1.1, 0, 1.2), .8), (0, shot('slam_02.ogg', 0, .55, .5), 1), (0, pop(130, 30, .18, .7), 1.4), (.05, steam(1, .6, .8), .3)), 2.2), 1.2, .3, (30, 36, 24, 8, 2)))],
    'shard': [
        ('Soaked up', lambda i: foley((0, fm(.16, 300, 760, 1.5, 1.6, .55, .08), .9), (0, zap(.14, 900, .04), .35), (0, pop(180, 90, .02, .08), .5), drive=1.4, r=.06, tone=(4, 26, 50, 17, 3))),
        ('Metal chip', lambda i: foley((0, clank('metal_hit_01.ogg', 1.05, 1180, .04, 420, i, .16), .9), (.03, fm(.14, 440, 660, 1.0, 1.2, .55, .06), .5), drive=1.4, r=.06, tone=(3, 22, 46, 24, 5))),
        ('Low gulp', lambda i: foley((0, fm(.2, 130, 330, 1.0, 2.2, .55, .1), 1), (0, shot('lightclunk2.wav', 0, 1, .1), .4), (.02, zap(.12, 400, .05, 1000, 5000), .25), drive=1.6, r=.06, tone=(12, 42, 36, 8, 2)))],
    'evolve': [
        ('Suit powers up', lambda i: done(sat(mix((0, load('powerup.wav', 1.35, .1, 1.0), .7), (0, servo(.5, 240, 1100), .3), (.42, shot('assaultriflereload1_0.wav', 0, .9, .3), .5), (.42, pop(170, 50, .07, .3), 1.3), (.42, chord((50, 57, 62), .8, .25), .4)), 1.8), 1.2, .25, (22, 32, 34, 10, 2))),
        ('Steel chord', lambda i: done(sat(mix((0, rise(.35, 110, 330, 2), .4), (.3, chord((45, 52, 57, 64), 1.3, .42, .02), .8), (.3, shot('gong_01.ogg', 0, .6, .9), .35), (.3, pop(150, 45, .09, .35), 1.3)), 1.7), 1.15, .35, (22, 34, 34, 8, 2))),
        ('Plates lock in place', lambda i: done(sat(mix(*[(.1 * k, clank('metal_hit_01.ogg', .75 + .1 * k, 620 + 160 * k, .05, 220, 0, .2), .7) for k in range(3)], (.3, shot('metal_slam_01.ogg', 0, 1, .4), .7), (.3, pop(160, 46, .08, .3), 1.3), (.3, zap(.5, 500, .14), .3)), 1.9), 1.2, .2, (20, 32, 31, 14, 3)))],
    'sentient': [
        ('It wakes', lambda i: done(sat(mix((0, back(verb(chord((38, 45, 50), 1.0, .5), 1.6, .6), .9), .6), (.85, pop(110, 40, .2, .9), .8), (.85, bowed((38, 45, 51), 1.6, 1500), .7), (.85, shot('gong_02.ogg', 0, .5, 1.4), .45)), 1.8), 1.15, .5, (30, 38, 24, 7, 1))),
        ('Machine choir', lambda i: done(sat(mix((0, bowed((45, 51, 57), 1.9, 2000), .9), (0, pop(110, 42, .16, .7), .8), (.0, fm(1.8, 55, 58, 1.5, 3, 1, 1.0), .5), (0, zap(1.6, 120, .8), .15)), 1.7), 1.1, .6, (24, 38, 28, 8, 2))),
        ('Core at full power', lambda i: done(sat(mix((0, load('overloading.wav', .7, 3.4, 1.0) * np.linspace(0, 1, n(1.0))[:, None] ** 1.5, .5), (.9, shot('cannon_02.ogg', 0, .6, 1.2), .8), (.9, pop(120, 30, .22, .9), 1.5), (.9, chord((38, 45, 50, 53), 1.4, .5), .5)), 2.2), 1.2, .5, (32, 36, 23, 7, 2)))],
    'shutdown': [
        ('Drains away', lambda i: done(sat(mix((0, fall(.95, 420, 42, 2.4), .8), (0, load('powerdown.wav', 1.4, .1, 1.0), .5), (.7, shot('metal_steps_10.wav', 0, .7, .25), .6), (.7, pop(120, 44, .05, .2), .8)), 1.6), 1.1, .2, (22, 38, 30, 8, 2))),
        ('Breaker trips', lambda i: done(sat(mix((0, shot('switch off.wav', 0, .7, .2), 1), (0, pop(160, 50, .05, .2), 1), (.03, zap(.35, 700, .09), .4), (.05, fall(.6, 260, 40, 1.6), .6), (.5, servo(.3, 500, 160), .25)), 1.6), 1.1, .15, (20, 34, 32, 12, 2))),
        ('Joints go slack', lambda i: done(sat(mix((0, servo(.6, 900, 140), .5), (0, steam(2, .7, .5), .4), (.42, shot('metal_steps_25.wav', 0, .75, .25), .8), (.55, shot('slam_02.ogg', 0, .9, .3), .7), (.55, pop(110, 40, .06, .25), .9)), 1.6), 1.1, .15, (22, 36, 28, 12, 2)))],
}
# The Ember locks itself: the heat drum slams shut, a low falling warning, then a lot of steam.
def overheat(): return done(sat(mix((0, shot('slam_04.ogg', 0, .9, .3), 1), (0, pop(150, 48, .06, .25), 1.2), (0, crackle(.5, 900, .12, 1500, 8000), .4), *[(.09 + .17 * k, fm(.15, f, f * .94, 1, 1.2, 1, .07), .5) for k, f in enumerate((520, 390))], (.12, fade(load('steam hisses - Marker #4.wav', .72, 0, 1.75), .05, .9), 1), (2.02, shot('sfx100v2_door_05.ogg', 0, 1.0, .22), .7)), 1.6), 1.2, .08, (9, 31, 37, 19, 4))
def foley_raw(name, r): return decay(shot(name, 0, r, .22), .06)
PICK = {}                                                      # e.g. {'hit': 1} puts B in the game
def make(name, i=0): return CHOSEN[name](i) if name in CHOSEN else ALTS[name][PICK.get(name, 0)][1](i)
TAKES = dict(shotgun=3, rebound=3, longbow=3, lancer=3, hit=3, hurt=3, ricochet=2, boost=1, ember=3, gemini=3, fisthit=2, shard=2)

# name: (maker(i), how many variations, stereo?, mp3 quality 0 best .. 1 smallest)
S = {k: (f, 2 if k == 'judgebig' else 3, True, .35) for k, f in GUNS.items()}
S |= {k: (f, c, False, .55) for k, (f, c) in FAR.items()}
one = lambda f: (lambda i: f())
S |= {'explode': (explode, 3, True, .4), 'lance': (lance, 2, True, .45), 'farboom': (farboom, 2, False, .6),
      'step': (step, 8, False, .5), 'impact': (impact, 5, False, .5), 'whiz': (whiz, 4, False, .5), 'whir': (one(whir), 1, False, .4), 'hum': (one(hum), 1, False, .4),}
S |= {k: (one(f), 1, False, .5) for k, f in dict(pad=pad, land=land, shield=shield, heart=heart, melee=melee, swap=swap, bolt=boltsnd,
      shell=shell, reload=reload_, empty=empty, overheat=overheat, kill=kill, streak=streak, ring=ring).items()}

WIDE = {'intro', 'shotgun', 'rebound', 'longbow', 'lancer', 'frag', 'fraghead', 'hurt', 'orbital', 'boost', 'ember', 'gemini', 'fisthit', 'gatecut', 'evolve', 'sentient'}     # stereo
S |= {k: ((lambda i, k=k: make(k, i)), TAKES.get(k, 1), k in WIDE, .55 if k == 'intro' else .35 if k in WIDE else .4) for k in (*CHOSEN, *ALTS)}
for k, L in ALTS.items():                                      # every idea, for the board: 'hit~0', 'hit~1' ...
    for a, (_, f) in enumerate(L): S[f'{k}~{a}'] = (f, min(2, TAKES.get(k, 1)), k in WIDE, .5)

def render(job):
    global rng
    k, i = job; rng = np.random.default_rng([3000, zlib.crc32(k.split('~')[0].encode()), i])     # the same sound every build
    f, _, stereo, q = S[k]; x = f(i)
    if not stereo: x = limit(np.repeat(x.mean(1, keepdims=True), 2, 1))
    y = x if stereo else x[:, :1]
    for _ in range(3):                                                              # MP3 can overshoot: turn down until what players hear doesn't
        b = io.BytesIO(); sf.write(b, y, SR, format='MP3', subtype='MPEG_LAYER_III', compression_level=q, bitrate_mode='VARIABLE')
        d, _ = sf.read(io.BytesIO(b.getvalue()), always_2d=True); pk = float(np.abs(d).max())
        if pk <= .97: break
        x, y = x * .95 / pk, y * .95 / pk
    return k, i, b.getvalue(), round(max(-60., float(loud(x))), 1), pk, len(x) / SR, [int(100 * v) for v in bands(x)], x

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--fetch', action='store_true'); ap.add_argument('--wav'); a = ap.parse_args()
    if a.fetch: fetch(); raise SystemExit
    jobs = [(k, i) for k, (f, c, *_) in S.items() for i in range(c)]; data = {}; lv = {}
    with ProcessPoolExecutor() as ex:
        for k, i, mp3, L, pk, sec, bd, x in ex.map(render, jobs):
            data.setdefault(k, []).append(base64.b64encode(mp3).decode()); lv.setdefault(k, []).append(L)
            print(f'{k + str(i):12s} {sec:5.2f}s {len(mp3) // 1024:4d} KB  loud {L:6.1f}  peak {pk:.2f}  sub/low/mid/high/air {bd}  crest {20 * np.log10(np.abs(x).max() + 1e-9) - L:.0f}' + ('   <-- CLIPS' if pk > 1 else ''))
            if a.wav: os.makedirs(a.wav, exist_ok=True); sf.write(f'{a.wav}/{k}{i}.wav', x, SR)
    game = lambda d: {k: v for k, v in d.items() if '~' not in k}; alts = lambda d: {k: v for k, v in d.items() if '~' in k}
    open(os.path.join(ROOT, 'src/00_sfx.js'), 'w').write(
        '// Sound effects, built by tools/sfx_design.py from CC0 recordings (The Free Firearm Sound Library and others on opengameart.org) and\n'
        '// designed layers. Base64 MP3. SFX_LOUD: measured loudness of each one in dB, so the MIX table can set how loud it plays.\n'
        'const SFX_LOUD = ' + json.dumps(game(lv)) + ';\nconst SFX_DATA = ' + json.dumps(game(data)) + ';\n')
    open(os.path.join(ROOT, 'tools/sfx_alts.js'), 'w').write('// The ideas to choose from on the sound board (built by sfx_design.py; not in the game).\nconst ALT_NAMES = '
        + json.dumps({k: [a for a, _ in L] for k, L in ALTS.items()}) + ', ALT_PICK = ' + json.dumps(PICK) + ', ALT_LOUD = ' + json.dumps(alts(lv)) + ', ALT_DATA = ' + json.dumps(alts(data)) + ';\n')
    for nm, d in (('game', game(data)), ('board', alts(data))): print('total', nm, round(sum(len(v) for vs in d.values() for v in vs) / 1024), 'KB base64')
