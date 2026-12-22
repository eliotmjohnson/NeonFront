"""Build NEON FRONT into one self-contained HTML file.

    python3 build.py          writes index.html (project root) and dist/index.html. Just open index.html and play.
    python3 tools/dev.py      dev server: the page rebuilt from src/ on every load, at http://localhost:8800.
"""
import glob, os

ROOT = os.path.dirname(os.path.abspath(__file__))
THREE = '0.180.0'


def build(hook=''):
    """The game page. `hook` replaces /*TEST_HOOK*/ (tests)."""
    shell = open(os.path.join(ROOT, 'src/shell.html')).read()
    js = '\n'.join(open(f).read() for f in sorted(glob.glob(os.path.join(ROOT, 'src/0*.js'))))
    importmap = '<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@%s/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@%s/examples/jsm/"}}</script>\n' % (THREE, THREE)
    # Module code needs imports at top level, so hoist them out of the block.
    lines = js.split('\n')
    imports = [l for l in lines if l.startswith('import ')]
    body = '\n'.join(l for l in lines if not l.startswith('import '))
    script = importmap + '<script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\n}\n</script>'
    return shell.replace('<!--SCRIPT-->', script).replace('/*TEST_HOOK*/', hook)


if __name__ == '__main__':
    os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
    out = build()
    for p in ('dist/index.html', 'index.html'): open(os.path.join(ROOT, p), 'w').write(out)
    print('built index.html and dist/index.html', len(out), 'bytes')
