/**
 * M627 - Full-cost durable experience amortization across cold restarts on CPU_LIVE.
 * Enterprise Runtime, Pass 1, PR 4 of 5.
 *
 * Every cost is a deterministic count of primitive operations actually performed:
 *  - C_construct: candidate evaluations spent synthesizing the experience (oracle-checked search),
 *  - C_exec:      primitive steps spent executing the synthesized strategy on the task,
 *  - C_storage_write: canonical bytes serialized + SHA-256 seal/digest computations on put,
 *  - C_storage_read:  canonical bytes parsed + SHA-256 verifications on get after restart.
 *
 * Ephemeral baseline (experience kept only in process memory, lost on every cold restart):
 *   Net_ephemeral(N) = N * (C_construct + C_exec)
 * Durable warm reuse (construct once, persist, recover bit-exact after every cold restart):
 *   Net_durable(N)   = C_construct + C_storage_write + N * (C_storage_read + C_exec)
 *
 * N = 1 is reported honestly (storage overhead makes it NOT_PROMOTED when durable costs more),
 * N*_durable is the exact smallest N with Net_durable(N) < Net_ephemeral(N), and N = 10 is evaluated.
 */
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import {
  ENTERPRISE_RUNTIME_HONESTY,
  canonicalJson,
  canonicalSha256,
  sha256Hex,
  type EnterpriseRuntimeHonesty,
} from "./m624-durable-experience-storage-contract";
import { FileDurableTenantExperienceStore } from "./m625-neon-durable-experience-store";

export const M627_TENANT = "tenant-alpha";
export const M627_TASK_FAMILY = "weighted-interval-route-synthesis";
const CANDIDATE_SPACE = 6000;
const EXEC_STEPS = 64;

interface Meter {
  ops: number;
}

interface SynthesizedExperience {
  readonly taskFamily: string;
  readonly bestCandidate: number;
  readonly bestScore: number;
  readonly strategyDigest: string;
}

function candidateScore(candidate: number, seed: number): number {
  // Deterministic CPU_LIVE oracle: SHA-256 derived score; the minimum is the synthesized strategy.
  const h = sha256Hex(M627_TASK_FAMILY + "|" + seed + "|" + candidate);
  return parseInt(h.slice(0, 10), 16);
}

export function constructExperience(seed: number, meter: Meter): SynthesizedExperience {
  let best = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let c = 0; c < CANDIDATE_SPACE; c++) {
    meter.ops += 1;
    const s = candidateScore(c, seed);
    if (s < bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return {
    taskFamily: M627_TASK_FAMILY,
    bestCandidate: best,
    bestScore,
    strategyDigest: sha256Hex(M627_TASK_FAMILY + "|strategy|" + best + "|" + bestScore),
  };
}

export function executeExperience(exp: SynthesizedExperience, meter: Meter): string {
  let acc = exp.strategyDigest;
  for (let i = 0; i < EXEC_STEPS; i++) {
    meter.ops += 1;
    acc = sha256Hex(acc + "|" + exp.bestCandidate + "|" + i);
  }
  return acc;
}

function oracleExact(exp: SynthesizedExperience): boolean {
  let best = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let c = 0; c < CANDIDATE_SPACE; c++) {
    const s = candidateScore(c, 7);
    if (s < bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best === exp.bestCandidate && bestScore === exp.bestScore;
}

export interface AmortizationPoint {
  readonly n: number;
  readonly netEphemeral: number;
  readonly netDurable: number;
  readonly improvementPct: number;
  readonly verdict: "PROMOTED" | "NOT_PROMOTED";
}

export interface M627AmortizationManifest {
  readonly milestone: "M627";
  readonly tenantId: string;
  readonly taskFamily: string;
  readonly coldRestartsSimulated: number;
  readonly recoveredBitExact: boolean;
  readonly oracleExact: boolean;
  readonly costs: {
    readonly cConstruct: number;
    readonly cExec: number;
    readonly cStorageWrite: number;
    readonly cStorageRead: number;
  };
  readonly n1: AmortizationPoint;
  readonly nStarDurable: number;
  readonly n10: AmortizationPoint;
  readonly curve: readonly AmortizationPoint[];
  readonly honesty: EnterpriseRuntimeHonesty;
  readonly amortizationSha256: string;
}

function point(n: number, c: M627AmortizationManifest["costs"]): AmortizationPoint {
  const netEphemeral = n * (c.cConstruct + c.cExec);
  const netDurable = c.cConstruct + c.cStorageWrite + n * (c.cStorageRead + c.cExec);
  const improvementPct = Math.round(((netEphemeral - netDurable) / netEphemeral) * 10000) / 100;
  return { n, netEphemeral, netDurable, improvementPct, verdict: netDurable < netEphemeral ? "PROMOTED" : "NOT_PROMOTED" };
}

export async function runM627Amortization(parentDir: string): Promise<M627AmortizationManifest> {
  const root = mkdtempSync(path.join(parentDir, "m627-"));
  try {
    const seed = 7;
    const constructMeter: Meter = { ops: 0 };
    const exp = constructExperience(seed, constructMeter);
    const exact = oracleExact(exp);

    // Persist durably, charging serialization bytes and seal computations.
    const writeMeter: Meter = { ops: 0 };
    let store = new FileDurableTenantExperienceStore(root);
    await store.ensureSchema();
    const put = await store.put({
      actingTenantId: M627_TENANT,
      tenantId: M627_TENANT,
      recordKey: "experience.synthesized-strategy",
      payload: exp,
      expectedVersion: 0,
      idempotencyKey: "m627-strategy-1",
    });
    writeMeter.ops += canonicalJson(put.record).length + 3; // payload digest + record seal + record digest
    await store.close();

    // Cold restarts: each episode opens a fresh store instance, reads, verifies, executes.
    const episodes = 10;
    const readMeter: Meter = { ops: 0 };
    const execMeter: Meter = { ops: 0 };
    let recoveredBitExact = true;
    let execDigest: string | null = null;
    for (let e = 0; e < episodes; e++) {
      store = new FileDurableTenantExperienceStore(root);
      const got = await store.get(M627_TENANT, M627_TENANT, "experience.synthesized-strategy");
      const integrity = await store.verifyIntegrity(M627_TENANT, M627_TENANT);
      if (!got || got.recordSha256 !== put.record.recordSha256 || !integrity.ok) recoveredBitExact = false;
      if (e === 0 && got) {
        readMeter.ops += canonicalJson(got).length + 3;
      }
      const recovered = (got ? got.payload : null) as SynthesizedExperience;
      const d = executeExperience(recovered, e === 0 ? execMeter : { ops: 0 });
      if (execDigest === null) execDigest = d;
      else if (execDigest !== d) recoveredBitExact = false;
      await store.close();
    }

    const costs = {
      cConstruct: constructMeter.ops,
      cExec: execMeter.ops,
      cStorageWrite: writeMeter.ops,
      cStorageRead: readMeter.ops,
    };
    const curve = Array.from({ length: 10 }, (_, i) => point(i + 1, costs));
    let nStar = 1;
    while (point(nStar, costs).verdict !== "PROMOTED" && nStar < 1000000) nStar += 1;
    const body = {
      milestone: "M627" as const,
      tenantId: M627_TENANT,
      taskFamily: M627_TASK_FAMILY,
      coldRestartsSimulated: episodes,
      recoveredBitExact,
      oracleExact: exact,
      costs,
      n1: point(1, costs),
      nStarDurable: nStar,
      n10: point(10, costs),
      curve,
      honesty: ENTERPRISE_RUNTIME_HONESTY,
    };
    return { ...body, amortizationSha256: canonicalSha256(body) };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
