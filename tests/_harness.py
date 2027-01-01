# Shared bits for the browser tests, so they can run in parallel (tests/suite.sh runs several at once):
# each test process serves tests/ itself on its own port (bound at import, so two tests can never collide), writes
# its own page file, and waits for the game page to finish starting (window.__ready, set at the end of the injected
# script) instead of sleeping a fixed 4 s.
import asyncio, atexit, functools, http.server, io, os, sys, threading

# Chrome flags for every test: render on the Mac's GPU (Metal). Software rendering (SwiftShader) is several times
# slower and made the suite CPU-bound; NF_SOFTGL=1 switches back to it (e.g. on a machine without a GPU).
CHROME_ARGS = (['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if os.environ.get('NF_SOFTGL')
               else ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])

# Screenshots a test saves with a bare file name go to tests/out/ (git-ignored), never the folder the test ran from.
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
try:
    from playwright.async_api import Page as _Page
    _shot = _Page.screenshot
    async def _screenshot(self, *a, path=None, **k):
        if path and not os.path.isabs(str(path)):
            os.makedirs(OUT, exist_ok=True); path = os.path.join(OUT, str(path))
        return await _shot(self, *a, path=path, **k)
    _Page.screenshot = _screenshot
except ImportError:
    pass

NAME = os.path.splitext(os.path.basename(sys.argv[0]))[0]
PAGE = f'{NAME}_{os.getpid()}.html'
_DIR = os.path.dirname(os.path.abspath(__file__))


# A page that really captures the mouse moves the Mac's own cursor, even from an invisible Chrome: on letting go it is put back where it was when the
# capture began (measured 2027-01-01: 12 of 12 times, pretending 0 of 12; Eliot's cursor jumped around during the tests). So test pages only pretend.
NO_GRAB = '''(() => { let el = null; const tell = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')));
Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => el });
Element.prototype.requestPointerLock = function () { if (el !== this) { el = this; tell(); } return Promise.resolve(); };
Document.prototype.exitPointerLock = function () { if (el) { el = null; tell(); } }; })();'''


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

    def translate_path(self, path):   # the maps' background sounds and pictures lie next to index.html, not in tests/
        return os.path.join(os.path.dirname(_DIR), path[1:4], os.path.basename(path.split('?')[0])) if path.startswith(('/amb/', '/img/')) else super().translate_path(path)

    # NF_NODRAW=1: tests that only count (no pictures) get pages without the light bake and the warm-up; they start almost twice as fast.
    def send_head(self):
        # Test pages start on the map in the link, already built (`__mapFirst`). With ?bay they start like the real game: in the staging area, no map built.
        if PAGE not in self.path: return super().send_head()
        s = open(f'{_DIR}/{PAGE}', encoding='utf-8').read()
        s = '<!DOCTYPE html><script>' + NO_GRAB + ('' if '?bay' in self.path else 'window.__mapFirst = 1') + '</script>' + s.replace('<!DOCTYPE html>', '', 1).replace('<!doctype html>', '', 1)
        if os.environ.get('NF_NODRAW'): s = self.lean(s)
        b = s.encode(); self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); return io.BytesIO(b)

    def lean(self, s):
        for k in ('function* bakeGI(L, albedo, sunDir, skySun, probe) {', 'function* warmUp(whole = !PHONE) {'):
            assert s.count(k) == 1, k; s = s.replace(k, k + ' return;')
        return s


class _Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128   # Python's default is 5; Chrome loads three.js's modules in a burst and gets resets


_srv = _Server(('127.0.0.1', 0), functools.partial(_Quiet, directory=_DIR))
_srv.daemon_threads = True
PORT = str(_srv.server_address[1])
atexit.register(lambda: os.path.exists(f'{_DIR}/{PAGE}') and os.remove(f'{_DIR}/{PAGE}'))


class _Handle:
    def terminate(self): _srv.shutdown()


def serve():
    """Start serving tests/ on PORT (in a background thread). Returns an object with .terminate()."""
    threading.Thread(target=_srv.serve_forever, daemon=True).start()
    return _Handle()


SLOT = asyncio.Semaphore(int(os.environ.get('NF_PAGES', 99)))   # `async with SLOT:` round a test's page: NF_PAGES=2 opens two at a time, for a machine without a graphics chip


async def few(*jobs, **k):
    """asyncio.gather, but at most NF_PAGES at a time."""
    async def one(j):
        async with SLOT:
            return await j
    return await asyncio.gather(*[one(j) for j in jobs], **k)


async def ready(pg, settle=300):
    """Wait until the page's module has run to the end (all game code and test hooks defined). One reload if not."""
    for attempt in (1, 2):
        try:
            await pg.wait_for_function('window.__ready === 1', timeout=150000 if os.environ.get('NF_SOFTGL') else 30000, polling=100)
            await pg.evaluate("window.__teamDraw ??= [0, 0]; document.getElementById('loading')?.classList.add('hidden')")   # __teamDraw: always Vanguard, first place (the game draws both at random); the loading screen fades out over the first second
            # A real controller someone is playing with reaches headless Chrome too and pressed buttons in the tests (2026-12-29); a test's own pretend one stays.
            await pg.evaluate("if (/native code/.test(navigator.getGamepads)) navigator.getGamepads = () => []")
            break
        except Exception:
            if attempt == 2: raise
            await pg.reload()
    await pg.wait_for_timeout(settle)
