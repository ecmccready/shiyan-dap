export type CpuFamilyId =
  | "int-matmul"
  | "int-gram"
  | "int-sort"
  | "modp-convolution"
  | "modp-poly-square";

export type WorkloadRole = "EXPERIENCE_WIN_CANDIDATE" | "HONEST_NON_WIN_CANDIDATE";

export interface EvaluateWorkloadsOptions {
  readonly boundaryMode?: "FRESH_PROCESS_COLD_RESTART" | "STATELESS_FRESH_EVALUATOR_BOUNDARY";
  readonly defaultRepeats?: number;
}

export interface VerificationResult {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface IntakeRejection {
  readonly ok: false;
  readonly errorCode: "INVALID_WORKLOAD_INTAKE_FAIL_CLOSED";
  readonly reasons: readonly string[];
}

export declare const M490_CONTRACT: "aethel.aethel-asset.m490-standalone-portable-evaluator/1";
export declare const M490_MILESTONE: "M490";
export declare const M490_HONESTY_FOOTER: string;
export declare const M490_RECEIPT_HONESTY: Readonly<Record<string, string | boolean>>;

export declare function canonicalJson(value: unknown): string;
export declare function computeCanonicalReceiptSha256(receipt: unknown): string;
export declare function evaluateWorkloads(intake: unknown, options?: EvaluateWorkloadsOptions): Record<string, unknown>;
export declare function inspectPack(): Record<string, unknown>;
export declare function isIntakeRejection(value: unknown): value is IntakeRejection;
export declare function validateWorkloadIntake(candidate: unknown, defaultRepeats?: number): unknown;
export declare function verifyReceipt(candidate: unknown): VerificationResult;
