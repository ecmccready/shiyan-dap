/**
 * Child-process helper for P0 Workspace A restart / takeover checks.
 *
 * Usage:
 *   npx tsx scripts/p0-unified-workspace-a-instance.ts --phase=commit --store=PATH
 *   npx tsx scripts/p0-unified-workspace-a-instance.ts --phase=recover --store=PATH
 */
import { DiskBackedTransactionalSqlExecutor } from "../src/lib/cloud-persistence-neon";
import { UnifiedWorkspaceARuntime } from "../src/lib/unified-workspace-a";
import type { AcquisitionActor } from "../src/lib/acquisition-intelligence";
import type { OnboardingActor } from "../src/lib/external-workbench-onboarding";
import type { CallerPrincipal } from "../src/lib/inter-workbench-coordination";

const SIGNING_SECRET = "aethel-p0-ci-verification-secret-2026";
const TENANT = "tenant-alpha";

function arg(name: string): string {
  const prefix = "--" + name + "=";
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : "";
}

async function main(): Promise<void> {
  const phase = arg("phase");
  const store = arg("store");
  if (!phase || !store) {
    throw new Error("phase and store are required");
  }
  const sql = new DiskBackedTransactionalSqlExecutor(store);
  const runtime = new UnifiedWorkspaceARuntime({
    tenantId: TENANT,
    signingSecret: SIGNING_SECRET,
    sql,
    localCacheDir: store + ".cache-" + phase,
    instanceId: "p0-child-" + phase,
  });

  const acquisitionActor: AcquisitionActor = {
    agentId: "agent-a-compute-discovery",
    tenantId: TENANT,
    role: "OPERATOR",
  };
  const onboardingActor: OnboardingActor = {
    agentId: "agent-alpha-operator",
    tenantId: TENANT,
    role: "ADMIN",
  };
  const coordinator: CallerPrincipal = {
    callerId: "workspace-a-coordinator",
    role: "COORDINATOR",
    tenantId: TENANT,
    scopes: ["coordination:run", "coordination:read", "coordination:ablate"],
  };

  if (phase === "commit") {
    const slice = await runtime.runVerticalSlice({
      acquisitionActor,
      onboardingActor,
      coordinator,
      familyId: "int-matmul",
      opportunityId: "opp-p0-restart",
      workbenchId: "ext-p0-restart-wb",
      approvedBy: "human-approver-p0",
    });
    if (slice.loop.status !== "COMMITTED" || !slice.loop.bitExactVerified) {
      throw new Error("commit phase failed to commit a verified loop");
    }
    process.stdout.write(JSON.stringify({ ok: true, loopId: slice.loop.loopId, outcomes: slice.loop.verifiedUsefulOutcomes }) + "\n");
    return;
  }

  if (phase === "recover") {
    await runtime.ensureReady();
    await runtime.hydrateAll(true);
    const identities = await runtime.cloudStore.listIdentities(TENANT);
    const events = await runtime.cloudStore.listEvents(TENANT);
    const manifests = runtime.coordinator.listManifests();
    const admitted = manifests.find((m) => m.workbenchId === "ext-p0-restart-wb");
    const ledger = runtime.coordinator.getExperienceLedger("wb-execution-optimization");
    const warm = await runtime.coordinate(coordinator, {
      idempotencyKey: "p0-loop-opp-p0-restart-warm",
      tenantId: TENANT,
      familyId: "int-matmul",
      size: 192,
      seed: 19002,
      repeats: 2,
      includeSiliconAdvisory: true,
    });
    process.stdout.write(
      JSON.stringify({
        ok: true,
        identityCount: identities.length,
        eventCount: events.length,
        admitted: Boolean(admitted),
        warmStatus: warm.status,
        warmVerified: warm.bitExactVerified,
        experiencePresent: ledger !== null,
      }) + "\n"
    );
    return;
  }

  throw new Error("unknown phase " + phase);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
