"""Arm Blaster, a shooting game played with the leader arm. Only the leader arm is opened; all but its base motor are powered, for haptics.

    conda run -n lerobot --no-capture-output python -m hexasense.game

Then open http://localhost:8790.
Without an arm (or without lerobot) it still runs on the keyboard or mouse.
"""

import argparse
import json
import signal
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from hexasense import haptics

WEB = Path(__file__).resolve().parent / "web"
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8"}
RATE = 100  # times a second the trigger is read and driven, if the bus keeps up
state = {"ok": False, "error": "connecting to the leader arm"}
wanted = (haptics.OFF, 0.0)  # what the page last asked of the trigger, and when
stop = threading.Event()
LOG = Path(__file__).resolve().parents[1] / "runs" / "arm_blaster_log.jsonl"  # the latest session only
log_file, log_lock = None, threading.Lock()


def record(entry):
    """One line of the session log: what the trigger read and was told to do, or something the game did."""
    if log_file:
        with log_lock:
            log_file.write(json.dumps({"t": round(time.monotonic(), 3), **entry}) + "\n")


def read_leader():
    """Keep `state` holding the leader's newest pose, reconnecting after a cable or power drop."""
    global state
    try:
        from hexasense.arm import open_bus, read
    except ImportError as e:
        state = {"ok": False, "error": f"{e} (use the lerobot conda env)"}
        return
    while not stop.is_set():
        bus, parts = None, ()
        try:
            bus = open_bus()
            bus.disable_torque()
            parts = trigger, wrist, kick = haptics.Trigger(bus), haptics.Wrist(bus), haptics.Kick(bus)
            while not stop.is_set():
                began = time.monotonic()
                pose = read(bus)
                want, at = wanted
                now = time.monotonic()
                kick.update(want, now - at, now, pose, hold=bool(trigger.guard.reason) or trigger.spent(now))
                trigger.ceiling = haptics.LIFT_TRIGGER if kick.active else haptics.MAX_MOTION
                trigger.update(want, now - at, now, pose["gripper"])
                wrist.update(want, now - at, now, pose["wrist_roll"], hold=bool(kick.active))
                guards = {"Trigger": trigger.guard, "Rumble": wrist.guard, "Wrist": kick.guards["wrist_flex"],
                          "Elbow": kick.guards["elbow_flex"], "Shoulder": kick.guards["shoulder_lift"]}
                resting = next((g.reason for g in guards.values() if g.reason), None)
                record({"grip": round(pose["gripper"], 1), "force": trigger.force, "goal": trigger.goal,
                        "pulled": trigger.pulled, "tick": trigger.tick_force and round(trigger.tick_force), "rest": resting,
                        "limp": [n for n, g in guards.items() if g.reason], "load": [round(g.load(), 2) for g in guards.values()],
                        "lift": round(pose["shoulder_lift"], 1), "elbow": round(pose["elbow_flex"], 1), "flex": round(pose["wrist_flex"], 1),
                        "kicking": len(kick.active), "moved": kick.moved, "volts": trigger.guard.volts})
                state = {"ok": True, "pose": pose, "pulled": trigger.pulled, "pulls": trigger.pulls, "gun": trigger.gun,
                         "shift": round(kick.shift, 2), "resting": resting,
                         "motors": {n: g.status(now) for n, g in guards.items()}}
                time.sleep(0.001 if kick.active else max(0.001, 1 / RATE - (time.monotonic() - began)))
        except Exception as e:  # unplugged, unpowered or port busy: say why and retry
            state = {"ok": False, "error": " ".join(str(e).split())[:90] or type(e).__name__}
        finally:
            if bus is not None and bus.is_connected:
                try:
                    for part in parts:
                        part.close()  # limp, with its settings put back
                except Exception:
                    pass
                try:
                    bus.disconnect()  # also turns every motor's torque off
                except Exception:
                    pass
        stop.wait(2)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/pose":
            body, kind = json.dumps(state).encode(), "application/json"
        else:
            file = (WEB / (self.path.split("?")[0].lstrip("/") or "index.html")).resolve()
            if not file.is_relative_to(WEB) or file.suffix not in TYPES or not file.is_file():
                self.send_error(404)
                return
            body, kind = file.read_bytes(), TYPES[file.suffix]
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        global wanted
        # Requiring JSON makes a browser refuse this from any other website.
        if self.path not in ("/haptics", "/event") or self.headers.get("Content-Type") != "application/json":
            self.send_error(404)
            return
        try:
            length = min(1000, int(self.headers.get("Content-Length", 0)))
            data = json.loads(self.rfile.read(length))
            if self.path == "/event":
                record({"event": {k: data[k] for k in list(data)[:12]}})
            else:
                wanted = (haptics.parse(data), time.monotonic())
        except (ValueError, TypeError, AttributeError):
            self.send_error(400)
            return
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass  # /pose is polled every frame


parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("--port", type=int, default=8790)
args = parser.parse_args()

server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
LOG.parent.mkdir(exist_ok=True)
log_file = LOG.open("w", buffering=1)
reader = threading.Thread(target=read_leader, daemon=True)
reader.start()
for sig in filter(None, (signal.SIGTERM, getattr(signal, "SIGHUP", None))):  # stop like Ctrl+C (Windows has no SIGHUP)
    signal.signal(sig, signal.default_int_handler)
print(f"Arm Blaster http://localhost:{args.port}   (Ctrl+C to quit)")
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    stop.set()
    reader.join(3)
