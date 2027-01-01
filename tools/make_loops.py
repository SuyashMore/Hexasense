"""Films the site's own scenes into the README's loops and the sharing picture (docs/img/*.webp, cover.jpg).

    python tools/make_loops.py      (needs Chrome, ffmpeg and img2webp)
"""

import base64
import http.server
import json
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

DOCS = Path(__file__).resolve().parents[1] / "docs"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
FPS = 20
LOOPS = {  # name: (width, height, seconds, what to draw at time t)
    "film": (720, 405, 16, "S.film(g, arm, t)"),
    "recoil": (620, 560, 4, "const half = draw => { const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height / 2; draw(c.getContext('2d')); return c; }, kick = { nose: 12, back: 8 }, q = t < .4 || t > 3.4 ? null : (t - .4) / 4, h = g.canvas.height / 2; g.drawImage(half(c => S.gunSide(c, guns, 'rockets', kick, q, .15, 2.5)), 0, 0); g.drawImage(half(c => S.side(c, arm, kick, q, .15, 2.5)), 0, h)"),
    "suit": (440, 400, 4.8, "S.concept(g, arm, 'suit', t, 0)"),
    "seat": (440, 400, 4.8, "S.concept(g, arm, 'seat', t, 0)"),
    "bow": (440, 320, 2.4, "S.concept(g, arm, 'bow', t, 0)"),
    "touch": (440, 320, 2.4, "S.concept(g, arm, 'touch', t, 0)"),
}
PAGE = """<!doctype html><meta charset="utf-8"><style>@import url("https://fonts.googleapis.com/css2?family=Outfit:wght@500;600&display=swap");</style><script type="module">
import { loadArm, loadGuns } from "./site/wire.js"; import * as S from "./site/scenes.js";
const send = (name, body) => fetch("/save/" + name, { method: "POST", body });
try {
  const arm = await loadArm(), guns = await loadGuns(); await Promise.all(["500", "600"].map(w => document.fonts.load(w + ' 40px "Outfit"', "HexaSense")));
  const loops = LOOPS, c = document.createElement("canvas"), g = c.getContext("2d");
  const shot = async (name, w, h, t, code, type) => { c.width = w; c.height = h; new Function("g", "arm", "guns", "S", "t", code)(g, arm, guns, S, t); g.globalCompositeOperation = "destination-over"; g.fillStyle = "#f7f8f6"; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "source-over"; await send(name, c.toDataURL(type, .92)); };
  for (const [name, [w, h, secs, code]] of Object.entries(loops)) for (let i = 0; i < Math.round(secs * FPS); i++) await shot(`${name}-${String(i).padStart(4, "0")}.png`, w * 2, h * 2, i / FPS, code, "image/png");
  await shot("cover.jpg", 1200, 630, 15, "S.film(g, arm, t)", "image/jpeg");
  await send("done", "");
} catch (e) { await send("failed", e.stack); }
</script>"""


def main():
    done, problem = threading.Event(), []
    with tempfile.TemporaryDirectory() as folder:
        folder = Path(folder)

        class Handler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args):
                super().__init__(*args, directory=str(DOCS))

            def log_message(self, *args):
                pass

            def do_GET(self):
                if self.path != "/film":
                    return super().do_GET()
                self.send_response(200)
                self.send_header("Content-Type", "text/html")
                self.end_headers()
                self.wfile.write(PAGE.replace("LOOPS", json.dumps(LOOPS)).replace("FPS", str(FPS)).encode())

            def do_POST(self):
                body, name = self.rfile.read(int(self.headers["Content-Length"])), Path(self.path).name
                if name in ("done", "failed"):
                    problem.extend([body.decode()] if name == "failed" else [])
                    done.set()
                else:
                    (folder / name).write_bytes(base64.b64decode(body.split(b",", 1)[1]))
                self.send_response(204)
                self.end_headers()

        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        chrome = subprocess.Popen([CHROME, "--headless=new", "--enable-gpu", f"--user-data-dir={folder / 'chrome'}", "--remote-debugging-port=0",
                                   f"http://127.0.0.1:{server.server_port}/film"], stderr=subprocess.DEVNULL)
        finished = done.wait(240)
        chrome.terminate()
        chrome.wait()
        server.shutdown()
        if problem or not finished:
            sys.exit(problem[0] if problem else "Chrome did not finish")
        out = DOCS / "img"
        for name, (width, *_rest) in LOOPS.items():
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", folder / f"{name}-%04d.png", "-vf", f"scale={width}:-1:flags=lanczos", folder / f"{name}-small-%04d.png"], check=True)
            frames = sorted(folder.glob(f"{name}-small-*.png"))
            subprocess.run(["img2webp", "-loop", "0", "-d", str(1000 // FPS), "-lossy", "-q", "40", "-m", "4", *frames, "-o", out / f"{name}.webp"], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            print(f"{name}.webp {(out / f'{name}.webp').stat().st_size / 1000:.0f} kB")
        (out / "cover.jpg").write_bytes((folder / "cover.jpg").read_bytes())


main()
