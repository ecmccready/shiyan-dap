/**
 * Customer Execution v1, Phase 8 — usage statement model (pure, read-only, client-safe).
 *
 * Turns the chain-verified runs of each workload (read server-side by ./statement-read.ts through the existing stores) into
 * a usage statement for a UTC date range: one CSV row per VERIFIED run in range, then per-workload subtotal rows and a
 * tenant total row, all in one CSV with a record_type column. Unverified runs are never charged; their count is reported.
 * Cost = metered_cpu_ms / 1000 × the configured rate (USD per CPU-second), the same formula as cost.ts, computed in exact
 * decimal arithmetic so subtotals and totals equal the sum of their rows. No I/O, no writes, no billing.
 */
import { formatUsd, NO_RATE_CONFIGURED } from "../customer-execution/cost";

export const STATEMENT_LABEL = "Usage statement (measured, at the configured rate). Not an invoice." as const;
export const STATEMENT_MAX_DAYS = 366;
export const STATEMENT_ALL_TENANTS = "all tenants" as const;
/** Same pattern as TENANT_ID_PATTERN in src/core/tenant-auth.ts (asserted by the Phase 8 check; literal so the client bundle stays free of server modules). */
export const STATEMENT_TENANT_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const STATEMENT_UNKNOWN_TENANT_MESSAGE = "No configured tenant has that id; nothing was read." as const;
export const STATEMENT_READ_FAILED_MESSAGE = "Accepted, but the usage read failed; no statement was produced. Try again." as const;
export const STATEMENT_CSV_COLUMNS = Object.freeze([
  "record_type", "tenant", "workload_id", "family", "size", "run_index", "run_at_utc", "metered_cpu_ms", "rate_usd_per_cpu_second",
  "cost_usd", "verified_runs", "unverified_runs_excluded", "note",
] as const);
export type StatementRecordType = "statement" | "run" | "workload_subtotal" | "tenant_total" | "statement_total";

// ---------- request (dates in UTC, inclusive) ----------

export type StatementRequestInput = { readonly tenant: string; readonly from: string; readonly to: string };
export type StatementRange = {
  /** null = every configured tenant. */
  readonly tenant: string | null;
  readonly from: string;
  readonly to: string;
  readonly fromMs: number;
  /** Start of the day after "to" (exclusive bound). */
  readonly toExclusiveMs: number;
};
export type StatementRangeCheck = { readonly ok: true; readonly range: StatementRange } | { readonly ok: false; readonly message: string };

const DAY_MS = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Midnight UTC of a strict YYYY-MM-DD calendar date (years 2000–2099), else null. */
export function utcDayStart(text: unknown): number | null {
  if (typeof text !== "string") return null;
  const m = DATE.exec(text);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 2000 || y > 2099) return null;
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? ms : null;
}

const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Default range: the first of the current UTC month through today (UTC). */
export function monthToDateUtc(now: Date): { readonly from: string; readonly to: string } {
  const today = ymd(now.getTime());
  return { from: today.slice(0, 8) + "01", to: today };
}

/** Validates the operator's request; fails cleanly (message only) on anything unexpected. */
export function parseStatementRequest(input: unknown): StatementRangeCheck {
  if (typeof input !== "object" || input === null) return { ok: false, message: "Invalid request." };
  const v = input as Record<string, unknown>;
  const tenantRaw = typeof v.tenant === "string" ? v.tenant.trim() : "";
  const tenant = tenantRaw === "" || tenantRaw === "all" || tenantRaw === STATEMENT_ALL_TENANTS ? null : tenantRaw;
  if (tenant !== null && !STATEMENT_TENANT_PATTERN.test(tenant)) return { ok: false, message: "Tenant must be a tenant id (lowercase letters, digits and dashes) or left blank for all tenants." };
  const fromMs = utcDayStart(v.from), toMs = utcDayStart(v.to);
  if (fromMs === null || toMs === null) return { ok: false, message: "Dates must be real calendar dates written YYYY-MM-DD (UTC)." };
  if (toMs < fromMs) return { ok: false, message: "The 'to' date is before the 'from' date." };
  const days = (toMs - fromMs) / DAY_MS + 1;
  if (days > STATEMENT_MAX_DAYS) return { ok: false, message: "The range is " + days + " days; the limit is " + STATEMENT_MAX_DAYS + " days." };
  return { ok: true, range: { tenant, from: ymd(fromMs), to: ymd(toMs), fromMs, toExclusiveMs: toMs + DAY_MS } };
}

export function inRange(at: string, range: Pick<StatementRange, "fromMs" | "toExclusiveMs">): boolean {
  const t = Date.parse(at);
  return Number.isFinite(t) && t >= range.fromMs && t < range.toExclusiveMs;
}

// ---------- exact decimals ----------

/** value = int / 10^scale, int >= 0. */
export type Decimal = { readonly int: bigint; readonly scale: number };
const ZERO: Decimal = { int: BigInt(0), scale: 0 };
const TEN = BigInt(10);
const pow10 = (n: number): bigint => { let r = BigInt(1); for (let i = 0; i < n; i++) r *= TEN; return r; };

/** Exact decimal of a finite non-negative number's shortest round-trip text (handles exponent forms like 1e-7). */
export function decimalOf(n: number): Decimal | null {
  if (!Number.isFinite(n) || n < 0) return null;
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(n));
  if (!m) return null;
  const frac = m[2] ?? "";
  const scale = frac.length - Number(m[3] ?? "0");
  const digits = BigInt(m[1] + frac);
  return scale >= 0 ? { int: digits, scale } : { int: digits * pow10(-scale), scale: 0 };
}

const align = (d: Decimal, scale: number): bigint => d.int * pow10(scale - d.scale);
export const decimalAdd = (a: Decimal, b: Decimal): Decimal => { const s = Math.max(a.scale, b.scale); return { int: align(a, s) + align(b, s), scale: s }; };
export const decimalMul = (a: Decimal, b: Decimal): Decimal => ({ int: a.int * b.int, scale: a.scale + b.scale });

/** Plain decimal text, never exponent notation, trailing zeros trimmed ("0" for zero). */
export function decimalText(d: Decimal): string {
  if (d.int === BigInt(0)) return "0";
  const raw = d.int.toString();
  if (d.scale === 0) return raw;
  const padded = raw.padStart(d.scale + 1, "0");
  const whole = padded.slice(0, padded.length - d.scale), frac = padded.slice(padded.length - d.scale).replace(/0+$/, "");
  return frac ? whole + "." + frac : whole;
}

/** cost.ts formula, exact: metered_cpu_ms / 1000 × rate. */
export function exactCost(ms: Decimal, rate: Decimal): Decimal {
  const p = decimalMul(ms, rate);
  return { int: p.int, scale: p.scale + 3 };
}

// ---------- statement ----------

export type StatementRunInput = { readonly runIndex: number; readonly at: string; readonly verified: boolean; readonly meteredCpuMs: number | null };
export type StatementWorkloadInput = {
  readonly workloadId: string;
  readonly family: string;
  readonly size: number;
  /** "ok" = chain verified; otherwise nothing from the workload is charged. */
  readonly read: "ok" | "integrity failed" | "read failed";
  readonly runs: readonly StatementRunInput[];
};
export type StatementTenantInput = { readonly tenant: string; readonly storage: "ok" | "unavailable"; readonly workloads: readonly StatementWorkloadInput[] };

export type StatementRunRow = {
  readonly tenant: string; readonly workloadId: string; readonly family: string; readonly size: number;
  readonly runIndex: number; readonly at: string; readonly meteredCpuMs: string; readonly costUsd: string | null;
};
export type StatementSubtotal = {
  readonly tenant: string; readonly workloadId: string; readonly family: string; readonly size: number;
  readonly verifiedRuns: number; readonly unverifiedRuns: number; readonly meteredCpuMs: string; readonly costUsd: string | null; readonly note: string;
};
export type StatementTotals = {
  readonly workloadsCharged: number; readonly verifiedRuns: number; readonly unverifiedRuns: number; readonly meteredCpuMs: string;
  readonly costUsd: string | null; readonly readProblems: number;
};
export type StatementTenant = {
  readonly tenant: string; readonly storage: "ok" | "unavailable"; readonly runs: readonly StatementRunRow[];
  readonly subtotals: readonly StatementSubtotal[]; readonly totals: StatementTotals;
};
export type StatementRate = { readonly configured: boolean; readonly usdPerCpuSecond: string | null; readonly label: string };
export type UsageStatement = {
  readonly label: typeof STATEMENT_LABEL;
  readonly generatedAt: string;
  readonly scope: string;
  readonly from: string;
  readonly to: string;
  readonly rate: StatementRate;
  readonly tenants: readonly StatementTenant[];
  readonly totals: StatementTotals;
};

export function statementRateOf(usdPerCpuSecond: number | null): StatementRate {
  const d = usdPerCpuSecond !== null && usdPerCpuSecond > 0 ? decimalOf(usdPerCpuSecond) : null;
  return d ? { configured: true, usdPerCpuSecond: decimalText(d), label: formatUsd(usdPerCpuSecond) + " per CPU-second (measured, at the configured rate)" } : { configured: false, usdPerCpuSecond: null, label: NO_RATE_CONFIGURED };
}

type Acc = { charged: number; verified: number; unverified: number; ms: Decimal; cost: Decimal; problems: number };
const emptyAcc = (): Acc => ({ charged: 0, verified: 0, unverified: 0, ms: ZERO, cost: ZERO, problems: 0 });
const totalsOfAcc = (a: Acc, rated: boolean): StatementTotals => ({
  workloadsCharged: a.charged, verifiedRuns: a.verified, unverifiedRuns: a.unverified, meteredCpuMs: decimalText(a.ms),
  costUsd: rated ? decimalText(a.cost) : null, readProblems: a.problems,
});

/** Builds the statement. Only VERIFIED runs with a finite, non-negative metered_cpu_ms whose timestamp is in range are charged. */
export function buildUsageStatement(input: {
  readonly generatedAt: string; readonly range: StatementRange; readonly usdPerCpuSecond: number | null; readonly tenants: readonly StatementTenantInput[];
}): UsageStatement {
  const rate = statementRateOf(input.usdPerCpuSecond);
  const rateDec = rate.usdPerCpuSecond !== null ? decimalOf(Number(rate.usdPerCpuSecond)) : null;
  const all = emptyAcc();
  const tenants: StatementTenant[] = [];
  for (const t of input.tenants) {
    const acc = emptyAcc();
    const runs: StatementRunRow[] = [], subtotals: StatementSubtotal[] = [];
    if (t.storage === "unavailable") acc.problems += 1;
    for (const w of t.workloads) {
      const base = { tenant: t.tenant, workloadId: w.workloadId, family: w.family, size: w.size };
      if (w.read !== "ok") {
        acc.problems += 1;
        subtotals.push({ ...base, verifiedRuns: 0, unverifiedRuns: 0, meteredCpuMs: "0", costUsd: rateDec ? "0" : null, note: "event chain " + w.read + "; nothing from this workload is charged" });
        continue;
      }
      let verified = 0, unverified = 0, ms: Decimal = ZERO, cost: Decimal = ZERO;
      for (const r of w.runs) {
        if (!inRange(r.at, input.range)) continue;
        const msDec = r.verified && r.meteredCpuMs !== null ? decimalOf(r.meteredCpuMs) : null;
        if (!msDec) { unverified += 1; continue; }
        const c = rateDec ? exactCost(msDec, rateDec) : null;
        verified += 1; ms = decimalAdd(ms, msDec); if (c) cost = decimalAdd(cost, c);
        runs.push({ ...base, runIndex: r.runIndex, at: new Date(Date.parse(r.at)).toISOString(), meteredCpuMs: decimalText(msDec), costUsd: c ? decimalText(c) : null });
      }
      if (verified === 0 && unverified === 0) continue;
      if (verified > 0) acc.charged += 1;
      acc.verified += verified; acc.unverified += unverified; acc.ms = decimalAdd(acc.ms, ms); acc.cost = decimalAdd(acc.cost, cost);
      subtotals.push({ ...base, verifiedRuns: verified, unverifiedRuns: unverified, meteredCpuMs: decimalText(ms), costUsd: rateDec ? decimalText(cost) : null, note: "verified runs in range" });
    }
    all.charged += acc.charged; all.verified += acc.verified; all.unverified += acc.unverified; all.problems += acc.problems;
    all.ms = decimalAdd(all.ms, acc.ms); all.cost = decimalAdd(all.cost, acc.cost);
    tenants.push({ tenant: t.tenant, storage: t.storage, runs, subtotals, totals: totalsOfAcc(acc, rateDec !== null) });
  }
  return {
    label: STATEMENT_LABEL, generatedAt: input.generatedAt, scope: input.range.tenant ?? STATEMENT_ALL_TENANTS, from: input.range.from, to: input.range.to,
    rate, tenants, totals: totalsOfAcc(all, rateDec !== null),
  };
}

// ---------- CSV (RFC 4180, formula-injection safe) ----------

const FORMULA_START = /^[=+\-@\t\r]/;

/** One CSV cell: a leading = + - @ tab or CR is neutralised with a ' prefix; the cell is quoted (RFC 4180) when needed. */
export function escapeCsvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  const guarded = FORMULA_START.test(text) ? "'" + text : text;
  return guarded !== text || /[",\r\n]/.test(guarded) ? '"' + guarded.replace(/"/g, '""') + '"' : guarded;
}

export const csvLine = (cells: readonly (string | number | null)[]): string => cells.map(escapeCsvCell).join(",");

/** The statement as one CSV (CRLF line ends): header, statement row, then per tenant its run rows, workload subtotals and tenant total, then the statement total. */
export function statementCsvOf(s: UsageStatement): string {
  const rateCell = s.rate.usdPerCpuSecond ?? NO_RATE_CONFIGURED;
  const cost = (c: string | null) => c ?? NO_RATE_CONFIGURED;
  const lines: string[] = [csvLine(STATEMENT_CSV_COLUMNS)];
  const row = (type: StatementRecordType, cells: { tenant?: string; workloadId?: string; family?: string; size?: number; runIndex?: number; at?: string; ms?: string; cost?: string; verified?: number; unverified?: number; note?: string }) =>
    lines.push(csvLine([type, cells.tenant ?? null, cells.workloadId ?? null, cells.family ?? null, cells.size ?? null, cells.runIndex ?? null, cells.at ?? null,
      cells.ms ?? null, rateCell, cells.cost ?? null, cells.verified ?? null, cells.unverified ?? null, cells.note ?? null]));
  row("statement", {
    tenant: s.scope,
    note: s.label + " Period " + s.from + " to " + s.to + " (UTC, inclusive). Generated " + s.generatedAt + ". Verified runs only; unverified runs are excluded from charges." +
      (s.rate.configured ? "" : " " + NO_RATE_CONFIGURED + ": CPU ms listed, no cost."),
  });
  for (const t of s.tenants) {
    for (const r of t.runs) row("run", { tenant: r.tenant, workloadId: r.workloadId, family: r.family, size: r.size, runIndex: r.runIndex, at: r.at, ms: r.meteredCpuMs, cost: cost(r.costUsd) });
    for (const w of t.subtotals) row("workload_subtotal", { tenant: w.tenant, workloadId: w.workloadId, family: w.family, size: w.size, ms: w.meteredCpuMs, cost: cost(w.costUsd), verified: w.verifiedRuns, unverified: w.unverifiedRuns, note: w.note });
    row("tenant_total", {
      tenant: t.tenant, ms: t.totals.meteredCpuMs, cost: cost(t.totals.costUsd), verified: t.totals.verifiedRuns, unverified: t.totals.unverifiedRuns,
      note: t.storage === "unavailable" ? "workload storage unavailable for this tenant; nothing read" : t.totals.workloadsCharged + " workload(s) charged" + (t.totals.readProblems ? "; " + t.totals.readProblems + " workload(s) excluded by read or chain problems" : ""),
    });
  }
  row("statement_total", {
    tenant: s.scope, ms: s.totals.meteredCpuMs, cost: cost(s.totals.costUsd), verified: s.totals.verifiedRuns, unverified: s.totals.unverifiedRuns,
    note: s.tenants.length + " tenant(s); " + s.totals.workloadsCharged + " workload(s) charged",
  });
  return lines.join("\r\n") + "\r\n";
}

export const statementFilenameOf = (s: Pick<UsageStatement, "scope" | "from" | "to">): string =>
  "usage-statement_" + (s.scope === STATEMENT_ALL_TENANTS ? "all-tenants" : s.scope.replace(/[^a-z0-9-]/g, "")) + "_" + s.from + "_to_" + s.to + ".csv";

// ---------- preview and action result ----------

export type StatementPreviewTenant = { readonly tenant: string; readonly storage: "ok" | "unavailable"; readonly totals: StatementTotals };
export type StatementPreview = {
  readonly label: typeof STATEMENT_LABEL; readonly generatedAt: string; readonly scope: string; readonly from: string; readonly to: string;
  readonly rateLabel: string; readonly runRows: number; readonly tenants: readonly StatementPreviewTenant[]; readonly totals: StatementTotals;
};
export const previewOf = (s: UsageStatement): StatementPreview => ({
  label: s.label, generatedAt: s.generatedAt, scope: s.scope, from: s.from, to: s.to, rateLabel: s.rate.label,
  runRows: s.tenants.reduce((n, t) => n + t.runs.length, 0), tenants: s.tenants.map((t) => ({ tenant: t.tenant, storage: t.storage, totals: t.totals })), totals: s.totals,
});

export type StatementResult =
  | { readonly ok: true; readonly preview: StatementPreview; readonly csv: string; readonly filename: string }
  | { readonly ok: false; readonly reason: "locked" | "rate-limited" | "invalid" | "read-failed"; readonly message: string };

/** Preview text for an exact decimal cost: the cost.ts display format (4 significant digits) or "no rate configured". */
export const formatStatementCost = (usd: string | null): string => (usd === null ? NO_RATE_CONFIGURED : formatUsd(Number(usd)));
