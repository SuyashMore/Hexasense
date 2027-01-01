# HexaSense

HexaSense turns an SO-101 leader arm into a haptic game controller. You aim by moving the arm, and its own servos push back: the trigger resists and snaps, the wrist rumbles, and the whole arm kicks when you fire. No extra hardware.

Inspired by the PS5 controller's adaptive triggers, but for a whole arm.

![Line animation: the arm aims, its trigger resists and gives way, its wrist rumbles, and the whole arm recoils](docs/img/film.webp)

**[Try it on the site](https://suyashmore.github.io/Hexasense/)**: fire the kicks and squeeze the triggers yourself, no arm needed.

[![The real arm firing, with the motors that push marked on it, the trigger reading and the gameplay](docs/img/real.webp)](https://suyashmore.github.io/Hexasense/#real)

The sub machine gun and the shotgun on the real arm, slowed 7× and 5×. Orange: the trigger motor pushes. Blue: the arm kicks, drawn 3× larger than it moved. [See all five behaviours](https://suyashmore.github.io/Hexasense/#real).

![Arm Blaster](docs/img/blaster.jpg)

**[Play it in your browser](https://suyashmore.github.io/Hexasense/#game)** with a mouse or a finger; no arm needed.

**Arm Blaster** runs in the browser with [three.js](https://threejs.org): aim by moving the arm, shoot by squeezing the gripper, and hold a rooftop landing pad against drones. The five guns are modelled in code, and the trigger on screen moves with the real one.

## What you feel

| Effect | Motors | How it works |
|---|---|---|
| Trigger | Gripper (the trigger on a leader arm) | A light spring, rising resistance, a snap as the shot breaks, a tick for every bullet |
| Rumble | Wrist roll | A small shake for beams, blasts and hits |
| Recoil | Shoulder, elbow, wrist flex | Inverse kinematics finds the joint turns that throw the gun's nose up from the pose you are holding |

The base motor is never powered. All six joints are read, for aiming.

## How it works

![The arm, the Python server and the browser game](docs/img/system.svg)

The motor side follows the finger and decides when a shot breaks; the game fires when told, so what you feel and what happens can't disagree.

**Trigger.** The gripper servo is asked to sit at its rest position, and its force limit decides how hard it insists. Changing that limit as you squeeze makes the resistance, the wall and the snap.

![Trigger force curves](docs/img/trigger-curves.svg)

**Recoil.** The joints are limp while you aim. Each shot powers them for a fraction of a second, they stop after a few degrees, and your hand brings the gun back. The game takes the kick out of your aim.

![Side view of a rocket's recoil: the launcher above, and the arm making the same kick below](docs/img/recoil.webp)

A rocket's kick on the gun and on the arm, at a quarter of real speed and drawn 2.5× larger. The blue outline is where it aims; your hand holds some of it back.

## Guardrails

| Guard | Limit |
|---|---|
| A motor goes limp for at least 5 seconds | At 50 °C, about 0.65 A over a second, 25% of full force over 8 seconds, a supply outside 4.2 to 6 V, or any fault it reports |
| Kicks stay short | At most 0.18 seconds and 14° for any joint |
| Power is shared | One joint limit for the three arm motors |
| Starts only in position | The round waits for a comfortable pose, and stops if you leave it |
| Goes limp when left | The trigger lets go after 0.7 seconds without word from the game |
| Nothing permanent | Only volatile registers are written; the servos' own protection settings are not changed |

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

The limits are in `hexasense/haptics.py`. They have been tuned on one 5 V leader arm. Check them before using other hardware.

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
| `docs/play/` | The same game for the website, copied there by `tools/make_play.py` |
| `hexasense/web/three/` | three.js 0.188 (MIT), included so the game works offline |
| `docs/` | The site. Its line drawings come from `tools/make_wireframes.py` |

Tests run without an arm: `python -m unittest discover tests`. Redraw the diagrams with `python tools/make_diagrams.py`, and film the animations again with `python tools/make_loops.py`. After editing `docs/site`, run `python tools/stamp_site.py` so browsers fetch the change.

## Status

Work in progress. It has been played for several rounds, on one real arm.

## Licence

[MIT](LICENSE). Two parts keep their own: three.js in `hexasense/web/three/` (MIT, its authors), and the arm drawing data in `docs/site/arm.*`, made from TheRobotStudio's model below (Apache 2.0).

The arm in the drawings is made from TheRobotStudio's [SO-101 model](https://github.com/TheRobotStudio/SO-ARM100) (Apache 2.0).

A hobby project, not affiliated with Sony. PlayStation and DualSense are trademarks of Sony.
