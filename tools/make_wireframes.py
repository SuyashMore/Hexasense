"""Turns the SO-101 leader's model and the game's guns into the small line drawings the site uses (docs/site/*.bin, *.json).

    python tools/make_wireframes.py so101_leader_new_calib.urdf so101_new_calib.urdf      (needs numpy; the models are TheRobotStudio's, Apache 2.0)
    python tools/make_wireframes.py guns.html                        (the page text of tools/dump_guns.html)

Each part becomes its sharp edges, to draw, and a coarse surface, to hide the edges behind it.
"""

import base64
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np

SHARP = np.cos(np.radians(28))  # faces meeting at more than this are an edge worth drawing
SHORT = 0.0016                  # metres: drop edges shorter than this (threads, small fillets)
GRID = {"edge": 0.0005, "face": 0.0022}
FINE = {"Handle_SO101": 0.0005, "Trigger_SO101": 0.0008, "Wrist_Roll_SO101": 0.001}  # rounded, and often seen close up
OUT = Path(__file__).resolve().parents[1] / "docs/site"


def load(path):
    data = np.frombuffer(path.read_bytes()[84:], dtype=np.dtype([("n", "<3f4"), ("v", "<9f4"), ("a", "<u2")]))
    return data["v"].reshape(-1, 3, 3).astype(float)


def weld(triangles, grid):
    points, index = np.unique(np.round(triangles.reshape(-1, 3) / grid).astype(int), axis=0, return_inverse=True)
    faces = index.reshape(-1, 3)
    solid = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])
    return points * grid, faces[solid]


def edges(triangles, short=SHORT, grid=GRID["edge"]):
    points, faces = weld(triangles, grid / 50)
    a, b, c = (points[faces[:, i]] for i in range(3))
    normal = np.cross(b - a, c - a)
    normal /= np.linalg.norm(normal, axis=1, keepdims=True) + 1e-15
    pairs = np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), axis=1)
    owner = np.tile(np.arange(len(faces)), 3)
    order = np.lexsort((pairs[:, 1], pairs[:, 0]))
    pairs, owner = pairs[order], owner[order]
    same = (pairs[1:] == pairs[:-1]).all(axis=1)
    i = np.flatnonzero(same)
    sharp = (normal[owner[i]] * normal[owner[i + 1]]).sum(axis=1) < SHARP
    return join(points, pairs[i[sharp]], short, grid)


def join(points, pairs, short, grid):
    """Runs straight pieces together, so a long edge is one line, and drops the tiny ones."""
    near = {}
    for a, b in pairs:
        near.setdefault(a, set()).add(b)
        near.setdefault(b, set()).add(a)
    for p in list(near):
        if len(near[p]) != 2:
            continue
        a, b = near[p]
        u, v = points[p] - points[a], points[b] - points[p]
        if a != b and b not in near[a] and u @ v > 0.985 * np.linalg.norm(u) * np.linalg.norm(v):
            near[a].discard(p), near[b].discard(p), near[a].add(b), near[b].add(a)
            del near[p]
    lines = np.array([(points[a], points[b]) for a in near for b in near[a] if a < b])
    lines = lines[np.linalg.norm(lines[:, 0] - lines[:, 1], axis=1) > short]
    return np.unique(np.round(lines / grid).astype(np.int16).reshape(-1, 6), axis=0)


def pack(blob, name, triangles, short=SHORT, grid=GRID["edge"], coarse=GRID["face"]):
    """Adds one part to the file: where its lines, points and faces start, and how many there are."""
    line = edges(triangles, short, grid)
    points, faces = weld(triangles, coarse)
    faces = faces[np.unique(np.sort(faces, axis=1), axis=0, return_index=True)[1]]
    entry = {}
    for key, data in (("lines", line.astype("<i2")), ("points", np.round(points / grid).astype("<i2")), ("faces", faces.astype("<u2"))):
        entry[key] = [len(blob), len(data)]
        blob.extend(data.tobytes())
    print(f"{name:36} {len(triangles):6} triangles -> {len(line):5} lines, {len(faces):5} faces")
    return entry


def save(name, blob, about):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.bin").write_bytes(blob)
    (OUT / f"{name}.json").write_text(json.dumps(about, separators=(",", ":")))
    print(f"{name}: {len(blob) / 1000:.0f} kB")


def guns(page):
    data, blob, out = json.loads(re.search(r"<pre[^>]*>(.*?)</pre>", page.read_text(), re.S)[1]), bytearray(), {}
    for name, gun in data.items():
        groups = []
        for i, group in enumerate(gun["groups"]):
            triangles = np.frombuffer(base64.b64decode(group.pop("data")), "<f4").reshape(-1, 3, 3).astype(float)
            if not len(triangles):
                continue
            for key in ("rest", "pull", "kick"):
                group[key] = [round(v, 4) for v in group[key]]
            groups.append({**group, "mesh": pack(blob, f"{name} {i}", triangles, 0.05, 0.001, 0.022)})
        out[name] = {"muzzle": gun["muzzle"], "groups": groups}
    save("guns", blob, {"scale": 0.001, "guns": out})


def quaternion(roll, pitch, yaw):
    (a, b, c), (d, e, f) = np.cos(np.array([roll, pitch, yaw]) / 2), np.sin(np.array([roll, pitch, yaw]) / 2)
    return [a * b * c + d * e * f, d * b * c - a * e * f, a * e * c + d * b * f, a * b * f - d * e * c]


def arm(leader, follower):
    """The leader, and the follower's gripper to put in place of its handle and trigger."""
    blob, meshes = bytearray(), {}
    bodies, far = chain(leader, blob, meshes), chain(follower, blob, meshes)
    save("arm", blob, {"scale": GRID["edge"], "meshes": meshes, "bodies": bodies, "follower": [b["parts"] for b in far[-2:]]})


def chain(urdf, blob, meshes):
    """Follows an arm from its base, link by link, along the joints that turn."""
    root, bodies = ET.parse(urdf).getroot(), []
    links = {link.get("name"): link for link in root.findall("link")}
    joints = [j for j in root.findall("joint") if j.get("type") == "revolute"]

    def where(element):
        o = element.find("origin")
        pos, rpy = ([float(v) for v in o.get(k, "0 0 0").split()] for k in ("xyz", "rpy"))
        return {"pos": [round(v, 6) for v in pos], "quat": [round(float(v), 6) for v in quaternion(*rpy)]}

    def walk(link, joint, parent):
        me = {"name": link, "parent": parent, "joint": joint.get("name") if joint is not None else None, "parts": [],
              **(where(joint) if joint is not None else {"pos": [0, 0, 0], "quat": [1, 0, 0, 0]})}
        for visual in links[link].findall("visual"):
            file = urdf.parent / visual.find("geometry/mesh").get("filename")
            if file.stem not in meshes:
                meshes[file.stem] = pack(blob, file.stem, load(file), coarse=FINE.get(file.stem, GRID["face"]))
            me["parts"].append({"mesh": file.stem, **where(visual)})
        bodies.append(me)
        at = len(bodies) - 1
        for j in joints:
            if j.find("parent").get("link") == link:
                walk(j.find("child").get("link"), j, at)

    walk(next(n for n in links if n not in {j.find("child").get("link") for j in root.findall("joint")}), None, -1)
    return bodies


source = Path(sys.argv[1])
guns(source) if source.suffix == ".html" else arm(source, Path(sys.argv[2]))
