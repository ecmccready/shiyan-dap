import { readFileSync } from "node:fs";
import path from "node:path";
// Bundled at build time so deployed servers render the committed receipt without reading repository files.
import committedM668Receipt from "./receipts/m668-heldout-kernel-receipt.json";
import {
  sha256Hex,
  type Verdict,
} from "@/lib/autonomous-heterogeneous-compute/m655-measured-protocol";
import {
  detectHostIsa,
  type HostIsaInfo,
  type KernelWorkloadShape,
} from "@/lib/autonomous-heterogeneous-compute/m666-kernel-generator";
import {
  M667_SEARCH_BUDGET,
  m667PolicySnapshot,
  type BaselineLibraryInfo,
  type WorkloadMeasuredComparison,
} from "@/lib/autonomous-heterogeneous-compute/m667-measured-kernel-search";

/**
 * M668 - Held-Out Measured Kernel Search Receipt Schema & Verifier.
 *
 * Strictly read-only verifier for CI and API/Studio surfaces. Never runs benchmarks
 * on import or during CI checks.
 */

export const M668_MILESTONE = "M668" as const;
export const M668_RECEIPT_REL_PATH =
  "src/lib/autonomous-heterogeneous-compute/receipts/m668-heldout-kernel-receipt.json" as const;

export const M668_INTEGRITY_NOTE =
  "SHA-256 hashes prove receipt integrity after sealing, NOT independent external validation." as const;

export interface M668HeldOutReceiptBody {
  readonly milestone: typeof M668_MILESTONE;
  readonly evidenceClass: "MEASURED_CPU_LIVE";
  readonly liveHardwareMeasured: true;
  readonly substrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly integrityNote: typeof M668_INTEGRITY_NOTE;
  readonly rerunCommand: "npx tsx scripts/run-m668-heldout-kernel-search.ts";
  readonly rerunDisclosure: string;
  readonly policy: ReturnType<typeof m667PolicySnapshot>;
  readonly policyCommittedAtUtc: string;
  readonly heldOutSeed: number;
  readonly seedDrawnAtUtc: string;
  readonly seedDrawnAfterPolicyHash: true;
  readonly host: {
    readonly isa: HostIsaInfo;
    readonly libraries: BaselineLibraryInfo;
    readonly osKernel: string;
  };
  readonly summary: {
    readonly workloadsEvaluated: number;
    readonly evolutionaryPromotedCount: number;
    readonly evolutionaryNotPromotedCount: number;
    readonly evolutionaryInconclusiveCount: number;
    readonly randomPromotedCount: number;
    readonly evolutionaryBeatRandomCount: number;
    readonly aaFalsePositivesCount: number;
    readonly overallOutcome: string;
  };
  readonly workloads: readonly WorkloadMeasuredComparison[];
}

export interface M668HeldOutReceipt extends M668HeldOutReceiptBody {
  readonly receiptSha256: string;
}

export function deriveHeldOutWorkloadsFromSeed(seed: number): readonly KernelWorkloadShape[] {
  let s = (seed >>> 0) || 1;
  const nextInt = (min: number, max: number): number => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return min + ((s >>> 0) % (max - min + 1));
  };

  // 4 unseen held-out shapes covering small (4..10) and medium-small (11..22)
  // across both batched_gemm and fused_gemm_bias_relu.
  const g1m = nextInt(4, 10);
  const g1n = nextInt(4, 10);
  const g1k = nextInt(4, 10);

  const g2m = nextInt(12, 22);
  const g2n = nextInt(12, 22);
  const g2k = nextInt(12, 22);

  const f1m = nextInt(4, 10);
  const f1n = nextInt(4, 10);
  const f1k = nextInt(4, 10);

  const f2m = nextInt(12, 22);
  const f2n = nextInt(12, 22);
  const f2k = nextInt(12, 22);

  return [
    {
      workloadId: `heldout-batched-gemm-${g1m}x${g1n}x${g1k}-seed${seed}`,
      family: "batched_gemm",
      m: g1m,
      n: g1n,
      k: g1k,
      batchCount: 16000,
    },
    {
      workloadId: `heldout-batched-gemm-${g2m}x${g2n}x${g2k}-seed${seed}`,
      family: "batched_gemm",
      m: g2m,
      n: g2n,
      k: g2k,
      batchCount: 4000,
    },
    {
      workloadId: `heldout-fused-gemm-relu-${f1m}x${f1n}x${f1k}-seed${seed}`,
      family: "fused_gemm_bias_relu",
      m: f1m,
      n: f1n,
      k: f1k,
      batchCount: 16000,
    },
    {
      workloadId: `heldout-fused-gemm-relu-${f2m}x${f2n}x${f2k}-seed${seed}`,
      family: "fused_gemm_bias_relu",
      m: f2m,
      n: f2n,
      k: f2k,
      batchCount: 4000,
    },
  ];
}

export function sealM668Receipt(body: M668HeldOutReceiptBody): M668HeldOutReceipt {
  return {
    ...body,
    receiptSha256: sha256Hex(JSON.stringify(body)),
  };
}

export function loadCommittedM668Receipt(rootDir: string = process.cwd()): M668HeldOutReceipt {
  if (path.resolve(rootDir) === path.resolve(process.cwd())) {
    return JSON.parse(JSON.stringify(committedM668Receipt)) as M668HeldOutReceipt;
  }
  // An explicitly different root still reads and verifies the receipt from that directory.
  const fullPath = path.join(rootDir, M668_RECEIPT_REL_PATH);
  const raw = readFileSync(fullPath, "utf8");
  return JSON.parse(raw) as M668HeldOutReceipt;
}

export function verifyM668ReceiptIntegrity(receipt: M668HeldOutReceipt): {
  readonly ok: boolean;
  readonly errors: readonly string[];
} {
  const errors: string[] = [];
  const { receiptSha256, ...body } = receipt;
  const recomputed = sha256Hex(JSON.stringify(body));
  if (recomputed !== receiptSha256) {
    errors.push(`RECEIPT_SHA256_MISMATCH: expected ${recomputed}, got ${receiptSha256}`);
  }
  const currentPolicy = m667PolicySnapshot();
  if (receipt.policy.policySha256 !== currentPolicy.policySha256) {
    errors.push("POLICY_SHA256_MISMATCH");
  }
  if (!receipt.seedDrawnAfterPolicyHash) {
    errors.push("SEED_NOT_DRAWN_AFTER_POLICY_HASH");
  }
  if (receipt.policyCommittedAtUtc > receipt.seedDrawnAtUtc) {
    errors.push("POLICY_TIMESTAMP_AFTER_SEED_TIMESTAMP");
  }
  if (receipt.integrityNote !== M668_INTEGRITY_NOTE) {
    errors.push("INTEGRITY_NOTE_MISMATCH");
  }
  if (receipt.gpuTpuStatus !== "NOT_AVAILABLE") {
    errors.push("GPU_STATUS_MUST_BE_NOT_AVAILABLE");
  }
  if (receipt.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    errors.push("CUSTOMER_SAVINGS_MUST_BE_UNMEASURED");
  }
  const expectedShapes = deriveHeldOutWorkloadsFromSeed(receipt.heldOutSeed);
  if (receipt.workloads.length !== expectedShapes.length) {
    errors.push("WORKLOAD_COUNT_MISMATCH");
  } else {
    for (let i = 0; i < expectedShapes.length; i += 1) {
      if (receipt.workloads[i].workload.workloadId !== expectedShapes[i].workloadId) {
        errors.push(`WORKLOAD_ID_MISMATCH_AT_${i}`);
      }
      if (receipt.workloads[i].evolutionaryArm.budget !== M667_SEARCH_BUDGET) {
        errors.push(`EVO_BUDGET_MISMATCH_AT_${i}`);
      }
      if (receipt.workloads[i].randomArm.budget !== M667_SEARCH_BUDGET) {
        errors.push(`RAND_BUDGET_MISMATCH_AT_${i}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export type { Verdict };
export { detectHostIsa };
