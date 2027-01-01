"""The SO-101 leader arm: its port, calibration and joint names. Needs an environment with LeRobot installed."""

import json
import os
from pathlib import Path

from lerobot.motors import Motor, MotorCalibration, MotorNormMode, SerialMotorsBus

JOINTS = ["shoulder_pan", "shoulder_lift", "elbow_flex", "wrist_flex", "wrist_roll", "gripper"]
# Set LEADER_PORT to your arm's serial port (`lerobot-find-port` shows it), and LEADER_ID if you calibrated under another id.
PORT = os.environ.get("LEADER_PORT", "/dev/tty.usbmodem5C931314921")
CALIBRATION = (Path.home() / ".cache/huggingface/lerobot/calibration/teleoperators/so_leader"  # where LeRobot reads it
               / f"{os.environ.get('LEADER_ID', 'leader')}.json")


def open_bus():
    """A connected, calibrated bus for the leader. Nothing is written to the motors."""
    calibration = {k: MotorCalibration(**v) for k, v in json.loads(CALIBRATION.read_text()).items()}
    motors = {j: Motor(i + 1, "sts3215", MotorNormMode.RANGE_0_100 if j == "gripper" else MotorNormMode.DEGREES)
              for i, j in enumerate(JOINTS)}
    bus = SerialMotorsBus(port=PORT, motors=motors, calibration=calibration)
    bus.connect(handshake=False)
    return bus


def read(bus):
    """Joint angles in degrees, and the gripper's opening in 0..100."""
    return bus.sync_read("Present_Position", num_retry=2)
