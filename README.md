# HexaSense

HexaSense turns an SO-101 leader arm into a haptic game controller. You aim by moving the arm, and its own servos push back: the trigger resists and snaps, the wrist rumbles, and the whole arm kicks when you fire. No extra hardware.

![Line animation: the arm aims, its trigger resists and gives way, its wrist rumbles, and the whole arm recoils](docs/img/film.webp)

**[Try it on the site](https://suyashmore.github.io/Hexasense/)**: fire the kicks and squeeze the triggers yourself, no arm needed.

[![The real arm kicking in a player's hand, with the live trigger reading and the gameplay it controls](docs/img/real.webp)](https://suyashmore.github.io/Hexasense/#real)

The real arm, its trigger reading live, and the game it is playing. The last shot is slowed 4×. [Watch the whole clip](https://suyashmore.github.io/Hexasense/#real).

![Arm Blaster](docs/img/blaster.jpg)

**Arm Blaster** runs in the browser with [three.js](https://threejs.org): aim by moving the arm, shoot by squeezing the gripper, and hold a rooftop landing pad against drones. The five guns are modelled in code, and the trigger on screen moves with the real one.

## What you feel

| Effect | Motors | How it works |
|---|---|---|
| Trigger | Gripper | A light spring, rising resistance, a snap as the shot breaks, a tick for every bullet |
| Rumble | Wrist roll | A small shake for beams, blasts and hits |
| Recoil | Shoulder, elbow, wrist flex | Inverse kinematics finds the joint turns that throw the gun's nose up from the pose you are holding |

The base motor is never powered. All six joints are read, for aiming.

## How it works

![The arm, the Python server and the browser game](docs/img/system.svg)

The motor side follows the finger and decides when a shot breaks; the game fires when told, so what you feel and what happens can't disagree.

**Trigger.** The gripper servo is asked to sit at its rest position, and its force limit decides how hard it insists. Changing that limit as you squeeze makes the resistance, the wall and the snap.

![Trigger force curves](docs/img/trigger-curves.svg)

**Recoil.** The joints are limp while you aim. Each shot powers them for a fraction of a second, they stop after a few degrees, and your hand brings the gun back. The game takes the kick out of your aim.

![Side view of a rocket's recoil: the nose rises while shoulder, elbow and wrist turn](docs/img/recoil.webp)

A rocket's kick at a quarter of real speed. The blue outline is where it aims; your hand holds some of it back.

## Where it could go

Concept sketches. None of these is built.

| Worn for VR | A cockpit seat |
|---|---|
| ![Sketch: a player in a VR headset with an arm on each hip](docs/img/suit.webp) | ![Sketch: a seated player with an arm at each armrest](docs/img/seat.webp) |
| An arm on each hip follows your hands and pushes back | Stick and throttle that stiffen and shake |
| **Two hands** | **Touch from afar** |
| ![Sketch: two arms drawing a bow](docs/img/bow.webp) | ![Sketch: one gripper holds a ball and the other feels it](docs/img/touch.webp) |
| One arm is the bow, the other is the string | Feel what a second robot is gripping |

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

Each server run records the session to `runs/arm_blaster_log.jsonl`, overwriting the last one, for debugging the haptics.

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
| `docs/` | The site. Its line drawings come from `tools/make_wireframes.py` |

Tests run without an arm: `python -m unittest discover tests`. Redraw the diagrams with `python tools/make_diagrams.py`, and film the animations again with `python tools/make_loops.py`.

## Status

Work in progress. It has been played for several rounds, on one real arm.

The arm in the drawings is made from TheRobotStudio's [SO-101 model](https://github.com/TheRobotStudio/SO-ARM100) (Apache 2.0). It shows the follower's jaws; the leader has a handle and a trigger in their place.

A hobby project, not affiliated with Sony. PlayStation and DualSense are trademarks of Sony.
