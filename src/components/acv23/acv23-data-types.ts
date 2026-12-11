/** Shape of the generated ACV-2.3 page data (src/components/acv23/acv23-data.ts, written by scripts/acv23-finalize.ts). */
export type Acv23CheckRow = { readonly id: string; readonly deliverable: string; readonly title: string; readonly rule: string; readonly status: "PASS" | "FAIL" | "PENDING"; readonly metric: string };
export type Acv23Money = {
  readonly objectives: number;
  readonly baselineMs: number;
  readonly engineMs: number;
  readonly deltaMs: number;
  readonly relativePct: number;
  readonly meanSavingCiMs: readonly [number, number];
  readonly relativeCiPct: readonly [number, number];
};
export type Acv23Economics = Acv23Money & {
  readonly breakEvenObjective: number | null;
  readonly ledgerMs: Readonly<Record<string, number>>;
  readonly worstFamilyRegret: { readonly family: string; readonly pct: number } | null;
  readonly unseen: Acv23Money | null;
  readonly families: readonly { readonly family: string; readonly objectives: number; readonly baselineMs: number; readonly engineMs: number; readonly netPct: number; readonly regretPct: number | null }[];
};
export type Acv23Data = {
  readonly verdict: "MET" | "NOT MET" | "PENDING" | "NOT RUN";
  readonly passed: number;
  readonly failed: number;
  readonly pending: number;
  readonly prereg: { readonly sha256: string | null; readonly sealedAtPt: string | null; readonly sealCommit: string | null };
  readonly run: { readonly objectives: number; readonly seeds: string; readonly startedPt: string | null; readonly finishedPt: string | null; readonly processes: string | null; readonly quietBox: string | null };
  readonly economics: Acv23Economics | null;
  readonly checks: readonly Acv23CheckRow[];
  readonly disclosures: readonly string[];
};
