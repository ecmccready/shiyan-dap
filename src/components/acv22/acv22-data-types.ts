/** Shape of the generated ACV-2.2 page data (src/components/acv22/acv22-data.ts, written by scripts/acv22-finalize.ts). */
export type Acv22CheckRow = { readonly id: string; readonly deliverable: string; readonly title: string; readonly rule: string; readonly status: "PASS" | "FAIL" | "PENDING"; readonly metric: string };
export type Acv22Money = {
  readonly objectives: number;
  readonly baselineMs: number;
  readonly engineMs: number;
  readonly deltaMs: number;
  readonly relativePct: number;
  readonly meanSavingCiMs: readonly [number, number];
  readonly relativeCiPct: readonly [number, number];
};
export type Acv22Economics = Acv22Money & {
  readonly breakEvenObjective: number | null;
  readonly ledgerMs: Readonly<Record<string, number>>;
  readonly worstFamilyRegret: { readonly family: string; readonly pct: number } | null;
  readonly unseen: Acv22Money | null;
  readonly families: readonly { readonly family: string; readonly objectives: number; readonly baselineMs: number; readonly engineMs: number; readonly netPct: number; readonly regretPct: number | null }[];
};
export type Acv22Data = {
  readonly verdict: "MET" | "NOT MET" | "PENDING" | "NOT RUN";
  readonly passed: number;
  readonly failed: number;
  readonly pending: number;
  readonly prereg: { readonly sha256: string | null; readonly sealedAtPt: string | null; readonly sealCommit: string | null };
  readonly run: { readonly objectives: number; readonly seeds: string; readonly startedPt: string | null; readonly finishedPt: string | null; readonly processes: string | null; readonly quietBox: string | null };
  readonly economics: Acv22Economics | null;
  readonly checks: readonly Acv22CheckRow[];
  readonly disclosures: readonly string[];
};
