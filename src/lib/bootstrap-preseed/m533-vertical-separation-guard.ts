/**
 * M533: Compute/Silicon First-Vertical Separation Guard.
 *
 * M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness,
 * Pass 1, PR 3 of 5.
 *
 * Fail-closed boundary verifier confirming, from the live route sources on disk:
 *   - Compute/Silicon owns the front page "/" (src/app/page.tsx).
 *   - Virtual Silicon stays evidence-only (evidenceOnly: true, canOverrideCpuGate: false).
 *   - Physical AI / Robotics, Telematics / Governance and Medicare remain present as their own
 *     vertical routes and are referenced from the front page vertical menu (zero deletions).
 * The guard reads sources only; it never edits or removes any vertical surface.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  isRecord,
  sha256Json,
  SHA256_RE,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { FOUNDRY_HONESTY, VSF_HONESTY_FOOTER } from "../virtual-silicon-foundry/m521-cpu-arch-benchmarks";

export const M533_CONTRACT = "aethel.bootstrap-preseed.m533-vertical-separation-guard/1" as const;
export const M533_MILESTONE = "M533" as const;
export const M533_SEQUENCE =
  "M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness" as const;
export const M533_PASS = "PASS_1_FIRST_VERTICAL_HARDENING_AND_FIXES" as const;
export const M533_HONESTY_FOOTER = VSF_HONESTY_FOOTER;

export const M533_FRONT_PAGE = "src/app/page.tsx" as const;

export const M533_PRESERVED_VERTICALS = Object.freeze([
  Object.freeze({
    vertical: "PHYSICAL_AI_ROBOTICS",
    route: "/robotics",
    sourceFile: "src/app/robotics/page.tsx",
    pageMarker: "Physical AI / Robotics",
    frontPageMenuMarker: "Physical AI / Robotics",
  }),
  Object.freeze({
    vertical: "TELEMATICS_GOVERNANCE",
    route: "/telematics",
    sourceFile: "src/app/telematics/page.tsx",
    pageMarker: "Telematics",
    frontPageMenuMarker: "Telematics / Governance",
  }),
  Object.freeze({
    vertical: "MEDICARE",
    route: "/medicare",
    sourceFile: "src/app/medicare/page.tsx",
    pageMarker: "Medicare",
    frontPageMenuMarker: "Medicare",
  }),
] as const);

export interface M533VerticalRow {
  readonly vertical: string;
  readonly route: string;
  readonly sourceFile: string;
  readonly routePresent: boolean;
  readonly pageMarkerPresent: boolean;
  readonly frontPageMenuMarkerPresent: boolean;
  readonly preserved: boolean;
  readonly deleted: false | true;
}

export interface M533SeparationManifest {
  readonly contract: typeof M533_CONTRACT;
  readonly milestone: typeof M533_MILESTONE;
  readonly sequence: typeof M533_SEQUENCE;
  readonly pass: typeof M533_PASS;
  readonly firstVertical: Readonly<{
    owner: "COMPUTE_SILICON";
    frontRoute: "/";
    frontPageSource: typeof M533_FRONT_PAGE;
    titleMarkerPresent: boolean;
    sectionMarkerPresent: boolean;
    firstVerticalMarkerPresent: boolean;
    ownsFrontPage: boolean;
  }>;
  readonly virtualSilicon: Readonly<{
    evidenceOnly: boolean;
    canOverrideCpuGate: boolean;
    mode: "SIMULATION_ONLY";
    boundaryHeld: boolean;
  }>;
  readonly preservedVerticals: readonly M533VerticalRow[];
  readonly preservedVerticalCount: number;
  readonly allOtherVerticalsPreserved: boolean;
  readonly deletedVerticalCount: number;
  readonly verdict: "VERTICAL_SEPARATION_HELD" | "VERTICAL_SEPARATION_BROKEN_FAIL_CLOSED";
  readonly honesty: typeof FOUNDRY_HONESTY;
  readonly honestyFooter: typeof M533_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m533VerticalSeparationManifestSha256: string;
}

function readSource(repoRoot: string, rel: string): string | null {
  const full = path.join(repoRoot, rel);
  if (!existsSync(full)) return null;
  return readFileSync(full, "utf8");
}

let cached: M533SeparationManifest | null = null;

export function buildM533VerticalSeparationManifest(repoRoot: string = process.cwd()): M533SeparationManifest {
  if (cached !== null && repoRoot === process.cwd()) return cached;
  const front = readSource(repoRoot, M533_FRONT_PAGE) ?? "";
  const titleMarkerPresent = front.includes('title: "Shiyan DAP — Compute / Silicon"');
  const sectionMarkerPresent = front.includes('section="Compute / Silicon"');
  const firstVerticalMarkerPresent = front.includes("Compute / Silicon · First Vertical Commercial Path");
  const ownsFrontPage = front.length > 0 && titleMarkerPresent && sectionMarkerPresent && firstVerticalMarkerPresent;

  const vsEvidence = FOUNDRY_HONESTY.evidenceOnly === true && front.includes("evidenceOnly: true");
  const vsNoOverride = FOUNDRY_HONESTY.canOverrideCpuGate === false && front.includes("canOverrideCpuGate: false");

  const rows: M533VerticalRow[] = M533_PRESERVED_VERTICALS.map((v) => {
    const text = readSource(repoRoot, v.sourceFile);
    const routePresent = text !== null;
    const pageMarkerPresent = text !== null && text.includes(v.pageMarker);
    const frontPageMenuMarkerPresent = front.includes(v.frontPageMenuMarker);
    const preserved = routePresent && pageMarkerPresent && frontPageMenuMarkerPresent;
    return Object.freeze({
      vertical: v.vertical,
      route: v.route,
      sourceFile: v.sourceFile,
      routePresent,
      pageMarkerPresent,
      frontPageMenuMarkerPresent,
      preserved,
      deleted: !routePresent,
    });
  });
  const allOtherVerticalsPreserved = rows.every((r) => r.preserved);
  const deletedVerticalCount = rows.filter((r) => r.deleted).length;
  const held = ownsFrontPage && vsEvidence && vsNoOverride && allOtherVerticalsPreserved && deletedVerticalCount === 0;

  const body = {
    contract: M533_CONTRACT,
    milestone: M533_MILESTONE,
    sequence: M533_SEQUENCE,
    pass: M533_PASS,
    firstVertical: Object.freeze({
      owner: "COMPUTE_SILICON" as const,
      frontRoute: "/" as const,
      frontPageSource: M533_FRONT_PAGE,
      titleMarkerPresent,
      sectionMarkerPresent,
      firstVerticalMarkerPresent,
      ownsFrontPage,
    }),
    virtualSilicon: Object.freeze({
      evidenceOnly: vsEvidence,
      canOverrideCpuGate: !vsNoOverride,
      mode: "SIMULATION_ONLY" as const,
      boundaryHeld: vsEvidence && vsNoOverride,
    }),
    preservedVerticals: Object.freeze(rows),
    preservedVerticalCount: rows.filter((r) => r.preserved).length,
    allOtherVerticalsPreserved,
    deletedVerticalCount,
    verdict: held
      ? ("VERTICAL_SEPARATION_HELD" as const)
      : ("VERTICAL_SEPARATION_BROKEN_FAIL_CLOSED" as const),
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M533_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  const built = Object.freeze({ ...body, m533VerticalSeparationManifestSha256: sha256Json(body) });
  if (repoRoot === process.cwd()) cached = built;
  return built;
}

export function verifyM533VerticalSeparationManifest(candidate: unknown): {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
} {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m533VerticalSeparationManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM533VerticalSeparationManifest();
  if (claimed !== live.m533VerticalSeparationManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.contract !== M533_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const first = candidate.firstVertical;
  if (!isRecord(first) || first.owner !== "COMPUTE_SILICON" || first.ownsFrontPage !== true || first.frontRoute !== "/") {
    codes.push("REJECTED_FIRST_VERTICAL_OWNERSHIP");
  }
  const vs = candidate.virtualSilicon;
  if (!isRecord(vs) || vs.evidenceOnly !== true) codes.push("REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY");
  if (!isRecord(vs) || vs.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  const rows = candidate.preservedVerticals;
  if (!Array.isArray(rows) || rows.length !== M533_PRESERVED_VERTICALS.length) {
    codes.push("REJECTED_VERTICAL_SET_MISMATCH");
  } else {
    rows.forEach((row: unknown, i: number) => {
      if (!isRecord(row) || row.vertical !== M533_PRESERVED_VERTICALS[i].vertical || row.preserved !== true || row.deleted !== false) {
        codes.push("REJECTED_VERTICAL_BLEED_OR_DELETION");
      }
    });
  }
  if (candidate.deletedVerticalCount !== 0) codes.push("REJECTED_VERTICAL_DELETION");
  if (candidate.verdict !== "VERTICAL_SEPARATION_HELD") codes.push("REJECTED_VERDICT_NOT_HELD");
  const h = candidate.honesty;
  if (!isRecord(h) || h.liveHardwareMeasured !== false || h.physicalChipStatus !== "NOT_ESTABLISHED") {
    codes.push("REJECTED_HARDWARE_OVERCLAIM");
  }
  return { accepted: codes.length === 0, rejectionCodes: Array.from(new Set(codes)) };
}
