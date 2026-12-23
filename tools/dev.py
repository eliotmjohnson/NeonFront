#!/usr/bin/env python3
"""Dev server: play the game rebuilt from src/ on every page load (code changes show up on refresh).

    python3 tools/dev.py            then play at http://localhost:8800        (--port to change it)
    python3 tools/dev.py --lan      also lets your phone in, on the same Wi-Fi (prints the address to open)

Stop it with Ctrl+C.
"""
import argparse, http.server, os, socket, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build, sounds  # noqa: E402  (tools/build.py, tools/sounds.py)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        make = {'/': build.build, '/index.html': build.build, '/sounds': sounds.build}.get(self.path.split('?')[0].split('#')[0])
        if make:
            try: body = make().encode()
            except Exception as e: self.send_error(500, f'build failed: {e}'); return
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store'); self.send_header('Content-Length', str(len(body))); self.end_headers()
            self.wfile.write(body)
        elif (f := os.path.join(build.ROOT, 'pwa', os.path.basename(self.path.split('?')[0]))) and self.path.startswith('/pwa/') and os.path.isfile(f):   # Home Screen icon and manifest
            body = open(f, 'rb').read(); self.send_response(200); self.send_header('Content-Type', 'image/png' if f.endswith('.png') else 'application/manifest+json')
            self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
        elif self.path.startswith('/favicon'): self.send_response(204); self.end_headers()   # the page has its own icon
        else: self.send_error(404)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--port', type=int, default=8800); ap.add_argument('--lan', action='store_true', help='let phones on the same Wi-Fi open it'); a = ap.parse_args()
    srv = http.server.ThreadingHTTPServer(('0.0.0.0' if a.lan else '127.0.0.1', a.port), Handler)
    print(f'NEON FRONT dev: http://localhost:{a.port}  (rebuilt from src/ on every load; Ctrl+C to stop)\nsound board:     http://localhost:{a.port}/sounds')
    if a.lan:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s: s.connect(('192.0.2.1', 9)); ip = s.getsockname()[0]   # sends nothing: only asks which address this Mac uses
        print(f'on your phone:   http://{ip}:{a.port}', flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
