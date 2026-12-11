/** Shape of the generated ACV-2.6 page data (src/components/acv26/acv26-data.ts, written by scripts/acv26-finalize.ts). */
export type Acv26CheckRow = { readonly id: string; readonly deliverable: string; readonly title: string; readonly rule: string; readonly status: "PASS" | "FAIL" | "PENDING"; readonly metric: string };
export type Acv26Money = {
  readonly objectives: number;
  readonly baselineMs: number;
  readonly engineMs: number;
  readonly deltaMs: number;
  readonly relativePct: number;
  readonly meanSavingCiMs: readonly [number, number];
  readonly relativeCiPct: readonly [number, number];
};
export type Acv26Economics = Acv26Money & {
  readonly breakEvenObjective: number | null;
  readonly ledgerMs: Readonly<Record<string, number>>;
  readonly worstFamilyRegret: { readonly family: string; readonly pct: number } | null;
  readonly unseen: Acv26Money | null;
  readonly families: readonly { readonly family: string; readonly objectives: number; readonly baselineMs: number; readonly engineMs: number; readonly netPct: number; readonly regretPct: number | null }[];
};
export type Acv26Data = {
  readonly verdict: "MET" | "NOT MET" | "PENDING" | "NOT RUN";
  readonly passed: number;
  readonly failed: number;
  readonly pending: number;
  readonly prereg: { readonly sha256: string | null; readonly sealedAtPt: string | null; readonly sealCommit: string | null };
  readonly run: { readonly objectives: number; readonly seeds: string; readonly startedPt: string | null; readonly finishedPt: string | null; readonly processes: string | null; readonly quietBox: string | null };
  readonly economics: Acv26Economics | null;
  readonly checks: readonly Acv26CheckRow[];
  readonly disclosures: readonly string[];
};
