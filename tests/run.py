#!/usr/bin/env python3
"""The test runner: runs what a change can have broken, and nothing else.

    tests/run.py                  everything whose code changed since it last passed
    tests/run.py --list           only show what would run, and why
    tests/run.py foundry          only the tests of that map            tests/run.py weapons slips   only these tests
    tests/run.py --quick          while working: a change to shared code is tried on two maps only, a flat one and one with heights; the rest is left for later
    tests/run.py --all            everything, whatever passed before    --jobs 6   more at once (4 by default)

Every test knows which files it depends on (AREAS below). When it passes, the fingerprint of those files, of the test and of Chrome is kept
in tests/out/passed.json; as long as nothing in it changes, the test is skipped. Comments don't count. In doubt a test depends on too much:
a file nobody has named an area for belongs to all of them. Tests that go through the maps run map by map, so a change to one map's files
tests that map alone.
A test fails on FAIL, a page error, a crash, a wrong number (EXPECT) or when it takes over 5 minutes. Only a crash or a page that didn't load
in time gets a second try, alone; a FAIL never does."""
import argparse, concurrent.futures as cf, glob, hashlib, json, os, plistlib, re, subprocess, sys, threading, time
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = f'{HERE}/out'; MEM = f'{OUT}/passed.json'
VENV = f'{ROOT}/.venv/bin/python'; PY = os.environ.get('PY') or (VENV if os.path.exists(VENV) else sys.executable)
sys.path.insert(0, HERE); os.environ.pop('NF_MAPS', None)
from _maps import MAPS  # noqa: E402
from expect import CHECK, check  # noqa: E402

# ---- what a test does NOT depend on (everything else counts)
SOUND = ['03_audio.js', '00_sfx.js', '03b_ambience.js', '00_amb.js']
SCREEN = ['02_post.js', '02_gi.js', '02_marks.js', '02p_phone.js', '02s_space.js', '01t_surfaces.js']   # only changes what you see
PADS = ['05g_pad.js', '05h_pro2.js', '05t_touch.js']
PLAY = ['06*.js', '07*.js', '05r_reload.js', '05_player.js', '05c_camera.js', 'shell.html']   # bots, rules, menus: can't move a wall
AREAS = {
    'all': [],
    'play': SCREEN + SOUND,                # bots, guns, moves, menus
    'world': SOUND + PADS + PLAY,          # what the maps look like and are made of
    'bots': SCREEN + SOUND + PADS + ['05c_camera.js', '05r_reload.js'],   # whole matches without a player
    'body': SCREEN + SOUND + PADS,         # movement and bullets against the maps, and bots on them
    'solid': SCREEN + SOUND + PADS + ['06*.js', '07*.js', 'shell.html'],   # the same without bots
    'looks': SOUND + PADS + ['06a*.js', '06b*.js', '06h*.js', '06m*.js', '06p*.js', '06y*.js', '07s*.js'],   # maps with soldiers, guns and effects in them
    'sound': SCREEN + PADS,
    'core': ['0[02-9]*.js', '01t*.js', 'shell.html'],   # nooks.mjs: only the maps and moveBody
}
# ---- the tests. maps: 'each' = one run per map; a list = the maps it uses (the first one is where a page starts); gpu: draws a lot, at most 2 at once;
# slots: how many game pages it has open at once; all tests together never have more than --jobs. A page takes about 1 GB: more than 4 and a Mac with 16 GB swaps, which is slower, not faster.
# audiolive listens in real time, so it takes all four: nothing may run beside it.
# draw=False: only counts, so its pages skip the light bake (they start almost twice as fast)
T = {}
def t(name, area='play', maps=('skydock',), gpu=False, draw=True, cmd=None, slots=1, args=()):
    T[name] = dict(area=area, maps=maps, gpu=gpu, draw=draw, cmd=cmd, slots=slots, args=list(args))
t('wallhack', 'bots', maps='group', draw=False, cmd=['bash', 'wallhack.sh'], slots=3)
t('hardpointsim', 'bots', maps='each', draw=False, cmd=[PY, 'hardpointsim.py', '{map}', 'fair'])
t('nooks', 'core', 'each', cmd=['node', 'nooks.mjs', '{map}'])
t('maps', 'body', 'each', draw=False, cmd=[PY, 'maps.py', '{map}'])
t('shapes', 'solid', 'each', draw=False); t('phantom', 'world', 'each', draw=False)
t('coplanar', 'world', 'each', draw=False); t('zfight', 'world', 'each', gpu=True, draw=False); t('holes', 'world', 'each', gpu=True, draw=False)
for n in ('phantom', 'coplanar', 'zfight', 'shaders'): t(n + '_demo', 'body' if n != 'shaders' else 'all', 'each', gpu=n in ('zfight', 'shaders'), draw=n == 'shaders', cmd=[PY, n + '.py', '{map}', '--demo'] + (['--n=90'] if n == 'zfight' else []))   # the machines of Demolition
for n in ('coplanar', 'zfight', 'shaders'): t(n + '_breach', 'body' if n != 'shaders' else 'all', 'each', gpu=n != 'coplanar', draw=n == 'shaders', cmd=[PY, n + '.py', '{map}', '--breach'] + (['--n=90'] if n == 'zfight' else []))   # its drone, gates and cores
for k in ('sing', 'gun'): t('shaders_' + k, 'all', ['skydock', 'foundry'], gpu=True, cmd=[PY, 'shaders.py', '{map}', '--' + k])
t('marks', 'looks', 'each', gpu=True); t('shaders', 'looks', 'each', gpu=True); t('phoneleaves', 'looks', gpu=True)
t('backs', 'world', ['foundry'], gpu=True, draw=False, slots=2); t('slivers', 'world', ['foundry'], gpu=True); t('caps', 'world', ['skydock', 'zenith'], draw=False)
t('mapmodels', 'world', ['skydock', 'spire', 'zenith'], gpu=True, slots=2); t('mapmemory', 'all', MAPS, gpu=True); t('screenlines', 'all', gpu=True)
t('rotation', 'all', MAPS, draw=False); t('modes', 'all', ['skydock', 'spire'], draw=False); t('modemaps', 'body', 'each', draw=False); t('dronemove', 'looks', 'each', draw=False); t('modesim', 'body', 'each', draw=False, cmd=[PY, 'modesim.py', '--workers', '1']); t('teamdraw', 'all', MAPS, draw=False, slots=2); t('ledgeview', 'all', ['skydock', 'dreadnought', 'tether', 'undercity'], slots=2)
t('zenith', 'body', ['zenith'], draw=False, slots=2); t('weapons', 'all', draw=False, slots=2)
t('audio', 'sound', 'each', draw=False, args=['match']); t('audiomix', 'sound', ['skydock', 'spire', 'zenith'], draw=False, slots=2, cmd=[PY, 'audio.py', 'mix'])
t('audiolive', 'sound', draw=False, slots=4); t('audioload', 'sound', ['skydock', 'spire'], draw=False); t('ambience', 'sound', MAPS, draw=False, slots=3); t('sliders', 'all', ['undercity'], draw=False, slots=2); t('opening', 'sound', draw=False, slots=2); t('music', 'sound', draw=False); t('soundboard', 'sound'); t('rhythm', 'all')
t('soldiers', 'all'); t('grips', 'all', draw=False); t('movement', 'all', args=['--quick'])
for n in ('showfps', 'framelimit', 'warntext', 'slips', 'switch', 'transitions', 'plant'): t(n, 'all', MAPS if n in ('warntext', 'switch', 'transitions') else ['skydock'] if n == 'plant' else ['skydock', 'spire', 'zenith', 'asteroid'], slots=2 if n == 'slips' else 1)
for n, k in (('menus', '1,2,3,4,5,6,10'), ('menus_shots', '7,8'), ('menus_rail', '9')): t(n, 'all', ['skydock', 'spire', 'zenith', 'asteroid'], slots=1 if k == '9' else 2, cmd=[PY, 'menus.py', '--only', k])   # one test in three parts, side by side
for n in ('endpad', 'padreach', 'taps', 'pro2', 'spec', 'matchrun', 'respawns', 'teamspread', 'difficulty', 'explosions', 'botorbital', 'grenadecook', 'camerabob', 'lowhealth', 'matchend', 'stance', 'proneshot', 'reloadhold', 'firerate', 'shotsound', 'nametags', 'dangerzone', 'padhints', 'padsettings', 'padlist', 'dropdown', 'introshots', 'minimap'): t(n, draw=False)
t('gestures', maps=['spire'], draw=False); t('hudmenu', 'all', MAPS, draw=False, slots=2)
for n in ('matchrun_spire', 'menushots', 'padmenu', 'introshots_spire', 'tourrate'): t(n, maps=['skydock', 'spire'], draw=False)
t('touch', 'all', cmd=['node', 'touch.mjs'])

FILES = {os.path.basename(f): os.path.relpath(f, HERE) for k in ('py', 'mjs', 'sh') for f in glob.glob(f'{HERE}/[a-z]*/*.{k}') if '/node_modules/' not in f and '/out/' not in f}   # a test's name -> where it is

# ---- fingerprints
_text = {}
def text(f):
    """A file's fingerprint, without its comment lines and empty lines."""
    if f not in _text:
        b = open(f, 'rb').read()
        if f.endswith(('.js', '.mjs')) and len(b) < 1e6: b = b'\n'.join(l for l in b.split(b'\n') if l.strip() and not l.strip().startswith(b'//'))
        _text[f] = hashlib.sha1(b).hexdigest()
    return _text[f]
SRC = sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename) + [f'{ROOT}/src/shell.html']
def own(f):   # the map a file belongs to alone
    m = re.fullmatch(r'0(?:0m|2u)_(\w+)\.js', os.path.basename(f)); return m[1] if m and m[1] in MAPS else None
def inputs(area, maps):
    maps = set(maps) | {'zenith'} & ({'zenith'} if 'asteroid' in maps else set())   # Zenith hangs in Asteroid's sky
    if 'zenith' in maps: maps.add('skydock')
    skip = [f for p in AREAS[area] for f in glob.glob(f'{ROOT}/src/{p}') + glob.glob(f'{ROOT}/src/*/{p}')]
    return [f for f in SRC if (own(f) in maps if own(f) else f not in skip)]
try: CHROME = plistlib.load(open('/Applications/Google Chrome.app/Contents/Info.plist', 'rb'))['CFBundleShortVersionString']
except OSError: CHROME = '?'
SELF = hashlib.sha1(b''.join(open(f'{HERE}/{f}', 'rb').read() for f in ('_harness.py', '_args.py', '_browsers.py', '_maps.py', '_paths.py', 'bots/clips.py'))).hexdigest()

class Job:
    def __init__(s, test, maps, label=None):
        c = T[test]; s.test, s.maps, s.c, s.name = test, list(maps), c, label or test; s.slots, s.gpu = c['slots'], c['gpu']
        m = maps[0] if c['maps'] == 'each' else ''; s.cmd = [FILES.get(a, a).replace('{map}', m) for a in (c['cmd'] or [PY, f'{test}.py'])] + c['args']
        s.env = {**os.environ, 'PY': PY, 'JOBS': str(c['slots']), 'NF_PAGES': str(c['slots'])}
        if c['maps'] in ('each', 'group') and m != 'proving': s.env['NF_MAPS'] = ' '.join(maps)
        if not c['draw']: s.env['NF_NODRAW'] = '1'
        mine = [f'{HERE}/{FILES[f]}' for f in (f'{test}.py', f'{test}.mjs', f'{test}.sh') if f in FILES]
        if test == 'audiomix': mine.append(f'{HERE}/sound/audio.py')
        if test == 'soundboard': mine += [f'{ROOT}/tools/sound/{f}' for f in ('sounds.py', 'sounds.js', 'sounds.html', 'sfx_alts.js')]
        if test == 'wallhack': mine += [f'{HERE}/bots/wallhack_run.py', f'{HERE}/bots/intel.py']
        if test in CHECK: mine.append(f'{HERE}/expect.py')
        if 'proving' in maps: mine.append(f'{HERE}/maps/provemap.js')
        s.files = inputs(c['area'], maps) + mine
        s.key = hashlib.sha1('|'.join([SELF, CHROME, ' '.join(s.cmd[1:]), repr(c), *(os.path.basename(f) + text(f) for f in s.files)]).encode()).hexdigest()

def ownkey(m): return hashlib.sha1(''.join(text(f) for f in SRC if own(f) == m).encode()).hexdigest()

def jobs():
    L = []
    for n, c in T.items():
        if c['maps'] == 'each': L += [Job(n, [m], f'{n} {m}') for m in MAPS + (['proving'] if n == 'maps' else [])]
        elif c['maps'] == 'group': L += [Job(n, [m], f'{n} {m}') for m in MAPS]
        else: L.append(Job(n, c['maps']))
    return L

BAD = re.compile(r'^\s*FAIL|\bFAILED\b|\bFAILURES?\b|PAGE ?ERROR|Traceback|Uncaught|^ERR ', re.M)
CRASH = re.compile(r'TimeoutError|Target (page|closed)|has been closed|ERR_CONNECTION|__ready')
def run(j, chrome=None):
    """(ok, output, seconds, could it be bad luck)"""
    a = time.time(); p = subprocess.Popen(['nice', '-n', '5', *j.cmd], cwd=HERE, env={**j.env, **({'NF_BROWSER': chrome} if chrome else {})}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace', start_new_session=True)
    late = threading.Event(); w = threading.Timer(300, lambda: (late.set(), os.killpg(p.pid, 15))); w.start()
    try: out = p.communicate()[0]
    finally: w.cancel()
    if late.is_set(): out += '\nFAIL: took over 5 minutes'
    wrong = check(j.test, out) if p.returncode == 0 else []; out += ''.join(f'\nFAIL: {w}' for w in wrong)
    ok = p.returncode == 0 and not BAD.search(out)
    if not ok and not BAD.search(out): out += f'\nFAIL: ended with code {p.returncode}'
    return ok, out, time.time() - a, not ok and (late.is_set() or bool(CRASH.search(out))) and not re.search(r'^\s*FAIL(?!: (took|ended))', out, re.M)

def tight():
    """Is the Mac short of memory right now? Then nothing new starts until something has finished."""
    try: return int(subprocess.run(['sysctl', '-n', 'kern.memorystatus_vm_pressure_level'], capture_output=True, text=True).stdout or 1) > 1
    except (OSError, ValueError): return False

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument('what', nargs='*'); ap.add_argument('--all', action='store_true'); ap.add_argument('--own', action='store_true', help='a new Chrome for every test'); ap.add_argument('--quick', action='store_true'); ap.add_argument('--list', action='store_true'); ap.add_argument('--jobs', type=int, default=int(os.environ.get('JOBS', 4))); a = ap.parse_args()
    for w in a.what:
        if w not in T and w not in MAPS: sys.exit(f'{w}: no such test or map')
    os.makedirs(OUT, exist_ok=True); mem = json.load(open(MEM)) if os.path.exists(MEM) else {}
    L = jobs(); names, maps = [w for w in a.what if w in T and w not in MAPS], [w for w in a.what if w in MAPS]
    if names: L = [j for j in L if j.test in names]
    if maps: L = [j for j in L if j.c['maps'] in ('each', 'group') and j.maps[0] in maps or j.c['maps'] not in ('each', 'group') and (names or set(maps) & set(j.maps) - {'skydock'} and len(j.maps) < len(MAPS))]
    total = len(L); old = {n for n, m in mem.items()}
    if not a.all: L = [j for j in L if j.key not in mem.get(j.name, {}).get('keys', [])]
    later = 0
    if a.quick:   # maps with changes of their own keep all their tests; the others are left out, except the two
        mine = {m for m in MAPS if f'files {m}' in mem and mem[f'files {m}']['keys'][:1] != [ownkey(m)]} | {'skydock', 'foundry'}; n = len(L)
        L = [j for j in L if j.c['maps'] not in ('each', 'group') or j.maps[0] in mine]; later = n - len(L)
    G = [j for j in L if j.c['maps'] == 'group']   # all maps' matches in one go: small leaks only show in the total
    if G: g = Job(G[0].test, [j.maps[0] for j in G]); g.parts = G; L = [g] + [j for j in L if j not in G]
    secs = lambda j: mem.get(j.name, {}).get('secs', 15)
    L.sort(key=lambda j: (-secs(j) * j.slots))
    n = sum(len(getattr(j, 'parts', [0])) for j in L); print(f'{n} of {total} to run' + (', the rest passed with exactly this code' if n < total else '') + (f'; about {max([secs(j) for j in L] + [sum(secs(j) * j.slots for j in L) / a.jobs]):.0f} s' if L else ''))
    if a.list:
        for j in L: print(f'  {j.name:24}{secs(j):4.0f} s', '' if j.name in old else '(never passed yet)')
        return
    shared, idle = None, []   # open Chromes, one for each test at a time (_browsers.py); --own: every test starts its own
    if L and not a.own:
        n = min(a.jobs, len(L)); shared = subprocess.Popen([PY, f'{HERE}/_browsers.py', str(n)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True); idle = [x for x in (shared.stdout.readline().strip() for _ in range(n)) if x]
    free, gpu, lock, bad, again, start = a.jobs, 2, threading.Condition(), [], [], time.time()
    def done(j, ok, out, s, second=False):
        print(f"{'ok  ' if ok else 'FAIL'} {j.name:24}{s:5.0f} s{'   (second try, alone: the page did not load in time or crashed)' if second else ''}", flush=True)
        open(f"{OUT}/log_{j.name.replace(' ', '_')}.txt", 'w').write(out)
        if ok:
            for k in getattr(j, 'parts', [j]):
                e = mem.setdefault(k.name, {}); e['keys'] = ([k.key] + [x for x in e.get('keys', []) if x != k.key])[:8]
                if not second and len(getattr(j, 'parts', [0])) in (1, len(MAPS)): e['secs'] = round(s / len(getattr(j, 'parts', [0])), 1)
            if hasattr(j, 'parts'): mem.setdefault(j.name, {'keys': []})['secs'] = round(s, 1)
            tmp = MEM + '.new'; json.dump(mem, open(tmp, 'w'), indent=0); os.replace(tmp, MEM)
        else:
            bad.append(j.name); l = out.strip().split('\n'); hit = [x for x in l if BAD.search(x)]
            print('\n'.join('     ' + x[:400] for x in (hit[:12] or l[-12:])), f"\n     all of it: tests/out/log_{j.name.replace(' ', '_')}.txt", flush=True)
    def work(j):
        nonlocal free, gpu
        with lock: chrome = idle.pop() if idle else None
        ok, out, s, luck = run(j, chrome)
        with lock:
            if chrome: idle.append(chrome)
            free += min(j.slots, a.jobs); gpu += j.gpu
            if luck: again.append(j); print(f'...  {j.name}: did not load in time or crashed, tried again at the end', flush=True)
            else: done(j, ok, out, s)
            lock.notify_all()
    with cf.ThreadPoolExecutor(32) as ex:
        while L:
            with lock:
                j = next((j for j in L if min(j.slots, a.jobs) <= free and j.gpu <= gpu), None)
                if not j or free < a.jobs and tight(): lock.wait(5); continue
                L.remove(j); free -= min(j.slots, a.jobs); gpu -= j.gpu
            ex.submit(work, j)
    if shared: shared.stdin.close(); shared.wait(20)
    for j in again: ok, out, s, _ = run(j); done(j, ok, out, s, True)
    if not bad and not later and not a.what:   # everything has passed: remember what each map's own files look like, for --quick
        for m in MAPS: mem[f'files {m}'] = {'keys': [ownkey(m)]}
        json.dump(mem, open(MEM, 'w'), indent=0)
    print(f"{'FAILED: ' + ', '.join(bad) if bad else 'ALL PASS'} in {time.time() - start:.0f} s" + (f' ({later} tests on the other maps still to do: tests/run.py)' if later else '')); sys.exit(bool(bad))
if __name__ == '__main__': main()
