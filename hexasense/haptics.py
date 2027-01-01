"""Force feedback on the leader's trigger: its own servo (the gripper) as a gun trigger, a small shake of
the wrist, and a kick of the whole gun from the shoulder, elbow and wrist-flex servos.

The page describes a gun: resistance from `low` to `high` up to the break point `pull`, then `after`, an optional
recoil and ticking. The pull itself is followed here, at the motor's own rate, and this side alone decides when the shot
breaks; the page fires when told. So what the finger feels and what the gun does cannot disagree.

Only volatile registers are written, and the motors go limp when the page stops asking, when one runs warm or works too
hard, and when the server stops.
"""

from hexasense import recoil

MAX_MOTION = 750     # of the servo's 1000: ceiling for anything that moves the trigger
MAX_FORCE = 200      # the most a gun may add to the spring (the wall before a shot)
SNAP_FORCE, SNAP_TIME, SNAP_TRAVEL = 250, 0.05, 6.0  # the give as the shot breaks
SPRING = 70          # always on: 50 did not bring the trigger back, 60 only just
REST = 22.0          # where it returns to (0 closed, 100 open); nothing ever drives it past this
MAX_TICKING = 4.0    # seconds of automatic-fire ticking in one pull
MAX_SHAKING = 4.0    # seconds of continuous wrist shake
TICK = 11.0          # how far (0..100) a tick aims; what it is held to is TICK_TRAVEL
TICK_TRAVEL = 4.5    # how far a tick should really move the trigger, whatever the grip
TICK_PUSH = 0.45     # share of each tick spent pushing; the finger brings it back in the rest
TICK_MIN = 380       # a loose grip gets ticks this soft
SETTLE = 0.12        # seconds after a recoil before the trigger is read again: the kick is not the finger
LET_GO = 0.2         # seconds a full-pull trigger must stay open to count as let go
OPEN_ROOM = 12.0     # how far above `full` still counts as held
# Protection, tighter than the servo's own (80 C, about 2 A, overload), which stays as it was.
MAX_TEMP, COOL_TEMP = 50, 45   # degrees C: rest at the first, resume at the second
MAX_CURRENT = 100              # about 0.65 A (units of 6.5 mA), averaged over a second
MAX_EFFORT = 0.25              # share of full force, averaged over EFFORT_TIME
EFFORT_TIME = 8.0              # seconds
MIN_VOLTS, MAX_VOLTS = 42, 60  # tenths of a volt: the leader runs on 5 V
COOLDOWN = 5.0                 # seconds limp after a trip
WRIST_MAX = 4.0      # degrees either side: a small shake, never a swing
WRIST_FORCE = 380    # of 1000
LIFT_MAX = 14.0      # degrees a kick may turn any joint
LIFT_FORCE = 850     # of 1000: the most a kick may ask of a joint
LIFT_POWER = 1100    # of 1000 each: what the three joints may use together. All motors at once pulled the supply down to 4.1 V
LIFT_TRIGGER = 500   # the trigger's own ceiling while they push
LIFT_PUSH = 0.18     # seconds: the longest a kick may push
LIFT_REACH = 12.0    # degrees past the end of its turn a joint aims, so it pushes at full force all the way
LIFT_CUT = 0.8       # share of its turn at which a joint is let go; it coasts the rest
LIFT_GAP = 0.03      # seconds limp between kicks, at least
LIFT_BUDGET = 0.22   # a joint this close to MAX_EFFORT skips kicks until it has recovered, rather than trip the guard
TICK_EASE = 0.15     # trigger effort from which ticks soften, so a long burst fades a little instead of tripping the guard
STALE = 0.7          # seconds without a request from the page before the trigger goes limp
OFF = {"gun": 0, "low": 0, "high": 0, "after": 0, "wall": 0.0, "pull": 9.0, "full": 0.0, "snap": 0, "pulse": 0.0, "motion": 0,
       "kick": 0, "recoil": 0.0, "push": 0.1, "wrist": 0.0, "hz": 8.0,
       "jolt": 0, "nose": 0.0, "back": 0.0, "lift_force": 0, "lift_push": 0.06, "travel": TICK_TRAVEL}


def clamp(value, lo, hi):
    return min(hi, max(lo, value))


def parse(data):
    """A page's request with every number forced into its safe range."""
    def num(key, lo, hi):
        return clamp(float(data.get(key, OFF[key])), lo, hi)

    return {"gun": int(data.get("gun", 0)), "kick": int(data.get("kick", 0)), "snap": int(bool(data.get("snap", 0))),
            **{k: int(num(k, 0, MAX_FORCE)) for k in ("low", "high", "after")}, "motion": int(num("motion", 0, MAX_MOTION)),
            "wall": num("wall", 0, 0.9), "pull": num("pull", 2, 20), "full": num("full", 0, 20), "pulse": num("pulse", 0, 12),
            "recoil": num("recoil", 0, 20), "push": num("push", 0.03, 0.25), "wrist": num("wrist", 0, WRIST_MAX), "hz": num("hz", 4, 12),
            "jolt": int(data.get("jolt", 0)), "nose": num("nose", 0, LIFT_MAX), "back": num("back", 0, 12),
            "lift_force": int(num("lift_force", 0, LIFT_FORCE)),
            "lift_push": num("lift_push", 0.03, LIFT_PUSH), "travel": num("travel", 2, 8)}


def switch_on(bus, goals):
    """Power motors toward `goals`. The goal goes out again after the power: a servo that is off often ignores one
    (8 of 12 times when measured), and then it sits there powered but still."""
    for name, values in (("Goal_Position", goals), ("Torque_Enable", dict.fromkeys(goals, 1)), ("Goal_Position", goals)):
        bus.sync_write(name, values, normalize=name == "Goal_Position")


class Guard:
    """Watches one powered servo and says why it must rest, or None. Any trip holds for COOLDOWN."""

    def __init__(self, bus, motor):
        self.bus, self.motor = bus, motor
        self.reason = None
        self.until = self.temp_at = self.current_at = 0.0
        self.last = None
        self.effort = self.current = 0.0
        self.temp = self.volts = 0

    def read(self, name):
        return self.bus.read(name, self.motor, normalize=False)

    def check(self, now, force):
        """`force` is what the motor has been allowed since the last call (0 when limp)."""
        dt = 0.0 if self.last is None else min(0.5, now - self.last)
        self.last = now
        self.effort += (force / 1000 - self.effort) * min(1.0, dt / EFFORT_TIME)
        why = None
        if now - self.current_at >= 0.1:
            step = min(1.0, now - self.current_at)
            self.current_at = now
            self.current += (abs(self.read("Present_Current")) - self.current) * step
        if now - self.temp_at >= 1:
            self.temp_at = now
            self.temp = self.read("Present_Temperature")
            volts = self.volts = self.read("Present_Voltage")
            if not MIN_VOLTS <= volts <= MAX_VOLTS:
                why = f"{volts / 10:.1f} V supply"
            elif self.read("Status"):
                why = "motor reports a fault"
        if self.temp >= MAX_TEMP or (self.reason == "warm" and self.temp > COOL_TEMP):
            why = "warm"
        elif self.current > MAX_CURRENT:
            why = "high current"
        elif self.effort > MAX_EFFORT:
            why = "working too hard"
        if why:
            self.reason, self.until = why, now + COOLDOWN
        elif now >= self.until:
            self.reason = None
        return self.reason

    def load(self):
        """How close to a trip, 0..1."""
        return 1.0 if self.reason else min(1.0, max(self.effort / MAX_EFFORT, self.current / MAX_CURRENT))

    def status(self, now):
        return {"load": round(self.load(), 2), "limp": self.reason, "left": round(max(0.0, self.until - now), 1) if self.reason else 0}


class Trigger:
    """`pulled` and `pulls` are the verdict the game fires on; they are kept up even while the motor is limp."""

    def __init__(self, bus):
        self.bus = bus
        self.limit_before = bus.read("Max_Torque_Limit", "gripper", normalize=False)  # what the servo itself starts with
        self.acceleration = bus.read("Acceleration", "gripper", normalize=False)
        bus.write("Acceleration", "gripper", 0, normalize=False)  # no slow ramp: a push starts in 23 ms instead of 55
        self.guard = Guard(bus, "gripper")
        self.ceiling = MAX_MOTION  # lowered while the arm kicks, to spare the supply
        self.on = False
        self.force = self.goal = None
        self.pulled, self.pulls = False, 0
        self.gun = self.kick = None
        self.blocked = False     # the gun changed mid-squeeze: that squeeze must not fire the new one
        self.edge = None         # where this pull started, or once pulled, the deepest it got
        self.open_since = None
        self.broke_at = 0.0
        self.kick_at, self.recoil, self.push, self.kick_from = -9.0, 0.0, 0.1, 0.0
        self.snap_until = 0.0
        self.tick_force = None   # learned from how far each tick really moved
        self.tick_low = self.tick_high = None
        self.tick_pushing = False

    def spent(self, now):
        """Held so long that moving effects should stop."""
        return self.pulled and now - self.broke_at > MAX_TICKING

    def update(self, want, age, now, position):
        resting = self.guard.check(now, self.force or 0)
        if age > STALE:
            self.pulled, self.edge, self.blocked = False, None, False
            self.off()
            return
        if want["gun"] != self.gun:
            self.blocked = self.gun is not None and position < REST - 5
            self.gun, self.pulled, self.edge, self.open_since, self.tick_force = want["gun"], False, position, None, None
        if self.kick is not None and want["kick"] != self.kick and not resting:
            self.kick_at, self.recoil, self.push, self.kick_from = now, want["recoil"], want["push"], position
        self.kick = want["kick"]
        was_pulled = self.pulled
        depth = self.follow(position, want, now)
        if self.pulled and not was_pulled:
            self.pulls += 1
            self.broke_at = now
            self.tick_low = self.tick_high = None
            if want["snap"]:
                self.snap_until = now + SNAP_TIME
        if resting or not (want["low"] or want["high"] or want["after"]):
            self.off()
            return
        self.drive(*self.feel(position, want, now, depth))

    def feel(self, position, want, now, depth):
        """The (goal, force) for this moment. At rest it is a spring toward REST plus the gun's own resistance."""
        if now < self.snap_until:  # the wall gives way: a short tug in the direction of the pull
            return position - SNAP_TRAVEL, SNAP_FORCE
        spring = SPRING + (want["after"] if self.pulled else want["low"] + (want["high"] - want["low"]) * depth)
        since = now - self.kick_at
        if since < self.push:  # a recoil hits at full force and dies away, so it ends without a second jolt
            fade = 1 - max(0.0, since / self.push - 0.6) / 0.4
            return self.kick_from + self.recoil, spring + (want["motion"] - spring) * fade
        ticking = self.pulled and want["pulse"] and now - self.broke_at < MAX_TICKING
        if ticking:
            phase = (now - self.broke_at) * want["pulse"] % 1  # counted from the break, so the first tick lands with the first bullet
            if phase < TICK_PUSH:
                if self.tick_high is not None and self.tick_low is not None and not self.tick_pushing:
                    self.learn(want)
                if self.tick_low is None:
                    self.tick_low = self.tick_high = position
                self.tick_pushing = True
                self.tick_high = max(self.tick_high, position)
                push = (self.tick_force or want["motion"]) - spring
                return self.tick_low + TICK, spring + max(0, push) * clamp((MAX_EFFORT - 0.015 - self.guard.effort) / (MAX_EFFORT - 0.015 - TICK_EASE), 0, 1)
            self.tick_pushing = False
            if self.tick_high is not None:
                self.tick_high = max(self.tick_high, position)  # it coasts on a little
        return REST, spring

    def learn(self, want):
        """Aim every tick at the same real travel: push harder against a firm grip, softer in a loose one."""
        moved = self.tick_high - self.tick_low
        self.tick_force = clamp((self.tick_force or want["motion"]) * clamp(want["travel"] / max(moved, 0.5), 0.8, 1.2), TICK_MIN, MAX_MOTION)
        self.tick_low = self.tick_high = None

    def follow(self, position, want, now):
        """Track the finger. Returns how far into the resistance it is, 0..1, and keeps `pulled` up to date."""
        kicking = now - self.kick_at < self.push + SETTLE
        if self.blocked:
            if position > REST - 5:
                self.blocked = False
            self.edge = position
            return 0.0
        pull, full = want["pull"], want["full"]
        if self.edge is None:
            self.edge = position
        if self.pulled:
            if kicking:                # the gun moved it, not the finger
                self.edge = position
            elif full:
                if position <= full + OPEN_ROOM:
                    self.open_since = None
                elif self.open_since is None:
                    self.open_since = now
                elif now - self.open_since > LET_GO:
                    self.pulled = False
            else:
                self.edge = min(self.edge, position)
                if position - self.edge > max(3.6, pull * 0.5) or position > REST - 3:
                    self.pulled = False
            if not self.pulled:
                self.edge, self.open_since = position, None
            return 0.0
        self.edge = min(max(self.edge, position), REST)  # a pull is counted from rest
        if full:
            depth = clamp((REST - position) / (REST - full), 0, 1)
            fired = position <= full
        else:
            depth = clamp((self.edge - position) / pull, 0, 1)
            fired = self.edge - position > pull
        if fired and not kicking:
            self.pulled, self.edge, self.open_since = True, position, None
            return 0.0
        wall = want["wall"]  # free travel first, then it stiffens
        return clamp((depth - wall) / (1 - wall), 0, 1) ** (2 if want["snap"] else 1)

    def drive(self, goal, force):
        goal, force = round(clamp(goal, 0, REST), 1), round(clamp(force, 0, self.ceiling))
        if force != self.force:
            self.bus.write("Torque_Limit", "gripper", force, normalize=False)
            self.force = force
        if not self.on:  # the limit is set first, so it can't start with a jerk at full force
            switch_on(self.bus, {"gripper": goal})
            self.on, self.goal = True, goal
        if goal != self.goal:
            self.bus.write("Goal_Position", "gripper", goal)
            self.goal = goal

    def off(self):
        if not self.on:
            return
        self.bus.write("Torque_Enable", "gripper", 0, normalize=False)
        self.bus.write("Torque_Limit", "gripper", self.limit_before, normalize=False)
        self.on, self.force, self.goal = False, None, None

    def close(self):
        self.off()
        self.bus.write("Acceleration", "gripper", self.acceleration, normalize=False)


class Wrist:
    """A small shake of the wrist-roll servo: beams, blasts and being hit. It is limp except while the page asks for it."""

    def __init__(self, bus):
        self.bus = bus
        self.limit_before = bus.read("Max_Torque_Limit", "wrist_roll", normalize=False)
        self.guard = Guard(bus, "wrist_roll")
        self.on = False
        self.home = 0.0
        self.since = None

    def update(self, want, age, now, position, hold=False):
        """`hold` waits for the arm's kick to finish: the rumble comes after it."""
        resting = self.guard.check(now, WRIST_FORCE if self.on else 0)
        size = want["wrist"]
        if not size or age > STALE:
            self.since = None
        elif self.since is None:
            self.since = now
        if resting or hold or self.since is None or now - self.since > MAX_SHAKING:
            self.off()
            return
        if not self.on:
            self.home = position
        self.home = clamp(self.home, position - WRIST_MAX - 1, position + WRIST_MAX + 1)  # turn the wrist and the centre comes along
        goal = self.home + (size if int(now * want["hz"] * 2) % 2 else -size)
        if not self.on:  # low limit and a goal at the present position before power, so it can't jump
            self.bus.write("Torque_Limit", "wrist_roll", WRIST_FORCE, normalize=False)
            self.bus.write("Goal_Position", "wrist_roll", position)
            self.bus.write("Torque_Enable", "wrist_roll", 1, normalize=False)
            self.on = True
        self.bus.write("Goal_Position", "wrist_roll", goal)

    def off(self):
        if not self.on:
            return
        self.bus.write("Torque_Enable", "wrist_roll", 0, normalize=False)
        self.bus.write("Torque_Limit", "wrist_roll", self.limit_before, normalize=False)
        self.on = False

    close = off


class Kick:
    """Recoil of the whole gun: back, with the nose rising. `recoil.solve` turns that into turns of the shoulder, elbow and wrist
    for the pose the arm is in.

    The joints are limp except for one short push per shot. Each stops when it has made its turn or the time is up, whichever
    is first, and the hand brings the gun back. `shift` is how far the kick has turned the gun, for the game to take out of
    the aim.
    """

    JOINTS = recoil.JOINTS
    SHARES = {"shoulder_lift": 1.0, "elbow_flex": 0.7, "wrist_flex": 0.7}  # of the force: the shoulder carries the arm

    def __init__(self, bus):
        self.bus = bus
        self.before = {j: {n: bus.read(n, j, normalize=False) for n in ("Max_Torque_Limit", "Acceleration")} for j in self.JOINTS}
        self.guards = {j: Guard(bus, j) for j in self.JOINTS}
        calibration = getattr(bus, "calibration", None) or {}
        self.stop = {j: (calibration[j].range_max - calibration[j].range_min) * 180 / 4096 - 3 if j in calibration else 90.0
                     for j in self.JOINTS}  # 3 degrees short of the joint's own end stops
        bus.sync_write("Acceleration", dict.fromkeys(self.JOINTS, 0), normalize=False)
        self.active = {}         # joint -> (where it started, degrees to turn, force)
        self.count = None
        self.until = self.ended = self.last = 0.0
        self.shift = self.shift_from = 0.0
        self.angle = None        # the three joints together (where the gun points), at the last look
        self.moved = None        # how far the latest kick raised the nose, for the log

    @property
    def reason(self):
        return next((g.reason for g in self.guards.values() if g.reason), None)

    def update(self, want, age, now, pose, hold=False):
        """`hold` keeps the joints limp: the trigger is resting, or has been held too long."""
        for j, guard in self.guards.items():
            guard.check(now, self.active[j][2] if j in self.active else 0)
        angle = sum(pose[j] for j in self.JOINTS)
        turned = 0.0 if self.angle is None else angle - self.angle
        fresh = self.count is not None and want["jolt"] != self.count
        self.count = want["jolt"]
        if age > STALE or hold or self.reason:
            self.limp(list(self.active), now)
        elif fresh and not self.active and now - self.ended >= LIFT_GAP:
            self.start(want, now, pose)
        elif self.active:
            self.shift += turned
            self.moved = round(self.shift_from - self.shift, 1)
            self.limp([j for j, (began, turn, _) in self.active.items()
                       if now >= self.until or (pose[j] - began) / turn >= LIFT_CUT], now)
        if not self.active:
            if now - self.ended < 0.08 or turned > 0:  # it coasts on a little, then the hand brings it back
                self.shift = min(0.0, self.shift + turned)
            self.shift *= max(0.0, 1 - min(0.1, now - self.last) / 0.4)  # whatever the hand leaves is eased into the aim
        self.last, self.angle = now, angle

    def start(self, want, now, pose):
        self.shift_from, self.until = self.shift, now + want["lift_push"]
        turns = recoil.solve([pose[j] for j in self.JOINTS], want["back"] / 1000, 0.0, want["nose"], LIFT_MAX)
        plan = {}
        for j, turn in zip(self.JOINTS, turns):
            end = clamp(pose[j] + turn, -self.stop[j], self.stop[j])
            if abs(end - pose[j]) < 0.6 or (end - pose[j]) * turn < 0 or self.guards[j].effort > LIFT_BUDGET:
                continue
            plan[j] = (pose[j], float(end - pose[j]), want["lift_force"] * self.SHARES[j])
        total = sum(force for *_, force in plan.values())
        if total < 1:
            return
        scale = min(1.0, LIFT_POWER / total)  # together they may not pull the supply down
        self.active = {j: (began, turn, round(force * scale)) for j, (began, turn, force) in plan.items()}
        goals = {j: clamp(began + turn + (LIFT_REACH if turn > 0 else -LIFT_REACH), -self.stop[j], self.stop[j])
                 for j, (began, turn, _) in self.active.items()}
        self.bus.sync_write("Torque_Limit", {j: force for j, (*_, force) in self.active.items()}, normalize=False)
        switch_on(self.bus, goals)

    def limp(self, joints, now):
        if not joints:
            return
        self.bus.sync_write("Torque_Enable", dict.fromkeys(joints, 0), normalize=False)
        self.bus.sync_write("Torque_Limit", {j: self.before[j]["Max_Torque_Limit"] for j in joints}, normalize=False)
        for j in joints:
            del self.active[j]
        self.ended = now

    def off(self):
        self.limp(list(self.active), self.last)

    def close(self):
        self.off()
        self.bus.sync_write("Torque_Enable", dict.fromkeys(self.JOINTS, 0), normalize=False)
        self.bus.sync_write("Acceleration", {j: b["Acceleration"] for j, b in self.before.items()}, normalize=False)
