"""The maps' background sounds: seamless loops out of field recordings, into amb/<map>.bin (fetched when that map is played) and their list, src/assets/00_amb.js.
    .venv/bin/python tools/sound/ambience.py            (needs numpy, scipy, soundfile)
Sources: tools/sound/amb-src/ (git-ignored). Eliot's Splice recordings may be used inside the game but never handed on as files, so only the finished loops are in the repo.
A loop has TAIL seconds of its own start after its end: MP3 adds a little silence in front, so the game goes round inside the file, never at its edges."""
import hashlib, io, json, os, re
from concurrent.futures import ProcessPoolExecutor
from math import gcd
import numpy as np, soundfile as sf
from scipy.signal import butter, resample_poly, sosfiltfilt
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SRC = os.path.join(ROOT, 'tools/sound/amb-src')
SR, TAIL, LEVEL, QUALITY = 44100, 1, -26, .2   # QUALITY: 0 best .. 1 smallest
# name: file, seconds, high-pass, low-pass, bass turned down by (dB, below 150 Hz), calm = look for the evenest stretch and take out this much of its slow swells / 0 = keep its rhythm
LOOPS = {   # just a file: a finished loop, exactly as Eliot picked it on the listening page (the scripts that made it: amb-src/made-with/)
  'eden': 'eden_a', 'undercity': 'undercity_a', 'skydock': 'skydock_b', 'spire': 'spire_a', 'tether': 'tether_f', 'dreadnought': 'dreadnought_d', 'zenithCore': 'zenithcore_b', 'zenithHab': 'zenithhab_b', 'astCave': 'astcave_b',
  'foundryIn': ('AbandonedFactory_BW.11621.wav', 40, 60, 16000, 0, .5),
  'foundryCradle': ('FactoryMechanical_S011SSFX..wav', 48, 60, 16000, 0, 0),
  'foundryYard': ('ESM_SPG_fx_ambience_loop_hatchery_factory_drone_hum_01.wav', 21, 40, 16000, 10, 1),
}
filt = lambda x, f, kind, n=2: sosfiltfilt(butter(n, f, kind, fs=SR, output='sos'), x, axis=0)
rms = lambda x: float(np.sqrt((x ** 2).mean()))
def level(x, s): n = int(SR * s); k = len(x) // n; return np.sqrt((x[:k * n].reshape(k, n, -1) ** 2).mean((1, 2)))   # one value per s seconds
def load(f):
    x, sr = sf.read(os.path.join(SRC, f), always_2d=True)
    if x.shape[1] >= 6: x = np.stack([x[:, 0] + .7 * x[:, 4] + .5 * x[:, 2], x[:, 1] + .7 * x[:, 5] + .5 * x[:, 2]], 1)   # 5.1 (L R C LFE Ls Rs) to stereo
    x = x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, 1); g = gcd(SR, sr); return resample_poly(x, SR // g, sr // g, axis=0) if sr != SR else x
def make(k):
    if isinstance(LOOPS[k], str): o, sr = sf.read(os.path.join(SRC, 'loops', LOOPS[k] + '.wav'), always_2d=True); assert sr == SR; return pack(k, o)
    f, secs, hp, lp, bass, calm = LOOPS[k]; x = filt(filt(load(f), hp, 'high', 4), lp, 'low')
    if bass: x = x - (1 - 10 ** (-bass / 20)) * filt(x, 150, 'low', 1)
    xf = 5 if calm else 3; e = level(x, .02); per = 50; w = xf * per; best = None
    if calm:
        d = 20 * np.log10(level(x, .25) + 1e-9); n = (secs + xf) * 4; cost = lambda i: d[i:i + n].max() - np.median(d[i:i + n]) + 2 * np.abs(np.diff(d[i:i + n])).max() + .5 * d[i:i + n].std()
        a = min(range(0, max(1, len(d) - n + 1)), key=cost) * SR // 4; N = secs * SR; m = x[a:a + N + xf * SR].copy(); s = level(m, .25); t = (np.arange(len(s)) + .5) * .25
        sm = np.convolve(np.pad(s, 8, 'edge'), np.ones(w := 17 if calm < 1 else 5) / w, 'valid')[(17 - w) // 2:][:len(s)]; m *= np.interp(np.arange(len(m)) / SR, t, (np.median(sm) / np.maximum(sm, 1e-7)) ** calm)[:, None]
    else:                                                          # where start and end beat together
        for a in range(25, len(e) - w - (secs - 4) * per, 25):
            for n in range((secs - 4) * per, min(secs * per, len(e) - w - a)):
                p, q = e[a:a + w], e[a + n:a + n + w]; c = np.abs(p - q).mean() / (p.mean() + q.mean())
                if best is None or c < best[0]: best = (c, a, n)
        _, a, n = best; h = SR // per; N = n * h; m = x[a * h:a * h + N + xf * SR]
    n = xf * SR; t = np.linspace(0, np.pi / 2, n)[:, None]; assert len(m) >= N + n, f'{k}: recording too short'
    o = m[:N].copy(); o[:n] = m[:n] * np.sin(t) + m[N:N + n] * np.cos(t)                 # the end runs over into the start
    return pack(k, o)
def pack(k, o):
    """Only the level changes here. Never save on quality: at a low MP3 quality everything above 8 kHz was gone and the forest with it (Eliot: "sound like crap")."""
    N = len(o); v = 10 ** (LEVEL / 20) / max(rms(filt(o, 120, 'high', 1)), rms(o) * .63); o = o * min(v, .95 / np.abs(o).max()); b = io.BytesIO()   # as loud as each other to the ear: deep bass counts less (4 dB at most)
    sf.write(b, np.vstack([o, o[:TAIL * SR]]), SR, format='MP3', subtype='MPEG_LAYER_III', compression_level=QUALITY, bitrate_mode='VARIABLE')
    d = 20 * np.log10(level(o, .25)); return k, N / SR, b.getvalue(), f'{k:14} {N / SR:6.2f} s  {len(b.getvalue()) // 1024:4} KB  {len(b.getvalue()) * 8 / 1000 / (N / SR + TAIL):.0f} kbit/s  peak {np.abs(o).max():.2f}  all in {20 * np.log10(rms(o)):.1f} dB, swells {np.percentile(d, 95) - np.percentile(d, 5):.1f} dB'
if __name__ == '__main__':
    done = {}
    with ProcessPoolExecutor(4) as ex:
        for k, s, mp3, say in ex.map(make, LOOPS): done[k] = [round(s, 6), mp3]; print(say)
    js = open(os.path.join(ROOT, 'src/game/03b_ambience.js')).read(); out = {}; os.makedirs(os.path.join(ROOT, 'amb'), exist_ok=True)
    for m, z in [(m, [m]) for m in re.findall(r"whole\('(\w+)'\)", js)] + [(m, re.findall(r"'(\w+)'", z)) for m, z in re.findall(r"(\w+): \{ zones: \[('[^\]]*)\]", js)]:   # AMB_MAPS: which sounds a map has
        b = b''.join(done[k][1] for k in z); at = 0; open(os.path.join(ROOT, 'amb', m + '.bin'), 'wb').write(b); out[m] = [hashlib.sha1(b).hexdigest()[:8], {}]
        for k in z: out[m][1][k] = [done[k][0], at, len(done[k][1])]; at += len(done[k][1])
        print(f'amb/{m}.bin {len(b) // 1024} KB: {", ".join(z)}')
    open(os.path.join(ROOT, 'src/assets/00_amb.js'), 'w').write('// The maps\' background sounds, built by tools/sound/ambience.py (don\'t edit). map: [version of amb/<map>.bin, { name: [seconds it takes to go round, where its MP3 starts, its length] }].\nconst AMB_DATA = ' + json.dumps(out) + ';\n')
