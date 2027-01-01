#!/usr/bin/env python3
"""Dev server: play the game rebuilt from src/ on every page load (code changes show up on refresh).

    python3 tools/dev.py            then play at http://localhost:8800        (--port to change it)
                                    N during a match ends it at once (only in this version)
    python3 tools/dev.py --lan      also lets your phone in, on the same Wi-Fi (prints the address to open)
    python3 tools/dev.py --record   also saves how you move in each match to recordings/ (stays on this Mac, git-ignored)

Stop it with Ctrl+C.
"""
import argparse, functools, http.server, os, re, socket, sys

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'sound')]
import build, sounds  # noqa: E402  (tools/build.py, tools/sound/sounds.py)


RECORD = False   # --record
OUT = os.path.join(build.ROOT, 'recordings')


@functools.lru_cache(1)
def record_page(): return build.build(open(os.path.join(build.ROOT, 'tools/bots/record.js')).read())   # built once, so work on src/ meanwhile can't break a match being recorded


# Only here, never in index.html: N ends the match at once with the score as it stands, to try what comes after it (Eliot, 2027-01-01).
END_KEY = '''addEventListener('keydown', e => { if (e.code !== 'KeyN' || e.repeat || game.state !== 'play' || game.over || !game.live || game.roam) return;
  if (SOLO) { const top = Math.max(...game.roster.map(r => r.gg || 0)); game.finish(false, game.roster.findIndex(r => !r.inactive && (r.gg || 0) === top)); } else { const [a, b] = game.scores; game.finish(a === b, a > b ? 0 : 1); } });'''


def game_page(): return record_page() if RECORD else build.build(END_KEY)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_POST(self):   # a piece of a recording (tools/bots/record.js), added to its match's file
        m = re.fullmatch(r'/record\?id=([a-z0-9-]{8,60})', self.path); n = int(self.headers.get('Content-Length') or 0)
        if not RECORD or not m or not 0 < n < 5_000_000 or self.headers.get('Origin') not in (f'http://localhost:{self.server.server_port}', f'http://127.0.0.1:{self.server.server_port}'):
            self.close_connection = True; self.send_error(404); return   # only this game's own page may write
        body = self.rfile.read(n); os.makedirs(OUT, exist_ok=True); f = os.path.join(OUT, m[1] + '.jsonl')
        if not os.path.exists(f): print(f'recording {m[1]}', flush=True)
        with open(f, 'ab') as o: o.write(body)
        if b'{"end":1' in body: print(f'saved     {m[1]}  ({os.path.getsize(f) / 1e6:.1f} MB)', flush=True)
        self.send_response(204); self.end_headers()

    def do_GET(self):
        make = {'/': game_page, '/index.html': game_page, '/sounds': sounds.build}.get(self.path.split('?')[0].split('#')[0])
        if make:
            try: body = make().encode()
            except Exception as e: self.send_error(500, f'build failed: {e}'); return
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store'); self.send_header('Content-Length', str(len(body))); self.end_headers()
            self.wfile.write(body)
        elif (f := os.path.join(build.ROOT, 'pwa', os.path.basename(self.path.split('?')[0]))) and self.path.startswith('/pwa/') and os.path.isfile(f):   # Home Screen icon and manifest
            body = open(f, 'rb').read(); self.send_response(200); self.send_header('Content-Type', 'image/png' if f.endswith('.png') else 'application/manifest+json')
            self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
        elif (m := re.fullmatch(r'/amb/(\w+\.bin)', self.path.split('?')[0])) and os.path.isfile(f := os.path.join(build.ROOT, 'amb', m[1])):   # the maps' background sounds
            body = open(f, 'rb').read(); self.send_response(200); self.send_header('Content-Type', 'application/octet-stream'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
        elif (m := re.fullmatch(r'/img/(\w+\.jpg)', self.path.split('?')[0])) and os.path.isfile(f := os.path.join(build.ROOT, 'img', m[1])):   # the maps' loading pictures
            body = open(f, 'rb').read(); self.send_response(200); self.send_header('Content-Type', 'image/jpeg'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
        elif self.path.startswith('/favicon'): self.send_response(204); self.end_headers()   # the page has its own icon
        else: self.send_error(404)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--port', type=int, default=8800); ap.add_argument('--lan', action='store_true', help='let phones on the same Wi-Fi open it'); ap.add_argument('--record', action='store_true', help='save how you move to recordings/'); a = ap.parse_args()
    if a.record and a.lan: ap.error('--record only works on this Mac, not together with --lan')
    RECORD = a.record
    if RECORD: record_page()
    srv = http.server.ThreadingHTTPServer(('0.0.0.0' if a.lan else '127.0.0.1', a.port), Handler)
    print(f'NEON FRONT dev: http://localhost:{a.port}  (rebuilt from src/ on every load; Ctrl+C to stop)\nsound board:     http://localhost:{a.port}/sounds')
    if a.record: print(f'recording your movement to {OUT}')
    if a.lan:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s: s.connect(('192.0.2.1', 9)); ip = s.getsockname()[0]   # sends nothing: only asks which address this Mac uses
        print(f'on your phone:   http://{ip}:{a.port}', flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
