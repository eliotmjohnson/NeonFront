#!/usr/bin/env python3
"""Keeps a few invisible Chromes open for tests/run.py, one for each test that runs at the same time. Every Chrome counts as a Dock app for about 0.05 s
when it starts (macOS; Eliot saw it flash, 2027-01-01), so a run starts a few and reuses them instead of one per test.
Prints one address per line, then waits until its input closes."""
import asyncio, os, socket, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _args import CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402


def port():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]


async def main(n):
    async with async_playwright() as p:
        B = []
        for _ in range(n):
            o = port(); B.append(await p.chromium.launch(channel='chrome', headless=True, args=[*CHROME_ARGS, f'--remote-debugging-port={o}', '--remote-debugging-address=127.0.0.1'])); print(f'http://127.0.0.1:{o}', flush=True)
        await asyncio.get_running_loop().run_in_executor(None, sys.stdin.read)
        for b in B: await b.close()


if __name__ == '__main__': asyncio.run(main(int(sys.argv[1])))
