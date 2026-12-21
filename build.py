"""Build NEON FRONT into one self-contained HTML file.

    python3 build.py          production: writes index.html (project root) and dist/index.html. The best model
                              (ml/neonfront-model.json) and your habits (ml/data/habits.json) are built in; nothing is
                              recorded and the training controls are hidden. Just open index.html and play.
    python3 build.py --dev    dev page with recording and the training panel: dist/dev.html. For automatic training,
                              play through `ml/.venv/bin/python ml/serve.py` instead (it builds the dev page itself).
"""
import glob, json, os, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
THREE = '0.180.0'
MODEL = os.path.join(ROOT, 'ml/neonfront-model.json')
HABITS = os.path.join(ROOT, 'ml/data/habits.json')


def build(nf=None, hook=''):
    """The game page. `nf` becomes window.NF_BUILD (None: plain dev page). `hook` replaces /*TEST_HOOK*/."""
    shell = open(os.path.join(ROOT, 'src/shell.html')).read()
    js = '\n'.join(open(f).read() for f in sorted(glob.glob(os.path.join(ROOT, 'src/0*.js'))))
    importmap = '<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@%s/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@%s/examples/jsm/"}}</script>\n' % (THREE, THREE)
    # Module code needs imports at top level, so hoist them out of the block.
    lines = js.split('\n')
    imports = [l for l in lines if l.startswith('import ')]
    body = '\n'.join(l for l in lines if not l.startswith('import '))
    pre = '' if nf is None else '<script>window.NF_BUILD = %s;</script>\n' % json.dumps(nf, separators=(',', ':')).replace('</', '<\\/')
    script = pre + importmap + '<script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\n}\n</script>'
    return shell.replace('<!--SCRIPT-->', script).replace('/*TEST_HOOK*/', hook)


def production():
    nf = {'dev': False}
    if os.path.exists(MODEL):
        nf['model'] = json.load(open(MODEL)); m = nf['model'].get('meta', {})
        print(f"model: trained {m.get('trained', '?')} on {round(m.get('frames', 0) / 600)} min from {m.get('matches', '?')} matches")
    else: print('model: none yet (ml/neonfront-model.json missing): Trained bots will use habits and the standard brain')
    if os.path.exists(HABITS): nf['habits'] = json.load(open(HABITS)); print('habits: built in from ml/data/habits.json')
    else: print('habits: none yet (ml/data/habits.json missing): Trained bots start from Veteran habits')
    return build(nf)


if __name__ == '__main__':
    os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
    if '--dev' in sys.argv:
        out = build(); open(os.path.join(ROOT, 'dist/dev.html'), 'w').write(out); print('built dist/dev.html', len(out), 'bytes')
    else:
        out = production()
        for p in ('dist/index.html', 'index.html'): open(os.path.join(ROOT, p), 'w').write(out)
        print('built index.html and dist/index.html', len(out), 'bytes')
