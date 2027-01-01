"""The trigger logic against a pretend motor and finger.    python -m unittest discover tests"""

import unittest

from hexasense import haptics as h
from hexasense import recoil

PISTOL = dict(gun=1, high=170, wall=0.5, pull=9, snap=1, motion=620, recoil=9, push=0.09)
RAPID = dict(gun=2, low=6, high=16, after=4, full=4, pulse=6, motion=720)
ROCKET = dict(gun=3, low=14, high=28, after=12, full=4, motion=750, recoil=15, push=0.2)
DT = 0.01


class Motor:
    def __init__(self, temp=30, volts=51):
        self.v = {"Torque_Limit": 1000, "Max_Torque_Limit": 1000, "Present_Temperature": temp, "Present_Voltage": volts}

    def read(self, name, motor, normalize=True):
        return self.v.get(name, 0)

    def write(self, name, motor, value, normalize=True):
        if name != "Goal_Position" or motor != "gripper" or self.v.get("Torque_Enable"):  # as the real servo often does
            self.v[name] = value

    def sync_write(self, name, values, normalize=True):
        for motor, value in values.items():
            self.write(name, motor, value)


class Rig:
    """`finger` is where a finger holds the trigger (None: nobody). `grip` is how firmly, as motor force it resists."""

    def __init__(self, gun, grip=300, **motor):
        self.bus, self.now, self.pos, self.grip = Motor(**motor), 100.0, h.REST, grip
        self.trigger, self.want, self.trace = h.Trigger(self.bus), h.parse(gun), []

    def run(self, seconds, finger):
        for _ in range(round(seconds / DT)):
            self.now += DT
            self.trigger.update(self.want, 0, self.now, self.pos)
            on, force, goal = self.bus.v.get("Torque_Enable"), self.bus.v["Torque_Limit"], self.bus.v.get("Goal_Position", self.pos)
            pull = 0.0 if finger is None else (finger - self.pos) * 60
            pull = max(-self.grip, min(self.grip, pull))
            push = max(-force, min(force, (goal - self.pos) * 90)) if on else 0
            self.pos = min(40.0, max(0.5, self.pos + (pull + push) * 0.004))
            self.trace.append((self.now, self.pos, force, self.trigger.pulled))
        return self

    def kick(self, n=1):
        self.want = {**self.want, "kick": n}


class TestTrigger(unittest.TestCase):
    def test_pistol_fires_once_per_pull_and_comes_back_by_itself(self):
        rig = Rig(PISTOL)
        for n in range(1, 4):
            rig.run(0.15, 6)
            self.assertEqual(rig.trigger.pulls, n)
            rig.kick(n)
            rig.run(0.6, 6)
            self.assertEqual(rig.trigger.pulls, n, "its own recoil fired it")
            rig.run(0.5, None)
            self.assertFalse(rig.trigger.pulled)
            self.assertAlmostEqual(rig.pos, h.REST, delta=1.0)

    def test_wall_is_light_then_stiff(self):
        t = Rig(PISTOL).trigger
        light = t.follow(h.REST, h.parse(PISTOL), 0), t.follow(h.REST - 4, h.parse(PISTOL), 0)
        self.assertEqual(light, (0, 0))
        self.assertGreater(t.follow(h.REST - 8.8, h.parse(PISTOL), 0), 0.9)

    def test_full_pull_guns_ignore_a_half_pull(self):
        for gun in (RAPID, ROCKET):
            self.assertEqual(Rig(gun).run(1, 8).trigger.pulls, 0)
            self.assertEqual(Rig(gun).run(0.5, 1).trigger.pulls, 1)

    def test_ticks_keep_going_while_held_and_stop_at_the_limit(self):
        rig = Rig(RAPID).run(3.5, 1)
        self.assertEqual(rig.trigger.pulls, 1)
        late = [f for t, _, f, _ in rig.trace if t > 103]
        self.assertGreater(max(late), h.TICK_MIN - 1)
        rig.run(2, 1)
        self.assertLess(max(f for t, _, f, _ in rig.trace if t > 104.6), 100)

    def test_ticks_settle_on_the_same_travel_for_any_grip(self):
        for grip in (250, 330, 420):
            rig = Rig(RAPID, grip=grip).run(3.5, 1)
            late = [p for t, p, _, _ in rig.trace if t > 102.5]
            self.assertTrue(rig.trigger.pulled, grip)
            self.assertLess(max(late) - min(late), 10, grip)

    def test_letting_go_ends_automatic_fire_and_returns(self):
        rig = Rig(RAPID).run(1, 1).run(0.6, None)
        self.assertFalse(rig.trigger.pulled)
        self.assertAlmostEqual(rig.pos, h.REST, delta=0.5)

    def test_a_squeeze_does_not_carry_over_to_a_new_gun(self):
        rig = Rig(PISTOL).run(0.5, 1)
        rig.want = h.parse(RAPID)
        self.assertEqual(rig.run(0.5, 1).trigger.pulls, 1)
        rig.run(0.5, None)
        self.assertEqual(rig.run(0.5, 1).trigger.pulls, 2)

    def test_rocket_recoil_does_not_refire(self):
        rig = Rig(ROCKET).run(0.3, 1)
        rig.kick()
        self.assertEqual(rig.run(1, 1).trigger.pulls, 1)

    def test_nothing_is_driven_past_rest_or_over_the_ceiling(self):
        for gun in (PISTOL, RAPID, ROCKET):
            rig = Rig({**gun, "motion": 9999, "high": 9999, "recoil": 999})
            for i in range(6):
                rig.kick(i)
                rig.run(0.3, 1 if i % 2 else None)
                self.assertLessEqual(rig.bus.v["Goal_Position"], h.REST)
            self.assertLessEqual(max(f for _, _, f, _ in rig.trace if f != 1000), h.MAX_MOTION)


class TestSafety(unittest.TestCase):
    def test_goes_limp_but_keeps_reading_when_warm_or_short_of_power(self):
        for bad in (dict(temp=52), dict(volts=38)):
            rig = Rig(PISTOL, **bad).run(0.3, 1)
            self.assertFalse(rig.bus.v.get("Torque_Enable"))
            self.assertEqual(rig.trigger.pulls, 1)

    def test_goes_limp_when_the_page_stops_asking(self):
        rig = Rig(PISTOL).run(0.3, None)
        self.assertEqual(rig.bus.v["Torque_Enable"], 1)
        rig.trigger.update(rig.want, h.STALE + 0.1, rig.now, rig.pos)
        self.assertEqual(rig.bus.v["Torque_Enable"], 0)
        self.assertEqual(rig.bus.v["Torque_Limit"], 1000)

    def test_bursts_without_a_break_never_trip_the_guard(self):
        rig = Rig(RAPID, grip=420)
        for _ in range(8):
            rig.run(4, 1).run(0.4, None)
            self.assertIsNone(rig.trigger.guard.reason)

    def test_the_spring_works_again_after_a_rest(self):
        rig = Rig(PISTOL).run(0.3, None)
        rig.bus.v["Present_Voltage"] = 38
        rig.run(1.2, 5)
        self.assertEqual(rig.bus.v["Torque_Enable"], 0)
        rig.bus.v["Present_Voltage"] = 51
        rig.bus.v["Goal_Position"] = 5.0  # whatever the servo was left with
        rig.run(8, None)
        self.assertAlmostEqual(rig.pos, h.REST, delta=1)

    def test_wrist_is_limp_unless_shaken_and_stops_by_itself(self):
        bus = Motor()
        wrist = h.Wrist(bus)
        wrist.update(h.parse({}), 0, 100, 5)
        self.assertNotIn("Torque_Enable", bus.v)
        goals = []
        for i in range(600):
            wrist.update(h.parse({"wrist": 99}), 0, 100 + i * DT, 5)
            goals.append(bus.v["Goal_Position"])
        self.assertLessEqual(max(abs(g - 5) for g in goals), h.WRIST_MAX)
        self.assertEqual(bus.v["Torque_Enable"], 0)


class Joints:
    """The arm's three parallel joints in a hand: pushed by their motors, brought back by the arm holding them."""

    LAG = {"shoulder_lift": 0.055, "elbow_flex": 0.02, "wrist_flex": 0.02}  # measured: how long each takes to start moving

    def __init__(self, grip=150, temp=30, pose=(-8.0, 46.0, 43.0)):
        self.home = dict(zip(recoil.JOINTS, pose))
        self.pose = dict(self.home)
        self.v = {j: {"Torque_Limit": 1000, "Max_Torque_Limit": 1000, "Torque_Enable": 0, "Goal_Position": 0.0, "Acceleration": 254,
                      "Present_Temperature": temp, "Present_Voltage": 51} for j in self.pose}
        self.powered = dict.fromkeys(self.pose, 0.0)
        self.grip, self.now = grip, 100.0
        self.kick, self.want, self.trace = h.Kick(self), h.parse({}), []

    def read(self, name, motor, normalize=True):
        return self.v[motor].get(name, 0)

    def sync_write(self, name, values, normalize=True):
        for j, value in values.items():
            if name != "Goal_Position" or self.v[j]["Torque_Enable"]:  # a servo that is off ignores a goal
                self.v[j][name] = value

    def shoot(self, n, **shape):
        self.want = h.parse({**shape, "jolt": n})

    def run(self, seconds, **kw):
        for _ in range(round(seconds / DT)):
            self.now += DT
            self.kick.update(self.want, kw.get("age", 0), self.now, dict(self.pose), kw.get("hold", False))
            for j, v in self.v.items():
                self.powered[j] = self.powered[j] + DT if v["Torque_Enable"] else 0.0
                on = self.powered[j] > self.LAG[j]
                push = max(-v["Torque_Limit"], min(v["Torque_Limit"], (v["Goal_Position"] - self.pose[j]) * 60)) if on else 0
                back = max(-self.grip, min(self.grip, (self.home[j] - self.pose[j]) * 60))
                self.pose[j] += (push + back) * 0.004
            self.trace.append((self.now, dict(self.pose), {j: v["Torque_Enable"] * v["Torque_Limit"] for j, v in self.v.items()}))
        return self

    def nose(self):
        """How far the gun points above where it started, at each step."""
        return [sum(self.home.values()) - sum(p.values()) for _, p, _ in self.trace]


HEAVY = dict(nose=12, back=8, lift_force=850, lift_push=0.15)
TAP = dict(nose=6, back=3, lift_force=700, lift_push=0.09)
AUTO = dict(nose=3, back=1, lift_force=520, lift_push=0.06)
POSES = ((-8, 46, 43), (-60, 75, 35), (-64, 83, 40), (-95, 81, 58), (-42, 76, 24))


class TestRecoil(unittest.TestCase):
    def test_the_nose_rises_as_asked_and_at_once(self):
        for pose in POSES:
            for nose, back in ((3, 1), (6, 3), (12, 8)):
                turn = recoil.solve(pose, back / 1000, 0, nose, h.LIFT_MAX)
                self.assertAlmostEqual(recoil.result(pose, turn)[2], nose, delta=nose * 0.1)
                self.assertGreater(-(turn[1] + turn[2]), nose * 0.3, (pose, turn))  # before the slow shoulder joins in

    def test_it_does_not_lunge_forward_like_a_plain_wrist_and_elbow_kick(self):
        for pose in ((-8, 46, 43), (-60, 75, 35), (-64, 83, 40), (-42, 76, 24)):  # where it is played; folded right back it can't
            turn = recoil.solve(pose, 0.008, 0, 12, h.LIFT_MAX)
            plain = recoil.result(pose, (0, -5.7, -6.3))
            self.assertGreater(recoil.result(pose, turn)[0], plain[0] + 0.004, pose)

    def test_no_joint_is_asked_for_more_than_the_limit_even_when_straight(self):
        for pose in ((0, -90, 0), (0, -76, 0), (-100, 95, 90), (90, -90, 90)):
            self.assertLessEqual(max(abs(recoil.solve(pose, 0.012, 0, 14, 14))), 14.001)


class TestKick(unittest.TestCase):
    def test_throws_the_nose_up_then_goes_limp_and_comes_back(self):
        for shape, least in ((AUTO, 1.5), (TAP, 3.5), (HEAVY, 7)):
            rig = Joints().run(0.1)
            rig.shoot(1, **shape)
            rig.run(0.6)
            self.assertTrue(least < max(rig.nose()) < 2.2 * shape["nose"], max(rig.nose()))
            self.assertGreater(min(rig.nose()), -1.5, "the nose dipped")
            self.assertLessEqual(max(sum(f > 0 for f in fs) for fs in zip(*(e.values() for _, _, e in rig.trace))) * DT, h.LIFT_PUSH)
            self.assertAlmostEqual(rig.nose()[-1], 0, delta=1)
            self.assertEqual({v["Torque_Limit"] for v in rig.v.values()}, {1000})

    def test_opening_the_page_or_no_shape_does_not_kick(self):
        rig = Joints()
        rig.shoot(7, **HEAVY)
        rig.run(0.2)
        rig.shoot(8)
        rig.run(0.2)
        self.assertEqual(sum(sum(e.values()) for _, _, e in rig.trace), 0)

    def test_ceilings_hold_against_a_stuck_arm(self):
        rig = Joints(grip=5000).run(0.1)
        rig.shoot(1, nose=999, back=999, lift_force=9999, lift_push=99)
        rig.run(1)
        for j in recoil.JOINTS:
            self.assertLessEqual(sum(e[j] > 0 for _, _, e in rig.trace) * DT, h.LIFT_PUSH + 2 * DT)
        self.assertLessEqual(max(sum(e.values()) for _, _, e in rig.trace), h.LIFT_POWER + 3)

    def test_never_aims_past_the_end_stops(self):
        rig = Joints(pose=(-89.0, 80.0, -88.0)).run(0.1)
        rig.shoot(1, **HEAVY)
        rig.run(0.3)
        self.assertGreaterEqual(min(v["Goal_Position"] for v in rig.v.values()), -90)

    def test_limp_when_warm_held_or_stale(self):
        for rig, kw in ((Joints(temp=52), {}), (Joints(), {"hold": True}), (Joints(), {"age": 1})):
            rig.run(0.1, **kw)
            rig.shoot(1, **HEAVY)
            rig.run(0.3, **kw)
            self.assertEqual(sum(sum(e.values()) for _, _, e in rig.trace), 0)

    def test_stops_mid_kick_and_puts_the_settings_back(self):
        rig = Joints().run(0.1)
        rig.shoot(1, **HEAVY)
        rig.run(0.02)
        self.assertEqual(rig.v["shoulder_lift"]["Torque_Enable"], 1)
        rig.run(0.01, hold=True)
        self.assertEqual([v["Torque_Enable"] for v in rig.v.values()], [0, 0, 0])
        rig.kick.close()
        self.assertEqual({v["Acceleration"] for v in rig.v.values()}, {254})

    def test_steady_fire_never_trips_the_guard(self):
        for shape, gap in ((TAP, 1 / 6), (AUTO, 1 / 6), (HEAVY, 0.75)):
            rig = Joints(grip=5000).run(0.1)
            for n in range(1, round(30 / gap)):
                rig.shoot(n, **shape)
                rig.run(gap)
                self.assertIsNone(rig.kick.reason, n * gap)

    def test_every_bullet_of_a_burst_kicks(self):
        rig = Joints().run(0.1)
        for n in range(1, 25):
            rig.shoot(n, **AUTO)
            start = len(rig.trace)
            rig.run(1 / 6)
            self.assertGreater(max(rig.nose()[start:]) - rig.nose()[start], 1, n)

    def test_aim_hardly_moves(self):
        rig = Joints().run(0.1)
        rig.shoot(1, **HEAVY)
        worst = 0
        for _ in range(50):
            pose = dict(rig.pose)
            rig.run(DT)
            worst = max(worst, abs(sum(pose.values()) - sum(rig.home.values()) - rig.kick.shift))
        self.assertLess(worst, max(rig.nose()) * 0.5)


if __name__ == "__main__":
    unittest.main()
