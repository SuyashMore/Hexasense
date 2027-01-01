"""Inverse kinematics for recoil: which joints to move, and how far, so the gun jumps back with its nose rising.

The three parallel joints (shoulder lift, elbow, wrist flex) move the hand in one upright plane, x forward and z up. That is
three joints for three wishes: how far back, how far up, and how much the nose turns.
"""

import numpy as np

JOINTS = ("shoulder_lift", "elbow_flex", "wrist_flex")
# The SO-101's links in metres (x, z) with every joint at 0, from its published model. A growing angle tips a joint forward and down.
SHOULDER = np.array([0.0692, 0.1166])
LINKS = np.array([[0.0280, 0.1126], [0.1349, 0.0052], [0.0900, 0.0]])  # upper arm, forearm, wrist to the middle of the hand
# What matters most when a pose can't give everything: the nose rising, then the push back, then staying level.
WEIGHTS = np.array([3.5, 0.8, 3.0])   # per cm back, per cm up, per degree of nose
EFFORT = np.diag([0.4, 0.7, 0.03])   # what moving each joint costs. The wrist is quick, so it leads; the shoulder
# starts about 35 ms later and carries the arm; an elbow turning against the wrist would hide the nose rising


def hand(angles):
    """Joint positions and the hand, as a (4, 2) array, for angles in degrees."""
    points, turned = [SHOULDER], 0.0
    for link, angle in zip(LINKS, angles):
        turned += np.radians(angle)
        c, s = np.cos(turned), np.sin(turned)
        points.append(points[-1] + np.array([c * link[0] + s * link[1], -s * link[0] + c * link[1]]))
    return np.array(points)


def solve(angles, back, up, nose, limit):
    """Degrees to turn each joint so the hand moves `back` and `up` (metres) and the nose rises `nose` degrees; none over `limit`."""
    start = np.array(angles, float)
    goal = hand(start)[3] + np.array([-back, up])
    now = start.copy()
    for _ in range(6):
        points = hand(now)
        arm = points[3] - points[:3]
        jacobian = np.vstack([arm[:, 1], -arm[:, 0], np.full(3, -np.degrees(1) / 100)]) * np.radians(1) * 100  # cm, cm and degrees, per degree
        miss = np.append((goal - points[3]) * 100, nose + (now - start).sum())
        a = jacobian * WEIGHTS[:, None]
        now += np.linalg.solve(a.T @ a + EFFORT, a.T @ (miss * WEIGHTS) - EFFORT @ (now - start))
    turn = now - start
    most = np.abs(turn).max()
    return turn * min(1.0, limit / most) if most > 1e-9 else turn


def result(angles, turn):
    """What a set of joint turns really does: (back m, up m, nose degrees)."""
    moved = hand(np.add(angles, turn))[3] - hand(angles)[3]
    return -moved[0], moved[1], -float(np.sum(turn))
