#!/usr/bin/env python3
"""The sound board: hear every sound through the game's own audio code, old against new, anywhere on the real maps.

    python3 tools/dev.py                  then open http://localhost:8800/sounds
    python3 tools/sound/sounds.py FILE.html     or save it as one file
"""
import glob, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # tools/build.py
from build import ROOT, THREE  # noqa: E402

OLD = '7e8b824'   # the last commit with the old sounds

def git(path): return subprocess.run(['git', '-C', ROOT, 'show', f'{OLD}:{path}'], capture_output=True, text=True, check=True).stdout
def src(name): return open(glob.glob(os.path.join(ROOT, 'src/*', name))[0]).read()

def build():
    maps = '\n'.join(open(f).read() for f in sorted(glob.glob(os.path.join(ROOT, 'src/maps/00m_*.js'))))   # the core reads the extra maps
    core = src('01_core.js').replace("import * as THREE from 'three';", ''); core = '\n'.join(l for l in core.split('\n') if not l.startswith('import '))
    a = git('src/03_audio.js'); a = a[a.index('const SAMPLE_GAIN'):a.index('function initAudio')]
    old = 'const OLD = (() => {\n' + git('src/00_sfx.js') + a + '\nreturn { SOUNDS, SFX_DATA, SAMPLE_GAIN, PEAKS, SR };\n})();\n'
    audio = src('03_audio.js'); audio = audio[:audio.index('// =====================================================================  menu music')]
    # the maps with files of their own keep their echo in their looks (THEMES.<id>.room): only that part is needed here
    rooms = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'src/maps/02u_*.js'))):
        t = open(f).read(); i = t.find('  room: {')
        if i < 0: continue
        j = k = t.index('{', i); n = 0
        while True:
            n += (t[k] == '{') - (t[k] == '}'); k += 1
            if n == 0: break
        rooms.append(f"THEMES.{os.path.basename(f)[4:-3]} = {{ room: {t[j:k]} }};")
    stubs = '\n'.join(rooms) + "\nconst themeNow = () => THEMES[MAP_DEF.theme] || null;\n" + "const camera = new THREE.PerspectiveCamera(), player = { team: 0 }, game = { state: 'play' }, viewTeam = () => 0, viewClan = () => 0;\nfunction ambShot() {} function ambStop() {} function updateAmb() {}\n" + ('' if 'let gameTime' in core else 'let gameTime = 0;\n')
    js = '\n'.join([maps, core, stubs, src('00_sfx.js'), audio, old, open(os.path.join(ROOT, 'tools/sound/sfx_alts.js')).read(), open(os.path.join(ROOT, 'tools/sound/sounds.js')).read()])
    return open(os.path.join(ROOT, 'tools/sound/sounds.html')).read().replace('<!--SCRIPT-->', '<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@%s/build/three.module.js"}}</script>\n<script type="module">\nimport * as THREE from \'three\';\n{\n%s\n}\n</script>' % (THREE, js))

if __name__ == '__main__': open(sys.argv[1], 'w').write(build()); print('wrote', sys.argv[1])
