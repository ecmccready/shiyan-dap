#!/usr/bin/env python3
"""Convert an Isaac-style or MuJoCo/LIBERO rollout JSONL into LeRobot JSONL.

LeRobot JSONL is the interchange format for POST /api/v1/trajectory/ingest.
This script does not run Isaac Lab, MuJoCo, or LIBERO. A missing contact wrench
is an error. Do not fill it with zeros.

Isaac-style columns (one JSON object per line):

  sim_time, joint_pos, ee_pos, ee_quat_wxyz, contact_forces, action, reward, done

MuJoCo / LIBERO columns, when that is the export you have:

  timestamp or sim_time
  robot0_joint_pos
  robot0_eef_pos and robot0_eef_quat (xyzw unless --quat-order wxyz)
  robot0_contact_forces
  action
  reward

  python3 scripts/isaaclab-to-jsonl.py rollout.jsonl > lerobot.jsonl
  python3 scripts/isaaclab-to-jsonl.py --quat-order xyzw libero.jsonl > lerobot.jsonl

Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
"""

from __future__ import annotations

import argparse
import json
import sys


def first(obj: dict, keys: list[str]):
    for key in keys:
        if key in obj:
            return obj[key]
    return None


def as_numbers(value, path: str) -> list[float]:
    if not isinstance(value, list) or not value:
        raise SystemExit(f"{path} must be a non-empty array of finite numbers")
    out = []
    for item in value:
        if isinstance(item, bool) or not isinstance(item, (int, float)):
            raise SystemExit(f"{path} must contain only finite numbers")
        out.append(item)
    return out


def convert_row(obj: dict, quat_order: str) -> dict:
    if "fixture_label" in obj and "joint_pos" not in obj and "robot0_joint_pos" not in obj:
        return obj
    joints = first(obj, ["joint_pos", "robot0_joint_pos"])
    ee_pos = first(obj, ["ee_pos", "robot0_eef_pos"])
    quat = first(obj, ["ee_quat_wxyz", "robot0_eef_quat"])
    forces = first(obj, ["contact_forces", "robot0_contact_forces"])
    action = first(obj, ["action"])
    reward = first(obj, ["reward", "next.reward"])
    stamp = first(obj, ["sim_time", "timestamp"])
    if joints is None:
        raise SystemExit("joint_pos or robot0_joint_pos is required")
    if ee_pos is None:
        raise SystemExit("ee_pos or robot0_eef_pos is required")
    if quat is None:
        raise SystemExit("a quaternion is required")
    if forces is None:
        raise SystemExit("contact_forces is required. Do not fill a missing wrench with zeros.")
    if action is None:
        raise SystemExit("action is required")
    if reward is None:
        raise SystemExit("reward is required")
    if stamp is None:
        raise SystemExit("sim_time or timestamp is required")
    ee_pos = as_numbers(ee_pos, "ee_pos")
    quat = as_numbers(quat, "quaternion")
    if len(ee_pos) != 3 or len(quat) != 4:
        raise SystemExit("end-effector position must have length 3 and quaternion length 4")
    if quat_order == "xyzw":
        quat = [quat[3], quat[0], quat[1], quat[2]]
    elif quat_order != "wxyz":
        raise SystemExit("quat order must be wxyz or xyzw")
    record = {
        "action": as_numbers(action, "action"),
        "next.done": obj.get("done", obj.get("next.done")),
        "next.reward": reward,
        "observation.contact_forces": as_numbers(forces, "contact_forces"),
        "observation.end_effector_pose": ee_pos + quat,
        "observation.state": as_numbers(joints, "joint_pos"),
        "timestamp": stamp,
    }
    for key in ("episode_index", "fixture_label", "frame_index", "intervention_flag", "policy", "synthetic"):
        if key in obj:
            record[key] = obj[key]
    if record["next.done"] is None:
        del record["next.done"]
    return record


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert Isaac-style or MuJoCo/LIBERO JSONL to LeRobot JSONL.")
    parser.add_argument("path", help="Input JSONL path")
    parser.add_argument("--quat-order", choices=("wxyz", "xyzw"), default="wxyz")
    args = parser.parse_args()
    with open(args.path, encoding="utf-8") as handle:
        for line in handle:
            stripped = line.strip()
            if not stripped:
                continue
            obj = json.loads(stripped)
            if not isinstance(obj, dict):
                raise SystemExit("Each JSONL row must be an object")
            print(json.dumps(convert_row(obj, args.quat_order), sort_keys=True, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
