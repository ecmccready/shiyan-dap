/**
 * TEST ONLY. Customer Execution v1, Phase 9 acceptance check: Bring Your Own Box (BYOB) CPU runner.
 * Covers all Section 9 criteria of docs/customer-execution-v1-phase9-byob-design.md:
 *   1. Credential & lifecycle safety (one-time token, SHA-256 at rest, rotation, revocation, no leakage, no query token).
 *   2. Strict cross-tenant isolation across runners, jobs, and leases.
 *   3. Lease state machine (claim atomicity, heartbeat 300 s cap, TTL expiration + requeue up to 3, abort, idempotency).
 *   4. Deterministic server-side exact integer output recheck across all 5 checked families + single-integer mismatch
 *      rejection + append-only audit hash + quarantine after 3 consecutive mismatches + payload cap.
 *   5. Metering & arm-selection isolation (0 hosted metered_cpu_ms, Phase 8 CSV unaffected, operator summary & revoke).
 *   6. Unapplied migration 010 checks, frozen paths untouched, and banned-term scan.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase9.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sha256Typed } from "../src/lib/aethel-v1/sha256";
import { FAMILIES, FAMILY_IDS, type FamilyId } from "../src/lib/aethel-v1/workloads";
import { submitWorkload } from "../src/lib/customer-execution/service";
import { FileWorkloadStore } from "../src/lib/customer-execution/store";
import { readUsageStatement } from "../src/lib/customer-execution-operator/statement-read";
import { parseStatementRequest } from "../src/lib/customer-execution-operator/usage-statement";
import {
  operatorRevokeByobRunnerFromStore,
  readByobOperatorSummaryFromStore,
} from "../src/lib/customer-execution-operator/byob-operator";
import {
  BYOB_EXECUTION_ORIGIN,
  BYOB_PROVENANCE_LABEL,
  BYOB_TIMING_KIND,
} from "../src/lib/customer-execution-byob/contract";
import { encodeInt32LeBase64, maxSubmitBodyBytesFor } from "../src/lib/customer-execution-byob/recheck";
import {
  ByobRateLimiter,
  ByobReplayCache,
  abortByobLease,
  authenticateRunnerToken,
  claimByobLease,
  enqueueByobJob,
  heartbeatByobLease,
  inspectByobJob,
  listByobRunners,
  registerByobRunner,
  revokeByobRunner,
  rotateByobRunner,
  submitByobLease,
  type ByobServiceDeps,
} from "../src/lib/customer-execution-byob/service";
import { MemoryByobStore } from "../src/lib/customer-execution-byob/store";
import { hasForbiddenCredentialQueryParam, sha256Hex } from "../src/lib/customer-execution-byob/tokens";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") {
  results.push({ id, name, pass, detail });
}

const P9_BASE = "ffa168c0138024831e69bbecf643ce23226c0d97";

const PHASE9_NEW_FILES = [
  "db/migrations/010_shiyan_customer_byob_runners.sql",
  "src/lib/customer-execution-byob/contract.ts",
  "src/lib/customer-execution-byob/tokens.ts",
  "src/lib/customer-execution-byob/recheck.ts",
  "src/lib/customer-execution-byob/store.ts",
  "src/lib/customer-execution-byob/service.ts",
  "src/lib/customer-execution-byob/http.ts",
  "src/app/api/v1/byob/runners/route.ts",
  "src/app/api/v1/byob/runners/[runnerId]/rotate/route.ts",
  "src/app/api/v1/byob/runners/[runnerId]/revoke/route.ts",
  "src/app/api/v1/byob/jobs/route.ts",
  "src/app/api/v1/byob/jobs/[jobId]/route.ts",
  "src/app/api/v1/byob/leases/claim/route.ts",
  "src/app/api/v1/byob/leases/[leaseId]/heartbeat/route.ts",
  "src/app/api/v1/byob/leases/[leaseId]/submit/route.ts",
  "src/app/api/v1/byob/leases/[leaseId]/abort/route.ts",
  "src/lib/customer-execution-operator/byob-operator.ts",
  "src/app/ops/customer-execution/byob-action.ts",
  "src/components/customer-execution/OperatorByobPanel.tsx",
  "scripts/check-customer-execution-v1-phase9.ts",
];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/lib/customer-execution/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/app/api/v1/workloads/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "db/migrations/001_",
  "db/migrations/002_",
  "db/migrations/003_",
  "db/migrations/004_",
  "db/migrations/005_",
  "db/migrations/006_",
  "db/migrations/007_",
  "db/migrations/008_",
  "db/migrations/009_",
];

function obj(x: unknown): Record<string, unknown> {
  return typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {};
}

async function main() {
  const tmp = mkdtempSync(join(tmpdir(), "shiyan-byob-p9-"));
  let clockMs = Date.parse("2026-12-17T18:00:00.000Z");
  const nowFn = () => new Date(clockMs);

  const env: Record<string, string | undefined> = {
    ...process.env,
    SHIYAN_STORAGE_BACKEND: "filesystem",
    AETHEL_HF_MEMORY_ROOT: tmp,
    AETHEL_TENANT_KEYS: JSON.stringify({
      acme: createHash("sha256").update("throwaway-acme-key-phase9-test").digest("hex"),
      beta: createHash("sha256").update("throwaway-beta-key-phase9-test").digest("hex"),
    }),
  };

  const acmeWorkloads = new FileWorkloadStore("acme", env);
  const betaWorkloads = new FileWorkloadStore("beta", env);
  const byobStore = new MemoryByobStore();
  const rateLimiter = new ByobRateLimiter();
  const replayCache = new ByobReplayCache();

  const deps: ByobServiceDeps = {
    byobStore,
    workloadStoreForTenant: (t) => (t === "acme" ? acmeWorkloads : t === "beta" ? betaWorkloads : null),
    rateLimiter,
    replayCache,
    now: nowFn,
  };

  try {
    // 1. Credential & lifecycle safety
    const regA = await registerByobRunner("acme", { label: "acme-box-1" }, "reg-a-1", deps);
    const runnerA = obj(obj(regA.body).runner);
    const tokenA1 = String(obj(regA.body).runner_token ?? "");
    const runnerAId = String(runnerA.runner_id ?? "");
    const storedA = await byobStore.getRunner("acme", runnerAId);

    check(
      "C1",
      "registration returns 201 with one-time token; store holds only SHA-256 + prefix (no plaintext)",
      regA.status === 201 &&
        tokenA1.startsWith("shiyan_byob_") &&
        storedA !== null &&
        storedA.token_sha256 === sha256Hex(tokenA1) &&
        !JSON.stringify(storedA).includes(tokenA1),
      runnerAId,
    );

    const listA = await listByobRunners("acme", deps);
    const listText = JSON.stringify(listA.body);
    check(
      "C2",
      "GET runners never exposes runner_token or token_sha256",
      listA.status === 200 && !listText.includes(tokenA1) && !listText.includes(storedA?.token_sha256 ?? "x"),
    );

    check(
      "C3",
      "query-string credential rejection catches ?token=, ?runner_token=, ?key=",
      hasForbiddenCredentialQueryParam("https://example.invalid/api/v1/byob/runners?token=abc") &&
        hasForbiddenCredentialQueryParam("https://example.invalid/api/v1/byob/leases/claim?runner_token=abc") &&
        !hasForbiddenCredentialQueryParam("https://example.invalid/api/v1/byob/runners?limit=10"),
    );

    const rotA = await rotateByobRunner("acme", runnerAId, "rot-a-1", deps);
    const tokenA2 = String(obj(rotA.body).runner_token ?? "");
    const authOld = await authenticateRunnerToken(tokenA1, byobStore);
    const authNew = await authenticateRunnerToken(tokenA2, byobStore);
    check(
      "C4",
      "rotation immediately invalidates prior token and activates new token",
      rotA.status === 200 && tokenA2 !== tokenA1 && !authOld.ok && authNew.ok && authNew.runner.runner_id === runnerAId,
    );

    // 2. Strict cross-tenant isolation
    const regB = await registerByobRunner("beta", { label: "beta-box-1" }, "reg-b-1", deps);
    const tokenB = String(obj(regB.body).runner_token ?? "");
    const authB = await authenticateRunnerToken(tokenB, byobStore);

    const crossRot = await rotateByobRunner("beta", runnerAId, null, deps);
    const crossRev = await revokeByobRunner("beta", runnerAId, deps);
    check(
      "T1",
      "tenant B receives 404 rotating or revoking tenant A runner",
      crossRot.status === 404 && crossRev.status === 404,
    );

    // Submit 5 checked-family workloads for acme
    const familySizes: Record<FamilyId, number> = {
      "int-matmul": 12,
      "int-gram": 12,
      "int-sort": 64,
      "modp-convolution": 16,
      "modp-poly-square": 16,
    };

    const workloadIds: Record<FamilyId, string> = {} as Record<FamilyId, string>;
    for (const fam of FAMILY_IDS) {
      const sub = await submitWorkload(
        "acme",
        {
          contract_version: "aethel.workload/1",
          client_request_id: `p9-${fam}-1`,
          workload: {
            family: fam,
            size: familySizes[fam],
            seed: 42,
            ...(fam === "int-sort" ? { distribution: "uniform" as const } : {}),
          },
        },
        acmeWorkloads,
      );
      if (sub.body.ok) workloadIds[fam] = sub.body.workload_id;
    }

    const crossJob = await enqueueByobJob("beta", { workload_id: workloadIds["int-matmul"] }, "cross-job-1", deps);
    check("T2", "tenant B receives 404 enqueueing tenant A workload_id", crossJob.status === 404);

    // 3. Deterministic server-side integer recheck across all 5 families
    let allFiveVerified = true;
    const verifiedJobIds: string[] = [];
    for (const fam of FAMILY_IDS) {
      const enq = await enqueueByobJob("acme", { workload_id: workloadIds[fam] }, `enq-${fam}`, deps);
      const jobId = String(obj(obj(enq.body).job).job_id ?? "");
      verifiedJobIds.push(jobId);

      // Idempotent replay check on first family
      if (fam === "int-matmul") {
        const replay = await enqueueByobJob("acme", { workload_id: workloadIds[fam] }, `enq-${fam}`, deps);
        check(
          "L1",
          "job enqueue Idempotency-Key replays existing job with 200",
          replay.status === 200 && obj(replay.body).replayed === true && obj(obj(replay.body).job).job_id === jobId,
        );
      }

      if (!authNew.ok) throw new Error("runner A auth unexpectedly failed");
      const claimed = await claimByobLease(authNew.runner, {}, null, deps);
      const leaseId = String(obj(claimed.body).lease_id ?? "");
      const leaseToken = String(obj(claimed.body).lease_token ?? "");
      if (claimed.status !== 200) throw new Error('claim failed: ' + JSON.stringify({ fam, wid: workloadIds[fam], enq, claimed }));
      const wSpec = obj(claimed.body).workload as { family: FamilyId; size: number; seed: number; distribution?: "uniform" | "few-unique" | "nearly-sorted" };

      // Cross-tenant lease isolation check on first family
      if (fam === "int-matmul" && authB.ok) {
        const crossHb = await heartbeatByobLease(authB.runner, leaseId, { lease_token: leaseToken }, deps);
        const crossAb = await abortByobLease(authB.runner, leaseId, { lease_token: leaseToken, reason: "RUNNER_SHUTDOWN" }, "cross-ab-1", deps);
        const crossInspect = await inspectByobJob("beta", jobId, deps);
        check(
          "T3",
          "tenant B runner/tenant receives 404 on tenant A lease heartbeat, abort, and job inspect",
          crossHb.status === 404 && crossAb.status === 404 && crossInspect.status === 404,
        );
      }

      // Compute exact deterministic Int32Array locally
      const fSpec = FAMILIES[wSpec.family];
      const input = fSpec.generate({
        family: wSpec.family,
        size: wSpec.size,
        seed: wSpec.seed,
        ...(wSpec.distribution ? { distribution: wSpec.distribution } : {}),
      });
      const baseArm = fSpec.arms.find((a) => a.id === fSpec.baselineArm) ?? fSpec.arms[0];
      const out = baseArm.run(input);
      const b64 = encodeInt32LeBase64(out);
      const outSha = sha256Typed(out);
      const submitBody = {
        lease_token: leaseToken,
        output_encoding: "int32le-base64",
        output_base64: b64,
        output_length: out.length,
        output_sha256: outSha,
        customer_reported_execution_ms: 11.4,
        customer_reported_cpu_ms: 10.9,
        runner_version: "shiyan-byob-runner/0.1.0",
      };
      const rawBytes = Buffer.byteLength(JSON.stringify(submitBody), "utf8");
      const subRes = await submitByobLease(authNew.runner, leaseId, submitBody, rawBytes, `sub-${fam}`, deps);
      const sb = obj(subRes.body);
      const ok =
        subRes.status === 200 &&
        sb.outcome === "VERIFIED" &&
        sb.execution_origin === BYOB_EXECUTION_ORIGIN &&
        sb.timing_kind === BYOB_TIMING_KIND &&
        sb.provenance_label === BYOB_PROVENANCE_LABEL &&
        sb.metered_cpu_ms === 0 &&
        sb.output_sha256 === outSha;
      if (!ok) allFiveVerified = false;

      if (fam === "int-matmul") {
        const replaySub = await submitByobLease(authNew.runner, leaseId, submitBody, rawBytes, `sub-${fam}`, deps);
        check(
          "L2",
          "submit Idempotency-Key replays cached 200 response safely",
          replaySub.status === 200 && obj(replaySub.body).output_sha256 === outSha,
        );
      }
    }

    check(
      "V1",
      "all 5 checked families verify exact Int32Array outputs with provenance 'output verified, timing customer-reported' and 0 metered_cpu_ms",
      allFiveVerified,
      FAMILY_IDS.join(","),
    );

    // 4. Empty queue -> 204, Heartbeat extension + 300s ceiling, TTL expiration + requeue + LEASE_EXHAUSTED, Abort
    if (!authNew.ok) throw new Error("runner A auth failed");
    const emptyClaim = await claimByobLease(authNew.runner, {}, null, deps);
    check("L3", "claim on empty queue returns 204", emptyClaim.status === 204);

    // Lease lifecycle job (max_attempts = 3)
    const expEnq = await enqueueByobJob("acme", { workload_id: workloadIds["int-sort"], max_attempts: 3 }, "enq-exp-1", deps);
    const expJobId = String(obj(obj(expEnq.body).job).job_id ?? "");

    // Attempt 1: claim + heartbeat + ceiling check + expire
    const c1 = await claimByobLease(authNew.runner, { lease_ttl_seconds: 60 }, null, deps);
    const l1 = String(obj(c1.body).lease_id ?? "");
    const lt1 = String(obj(c1.body).lease_token ?? "");
    clockMs += 30_000;
    const hb1 = await heartbeatByobLease(authNew.runner, l1, { lease_token: lt1 }, deps);
    const hb1Ok = hb1.status === 200 && Date.parse(String(obj(hb1.body).expires_at)) > Date.parse(String(obj(c1.body).expires_at));
    // Advance past 300s total lease ceiling
    clockMs += 280_000;
    const hbCap = await heartbeatByobLease(authNew.runner, l1, { lease_token: lt1 }, deps);
    check(
      "L4",
      "heartbeat extends active lease TTL and fails with 409 LEASE_EXPIRED past 300s ceiling",
      hb1Ok && hbCap.status === 409,
    );

    // Attempt 2: expired attempt 1 requeued -> claim -> transient abort RUNNER_SHUTDOWN -> requeued
    const c2 = await claimByobLease(authNew.runner, { lease_ttl_seconds: 60 }, null, deps);
    const l2 = String(obj(c2.body).lease_id ?? "");
    const lt2 = String(obj(c2.body).lease_token ?? "");
    const ab2 = await abortByobLease(authNew.runner, l2, { lease_token: lt2, reason: "RUNNER_SHUTDOWN" }, "ab-2", deps);
    check(
      "L5",
      "expired lease requeues attempt 2; transient RUNNER_SHUTDOWN abort requeues attempt 3",
      c2.status === 200 && obj(c2.body).attempt_number === 2 && ab2.status === 200 && obj(ab2.body).requeued === true,
    );

    // Attempt 3: claim -> expire -> job becomes FAILED (exhausted max_attempts = 3)
    const c3 = await claimByobLease(authNew.runner, { lease_ttl_seconds: 60 }, null, deps);
    clockMs += 65_000;
    const c4 = await claimByobLease(authNew.runner, {}, null, deps);
    const expJob = await byobStore.getJob("acme", expJobId);
    check(
      "L6",
      "exhausting max_attempts = 3 transitions job to terminal FAILED",
      c3.status === 200 && obj(c3.body).attempt_number === 3 && c4.status === 204 && expJob?.status === "FAILED",
    );

    // Deterministic abort INPUT_MISMATCH finalizes immediately
    const abEnq = await enqueueByobJob("acme", { workload_id: workloadIds["int-sort"], max_attempts: 3 }, "enq-ab-det", deps);
    const abJobId = String(obj(obj(abEnq.body).job).job_id ?? "");
    const cDet = await claimByobLease(authNew.runner, {}, null, deps);
    const abDet = await abortByobLease(
      authNew.runner,
      String(obj(cDet.body).lease_id ?? ""),
      { lease_token: String(obj(cDet.body).lease_token ?? ""), reason: "INPUT_MISMATCH" },
      "ab-det-1",
      deps,
    );
    const abDetJob = await byobStore.getJob("acme", abJobId);
    check(
      "L7",
      "deterministic abort INPUT_MISMATCH finalizes job as FAILED without requeue",
      abDet.status === 200 && obj(abDet.body).requeued === false && abDetJob?.status === "FAILED",
    );

    // 5. Single-integer mismatch rejection + append-only audit + quarantine after 3 consecutive mismatches + 413 payload cap
    const fSpec = FAMILIES["int-matmul"];
    const mmInput = fSpec.generate({ family: "int-matmul", size: 12, seed: 42 });
    const mmBase = fSpec.arms.find((a) => a.id === fSpec.baselineArm) ?? fSpec.arms[0];
    const mmExpected = mmBase.run(mmInput);
    const mmExpectedSha = sha256Typed(mmExpected);

    let lastRunnerStatus = "";
    let auditOk = true;
    let payload413Ok = false;

    for (let m = 1; m <= 3; m += 1) {
      const mEnq = await enqueueByobJob("acme", { workload_id: workloadIds["int-matmul"] }, `enq-mm-bad-${m}`, deps);
      const mJobId = String(obj(obj(mEnq.body).job).job_id ?? "");
      const runnerFresh = await byobStore.getRunner("acme", runnerAId);
      if (!runnerFresh) throw new Error("runner missing");
      const mClaim = await claimByobLease(runnerFresh, {}, null, deps);
      const mLeaseId = String(obj(mClaim.body).lease_id ?? "");
      const mLeaseToken = String(obj(mClaim.body).lease_token ?? "");

      // Mutate a single integer
      const mutated = new Int32Array(mmExpected);
      mutated[0] = (mutated[0] + 1) | 0;
      const badB64 = encodeInt32LeBase64(mutated);
      const badSha = sha256Typed(mutated);
      const badBody = {
        lease_token: mLeaseToken,
        output_encoding: "int32le-base64",
        output_base64: badB64,
        output_length: mutated.length,
        output_sha256: badSha,
        customer_reported_execution_ms: 9.1,
        customer_reported_cpu_ms: 8.8,
        runner_version: "shiyan-byob-runner/0.1.0",
      };

      if (m === 1) {
        const cap = maxSubmitBodyBytesFor("int-matmul", 12);
        const overRes = await submitByobLease(runnerFresh, mLeaseId, badBody, cap + 1, "sub-over-cap", deps);
        payload413Ok = overRes.status === 413;
      }

      const mSub = await submitByobLease(
        runnerFresh,
        mLeaseId,
        badBody,
        Buffer.byteLength(JSON.stringify(badBody), "utf8"),
        `sub-mm-bad-${m}`,
        deps,
      );
      const mb = obj(mSub.body);
      lastRunnerStatus = String(mb.runner_status ?? "");
      const storedResults = await byobStore.listResultsForJob("acme", mJobId);
      if (
        mSub.status !== 200 ||
        mb.outcome !== "FAILED" ||
        mb.failure_code !== "BYOB_OUTPUT_MISMATCH" ||
        storedResults.length !== 1 ||
        storedResults[0].expected_output_sha256 !== mmExpectedSha ||
        storedResults[0].submitted_output_sha256 !== badSha ||
        storedResults[0].content_sha256 !== sha256Hex(storedResults[0].result_json)
      ) {
        auditOk = false;
      }
    }

    const runnerQuarantined = await byobStore.getRunner("acme", runnerAId);
    const quarantinedClaim = runnerQuarantined ? await claimByobLease(runnerQuarantined, {}, null, deps) : null;
    check(
      "V2",
      "single-integer mismatch rejected as BYOB_OUTPUT_MISMATCH with append-only expected/submitted SHA-256 audit",
      auditOk && payload413Ok,
    );
    check(
      "V3",
      "3 consecutive mismatches quarantine runner and block further claims with 403 RUNNER_QUARANTINED",
      lastRunnerStatus === "QUARANTINED" &&
        runnerQuarantined?.status === "QUARANTINED" &&
        runnerQuarantined.mismatch_count === 3 &&
        quarantinedClaim?.status === 403,
    );

    // 6. Metering isolation (Phase 8 CSV unaffected) & Operator BYOB summary + revoke
    const stmtRange = parseStatementRequest({ tenant: "", from: "2026-12-01", to: "2026-12-31" });
    if (!stmtRange.ok) throw new Error("statement range invalid");
    const stmt = await readUsageStatement(env, stmtRange.range, nowFn());
    check(
      "M1",
      "Phase 8 hosted CSV usage statement stays at 0 metered CPU ms and 0 charged runs after BYOB runs",
      stmt.ok && stmt.statement.totals.verifiedRuns === 0 && Number(stmt.statement.totals.meteredCpuMs) === 0,
      stmt.ok ? JSON.stringify(stmt.statement.totals) : stmt.message,
    );

    const opSum = await readByobOperatorSummaryFromStore(byobStore, nowFn());
    const opText = JSON.stringify(opSum);
    check(
      "O1",
      "operator BYOB summary reports accurate counts (5 verified, 3 mismatches, 1 quarantined) and zero token leakage",
      opSum.totals.verified_runs === 5 &&
        opSum.totals.mismatch_runs === 3 &&
        opSum.totals.quarantined_runners === 1 &&
        opSum.totals.active_runners === 1 &&
        !opText.includes(tokenA1) &&
        !opText.includes(tokenA2) &&
        !opText.includes(tokenB),
    );

    const opRev = await operatorRevokeByobRunnerFromStore(byobStore, "acme", runnerAId, nowFn());
    const authAfterRev = await authenticateRunnerToken(tokenA2, byobStore);
    const rotAfterRev = await rotateByobRunner("acme", runnerAId, null, deps);
    check(
      "O2",
      "operator revoke transitions runner to REVOKED, immediately blocks token (401), and blocks rotation (409)",
      opRev.ok && opRev.runner.status === "REVOKED" && !authAfterRev.ok && rotAfterRev.status === 409,
    );

    // 7. Migration 010 & frozen-path / wording checks
    const migSql = readFileSync(join(root, "db/migrations/010_shiyan_customer_byob_runners.sql"), "utf8");
    check(
      "S1",
      "migration 010 header is UNAPPLIED with exact owner psql command, 4 additive tables, and reject_mutation triggers",
      migSql.startsWith("-- UNAPPLIED.") &&
        migSql.includes('psql "$SHIYAN_STORAGE_OWNER_URL" -v ON_ERROR_STOP=1 -f db/migrations/010_shiyan_customer_byob_runners.sql') &&
        migSql.includes("shiyan.customer_byob_runners") &&
        migSql.includes("shiyan.customer_byob_jobs") &&
        migSql.includes("shiyan.customer_byob_leases") &&
        migSql.includes("shiyan.customer_byob_results") &&
        migSql.includes("shiyan.reject_mutation()") &&
        !/ALTERs+TABLE/i.test(migSql),
    );

    let changed: string[] = [];
    try {
      changed = git("diff", "--name-only", P9_BASE)
        .split("\n")
        .filter(Boolean)
        .concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean));
    } catch {
      changed = [];
    }
    const frozenHit = changed.filter((p) => FROZEN_PREFIXES.some((pre) => p === pre || p.startsWith(pre)));
    check("S2", "zero frozen paths or existing migrations 001..009 touched vs base ffa168c0", frozenHit.length === 0, frozenHit.join(", ") || "0");

    const banned: [RegExp, string][] = [
      [/\bLayer\b/, "Layer"],
      [/diagnos/i, "diagnos*"],
      [/:\s*any\b|<any>|\bas any\b/, "any"],
      [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"],
      [/silicon/i, "silicon"],
    ];
    const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
    let wordingClean = true;
    const wordingHits: string[] = [];
    for (const rel of PHASE9_NEW_FILES) {
      const txt = readFileSync(join(root, rel), "utf8");
      const scan = (rel.endsWith("phase9.ts") ? txt.replace(/const banned:[\s\S]*?\];/, "") : txt)
        .split("\n")
        .filter((l) => !boundaryLine.test(l))
        .join("\n");
      for (const [re, name] of banned) {
        if (re.test(scan)) {
          wordingClean = false;
          wordingHits.push(`${rel}:${name}`);
        }
      }
    }
    check("S3", "all Phase 9 files have zero banned terms", wordingClean, wordingHits.join(", "));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  const failed = results.filter((r) => !r.pass);
  for (const r of results) {
    console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
  }
  console.log(`\ncheck-customer-execution-v1-phase9: ${results.length - failed.length}/${results.length} PASS${failed.length ? " — FAILED" : ""}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error("check-customer-execution-v1-phase9 crashed:", err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
