import {
  buildM640Manifest,
  sha256Canonical,
  type M640Manifest,
} from "@/lib/frontier-redefinition/m640-frontier-delta-engine";
import {
  buildM641Manifest,
  type M641Manifest,
} from "@/lib/frontier-redefinition/m641-full-system-economics-challenge";
import {
  buildM642LedgerManifest,
  SUBSTRATE_HONESTY,
  type M642LedgerManifest,
  type SubstrateHonestyRecord,
} from "@/lib/frontier-redefinition/m642-frontier-redefinition-ledger";

/**
 * M643 - Read-only Frontier Redefinition API payload builder.
 *
 * Kept separate from src/app/api/v1/orchestrator/frontier-redefinition/route.ts
 * so the route module exports only HTTP handlers and route config (Next.js 16 rule).
 */

export const M643_MILESTONE = "M643" as const;

export const FRONTIER_REDEFINITION_SECTIONS = Object.freeze([
  "summary",
  "delta",
  "economics",
  "ledger",
  "honesty",
] as const);

export type FrontierRedefinitionSection = (typeof FRONTIER_REDEFINITION_SECTIONS)[number];

export type ParsedFrontierQuery =
  | { readonly ok: true; readonly section: FrontierRedefinitionSection | null }
  | {
      readonly ok: false;
      readonly errorCode: "INVALID_QUERY_PARAM";
      readonly allowedSections: readonly FrontierRedefinitionSection[];
    };

export function parseFrontierRedefinitionQuery(
  searchParams: URLSearchParams,
): ParsedFrontierQuery {
  const keys = Array.from(searchParams.keys());
  for (const key of keys) {
    if (key !== "section") {
      return {
        ok: false,
        errorCode: "INVALID_QUERY_PARAM",
        allowedSections: FRONTIER_REDEFINITION_SECTIONS,
      };
    }
  }
  const raw = searchParams.get("section");
  if (raw === null || raw === "") {
    return { ok: true, section: null };
  }
  if ((FRONTIER_REDEFINITION_SECTIONS as readonly string[]).includes(raw)) {
    return { ok: true, section: raw as FrontierRedefinitionSection };
  }
  return {
    ok: false,
    errorCode: "INVALID_QUERY_PARAM",
    allowedSections: FRONTIER_REDEFINITION_SECTIONS,
  };
}

export interface M643FrontierRedefinitionSummary {
  readonly equation: M640Manifest["equation"];
  readonly trajectory: M640Manifest["trajectory"];
  readonly firstVertical: M640Manifest["firstVertical"];
  readonly commercialProductDefinition: M640Manifest["commercialProductDefinition"];
  readonly agiSciPosture: M640Manifest["agiSciPosture"];
  readonly positioning: M641Manifest["positioning"];
  readonly ledgerStatus: M642LedgerManifest["status"];
  readonly frontierRedefinitionMerkleRoot: string;
  readonly m640AdversarialRejected: string;
  readonly m641AdversarialRejected: string;
  readonly m642TamperRejected: string;
  readonly cpuN1Verdict: "NOT_PROMOTED" | "PROMOTED";
  readonly cpuBreakEvenNStar: number | null;
  readonly cpuN10NetAdvantagePct: number;
}

export interface M643FrontierRedefinitionResponse {
  readonly ok: true;
  readonly milestone: typeof M643_MILESTONE;
  readonly route: "/api/v1/orchestrator/frontier-redefinition";
  readonly readOnly: true;
  readonly section: FrontierRedefinitionSection | "all";
  readonly frontierRedefinitionMerkleRoot: string;
  readonly payloadSha256: string;
  readonly summary?: M643FrontierRedefinitionSummary;
  readonly delta?: M640Manifest;
  readonly economics?: M641Manifest;
  readonly ledger?: M642LedgerManifest;
  readonly honesty?: SubstrateHonestyRecord;
}

export function buildM643FrontierRedefinitionResponse(
  section: FrontierRedefinitionSection | null = null,
): M643FrontierRedefinitionResponse {
  const m640 = buildM640Manifest();
  const m641 = buildM641Manifest();
  const m642 = buildM642LedgerManifest();

  const summary: M643FrontierRedefinitionSummary = {
    equation: m640.equation,
    trajectory: m640.trajectory,
    firstVertical: m640.firstVertical,
    commercialProductDefinition: m640.commercialProductDefinition,
    agiSciPosture: m640.agiSciPosture,
    positioning: m641.positioning,
    ledgerStatus: m642.status,
    frontierRedefinitionMerkleRoot: m642.frontierRedefinitionMerkleRoot,
    m640AdversarialRejected: `${m640.adversarialSuite.rejectedCount}/${m640.adversarialSuite.totalProbes}`,
    m641AdversarialRejected: `${m641.adversarialSuite.rejectedCount}/${m641.adversarialSuite.totalProbes}`,
    m642TamperRejected: `${m642.tamperSuite.rejectedCount}/${m642.tamperSuite.totalProbes}`,
    cpuN1Verdict: m641.cpuAmortization.singleRunN1.verdict,
    cpuBreakEvenNStar: m641.cpuAmortization.breakEvenRunsNStar,
    cpuN10NetAdvantagePct: m641.cpuAmortization.tenRunN10.netAdvantagePct,
  };

  const base = {
    ok: true as const,
    milestone: M643_MILESTONE,
    route: "/api/v1/orchestrator/frontier-redefinition" as const,
    readOnly: true as const,
    section: (section ?? "all") as FrontierRedefinitionSection | "all",
    frontierRedefinitionMerkleRoot: m642.frontierRedefinitionMerkleRoot,
    ...(section === null || section === "summary" ? { summary } : {}),
    ...(section === null || section === "delta" ? { delta: m640 } : {}),
    ...(section === null || section === "economics" ? { economics: m641 } : {}),
    ...(section === null || section === "ledger" ? { ledger: m642 } : {}),
    ...(section === null || section === "honesty" ? { honesty: SUBSTRATE_HONESTY } : {}),
  };

  return {
    ...base,
    payloadSha256: sha256Canonical(base),
  };
}
