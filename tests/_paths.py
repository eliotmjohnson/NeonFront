"""Puts every folder of tests on the import path, so a test in one can use another (`from clips import page_html`)."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
for _d in sorted(os.listdir(HERE)):
    if os.path.isdir(f'{HERE}/{_d}') and _d not in ('out', 'node_modules', '__pycache__') and f'{HERE}/{_d}' not in sys.path: sys.path.append(f'{HERE}/{_d}')
