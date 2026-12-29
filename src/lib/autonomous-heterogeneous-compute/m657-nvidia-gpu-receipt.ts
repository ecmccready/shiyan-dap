import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
// Bundled at build time so deployed servers render the committed receipt without reading repository files.
import committedGpuReceipt from "./receipts/m657-gpu-not-available-receipt.json";
import { sha256Canonical } from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";

export const M657_MILESTONE = "M657" as const;

export interface GpuReceiptImportResult {
  readonly acceptedAsRealEvidence: boolean;
  readonly status: string;
  readonly rejectionCodes: readonly string[];
  readonly receiptSha256: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function importGpuReceipt(raw: unknown): GpuReceiptImportResult {
  const rejectionCodes: string[] = [];
  if (!isRecord(raw)) {
    return {
      acceptedAsRealEvidence: false,
      status: "REJECTED",
      rejectionCodes: ["RECEIPT_NOT_OBJECT"],
      receiptSha256: null,
    };
  }
  if (raw.fixture === true || raw.evidenceClass === "FIXTURE_NOT_HARDWARE" || raw.receiptKind === "FIXTURE_NOT_HARDWARE") {
    rejectionCodes.push("FIXTURE_PRESENTED_AS_REAL_REJECTED");
  }
  if (raw.receiptKind === "GPU_NOT_AVAILABLE" || raw.status === "NOT_AVAILABLE") {
    rejectionCodes.push("GPU_NOT_AVAILABLE_NOT_REAL_EVIDENCE");
  }
  if (raw.independentValidation === true) {
    rejectionCodes.push("OWNER_RUN_CANNOT_CLAIM_INDEPENDENT_VALIDATION");
  }
  if (raw.receiptKind === "MEASURED_GPU_HARDWARE") {
    if (!isRecord(raw.device) || typeof raw.device.model !== "string") {
      rejectionCodes.push("MISSING_REAL_DEVICE_IDENTITY");
    }
    if (!isRecord(raw.arms) || !raw.arms.BASELINE || !raw.arms.SHIYAN_COLD_START || !raw.arms.SHIYAN_MATERIAL_Z_MEMORY) {
      rejectionCodes.push("MISSING_OR_HIDDEN_ARM_REJECTED");
    }
    if (!isRecord(raw.verification) || raw.verification.shiyanMatched !== true || raw.verification.cublasMatched !== true) {
      rejectionCodes.push("UNVERIFIED_OUTPUT_REJECTED");
    }
  }
  const receiptSha256 = typeof raw.receiptSha256 === "string" ? raw.receiptSha256 : null;
  if (raw.receiptKind === "MEASURED_GPU_HARDWARE" && receiptSha256) {
    const { receiptSha256: _ignored, ...body } = raw;
    void _ignored;
    // Python runner seals with sorted-key compact JSON. Recompute both canonical forms.
    const tsSeal = sha256Canonical(body);
    const pySeal = createHash("sha256")
      .update(JSON.stringify(sortKeys(body)))
      .digest("hex");
    if (receiptSha256 !== tsSeal && receiptSha256 !== pySeal) {
      rejectionCodes.push("RECEIPT_HASH_MISMATCH");
    }
  }
  const acceptedAsRealEvidence =
    rejectionCodes.length === 0 && raw.receiptKind === "MEASURED_GPU_HARDWARE" && raw.status === "MEASURED";
  return {
    acceptedAsRealEvidence,
    status: typeof raw.status === "string" ? raw.status : "UNKNOWN",
    rejectionCodes,
    receiptSha256,
  };
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeys((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

export function loadCommittedGpuReceipt(): unknown {
  return JSON.parse(JSON.stringify(committedGpuReceipt)) as unknown;
}

export function loadFixtureGpuReceipt(): unknown {
  const p = path.join(process.cwd(), "hw/nvidia-gpu-runner/fixtures/fixture-labelled-not-hardware.json");
  return JSON.parse(readFileSync(p, "utf8")) as unknown;
}
