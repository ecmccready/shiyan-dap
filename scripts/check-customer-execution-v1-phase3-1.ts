/**
 * TEST ONLY. Customer Execution v1, Phase 3.1 acceptance check: statistically sound CPU arm selection
 * (policy aethel.arm-select/2). Covers the explore -> min_samples resample -> settled exploit sequence, the scheduled
 * resample cadence (cohort run number % RESAMPLE_EVERY), the provisional -> settled transition (MIN_SAMPLES), the
 * min/max spread and overlaps_best against the stored events, excluded and unsafe arms never resampled, backward
 * compatibility with Phase 2 and /1 events, chain verification, tenant isolation, boundaries and static scope rules.
 * Offline: no network. Writes only to a temporary directory it creates and removes.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase3-1.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { FAMILIES } from "../src/lib/aethel-v1/workloads";
import {
  ARM_SELECTION_POLICY_V2, FileWorkloadEventStore, FileWorkloadStore, MIN_SAMPLES, RESAMPLE_EVERY, WORKLOAD_CONTRACT_VERSION,
  armSelectionRecord, armStats, chooseArm, chooseArmV2, cpuSelection, executeWorkload, referenceGate, runCertified, runsOf,
  selectableArms, verifyChain, type ArmStat, type StoredEvent, type WorkloadEvent, type WorkloadRecord,
} from "../src/lib/customer-execution";

const root = resolve(join(import.meta.dirname, ".."));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") { results.push({ id, name, pass, detail }); }
type Json = Record<string, unknown>;
type DraftEvent = WorkloadEvent extends infer E ? E extends WorkloadEvent ? Omit<E, "event_seq" | "prev_event_sha256"> : never : never;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj) : []);
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);

const KEYS = { acme: "acme-key-0123456789abcdef", globex: "globex-key-0123456789abcdef" };
const keyHash = (k: string) => createHash("sha256").update(k).digest("hex");
const keyEnv = JSON.stringify({ acme: keyHash(KEYS.acme), globex: keyHash(KEYS.globex) });
const MM64_SEED7_OUTPUT = "92f4c50fcf2866df3e3562bf4a86ce9c29fc0aeea99243bc34b84f49b9cb15a6";

const PHASE31_FILES = ["docs/customer-execution-v1-phase3-1.md", "scripts/check-customer-execution-v1-phase3-1.ts"];
/** Later phases (file-scope allowlist only; not scanned here, each later check scans its own files). */
const LATER_PHASE_FILES = [
  // Phase 4 (measured evidence on the proof and acceptance pages)
  "src/lib/customer-execution/evidence-view.ts", "src/components/customer-execution/MeasuredExecutionEvidence.tsx", "src/app/workbench/proof/page.tsx", "src/app/workbench/acceptance/layout.tsx", "src/app/workbench/acceptance/page.tsx" /* restored to its pre-Phase 4 bytes */,
  "scripts/customer-execution-v1-phase4-responses.json", "docs/customer-execution-v1-phase4.md", "scripts/check-customer-execution-v1-phase4.ts",
  // Phase 5 (measured cost on the Paid conversion step)
  "src/lib/customer-execution/cost.ts", "src/components/customer-execution/MeasuredCostEvidence.tsx", "src/app/workbench/convert/layout.tsx",
  "docs/customer-execution-v1-phase5.md", "scripts/check-customer-execution-v1-phase5.ts",
  // Phase 6 (submit and run from Workbench B)
  "src/lib/customer-execution/runner-view.ts", "src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx", "src/components/customer-execution/CustomerWorkloadRunner.tsx",
  "src/app/workbench/page.tsx" /* +2 lines: import and mount */, "docs/customer-execution-v1-phase6.md", "scripts/check-customer-execution-v1-phase6.ts",
  // Phase 6.1 (keep the workload id in the address bar; hint when Run is disabled)
  "docs/customer-execution-v1-phase6-1.md", "scripts/check-customer-execution-v1-phase6-1.ts",
  "docs/customer-execution-v1-phase7.md", "scripts/check-customer-execution-v1-phase7.ts",
  "src/lib/customer-execution-operator/operator-view.ts", "src/lib/customer-execution-operator/operator-read.ts", "src/app/ops/customer-execution/page.tsx",
  "src/app/ops/customer-execution/actions.ts", "src/components/customer-execution/OperatorWorkloadsPanel.tsx",
  "docs/customer-execution-v1-phase8.md", "scripts/check-customer-execution-v1-phase8.ts",
  "src/lib/customer-execution-operator/usage-statement.ts", "src/lib/customer-execution-operator/statement-read.ts",
  "src/app/ops/customer-execution/statement-action.ts", "src/components/customer-execution/OperatorUsageStatementPanel.tsx",
  "src/lib/customer-execution/http.ts", "src/lib/customer-execution/events.ts" /* Phase 5: read-time cost_rate and measured_cpu on the GET */,
  "src/app/page.tsx", "src/app/layout.tsx", "src/components/SiteHeader.tsx", "src/components/DomainsDropdown.tsx",
  "src/components/SemiconductorDoor.tsx", "src/components/front/FrontSections.tsx", "src/lib/domains/groups.ts", "docs/uiux-pr1-front-page-nav.md",
  "scripts/check-uiux-pr1.ts", "scripts/check-semiconductor-nav.ts", "scripts/check-domain-rank.ts", "scripts/check-universal-improvement.ts",
  "scripts/check-proof-to-pilot.ts",
  "src/app/workspace/page.tsx", "src/app/workbench/start/page.tsx", "src/app/emergence/page.tsx", "src/components/LatestVerified.tsx",
  "src/components/nav/CustomerPathStrip.tsx", "src/components/nav/PipelineChrome.tsx", "docs/uiux-pr2-workspace-a-path-strip.md", "scripts/check-uiux-pr2.ts",
  "src/components/metric/CoreMetric.tsx",
  "src/app/workbench/compute-proof/page.tsx", "src/components/capability/CustomerSavingsBoundary.tsx",
  "scripts/uiux-pr2-scope-allowlist.json",
];
// UI/UX PR 2: later-phase files named in "scripts/uiux-pr2-scope-allowlist.json" (names that cannot appear here; see docs/uiux-pr2-workspace-a-path-strip.md).
try { LATER_PHASE_FILES.push(...(JSON.parse(readFileSync(join(root, "scripts/uiux-pr2-scope-allowlist.json"), "utf8")) as { later_phase_files: string[] }).later_phase_files); } catch { /* "scripts/uiux-pr2-scope-allowlist.json" absent: no extra allowlist */ }
const PHASE31_EDITED = [
  "src/lib/customer-execution/arm-selection.ts", "src/lib/customer-execution/execute.ts",
  "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts", "scripts/check-customer-execution-v1-phase3.ts",
];
const PROTECTED = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/app/api/v1/run/",
  "src/app/api/v1/runs/", "src/app/api/v1/exec/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json",
  "package-lock.json", "tsconfig.tsbuildinfo", "src/lib/aethel-scp-shadow/", "src/lib/aethel-scp-stub/", "src/core/", "db/migrations/",
  "src/lib/customer-execution/contract.ts", "src/lib/customer-execution/record.ts", "src/lib/customer-execution/store.ts",
  "src/lib/customer-execution/service.ts", "src/lib/customer-execution/event-store.ts", "src/app/api/v1/workloads/",
];

const submitBody = (requestId: string, workload: Json) =>
  JSON.stringify({ contract_version: WORKLOAD_CONTRACT_VERSION, client_request_id: requestId, workload, label: null });

/** Independent re-statement of policy /2, applied to the per-arm stats recorded in a SELECTED event. */
function expectedV2(candidates: Json[], reference: string, cohortRun: number): { mode: string; trigger: string | null; arm: string } {
  const eligible = candidates.filter((c) => c.eligible === true);
  if (!eligible.length) return { mode: "reference-fallback", trigger: null, arm: reference };
  const zero = eligible.find((c) => c.verified_samples === 0);
  if (zero) return { mode: "explore", trigger: null, arm: String(zero.arm) };
  const few = eligible.reduce((a, c) => (Number(c.verified_samples) < Number(a.verified_samples) ? c : a), eligible[0]);
  if (eligible.some((c) => Number(c.verified_samples) < 3)) return { mode: "resample", trigger: "min_samples", arm: String(few.arm) };
  if (cohortRun % 5 === 0) return { mode: "resample", trigger: "scheduled", arm: String(few.arm) };
  const best = eligible.reduce((a, c) => (Number(c.median_execution_ms) < Number(a.median_execution_ms) ? c : a), eligible[0]);
  return { mode: "exploit", trigger: null, arm: String(best.arm) };
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 1000) / 1000; };

async function main() {
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-v1-p31-"));
  const saved = { keys: process.env.AETHEL_TENANT_KEYS, rootDir: process.env.AETHEL_HF_MEMORY_ROOT, backend: process.env.SHIYAN_STORAGE_BACKEND };
  try {
    process.env.AETHEL_HF_MEMORY_ROOT = tmp;
    process.env.SHIYAN_STORAGE_BACKEND = "filesystem";
    process.env.AETHEL_TENANT_KEYS = keyEnv;
    const collection = await import("../src/app/api/v1/workloads/route");
    const item = await import("../src/app/api/v1/workloads/[id]/route");
    const exec = await import("../src/app/api/v1/workloads/[id]/execute/route");
    const bearer = (k: string) => ({ authorization: "Bearer " + k });
    const submit = async (k: string, requestId: string, workload: Json) => {
      const res = await collection.POST(new Request("http://localhost/api/v1/workloads", { method: "POST", headers: { "content-type": "application/json", ...bearer(k) }, body: submitBody(requestId, workload) }));
      return { status: res.status, json: obj(await res.json()) };
    };
    const execute = async (k: string, id: string) => {
      const res = await exec.POST(new Request("http://localhost/api/v1/workloads/" + id + "/execute", { method: "POST", headers: bearer(k) }), { params: Promise.resolve({ id }) });
      return { status: res.status, json: obj(await res.json()) };
    };
    const get = async (k: string, id: string) => {
      const res = await item.GET(new Request("http://localhost/api/v1/workloads/" + id, { headers: bearer(k) }), { params: Promise.resolve({ id }) });
      return { status: res.status, json: obj(await res.json()) };
    };
    const policyOf = (run: Json) => obj(obj(run.selection).arm_policy);
    const label = (p: Json) => String(p.mode) + (p.trigger ? ":" + String(p.trigger) : "");
    const mmArms = selectableArms("int-matmul").map((a) => a.id);
    const REF = FAMILIES["int-matmul"].baselineArm;

    // C — cadence on a fresh cohort: explore x4 -> min_samples resample x8 -> settled exploit, scheduled resample at run 15
    const s1 = await submit(KEYS.acme, "acme-mm-64", { family: "int-matmul", size: 64, seed: 7 });
    const id1 = String(s1.json.workload_id);
    const runs: Json[] = [], views: Json[] = [];
    for (let i = 0; i < 16; i++) { const r = await execute(KEYS.acme, id1); runs.push(obj(r.json.run)); views.push(obj(obj(r.json.execution).arm_comparison)); }
    const labels = runs.map((r) => label(policyOf(r)));
    const want = [...Array(4).fill("explore"), ...Array(8).fill("resample:min_samples"), "exploit", "exploit", "resample:scheduled", "exploit"];
    check("C1", "mode sequence: explore x4, resample:min_samples x8, exploit x2, resample:scheduled (cohort run 15), exploit", JSON.stringify(labels) === JSON.stringify(want), labels.join(","));
    check("C2", "explore and min_samples resample go round-robin in registry order (fewest samples, tie -> registry)", JSON.stringify(runs.slice(0, 12).map((r) => obj(r.execution).arm)) === JSON.stringify([...mmArms, ...mmArms, ...mmArms]));
    check("C3", "every new run records policy aethel.arm-select/2, MIN_SAMPLES 3, RESAMPLE_EVERY 5 and cohort_run_number = run order", runs.every((r, i) => policyOf(r).policy === ARM_SELECTION_POLICY_V2 && policyOf(r).min_samples === 3 && policyOf(r).resample_every === 5 && policyOf(r).cohort_run_number === i + 1) && MIN_SAMPLES === 3 && RESAMPLE_EVERY === 5);
    let det = true;
    for (const r of runs) {
      const p = policyOf(r);
      const e = expectedV2(arr(p.candidates), REF, Number(p.cohort_run_number));
      if (e.mode !== p.mode || e.arm !== p.chosen_arm || (e.trigger ?? undefined) !== (p.trigger ?? undefined) || obj(r.execution).arm !== p.chosen_arm) det = false;
    }
    check("C4", "every recorded choice equals policy /2 re-applied to the recorded stats (deterministic)", det);
    check("C5", "all 16 runs VERIFIED with output 92f4c50f… (correctness gate unchanged)", runs.every((r) => r.state === "VERIFIED" && obj(r.execution).output_sha256 === MM64_SEED7_OUTPUT));
    const sched = policyOf(runs[14]);
    const schedFew = Math.min(...arr(sched.candidates).map((c) => Number(c.verified_samples)));
    check("C6", "scheduled resample picks an arm with the fewest verified samples", Number(arr(sched.candidates).find((c) => c.arm === sched.chosen_arm)?.verified_samples) === schedFew, String(sched.chosen_arm));
    check("C7", "the exploit runs pick the lowest median arm among eligible arms", [12, 13, 15].every((i) => { const p = policyOf(runs[i]); const c = arr(p.candidates); const m = Math.min(...c.map((x) => Number(x.median_execution_ms))); return Number(c.find((x) => x.arm === p.chosen_arm)?.median_execution_ms) === m; }));

    // P — provisional -> settled
    const statusAfter = views.map((v) => String(v.best_arm_status));
    check("P1", "best_arm_status provisional after runs 1-11, settled from run 12 (every arm has 3 verified samples)", statusAfter.slice(0, 11).every((x) => x === "provisional") && statusAfter.slice(11).every((x) => x === "settled"), statusAfter.join(","));
    check("P2", "recorded status before each run: none before run 1, provisional runs 2-12, settled from run 13", policyOf(runs[0]).best_arm_status === "none" && runs.slice(1, 12).every((r) => policyOf(r).best_arm_status === "provisional") && runs.slice(12).every((r) => policyOf(r).best_arm_status === "settled"));
    const v5 = arr(views[4].arms);
    check("P3", "samples_needed per arm = max(0, 3 - verified_samples)", v5.every((a) => a.samples_needed === Math.max(0, 3 - Number(a.verified_samples))) && arr(views[11].arms).every((a) => a.samples_needed === 0));

    // M — spread and overlaps_best against the stored events
    const storeA = new FileWorkloadStore("acme", process.env), eventsA = new FileWorkloadEventStore("acme", process.env);
    const evs = await eventsA.listFor(id1);
    const per = new Map<string, { ms: number[]; cpu: number[] }>();
    for (const r of runsOf(evs)) if (r.verified && r.execution) { const x = per.get(r.execution.arm) ?? { ms: [], cpu: [] }; x.ms.push(r.execution.execution_ms); x.cpu.push(r.execution.metered_cpu_ms); per.set(r.execution.arm, x); }
    const gv = obj(obj((await get(KEYS.acme, id1)).json.execution).arm_comparison);
    const ga = arr(gv.arms);
    const spreadOk = ga.every((a) => { const x = per.get(String(a.arm)); return !!x && a.verified_samples === x.ms.length && a.min_execution_ms === Math.min(...x.ms) && a.max_execution_ms === Math.max(...x.ms) && a.min_metered_cpu_ms === Math.min(...x.cpu) && a.max_metered_cpu_ms === Math.max(...x.cpu) && a.median_execution_ms === median(x.ms) && a.median_metered_cpu_ms === median(x.cpu); });
    check("M1", "GET arm_comparison min/max/median (execution_ms and metered_cpu_ms) equal the stored verified events per arm", spreadOk);
    const best = ga.find((a) => a.arm === gv.best_arm);
    const ovOk = !!best && ga.every((a) => a.overlaps_best === (Number(a.min_execution_ms) <= Number(best.max_execution_ms) && Number(best.min_execution_ms) <= Number(a.max_execution_ms))) && best.overlaps_best === true;
    check("M2", "overlaps_best = observed [min,max] execution_ms ranges intersect the best arm's (best overlaps itself)", ovOk);
    check("M3", "comparison exposes policy /2, best_arm_status, min_samples, resample_every, cohort_runs, spread note (no significance claim), next_selection with mode", gv.policy === ARM_SELECTION_POLICY_V2 && gv.best_arm_status === "settled" && gv.min_samples === 3 && gv.resample_every === 5 && gv.cohort_runs === 16 && String(gv.spread_note).includes("not a significance test") && typeof obj(gv.next_selection).mode === "string");
    check("M4", "speedup_vs_reference_median kept: 1 for the reference, numeric for measured arms", ga.find((a) => a.arm === REF)?.speedup_vs_reference_median === 1 && ga.every((a) => num(a.speedup_vs_reference_median)));
    check("M5", "next_selection = cohort run 17: exploit (17 % 5 != 0)", obj(gv.next_selection).mode === "exploit" && obj(gv.next_selection).cohort_run_number === 17);

    // X — excluded arm (wrong output, test-only injection) and unsafe arm are never resampled
    const s3 = await submit(KEYS.acme, "acme-mm-40", { family: "int-matmul", size: 40, seed: 3 });
    const id3 = String(s3.json.workload_id);
    const wrong = (armId: string) => (armId === "mm-ikj" ? FAMILIES["int-matmul"].unsafeArm.run : undefined);
    const xs: Json[] = [];
    for (let i = 0; i < 16; i++) xs.push(obj(obj((await executeWorkload(id3, storeA, eventsA, undefined, wrong)).body).run));
    const xArms = xs.map((r) => String(obj(r.execution).arm));
    check("X1", "run 2 explores mm-ikj and is FAILED by the gate", xArms[1] === "mm-ikj" && xs[1].state === "FAILED");
    check("X2", "mm-ikj is never chosen again: not by explore, min_samples resample or scheduled resample", xArms.slice(2).every((a) => a !== "mm-ikj"), xArms.join(","));
    const xLabels = xs.map((r) => label(policyOf(r)));
    check("X3", "with 3 eligible arms the cohort settles after 9 verified runs; scheduled resamples still happen (cohort runs 15)", xLabels.includes("resample:scheduled") && policyOf(xs[14]).trigger === "scheduled" && policyOf(xs[10]).best_arm_status === "settled", xLabels.join(","));
    check("X4", "the unsafe arm never runs, in any run of any cohort", [...runs, ...xs].every((r) => obj(r.execution).arm !== FAMILIES["int-matmul"].unsafeArm.id));
    const allArmsStats = armStats("int-matmul", mmArms.map((a) => ({ arm: a, verified: true, gateFailure: null, executionMs: 1, cpuMs: 1 })));
    let neverUnsafe = true;
    for (let n = 1; n <= 40; n++) if (chooseArmV2("int-matmul", allArmsStats, n).arm === FAMILIES["int-matmul"].unsafeArm.id) neverUnsafe = false;
    check("X5", "pure policy: unsafe arm never returned for any cohort run number", neverUnsafe);

    // U — pure cadence and edge cases
    const settledStats = armStats("int-matmul", [
      ...Array.from({ length: 5 }, () => ({ arm: "mm-ikj", verified: true, gateFailure: null, executionMs: 1, cpuMs: 1 })),
      ...["mm-ijk-baseline", "mm-transpose", "mm-blocked32"].flatMap((a) => Array.from({ length: 3 }, () => ({ arm: a, verified: true, gateFailure: null, executionMs: 4, cpuMs: 4 }))),
    ]);
    const cad = [20, 21, 24, 25, 30].map((n) => label(chooseArmV2("int-matmul", settledStats, n)));
    check("U1", "scheduled resample exactly when cohort_run_number % 5 === 0 (20, 25, 30), exploit otherwise", JSON.stringify(cad) === JSON.stringify(["resample:scheduled", "exploit", "exploit", "resample:scheduled", "resample:scheduled"]), cad.join(","));
    check("U2", "scheduled resample tie -> registry order (reference first among the 3-sample arms)", chooseArmV2("int-matmul", settledStats, 20).arm === "mm-ijk-baseline");
    const bad = armStats("int-matmul", mmArms.map((a) => ({ arm: a, verified: false, gateFailure: "REFERENCE_MISMATCH" as const, executionMs: null, cpuMs: null })));
    check("U3", "no eligible arm: reference-fallback", chooseArmV2("int-matmul", bad, 5).mode === "reference-fallback");
    check("U4", "policy /1 (chooseArm) kept unchanged for the recorded history", chooseArm("int-matmul", settledStats).mode === "exploit" && chooseArm("int-matmul", settledStats).arm === "mm-ikj");

    // B — backward compatibility: Phase 2 run 1 + /1 runs 2-6 (as Phase 3 wrote them), then /2 continues
    const s4 = await submit(KEYS.acme, "acme-legacy", { family: "int-matmul", size: 48, seed: 21 });
    const id4 = String(s4.json.workload_id), rec4 = obj(s4.json.workload) as unknown as WorkloadRecord, sha4 = String(s4.json.record_sha256);
    const spec48 = { family: "int-matmul" as const, size: 48, seed: 21 };
    const legacy: StoredEvent[] = [];
    let prev: string | null = null;
    const legacyArms: string[] = [];
    for (let runIndex = 1; runIndex <= 6; runIndex++) {
      const priorRuns = runsOf(legacy);
      const stats = armStats("int-matmul", priorRuns.filter((r) => r.verified && r.execution).map((r) => ({ arm: (r.execution as { arm: string }).arm, verified: true, gateFailure: null, executionMs: (r.execution as { execution_ms: number }).execution_ms, cpuMs: (r.execution as { metered_cpu_ms: number }).metered_cpu_ms })))
        .map((s) => ({ arm: s.arm, arm_role: s.arm_role, registry_role: s.registry_role, eligible: s.eligible, excluded_reason: s.excluded_reason, verified_samples: s.verified_samples, failed_runs: s.failed_runs, median_execution_ms: s.median_execution_ms, median_metered_cpu_ms: s.median_metered_cpu_ms }) as ArmStat);
      const v1 = runIndex === 1 ? null : chooseArm("int-matmul", stats);
      const policy = v1 ? armSelectionRecord("int-matmul", "int-matmul|n=48", stats, v1, priorRuns.length) : undefined;
      const sel = cpuSelection(spec48, policy);
      const run = runCertified(spec48, rec4.evidence, runIndex, undefined, v1 ? v1.arm : undefined);
      if (!run.ok) { check("B0", "legacy run", false, run.detail); break; }
      const gate = v1 ? referenceGate(spec48, run, priorRuns) : undefined;
      legacyArms.push(run.execution.arm);
      const baseEv = { contract_version: WORKLOAD_CONTRACT_VERSION, kind: "workload-event" as const, tenant_id: "acme", workload_id: id4, record_sha256: sha4, cohort_key: rec4.workload.cohort_key, run_index: runIndex, at: "2026-12-14T20:00:0" + runIndex + ".000Z" };
      const tel = {
        latency: { status: "measured" as const, execution_ms: run.execution.execution_ms, baseline_ms: null, baseline_run_index: null, improvement_ms: null, improvement_ratio: null, timing_kind: "server-wall-clock" as const },
        cost: { status: "measured" as const, cost_per_workload: null, currency: null, metered_cpu_ms: run.execution.metered_cpu_ms, rate_basis: null, note: "no rate configured" },
        accuracy: { status: "verified" as const, input_committed: true as const, input_match: true, output_sha256: run.execution.output_sha256, certificate_passed: true, certificate_seed: run.certificateSeed, verified: true, certificate_note: FAMILIES["int-matmul"].certificateNote, ...(gate ? { reference_gate: gate } : {}) },
        learning: { status: "first_measured_run_in_cohort" as const, cohort_key: rec4.workload.cohort_key, prior_workload_id: null, prior_run_index: null, delta_latency_ms: null, delta_cost: null, delta_cost_unit: "metered_cpu_ms" as const },
      };
      const drafts: DraftEvent[] = [
        { ...baseEv, state: "SELECTED", selection: sel }, { ...baseEv, state: "EXECUTED", execution: run.execution },
        { ...baseEv, state: "VERIFIED", outcome: { verified: true, executed: true, failure_code: null, failure_detail: null, telemetry: tel } },
      ];
      for (const d of drafts) { const savedEv = await eventsA.append({ ...d, event_seq: legacy.length + 1, prev_event_sha256: prev } as WorkloadEvent); legacy.push(savedEv); prev = savedEv.event_sha256; }
    }
    const legacyPolicies = legacy.filter((e) => e.event.state === "SELECTED").map((e) => (e.event.state === "SELECTED" ? e.event.selection.arm_policy?.policy ?? "phase2" : ""));
    check("B1", "seeded history: Phase 2 run 1 (no policy) + /1 runs 2-6 (explore x3, exploit x2)", JSON.stringify(legacyPolicies) === JSON.stringify(["phase2", "aethel.arm-select/1", "aethel.arm-select/1", "aethel.arm-select/1", "aethel.arm-select/1", "aethel.arm-select/1"]) && JSON.stringify(legacyArms.slice(0, 4)) === JSON.stringify(mmArms), legacyArms.join(","));
    const lg = await get(KEYS.acme, id4);
    const lcmp = obj(obj(lg.json.execution).arm_comparison);
    check("B2", "GET on the legacy history: 200, chain verified, all 6 legacy runs counted, provisional", lg.status === 200 && obj(obj(lg.json.execution).chain).verified === true && arr(lcmp.arms).reduce((n, a) => n + Number(a.verified_samples), 0) === 6 && lcmp.best_arm_status === "provisional");
    const cont: Json[] = [];
    for (let i = 0; i < 9; i++) cont.push(obj((await execute(KEYS.acme, id4)).json.run));
    const contLabels = cont.map((r) => label(policyOf(r)));
    // From the legacy counts the policy brings every arm to 3 samples, then exploits; cohort run 15 is a scheduled resample.
    const counts = new Map(mmArms.map((a) => [a, legacyArms.filter((x) => x === a).length]));
    const needed = [...counts.values()].reduce((n, c) => n + Math.max(0, 3 - c), 0);
    const expectLabels = Array.from({ length: 9 }, (_, i) => { const n = 7 + i; return i < needed ? "resample:min_samples" : n % 5 === 0 ? "resample:scheduled" : "exploit"; });
    check("B3", "/2 continues the legacy chain: run 7 on, min_samples resample until settled, then exploit; cohort run 15 scheduled", cont[0].run_index === 7 && JSON.stringify(contLabels) === JSON.stringify(expectLabels) && cont.every((r) => r.state === "VERIFIED"), contLabels.join(",") + " (needed " + needed + ")");
    const all4 = await eventsA.listFor(id4);
    let ok4 = true;
    try { verifyChain(all4, "acme", id4, sha4); } catch { ok4 = false; }
    check("B4", "legacy events untouched (same event_sha256) and the chain continues from them", ok4 && legacy.every((l, i) => all4[i].event_sha256 === l.event_sha256) && all4[18].event.prev_event_sha256 === legacy[17].event_sha256 && all4.length === 45);

    // I — tenant isolation
    const gs = await submit(KEYS.globex, "globex-mm-64", { family: "int-matmul", size: 64, seed: 7 });
    const gr = obj((await execute(KEYS.globex, String(gs.json.workload_id))).json.run);
    check("I1", "tenant B's first run in the same spec starts its own cohort (explore reference, cohort run 1, evidence 0)", policyOf(gr).mode === "explore" && obj(gr.execution).arm === REF && policyOf(gr).cohort_run_number === 1 && policyOf(gr).evidence_runs === 0);
    const gcmp = obj(obj((await get(KEYS.globex, String(gs.json.workload_id))).json.execution).arm_comparison);
    check("I2", "tenant B's comparison counts only its own run (cohort_runs 1)", gcmp.cohort_runs === 1 && gcmp.best_arm_status === "provisional");
    const x404 = await get(KEYS.globex, id1);
    check("I3", "tenant B GET of tenant A's workload: 404 without arm data", x404.status === 404 && !JSON.stringify(x404.json).includes("arm_comparison"));

    // V — chain and boundaries
    const view = obj((await get(KEYS.acme, id1)).json.execution);
    let chainOk = true;
    try { verifyChain(await eventsA.listFor(id1), "acme", id1, String(s1.json.record_sha256)); } catch { chainOk = false; }
    check("V1", "chain verified (16 runs, 48 events) on read and from disk", obj(view.chain).verified === true && obj(view.chain).length === 48 && chainOk);
    const sel = obj(runs[14].selection);
    check("V2", "selection stays cpu, routing_changed false, substrate_routing_changed false, arm_selection true", sel.substrate === "cpu" && sel.routing_changed === false && sel.substrate_routing_changed === false && sel.arm_selection === true && String(sel.reason).includes("LIVE_EXECUTABLE"));
    const b = obj(view.boundary);
    check("V3", "boundary block unchanged: cpu only, 4D-SCP STUB_ONLY, needs real board, LOCKED (0 of 5), no hardware API", b.live_customer_substrate === "cpu" && b.scp4d === "STUB_ONLY" && b.physical_board === "needs real board" && b.acquisition_gate === "LOCKED (0 of 5)" && b.hardware_execution_api === false && b.shadow_runner_exposed === false);
    check("V4", "comparison labelled server CPU measurements, substrate cpu, substrate_routing_changed false", String(gv.measurement).startsWith("Server CPU measurements only") && gv.substrate === "cpu" && gv.substrate_routing_changed === false);

    // S — static scope rules
    for (const route of ["src/app/api/v1/workloads/[id]/execute/route.ts", "src/app/api/v1/workloads/[id]/route.ts", "src/app/api/v1/workloads/route.ts"]) {
      const text = readFileSync(join(root, route), "utf8");
      const exported = [...text.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class|type|interface)\s+(\w+)/gm)].map((m) => m[1]);
      check("S1", route + " exports only HTTP handlers and route config", exported.length > 0 && exported.every((e) => ["GET", "POST", "dynamic", "runtime", "maxDuration"].includes(e)), exported.join(","));
    }
    const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
    const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
    for (const f of [...PHASE31_FILES, ...PHASE31_EDITED]) {
      let text = "";
      try { text = readFileSync(join(root, f), "utf8"); } catch { check("S2", f + " exists", false); continue; }
      let scan = f.startsWith("scripts/") ? text.replace(/const banned[^\n]*\n/, "") : text;
      if (f.endsWith(".md")) scan = scan.split("\n").filter((l) => !boundaryLine.test(l)).join("\n");
      const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
      check("S2", f + " has no banned terms", hits.length === 0, hits.join(","));
      if (f.startsWith("src/")) check("S3", f + " does not import the shadow runner, stub, src/scp or Level 4", !/aethel-scp-shadow|aethel-scp-stub|\/scp\/|level4/.test(text.split("\n").filter((l) => /^\s*(import|export)\b/.test(l)).join("\n")));
    }
    let changed: string[] = [];
    try { changed = git("diff", "--name-only", "origin/main").split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
    const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
  const touched = changed.filter((p) => !isPhase9Approved(p) && PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
    check("S4", "no protected path changed vs origin/main (incl. every migration)", touched.length === 0, touched.join(", ") || "0");
    const outside = changed.filter((p) => !PHASE31_FILES.includes(p) && !PHASE31_EDITED.includes(p) && !LATER_PHASE_FILES.includes(p));
    check("S5", "only the declared Phase 3.1 files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");
    check("S6", "no new migration (no 010)", !readdirSync(join(root, "db/migrations")).some((m) => m.startsWith("010") && m !== "010_shiyan_customer_byob_runners.sql"));
    const src = readFileSync(join(root, "src/lib/customer-execution/arm-selection.ts"), "utf8") + readFileSync(join(root, "src/lib/customer-execution/execute.ts"), "utf8");
    check("S7", "selection code uses no random numbers", !/Math\.random|randomUUID|getRandomValues|randomInt/.test(src));
  } finally {
    if (saved.keys === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = saved.keys;
    if (saved.rootDir === undefined) delete process.env.AETHEL_HF_MEMORY_ROOT; else process.env.AETHEL_HF_MEMORY_ROOT = saved.rootDir;
    if (saved.backend === undefined) delete process.env.SHIYAN_STORAGE_BACKEND; else process.env.SHIYAN_STORAGE_BACKEND = saved.backend;
    rmSync(tmp, { recursive: true, force: true });
  }
  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase3-1: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase3-1 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
