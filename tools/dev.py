#!/usr/bin/env python3
"""Dev server: play the game rebuilt from src/ on every page load (code changes show up on refresh).

    python3 tools/dev.py            then play at http://localhost:8800        (--port to change it)

Stop it with Ctrl+C.
"""
import argparse, http.server, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import build  # noqa: E402  (the project's build.py)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        if self.path.split('?')[0].split('#')[0] in ('/', '/index.html'):
            try: body = build.build().encode()
            except Exception as e: self.send_error(500, f'build failed: {e}'); return
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store'); self.send_header('Content-Length', str(len(body))); self.end_headers()
            self.wfile.write(body)
        elif self.path.startswith('/favicon'): self.send_response(204); self.end_headers()   # the page has its own icon
        else: self.send_error(404)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--port', type=int, default=8800); a = ap.parse_args()
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', a.port), Handler)
    print(f'NEON FRONT dev: http://localhost:{a.port}  (rebuilt from src/ on every load; Ctrl+C to stop)')
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
