/**
 * Fresh-process paired A/B runner. A new Node.js process reloads the sealed
 * experience artifact, then runs Arm A (cold start) and Arm B (persisted experience).
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  isIntakeRejection,
  runPairedColdStartAndPersisted,
  validateWorkloadIntake,
} from "./evaluator.mjs";

function main() {
  const experiencePath = process.argv[2];
  const intakePath = process.argv[3];
  const outPath = process.argv[4];
  if (!experiencePath || !intakePath || !outPath) {
    throw new Error("usage: fresh-instance.mjs <experiencePath> <intakePath> <outPath>");
  }
  const sealedJson = readFileSync(experiencePath, "utf8");
  const intakeRaw = JSON.parse(readFileSync(intakePath, "utf8"));
  const intake = validateWorkloadIntake(intakeRaw);
  if (isIntakeRejection(intake)) {
    throw new Error("M490: fresh instance rejected intake: " + intake.reasons.join("; "));
  }
  const paired = runPairedColdStartAndPersisted(sealedJson, intake.resolved, intake.measuredRepeats);
  writeFileSync(
    outPath,
    JSON.stringify({
      pid: process.pid,
      armA: paired.armA,
      armB: paired.armB,
    }),
    "utf8",
  );
}

main();
