/** Shape of the generated ACV-1 page data (src/components/aethel-v1/acv1-data.ts, written by scripts/acv1-finalize.ts). */
export type Acv1CheckRow = { readonly id: string; readonly group: string; readonly title: string; readonly rule: string; readonly status: "PASS" | "FAIL" | "PENDING"; readonly metric: string };
export type Acv1Economics = {
  readonly objectives: number;
  readonly currentApproachMs: number;
  readonly engineMs: number;
  readonly deltaMs: number;
  readonly relativePct: number;
  readonly meanSavingMs: number;
  readonly meanSavingCiMs: readonly [number, number];
  readonly relativeCiPct: readonly [number, number];
  readonly breakEvenObjective: number | null;
  readonly ledgerMs: Readonly<Record<string, number>>;
  readonly worstFamilyRegretPct: number;
};
export type Acv1Data = {
  readonly verdict: "MET" | "NOT MET" | "PENDING" | "NOT RUN";
  readonly passed: number;
  readonly failed: number;
  readonly pending: number;
  readonly prereg: { readonly sha256: string | null; readonly sealedAtPt: string | null; readonly sealCommit: string | null };
  readonly run: { readonly objectives: number; readonly seeds: string; readonly startedPt: string | null; readonly finishedPt: string | null; readonly processes: string | null; readonly quietBox: string | null };
  readonly economics: Acv1Economics | null;
  readonly checks: readonly Acv1CheckRow[];
  readonly disclosures: readonly string[];
};
