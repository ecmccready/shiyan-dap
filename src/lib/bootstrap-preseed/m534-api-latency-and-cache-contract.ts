/**
 * M534: Read-Only Studio API Latency, Cache & Mutation Contract Audit.
 *
 * M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness,
 * Pass 1, PR 4 of 5.
 *
 * Audits the five read-only orchestrator Studio APIs:
 *   commercial-launch-dossier, aethel-asset, pilot-evaluation-kit, launch-telemetry,
 *   virtual-silicon-foundry.
 *
 * Fast path (no full payload build):
 *   - GET with an unknown query parameter is invoked directly on each route handler and must
 *     return HTTP 400 with Cache-Control: no-store (query validation runs before any manifest).
 *   - POST/PUT/PATCH/DELETE are invoked directly where the route exports the handler and must
 *     return HTTP 405 with Allow: GET.
 *   - Where a route exports no mutation handler, the audit records that fact explicitly and
 *     relies on the framework rule that an unexported method is rejected with HTTP 405; it does
 *     not claim an Allow: GET header that no handler sets.
 *   - Cache-Control: no-store and the payloadSha256 digest contract are verified in route source.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest, type NextResponse } from "next/server";
import {
  isRecord,
  sha256Json,
  SHA256_RE,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { FOUNDRY_HONESTY, VSF_HONESTY_FOOTER } from "../virtual-silicon-foundry/m521-cpu-arch-benchmarks";

export const M534_CONTRACT = "aethel.bootstrap-preseed.m534-api-latency-and-cache-contract/1" as const;
export const M534_MILESTONE = "M534" as const;
export const M534_SEQUENCE =
  "M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness" as const;
export const M534_PASS = "PASS_1_FIRST_VERTICAL_HARDENING_AND_FIXES" as const;
export const M534_HONESTY_FOOTER = VSF_HONESTY_FOOTER;

export const M534_STUDIO_APIS = Object.freeze([
  "commercial-launch-dossier",
  "aethel-asset",
  "pilot-evaluation-kit",
  "launch-telemetry",
  "virtual-silicon-foundry",
] as const);

export const M534_MUTATION_METHODS = Object.freeze(["POST", "PUT", "PATCH", "DELETE"] as const);

export type MutationEnforcement =
  | "EXPLICIT_HANDLER_405_ALLOW_GET"
  | "NO_MUTATION_HANDLER_EXPORTED_FRAMEWORK_405"
  | "MUTATION_CONTRACT_VIOLATION";

export interface M534MutationResult {
  readonly method: (typeof M534_MUTATION_METHODS)[number];
  readonly handlerExported: boolean;
  readonly status: number | null;
  readonly allowHeader: string | null;
  readonly enforcement: MutationEnforcement;
}

export interface M534ApiRow {
  readonly api: (typeof M534_STUDIO_APIS)[number];
  readonly routeSource: string;
  readonly badQueryStatus: number;
  readonly badQueryCacheControl: string | null;
  readonly badQueryFailClosed: boolean;
  readonly sourceDeclaresNoStore: boolean;
  readonly sourceDeclaresPayloadSha256: boolean;
  readonly payloadDigestContractHeld: boolean;
  readonly mutations: readonly M534MutationResult[];
  readonly explicitMutation405Count: number;
  readonly frameworkMutation405Count: number;
  readonly mutationViolationCount: number;
  readonly contractHeld: boolean;
}

export interface M534ApiContractManifest {
  readonly contract: typeof M534_CONTRACT;
  readonly milestone: typeof M534_MILESTONE;
  readonly sequence: typeof M534_SEQUENCE;
  readonly pass: typeof M534_PASS;
  readonly apis: readonly M534ApiRow[];
  readonly apiCount: number;
  readonly badQuery400Count: number;
  readonly noStoreCount: number;
  readonly payloadDigestContractCount: number;
  readonly explicitMutation405AllowGetCount: number;
  readonly frameworkMutation405Count: number;
  readonly mutationViolationCount: number;
  readonly mutationProbeCount: number;
  readonly fullPayloadGetInvoked: false;
  readonly verdict:
    | "STUDIO_API_CONTRACT_HELD"
    | "STUDIO_API_CONTRACT_HELD_WITH_FRAMEWORK_405_ON_GET_ONLY_ROUTES"
    | "STUDIO_API_CONTRACT_BROKEN_FAIL_CLOSED";
  readonly honesty: typeof FOUNDRY_HONESTY;
  readonly honestyFooter: typeof M534_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m534ApiContractManifestSha256: string;
}

type RouteModule = Record<string, unknown>;

async function loadRoute(api: string): Promise<RouteModule> {
  switch (api) {
    case "commercial-launch-dossier":
      return (await import("../../app/api/v1/orchestrator/commercial-launch-dossier/route")) as RouteModule;
    case "aethel-asset":
      return (await import("../../app/api/v1/orchestrator/aethel-asset/route")) as RouteModule;
    case "pilot-evaluation-kit":
      return (await import("../../app/api/v1/orchestrator/pilot-evaluation-kit/route")) as RouteModule;
    case "launch-telemetry":
      return (await import("../../app/api/v1/orchestrator/launch-telemetry/route")) as RouteModule;
    case "virtual-silicon-foundry":
      return (await import("../../app/api/v1/orchestrator/virtual-silicon-foundry/route")) as RouteModule;
    default:
      throw new Error("M534: unknown Studio API " + api);
  }
}

function isHandler(value: unknown): value is (request: NextRequest) => Promise<NextResponse> | NextResponse {
  return typeof value === "function";
}

let cached: Promise<M534ApiContractManifest> | null = null;

export function buildM534ApiContractManifest(repoRoot: string = process.cwd()): Promise<M534ApiContractManifest> {
  if (cached !== null && repoRoot === process.cwd()) return cached;
  const pending = buildUncached(repoRoot);
  if (repoRoot === process.cwd()) {
    cached = pending;
    pending.catch(() => {
      if (cached === pending) cached = null;
    });
  }
  return pending;
}

async function buildUncached(repoRoot: string): Promise<M534ApiContractManifest> {
  const rows: M534ApiRow[] = [];
  for (const api of M534_STUDIO_APIS) {
    const routeSource = "src/app/api/v1/orchestrator/" + api + "/route.ts";
    let source = "";
    try {
      source = readFileSync(path.join(repoRoot, routeSource), "utf8");
    } catch {
      source = "";
    }
    const mod = await loadRoute(api);
    const get = mod.GET;
    let badQueryStatus = 0;
    let badQueryCacheControl: string | null = null;
    if (isHandler(get)) {
      const res = await get(
        new NextRequest("http://localhost/api/v1/orchestrator/" + api + "?m534UnknownProbe=1", { method: "GET" }),
      );
      badQueryStatus = res.status;
      badQueryCacheControl = res.headers.get("cache-control");
    }
    const mutations: M534MutationResult[] = [];
    for (const method of M534_MUTATION_METHODS) {
      const handler = mod[method];
      if (!isHandler(handler)) {
        const exportedInSource = new RegExp("export\\s+(async\\s+)?function\\s+" + method + "\\b").test(source);
        mutations.push(
          Object.freeze({
            method,
            handlerExported: false,
            status: null,
            allowHeader: null,
            enforcement: exportedInSource
              ? ("MUTATION_CONTRACT_VIOLATION" as const)
              : ("NO_MUTATION_HANDLER_EXPORTED_FRAMEWORK_405" as const),
          }),
        );
        continue;
      }
      const res = await handler(new NextRequest("http://localhost/api/v1/orchestrator/" + api, { method }));
      const allow = res.headers.get("allow");
      mutations.push(
        Object.freeze({
          method,
          handlerExported: true,
          status: res.status,
          allowHeader: allow,
          enforcement:
            res.status === 405 && allow === "GET"
              ? ("EXPLICIT_HANDLER_405_ALLOW_GET" as const)
              : ("MUTATION_CONTRACT_VIOLATION" as const),
        }),
      );
    }
    const sourceDeclaresNoStore = source.includes('"Cache-Control": "no-store"');
    const sourceDeclaresPayloadSha256 = source.includes("payloadSha256");
    const explicitMutation405Count = mutations.filter((x) => x.enforcement === "EXPLICIT_HANDLER_405_ALLOW_GET").length;
    const frameworkMutation405Count = mutations.filter(
      (x) => x.enforcement === "NO_MUTATION_HANDLER_EXPORTED_FRAMEWORK_405",
    ).length;
    const mutationViolationCount = mutations.filter((x) => x.enforcement === "MUTATION_CONTRACT_VIOLATION").length;
    const badQueryFailClosed = badQueryStatus === 400 && badQueryCacheControl === "no-store";
    const payloadDigestContractHeld = sourceDeclaresPayloadSha256 && sourceDeclaresNoStore;
    rows.push(
      Object.freeze({
        api,
        routeSource,
        badQueryStatus,
        badQueryCacheControl,
        badQueryFailClosed,
        sourceDeclaresNoStore,
        sourceDeclaresPayloadSha256,
        payloadDigestContractHeld,
        mutations: Object.freeze(mutations),
        explicitMutation405Count,
        frameworkMutation405Count,
        mutationViolationCount,
        contractHeld: badQueryFailClosed && payloadDigestContractHeld && mutationViolationCount === 0,
      }),
    );
  }

  const badQuery400Count = rows.filter((r) => r.badQueryStatus === 400).length;
  const noStoreCount = rows.filter((r) => r.badQueryCacheControl === "no-store" && r.sourceDeclaresNoStore).length;
  const payloadDigestContractCount = rows.filter((r) => r.payloadDigestContractHeld).length;
  const explicitMutation405AllowGetCount = rows.reduce((n, r) => n + r.explicitMutation405Count, 0);
  const frameworkMutation405Count = rows.reduce((n, r) => n + r.frameworkMutation405Count, 0);
  const mutationViolationCount = rows.reduce((n, r) => n + r.mutationViolationCount, 0);
  const allHeld = rows.length === 5 && rows.every((r) => r.contractHeld);
  const verdict = !allHeld
    ? ("STUDIO_API_CONTRACT_BROKEN_FAIL_CLOSED" as const)
    : frameworkMutation405Count > 0
      ? ("STUDIO_API_CONTRACT_HELD_WITH_FRAMEWORK_405_ON_GET_ONLY_ROUTES" as const)
      : ("STUDIO_API_CONTRACT_HELD" as const);

  const body = {
    contract: M534_CONTRACT,
    milestone: M534_MILESTONE,
    sequence: M534_SEQUENCE,
    pass: M534_PASS,
    apis: Object.freeze(rows),
    apiCount: rows.length,
    badQuery400Count,
    noStoreCount,
    payloadDigestContractCount,
    explicitMutation405AllowGetCount,
    frameworkMutation405Count,
    mutationViolationCount,
    mutationProbeCount: rows.length * M534_MUTATION_METHODS.length,
    fullPayloadGetInvoked: false as const,
    verdict,
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M534_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m534ApiContractManifestSha256: sha256Json(body) });
}

export async function verifyM534ApiContractManifest(candidate: unknown): Promise<{
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m534ApiContractManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM534ApiContractManifest();
  if (claimed !== live.m534ApiContractManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.contract !== M534_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.mutationViolationCount !== 0) codes.push("REJECTED_MUTATION_BYPASS");
  if (candidate.badQuery400Count !== 5) codes.push("REJECTED_BAD_QUERY_NOT_FAIL_CLOSED");
  if (candidate.noStoreCount !== 5) codes.push("REJECTED_CACHE_CONTRACT_BYPASS");
  if (candidate.payloadDigestContractCount !== 5) codes.push("REJECTED_PAYLOAD_DIGEST_CONTRACT");
  const apis = candidate.apis;
  if (!Array.isArray(apis) || apis.length !== 5) codes.push("REJECTED_API_SET_MISMATCH");
  else {
    apis.forEach((row: unknown, i: number) => {
      if (!isRecord(row) || row.api !== M534_STUDIO_APIS[i] || row.contractHeld !== true) {
        codes.push("REJECTED_API_CONTRACT_DRIFT");
      }
    });
  }
  if (
    candidate.verdict !== "STUDIO_API_CONTRACT_HELD" &&
    candidate.verdict !== "STUDIO_API_CONTRACT_HELD_WITH_FRAMEWORK_405_ON_GET_ONLY_ROUTES"
  ) {
    codes.push("REJECTED_VERDICT_NOT_HELD");
  }
  const h = candidate.honesty;
  if (!isRecord(h) || h.canOverrideCpuGate !== false || h.liveHardwareMeasured !== false) {
    codes.push("REJECTED_HONESTY_OVERCLAIM");
  }
  return { accepted: codes.length === 0, rejectionCodes: Array.from(new Set(codes)) };
}
