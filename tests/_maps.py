"""Every map in the game, read from src/, so tests never keep a list of their own: MAPS (ids, in menu order) and
HASHES (every map in both modes, as the page's address). NF_MAPS="asteroid tether" limits every test to those. `few` runs at most n pages at once."""
import asyncio, glob, os, re
_S = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src')
_core = open(f'{_S}/game/01_core.js').read()
_core = _core[_core.index('const MAPS = {'):]; _core = _core[:_core.index('\n};')]
MAPS = re.findall(r'^  (\w+): \{', _core, re.M)
for f in sorted(glob.glob(f'{_S}/maps/00m_*.js')): MAPS += re.findall(r'^MAP_FILES\.(\w+) =', open(f).read(), re.M)
if os.environ.get('NF_MAPS'): MAPS = [m for m in MAPS if m in os.environ['NF_MAPS'].split()]
HASHES = [f'#map={m}&mode={q}' for q in ('tdm', 'hp') for m in MAPS]


async def few(jobs, n=6):
    gate = asyncio.Semaphore(min(n, int(os.environ.get('NF_PAGES', 99))))   # run.py says how many pages a test may have open
    async def go(j):
        async with gate: return await j
    return await asyncio.gather(*map(go, jobs))


if __name__ == '__main__': print(*MAPS)
