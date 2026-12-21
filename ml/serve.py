#!/usr/bin/env python3
"""Dev helper: serve the game with automatic training.

    ml/.venv/bin/python ml/serve.py          then play at http://localhost:8800

- Serves the dev build of the game, rebuilt from src/ on every page load (so code changes show up on refresh).
- Each finished match is sent here by the game and saved in ml/data/matches/ (your habits in ml/data/habits.json).
- Once there are --train-after minutes of play the current model hasn't seen, it runs ml/train.py in the background at
  low priority on the CPU (the GPU stays free for the game). The game picks the new model up at the start of the next match.
- `python3 build.py` then builds the best model and your habits into the production index.html.
Stop it with Ctrl+C.
"""
import argparse, functools, http.server, json, os, re, subprocess, sys, threading, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import build  # noqa: E402  (the project's build.py)

FPS = 10  # recording frames per second (NN_HZ in src/07n_neural.js)


class Helper:
    def __init__(self, a):
        self.a, self.data = a, os.path.abspath(a.data)
        self.model = os.path.abspath(a.model)
        os.makedirs(os.path.join(self.data, 'matches'), exist_ok=True)
        self.lock, self.training, self.last = threading.Lock(), False, ''
        self.index = {}   # match id -> frames
        for f in os.listdir(os.path.join(self.data, 'matches')):
            try:
                j = json.load(open(os.path.join(self.data, 'matches', f)))
                if j.get('v') == build_version(): self.index[j['match']['id']] = j['match']['n']   # older formats: kept, not trained on
            except Exception: pass
        log = os.path.join(self.data, 'train.log')
        if os.path.exists(log): self.last = self._result(open(log).read())

    def model_meta(self):
        try: return json.load(open(self.model)).get('meta', {})
        except Exception: return None

    def habits_matches(self):
        try: return json.load(open(os.path.join(self.data, 'habits.json'))).get('matches', 0)
        except Exception: return 0

    def status(self):
        meta = self.model_meta() or {}
        seen = set(meta.get('matchIds', []))
        new = sum(n for i, n in self.index.items() if i not in seen)
        return dict(ids=list(self.index), matches=len(self.index), minutes=sum(self.index.values()) / FPS / 60, newMinutes=new / FPS / 60,
                    threshold=self.a.train_after, training=self.training, last=self.last, habitsMatches=self.habits_matches(),
                    model={'trained': meta['trained'], 'val': meta.get('val')} if meta.get('trained') else None)

    def save_match(self, body):
        m, habits = body['match'], body.get('habits')
        if not re.fullmatch(r'[\w.-]{1,80}', str(m.get('id', ''))): raise ValueError('bad match id')
        rec = {'format': 'neonfront-match', 'v': build_version(), 'obsDim': m['obsDim'], 'obsScale': 1000, 'heads': HEADS, 'match': m}
        tmp = os.path.join(self.data, 'matches', m['id'] + '.json.tmp')
        json.dump(rec, open(tmp, 'w')); os.replace(tmp, tmp[:-4])
        if habits: json.dump(habits, open(os.path.join(self.data, 'habits.json'), 'w'))
        with self.lock: self.index[m['id']] = m['n']
        print(f"saved match {m['id']} ({m['map']} {m['mode']}, {m['n'] / FPS / 60:.1f} min)")
        self.maybe_train()

    def maybe_train(self):
        with self.lock:
            if self.training or self.status()['newMinutes'] < self.a.train_after: return
            self.training = True
        threading.Thread(target=self._train, daemon=True).start()

    @staticmethod
    def _result(out):
        lines = [l for l in out.splitlines() if l.startswith('RESULT:')]
        return lines[-1][len('RESULT:'):].strip() if lines else ''

    def _train(self):
        print('training…')
        cmd = [sys.executable, os.path.join(HERE, 'train.py'), '--data', self.data, '--out', self.model, '--device', 'cpu'] + self.a.train_args
        try:
            p = subprocess.run(cmd, capture_output=True, text=True, preexec_fn=lambda: os.nice(15))
            out = p.stdout + p.stderr
            open(os.path.join(self.data, 'train.log'), 'w').write(time.strftime('%Y-%m-%d %H:%M:%S') + '\n' + out)
            self.last = self._result(out) or ('training failed; see ml/data/train.log' if p.returncode else 'done')
        except Exception as e:
            self.last = f'training failed: {e}'
        print('training finished:', self.last)
        with self.lock: self.training = False
        # Matches that arrived during training may already be enough for another run.
        if self.status()['newMinutes'] >= self.a.train_after and 'nothing to do' not in self.last and 'kept' not in self.last: self.maybe_train()


def build_version():
    return int(re.search(r'const NN_VERSION = (\d+)', open(os.path.join(ROOT, 'src/07n_neural.js')).read()).group(1))


HEADS = json.loads(re.sub(r'(\w+):', r'"\1":', re.search(r'const NN_HEADS = (\{[^}]*\})', open(os.path.join(ROOT, 'src/07n_neural.js')).read()).group(1)))


def make_handler(helper, a):
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kw): super().__init__(*args, directory=a.static or HERE, **kw)
        def log_message(self, *x): pass

        def send_json(self, obj, code=200):
            b = json.dumps(obj).encode(); self.send_response(code)
            self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b)

        def do_GET(self):
            path = self.path.split('?')[0]
            if path in ('/', '/index.html'):
                if a.page: html = open(a.page).read()
                else: html = build.build()
                html = html.replace('<script type="importmap">', '<script>window.NF_BUILD = {"dev":true,"server":true};</script>\n<script type="importmap">', 1)
                b = html.encode(); self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b)
            elif path == '/api/status': self.send_json(helper.status())
            elif path == '/api/habits':
                h = os.path.join(helper.data, 'habits.json')
                if os.path.exists(h): self.send_json(json.load(open(h)))
                else: self.send_json({'error': 'no habits yet'}, 404)
            elif path == '/api/model':
                if os.path.exists(helper.model):
                    b = open(helper.model, 'rb').read(); self.send_response(200)
                    self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b)
                else: self.send_json({'error': 'no model yet'}, 404)
            elif a.static: super().do_GET()
            else: self.send_error(404)

        def do_POST(self):
            if self.path != '/api/match': return self.send_error(404)
            try:
                n = int(self.headers.get('Content-Length', 0))
                if n > 200_000_000: raise ValueError('too large')
                helper.save_match(json.loads(self.rfile.read(n)))
                self.send_json({'ok': True})
            except Exception as e:
                self.send_json({'error': str(e)}, 400)
    return H


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--port', type=int, default=8800)
    ap.add_argument('--data', default=os.path.join(HERE, 'data'), help='where matches and habits are kept')
    ap.add_argument('--model', default=os.path.join(HERE, 'neonfront-model.json'))
    ap.add_argument('--train-after', type=float, default=15, help='minutes of new play before training runs')
    ap.add_argument('--train-args', default='', help='extra arguments for train.py, e.g. "--epochs 20"')
    ap.add_argument('--page', help=argparse.SUPPRESS)     # tests: serve this page instead of building one
    ap.add_argument('--static', help=argparse.SUPPRESS)   # tests: serve other files (three.js) from this folder
    a = ap.parse_args(); a.train_args = a.train_args.split()
    helper = Helper(a)
    http.server.ThreadingHTTPServer.request_queue_size = 128   # default 5 drops connections when the page loads modules in a burst
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', a.port), make_handler(helper, a))
    s = helper.status()
    print(f"NEON FRONT dev helper: play at http://localhost:{srv.server_address[1]}")
    print(f"  {s['matches']} matches ({s['minutes']:.0f} min) saved, {s['newMinutes']:.0f} min not yet trained on; trains after {a.train_after:g} min of new play")
    sys.stdout.flush()
    helper.maybe_train()
    try: srv.serve_forever()
    except KeyboardInterrupt: print('\nstopped')


if __name__ == '__main__':
    main()
