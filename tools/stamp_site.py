"""Stamps the site's files with a version made from their contents, so browsers fetch them again after a change.

    python tools/stamp_site.py      (run it after editing anything in docs/site)
"""

import hashlib
import re
from pathlib import Path

DOCS = Path(__file__).resolve().parents[1] / "docs"
files = sorted(p for p in (DOCS / "site").iterdir() if p.is_file() and not p.name.startswith("."))
version = hashlib.sha1(b"".join(p.read_bytes() for p in files)).hexdigest()[:8]
page = DOCS / "index.html"
page.write_text(re.sub(r"(site/[\w.]+\.(?:css|js))\?v=\w+", rf"\1?v={version}", page.read_text()))
print(version)
