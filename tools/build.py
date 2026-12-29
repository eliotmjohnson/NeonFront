"""Build NEON FRONT into one self-contained HTML file.

    python3 tools/build.py    writes index.html (project root). Just open index.html and play.
    python3 tools/dev.py      dev server: the page rebuilt from src/ on every load, at http://localhost:8800.
"""
import glob, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THREE = '0.180.0'


def build(hook=''):
    """The game page. `hook` replaces /*TEST_HOOK*/ (tests)."""
    shell = open(os.path.join(ROOT, 'src/shell.html')).read()
    js = '\n'.join(open(f).read() for f in sorted(glob.glob(os.path.join(ROOT, 'src/*/0*.js')), key=os.path.basename))   # by file name, whatever the folder
    importmap = '<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@%s/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@%s/examples/jsm/"}}</script>\n' % (THREE, THREE)
    # Module code needs imports at top level, so hoist them out of the block.
    lines = js.split('\n')
    imports = [l for l in lines if l.startswith('import ')]
    body = '\n'.join(l for l in lines if not l.startswith('import '))
    urls = [i.split("'")[1] for i in imports]; base = 'https://cdn.jsdelivr.net/npm/three@%s/' % THREE
    # The engine downloads alongside the page instead of after it.
    pre = importmap + ''.join('<link rel="modulepreload" href="%s">\n' % (base + p) for p in ['build/three.module.js', 'build/three.core.js'] + ['examples/jsm/' + u[len('three/addons/'):] for u in urls if u.startswith('three/addons/')])
    script = '<script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\n}\n</script>'
    return shell.replace('<!--PRELOAD-->', pre).replace('/*BOOT_TOTAL*/0', str(len(script) - 40)).replace('<!--SCRIPT-->', script).replace('/*TEST_HOOK*/', hook)


if __name__ == '__main__':
    out = build()
    open(os.path.join(ROOT, 'index.html'), 'w').write(out)
    print('built index.html', len(out), 'bytes')
