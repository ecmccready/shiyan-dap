/**
 * aethel.convergence/1 — Deterministic, tenant-scoped cross-workload memory.
 *
 * Records verified outcomes, measured CPU milliseconds, and per-arm efficiency
 * indexed by (tenantId, family, sizeBucket, structuralSignature).
 * Pure in-memory state: zero DB writes, zero Level 4 coupling, strict tenant isolation.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  FAMILIES,
  transferArm,
  type FamilyId,
  type SizeClass,
  type SortDistribution,
} from "../aethel-v1/workloads";

const round3 = (x: number): number => Math.round(x * 1000) / 1000;
const round6 = (x: number): number => Math.round(x * 1e6) / 1e6;
const MIN_COST_FLOOR_MS = 0.001;

export type MemoryContextDescriptor = {
  readonly tenantId: string;
  readonly family: FamilyId;
  readonly sizeBucket: SizeClass;
  readonly structuralSignature: string;
};

export type ArmMemoryStats = {
  readonly armId: string;
  readonly observations: number;
  readonly verifiedCount: number;
  readonly rejectedCount: number;
  readonly totalCpuMs: number;
  readonly minCpuMs: number;
  readonly maxCpuMs: number;
  readonly meanCpuMs: number;
  /** Verified useful outcomes per CPU millisecond (primary objective). */
  readonly efficiencyScore: number;
  /** Verified useful outcomes per CPU second. */
  readonly verifiedOutcomesPerCpuSec: number;
  readonly lastOutputSha256: string | null;
};

export type MemoryContextSnapshot = {
  readonly contextKey: string;
  readonly descriptor: MemoryContextDescriptor;
  readonly totalObservations: number;
  readonly arms: Readonly<Record<string, ArmMemoryStats>>;
};

export type MemoryObservationInput = {
  readonly tenantId: string;
  readonly family: FamilyId;
  readonly size: number;
  readonly distribution?: SortDistribution;
  readonly armId: string;
  readonly verified: boolean;
  readonly cpuMs: number;
  readonly outputSha256: string;
};

export type TransferPriorHint = {
  readonly sourceFamily: FamilyId;
  readonly sourceArmId: string;
  readonly targetArmId: string;
  readonly sourceEfficiencyScore: number;
  readonly sourceVerifiedCount: number;
};

export function buildStructuralSignature(family: FamilyId, distribution?: SortDistribution): string {
  const spec = FAMILIES[family];
  const distTag = family === "int-sort" ? (distribution ?? "uniform") : "standard";
  return `${spec.kernelClass}:${distTag}`;
}

export function buildMemoryDescriptor(params: {
  readonly tenantId: string;
  readonly family: FamilyId;
  readonly size: number;
  readonly distribution?: SortDistribution;
}): MemoryContextDescriptor {
  const sizeBucket = FAMILIES[params.family].sizeClass(params.size);
  const structuralSignature = buildStructuralSignature(params.family, params.distribution);
  return {
    tenantId: params.tenantId,
    family: params.family,
    sizeBucket,
    structuralSignature,
  };
}

export function formatContextKey(descriptor: MemoryContextDescriptor): string {
  return `${descriptor.tenantId}::${descriptor.family}::${descriptor.sizeBucket}::${descriptor.structuralSignature}`;
}

type MutableArmStats = {
  armId: string;
  observations: number;
  verifiedCount: number;
  rejectedCount: number;
  totalCpuMs: number;
  minCpuMs: number;
  maxCpuMs: number;
  lastOutputSha256: string | null;
};

type MutableContext = {
  descriptor: MemoryContextDescriptor;
  totalObservations: number;
  arms: Map<string, MutableArmStats>;
};

function freezeArmStats(m: MutableArmStats): ArmMemoryStats {
  const safeCostMs = Math.max(m.totalCpuMs, MIN_COST_FLOOR_MS);
  const meanCpuMs = m.observations > 0 ? round3(m.totalCpuMs / m.observations) : 0;
  const efficiencyScore = round6(m.verifiedCount / safeCostMs);
  const verifiedOutcomesPerCpuSec = round3((m.verifiedCount * 1000) / safeCostMs);
  return {
    armId: m.armId,
    observations: m.observations,
    verifiedCount: m.verifiedCount,
    rejectedCount: m.rejectedCount,
    totalCpuMs: round3(m.totalCpuMs),
    minCpuMs: m.observations > 0 ? round3(m.minCpuMs) : 0,
    maxCpuMs: m.observations > 0 ? round3(m.maxCpuMs) : 0,
    meanCpuMs,
    efficiencyScore,
    verifiedOutcomesPerCpuSec,
    lastOutputSha256: m.lastOutputSha256,
  };
}

export class CrossWorkloadMemory {
  private readonly contexts = new Map<string, MutableContext>();

  public recordObservation(input: MemoryObservationInput): MemoryContextSnapshot {
    const descriptor = buildMemoryDescriptor({
      tenantId: input.tenantId,
      family: input.family,
      size: input.size,
      distribution: input.distribution,
    });
    const key = formatContextKey(descriptor);
    const sanitizedCpuMs = Math.max(0, Number.isFinite(input.cpuMs) ? input.cpuMs : 0);

    let ctx = this.contexts.get(key);
    if (!ctx) {
      ctx = { descriptor, totalObservations: 0, arms: new Map<string, MutableArmStats>() };
      this.contexts.set(key, ctx);
    }

    ctx.totalObservations += 1;
    let arm = ctx.arms.get(input.armId);
    if (!arm) {
      arm = {
        armId: input.armId,
        observations: 0,
        verifiedCount: 0,
        rejectedCount: 0,
        totalCpuMs: 0,
        minCpuMs: sanitizedCpuMs,
        maxCpuMs: sanitizedCpuMs,
        lastOutputSha256: null,
      };
      ctx.arms.set(input.armId, arm);
    }

    arm.observations += 1;
    if (input.verified) {
      arm.verifiedCount += 1;
    } else {
      arm.rejectedCount += 1;
    }
    arm.totalCpuMs += sanitizedCpuMs;
    if (sanitizedCpuMs < arm.minCpuMs) arm.minCpuMs = sanitizedCpuMs;
    if (sanitizedCpuMs > arm.maxCpuMs) arm.maxCpuMs = sanitizedCpuMs;
    arm.lastOutputSha256 = input.outputSha256;

    return this.snapshotContext(key, ctx);
  }

  public getContext(descriptor: MemoryContextDescriptor): MemoryContextSnapshot | null {
    const key = formatContextKey(descriptor);
    const ctx = this.contexts.get(key);
    if (!ctx) return null;
    return this.snapshotContext(key, ctx);
  }

  /**
   * Queries same-tenant cross-family transfer prior using the family's declared transferSource.
   * Never reads across tenant boundaries.
   */
  public queryTransferPrior(descriptor: MemoryContextDescriptor): TransferPriorHint | null {
    const sourceFamily = FAMILIES[descriptor.family].transferSource;
    if (!sourceFamily) return null;

    const sourceDescriptor: MemoryContextDescriptor = {
      tenantId: descriptor.tenantId,
      family: sourceFamily,
      sizeBucket: descriptor.sizeBucket,
      structuralSignature: buildStructuralSignature(sourceFamily),
    };
    const sourceCtx = this.getContext(sourceDescriptor);
    if (!sourceCtx) return null;

    const armEntries = Object.values(sourceCtx.arms)
      .filter((a) => a.verifiedCount > 0 && a.rejectedCount === 0)
      .sort((a, b) => {
        if (b.efficiencyScore !== a.efficiencyScore) return b.efficiencyScore - a.efficiencyScore;
        return a.armId.localeCompare(b.armId);
      });

    for (const candidate of armEntries) {
      const mappedArm = transferArm(descriptor.family, candidate.armId);
      if (mappedArm) {
        return {
          sourceFamily,
          sourceArmId: candidate.armId,
          targetArmId: mappedArm,
          sourceEfficiencyScore: candidate.efficiencyScore,
          sourceVerifiedCount: candidate.verifiedCount,
        };
      }
    }
    return null;
  }

  public exportTenantSnapshot(tenantId: string): readonly MemoryContextSnapshot[] {
    const entries: MemoryContextSnapshot[] = [];
    const sortedKeys = [...this.contexts.keys()].sort();
    for (const key of sortedKeys) {
      const ctx = this.contexts.get(key);
      if (ctx && ctx.descriptor.tenantId === tenantId) {
        entries.push(this.snapshotContext(key, ctx));
      }
    }
    return entries;
  }

  public tenantSnapshotHash(tenantId: string): string {
    return hashOf(this.exportTenantSnapshot(tenantId));
  }

  private snapshotContext(key: string, ctx: MutableContext): MemoryContextSnapshot {
    const arms: Record<string, ArmMemoryStats> = {};
    for (const armId of [...ctx.arms.keys()].sort()) {
      const entry = ctx.arms.get(armId);
      if (entry) {
        arms[armId] = freezeArmStats(entry);
      }
    }
    return {
      contextKey: key,
      descriptor: ctx.descriptor,
      totalObservations: ctx.totalObservations,
      arms,
    };
  }
}
