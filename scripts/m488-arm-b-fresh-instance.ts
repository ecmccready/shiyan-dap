/**
 * M488 fresh-instance paired A/B runner.
 * A new process reloads persisted accumulated experience from disk, then runs
 * Arm A (cold-start, experience ignored) and Arm B (warm-start) on the same
 * host so the comparison is paired while still crossing a cold-restart boundary.
 */
import { writeFileSync } from "node:fs";
import { runPairedFreshInstanceAb } from "../src/lib/aethel-asset/m488-accumulated-experience-advantage";

function main(): void {
  const experiencePath = process.argv[2];
  const outPath = process.argv[3];
  const runIndex = Number(process.argv[4] ?? "1");
  if (!experiencePath || !outPath) {
    throw new Error("usage: m488-arm-b-fresh-instance.ts <experiencePath> <outPath> <runIndex>");
  }
  const result = runPairedFreshInstanceAb(experiencePath, runIndex);
  writeFileSync(
    outPath,
    JSON.stringify({
      pid: process.pid,
      runIndex,
      armA: result.armA,
      armB: result.armB,
    }),
    "utf8",
  );
}

main();
