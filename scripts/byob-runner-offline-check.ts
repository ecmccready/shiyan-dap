/**
 * TEST ONLY. Customer Execution v1, Phase 9 — offline acceptance check for the BYOB reference outbound CPU runner.
 *
 * Starts a loopback HTTP server that dispatches to the real Next.js route handlers for POST /api/v1/workloads and
 * /api/v1/byob/**, backed by filesystem storage in a temporary directory. No database is used and no migration is
 * applied. The reference runner (scripts/byob-reference-runner.ts) talks to that server over outbound HTTP only.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/byob-runner-offline-check.ts
 */
import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { FAMILY_IDS, type FamilyId } from "../src/lib/aethel-v1/workloads";
import { POST as workloadPost } from "../src/app/api/v1/workloads/route";
import { POST as runnersPost } from "../src/app/api/v1/byob/runners/route";
import { POST as jobsPost } from "../src/app/api/v1/byob/jobs/route";
import { GET as jobGet } from "../src/app/api/v1/byob/jobs/[jobId]/route";
import { POST as claimPost } from "../src/app/api/v1/byob/leases/claim/route";
import { POST as heartbeatPost } from "../src/app/api/v1/byob/leases/[leaseId]/heartbeat/route";
import { POST as submitPost } from "../src/app/api/v1/byob/leases/[leaseId]/submit/route";
import { POST as abortPost } from "../src/app/api/v1/byob/leases/[leaseId]/abort/route";
import {
  abortLease,
  buildSubmitPayload,
  claimLease,
  computeClaimedWorkload,
  heartbeatLease,
  parseCliArgs,
  processLease,
  readRunnerConfig,
  runRunner,
  submitLease,
  type ClaimedLease,
  type RunnerConfig,
} from "./byob-reference-runner";

const PROVENANCE = "output verified, timing customer-reported";
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") {
  results.push({ id, name, pass, detail });
}
function obj(x: unknown): Record<string, unknown> {
  return typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {};
}

type Seen = { method: string; path: string; hasAuth: boolean; hasIdem: boolean; query: boolean };
const seen: Seen[] = [];

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array));
  return Buffer.concat(chunks);
}

async function dispatch(req: IncomingMessage, res: ServerResponse, origin: string): Promise<void> {
  const url = new URL(req.url ?? "/", origin);
  const method = req.method ?? "GET";
  seen.push({
    method,
    path: url.pathname,
    hasAuth: typeof req.headers.authorization === "string",
    hasIdem: typeof req.headers["idempotency-key"] === "string",
    query: url.search.length > 0,
  });
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === "string") headers.set(k, v);
    else if (Array.isArray(v)) headers.set(k, v.join(", "));
  }
  const raw = method === "GET" || method === "HEAD" ? undefined : await readBody(req);
  const request = new Request(url, { method, headers, body: raw && raw.length ? new Uint8Array(raw) : undefined });
  const leaseMatch = /^\/api\/v1\/byob\/leases\/([^/]+)\/(heartbeat|submit|abort)$/.exec(url.pathname);
  const jobMatch = /^\/api\/v1\/byob\/jobs\/([^/]+)$/.exec(url.pathname);
  let response: Response;
  if (method === "POST" && url.pathname === "/api/v1/workloads") response = await workloadPost(request);
  else if (method === "POST" && url.pathname === "/api/v1/byob/runners") response = await runnersPost(request);
  else if (method === "POST" && url.pathname === "/api/v1/byob/jobs") response = await jobsPost(request);
  else if (method === "GET" && jobMatch) response = await jobGet(request, { params: Promise.resolve({ jobId: decodeURIComponent(jobMatch[1]) }) });
  else if (method === "POST" && url.pathname === "/api/v1/byob/leases/claim") response = await claimPost(request);
  else if (method === "POST" && leaseMatch && leaseMatch[2] === "heartbeat") response = await heartbeatPost(request, { params: Promise.resolve({ leaseId: decodeURIComponent(leaseMatch[1]) }) });
  else if (method === "POST" && leaseMatch && leaseMatch[2] === "submit") response = await submitPost(request, { params: Promise.resolve({ leaseId: decodeURIComponent(leaseMatch[1]) }) });
  else if (method === "POST" && leaseMatch && leaseMatch[2] === "abort") response = await abortPost(request, { params: Promise.resolve({ leaseId: decodeURIComponent(leaseMatch[1]) }) });
  else response = new Response(JSON.stringify({ ok: false, code: "NOT_FOUND" }), { status: 404 });
  const text = Buffer.from(await response.arrayBuffer());
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(text);
}

type JsonRes = { status: number; body: Record<string, unknown> | null };

async function tenantCall(base: string, key: string, method: "GET" | "POST", path: string, body?: unknown, idem?: string): Promise<JsonRes> {
  const headers: Record<string, string> = { Authorization: "Bearer " + key, Accept: "application/json" };
  if (idem) headers["Idempotency-Key"] = idem;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(base + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    const p: unknown = text ? JSON.parse(text) : null;
    parsed = typeof p === "object" && p !== null ? (p as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }
  return { status: res.status, body: parsed };
}

const SIZES: Record<FamilyId, number> = {
  "int-matmul": 12,
  "int-gram": 12,
  "int-sort": 64,
  "modp-convolution": 16,
  "modp-poly-square": 16,
};

async function main() {
  const tmp = mkdtempSync(join(tmpdir(), "shiyan-byob-runner-"));
  const tenantKey = "throwaway-runner-check-" + randomBytes(12).toString("hex");
  process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
  process.env.AETHEL_HF_MEMORY_ROOT = tmp;
  process.env.AETHEL_TENANT_KEYS = JSON.stringify({ pilot: createHash("sha256").update(tenantKey).digest("hex") });
  delete process.env.VERCEL_ENV;

  let origin = "";
  const server = createServer((req, res) => {
    dispatch(req, res, origin).catch(() => {
      res.statusCode = 500;
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;

  const logs: string[] = [];
  const secrets: string[] = [tenantKey];
  try {
    // R0: CLI and configuration handling never needs or reveals values
    const cfgMissing = readRunnerConfig({});
    check("R0a", "missing env is reported by variable name only", !cfgMissing.ok && cfgMissing.problems.length === 2);
    const cfgBad = readRunnerConfig({ SHIYAN_BYOB_BASE_URL: "http://example.invalid", SHIYAN_BYOB_RUNNER_TOKEN: "x".repeat(20) });
    check("R0b", "plain http to a non-loopback host is rejected", !cfgBad.ok);
    const args = parseCliArgs(["--once", "--dry-run"]);
    check("R0c", "--once, --dry-run, --max-jobs and --help parse", args.once && args.dryRun && args.maxJobs === 1 && parseCliArgs(["--max-jobs", "5"]).maxJobs === 5 && parseCliArgs(["--help"]).help && parseCliArgs(["--bogus"]).errors.length === 1);

    // Setup: register runner, submit workloads for all 5 families, enqueue jobs
    const reg = await tenantCall(origin, tenantKey, "POST", "/api/v1/byob/runners", { label: "offline-reference-runner" }, "runner-reg-1");
    const runnerToken = String(obj(reg.body).runner_token ?? "");
    const runnerId = String(obj(obj(reg.body).runner).runner_id ?? "");
    secrets.push(runnerToken);
    check("R1", "runner registered over HTTP with one-time token", reg.status === 201 && runnerToken.length > 0 && runnerId.startsWith("br-"));
    const config: RunnerConfig = { baseUrl: origin, runnerToken };

    const stamp = Date.now().toString(36);
    const enqueueFamily = async (fam: FamilyId, tag: string): Promise<string> => {
      const wl = await tenantCall(origin, tenantKey, "POST", "/api/v1/workloads", {
        contract_version: "aethel.workload/1",
        client_request_id: "runner-" + tag + "-" + fam + "-" + stamp,
        workload: { family: fam, size: SIZES[fam], seed: 42, ...(fam === "int-sort" ? { distribution: "uniform" } : {}) },
      });
      const wid = String(obj(wl.body).workload_id ?? "");
      const job = await tenantCall(origin, tenantKey, "POST", "/api/v1/byob/jobs", { workload_id: wid, target_runner_id: runnerId }, "job-" + tag + "-" + fam + "-" + stamp);
      return String(obj(obj(job.body).job).job_id ?? "");
    };

    const jobIds: Record<string, string> = {};
    for (const fam of FAMILY_IDS) jobIds[fam] = await enqueueFamily(fam, "ok");

    // R2: reference runner processes all 5 families end to end
    let replayChecked = false;
    let replayOk = false;
    const summary = await runRunner(config, {
      maxJobs: 5,
      idleExit: true,
      pollMs: 250,
      maxIdlePolls: 1,
      log: (l) => logs.push(l),
      afterSubmit: async (lease, payload, key, first) => {
        if (replayChecked) return;
        replayChecked = true;
        const replay = await submitLease(config, lease.lease_id, payload, key);
        replayOk =
          first.status === 200 &&
          replay.status === 200 &&
          obj(replay.body).outcome === "VERIFIED" &&
          obj(replay.body).output_sha256 === obj(first.body).output_sha256 &&
          obj(replay.body).attempt_number === obj(first.body).attempt_number;
      },
    });
    const familiesSeen = new Set(summary.reports.map((r) => r.family));
    check(
      "R2",
      "reference runner verifies all 5 families with the provenance label",
      summary.processed === 5 && summary.verified === 5 && FAMILY_IDS.every((f) => familiesSeen.has(f)) &&
        summary.reports.every((r) => r.provenance_label === PROVENANCE),
      "processed=" + summary.processed + " verified=" + summary.verified,
    );
    check("R3", "runner sends a heartbeat on every lease before submit", summary.reports.length === 5 && summary.reports.every((r) => r.heartbeat_ok && r.heartbeats >= 1));
    check("R4", "submit Idempotency-Key replay returns the same VERIFIED outcome", replayOk);

    let inspectedOk = true;
    for (const fam of FAMILY_IDS) {
      const ins = await tenantCall(origin, tenantKey, "GET", "/api/v1/byob/jobs/" + jobIds[fam]);
      const job = obj(obj(ins.body).job);
      const rs = Array.isArray(obj(ins.body).results) ? (obj(ins.body).results as unknown[]) : [];
      if (!(ins.status === 200 && job.status === "VERIFIED" && rs.length === 1 && obj(rs[0]).provenance_label === PROVENANCE && obj(ins.body).metered_cpu_ms === 0)) inspectedOk = false;
    }
    check("R5", "tenant job inspection shows VERIFIED, one result each, label, 0 hosted metered CPU ms", inspectedOk);

    const idle = await claimLease(config);
    check("R6", "claim on an empty queue returns idle (HTTP 204)", idle.kind === "idle");

    // R7: single-integer mismatch is rejected by the server recheck
    const mmJob = await enqueueFamily("int-matmul", "mismatch");
    const mmClaim = await claimLease(config);
    let mismatchOk = false;
    let mismatchDetail = "claim " + mmClaim.kind;
    if (mmClaim.kind === "claimed") {
      secrets.push(mmClaim.lease.lease_token);
      const rep = await processLease(config, mmClaim.lease, {
        transformOutput: (out) => {
          const copy = Int32Array.from(out);
          copy[0] = (copy[0] + 1) | 0;
          return copy;
        },
      });
      const ins = await tenantCall(origin, tenantKey, "GET", "/api/v1/byob/jobs/" + mmJob);
      const job = obj(obj(ins.body).job);
      mismatchOk = rep.status === "FAILED" && rep.failure_code === "BYOB_OUTPUT_MISMATCH" && job.status === "FAILED";
      mismatchDetail = rep.status + "/" + String(rep.failure_code) + " job=" + String(job.status);
    }
    check("R7", "mutating one output integer yields FAILED BYOB_OUTPUT_MISMATCH", mismatchOk, mismatchDetail);

    // R8: input commitment mismatch aborts with INPUT_MISMATCH
    const sortJob = await enqueueFamily("int-sort", "input");
    const sortClaim = await claimLease(config);
    let abortOk = false;
    let abortDetail = "claim " + sortClaim.kind;
    if (sortClaim.kind === "claimed") {
      secrets.push(sortClaim.lease.lease_token);
      const tampered: ClaimedLease = { ...sortClaim.lease, workload: { ...sortClaim.lease.workload, input_sha256: "0".repeat(64) } };
      const rep = await processLease(config, tampered);
      const ins = await tenantCall(origin, tenantKey, "GET", "/api/v1/byob/jobs/" + sortJob);
      const job = obj(obj(ins.body).job);
      abortOk = rep.status === "ABORTED" && rep.abort_reason === "INPUT_MISMATCH" && job.status === "FAILED";
      abortDetail = rep.status + "/" + String(rep.abort_reason) + " job=" + String(job.status);
    }
    check("R8", "input_sha256 mismatch aborts the lease with INPUT_MISMATCH and finalizes the job FAILED", abortOk, abortDetail);

    // R9: unsupported family aborts with UNSUPPORTED_FAMILY
    const gramJob = await enqueueFamily("int-gram", "unsupported");
    const gramClaim = await claimLease(config);
    let unsupOk = false;
    let unsupDetail = "claim " + gramClaim.kind;
    if (gramClaim.kind === "claimed") {
      secrets.push(gramClaim.lease.lease_token);
      const local = computeClaimedWorkload({ ...gramClaim.lease.workload, arm: "no-such-arm" });
      const rep = await processLease(config, { ...gramClaim.lease, workload: { ...gramClaim.lease.workload, arm: "no-such-arm" } });
      const ins = await tenantCall(origin, tenantKey, "GET", "/api/v1/byob/jobs/" + gramJob);
      unsupOk = !local.ok && local.reason === "UNSUPPORTED_FAMILY" && rep.status === "ABORTED" && rep.abort_reason === "UNSUPPORTED_FAMILY";
      unsupDetail = rep.status + "/" + String(rep.abort_reason) + " job=" + String(obj(obj(ins.body).job).status);
      // abort with the real lease so nothing is left leased if the tampered path failed
      if (!unsupOk) await abortLease(config, gramClaim.lease, "RUNNER_SHUTDOWN");
    }
    check("R9", "unsupported arm aborts the lease with UNSUPPORTED_FAMILY", unsupOk, unsupDetail);

    // R10: heartbeat extends the lease expiry on an active lease
    await enqueueFamily("modp-poly-square", "hb");
    const hbClaim = await claimLease(config);
    let hbOk = false;
    if (hbClaim.kind === "claimed") {
      secrets.push(hbClaim.lease.lease_token);
      const hb = await heartbeatLease(config, hbClaim.lease);
      hbOk = hb.status === 200 && typeof obj(hb.body).expires_at === "string" && Date.parse(String(obj(hb.body).expires_at)) >= Date.parse(hbClaim.lease.expires_at);
      const computed = computeClaimedWorkload(hbClaim.lease.workload);
      if (computed.ok) await submitLease(config, hbClaim.lease.lease_id, buildSubmitPayload(hbClaim.lease, computed.output, computed.executionMs, computed.cpuMs), "hb-submit-1");
    }
    check("R10", "heartbeat on an active lease returns 200 with expires_at not earlier than the claim expiry", hbOk);

    // R11: wire discipline — bearer header on every call, idempotency on claim/submit/abort, no credentials in query strings
    const runnerCalls = seen.filter((s) => s.path.startsWith("/api/v1/byob/leases/"));
    const idemNeeded = runnerCalls.filter((s) => /\/(claim|submit|abort)$/.test(s.path));
    check(
      "R11",
      "every runner call carries Authorization, claim/submit/abort carry Idempotency-Key, and no request uses a query string",
      runnerCalls.length > 0 && runnerCalls.every((s) => s.hasAuth) && idemNeeded.every((s) => s.hasIdem) && seen.every((s) => !s.query),
      runnerCalls.length + " runner calls",
    );

    // R12: no secret appears in runner log lines
    const logText = logs.join("\n");
    check("R12", "runner log lines never contain the runner token, tenant key, lease tokens, or base URL", secrets.every((s) => !s || !logText.includes(s)) && !logText.includes(origin) && !logText.includes("127.0.0.1"), logs.length + " log lines");
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    rmSync(tmp, { recursive: true, force: true });
  }

  const failed = results.filter((r) => !r.pass);
  for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
  console.log("\nbyob-runner-offline-check: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error("byob-runner-offline-check crashed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
