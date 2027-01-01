/**
 * Build the M699 pre-freeze CPU_LIVE LLM training experience receipt on fixed public training seeds.
 * Never uses any held-out seed. Every measurement cost is recorded and billed in the held-out runner.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { LlmWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { measureHostProfile } from "../src/lib/optimization-intelligence-plane/m695-levers";
import { M695_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m695-protocol";
import { measureM699, type M699TrainingEntry, type M699TrainingReceipt } from "../src/lib/optimization-intelligence-plane/m699-engine";
import { liveM699Fingerprint, m699LlmLeverSpace } from "../src/lib/optimization-intelligence-plane/m699-levers";
import { M699_TRAINING_RECEIPT_REL_PATH, M699_TRAINING_SEEDS, M699_WORKLOAD_SCOPE } from "../src/lib/optimization-intelligence-plane/m699-protocol";

async function main(): Promise<void> {
  const hostProfile = measureHostProfile();
  const live = liveM699Fingerprint();
  const m695Receipt = JSON.parse(readFileSync(path.join(process.cwd(), M695_RECEIPT_REL_PATH), "utf8")) as {
    experience?: { components?: { historicalAdmittedMeasurementCoreMs?: number } };
  };
  const historicalAdmittedMeasurementCoreMs =
    m695Receipt.experience?.components?.historicalAdmittedMeasurementCoreMs ?? 0;

  const workDir = path.join("/tmp", "m699-training-build");
  mkdirSync(workDir, { recursive: true });

  const entries: M699TrainingEntry[] = [];
  let llmLeverTrainingCoreMs = 0;

  // Use M699_TRAINING_SEEDS[0] (fixed public seed) and measure top 3 structural configs per model:
  // (t=1, np=4, q8_0, c=fit), (t=1, np=2, q8_0, c=fit), (t=2, np=4, q8_0, c=fit).
  const seed = M699_TRAINING_SEEDS[0];
  const allowedModels = new Set<string>(M699_WORKLOAD_SCOPE.models);
  const workloads = deriveWorkloads(seed, "train").filter((w): w is LlmWorkload => w.family === "cpu_llm_inference" && allowedModels.has(w.modelId));

  for (const w of workloads) {
    const space = m699LlmLeverSpace(w, hostProfile);
    const picks = [
      space.candidates.find((c) => c.payload.threads === 1 && c.payload.np === 8 && c.payload.kv === "q8_0" && Number(c.payload.ctxPerSlot) > 0),
      space.candidates.find((c) => c.payload.threads === 1 && c.payload.np === 4 && c.payload.kv === "q8_0" && Number(c.payload.ctxPerSlot) > 0),
      space.candidates.find((c) => c.payload.threads === 2 && c.payload.np === 8 && c.payload.kv === "q8_0" && Number(c.payload.ctxPerSlot) > 0),
    ].filter((c): c is NonNullable<typeof c> => c !== undefined);

    for (let i = 0; i < picks.length; i++) {
      const c = picks[i]!;
      const m = await measureM699(w, c, path.join(workDir, w.workloadId), { tag: `tr-${i}` });
      llmLeverTrainingCoreMs += m.trialTotalCostCoreMs;
      entries.push({
        modelId: w.modelId,
        candidateId: c.candidateId,
        threads: Number(c.payload.threads),
        np: Number(c.payload.np),
        kv: String(c.payload.kv),
        ctxPerSlot: Number(c.payload.ctxPerSlot),
        perJobCoreMs: Number(m.costMs.toFixed(3)),
        perJobWallMs: Number(m.wallMs.toFixed(3)),
        startupCoreMs: Number(m.startupCoreMs.toFixed(3)),
        trialTotalCostCoreMs: Number(m.trialTotalCostCoreMs.toFixed(3)),
        answerPassed: m.answerPassed,
      });
      console.error(`[M699-TRAIN] ${w.modelId} ${c.candidateId} perJob=${m.costMs.toFixed(1)} startup=${m.startupCoreMs.toFixed(1)} pass=${m.answerPassed}`);
    }
  }

  const body = {
    milestone: "M699" as const,
    evidenceLabel: "CPU_LIVE" as const,
    trainingSeeds: [seed],
    hostProfile,
    liveFingerprint: live,
    entries,
    costs: {
      hostProfileCoreMs: hostProfile.profileCostCoreMs,
      llmLeverTrainingCoreMs: Number(llmLeverTrainingCoreMs.toFixed(3)),
      historicalAdmittedMeasurementCoreMs,
    },
    builtAtUtc: new Date().toISOString(),
  };
  const receipt: M699TrainingReceipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M699_TRAINING_RECEIPT_REL_PATH);
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log(`Wrote ${M699_TRAINING_RECEIPT_REL_PATH} (${entries.length} entries, llmLeverTrainingCoreMs=${llmLeverTrainingCoreMs.toFixed(1)}, sha=${receipt.receiptSha256})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
