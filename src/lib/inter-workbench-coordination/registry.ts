/**
 * M188 - Persistent Specialized Workbench Registry, Sealed Artifact Envelopes & RBAC.
 *
 * Registers the four first-vertical specialized Workbenches coordinated by Workspace A:
 *   1. wb-compute-discovery (CPU_LIVE) - Agent A opportunity discovery & ranking priors
 *   2. wb-silicon-architecture (SIMULATION_ONLY, evidenceOnly=true) - advisory architectural modeling
 *   3. wb-execution-optimization (CPU_LIVE) - real host CPU execution & bounded experience
 *   4. wb-independent-verification (CPU_LIVE) - Agent B independent bit-exact oracle verification
 */
import {
  ARTIFACT_ENVELOPE_SCHEMA,
  DELEGATION_ENVELOPE_SCHEMA,
  WORKBENCH_MANIFEST_SCHEMA,
  deepFreeze,
  hashOf,
  round3,
  type ArtifactEnvelope,
  type ArtifactKind,
  type CallerPrincipal,
  type CallerScope,
  type DelegationEnvelopePayload,
  type WorkbenchManifest,
  type WorkbenchRole,
  type WorkbenchStatus,
  type WorkbenchSubstrate,
} from "./contract";

export const DEFAULT_WORKBENCH_IDS = Object.freeze({
  computeDiscovery: "wb-compute-discovery",
  siliconArchitecture: "wb-silicon-architecture",
  executionOptimization: "wb-execution-optimization",
  independentVerification: "wb-independent-verification",
} as const);

export interface MutableWorkbenchRecord {
  workbenchId: string;
  displayName: string;
  role: WorkbenchRole;
  substrate: WorkbenchSubstrate;
  evidenceOnly: boolean;
  tenantId: string;
  status: WorkbenchStatus;
  allowedProducedKinds: readonly ArtifactKind[];
  allowedConsumedKinds: readonly ArtifactKind[];
  budgetMs: number;
  consumedCpuMs: number;
}

export function buildManifest(rec: MutableWorkbenchRecord): WorkbenchManifest {
  const unsigned = {
    schema: WORKBENCH_MANIFEST_SCHEMA,
    workbenchId: rec.workbenchId,
    displayName: rec.displayName,
    role: rec.role,
    substrate: rec.substrate,
    evidenceOnly: rec.evidenceOnly,
    tenantId: rec.tenantId,
    status: rec.status,
    allowedProducedKinds: [...rec.allowedProducedKinds],
    allowedConsumedKinds: [...rec.allowedConsumedKinds],
    budgetMs: rec.budgetMs,
    consumedCpuMs: round3(rec.consumedCpuMs),
  };
  return deepFreeze({
    ...unsigned,
    manifestSha256: hashOf(unsigned),
  });
}

export function verifyManifest(manifest: WorkbenchManifest): boolean {
  const { manifestSha256, ...unsigned } = manifest;
  if (hashOf(unsigned) !== manifestSha256) return false;
  if (manifest.role === "SILICON_ARCHITECTURE") {
    if (manifest.substrate !== "SIMULATION_ONLY" || !manifest.evidenceOnly) return false;
  }
  return true;
}

export interface AuthorizationCheck {
  readonly authorized: boolean;
  readonly status: "OK" | "REJECTED_AUTH" | "REJECTED_TENANT_ISOLATION";
  readonly reason: string;
}

export function authorizeCaller(
  caller: CallerPrincipal,
  requiredScope: CallerScope,
  targetTenantId: string,
  requiredRoles?: readonly CallerPrincipal["role"][]
): AuthorizationCheck {
  if (!caller.callerId || caller.role === "EXTERNAL_UNTRUSTED") {
    return { authorized: false, status: "REJECTED_AUTH", reason: "CALLER_UNTRUSTED_OR_MISSING" };
  }
  if (requiredRoles && !requiredRoles.includes(caller.role)) {
    return { authorized: false, status: "REJECTED_AUTH", reason: "CALLER_ROLE_FORBIDDEN" };
  }
  if (!caller.scopes.includes(requiredScope)) {
    return { authorized: false, status: "REJECTED_AUTH", reason: "CALLER_SCOPE_MISSING:" + requiredScope };
  }
  if (caller.tenantId !== targetTenantId) {
    return { authorized: false, status: "REJECTED_TENANT_ISOLATION", reason: "CROSS_TENANT_ACCESS_REFUSED" };
  }
  return { authorized: true, status: "OK", reason: "AUTHORIZED" };
}

export function createArtifactEnvelope<TPayload>(args: {
  artifactId: string;
  kind: ArtifactKind;
  producerWorkbenchId: string;
  consumerWorkbenchId: string;
  tenantId: string;
  substrate: WorkbenchSubstrate;
  evidenceOnly: boolean;
  createdSeq: number;
  parentArtifactIds: readonly string[];
  payload: TPayload;
}): ArtifactEnvelope<TPayload> {
  const payloadSha256 = hashOf(args.payload);
  const unsigned = {
    schema: ARTIFACT_ENVELOPE_SCHEMA,
    artifactId: args.artifactId,
    kind: args.kind,
    producerWorkbenchId: args.producerWorkbenchId,
    consumerWorkbenchId: args.consumerWorkbenchId,
    tenantId: args.tenantId,
    substrate: args.substrate,
    evidenceOnly: args.evidenceOnly,
    createdSeq: args.createdSeq,
    parentArtifactIds: [...args.parentArtifactIds],
    payload: args.payload,
    payloadSha256,
  };
  return deepFreeze({
    ...unsigned,
    envelopeSha256: hashOf(unsigned),
  });
}

export interface ArtifactVerificationOutcome {
  readonly valid: boolean;
  readonly status: "OK" | "REJECTED_ARTIFACT_TAMPER" | "REJECTED_CROSS_TENANT_ARTIFACT";
  readonly reason: string;
}

export function verifyArtifactEnvelope(
  envelope: ArtifactEnvelope,
  expectedTenantId: string,
  expectedConsumerWorkbenchId?: string
): ArtifactVerificationOutcome {
  if (envelope.tenantId !== expectedTenantId) {
    return { valid: false, status: "REJECTED_CROSS_TENANT_ARTIFACT", reason: "ARTIFACT_TENANT_MISMATCH" };
  }
  if (expectedConsumerWorkbenchId && envelope.consumerWorkbenchId !== expectedConsumerWorkbenchId) {
    return { valid: false, status: "REJECTED_ARTIFACT_TAMPER", reason: "ARTIFACT_CONSUMER_MISMATCH" };
  }
  const recomputedPayloadSha = hashOf(envelope.payload);
  if (recomputedPayloadSha !== envelope.payloadSha256) {
    return { valid: false, status: "REJECTED_ARTIFACT_TAMPER", reason: "ARTIFACT_PAYLOAD_SHA256_MISMATCH" };
  }
  const { envelopeSha256, ...unsigned } = envelope;
  if (hashOf(unsigned) !== envelopeSha256) {
    return { valid: false, status: "REJECTED_ARTIFACT_TAMPER", reason: "ARTIFACT_ENVELOPE_SHA256_MISMATCH" };
  }
  if (envelope.kind === "SILICON_ADVISORY_EVIDENCE" && (envelope.substrate !== "SIMULATION_ONLY" || !envelope.evidenceOnly)) {
    return { valid: false, status: "REJECTED_ARTIFACT_TAMPER", reason: "SILICON_SUBSTRATE_BOUNDARY_VIOLATION" };
  }
  if (envelope.kind === "EXECUTION_RESULT" && envelope.substrate !== "CPU_LIVE") {
    return { valid: false, status: "REJECTED_ARTIFACT_TAMPER", reason: "EXECUTION_SUBSTRATE_MUST_BE_CPU_LIVE" };
  }
  return { valid: true, status: "OK", reason: "ARTIFACT_VERIFIED" };
}

export function createDelegationPayload(
  args: Omit<DelegationEnvelopePayload, "schema">
): DelegationEnvelopePayload {
  return deepFreeze({
    schema: DELEGATION_ENVELOPE_SCHEMA,
    ...args,
  });
}

export class WorkbenchRegistry {
  private readonly records = new Map<string, MutableWorkbenchRecord>();
  private failoverCounter = 1;

  constructor(tenantId: string, defaultBudgetMs = 60_000) {
    this.registerInternal({
      workbenchId: DEFAULT_WORKBENCH_IDS.computeDiscovery,
      displayName: "Compute Discovery Workbench (Agent A)",
      role: "COMPUTE_DISCOVERY",
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      tenantId,
      status: "ACTIVE",
      allowedProducedKinds: ["OPPORTUNITY_PROPOSAL", "LEARNING_UPDATE"],
      allowedConsumedKinds: ["VERIFICATION_VERDICT", "LEARNING_UPDATE"],
      budgetMs: defaultBudgetMs,
      consumedCpuMs: 0,
    });

    this.registerInternal({
      workbenchId: DEFAULT_WORKBENCH_IDS.siliconArchitecture,
      displayName: "Silicon Architecture Workbench (SIMULATION_ONLY)",
      role: "SILICON_ARCHITECTURE",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      tenantId,
      status: "ACTIVE",
      allowedProducedKinds: ["SILICON_ADVISORY_EVIDENCE"],
      allowedConsumedKinds: ["OPPORTUNITY_PROPOSAL"],
      budgetMs: defaultBudgetMs,
      consumedCpuMs: 0,
    });

    this.registerInternal({
      workbenchId: DEFAULT_WORKBENCH_IDS.executionOptimization,
      displayName: "Execution & Optimization Workbench",
      role: "EXECUTION_OPTIMIZATION",
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      tenantId,
      status: "ACTIVE",
      allowedProducedKinds: ["EXECUTION_RESULT"],
      allowedConsumedKinds: ["DELEGATION_ENVELOPE", "OPPORTUNITY_PROPOSAL"],
      budgetMs: defaultBudgetMs,
      consumedCpuMs: 0,
    });

    this.registerInternal({
      workbenchId: DEFAULT_WORKBENCH_IDS.independentVerification,
      displayName: "Independent Verification Workbench (Agent B)",
      role: "INDEPENDENT_VERIFICATION",
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      tenantId,
      status: "ACTIVE",
      allowedProducedKinds: ["VERIFICATION_VERDICT"],
      allowedConsumedKinds: ["EXECUTION_RESULT"],
      budgetMs: defaultBudgetMs,
      consumedCpuMs: 0,
    });
  }

  private registerInternal(rec: MutableWorkbenchRecord): void {
    this.records.set(rec.workbenchId, { ...rec });
  }

  loadManifests(manifests: readonly WorkbenchManifest[], failoverCounter: number): void {
    this.records.clear();
    for (const m of manifests) {
      if (!verifyManifest(m)) {
        throw new Error("PERSISTENCE_COMMITTED_TAMPER: invalid workbench manifest " + m.workbenchId);
      }
      this.records.set(m.workbenchId, {
        workbenchId: m.workbenchId,
        displayName: m.displayName,
        role: m.role,
        substrate: m.substrate,
        evidenceOnly: m.evidenceOnly,
        tenantId: m.tenantId,
        status: m.status,
        allowedProducedKinds: [...m.allowedProducedKinds],
        allowedConsumedKinds: [...m.allowedConsumedKinds],
        budgetMs: m.budgetMs,
        consumedCpuMs: m.consumedCpuMs,
      });
    }
    this.failoverCounter = failoverCounter;
  }

  getFailoverCounter(): number {
    return this.failoverCounter;
  }

  getManifest(workbenchId: string): WorkbenchManifest | null {
    const rec = this.records.get(workbenchId);
    return rec ? buildManifest(rec) : null;
  }

  listManifests(): readonly WorkbenchManifest[] {
    return deepFreeze(
      [...this.records.values()]
        .sort((a, b) => a.workbenchId.localeCompare(b.workbenchId))
        .map((r) => buildManifest(r))
    );
  }

  findActiveByRole(role: WorkbenchRole, tenantId: string): WorkbenchManifest | null {
    const candidates = [...this.records.values()]
      .filter((r) => r.role === role && r.tenantId === tenantId && r.status === "ACTIVE")
      .sort((a, b) => {
        const defaultIds = Object.values(DEFAULT_WORKBENCH_IDS);
        const aDefault = defaultIds.includes(a.workbenchId as (typeof defaultIds)[number]) ? 0 : 1;
        const bDefault = defaultIds.includes(b.workbenchId as (typeof defaultIds)[number]) ? 0 : 1;
        if (aDefault !== bDefault) return aDefault - bDefault;
        return a.workbenchId.localeCompare(b.workbenchId);
      });
    return candidates.length > 0 ? buildManifest(candidates[0]) : null;
  }

  registerAdmittedExternalWorkbench(input: {
    readonly workbenchId: string;
    readonly displayName: string;
    readonly tenantId: string;
    readonly budgetMs: number;
  }): WorkbenchManifest {
    const existing = this.records.get(input.workbenchId);
    if (existing) {
      if (existing.tenantId !== input.tenantId) {
        throw new Error("TENANT_MISMATCH:" + input.workbenchId);
      }
      existing.status = "ACTIVE";
      return buildManifest(existing);
    }
    const rec: MutableWorkbenchRecord = {
      workbenchId: input.workbenchId,
      displayName: input.displayName,
      role: "EXECUTION_OPTIMIZATION",
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      tenantId: input.tenantId,
      status: "ACTIVE",
      allowedProducedKinds: ["EXECUTION_RESULT"],
      allowedConsumedKinds: ["DELEGATION_ENVELOPE", "OPPORTUNITY_PROPOSAL"],
      budgetMs: input.budgetMs,
      consumedCpuMs: 0,
    };
    this.registerInternal(rec);
    return buildManifest(rec);
  }

  recordCpuCharge(workbenchId: string, cpuMs: number): void {
    const rec = this.records.get(workbenchId);
    if (!rec) throw new Error("unknown workbench " + workbenchId);
    rec.consumedCpuMs = round3(rec.consumedCpuMs + cpuMs);
  }

  quarantine(workbenchId: string): WorkbenchManifest {
    const rec = this.records.get(workbenchId);
    if (!rec) throw new Error("unknown workbench " + workbenchId);
    rec.status = "QUARANTINED";
    return buildManifest(rec);
  }

  recover(workbenchId: string): WorkbenchManifest {
    const rec = this.records.get(workbenchId);
    if (!rec) throw new Error("unknown workbench " + workbenchId);
    if (rec.status !== "QUARANTINED") {
      throw new Error("WORKBENCH_NOT_QUARANTINED:" + workbenchId);
    }
    rec.status = "ACTIVE";
    return buildManifest(rec);
  }

  provisionIsolatedExecutionFailover(tenantId: string, budgetMs: number): WorkbenchManifest {
    this.failoverCounter += 1;
    const suffix = String(this.failoverCounter).padStart(2, "0");
    const id = DEFAULT_WORKBENCH_IDS.executionOptimization + "-" + suffix;
    const rec: MutableWorkbenchRecord = {
      workbenchId: id,
      displayName: "Execution & Optimization Workbench (Failover " + suffix + ")",
      role: "EXECUTION_OPTIMIZATION",
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      tenantId,
      status: "ACTIVE",
      allowedProducedKinds: ["EXECUTION_RESULT"],
      allowedConsumedKinds: ["DELEGATION_ENVELOPE", "OPPORTUNITY_PROPOSAL"],
      budgetMs,
      consumedCpuMs: 0,
    };
    this.registerInternal(rec);
    return buildManifest(rec);
  }
}
