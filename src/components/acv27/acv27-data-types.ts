/** Shape of the generated ACV-2.7 page data (src/components/acv27/acv27-data.ts, written by scripts/acv27-finalize.ts). */
export type Acv27CheckRow = { readonly id: string; readonly deliverable: string; readonly title: string; readonly rule: string; readonly status: "PASS" | "FAIL" | "PENDING"; readonly metric: string };
export type Acv27Money = {
  readonly objectives: number;
  readonly baselineMs: number;
  readonly engineMs: number;
  readonly deltaMs: number;
  readonly relativePct: number;
  readonly meanSavingCiMs: readonly [number, number];
  readonly relativeCiPct: readonly [number, number];
};
export type Acv27Economics = Acv27Money & {
  readonly breakEvenObjective: number | null;
  readonly ledgerMs: Readonly<Record<string, number>>;
  readonly worstFamilyRegret: { readonly family: string; readonly pct: number } | null;
  readonly unseen: Acv27Money | null;
  readonly families: readonly { readonly family: string; readonly objectives: number; readonly baselineMs: number; readonly engineMs: number; readonly netPct: number; readonly regretPct: number | null }[];
};
export type Acv27Data = {
  readonly verdict: "MET" | "NOT MET" | "PENDING" | "NOT RUN" | "SEALED_RESIDUAL_MET";
  readonly passed: number;
  readonly failed: number;
  readonly pending: number;
  readonly prereg: { readonly sha256: string | null; readonly sealedAtPt: string | null; readonly sealCommit: string | null };
  readonly run: { readonly objectives: number; readonly seeds: string; readonly startedPt: string | null; readonly finishedPt: string | null; readonly processes: string | null; readonly quietBox: string | null };
  readonly economics: Acv27Economics | null;
  readonly checks: readonly Acv27CheckRow[];
  readonly disclosures: readonly string[];
};
