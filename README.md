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

No build step and no `npm`: three.js is included. [Just want to play?](https://suyashmore.github.io/Hexasense/#game) The browser version needs no install.

Tested on macOS with Python 3.12. Linux should work; Windows is untested.

### Without an arm

You get the game on your own computer, with keyboard or mouse and no haptics. It needs Python 3 and NumPy.

```bash
git clone https://github.com/SuyashMore/Hexasense.git
cd Hexasense
python3 -m venv .venv
source .venv/bin/activate
pip install numpy
python -m hexasense.game
```

Then open http://localhost:8790. The terminal stays busy while the game runs; Ctrl+C stops it.

### With an SO-101 leader arm

You need an assembled leader arm (the 5 V one), with its motor IDs set as in LeRobot's [SO-101 guide](https://huggingface.co/docs/lerobot/so101), on USB and powered.

1. Get the code, if you haven't:

   ```bash
   git clone https://github.com/SuyashMore/Hexasense.git
   cd Hexasense
   ```

2. Install [LeRobot](https://github.com/huggingface/lerobot) with Feetech motor support, in an environment with Python 3.12 or newer:

   ```bash
   conda create -n lerobot python=3.12 -y
   conda activate lerobot
   pip install "lerobot[feetech]"
   ```

3. Find the arm's port:

   ```bash
   lerobot-find-port
   ```

   It looks like `/dev/tty.usbmodemXXXX` on macOS and `/dev/ttyACM0` on Linux. If Linux refuses to open it, add yourself to the port's group (usually `dialout`) and log in again.

4. Tell HexaSense the port and the arm's name, in the terminal you will run it from:

   ```bash
   export LEADER_PORT=/dev/tty.usbmodemXXXX   # your port from step 3
   export LEADER_ID=leader
   ```

5. Calibrate the arm. Skip this if you already have, and set `LEADER_ID` above to the id you used then.

   ```bash
   lerobot-calibrate --teleop.type=so101_leader --teleop.port=$LEADER_PORT --teleop.id=$LEADER_ID
   ```

6. Read [Safety](#safety), keep the arm clear, and start the game from the repository root:

   ```bash
   python -m hexasense.game
   ```

7. Open http://localhost:8790 and move the arm into the pose the screen shows. The round starts once you are there.

### If something fails

| What you see | What to do |
|---|---|
| A message about the `lerobot` environment, or a missing module | `conda activate lerobot`, then start the game again |
| The arm does not connect | Check power, USB and `LEADER_PORT`, and close anything else using the port, such as teleoperation or recording |
| A calibration file is not found | Run step 5, or set `LEADER_ID` to the id you calibrated under |
| `Address already in use` | Another copy is running, or use `python -m hexasense.game --port 8791` |
| A motor goes limp mid-game | A guard tripped. It comes back after at least 5 seconds |

## Arm Blaster controls

The arm recoil and the trigger's kick start at full strength. Hold the arm firmly. [Turn them down](#changing-how-it-feels) if it is too much.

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

## Changing how it feels

**While playing**, with the arm connected:

| Key | What it changes |
|---|---|
| T | Sliders for each gun's arm recoil, trigger resistance, the trigger's kick and wrist rumble. Pull the trigger to try them |
| `-` / `=` | All haptics weaker or stronger |
| K | Arm recoil off or on |
| H | All haptics off or on |

The browser remembers these. **Reset** in the T panel returns to the defaults. Arm recoil is already at its ceiling at 100%, so its sliders only soften it.

**In the code**, reload the page after editing `arm.js`, and restart the server after editing `haptics.py`:

| To change | Edit |
|---|---|
| A gun's arm recoil | `JOLT` in `hexasense/web/arm.js`: `nose` (degrees, up to 14), `back` (mm, up to 12), `lift_force` (up to 850), `lift_push` (seconds, up to 0.18) |
| A gun's trigger | `FEEL` in `hexasense/web/arm.js`: resistance (`low`, `high`, `after`), break point (`pull`) and the trigger's kick (`recoil`, `push`, `motion`) |
| The ceilings and motor protection | The constants at the top of `hexasense/haptics.py`. These protect the motors, so change them with care |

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
