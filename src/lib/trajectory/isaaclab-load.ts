/**
 * Server loader for the committed Isaac Lab fixture.
 * Re-simulates from the prereg, re-parses the LeRobot log, and recomputes the pack.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 */
import {
  ISAAC_EVIDENCE_JSON,
  ISAAC_EVIDENCE_SHA256,
  ISAAC_LEROBOT_JSONL,
  ISAAC_PREREG_TEXT,
} from "./isaaclab-fixture-text";
import {
  canonicalFromLerobot,
  independentVerify,
  parseIsaacPrereg,
  sha256Text,
  simulateIsaacFixture,
  viewFromEvidence,
  type IsaacEvidence,
} from "./isaaclab";
import type { IsaacView } from "./isaaclab-rule";

export function loadIsaacView(): IsaacView {
  if (sha256Text(ISAAC_EVIDENCE_JSON) !== ISAAC_EVIDENCE_SHA256) {
    throw new Error("Embedded evidence text does not match its SHA-256");
  }
  const prereg = parseIsaacPrereg(JSON.parse(ISAAC_PREREG_TEXT) as unknown);
  const artifacts = simulateIsaacFixture(prereg);
  if (artifacts.lerobot !== ISAAC_LEROBOT_JSONL) {
    throw new Error("Embedded LeRobot log is not the regeneration of the prereg");
  }
  const verified = independentVerify(ISAAC_PREREG_TEXT, prereg, artifacts, ISAAC_EVIDENCE_JSON);
  const evidence = JSON.parse(ISAAC_EVIDENCE_JSON) as IsaacEvidence;
  return viewFromEvidence(evidence, verified.evidence_sha256, canonicalFromLerobot(artifacts.lerobot), verified.schema_steps);
}
