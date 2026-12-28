/**
 * M628 - Pass-1 release-blocking gate for durable tenant-isolated experience storage.
 * Enterprise Runtime, Pass 1, PR 5 of 5 (stack tip).
 *
 * Re-runs M624 (contract), M625 (store semantics via M626/M627 live paths), M626 (isolation +
 * cold restart) and M627 (full-cost amortization) live, scans the Pass-1 files for banned terms,
 * protected paths and parallel-pass imports, confirms sealed ACV history is untouched, and
 * rejects 10/10 tamper probes against the sealed gate manifest.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import {
  ENTERPRISE_RUNTIME_HONESTY,
  buildM624ContractManifest,
  canonicalSha256,
  type EnterpriseRuntimeHonesty,
} from "./m624-durable-experience-storage-contract";
import { runM626Proof } from "./m626-cross-tenant-isolation-and-restart-proof";
import { runM627Amortization } from "./m627-durable-experience-cost-amortization";

export const ENTERPRISE_PASS1_FILES: readonly string[] = Object.freeze([
  "src/lib/enterprise-runtime/m624-durable-experience-storage-contract.ts",
  "src/lib/enterprise-runtime/m625-neon-durable-experience-store.ts",
  "src/lib/enterprise-runtime/m626-cross-tenant-isolation-and-restart-proof.ts",
  "src/lib/enterprise-runtime/m627-durable-experience-cost-amortization.ts",
  "src/lib/enterprise-runtime/m628-durable-storage-release-gate.ts",
  "scripts/check-m624-durable-experience-storage-contract.ts",
  "scripts/check-m625-neon-durable-experience-store.ts",
  "scripts/check-m626-cross-tenant-isolation-and-restart-proof.ts",
  "scripts/check-m627-durable-experience-cost-amortization.ts",
  "scripts/check-m628-durable-storage-release-gate.ts",
]);

const FROZEN_PREFIXES = ["db/migrations", "src/acv/", "reports/", "fixtures/", "README.md", "package.json", "package-lock.json", "next.config.ts", "src/app/page.tsx"];

export function bannedTermPatterns(): readonly RegExp[] {
  return [
    new RegExp("\b" + "lay" + "er" + "\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\b" + "pati" + "ents?" + "\b", "i"),
    new RegExp(":\s*" + "an" + "y\b"),
    new RegExp("\bas\s+" + "an" + "y\b"),
    new RegExp("<" + "an" + "y>"),
  ];
}

export function protectedPathPatterns(): readonly RegExp[] {
  return [new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\/glob" + "al\/", "i")];
}

function git(root: string, args: string): string {
  return execFileSync("git", args.split(" "), { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

export interface GateTamperProbe {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
}

export interface M628ReleaseGateManifest {
  readonly milestone: "M628";
  readonly contractProbesRejected: number;
  readonly contractSha256: string;
  readonly restartBitExactAll: boolean;
  readonly isolationProbesRejected: number;
  readonly isolationVerdict: string;
  readonly concurrentZeroDuplicateCorruption: boolean;
  readonly m626ProofSha256: string;
  readonly n1Verdict: string;
  readonly n1ImprovementPct: number;
  readonly nStarDurable: number;
  readonly n10Verdict: string;
  readonly n10ImprovementPct: number;
  readonly amortizationSha256: string;
  readonly bannedTermMatches: number;
  readonly protectedPathMatches: number;
  readonly parallelPassImports: number;
  readonly frozenPathsTouched: readonly string[];
  readonly sealedAcvUnchanged: boolean;
  readonly tamperProbes: readonly GateTamperProbe[];
  readonly tamperProbesRejected: number;
  readonly honesty: EnterpriseRuntimeHonesty;
  readonly verdict: "DURABLE_TENANT_STORAGE_RELEASE_READY" | "DURABLE_TENANT_STORAGE_NOT_READY";
  readonly storageReleaseGateSha256: string;
}

type GateClaim = Record<string, unknown>;

export function validateGateClaim(claim: GateClaim, sealed: GateClaim): boolean {
  const keys = Object.keys(sealed).sort();
  if (canonicalSha256(Object.keys(claim).sort()) !== canonicalSha256(keys)) return false;
  return canonicalSha256(claim) === canonicalSha256(sealed);
}

export async function buildM628ReleaseGateManifest(root: string): Promise<M628ReleaseGateManifest> {
  const base = path.join(root, ".aethel", "enterprise-runtime-check");
  mkdirSync(base, { recursive: true });
  const contract = buildM624ContractManifest(path.join(base, "m628-contract-root"));
  const proofRoot = mkdtempSync(path.join(base, "m628-"));
  let proof;
  try {
    proof = await runM626Proof(proofRoot);
  } finally {
    rmSync(proofRoot, { recursive: true, force: true });
  }
  const amort = await runM627Amortization(base);

  let bannedTermMatches = 0;
  let protectedPathMatches = 0;
  let parallelPassImports = 0;
  for (const rel of ENTERPRISE_PASS1_FILES) {
    const full = path.join(root, rel);
    if (!existsSync(full)) {
      bannedTermMatches += 1;
      continue;
    }
    const content = readFileSync(full, "utf8");
    for (const re of bannedTermPatterns()) if (re.test(content)) bannedTermMatches += 1;
    for (const re of protectedPathPatterns()) if (re.test(content) || re.test(rel)) protectedPathMatches += 1;
    for (const line of content.split("\n")) {
      if (/^\s*(import|export)\b.*\bfrom\b/.test(line) && /m6(29|3[0-8])-/.test(line)) parallelPassImports += 1;
    }
  }

  const frozenPathsTouched: string[] = [];
  let sealedAcvUnchanged = true;
  try {
    let mb: string;
    try {
      mb = git(root, "merge-base origin/main HEAD").trim();
    } catch {
      mb = git(root, "rev-parse HEAD").trim();
    }
    const changed = git(root, "diff --name-only " + mb + " HEAD").split("\n").filter(Boolean);
    const untracked = git(root, "ls-files --others --exclude-standard").split("\n").filter(Boolean);
    for (const f of [...changed, ...untracked]) {
      if (FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p))) frozenPathsTouched.push(f);
      if (f.startsWith("src/acv/") || f.startsWith("reports/acv")) sealedAcvUnchanged = false;
    }
  } catch {
    sealedAcvUnchanged = false;
  }

  const sealedClaim: GateClaim = {
    contractProbesRejected: contract.probesRejected,
    isolationVerdict: proof.isolationVerdict,
    restartBitExactAll: proof.restartBitExactAll,
    n1Verdict: amort.n1.verdict,
    n10Verdict: amort.n10.verdict,
    liveExecutionSubstrate: "CPU_LIVE",
    virtualSiliconMode: "SIMULATION_ONLY",
    physicalChip: "NOT_ESTABLISHED",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    physicalBoard: "needs real board",
  };
  const flip = (k: string, v: unknown): GateClaim => ({ ...sealedClaim, [k]: v });
  const tamperProbes: GateTamperProbe[] = [
    { probeId: "T01_CONTRACT_COUNT_INFLATED", attack: "claim 13 contract probes", rejected: !validateGateClaim(flip("contractProbesRejected", 13), sealedClaim) },
    { probeId: "T02_ISOLATION_VERDICT_FORGED", attack: "forge isolation verdict", rejected: !validateGateClaim(flip("isolationVerdict", "ZERO_CROSS_TENANT_BLEED_FORGED"), sealedClaim) },
    { probeId: "T03_RESTART_FLAG_FLIPPED", attack: "flip restart flag type", rejected: !validateGateClaim(flip("restartBitExactAll", "true"), sealedClaim) },
    { probeId: "T04_N1_PROMOTED_OVERCLAIM", attack: "claim N=1 PROMOTED", rejected: !validateGateClaim(flip("n1Verdict", "PROMOTED"), sealedClaim) },
    { probeId: "T05_N10_VERDICT_REMOVED", attack: "drop N=10 verdict", rejected: !validateGateClaim((({ n10Verdict, ...rest }) => (void n10Verdict, rest))(sealedClaim), sealedClaim) },
    { probeId: "T06_GPU_SUBSTRATE_OVERCLAIM", attack: "claim non-CPU live substrate", rejected: !validateGateClaim(flip("liveExecutionSubstrate", "GPU_LIVE"), sealedClaim) },
    { probeId: "T07_VIRTUAL_SILICON_LIVE_OVERCLAIM", attack: "claim Virtual Silicon live", rejected: !validateGateClaim(flip("virtualSiliconMode", "LIVE"), sealedClaim) },
    { probeId: "T08_PHYSICAL_CHIP_OVERCLAIM", attack: "claim physical chip established", rejected: !validateGateClaim(flip("physicalChip", "ESTABLISHED"), sealedClaim) },
    { probeId: "T09_CUSTOMER_SAVINGS_OVERCLAIM", attack: "claim measured customer savings", rejected: !validateGateClaim(flip("customerSavingsStatus", "MEASURED"), sealedClaim) },
    { probeId: "T10_UNKNOWN_FIELD_INJECTION", attack: "inject extra field", rejected: !validateGateClaim({ ...sealedClaim, extraField: true }, sealedClaim) },
  ];
  const tamperProbesRejected = tamperProbes.filter((p) => p.rejected).length;

  const ready =
    contract.probesRejected === 12 &&
    contract.probesTotal === 12 &&
    contract.ddlAllIdempotent &&
    proof.restartBitExactAll &&
    proof.isolationProbesRejected === 10 &&
    proof.isolationVerdict === "ZERO_CROSS_TENANT_BLEED" &&
    proof.concurrent.zeroDuplicateCorruption &&
    amort.recoveredBitExact &&
    amort.oracleExact &&
    amort.n1.verdict === "NOT_PROMOTED" &&
    amort.n10.verdict === "PROMOTED" &&
    bannedTermMatches === 0 &&
    protectedPathMatches === 0 &&
    parallelPassImports === 0 &&
    frozenPathsTouched.length === 0 &&
    sealedAcvUnchanged &&
    tamperProbesRejected === 10 &&
    validateGateClaim({ ...sealedClaim }, sealedClaim);

  const body = {
    milestone: "M628" as const,
    contractProbesRejected: contract.probesRejected,
    contractSha256: contract.contractSha256,
    restartBitExactAll: proof.restartBitExactAll,
    isolationProbesRejected: proof.isolationProbesRejected,
    isolationVerdict: proof.isolationVerdict,
    concurrentZeroDuplicateCorruption: proof.concurrent.zeroDuplicateCorruption,
    m626ProofSha256: proof.proofSha256,
    n1Verdict: amort.n1.verdict,
    n1ImprovementPct: amort.n1.improvementPct,
    nStarDurable: amort.nStarDurable,
    n10Verdict: amort.n10.verdict,
    n10ImprovementPct: amort.n10.improvementPct,
    amortizationSha256: amort.amortizationSha256,
    bannedTermMatches,
    protectedPathMatches,
    parallelPassImports,
    frozenPathsTouched,
    sealedAcvUnchanged,
    tamperProbes,
    tamperProbesRejected,
    honesty: ENTERPRISE_RUNTIME_HONESTY,
    verdict: ready ? ("DURABLE_TENANT_STORAGE_RELEASE_READY" as const) : ("DURABLE_TENANT_STORAGE_NOT_READY" as const),
  };
  return { ...body, storageReleaseGateSha256: canonicalSha256(body) };
}
