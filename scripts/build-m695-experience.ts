/**
 * M695 pre-freeze training experience build (CPU_LIVE). Runs ONLY on fixed public training seeds, before the
 * protocol freeze and before any held-out seed exists. Every core_ms it spends is recorded and later billed to
 * the held-out run as experience cost (amortized and fully charged). CI never runs this script.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { PLANE_BOUNDARY, PLANE_HONESTY_FOOTER, type LlmWorkload, type MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { HW_DIR, openblasCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { matrixProxy, measureM695 } from "../src/lib/optimization-intelligence-plane/m695-engine";
import { familyKey, llmFeatures, llmKeyFromPayload, matrixFeatures, type ExperienceEntry } from "../src/lib/optimization-intelligence-plane/m695-experience";
import { liveFingerprint, llmCandidate, llmCtxFit, matrixLeverSpace, measureHostProfile } from "../src/lib/optimization-intelligence-plane/m695-levers";
import { M695_BUDGETS, M695_MILESTONE, M695_TRAINING_RECEIPT_REL_PATH, M695_TRAINING_SEEDS } from "../src/lib/optimization-intelligence-plane/m695-protocol";

async function main(): Promise<void> {
  const startedAtUtc = new Date().toISOString();
  const loadStart = os.loadavg();
  const host = measureHostProfile();
  console.error(`[M695-train] host profile: ${JSON.stringify(host)}`);

  // Structural kernel library: compiled once per host. Billed (wall ms x 1 core; gcc is single-threaded).
  const k0 = performance.now();
  execFileSync("cc", ["-O3", "-std=c11", "-march=native", "-c", path.join(HW_DIR, "shiyan_struct_kernels.c"), "-o", path.join(HW_DIR, ".cache/shiyan_struct_kernels.o")], { stdio: "pipe" });
  const kernelCompileCoreMs = performance.now() - k0;
  execFileSync("bash", [path.join(HW_DIR, "build-m695.sh"), "--link-only"], { stdio: "pipe" });

  const entries: ExperienceEntry[] = [];
  const root = path.join("/tmp", `m695-train-${Date.now()}`);
  let matrixTrainingCoreMs = 0;
  const seed = M695_TRAINING_SEEDS[0];
  const train = deriveWorkloads(seed, "train");
  for (const w of train.filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel")) {
    const space = matrixLeverSpace(w, host);
    const px = await matrixProxy(w, space.candidates.map((c) => c.candidateId), path.join(root, w.workloadId, "proxy"));
    matrixTrainingCoreMs += px.costCoreMs;
    const ok = px.rows.filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    const fullIds = ok.slice(0, 3).map((r) => r.candidateId);
    const cands = fullIds.map((id) => space.candidates.find((c) => c.candidateId === id)!);
    const ob = openblasCandidate(w);
    if (ob) cands.push(ob);
    for (const c of cands) {
      const m = await measureM695(w, c, path.join(root, w.workloadId, "full"));
      matrixTrainingCoreMs += m.costMs;
      entries.push({
        entryId: `M695_TRAINING:${w.workloadId}:${c.candidateId}`,
        source: "M695_TRAINING",
        family: familyKey(w),
        level: "FAMILY",
        candidateKey: c.candidateId,
        features: matrixFeatures(w),
        fullCoreMs: m.costMs,
        measurementCostCoreMs: m.costMs,
        answerPassed: m.answerPassed && !m.disturbed,
      });
      console.error(`[M695-train] ${w.workloadId} ${c.candidateId} ${m.costMs.toFixed(2)} core_ms pass=${m.answerPassed}`);
    }
  }

  // Hierarchical (global-level) KV-context lever factor on ONE cheap model; transfers to others as a GLOBAL_LEVER entry.
  let llmLeverTrainingCoreMs = 0;
  const lw = train.find((x): x is LlmWorkload => x.family === "cpu_llm_inference" && x.modelId === "smol135-q4")!;
  const c0 = llmCandidate(1, "q8_0", 0);
  const cf = llmCandidate(1, "q8_0", llmCtxFit(lw));
  const ratios: number[] = [];
  for (let i = 0; i < M695_BUDGETS.llmLeverTrainingPairs; i++) {
    const order = i % 2 === 0 ? [c0, cf] : [cf, c0];
    const got: Record<string, number> = {};
    for (const c of order) {
      const m = await measureM695(lw, c, path.join(root, "llm-lever", String(i)));
      llmLeverTrainingCoreMs += m.costMs;
      entries.push({
        entryId: `M695_TRAINING:${lw.workloadId}:${c.candidateId}:${i}`,
        source: "M695_TRAINING",
        family: familyKey(lw),
        level: "FAMILY",
        candidateKey: llmKeyFromPayload(c.payload)!,
        features: llmFeatures(lw),
        fullCoreMs: m.costMs,
        measurementCostCoreMs: m.costMs,
        answerPassed: m.answerPassed && !m.disturbed,
      });
      if (m.answerPassed && !m.disturbed) got[c.candidateId] = m.costMs;
      console.error(`[M695-train] lever pair ${i} ${c.candidateId} ${m.costMs.toFixed(1)} core_ms pass=${m.answerPassed}`);
    }
    if (got[c0.candidateId] && got[cf.candidateId]) ratios.push(got[cf.candidateId]! / got[c0.candidateId]!);
  }
  if (ratios.length > 0) {
    entries.push({
      entryId: `M695_TRAINING:GLOBAL_LEVER:ctx_fit_over_ctx0`,
      source: "M695_TRAINING",
      family: familyKey(lw),
      level: "GLOBAL_LEVER",
      candidateKey: "ctx_fit_over_ctx0",
      features: { ratio: median(ratios), pairs: ratios.length, ctxFit: llmCtxFit(lw), modelId: lw.modelId },
      fullCoreMs: 0,
      measurementCostCoreMs: 0,
      answerPassed: true,
    });
  }

  const fp = liveFingerprint();
  const costs = {
    hostProfileCoreMs: Number(host.profileCostCoreMs.toFixed(3)),
    kernelCompileCoreMs: Number(kernelCompileCoreMs.toFixed(3)),
    matrixTrainingCoreMs: Number(matrixTrainingCoreMs.toFixed(3)),
    llmLeverTrainingCoreMs: Number(llmLeverTrainingCoreMs.toFixed(3)),
  };
  const body = {
    milestone: M695_MILESTONE,
    kind: "M695_PRE_FREEZE_TRAINING_EXPERIENCE",
    evidenceLabel: PLANE_BOUNDARY.substrate,
    trainingSeed: seed,
    heldOutSeedKnown: false,
    startedAtUtc,
    finishedAtUtc: new Date().toISOString(),
    host: {
      cpuModel: fp.cpuModel,
      cpuCount: fp.cpuCount,
      avx512f: fp.avx512f,
      openblas: fp.openblas,
      libxsmm: fp.libxsmm,
      llamaCliVersion: fp.llamaCliVersion,
      llamaPinsSha256: fp.llamaPinsSha256,
      modelSha256: fp.modelSha256,
      structuralKernelSourceSha256: fp.structuralKernelSourceSha256,
      matrixHarnessSourceSha256: fp.matrixHarnessSourceSha256,
      loadAvgStart: loadStart.map((x) => Number(x.toFixed(2))),
      loadAvgEnd: os.loadavg().map((x) => Number(x.toFixed(2))),
      sharedVmDisclosure: "Shared 8-vCPU Linux KVM VM; not an idle bare-metal host.",
    },
    hostProfile: host,
    costs,
    totalCostCoreMs: Number(Object.values(costs).reduce((s, x) => s + x, 0).toFixed(3)),
    llmCtxLeverRatios: ratios,
    entries,
    customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
    honestyFooter: PLANE_HONESTY_FOOTER,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), M695_TRAINING_RECEIPT_REL_PATH), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  console.log(JSON.stringify({ costs, totalCostCoreMs: body.totalCostCoreMs, entries: entries.length, ratios, receiptSha256: receipt.receiptSha256 }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
