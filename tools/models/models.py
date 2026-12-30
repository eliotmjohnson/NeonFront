"""Packs the prepared movement clips, props and textures into src/assets/00_models.js (one line of JSON plus base64).

    python3 tools/models/models.py DIR     DIR holds clips and props (.json + .bin) and tex/*.webp

Sources, all CC0 (no attribution needed): animations from the
Universal Animation Library by Quaternius; surfaces (green_metal_rust, hangar_concrete_floor) and props (old_military_crate,
power_box_01) from Poly Haven.
"""
import base64, glob, json, os, sys
D = sys.argv[1]; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
b64 = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
J = lambda n: json.load(open(f'{D}/{n}.json'))
r = lambda o: round(o, 5) if isinstance(o, float) else [r(x) for x in o] if isinstance(o, list) else {k: r(v) for k, v in o.items()} if isinstance(o, dict) else o
meta = r({'clips': J('clips'), 'props': J('props')})
tex = {os.path.basename(p)[:-5]: b64(p) for p in sorted(glob.glob(f'{D}/tex/*.webp'))}
out = '// Recorded movement, scanned props and surfaces (CC0), packed by tools/models/models.py. Built, don\'t edit.\n'
out += 'const MODEL_META = ' + json.dumps(meta, separators=(',', ':')) + ';\n'
out += 'const MODEL_BIN = ' + json.dumps({k: b64(f'{D}/{k}.bin') for k in ('clips', 'props')}) + ';\n'
out += 'const MODEL_TEX = ' + json.dumps(tex) + ';\n'
open(f'{ROOT}/src/assets/00_models.js', 'w').write(out); print('src/assets/00_models.js', len(out) // 1024, 'KB')
