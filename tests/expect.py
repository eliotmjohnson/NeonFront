"""What the tests that only print numbers must print. They ran in the suite for months without being able to fail (2026-12-27).
check(test, output) gives a list of what's wrong. The limits are wide where bots or timing play a part, tight where the game's rules decide."""
import ast, re


def rows(out):
    """'name {...}' and 'name [...]' lines as (name, value)."""
    L = []
    for l in out.split('\n'):
        m = re.match(r'(\S+) ([\[{].*)$', l.strip())
        if m:
            try: L.append((m[1], ast.literal_eval(m[2])))
            except (ValueError, SyntaxError): pass
    return L


def has(*texts): return lambda o: [f'"{t}" is missing' for t in texts if t not in o]


def that(f):
    """f gets the rows as a dict and yields (what must be so, is it)."""
    def g(o):
        try: return [f'{n}' for n, ok in f(dict(rows(o)), o) if not ok]
        except (KeyError, IndexError, TypeError, ValueError) as e: return [f'its numbers are missing or look different ({type(e).__name__}: {e})']
    return g


near = lambda a, b, d: abs(a - b) <= d


def walk(r, o):
    t = [l for l in o.split('\n') if re.match(r'\d+\.0 live ', l)]; k = [int(x) for x in re.findall(r':(\d+)/\d+', re.findall(r'roster (.*)', o)[-1])]   # the last scoreboard, after three minutes
    yield 'ten seconds of the opening move on', len(t) >= 10
    yield 'you can run after the countdown', len({re.search(r'you=(\S+)', l)[1] for l in t}) >= 6
    yield 'the bots fight (20 kills or more)', sum(k) >= 20


def spawns(r, o):
    d = r['NEW']
    yield 'nobody spawns in view of an enemy (1 in 50 at most)', d['spawns'] > 100 and d['seenAtSpawn'] <= max(1, d['spawns'] * 0.02)
    yield 'hardly anyone spawns within 25 m of an enemy', d['within25m'] <= 0.04
    yield 'at most 9% die within 4 s of spawning', d['diedWithin4s'] <= 0.09
    yield 'spawns are spread out', d['distinctSpots'] >= 50
    yield 'choosing a spawn takes under 5 ms', d['avgMs'] < 5


def levels(r, o):
    L = [d for n, d in rows(o) if n == 'DIFF']; h, q = [d['perMinute']['hops'] for d in L], [d['perMinute']['doubleJumps'] for d in L]
    yield 'three difficulties', [d['level'] for d in L] == ['recruit', 'regular', 'veteran']
    yield 'better players jump more', h[0] < h[1] < h[2] and q[0] < q[2]
    yield 'they fight (10 kills a minute)', all(d['perMinute']['kills'] >= 10 for d in L)
    yield 'hardly anyone falls or blows themselves up', all(d['voidDeaths'] <= 5 and d['selfFrag'] <= 3 for d in L)


def camera(r, o):
    top = lambda n: max(abs(v) for v in r[n]['y_cm'])
    yield 'standing still, the view hardly moves', top('idle') < 0.5
    yield 'walking bobs 0.4-1.2 cm, sprinting more, at most 3.5', 0.4 < top('walk') < 1.2 and top('walk') < top('sprint') < 3.5   # calm since 2026-12-28, as in the videos Eliot chose (SHAKE)
    yield 'aiming is steady', top('ads') < 0.5
    yield 'speeds: 5.2 walking, 8.2 sprinting, 2.6 crouched, 1.3 prone, 3.2 aiming', [r[n]['speed'] for n in ('walk', 'sprint', 'crouchwalk', 'prone', 'ads')] == [5.2, 8.2, 2.6, 1.3, 3.2]


def cook(r, o):
    a, b, c = r['tap'], r['cook1'], r['overcook']
    yield 'a tap throws at once', near(a['thrownAt'], 0.62, 0.1) and near(a['fuseUsedAtThrow'], 0.25, 0.08) and a['grenadesLeft'] == 1
    yield 'a cooked one has burned about 1.1 s and says so', near(b['fuseUsedAtThrow'], 1.07, 0.15) and 'COOKING' in b['prompt']
    yield 'held too long, it goes off in your hand', c['dead'] and c['thrownAt'] == -1
    yield 'thrown 15-25 m', all(15 < x['maxDist'] < 25 for x in (a, b))


def assists(r, o):
    for n, k in (('tagOn', 1), ('tagOff', 2)): yield f'{n}: an assist gives 60, the kill 100', (r[n]['playerAssists'], r[n]['playerScore'], r[n]['mateKills'], r[n]['mateScore']) == (k, 60 * k, k, 100 * k) and 'ASSIST' in r[n]['killpop'][0]


def rpm(r, o):
    L = [(float(a), float(b)) for a, b in re.findall(r'fps: (\d+) RPM \(target (\d+)\)', o)]
    yield 'the rate of fire is right within 3% at every frame rate', len(L) == 5 and all(near(a, b, b * 0.03) for a, b in L)


def cadence(r, o):
    L = [[int(x) for x in l.split()] for l in re.findall(r'sound gaps ms: ([\d ]+)', o)]
    yield 'shots sound evenly spaced (within 4 ms)', len(L) == 2 and all(len(l) > 8 and max(l) - min(l) <= 4 for l in L)


def strike(r, o):
    d = r['orb']
    yield 'a grenade kills up to 6 m, not at 7.2', [x.endswith('dead') for x in d['grenade']] == [True, True, True, False]
    yield 'an orbital kills up to 14 m, not at 18', [x.endswith('dead') for x in d['orbital']] == [True, True, True, False] and '100hp' in d['orbital'][3]


def music(r, o):
    p, db = map(float, re.search(r'over ([\d.]+) (-[\d.]+)', o).groups())
    yield 'the music is there and does not clip', 0.2 < p < 0.98 and -30 < db < -10


CHECK = {
    'matchrun': that(walk), 'matchrun_spire': that(walk), 'respawns': that(spawns), 'difficulty': that(levels), 'camerabob': that(camera), 'grenadecook': that(cook), 'nametags': that(assists), 'firerate': that(rpm), 'shotsound': that(cadence), 'explosions': that(strike), 'music': that(music),
    'teamspread': that(lambda r, o: [('teammates keep apart', r['BUNCH']['avgNearestMate_m'] > 7 and r['BUNCH']['botsIn3Clump_pct'] < 12)]),
    'botorbital': that(lambda r, o: [('a bot calls its orbital and you are warned', r['orb']['called'] > 0 and 'ORBITAL STRIKE INBOUND' in r['orb']['announce'] and not r['orb']['pending'])]),
    'lowhealth': that(lambda r, o: [('the screen reddens as you are hurt', all(near(r[k][0], v, 0.06) for k, v in (('hp100', 0), ('hp70', .24), ('hp40', .55), ('hp15', .83))))]),
    'matchend': that(lambda r, o: [('after the match you can look round, not walk, shoot, aim or throw', not any(r['over'][k] for k in ('moved', 'fired', 'ads', 'grenades')) and r['over']['turned'] != 0)]),
    'proneshot': that(lambda r, o: [('the gun sits the same standing and prone', r['over']['stand']['muzzleScreen'] == r['over']['prone']['muzzleScreen'] and r['over']['stand']['eye'] > 1.5 > 0.6 > r['over']['prone']['eye'])]),
    'dangerzone': that(lambda r, o: [('inside: get out, and which way; beside it: stay back', 'GET OUT' in r['zin'][0] and 'TO SAFETY' in r['zin'][1] and 'STAY BACK' in r['znear'][0])]),
    'minimap': lambda o: [] if re.findall(r'^mm[AB] (\d+)', o, re.M) == ['3', '3'] else ['three shooters must show on the minimap'],
    'tourrate': that(lambda r, o: [('the menu camera glides (under 25 degrees and 3 m a second)', 0 < r['over']['maxTurnDegPerSec'] < 25 and r['over']['maxSpeedMps'] < 3)]),
    'menushots': that(lambda r, o: [('the menu camera moves on', len({tuple(r[k][0]) for k in ('t1', 't2', 't3', 't4')}) == 4)]),
    'reloadhold': has('loaded up to 6 / 6, ra now false', 'melee cancels reload anim: true'),
    'padmenu': has('bumper→maps', 'A→map spire', 'B→play:play', 'padSens 1 → 1.2', 'aimAssist after A: false', 'A → loadout', 'picked ember → ember+sidearm', 'B → paused', 'B→ state play', 'R: grenade true', 'after release grenades left 1'),
    'padhints': has('moved after end (stick held): 0.000', 'A on result → over=true', 'after key press: skip=Space'),
    'padsettings': has('fs btn: Fullscreen', 'kb: Bot difficulty', 'pad: Bot difficulty'),
    'padlist': lambda o: [] if 'state=settings' in o and int((re.search(r'items=(\d+)', o) or [0, 0])[1]) >= 15 else ['the settings must be walkable by pad'],
    'dropdown': has('open: true', 'difficulty=varied open=false'),
    'introshots': has('i2 intro', 'c1 countdown'), 'introshots_spire': has('i2 intro', 'c1 countdown'),
}


def check(test, out): return CHECK[test](out) if test in CHECK else []
