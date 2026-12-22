# Builds NEON FRONT's sound effects by layering CC0 Kenney samples with synthesized punch and room tails.
import subprocess, numpy as np, glob, os, json, base64
SR = 44100
rng = np.random.default_rng(3000)
FILES = {os.path.basename(l.strip()): l.strip() for l in open('/tmp/allsfx.txt')}
def load(name, rate=1.0, start=0.0, dur=None):
    x = np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',FILES[name],'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout, dtype=np.float32).astype(np.float64)
    if rate != 1.0:  # pitch/speed change by resampling
        idx = np.arange(0, len(x) - 1, rate); x = np.interp(idx, np.arange(len(x)), x)
    s = int(start * SR); x = x[s:]
    if dur: x = x[:int(dur * SR)]
    return x / (np.abs(x).max() + 1e-9)
def n(sec): return int(sec * SR)
def env(length, tau): return np.exp(-np.arange(length) / (tau * SR))
def fade(x, a=0.002, r=0.03):
    x = x.copy(); A, R = n(a), min(n(r), len(x))
    if A: x[:A] *= np.linspace(0, 1, A)
    x[len(x)-R:] *= np.linspace(1, 0, R); return x
def lp(x, cut):
    a = 1 - np.exp(-2*np.pi*cut/SR); y = np.zeros_like(x); acc = 0.0
    for i, v in enumerate(x): acc += a*(v-acc); y[i] = acc
    return y
def hp(x, cut): return x - lp(x, cut)
def sweep(length, f0, f1, curve=2.0):
    t = np.arange(length)/max(length-1, 1); f = f1 + (f0-f1)*(1-t)**curve
    return np.sin(np.cumsum(2*np.pi*f/SR))
def noise(length): return rng.uniform(-1, 1, length)
def place(*layers):
    total = max(int(at*SR) + len(x) for at, x, g in layers); out = np.zeros(total)
    for at, x, g in layers: s = int(at*SR); out[s:s+len(x)] += x*g
    return out
def reverb(x, size=1.0, mix=0.25):
    out = np.concatenate([x, np.zeros(n(0.9*size))]); wet = np.zeros_like(out)
    for d, gdec in [(0.029, .55), (0.037, .5), (0.041, .45), (0.047, .42), (0.071, .35), (0.113, .25)]:
        dd = n(d*size); y = np.zeros_like(out); y[:len(x)] = x
        for k in range(1, 9):
            s = dd*k
            if s >= len(out): break
            y[s:] += (gdec**k) * np.concatenate([x, np.zeros(len(out)-len(x))])[:len(out)-s]
        wet += y
    wet = lp(hp(wet, 250), 5000); wet /= (np.abs(wet).max() + 1e-9)
    res = out*(1-mix) + wet*mix*np.abs(x).max()
    tail = np.where(np.abs(res) > 1e-3)[0]; return res[:tail[-1]+1] if len(tail) else res
def sat(x, drive=1.5): return np.tanh(x*drive)/np.tanh(drive)
def sub(length, f0, f1, tau): return sweep(length, f0, f1)*env(length, tau)
def crack(length, cut, tau): return hp(noise(length), cut)*env(length, tau)

S = {}
# Player pulse rifle: bright energy zap + punchy low thump + crack + platform slap-back.
for i, (smp, pr) in enumerate([('laser_small_001.ogg', 0.82), ('laser_small_002.ogg', 0.9), ('laser_small_001.ogg', 0.76)]):
    zap = fade(load(smp, pr, 0, 0.2), r=0.08)
    body = fade(load('blaster_repeater.ogg', 1.08 + 0.04*i, 0, 0.3), r=0.1)
    x = place((0, zap, 0.55), (0, body, 0.9), (0, sub(n(0.16), 140, 48, 0.045), 0.9), (0, crack(n(0.06), 2500, 0.008), 0.6))
    S[f'rifle{i}'] = fade(reverb(sat(x, 1.8), 0.8, 0.22), r=0.12)
# Scatter gun: heavy blast, laser bite and a long tail.
for i, pr in enumerate([0.68, 0.72, 0.64]):
    las = fade(load('laser_large_001.ogg', pr, 0, 0.42), r=0.2)
    boom = fade(load('explosion_crunch_000.ogg', 1.15, 0, 0.45), r=0.25)
    x = place((0, las, 0.6), (0, boom, 0.9), (0, sub(n(0.3), 110, 38, 0.09), 1.2), (0, crack(n(0.08), 1800, 0.012), 0.8))
    S[f'shotgun{i}'] = fade(reverb(sat(x, 2.2), 1.2, 0.3), r=0.2)
# Android carbine: different color so you can tell enemy fire apart.
for i, pr in enumerate([1.0, 1.08, 0.94]):
    zap = fade(load('laser_retro_004.ogg', pr, 0, 0.2), r=0.08)
    body = fade(load('blaster_repeater.ogg', 1.3, 0, 0.25), r=0.1)
    x = place((0, zap, 0.6), (0, body, 0.7), (0, sub(n(0.12), 160, 60, 0.04), 0.6))
    S[f'botshot{i}'] = fade(reverb(sat(x, 1.6), 0.9, 0.25), r=0.1)
# Hitmarker: short, dry metallic tick. Headshot adds a glassy ping. Kill adds a deeper confirm.
tick = fade(load('tick_002.wav'), r=0.01); metal = fade(hp(load('impact_metal_light_004.ogg', 1.25, 0, 0.07), 2000), r=0.04)
S['hit'] = fade(place((0, tick, 0.9), (0, metal, 0.8)), r=0.02)
S['headhit'] = fade(place((0, tick, 0.8), (0, metal, 0.6), (0.01, fade(load('glass_002.wav', 0.9), r=0.05), 0.7)), r=0.03)
S['kill'] = fade(place((0, tick, 0.9), (0, fade(load('impact_metal_medium_001.ogg', 0.9, 0, 0.14), r=0.06), 0.8), (0.03, fade(load('glass_005.wav', 0.8), r=0.06), 0.6)), r=0.04)
# Explosion: crunchy top end over a deep sub boom.
for i, (e, pr) in enumerate([('explosion_crunch_001.ogg', 0.85), ('explosion_crunch_002.ogg', 0.8)]):
    x = place((0, fade(load(e, pr), r=0.4), 0.85), (0, fade(load('low_frequency_explosion_001.ogg', 1.0)), 1.0), (0, sub(n(0.6), 80, 28, 0.25), 0.9), (0, crack(n(0.1), 1200, 0.02), 0.6))
    S[f'explode{i}'] = fade(reverb(sat(x, 1.8), 1.6, 0.3), r=0.4)
# Reload: mag out, servo whine, mag in, charge click.
S['reload'] = fade(place((0.02, hp(fade(load('impact_plate_light_002.ogg', 1.2, 0, 0.12)), 800), 0.6),
                         (0.18, fade(load('force_field_002.ogg', 1.6, 0.15, 0.3), 0.05, 0.1), 0.25),
                         (0.62, fade(load('impact_metal_medium_002.ogg', 1.1, 0, 0.12)), 0.8),
                         (0.82, fade(load('click_005.wav')), 0.9), (0.84, fade(load('impact_metal_light_001.ogg', 1.4, 0, 0.08)), 0.4)), r=0.05)
S['swap'] = fade(place((0, fade(load('impact_metal_medium_004.ogg', 1.2, 0, 0.1)), 0.7), (0.12, fade(load('click_005.wav')), 0.8), (0.05, fade(load('force_field_001.ogg', 2.0, 0.1, 0.15), 0.03, 0.08), 0.2)), r=0.03)
S['empty'] = fade(place((0, fade(load('click_003.wav')), 0.9), (0.005, fade(load('tick_001.wav')), 0.4)), r=0.01)
for i in range(5):
    st = fade(load(f'footstep_concrete_00{i}.ogg', 0.85))
    S[f'step{i}'] = fade(place((0, st, 0.9), (0, lp(fade(load('impact_metal_medium_002.ogg', 1.6 + 0.1*i, 0, 0.05)), 2500), 0.25)), r=0.02)
S['land'] = fade(place((0, fade(load('footstep_concrete_000.ogg', 0.7)), 0.9), (0, lp(fade(load('impact_metal_medium_001.ogg', 0.8, 0, 0.12)), 1800), 0.6), (0, sub(n(0.12), 90, 45, 0.04), 0.6)), r=0.03)
thr = load('thruster_fire_001.ogg', 1.0, 1.15, 0.6)
S['boost'] = fade(place((0, fade(thr, 0.01, 0.35), 0.8), (0, sub(n(0.3), 70, 140, 0.15), 0.6)), r=0.2)
S['pad'] = fade(place((0, fade(load('force_field_000.ogg', 1.3, 0.12, 0.6), 0.01, 0.3), 0.7), (0, fade(load('thruster_fire_003.ogg', 1.0, 1.15, 0.5), 0.01, 0.3), 0.6), (0, sub(n(0.4), 60, 220, 0.2), 0.5)), r=0.2)
S['hurt'] = fade(place((0, fade(load('impact_punch_medium_001.ogg', 0.9)), 1.0), (0, sub(n(0.15), 120, 50, 0.05), 0.5)), r=0.05)
sw = lp(hp(noise(n(0.25)), 700), 4000) * np.sin(np.pi*np.minimum(1, np.arange(n(0.25))/n(0.12))) * env(n(0.25), 0.1)
S['melee'] = fade(place((0, sw, 0.5), (0.09, fade(load('impact_punch_heavy_002.ogg', 1.0, 0.015)), 1.0)), r=0.08)
S['throw'] = fade(place((0, lp(noise(n(0.28)), 2200) * np.sin(np.pi*np.arange(n(0.28))/n(0.28)), 0.6), (0, fade(load('click_005.wav')), 0.7)), r=0.05)
S['beep'] = fade(load('select_002.wav', 0.9), r=0.01)
S['streak'] = fade(place((0, fade(load('confirmation_002.wav')), 0.9), (0.05, fade(load('maximize_002.wav')), 0.5)), r=0.1)
S['orbital'] = fade(place((0, fade(load('force_field_003.ogg', 0.6), 0.2, 0.5), 0.6), (0, sub(n(1.8), 40, 180, 1.2), 0.4), (0.2, fade(load('force_field_004.ogg', 0.45), 0.3, 0.6), 0.5)), r=0.3)

# Reload foley, timed to the first-person reload animations.
S['magout'] = fade(place((0, fade(load('switch_003.wav', 0.8)), 0.7), (0.01, hp(fade(load('impact_plate_light_002.ogg', 1.3, 0, 0.1)), 900), 0.6), (0.04, fade(load('force_field_002.ogg', 2.2, 0.15, 0.18), 0.02, 0.08), 0.18)), r=0.04)
S['magin'] = fade(place((0, fade(load('impact_metal_medium_002.ogg', 1.15, 0, 0.12)), 0.9), (0.012, fade(load('click_005.wav', 0.9)), 1.0), (0.02, fade(load('switch_006.wav', 1.1)), 0.5), (0, sub(n(0.08), 160, 70, 0.03), 0.5)), r=0.04)
S['magdrop'] = fade(place((0, lp(fade(load('impact_plate_medium_001.ogg', 1.2, 0, 0.18)), 3000), 0.8), (0.11, lp(fade(load('impact_plate_light_003.ogg', 1.35, 0, 0.1)), 2500), 0.4)), r=0.05)
S['bolt'] = fade(place((0, fade(load('switch_004.wav', 0.75)), 0.8), (0.0, hp(fade(load('impact_metal_light_002.ogg', 1.1, 0, 0.08)), 1200), 0.5),
                       (0.11, fade(load('impact_metal_medium_003.ogg', 1.25, 0, 0.12)), 1.0), (0.115, fade(load('click_002.wav')), 0.8),
                       (0.11, fade(load('force_field_001.ogg', 1.7, 0.1, 0.25), 0.01, 0.15), 0.3), (0.11, sub(n(0.09), 180, 60, 0.03), 0.5)), r=0.06)
S['shell'] = fade(place((0, fade(load('impact_metal_light_003.ogg', 1.3, 0, 0.07)), 0.7), (0.01, fade(load('click_004.wav', 0.85)), 0.9), (0.0, fade(load('force_field_000.ogg', 2.4, 0.12, 0.14), 0.01, 0.08), 0.25)), r=0.03)
S['pump'] = fade(place((0, fade(load('impact_metal_heavy_001.ogg', 1.2, 0, 0.12)), 0.8), (0.0, fade(load('switch_002.wav', 0.7)), 0.6),
                       (0.16, fade(load('impact_metal_heavy_003.ogg', 1.05, 0, 0.14)), 1.0), (0.165, fade(load('click_001.wav', 0.8)), 0.7),
                       (0.16, fade(load('force_field_003.ogg', 1.8, 0.1, 0.3), 0.01, 0.2), 0.35), (0.16, sub(n(0.12), 140, 50, 0.04), 0.7)), r=0.08)

# Heartbeat for low health: a soft "lub-dub" of two low thumps.
lub = lp(sub(n(0.16), 75, 42, 0.05), 400); dub = lp(sub(n(0.14), 65, 38, 0.045), 380)
S['heart'] = fade(place((0, lub, 1.0), (0.22, dub, 0.75), (0, lp(fade(load('impact_punch_medium_001.ogg', 0.55, 0, 0.1)), 300), 0.35)), r=0.08)

out = {}
os.makedirs('mp3', exist_ok=True)
for name, x in S.items():
    x = x / (np.abs(x).max() + 1e-9) * 0.95
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    path = f'mp3/{name}.mp3'
    subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(SR),'-ac','1','-i','-','-b:a','96k',path], input=pcm, check=True)
    out[name] = base64.b64encode(open(path,'rb').read()).decode()
total = sum(len(v) for v in out.values())
groups = {}
for k in out:
    base = k.rstrip('0123456789') if k[-1].isdigit() and k[:-1] in ('rifle','shotgun','botshot','explode','step') else k
    groups.setdefault(base, []).append(k)
js = '// Sound effects: CC0 samples from Kenney (kenney.nl) layered and processed for NEON FRONT. Base64 MP3.\nconst SFX_DATA = ' + json.dumps({g: [out[k] for k in ks] for g, ks in groups.items()}) + ';\n'
open('/home/claude/web/src/00_sfx.js','w').write(js)
print(len(S), 'sounds', round(total/1024), 'KB base64;', {g: len(v) for g, v in groups.items()})
