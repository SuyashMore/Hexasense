# HexaSense

PlayStation-style haptic triggers on an SO-101 leader arm, with a shooting game to use them.

**[How it works, with diagrams](https://suyashmore.github.io/hexasense/)**

![Arm Blaster](docs/img/blaster.png)

- **Arm Blaster**: aim by moving the arm, shoot by squeezing the gripper. Each gun feels different: a wall-then-snap pistol, recoil on rockets and rapid fire, rising resistance and a wrist rumble on the laser.

The haptics use only the arm's own Feetech STS3215 servos: the gripper motor is the trigger, and wrist roll adds the rumble.

## How it works

![The arm, the Python server and the browser game](docs/img/system.svg)

The gripper servo is asked to sit at its rest position, and its force limit decides how hard it insists: a light spring, rising resistance, a sudden drop for the click, and a brief move of the target for recoil.

![Trigger force curves](docs/img/trigger-curves.svg)

## Safety

This drives real motors. Keep the arm clear while it runs, and stop the server (Ctrl+C) before teleoperating or recording, since it holds the arm's port.

The software guard in `hexasense/haptics.py` rests a motor when it runs warm, draws high current, works too hard for too long, sees an out-of-range supply voltage or reports a fault. It writes only volatile registers; the servos' own stored protection settings are not changed.

It has been tuned on one 5 V leader arm. Check the limits before using it on other hardware.

## Setup

You need a calibrated SO-101 leader arm and an environment with [LeRobot](https://github.com/huggingface/lerobot) installed, including Feetech support.

```bash
export LEADER_PORT=/dev/tty.usbmodemXXXX   # your arm's port; lerobot-find-port shows it
export LEADER_ID=leader                    # the id you calibrated it under
```

Run from the repository root, in that environment:

```bash
python -m hexasense.game
```

Then open http://localhost:8790. Without an arm, the game still runs on the keyboard or mouse.

## Arm Blaster controls

| Input | Action |
|---|---|
| Move the arm | Aim |
| Squeeze the gripper | Shoot (rockets and rapid fire need a full pull) |
| Hold, then open | Mega blast (pistol) |
| 1 / 2 / 3 | Chill / normal / wild |
| Q | Next gun |
| H, `-`, `=` | Haptics on/off, weaker, stronger |
| R, `[`, `]` | Recentre, aim speed |
| P | Pause |

Each server run records the session to `runs/arm_blaster_log.jsonl`, overwriting the last one, for debugging trigger behaviour.

## Status

Work in progress. Rapid-fire recoil is still being tuned, and the latest change to it has not been tried on the real trigger.
