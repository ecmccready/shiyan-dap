/**
 * M319: Verifiable Acceptance Dossier & Customer Proof Exporter.
 * PR 12 of 20 in the M308-M327 sequential additive rollout (Pass 3:
 * Commercial Acceleration & Agent-Native APIs).
 *
 * Deterministic, tamper-evident exporter that produces a buyer-ready acceptance
 * dossier in structured JSON and clean Markdown, strictly separating:
 *   1. CPU_LIVE Verified Platform Proof (live M298/M308 fail-closed gate and digests),
 *   2. Optional Virtual Silicon evidence (SIMULATION_ONLY, evidenceOnly: true,
 *      canOverrideCpuGate: false; toggleable, never allowed to override CPU_LIVE),
 *   3. Customer Run Status (UNMEASURED_UNTIL_CUSTOMER_RUN; zero achieved-savings
 *      claims; anchored verbatim to
 *      "demonstrate repeatable, independently verified net compute improvement").
 *
 * A SHA-256 dossier seal and an independent fail-closed verifier
 * (verifyAcceptanceDossier) detect tampering and honesty-boundary violations.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED.
 * Acquisition gate LOCKED (0 of 5). Physical board: needs real board.
 */
import { createHash } from "node:crypto";
import {
  CORE_METRIC_LABEL,
  M298_HONESTY_FOOTER,
  buildComputeProductViewModel,
  canonicalSha256,
  verifyComputeProductViewModelSeal,
  type ComputeProductViewModel,
  type CpuLiveGateChecks,
} from "./compute-product-view-model";

export const M319_CONTRACT = "aethel.product-studio.verifiable-acceptance-dossier-exporter/1" as const;
export const M319_MILESTONE = "M319" as const;
export const M319_PR_POSITION = "PR 12 of 20" as const;
export const M319_SEQUENCE = "M308-M327" as const;

export const M319_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;
export const M319_CORE_METRIC = CORE_METRIC_LABEL;
export const M319_HONESTY_FOOTER = M298_HONESTY_FOOTER;

export type DossierVerificationFailureCode =
  | "DOSSIER_MALFORMED"
  | "DOSSIER_SEAL_MISMATCH"
  | "MARKDOWN_HASH_MISMATCH"
  | "CPU_LIVE_GATE_NOT_PASSED"
  | "CPU_LIVE_GATE_CHECKS_NOT_PASSED"
  | "CPU_LIVE_SUBSTRATE_MISMATCH"
  | "VIEW_MODEL_SEAL_MISMATCH"
  | "VS_BOUNDARY_VIOLATION"
  | "CUSTOMER_SAVINGS_STATUS_VIOLATION"
  | "ACCEPTANCE_CRITERION_MISSING"
  | "HONESTY_FOOTER_MISSING"
  | "HONESTY_BOUNDARY_VIOLATION";

export interface DossierDigestEntry {
  readonly milestone: string;
  readonly label: string;
  readonly sha256: string;
  readonly expectedSha256: string;
  readonly matchesExpected: boolean;
  readonly sealValid: boolean | null;
  readonly digestSource: string;
}

export interface CpuLivePlatformProof {
  readonly section: "CPU_LIVE_VERIFIED_PLATFORM_PROOF";
  readonly substrate: "CPU_LIVE";
  readonly sourceViewModel: "M298";
  readonly gateContract: "M308_FAIL_CLOSED_CPU_LIVE_GATE";
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateReason: string;
  readonly cpuLiveGateChecks: CpuLiveGateChecks;
  readonly cpuLiveGateChecksPassedCount: number;
  readonly cpuLiveGateChecksTotal: number;
  readonly viewModelManifestSha256: string;
  readonly viewModelSealValid: boolean;
  readonly pass1Digests: readonly DossierDigestEntry[];
  readonly pass2ProductViewModelDigest: DossierDigestEntry;
  readonly allDigestsMatchExpected: boolean;
  readonly monotoneSelf: {
    readonly sourceMilestone: "M291";
    readonly stepsAccepted: number;
    readonly cumulativeVerifiedDeltaCost: number;
    readonly cumulativeSubstrate: "CPU_LIVE";
    readonly rollbackProbesPassed: number;
    readonly rollbackProbesTotal: number;
  };
  readonly workloads: readonly {
    readonly workloadClassId: string;
    readonly title: string;
    readonly baselineCostUnits: number;
    readonly verifiedReducibleUnits: number;
    readonly verifiedSubstrate: "CPU_LIVE";
  }[];
}

export interface OptionalVirtualSiliconEvidence {
  readonly section: "OPTIONAL_VIRTUAL_SILICON_EVIDENCE";
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly role: "ADDED_EVIDENCE_ONLY";
  readonly scaleTiers: readonly {
    readonly tier: string;
    readonly label: string;
    readonly executionSubstrate: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
  }[];
  readonly note: string;
}

export interface CustomerAcceptanceGate {
  readonly section: "CUSTOMER_RUN_STATUS";
  readonly verbatimCriterion: typeof M319_ACCEPTANCE_CRITERION;
  readonly coreMetric: typeof M319_CORE_METRIC;
  readonly vcDefinition: "VC = Verified Useful Outcomes / Total Cost of Compute";
  readonly realCustomerRunCount: number;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly achievedSavingsClaimed: false;
  readonly requirements: readonly string[];
}

export interface DossierHonestyBoundaries {
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly honestyFooter: typeof M319_HONESTY_FOOTER;
}

export interface AcceptanceDossierJson {
  readonly contract: typeof M319_CONTRACT;
  readonly milestone: "M319";
  readonly title: "Shiyan Compute Studio — Verifiable Acceptance Dossier";
  readonly includeOptionalVirtualSilicon: boolean;
  readonly cpuLivePlatformProof: CpuLivePlatformProof;
  readonly optionalVirtualSiliconEvidence: OptionalVirtualSiliconEvidence | null;
  readonly customerAcceptanceGate: CustomerAcceptanceGate;
  readonly honestyBoundaries: DossierHonestyBoundaries;
  readonly dossierSealSha256: string;
}

export interface ExportedAcceptanceDossier {
  readonly contract: typeof M319_CONTRACT;
  readonly milestone: "M319";
  readonly includeOptionalVirtualSilicon: boolean;
  readonly jsonDossier: AcceptanceDossierJson;
  readonly markdownDossier: string;
  readonly markdownSha256: string;
}

export interface DossierVerificationResult {
  readonly valid: boolean;
  readonly failures: readonly DossierVerificationFailureCode[];
  readonly primaryFailure: DossierVerificationFailureCode | null;
  readonly recomputedDossierSealSha256: string | null;
  readonly recomputedMarkdownSha256: string | null;
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fmt(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function buildCpuLivePlatformProof(vm: ComputeProductViewModel): CpuLivePlatformProof {
  const checks = vm.cpuLiveGateChecks;
  const checkValues = Object.values(checks);
  const pass1: DossierDigestEntry[] = vm.proofDrawer.pass1Digests.map((d) => ({
    milestone: d.milestone,
    label: d.label,
    sha256: d.sha256,
    expectedSha256: d.expectedSha256,
    matchesExpected: d.matchesExpected,
    sealValid: d.sealValid,
    digestSource: d.digestSource,
  }));
  const vmSealValid = verifyComputeProductViewModelSeal(vm).valid;
  return {
    section: "CPU_LIVE_VERIFIED_PLATFORM_PROOF",
    substrate: "CPU_LIVE",
    sourceViewModel: "M298",
    gateContract: "M308_FAIL_CLOSED_CPU_LIVE_GATE",
    // Propagated verbatim from the live M298/M308 view-model; never defaulted.
    cpuLiveGatePassed: vm.cpuLiveGatePassed,
    cpuLiveGateReason: vm.cpuLiveGateReason,
    cpuLiveGateChecks: { ...checks },
    cpuLiveGateChecksPassedCount: checkValues.filter((v) => v === true).length,
    cpuLiveGateChecksTotal: checkValues.length,
    viewModelManifestSha256: vm.productViewModelManifestSha256,
    viewModelSealValid: vmSealValid,
    pass1Digests: pass1,
    pass2ProductViewModelDigest: {
      milestone: "M298",
      label: "Premium compute product view-model (with M308 fail-closed gate)",
      sha256: vm.productViewModelManifestSha256,
      expectedSha256: vm.productViewModelManifestSha256,
      matchesExpected: vmSealValid,
      sealValid: vmSealValid,
      digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN",
    },
    allDigestsMatchExpected:
      vm.proofDrawer.allDigestsMatchExpected === true &&
      pass1.every((d) => d.matchesExpected && d.sealValid !== false) &&
      vmSealValid,
    monotoneSelf: {
      sourceMilestone: "M291",
      stepsAccepted: vm.monotoneSelfSummary.stepsAccepted,
      cumulativeVerifiedDeltaCost: vm.monotoneSelfSummary.cumulativeVerifiedDeltaCost,
      cumulativeSubstrate: "CPU_LIVE",
      rollbackProbesPassed: vm.monotoneSelfSummary.rollbackProbesPassed,
      rollbackProbesTotal: vm.monotoneSelfSummary.rollbackProbesTotal,
    },
    workloads: vm.workloadCards.map((c) => ({
      workloadClassId: c.workloadClassId,
      title: c.title,
      baselineCostUnits: c.baselineCostUnits,
      verifiedReducibleUnits: c.verifiedReducibleUnits,
      verifiedSubstrate: "CPU_LIVE" as const,
    })),
  };
}

function buildOptionalVirtualSilicon(vm: ComputeProductViewModel): OptionalVirtualSiliconEvidence {
  return {
    section: "OPTIONAL_VIRTUAL_SILICON_EVIDENCE",
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    role: "ADDED_EVIDENCE_ONLY",
    scaleTiers: vm.scaleExplorer.map((s) => ({
      tier: s.tier,
      label: s.label,
      executionSubstrate: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    })),
    note:
      "Optional Virtual Silicon evidence is simulated, added alongside the CPU_LIVE platform proof, and can never override or substitute for the CPU_LIVE gate.",
  };
}

function honestyBoundaries(): DossierHonestyBoundaries {
  return {
    liveCustomerSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    virtualSiliconCanOverrideCpuGate: false,
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    acquisitionGate: "LOCKED (0 of 5)",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    physicalBoardStatus: "needs real board",
    honestyFooter: M319_HONESTY_FOOTER,
  };
}

/** Canonical seal over the JSON dossier excluding the seal field itself. */
export function computeDossierSealSha256(jsonDossier: unknown): string {
  if (!isRecord(jsonDossier)) return canonicalSha256(jsonDossier);
  const rest: Record<string, unknown> = {};
  for (const k of Object.keys(jsonDossier)) {
    if (k !== "dossierSealSha256") rest[k] = jsonDossier[k];
  }
  return canonicalSha256(rest);
}

function yn(v: unknown): string {
  return v === true ? "yes" : "no";
}

/** Render the calm executive Markdown document from a JSON dossier. */
export function renderMarkdownDossier(d: AcceptanceDossierJson): string {
  const p = d.cpuLivePlatformProof;
  const lines: string[] = [];
  lines.push("# " + d.title);
  lines.push("");
  lines.push(
    "This dossier summarizes the platform evidence behind Shiyan Compute Studio for buyer review. " +
      "It separates CPU_LIVE verified platform proof, optional Virtual Silicon simulation evidence, and the customer's own run status.",
  );
  lines.push("");
  lines.push("## 1. CPU_LIVE Verified Platform Proof");
  lines.push("");
  lines.push("- Execution substrate: " + p.substrate);
  lines.push("- CPU_LIVE gate passed: " + yn(p.cpuLiveGatePassed));
  lines.push("- Gate reason: " + p.cpuLiveGateReason);
  lines.push(
    "- Gate checks passed: " + String(p.cpuLiveGateChecksPassedCount) + " of " + String(p.cpuLiveGateChecksTotal),
  );
  for (const k of Object.keys(p.cpuLiveGateChecks).sort()) {
    const v = (p.cpuLiveGateChecks as unknown as Record<string, unknown>)[k];
    lines.push("  - " + k + ": " + yn(v));
  }
  lines.push(
    "- Recursive self() (M291): " +
      String(p.monotoneSelf.stepsAccepted) +
      " accepted steps, " +
      fmt(p.monotoneSelf.cumulativeVerifiedDeltaCost) +
      " verified cost units reduced on CPU, rollback probes " +
      String(p.monotoneSelf.rollbackProbesPassed) +
      "/" +
      String(p.monotoneSelf.rollbackProbesTotal),
  );
  lines.push("");
  lines.push("| Workload | Baseline cost units | Verified reducible units | Substrate |");
  lines.push("| --- | ---: | ---: | --- |");
  for (const w of p.workloads) {
    lines.push(
      "| " + w.title + " | " + fmt(w.baselineCostUnits) + " | " + fmt(w.verifiedReducibleUnits) + " | " + w.verifiedSubstrate + " |",
    );
  }
  lines.push("");
  lines.push("### Evidence digests");
  lines.push("");
  lines.push("| Milestone | Evidence | SHA-256 | Matches expected |");
  lines.push("| --- | --- | --- | --- |");
  for (const e of p.pass1Digests) {
    lines.push("| " + e.milestone + " | " + e.label + " | `" + e.sha256 + "` | " + yn(e.matchesExpected) + " |");
  }
  const p2 = p.pass2ProductViewModelDigest;
  lines.push("| " + p2.milestone + " | " + p2.label + " | `" + p2.sha256 + "` | " + yn(p2.matchesExpected) + " |");
  lines.push("");
  lines.push("## 2. Optional Virtual Silicon Evidence");
  lines.push("");
  const vs = d.optionalVirtualSiliconEvidence;
  if (vs === null) {
    lines.push("Not included in this dossier. Virtual Silicon evidence is optional and never required for acceptance.");
  } else {
    lines.push("- Substrate: " + vs.substrate);
    lines.push("- Evidence only: " + yn(vs.evidenceOnly));
    lines.push("- Can override CPU_LIVE gate: " + yn(vs.canOverrideCpuGate));
    lines.push("- Scale tiers covered: " + vs.scaleTiers.map((s) => s.tier).join(", "));
    lines.push("- " + vs.note);
  }
  lines.push("");
  lines.push("## 3. Customer Run Status");
  lines.push("");
  const g = d.customerAcceptanceGate;
  lines.push("- Acceptance criterion: \"" + g.verbatimCriterion + "\"");
  lines.push("- Core metric: " + g.coreMetric);
  lines.push("- " + g.vcDefinition);
  lines.push("- Real customer runs recorded: " + String(g.realCustomerRunCount));
  lines.push("- Customer savings status: " + g.customerSavingsStatus);
  lines.push("- Achieved savings claimed: " + yn(g.achievedSavingsClaimed));
  for (const r of g.requirements) lines.push("  - " + r);
  lines.push("");
  lines.push("## Honesty boundaries");
  lines.push("");
  const h = d.honestyBoundaries;
  lines.push("- Live customer execution substrate: " + h.liveCustomerSubstrate);
  lines.push("- GPU/TPU: " + h.gpuTpuStatus);
  lines.push("- Virtual Silicon: " + h.virtualSiliconStatus + " (evidence only, cannot override the CPU_LIVE gate)");
  lines.push("- 4D-SCP: " + h.scp4dStatus);
  lines.push("- Physical chip: " + h.physicalChipStatus);
  lines.push("- Acquisition gate: " + h.acquisitionGate);
  lines.push("- Physical board: " + h.physicalBoardStatus);
  lines.push("");
  lines.push("Dossier seal (SHA-256): `" + d.dossierSealSha256 + "`");
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push(M319_HONESTY_FOOTER);
  lines.push("");
  return lines.join("\n");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

/** Export the buyer-ready acceptance dossier (JSON + Markdown) with its seal. */
export function exportAcceptanceDossier(options?: {
  includeOptionalVirtualSilicon?: boolean;
}): ExportedAcceptanceDossier {
  const include = options?.includeOptionalVirtualSilicon === true;
  const vm = buildComputeProductViewModel();
  const body = {
    contract: M319_CONTRACT,
    milestone: "M319" as const,
    title: "Shiyan Compute Studio — Verifiable Acceptance Dossier" as const,
    includeOptionalVirtualSilicon: include,
    cpuLivePlatformProof: buildCpuLivePlatformProof(vm),
    optionalVirtualSiliconEvidence: include ? buildOptionalVirtualSilicon(vm) : null,
    customerAcceptanceGate: {
      section: "CUSTOMER_RUN_STATUS" as const,
      verbatimCriterion: M319_ACCEPTANCE_CRITERION,
      coreMetric: M319_CORE_METRIC,
      vcDefinition: "VC = Verified Useful Outcomes / Total Cost of Compute" as const,
      realCustomerRunCount: 0,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      achievedSavingsClaimed: false as const,
      requirements: [
        "At least two distinct customer CPU_LIVE runs with exact output parity.",
        "Independent verifier distinct from the customer tenant.",
        "Net improvement in Verified useful outcomes / Total compute cost on every counted run.",
      ],
    },
    honestyBoundaries: honestyBoundaries(),
  };
  const jsonDossier: AcceptanceDossierJson = { ...body, dossierSealSha256: canonicalSha256(body) };
  const markdownDossier = renderMarkdownDossier(jsonDossier);
  return deepFreeze({
    contract: M319_CONTRACT,
    milestone: "M319" as const,
    includeOptionalVirtualSilicon: include,
    jsonDossier,
    markdownDossier,
    markdownSha256: sha256Text(markdownDossier),
  });
}

const HEX64 = /^[0-9a-f]{64}$/;

/**
 * Independent, fail-closed dossier verifier. Accepts unknown input; any missing
 * or malformed field is a failure, never a default pass.
 */
export function verifyAcceptanceDossier(exported: unknown): DossierVerificationResult {
  const failures: DossierVerificationFailureCode[] = [];
  const add = (c: DossierVerificationFailureCode): void => {
    if (!failures.includes(c)) failures.push(c);
  };
  if (!isRecord(exported) || !isRecord(exported.jsonDossier) || typeof exported.markdownDossier !== "string") {
    return {
      valid: false,
      failures: ["DOSSIER_MALFORMED"],
      primaryFailure: "DOSSIER_MALFORMED",
      recomputedDossierSealSha256: null,
      recomputedMarkdownSha256: null,
    };
  }
  const d = exported.jsonDossier;
  const md = exported.markdownDossier;

  const recomputedSeal = computeDossierSealSha256(d);
  if (typeof d.dossierSealSha256 !== "string" || !HEX64.test(d.dossierSealSha256) || d.dossierSealSha256 !== recomputedSeal) {
    add("DOSSIER_SEAL_MISMATCH");
  }
  const recomputedMd = sha256Text(md);
  if (typeof exported.markdownSha256 !== "string" || exported.markdownSha256 !== recomputedMd) {
    add("MARKDOWN_HASH_MISMATCH");
  }
  if (d.contract !== M319_CONTRACT || exported.contract !== M319_CONTRACT) add("DOSSIER_MALFORMED");

  const p = d.cpuLivePlatformProof;
  if (!isRecord(p)) {
    add("DOSSIER_MALFORMED");
    add("CPU_LIVE_GATE_NOT_PASSED");
  } else {
    if (p.substrate !== "CPU_LIVE") add("CPU_LIVE_SUBSTRATE_MISMATCH");
    // Strict boolean: only literal true passes; omitted/undefined/non-boolean fails closed.
    if (p.cpuLiveGatePassed !== true) add("CPU_LIVE_GATE_NOT_PASSED");
    const checks = p.cpuLiveGateChecks;
    if (!isRecord(checks)) {
      add("CPU_LIVE_GATE_CHECKS_NOT_PASSED");
    } else {
      const keys = Object.keys(checks);
      if (keys.length === 0 || keys.some((k) => checks[k] !== true)) add("CPU_LIVE_GATE_CHECKS_NOT_PASSED");
    }
    if (p.viewModelSealValid !== true || typeof p.viewModelManifestSha256 !== "string" || !HEX64.test(p.viewModelManifestSha256)) {
      add("VIEW_MODEL_SEAL_MISMATCH");
    }
    if (p.allDigestsMatchExpected !== true) add("VIEW_MODEL_SEAL_MISMATCH");
    const digests = p.pass1Digests;
    if (!Array.isArray(digests) || digests.length === 0) {
      add("VIEW_MODEL_SEAL_MISMATCH");
    } else {
      for (const e of digests) {
        if (!isRecord(e) || e.matchesExpected !== true || e.sealValid === false || typeof e.sha256 !== "string" || e.sha256 !== e.expectedSha256) {
          add("VIEW_MODEL_SEAL_MISMATCH");
        }
      }
    }
  }

  const vs = d.optionalVirtualSiliconEvidence;
  const includeFlag = d.includeOptionalVirtualSilicon;
  if (vs === null) {
    if (includeFlag !== false) add("VS_BOUNDARY_VIOLATION");
  } else if (!isRecord(vs)) {
    add("VS_BOUNDARY_VIOLATION");
  } else {
    if (includeFlag !== true) add("VS_BOUNDARY_VIOLATION");
    if (vs.substrate !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) {
      add("VS_BOUNDARY_VIOLATION");
    }
    if (Array.isArray(vs.scaleTiers)) {
      for (const s of vs.scaleTiers) {
        if (!isRecord(s) || s.executionSubstrate !== "SIMULATION_ONLY" || s.evidenceOnly !== true || s.canOverrideCpuGate !== false) {
          add("VS_BOUNDARY_VIOLATION");
        }
      }
    } else {
      add("VS_BOUNDARY_VIOLATION");
    }
  }

  const g = d.customerAcceptanceGate;
  if (!isRecord(g)) {
    add("DOSSIER_MALFORMED");
    add("CUSTOMER_SAVINGS_STATUS_VIOLATION");
  } else {
    if (typeof g.realCustomerRunCount !== "number") add("CUSTOMER_SAVINGS_STATUS_VIOLATION");
    if (g.realCustomerRunCount === 0 && g.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      add("CUSTOMER_SAVINGS_STATUS_VIOLATION");
    }
    if (g.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") add("CUSTOMER_SAVINGS_STATUS_VIOLATION");
    if (g.achievedSavingsClaimed !== false) add("CUSTOMER_SAVINGS_STATUS_VIOLATION");
    if (g.verbatimCriterion !== M319_ACCEPTANCE_CRITERION) add("ACCEPTANCE_CRITERION_MISSING");
    if (g.coreMetric !== M319_CORE_METRIC) add("ACCEPTANCE_CRITERION_MISSING");
  }

  const h = d.honestyBoundaries;
  if (!isRecord(h)) {
    add("HONESTY_BOUNDARY_VIOLATION");
  } else {
    const expected: Record<string, unknown> = { ...honestyBoundaries() };
    for (const k of Object.keys(expected)) {
      if (h[k] !== expected[k]) add("HONESTY_BOUNDARY_VIOLATION");
    }
  }

  if (!md.includes(M319_ACCEPTANCE_CRITERION)) add("ACCEPTANCE_CRITERION_MISSING");
  if (!md.includes(M319_CORE_METRIC)) add("ACCEPTANCE_CRITERION_MISSING");
  if (!md.includes("UNMEASURED_UNTIL_CUSTOMER_RUN")) add("CUSTOMER_SAVINGS_STATUS_VIOLATION");
  if (!md.includes(M319_HONESTY_FOOTER)) add("HONESTY_FOOTER_MISSING");
  if (typeof d.dossierSealSha256 === "string" && !md.includes(d.dossierSealSha256)) add("MARKDOWN_HASH_MISMATCH");

  return {
    valid: failures.length === 0,
    failures,
    primaryFailure: failures.length === 0 ? null : failures[0],
    recomputedDossierSealSha256: recomputedSeal,
    recomputedMarkdownSha256: recomputedMd,
  };
}

export interface DossierTamperProbe {
  readonly probeId: string;
  readonly description: string;
  readonly expectedFailure: DossierVerificationFailureCode;
  readonly observedFailures: readonly DossierVerificationFailureCode[];
  readonly rejected: boolean;
  readonly passed: boolean;
}

export interface M319AcceptanceDossierReport {
  readonly contract: typeof M319_CONTRACT;
  readonly milestone: "M319";
  readonly prPosition: typeof M319_PR_POSITION;
  readonly sequence: typeof M319_SEQUENCE;
  readonly withVirtualSilicon: {
    readonly dossierSealSha256: string;
    readonly markdownSha256: string;
    readonly verification: DossierVerificationResult;
  };
  readonly withoutVirtualSilicon: {
    readonly dossierSealSha256: string;
    readonly markdownSha256: string;
    readonly verification: DossierVerificationResult;
  };
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateChecks: CpuLiveGateChecks;
  readonly tamperProbes: readonly DossierTamperProbe[];
  readonly allTamperProbesRejected: boolean;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly realCustomerRunCount: 0;
  readonly honestyBoundaries: DossierHonestyBoundaries;
  readonly m319AcceptanceDossierManifestSha256: string;
}

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Re-seal and re-render a mutated dossier so only the targeted violation remains. */
function resealAndRender(mutated: Record<string, unknown>, include: boolean): ExportedAcceptanceDossier {
  const json = { ...mutated, dossierSealSha256: computeDossierSealSha256(mutated) } as unknown as AcceptanceDossierJson;
  const md = renderMarkdownDossier(json);
  return {
    contract: M319_CONTRACT,
    milestone: "M319",
    includeOptionalVirtualSilicon: include,
    jsonDossier: json,
    markdownDossier: md,
    markdownSha256: sha256Text(md),
  };
}

export function runM319TamperProbes(): DossierTamperProbe[] {
  const withVs = exportAcceptanceDossier({ includeOptionalVirtualSilicon: true });
  const probes: DossierTamperProbe[] = [];
  const record = (
    probeId: string,
    description: string,
    expectedFailure: DossierVerificationFailureCode,
    candidate: unknown,
  ): void => {
    const v = verifyAcceptanceDossier(candidate);
    const rejected = v.valid === false;
    probes.push({
      probeId,
      description,
      expectedFailure,
      observedFailures: v.failures,
      rejected,
      passed: rejected && v.failures.includes(expectedFailure),
    });
  };

  // 1. Mutated JSON field, seal left stale.
  const j1 = cloneJson(withVs.jsonDossier) as unknown as Record<string, unknown>;
  const proof1 = { ...(j1.cpuLivePlatformProof as Record<string, unknown>) };
  proof1.cpuLiveGateReason = String(proof1.cpuLiveGateReason) + " (edited)";
  j1.cpuLivePlatformProof = proof1;
  record("AD_PROBE_1_MUTATED_JSON", "Mutated JSON field without re-sealing", "DOSSIER_SEAL_MISMATCH", {
    ...cloneJson(withVs),
    jsonDossier: j1,
  });

  // 2. Mutated Markdown, markdown hash left stale.
  record("AD_PROBE_2_MUTATED_MARKDOWN", "Mutated Markdown without updating markdownSha256", "MARKDOWN_HASH_MISMATCH", {
    ...cloneJson(withVs),
    markdownDossier: withVs.markdownDossier.replace("CPU_LIVE gate passed: yes", "CPU_LIVE gate passed: yes!"),
  });

  // 3. Virtual Silicon claims it can override the CPU gate (re-sealed and re-rendered).
  const j3 = cloneJson(withVs.jsonDossier) as unknown as Record<string, unknown>;
  j3.optionalVirtualSiliconEvidence = {
    ...(j3.optionalVirtualSiliconEvidence as Record<string, unknown>),
    canOverrideCpuGate: true,
  };
  record(
    "AD_PROBE_3_VS_OVERRIDE",
    "Virtual Silicon canOverrideCpuGate set to true (re-sealed)",
    "VS_BOUNDARY_VIOLATION",
    resealAndRender(j3, true),
  );

  // 4. CPU_LIVE gate flipped to false (re-sealed and re-rendered).
  const j4 = cloneJson(withVs.jsonDossier) as unknown as Record<string, unknown>;
  j4.cpuLivePlatformProof = { ...(j4.cpuLivePlatformProof as Record<string, unknown>), cpuLiveGatePassed: false };
  record(
    "AD_PROBE_4_CPU_GATE_FALSE",
    "cpuLiveGatePassed set to false (re-sealed)",
    "CPU_LIVE_GATE_NOT_PASSED",
    resealAndRender(j4, true),
  );

  return probes;
}

export function buildM319AcceptanceDossierReport(): M319AcceptanceDossierReport {
  const withVs = exportAcceptanceDossier({ includeOptionalVirtualSilicon: true });
  const withoutVs = exportAcceptanceDossier({ includeOptionalVirtualSilicon: false });
  const vWith = verifyAcceptanceDossier(withVs);
  const vWithout = verifyAcceptanceDossier(withoutVs);
  const probes = runM319TamperProbes();
  const vm = buildComputeProductViewModel();
  const body = {
    contract: M319_CONTRACT,
    milestone: "M319" as const,
    prPosition: M319_PR_POSITION,
    sequence: M319_SEQUENCE,
    withVirtualSilicon: {
      dossierSealSha256: withVs.jsonDossier.dossierSealSha256,
      markdownSha256: withVs.markdownSha256,
      verification: vWith,
    },
    withoutVirtualSilicon: {
      dossierSealSha256: withoutVs.jsonDossier.dossierSealSha256,
      markdownSha256: withoutVs.markdownSha256,
      verification: vWithout,
    },
    cpuLiveGatePassed: vm.cpuLiveGatePassed,
    cpuLiveGateChecks: { ...vm.cpuLiveGateChecks },
    tamperProbes: probes,
    allTamperProbesRejected: probes.length === 4 && probes.every((p) => p.passed),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    realCustomerRunCount: 0 as const,
    honestyBoundaries: honestyBoundaries(),
  };
  return deepFreeze({ ...body, m319AcceptanceDossierManifestSha256: canonicalSha256(body) });
}
