"""Draws the diagrams in docs/img. The trigger curves come from haptics.Trigger itself, run against a pretend motor.

    python tools/make_diagrams.py
"""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hexasense import haptics  # noqa: E402

OUT = ROOT / "docs" / "img"
INK, MUTED, GRID, BLUE, SURFACE, BOX = "#0b0b0b", "#52514e", "#e5e4e0", "#2a78d6", "#fcfcfb", "#f0efec"


class PretendMotor:
    def __init__(self):
        self.values = {"Torque_Limit": 1000, "Present_Temperature": 30, "Present_Voltage": 51}

    def read(self, name, motor, normalize=True):
        return self.values.get(name, 0)

    def sync_write(self, name, values, normalize=True):
        for motor, value in values.items():
            self.write(name, motor, value, normalize)

    def write(self, name, motor, value, normalize=True):
        self.values[name] = value


def sweep(**want):
    """The force limit the motor is given at each trigger reading, squeezing slowly from rest to closed."""
    bus = PretendMotor()
    trigger, want = haptics.Trigger(bus), haptics.parse(want)
    points = []
    for i in range(221):
        position = haptics.REST - i / 10
        trigger.update(want, 0, 100 + i / 60, position)
        points.append((i / 10, bus.values["Torque_Limit"]))
    return points


def text(x, y, s, size=13, color=INK, anchor="start", weight=400):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def svg(name, width, height, body, label):
    (OUT / name).write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}" '
        f'role="img" aria-label="{label}" font-family="system-ui,-apple-system,Segoe UI,sans-serif">'
        f'<rect width="{width}" height="{height}" rx="10" fill="{SURFACE}"/>{"".join(body)}</svg>\n')


def curves():
    # the same numbers the page sends (web/arm.js, FEEL)
    guns = [
        ("Pistol", "free travel, a wall, then a snap", sweep(high=170, pull=9, wall=0.5, snap=1)),
        ("Rockets", "firm, fires only fully closed", sweep(low=14, high=30, after=12, full=4)),
        ("Shotgun", "long and heavy, then it gives", sweep(low=12, high=40, after=3, pull=11, wall=0.2)),
        ("Laser, hot", "stiffens as it heats", sweep(low=10, high=38, after=38, pull=5)),
    ]
    body = [text(24, 30, "Force on the trigger while squeezing", 17, weight=600),
            text(24, 50, "Motor force limit (of 1000) against how far the trigger has been squeezed, from rest (0) to closed (22)", 12, MUTED)]
    for n, (name, note, points) in enumerate(guns):
        x0, y0, w, h = 58 + (n % 2) * 390, 110 + (n // 2) * 210, 320, 130
        top = 300
        px = lambda v: x0 + v / 22 * w
        py = lambda v: y0 + h - v / top * h
        body += [text(x0, y0 - 24, name, 14, weight=600), text(x0, y0 - 8, note, 12, MUTED)]
        for tick in (0, 100, 200, 300):
            body += [f'<line x1="{x0}" x2="{x0 + w}" y1="{py(tick)}" y2="{py(tick)}" stroke="{GRID}"/>',
                     text(x0 - 8, py(tick) + 4, tick, 11, MUTED, "end")]
        body += [text(px(v), y0 + h + 16, v, 11, MUTED, "middle") for v in (0, 5, 10, 15, 20)]
        path = " ".join(f"{px(x):.1f},{py(y):.1f}" for x, y in points)
        body.append(f'<polyline points="{path}" fill="none" stroke="{BLUE}" stroke-width="2" stroke-linejoin="round"/>')
        peak = max(points, key=lambda p: p[1])
        body.append(text(px(peak[0]) + 6, py(peak[1]) - 5, peak[1], 11))
    svg("trigger-curves.svg", 800, 480, body, "Trigger force curves for four guns")


def box(x, y, w, h, title, *lines):
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{BOX}" stroke="#c3c2b7"/>',
           text(x + w / 2, y + 26, title, 14, anchor="middle", weight=600)]
    return out + [text(x + w / 2, y + 48 + i * 18, s, 12, MUTED, "middle") for i, s in enumerate(lines)]


def arrow(x1, y1, x2, y2):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{MUTED}" stroke-width="1.5" marker-end="url(#a)"/>'


HEAD = (f'<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">'
        f'<path d="M0 0L10 5L0 10z" fill="{MUTED}"/></marker></defs>')


def system():
    body = [HEAD]
    body += box(20, 50, 190, 150, "SO-101 leader arm", "6 × STS3215 servos", "gripper = trigger", "wrist roll = rumble", "the rest = recoil")
    body += box(305, 50, 190, 150, "game.py + haptics.py", "Python, up to 100 Hz", "decides when a shot breaks", "shapes the force", "guards the motors")
    body += box(590, 50, 190, 150, "Game in the browser", "three.js, in 3D", "fires when told to", "describes how each", "gun should feel")
    body += [arrow(210, 95, 305, 95), text(257, 86, "positions", 12, INK, "middle"),
             arrow(305, 160, 210, 160), text(257, 178, "force, goal", 12, INK, "middle"),
             arrow(495, 95, 590, 95), text(542, 86, "pose, shots", 12, INK, "middle"),
             arrow(590, 160, 495, 160), text(542, 178, "gun feel", 12, INK, "middle"),
             text(257, 222, "USB serial", 12, MUTED, "middle"), text(542, 222, "HTTP, this computer only", 12, MUTED, "middle")]
    svg("system.svg", 800, 240, body, "The arm, the Python server and the browser game")


def pull():
    body = [HEAD]
    body += box(20, 40, 170, 90, "Rest", "light spring holds", "the trigger at 22")
    body += box(220, 40, 170, 90, "Take-up", "resistance rises", "as you squeeze")
    body += box(420, 40, 170, 90, "Break", "shot fires; kick,", "snap or ticking")
    body += box(620, 40, 160, 90, "Release", "spring carries", "the trigger home")
    body += [arrow(190, 85, 220, 85), arrow(390, 85, 420, 85), arrow(590, 85, 620, 85),
             f'<path d="M700 130 V165 H105 V130" fill="none" stroke="{MUTED}" stroke-width="1.5" marker-end="url(#a)"/>',
             text(402, 185, "ready for the next pull", 12, MUTED, "middle")]
    svg("pull-cycle.svg", 800, 200, body, "One pull of the trigger")


OUT.mkdir(parents=True, exist_ok=True)
curves()
system()
pull()
print("wrote", *sorted(p.name for p in OUT.glob("*.svg")))
