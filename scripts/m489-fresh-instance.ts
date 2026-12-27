/**
 * M489 fresh-instance paired A/B runner.
 * A new process reloads the sealed experience artifact, then runs Arm A
 * (cold start) and Arm B (persisted experience) on the supplied intake.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  isIntakeRejection,
  runPairedColdStartAndPersisted,
  validateWorkloadIntake,
} from "../src/lib/aethel-asset/m489-portable-experience-eval";

function main(): void {
  const experiencePath = process.argv[2];
  const intakePath = process.argv[3];
  const outPath = process.argv[4];
  if (!experiencePath || !intakePath || !outPath) {
    throw new Error("usage: m489-fresh-instance.ts <experiencePath> <intakePath> <outPath>");
  }
  const sealedJson = readFileSync(experiencePath, "utf8");
  const intakeRaw: unknown = JSON.parse(readFileSync(intakePath, "utf8"));
  const intake = validateWorkloadIntake(intakeRaw);
  if (isIntakeRejection(intake)) {
    throw new Error("M489: fresh instance rejected intake: " + intake.reasons.join("; "));
  }
  const paired = runPairedColdStartAndPersisted(sealedJson, intake.workloads, intake.measuredRepeats);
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
