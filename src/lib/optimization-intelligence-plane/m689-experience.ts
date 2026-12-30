import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, PlaneWorkload } from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { hostFingerprint, workloadFingerprint } from "./m687-runtime";

export const EXPERIENCE_DIR = path.join(process.cwd(), ".aethel/m689-experience");

export interface ExperiencePrior {
  readonly priorId: string;
  readonly workloadFingerprint: string;
  readonly family: PlaneWorkload["family"];
  readonly machine: ReturnType<typeof hostFingerprint>;
  readonly versions: {
    readonly plane: "M686";
    readonly measurement: "M675";
  };
  readonly receiptHash: string;
  readonly candidate: CandidateSpec;
  readonly verified: true;
  readonly answerPassed: true;
  readonly medianWallMs: number;
  readonly lineage: readonly string[];
}

export interface ExperienceStoreFile {
  readonly priors: readonly ExperiencePrior[];
}

function storePath(kind: "verified" | "scrambled"): string {
  return path.join(EXPERIENCE_DIR, `${kind}-priors.json`);
}

export function loadPriors(kind: "verified" | "scrambled" = "verified"): ExperiencePrior[] {
  const p = storePath(kind);
  if (!existsSync(p)) return [];
  const parsed = JSON.parse(readFileSync(p, "utf8")) as ExperienceStoreFile;
  return [...parsed.priors];
}

export function savePriors(priors: readonly ExperiencePrior[], kind: "verified" | "scrambled" = "verified"): void {
  mkdirSync(EXPERIENCE_DIR, { recursive: true });
  writeFileSync(storePath(kind), JSON.stringify({ priors }, null, 2));
}

export function lookupPrior(
  workload: PlaneWorkload,
  kind: "verified" | "scrambled" = "verified",
): { readonly prior: ExperiencePrior | null; readonly lookupMs: number } {
  const t0 = Date.now();
  const fp = workloadFingerprint(workload);
  const priors = loadPriors(kind).filter((p) => p.verified === true && p.answerPassed === true);
  const exact = priors.find((p) => p.workloadFingerprint === fp) ?? null;
  const family = exact ?? priors.find((p) => p.family === workload.family) ?? null;
  return { prior: family, lookupMs: Date.now() - t0 };
}

export function rememberVerifiedPrior(input: {
  readonly workload: PlaneWorkload;
  readonly candidate: CandidateSpec;
  readonly receiptHash: string;
  readonly medianWallMs: number;
  readonly lineage: readonly string[];
  readonly verifierPassed: boolean;
}): ExperiencePrior {
  if (input.candidate.simulationOnly) {
    throw new Error("SIMULATION_ONLY candidates cannot be stored as verified priors");
  }
  if (input.verifierPassed !== true || !input.receiptHash) {
    throw new Error("Priors may be stored only after the independent verifier passes");
  }
  const prior: ExperiencePrior = {
    priorId: sha256Canonical({
      fp: workloadFingerprint(input.workload),
      candidate: input.candidate.candidateId,
      receipt: input.receiptHash,
    }),
    workloadFingerprint: workloadFingerprint(input.workload),
    family: input.workload.family,
    machine: hostFingerprint(),
    versions: { plane: "M686", measurement: "M675" },
    receiptHash: input.receiptHash,
    candidate: input.candidate,
    verified: true,
    answerPassed: true,
    medianWallMs: input.medianWallMs,
    lineage: input.lineage,
  };
  const existing = loadPriors("verified").filter((p) => p.priorId !== prior.priorId);
  savePriors([...existing, prior], "verified");
  return prior;
}

export function writeScrambledPriors(source: readonly ExperiencePrior[], seed: number): void {
  const copy = [...source];
  let a = seed >>> 0;
  for (let i = copy.length - 1; i > 0; i--) {
    a = (a + 0x6d2b79f5) >>> 0;
    const j = a % (i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  const scrambled = copy.map((p, idx) => ({
    ...p,
    priorId: `scrambled_${idx}_${p.priorId.slice(0, 8)}`,
    candidate: copy[(idx + 1) % copy.length]!.candidate,
    lineage: [...p.lineage, "SCRAMBLED"],
  }));
  savePriors(scrambled, "scrambled");
}

export function rejectUnverifiedReuse(record: { verified?: boolean; answerPassed?: boolean; failed?: boolean }): boolean {
  return record.verified !== true || record.answerPassed !== true || record.failed === true;
}
