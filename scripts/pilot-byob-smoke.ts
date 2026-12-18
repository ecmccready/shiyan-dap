/**
 * Customer Execution v1, Phase 9 — single-tenant BYOB pilot smoke test (live mode).
 *
 * For use only AFTER the database owner has applied db/migrations/010_shiyan_customer_byob_runners.sql.
 * Flow for one tenant, over outbound HTTPS only:
 *   register (or reuse) a runner -> submit one aethel.workload/1 workload per checked family -> enqueue BYOB jobs ->
 *   reference runner claims, computes, heartbeats, submits -> tenant inspects each job -> pass/fail summary.
 * Before migration 010 is applied, use the offline acceptance check instead:
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/byob-runner-offline-check.ts
 *
 * Environment (values are never printed):
 *   SHIYAN_BYOB_BASE_URL       deployment base URL (https; http only for loopback)
 *   SHIYAN_BYOB_TENANT_KEY     API key of the single pilot tenant
 *   SHIYAN_BYOB_RUNNER_TOKEN   optional existing runner token; when unset a new runner is registered for this pilot
 *
 * Flags: --dry-run | --keep-runner | --help
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/pilot-byob-smoke.ts
 */
import { randomBytes } from "node:crypto";
import { FAMILY_IDS, type FamilyId } from "../src/lib/aethel-v1/workloads";
import { readRunnerConfig, runRunner, type RunnerConfig } from "./byob-reference-runner";

const PROVENANCE = "output verified, timing customer-reported";
const TENANT_KEY_ENV = "SHIYAN_BYOB_TENANT_KEY";
const RUNNER_TOKEN_ENV = "SHIYAN_BYOB_RUNNER_TOKEN";

const SIZES: Record<FamilyId, number> = {
  "int-matmul": 16,
  "int-gram": 16,
  "int-sort": 256,
  "modp-convolution": 32,
  "modp-poly-square": 32,
};

type JsonRes = { status: number; body: Record<string, unknown> | null };

function obj(x: unknown): Record<string, unknown> {
  return typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {};
}

async function call(base: string, bearer: string, method: "GET" | "POST", path: string, body?: unknown, idem?: string): Promise<JsonRes> {
  const headers: Record<string, string> = { Authorization: "Bearer " + bearer, Accept: "application/json" };
  if (idem) headers["Idempotency-Key"] = idem;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(base + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: "error" });
  const text = await res.text();
  try {
    const p: unknown = text ? JSON.parse(text) : null;
    return { status: res.status, body: typeof p === "object" && p !== null ? (p as Record<string, unknown>) : null };
  } catch {
    return { status: res.status, body: null };
  }
}

function codeOf(r: JsonRes): string {
  return "HTTP " + r.status + (r.body && typeof r.body.code === "string" ? " " + r.body.code : "");
}

const HELP = [
  "Single-tenant BYOB pilot smoke test (live mode; run only after migration 010 is applied)",
  "",
  "Usage: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/pilot-byob-smoke.ts [--dry-run] [--keep-runner]",
  "",
  "Environment (values are never printed):",
  "  SHIYAN_BYOB_BASE_URL      deployment base URL",
  "  " + TENANT_KEY_ENV + "     pilot tenant API key",
  "  " + RUNNER_TOKEN_ENV + "  optional existing runner token (otherwise a runner is registered and revoked at the end)",
  "",
  "Flags:",
  "  --dry-run       validate configuration only; makes no network request",
  "  --keep-runner   do not revoke a runner registered by this pilot",
  "  --help          show this help",
].join("\n");

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(HELP);
    return 0;
  }
  const unknown = argv.filter((a) => a !== "--dry-run" && a !== "--keep-runner");
  if (unknown.length) {
    console.error("argument error: unknown argument; run with --help");
    return 2;
  }
  const dryRun = argv.includes("--dry-run");
  const keepRunner = argv.includes("--keep-runner");

  const tenantKey = (process.env[TENANT_KEY_ENV] ?? "").trim();
  const baseCfg = readRunnerConfig({ ...process.env, [RUNNER_TOKEN_ENV]: (process.env[RUNNER_TOKEN_ENV] ?? "").trim() || "placeholder-token-for-base-url-check" });
  const problems: string[] = baseCfg.ok ? [] : [...baseCfg.problems];
  if (!tenantKey) problems.push(TENANT_KEY_ENV + " is not set");

  if (dryRun) {
    for (const name of ["SHIYAN_BYOB_BASE_URL", TENANT_KEY_ENV, RUNNER_TOKEN_ENV]) {
      console.log("dry-run: " + name + " " + ((process.env[name] ?? "").trim() ? "is set" : "is not set"));
    }
    console.log("dry-run: configuration " + (problems.length ? "invalid (" + problems.join("; ") + ")" : "valid"));
    console.log("dry-run: no network request made");
    return problems.length ? 1 : 0;
  }
  if (problems.length || !baseCfg.ok) {
    console.error("configuration error: " + problems.join("; "));
    return 2;
  }
  const base = baseCfg.config.baseUrl;
  const stamp = Date.now().toString(36) + "-" + randomBytes(3).toString("hex");
  const lines: string[] = [];
  let failures = 0;
  const record = (ok: boolean, text: string) => {
    if (!ok) failures += 1;
    lines.push((ok ? "PASS " : "FAIL ") + text);
  };

  let runnerId = "";
  let runnerToken = (process.env[RUNNER_TOKEN_ENV] ?? "").trim();
  let registeredHere = false;

  if (runnerToken) {
    console.log("runner: using existing runner token from " + RUNNER_TOKEN_ENV);
  } else {
    const reg = await call(base, tenantKey, "POST", "/api/v1/byob/runners", { label: "pilot-smoke-" + stamp }, "pilot-reg-" + stamp);
    runnerToken = String(obj(reg.body).runner_token ?? "");
    runnerId = String(obj(obj(reg.body).runner).runner_id ?? "");
    registeredHere = reg.status === 201 && runnerToken.length > 0;
    record(registeredHere, "register pilot runner (" + codeOf(reg) + ")");
    if (!registeredHere) {
      for (const l of lines) console.log(l);
      console.log("pilot: stopped before job dispatch; if storage is unavailable, confirm migration 010 has been applied by the database owner");
      return 1;
    }
  }

  const jobs: { family: FamilyId; jobId: string }[] = [];
  for (const fam of FAMILY_IDS) {
    const wl = await call(base, tenantKey, "POST", "/api/v1/workloads", {
      contract_version: "aethel.workload/1",
      client_request_id: "pilot-" + fam + "-" + stamp,
      workload: { family: fam, size: SIZES[fam], seed: 42, ...(fam === "int-sort" ? { distribution: "uniform" } : {}) },
    });
    const wid = String(obj(wl.body).workload_id ?? "");
    if (wl.status !== 201 || !wid) {
      record(false, fam + ": submit workload (" + codeOf(wl) + ")");
      continue;
    }
    const body: Record<string, unknown> = { workload_id: wid };
    if (runnerId) body.target_runner_id = runnerId;
    const job = await call(base, tenantKey, "POST", "/api/v1/byob/jobs", body, "pilot-job-" + fam + "-" + stamp);
    const jobId = String(obj(obj(job.body).job).job_id ?? "");
    if ((job.status !== 201 && job.status !== 200) || !jobId) {
      record(false, fam + ": enqueue BYOB job (" + codeOf(job) + ")");
      continue;
    }
    jobs.push({ family: fam, jobId });
  }

  const config: RunnerConfig = { baseUrl: base, runnerToken };
  const summary = await runRunner(config, {
    maxJobs: Math.max(1, jobs.length),
    idleExit: true,
    pollMs: 1000,
    maxIdlePolls: 1,
    log: (l) => console.log("runner: " + l),
  });
  record(summary.errors === 0, "reference runner finished without runner errors (processed=" + summary.processed + ")");

  for (const { family, jobId } of jobs) {
    const ins = await call(base, tenantKey, "GET", "/api/v1/byob/jobs/" + jobId);
    const job = obj(obj(ins.body).job);
    const rs = Array.isArray(obj(ins.body).results) ? (obj(ins.body).results as unknown[]).map(obj) : [];
    const last = rs.length ? rs[rs.length - 1] : {};
    const rep = summary.reports.find((r) => r.job_id === jobId);
    const ok =
      ins.status === 200 &&
      job.status === "VERIFIED" &&
      last.outcome === "VERIFIED" &&
      last.provenance_label === PROVENANCE &&
      obj(ins.body).metered_cpu_ms === 0 &&
      rep !== undefined &&
      rep.heartbeat_ok;
    record(
      ok,
      family + ": job " + String(job.status ?? "?") + ", outcome " + String(last.outcome ?? "?") +
        ", label '" + String(last.provenance_label ?? "?") + "', hosted metered_cpu_ms " + String(obj(ins.body).metered_cpu_ms ?? "?") +
        ", heartbeat " + (rep?.heartbeat_ok ? "ok" : "missing"),
    );
  }

  if (registeredHere && !keepRunner && runnerId) {
    const rev = await call(base, tenantKey, "POST", "/api/v1/byob/runners/" + encodeURIComponent(runnerId) + "/revoke", {});
    record(rev.status === 200, "revoke pilot runner registered by this run (" + codeOf(rev) + ")");
  }

  console.log("");
  console.log("Single-tenant BYOB pilot smoke summary");
  for (const l of lines) console.log("  " + l);
  console.log("  provenance label expected on every verified job: '" + PROVENANCE + "'");
  console.log("pilot: " + (failures === 0 ? "PASS" : "FAIL (" + failures + ")"));
  return failures === 0 ? 0 : 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  () => {
    console.error("pilot smoke exited after an unexpected error (network or configuration)");
    process.exitCode = 1;
  },
);
