# Shared bits for the browser tests, so they can run in parallel (tests/suite.sh runs several at once):
# each test process serves tests/ itself on its own port (bound at import, so two tests can never collide), writes
# its own page file, and waits for the game page to finish starting (window.__ready, set at the end of the injected
# script) instead of sleeping a fixed 4 s.
import atexit, functools, http.server, os, sys, threading

NAME = os.path.splitext(os.path.basename(sys.argv[0]))[0]
PAGE = f'{NAME}_{os.getpid()}.html'
_DIR = os.path.dirname(os.path.abspath(__file__))


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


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


async def ready(pg, settle=300):
    """Wait until the page's module has run to the end (all game code and test hooks defined). One reload if not."""
    for attempt in (1, 2):
        try:
            await pg.wait_for_function('window.__ready === 1', timeout=30000, polling=100)
            break
        except Exception:
            if attempt == 2: raise
            await pg.reload()
    await pg.wait_for_timeout(settle)
