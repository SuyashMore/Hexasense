"""Copies the game into docs/play, so it can be played on the website without an arm.

    python tools/make_play.py      (run it after changing anything in hexasense/web)
"""

import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source, out = ROOT / "hexasense" / "web", ROOT / "docs" / "play"
files = sorted(p for p in source.rglob("*") if p.is_file() and not p.name.startswith("."))
version = hashlib.sha1(b"".join(p.read_bytes() for p in files)).hexdigest()[:8]
shutil.rmtree(out, ignore_errors=True)
shutil.copytree(source, out, ignore=shutil.ignore_patterns(".*"))

page = (out / "index.html").read_text()
old = '<script type="importmap">{ "imports": { "three": "./three/three.module.js", "three/addons/": "./three/addons/" } }</script>'
assert page.count(old) == 1 and page.count("<html ") == 1 and page.count('src="main.js"') == 1
# the site's own scripts carry a version, so browsers fetch them again after a change
imports = {"three": "./three/three.module.js", "three/addons/": "./three/addons/"} | {f"./{p.name}": f"./{p.name}?v={version}" for p in sorted(source.glob("*.js"))}
page = page.replace(old, f'<script type="importmap">{json.dumps({"imports": imports})}</script>')
page = page.replace("<html ", '<html data-site="1" ').replace('src="main.js"', f'src="main.js?v={version}"')
(out / "index.html").write_text(page)
print(version)
