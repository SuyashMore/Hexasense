# HexaSense

PlayStation-style haptic triggers on an SO-101 leader arm, with a first-person 3D shooter to use them.

**[How it works, with diagrams](https://suyashmore.github.io/hexasense/)**

![Arm Blaster](docs/img/blaster.jpg)

**Arm Blaster** runs in the browser with [three.js](https://threejs.org): aim by moving the arm, shoot by squeezing the gripper, and hold a rooftop landing pad against drones. The five guns are modelled in code, and the trigger on screen moves with the real one.

The haptics use only the arm's own Feetech STS3215 servos: the gripper motor is the trigger, wrist roll adds the rumble, and the shoulder, elbow and wrist-flex motors kick the whole gun: inverse kinematics picks the joint turns that make its nose rise.

## How it works

![The arm, the Python server and the browser game](docs/img/system.svg)

The motor side follows the finger and decides when a shot breaks; the game fires when told, so what you feel and what happens can't disagree.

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
| Squeeze the gripper | Shoot (the rocket launcher and automatic rifle need a full pull) |
| Hold, then let go | Charged blast (sidearm) |
| 1 / 2 / 3 | Chill / normal / wild |
| Q | Next gun |
| H, `-`, `=` | Haptics on/off, weaker, stronger |
| T | Tuning sliders: arm recoil for each gun, trigger resistance, trigger recoil, rumble |
| K | Arm recoil on/off |
| U, I | Start from where the arm is now, or from the standard position |
| R, `[`, `]` | Recentre, aim speed |
| P | Pause |

Each server run records the session to `runs/arm_blaster_log.jsonl`, overwriting the last one, for debugging trigger behaviour.

## Code

| File | What it does |
|---|---|
| `hexasense/haptics.py` | Trigger feel, recoil, ticking, wrist shake, arm kick and the motor guards |
| `hexasense/recoil.py` | The inverse kinematics: a kick of the gun turned into joint turns |
| `hexasense/game.py` | Reads and drives the arm, serves the game on this computer only |
| `hexasense/web/arm.js` | How each gun feels: the table to tune |
| `hexasense/web/guns.js`, `kit.js` | The gun models and the small modelling kit they are built with |
| `hexasense/web/main.js`, `world.js`, `fx.js`, `sound.js` | The game, the city and drones, effects, sound |
| `hexasense/web/three/` | three.js 0.188 (MIT), included so the game works offline |

Tests run without an arm: `python -m unittest discover tests`. Redraw the diagrams with `python tools/make_diagrams.py`.

## Status

Work in progress. The 3D version and its new trigger logic have been played for a few rounds on one real arm. The arm recoil has been measured and played with on it.
