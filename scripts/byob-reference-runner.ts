/**
 * Customer Execution v1, Phase 9 — BYOB reference outbound CPU runner.
 *
 * Strictly outbound-only HTTP client for /api/v1/byob/** (contract aethel.byob/1). It never opens an inbound port.
 * Loop per job: claim -> regenerate input and verify input_sha256 -> deterministic integer CPU execution of the
 * selected arm -> heartbeat -> submit exact Int32Array output (int32le-base64) -> read the server recheck outcome.
 * On an unrecoverable local error the runner aborts the lease with a structured reason.
 *
 * Configuration comes only from environment variables; values are never printed:
 *   SHIYAN_BYOB_BASE_URL      base URL of the Shiyan deployment (https, or http for loopback only)
 *   SHIYAN_BYOB_RUNNER_TOKEN  per-runner bearer token (sent only as Authorization: Bearer <token>)
 *
 * Flags: --once | --max-jobs <N> | --dry-run | --idle-exit | --poll-ms <ms> | --max-idle-polls <N> | --help
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/byob-reference-runner.ts --once
 */
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { randomBytes } from "node:crypto";
import { hashOf, sha256Typed } from "../src/lib/aethel-v1/sha256";
import { FAMILIES, isFamilyId, type FamilyId, type SortDistribution, type WorkloadInput } from "../src/lib/aethel-v1/workloads";

export const BYOB_REFERENCE_RUNNER_VERSION = "shiyan-byob-reference-runner/0.1.0";
export const BYOB_RUNNER_BASE_URL_ENV = "SHIYAN_BYOB_BASE_URL";
export const BYOB_RUNNER_TOKEN_ENV = "SHIYAN_BYOB_RUNNER_TOKEN";
const OUTPUT_ENCODING = "int32le-base64";
const HEARTBEAT_INTERVAL_MS = 15_000;

export type ByobAbortReason = "INPUT_MISMATCH" | "LOCAL_OOM" | "RUNNER_SHUTDOWN" | "UNSUPPORTED_FAMILY";

export type RunnerLog = (line: string) => void;

export type RunnerConfig = {
  readonly baseUrl: string;
  readonly runnerToken: string;
};

export type ClaimedWorkload = {
  readonly family: FamilyId;
  readonly size: number;
  readonly seed: number;
  readonly distribution?: SortDistribution;
  readonly input_sha256: string;
  readonly arm: string;
};

export type ClaimedLease = {
  readonly lease_id: string;
  readonly job_id: string;
  readonly workload_id: string;
  readonly attempt_number: number;
  readonly lease_token: string;
  readonly expires_at: string;
  readonly workload: ClaimedWorkload;
};

export type HttpJson = { readonly status: number; readonly body: Record<string, unknown> | null };

export type JobReport = {
  readonly job_id: string;
  readonly lease_id: string;
  readonly family: string;
  readonly size: number;
  readonly attempt_number: number;
  readonly status: "VERIFIED" | "FAILED" | "ABORTED" | "ERROR";
  readonly outcome: string | null;
  readonly failure_code: string | null;
  readonly provenance_label: string | null;
  readonly heartbeat_ok: boolean;
  readonly heartbeats: number;
  readonly submit_status: number | null;
  readonly abort_reason: ByobAbortReason | null;
  readonly detail: string;
};

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Validates configuration without echoing any value. */
export function readRunnerConfig(env: Record<string, string | undefined> = process.env): { ok: true; config: RunnerConfig } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const rawBase = (env[BYOB_RUNNER_BASE_URL_ENV] ?? "").trim();
  const token = (env[BYOB_RUNNER_TOKEN_ENV] ?? "").trim();
  let baseUrl = "";
  if (!rawBase) {
    problems.push(BYOB_RUNNER_BASE_URL_ENV + " is not set");
  } else {
    try {
      const u = new URL(rawBase);
      const loopback = u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]";
      if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback)) {
        problems.push(BYOB_RUNNER_BASE_URL_ENV + " must use https (http is allowed for loopback only)");
      } else if (u.username || u.password || u.search || u.hash) {
        problems.push(BYOB_RUNNER_BASE_URL_ENV + " must not contain credentials, query parameters, or fragments");
      } else {
        baseUrl = u.origin + u.pathname.replace(/\/+$/, "");
      }
    } catch {
      problems.push(BYOB_RUNNER_BASE_URL_ENV + " is not a valid URL");
    }
  }
  if (!token) problems.push(BYOB_RUNNER_TOKEN_ENV + " is not set");
  else if (!/^[A-Za-z0-9._~-]{16,256}$/.test(token)) problems.push(BYOB_RUNNER_TOKEN_ENV + " has an unexpected format");
  if (problems.length) return { ok: false, problems };
  return { ok: true, config: { baseUrl, runnerToken: token } };
}

export function newIdempotencyKey(prefix: string): string {
  return (prefix + "-" + randomBytes(12).toString("hex")).slice(0, 80);
}

/** Outbound JSON request. Never includes the URL, token, or lease token in thrown error text. */
export async function byobRequest(
  config: RunnerConfig,
  method: "GET" | "POST",
  path: string,
  opts: { body?: unknown; idempotencyKey?: string; bearer?: string } = {},
): Promise<HttpJson> {
  const headers: Record<string, string> = {
    Authorization: "Bearer " + (opts.bearer ?? config.runnerToken),
    Accept: "application/json",
  };
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
  let payload: string | undefined;
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(opts.body);
  }
  const res = await fetch(config.baseUrl + path, { method, headers, body: payload, redirect: "error" });
  if (res.status === 204) return { status: 204, body: null };
  const text = await res.text();
  if (!text.trim()) return { status: res.status, body: null };
  try {
    const parsed: unknown = JSON.parse(text);
    return { status: res.status, body: isRecord(parsed) ? parsed : null };
  } catch {
    return { status: res.status, body: null };
  }
}

export function encodeInt32LeBase64(values: Int32Array): string {
  const buf = Buffer.allocUnsafe(values.length * 4);
  for (let i = 0; i < values.length; i += 1) buf.writeInt32LE(values[i], i * 4);
  return buf.toString("base64");
}

function inputParts(input: WorkloadInput): Int32Array[] {
  switch (input.kind) {
    case "matrix-pair": return [input.a, input.b];
    case "matrix": return [input.a];
    case "vector": return [input.data];
    case "poly-pair": return [input.a, input.b];
    case "poly": return [input.a];
  }
}

/** Same input commitment the server checks: hashOf({ input_kind, input_part_sha256 }). */
export function inputCommitment(input: WorkloadInput): string {
  const parts = inputParts(input).map((part) => sha256Typed(part));
  return hashOf({ input_kind: input.kind, input_part_sha256: parts });
}

export type LocalCompute =
  | { readonly ok: true; readonly output: Int32Array; readonly executionMs: number; readonly cpuMs: number }
  | { readonly ok: false; readonly reason: ByobAbortReason; readonly detail: string };

const DISTRIBUTIONS: readonly string[] = ["uniform", "few-unique", "nearly-sorted"];

/** Regenerates the input, verifies input_sha256, and runs the selected deterministic CPU arm. */
export function computeClaimedWorkload(spec: ClaimedWorkload): LocalCompute {
  if (!isFamilyId(spec.family)) return { ok: false, reason: "UNSUPPORTED_FAMILY", detail: "family is not a checked family" };
  const familySpec = FAMILIES[spec.family];
  if (!Number.isInteger(spec.size) || !Number.isInteger(spec.seed)) {
    return { ok: false, reason: "UNSUPPORTED_FAMILY", detail: "size and seed must be integers" };
  }
  if (spec.distribution !== undefined && (spec.family !== "int-sort" || !DISTRIBUTIONS.includes(spec.distribution))) {
    return { ok: false, reason: "UNSUPPORTED_FAMILY", detail: "unsupported distribution" };
  }
  const arm = familySpec.arms.find((a) => a.id === spec.arm);
  if (!arm) return { ok: false, reason: "UNSUPPORTED_FAMILY", detail: "selected arm is not available on this runner" };
  try {
    const leaf = {
      family: spec.family,
      size: spec.size,
      seed: spec.seed,
      ...(spec.distribution ? { distribution: spec.distribution } : {}),
    };
    const input = familySpec.generate(leaf);
    if (inputCommitment(input) !== spec.input_sha256) {
      return { ok: false, reason: "INPUT_MISMATCH", detail: "regenerated input_sha256 does not match the claimed commitment" };
    }
    const cpu0 = process.cpuUsage();
    const t0 = performance.now();
    const output = arm.run(input);
    const executionMs = Math.max(0, performance.now() - t0);
    const cpu = process.cpuUsage(cpu0);
    const cpuMs = Math.max(0, (cpu.user + cpu.system) / 1000);
    return { ok: true, output, executionMs: round3(executionMs), cpuMs: round3(cpuMs) };
  } catch (error) {
    if (error instanceof RangeError && /memory|allocation/i.test(error.message)) {
      return { ok: false, reason: "LOCAL_OOM", detail: "local allocation failed" };
    }
    return { ok: false, reason: "RUNNER_SHUTDOWN", detail: "local execution raised an error" };
  }
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

function parseClaim(body: Record<string, unknown> | null): ClaimedLease | null {
  if (!body) return null;
  const w = body.workload;
  if (!isRecord(w)) return null;
  if (
    typeof body.lease_id !== "string" ||
    typeof body.job_id !== "string" ||
    typeof body.workload_id !== "string" ||
    typeof body.attempt_number !== "number" ||
    typeof body.lease_token !== "string" ||
    typeof body.expires_at !== "string" ||
    typeof w.family !== "string" ||
    typeof w.size !== "number" ||
    typeof w.seed !== "number" ||
    typeof w.input_sha256 !== "string" ||
    typeof w.arm !== "string"
  ) {
    return null;
  }
  const workload: ClaimedWorkload = {
    family: w.family as FamilyId,
    size: w.size,
    seed: w.seed,
    ...(typeof w.distribution === "string" ? { distribution: w.distribution as SortDistribution } : {}),
    input_sha256: w.input_sha256,
    arm: w.arm,
  };
  return {
    lease_id: body.lease_id,
    job_id: body.job_id,
    workload_id: body.workload_id,
    attempt_number: body.attempt_number,
    lease_token: body.lease_token,
    expires_at: body.expires_at,
    workload,
  };
}

export type ClaimResult =
  | { readonly kind: "claimed"; readonly lease: ClaimedLease }
  | { readonly kind: "idle" }
  | { readonly kind: "error"; readonly status: number; readonly code: string };

export async function claimLease(config: RunnerConfig, idempotencyKey = newIdempotencyKey("claim")): Promise<ClaimResult> {
  const res = await byobRequest(config, "POST", "/api/v1/byob/leases/claim", { body: {}, idempotencyKey });
  if (res.status === 204) return { kind: "idle" };
  if (res.status !== 200) return { kind: "error", status: res.status, code: String(res.body?.code ?? "UNKNOWN") };
  const lease = parseClaim(res.body);
  if (!lease) return { kind: "error", status: res.status, code: "MALFORMED_CLAIM" };
  return { kind: "claimed", lease };
}

export async function heartbeatLease(config: RunnerConfig, lease: Pick<ClaimedLease, "lease_id" | "lease_token">): Promise<HttpJson> {
  return byobRequest(config, "POST", "/api/v1/byob/leases/" + encodeURIComponent(lease.lease_id) + "/heartbeat", {
    body: { lease_token: lease.lease_token },
  });
}

export type SubmitPayload = {
  readonly lease_token: string;
  readonly output_encoding: typeof OUTPUT_ENCODING;
  readonly output_base64: string;
  readonly output_length: number;
  readonly output_sha256: string;
  readonly customer_reported_execution_ms: number;
  readonly customer_reported_cpu_ms: number;
  readonly runner_version: string;
};

export function buildSubmitPayload(
  lease: Pick<ClaimedLease, "lease_token">,
  output: Int32Array,
  executionMs: number,
  cpuMs: number,
): SubmitPayload {
  return {
    lease_token: lease.lease_token,
    output_encoding: OUTPUT_ENCODING,
    output_base64: encodeInt32LeBase64(output),
    output_length: output.length,
    output_sha256: sha256Typed(output),
    customer_reported_execution_ms: executionMs,
    customer_reported_cpu_ms: cpuMs,
    runner_version: BYOB_REFERENCE_RUNNER_VERSION,
  };
}

export async function submitLease(
  config: RunnerConfig,
  leaseId: string,
  payload: SubmitPayload,
  idempotencyKey: string,
): Promise<HttpJson> {
  return byobRequest(config, "POST", "/api/v1/byob/leases/" + encodeURIComponent(leaseId) + "/submit", {
    body: payload,
    idempotencyKey,
  });
}

export async function abortLease(
  config: RunnerConfig,
  lease: Pick<ClaimedLease, "lease_id" | "lease_token">,
  reason: ByobAbortReason,
  idempotencyKey = newIdempotencyKey("abort"),
): Promise<HttpJson> {
  return byobRequest(config, "POST", "/api/v1/byob/leases/" + encodeURIComponent(lease.lease_id) + "/abort", {
    body: { lease_token: lease.lease_token, reason },
    idempotencyKey,
  });
}

export type ProcessOptions = {
  /** Test hook: transform the computed output before submission (for example to prove mismatch rejection). */
  readonly transformOutput?: (output: Int32Array, lease: ClaimedLease) => Int32Array;
  /** Test hook: called with the exact submit payload and key after the first submit, to exercise idempotent replay. */
  readonly afterSubmit?: (lease: ClaimedLease, payload: SubmitPayload, idempotencyKey: string, first: HttpJson) => Promise<void>;
};

function baseReport(lease: ClaimedLease): Omit<JobReport, "status" | "outcome" | "failure_code" | "provenance_label" | "heartbeat_ok" | "heartbeats" | "submit_status" | "abort_reason" | "detail"> {
  return {
    job_id: lease.job_id,
    lease_id: lease.lease_id,
    family: String(lease.workload.family),
    size: lease.workload.size,
    attempt_number: lease.attempt_number,
  };
}

/** compute -> heartbeat -> submit for one claimed lease; abort on unrecoverable local error. */
export async function processLease(config: RunnerConfig, lease: ClaimedLease, options: ProcessOptions = {}): Promise<JobReport> {
  const computed = computeClaimedWorkload(lease.workload);
  if (!computed.ok) {
    const aborted = await abortLease(config, lease, computed.reason);
    return {
      ...baseReport(lease),
      status: aborted.status === 200 ? "ABORTED" : "ERROR",
      outcome: null,
      failure_code: computed.reason,
      provenance_label: null,
      heartbeat_ok: false,
      heartbeats: 0,
      submit_status: null,
      abort_reason: computed.reason,
      detail: computed.detail + "; abort HTTP " + aborted.status,
    };
  }

  let heartbeats = 0;
  let heartbeatOk = false;
  const sendHeartbeat = async () => {
    const hb = await heartbeatLease(config, lease);
    heartbeats += 1;
    heartbeatOk = hb.status === 200;
    return hb;
  };

  // Heartbeat once before submission, and keep heartbeating every 15 s if local compute ever runs long.
  const timer = setInterval(() => {
    void sendHeartbeat().catch(() => undefined);
  }, HEARTBEAT_INTERVAL_MS);
  let hb: HttpJson;
  try {
    hb = await sendHeartbeat();
  } finally {
    clearInterval(timer);
  }
  if (hb.status !== 200) {
    return {
      ...baseReport(lease),
      status: "ERROR",
      outcome: null,
      failure_code: String(hb.body?.code ?? "HEARTBEAT_FAILED"),
      provenance_label: null,
      heartbeat_ok: false,
      heartbeats,
      submit_status: null,
      abort_reason: null,
      detail: "heartbeat HTTP " + hb.status + "; lease not submitted",
    };
  }

  const output = options.transformOutput ? options.transformOutput(computed.output, lease) : computed.output;
  const payload = buildSubmitPayload(lease, output, computed.executionMs, computed.cpuMs);
  const submitKey = newIdempotencyKey("submit-" + lease.lease_id.slice(3, 15));
  let submitted: HttpJson;
  try {
    submitted = await submitLease(config, lease.lease_id, payload, submitKey);
  } catch {
    // One retry with the same Idempotency-Key: a replay returns the cached outcome instead of double-recording.
    submitted = await submitLease(config, lease.lease_id, payload, submitKey);
  }
  if (options.afterSubmit) await options.afterSubmit(lease, payload, submitKey, submitted);

  const b = submitted.body ?? {};
  const outcome = typeof b.outcome === "string" ? b.outcome : null;
  const status: JobReport["status"] =
    submitted.status === 200 && outcome === "VERIFIED" ? "VERIFIED" : submitted.status === 200 && outcome === "FAILED" ? "FAILED" : "ERROR";
  return {
    ...baseReport(lease),
    status,
    outcome,
    failure_code: typeof b.failure_code === "string" ? b.failure_code : submitted.status === 200 ? null : String(b.code ?? "SUBMIT_FAILED"),
    provenance_label: typeof b.provenance_label === "string" ? b.provenance_label : null,
    heartbeat_ok: heartbeatOk,
    heartbeats,
    submit_status: submitted.status,
    abort_reason: null,
    detail: "submit HTTP " + submitted.status,
  };
}

export type RunOptions = ProcessOptions & {
  readonly maxJobs: number;
  readonly idleExit: boolean;
  readonly pollMs: number;
  readonly maxIdlePolls: number;
  readonly log: RunnerLog;
};

export type RunSummary = {
  readonly processed: number;
  readonly verified: number;
  readonly failed: number;
  readonly aborted: number;
  readonly errors: number;
  readonly idle: boolean;
  readonly reports: readonly JobReport[];
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function runRunner(config: RunnerConfig, options: RunOptions): Promise<RunSummary> {
  const reports: JobReport[] = [];
  let idlePolls = 0;
  let idle = false;
  let stopping = false;
  const onSignal = () => {
    stopping = true;
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  try {
    while (reports.length < options.maxJobs && !stopping) {
      let claim: ClaimResult;
      try {
        claim = await claimLease(config);
      } catch {
        options.log("claim: network error (outbound request failed)");
        break;
      }
      if (claim.kind === "error") {
        options.log("claim: HTTP " + claim.status + " " + claim.code);
        reports.push({
          job_id: "-", lease_id: "-", family: "-", size: 0, attempt_number: 0, status: "ERROR", outcome: null,
          failure_code: claim.code, provenance_label: null, heartbeat_ok: false, heartbeats: 0, submit_status: null,
          abort_reason: null, detail: "claim HTTP " + claim.status,
        });
        break;
      }
      if (claim.kind === "idle") {
        idlePolls += 1;
        if (options.idleExit || idlePolls >= options.maxIdlePolls) {
          idle = true;
          break;
        }
        const backoff = Math.min(30_000, options.pollMs * 2 ** Math.min(idlePolls - 1, 4));
        await sleep(backoff);
        continue;
      }
      idlePolls = 0;
      let report: JobReport;
      try {
        report = await processLease(config, claim.lease, options);
      } catch {
        const aborted = await abortLease(config, claim.lease, "RUNNER_SHUTDOWN").catch(() => null);
        report = {
          ...baseReport(claim.lease),
          status: "ERROR", outcome: null, failure_code: "RUNNER_ERROR", provenance_label: null, heartbeat_ok: false,
          heartbeats: 0, submit_status: null, abort_reason: "RUNNER_SHUTDOWN",
          detail: "unexpected runner error; abort " + (aborted ? "HTTP " + aborted.status : "failed"),
        };
      }
      reports.push(report);
      options.log(
        "job " + report.job_id + " family=" + report.family + " size=" + report.size + " attempt=" + report.attempt_number +
          " status=" + report.status + (report.failure_code ? " code=" + report.failure_code : "") +
          (report.provenance_label ? " label='" + report.provenance_label + "'" : "") +
          " heartbeats=" + report.heartbeats,
      );
    }
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  }
  return {
    processed: reports.length,
    verified: reports.filter((r) => r.status === "VERIFIED").length,
    failed: reports.filter((r) => r.status === "FAILED").length,
    aborted: reports.filter((r) => r.status === "ABORTED").length,
    errors: reports.filter((r) => r.status === "ERROR").length,
    idle,
    reports,
  };
}

export type CliArgs = {
  readonly help: boolean;
  readonly dryRun: boolean;
  readonly once: boolean;
  readonly maxJobs: number;
  readonly idleExit: boolean;
  readonly pollMs: number;
  readonly maxIdlePolls: number;
  readonly errors: readonly string[];
};

export function parseCliArgs(argv: readonly string[]): CliArgs {
  let help = false;
  let dryRun = false;
  let once = false;
  let idleExit = false;
  let maxJobs: number | null = null;
  let pollMs = 2000;
  let maxIdlePolls = 1;
  const errors: string[] = [];
  const intArg = (name: string, raw: string | undefined, lo: number, hi: number): number | null => {
    if (raw === undefined || !/^[0-9]+$/.test(raw)) {
      errors.push(name + " requires an integer");
      return null;
    }
    const n = Number(raw);
    if (n < lo || n > hi) {
      errors.push(name + " must be between " + lo + " and " + hi);
      return null;
    }
    return n;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--help" || a === "-h") help = true;
    else if (a === "--dry-run") dryRun = true;
    else if (a === "--once") once = true;
    else if (a === "--idle-exit") idleExit = true;
    else if (a === "--max-jobs") maxJobs = intArg("--max-jobs", argv[++i], 1, 10_000);
    else if (a === "--poll-ms") pollMs = intArg("--poll-ms", argv[++i], 250, 30_000) ?? pollMs;
    else if (a === "--max-idle-polls") maxIdlePolls = intArg("--max-idle-polls", argv[++i], 1, 1000) ?? maxIdlePolls;
    else errors.push("unknown argument");
  }
  if (once && maxJobs !== null) errors.push("--once and --max-jobs cannot be combined");
  const limit = once ? 1 : maxJobs ?? Number.POSITIVE_INFINITY;
  return { help, dryRun, once, maxJobs: limit, idleExit: idleExit || once || maxJobs !== null, pollMs, maxIdlePolls, errors };
}

export const RUNNER_HELP = [
  "BYOB reference outbound CPU runner (" + BYOB_REFERENCE_RUNNER_VERSION + ")",
  "",
  "Usage: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/byob-reference-runner.ts [flags]",
  "",
  "Environment (values are never printed):",
  "  " + BYOB_RUNNER_BASE_URL_ENV + "      Shiyan deployment base URL (https; http only for loopback)",
  "  " + BYOB_RUNNER_TOKEN_ENV + "  per-runner bearer token",
  "",
  "Flags:",
  "  --once                 process at most one job, then exit (exits on idle)",
  "  --max-jobs <N>         process at most N jobs, then exit (exits on idle)",
  "  --idle-exit            exit as soon as a claim returns no job (limits --once/--max-jobs already exit on idle)",
  "  --poll-ms <ms>         idle poll base interval, 250..30000 (default 2000, exponential backoff capped at 30 s)",
  "  --max-idle-polls <N>   when polling with no job limit, stop after N consecutive idle claims (default 1)",
  "  --dry-run              validate configuration and flags only; makes no network request",
  "  --help                 show this help",
].join("\n");

async function main(): Promise<number> {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    console.log(RUNNER_HELP);
    return 0;
  }
  if (args.errors.length) {
    console.error("argument error: " + args.errors.join("; "));
    console.error("run with --help for usage");
    return 2;
  }
  const cfg = readRunnerConfig(process.env);
  if (args.dryRun) {
    console.log("dry-run: " + BYOB_RUNNER_BASE_URL_ENV + " " + ((process.env[BYOB_RUNNER_BASE_URL_ENV] ?? "").trim() ? "is set" : "is not set"));
    console.log("dry-run: " + BYOB_RUNNER_TOKEN_ENV + " " + ((process.env[BYOB_RUNNER_TOKEN_ENV] ?? "").trim() ? "is set" : "is not set"));
    console.log("dry-run: configuration " + (cfg.ok ? "valid" : "invalid (" + cfg.problems.join("; ") + ")"));
    console.log("dry-run: max jobs " + (Number.isFinite(args.maxJobs) ? String(args.maxJobs) : "unbounded") + ", idle exit " + String(args.idleExit));
    console.log("dry-run: no network request made");
    return cfg.ok ? 0 : 1;
  }
  if (!cfg.ok) {
    console.error("configuration error: " + cfg.problems.join("; "));
    return 2;
  }
  const summary = await runRunner(cfg.config, {
    maxJobs: args.maxJobs,
    idleExit: args.idleExit,
    pollMs: args.pollMs,
    maxIdlePolls: args.maxIdlePolls,
    log: (line) => console.log(line),
  });
  console.log(
    "summary: processed=" + summary.processed + " verified=" + summary.verified + " failed=" + summary.failed +
      " aborted=" + summary.aborted + " errors=" + summary.errors + (summary.idle ? " (queue idle)" : ""),
  );
  return summary.errors === 0 && summary.failed === 0 && summary.aborted === 0 ? 0 : 1;
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    () => {
      console.error("runner exited after an unexpected error");
      process.exitCode = 1;
    },
  );
}
