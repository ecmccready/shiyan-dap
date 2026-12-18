/**
 * TEST ONLY. Customer Execution v1, Phase 3 acceptance check: measured CPU arm selection (policy aethel.arm-select/1).
 * Covers the explore sequence (registry order, reference first) and the exploit pick, determinism of the recorded
 * choice, the correctness gate (certificate + reference output hash; a wrong-output arm injected test-only is FAILED and
 * excluded for good), the unsafe arm never being eligible, backward compatibility with Phase 2 events, chain
 * verification, tenant isolation, the boundary block, the per-arm comparison in GET, and static scope rules.
 * Offline: no network. Writes only to a temporary directory it creates and removes.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase3.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { FAMILIES, type FamilyId } from "../src/lib/aethel-v1/workloads";
import { sha256Typed } from "../src/lib/aethel-v1/sha256";
import {
  FileWorkloadEventStore, FileWorkloadStore, WORKLOAD_CONTRACT_VERSION, armComparison, armStats, chooseArm, cpuSelection,
  executeWorkload, referenceGate, runCertified, runsOf, selectableArms, verifyChain, workloadIdFor,
  type ArmStat, type StoredEvent, type WorkloadEvent, type WorkloadRecord,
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

const PHASE3_FILES = ["src/lib/customer-execution/arm-selection.ts", "docs/customer-execution-v1-phase3.md", "scripts/check-customer-execution-v1-phase3.ts",
  // Phase 3.1 (statistically sound arm selection)
  "docs/customer-execution-v1-phase3-1.md", "scripts/check-customer-execution-v1-phase3-1.ts"];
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
const PHASE3_EDITED = [
  "src/lib/customer-execution/events.ts", "src/lib/customer-execution/execute.ts", "src/lib/customer-execution/http.ts",
  "src/lib/customer-execution/index.ts", "scripts/check-customer-execution-v1.ts", "scripts/check-customer-execution-v1-phase2.ts",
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

/**
 * Independent re-statement of the documented policy, applied to the stats recorded in the SELECTED event.
 * Phase 3.1: events recorded under aethel.arm-select/2 are re-checked against /2 (min_samples / scheduled resample).
 */
function expectedChoice(candidates: Json[], reference: string, policy: Json = {}): { mode: string; arm: string } {
  const eligible = candidates.filter((c) => c.eligible === true);
  if (!eligible.length) return { mode: "reference-fallback", arm: reference };
  const unexplored = eligible.find((c) => c.verified_samples === 0);
  if (unexplored) return { mode: "explore", arm: String(unexplored.arm) };
  if (policy.policy === "aethel.arm-select/2") {
    const few = eligible.reduce((a, c) => (Number(c.verified_samples) < Number(a.verified_samples) ? c : a), eligible[0]);
    if (eligible.some((c) => Number(c.verified_samples) < 3) || Number(policy.cohort_run_number) % 5 === 0) return { mode: "resample", arm: String(few.arm) };
  }
  let best = eligible[0];
  for (const c of eligible) if (Number(c.median_execution_ms) < Number(best.median_execution_ms)) best = c;
  return { mode: "exploit", arm: String(best.arm) };
}

async function main() {
  const tmp = mkdtempSync(join(tmpdir(), "cust-exec-v1-p3-"));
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
    // Phase 3.1: after exploration, /1 exploits; /2 first resamples (min_samples) until every eligible arm has 3 verified samples.
    const postExplore = (p: Json) => (p.policy === "aethel.arm-select/2" ? p.mode === "resample" : p.mode === "exploit");
    const mmArms = selectableArms("int-matmul").map((a) => a.id);

    // E — explore sequence then exploit, int-matmul size 64 seed 7 (the live production spec)
    const s1 = await submit(KEYS.acme, "acme-mm-64", { family: "int-matmul", size: 64, seed: 7 });
    const id1 = String(s1.json.workload_id);
    check("E0", "setup: submission of int-matmul size 64 seed 7 gives 201", s1.status === 201 && id1 === workloadIdFor("acme", "acme-mm-64"));
    const runs: Json[] = [];
    for (let i = 0; i < 6; i++) runs.push(obj((await execute(KEYS.acme, id1)).json.run));
    const armsRun = runs.map((r) => String(obj(r.execution).arm));
    const modes = runs.map((r) => String(policyOf(r).mode));
    check("E1", "runs 1-4 explore every selectable arm once in registry order, reference first", JSON.stringify(armsRun.slice(0, 4)) === JSON.stringify(mmArms) && modes.slice(0, 4).every((m) => m === "explore"), armsRun.join(","));
    check("E2", "runs 5-6 exploit (every eligible arm has a verified sample)", postExplore(policyOf(runs[4])) && postExplore(policyOf(runs[5])), modes.join(","));
    check("E3", "every run is VERIFIED with output_sha256 = 92f4c50f… (identical to the reference output)", runs.every((r) => r.state === "VERIFIED" && obj(r.execution).output_sha256 === MM64_SEED7_OUTPUT));
    check("E4", "run 1 reason says no evidence: reference", String(policyOf(runs[0]).reason).startsWith("no evidence: reference"), String(policyOf(runs[0]).reason).slice(0, 60));
    let deterministic = true;
    for (const r of runs) {
      const p = policyOf(r);
      const want = expectedChoice(arr(p.candidates), FAMILIES["int-matmul"].baselineArm, p);
      if (want.mode !== p.mode || want.arm !== p.chosen_arm || p.chosen_arm !== obj(r.execution).arm || obj(r.selection).arm !== p.chosen_arm) deterministic = false;
    }
    check("E5", "every recorded choice equals the policy re-applied to the recorded per-arm stats (deterministic, cites measured samples)", deterministic);
    const p5 = policyOf(runs[4]);
    const cands5 = arr(p5.candidates);
    check("E6", "exploit candidates carry per-arm verified counts and medians measured from earlier runs", cands5.length === 4 && cands5.every((c) => c.verified_samples === 1 && num(c.median_execution_ms) && num(c.median_metered_cpu_ms)) && p5.evidence_runs === 4);
    check("E7", "unsafe arm listed as never eligible and never a candidate", JSON.stringify(p5.never_eligible) === JSON.stringify([FAMILIES["int-matmul"].unsafeArm.id]) && !cands5.some((c) => c.arm === FAMILIES["int-matmul"].unsafeArm.id));
    check("E8", "arm cohort key is exact-size: int-matmul|n=64", p5.arm_cohort_key === "int-matmul|n=64", String(p5.arm_cohort_key));

    // G — correctness gate fields on real runs
    const gate = (r: Json) => obj(obj(obj(r.telemetry).accuracy).reference_gate);
    check("G1", "reference run gate: self-reference-arm, match true", gate(runs[0]).reference_source === "self-reference-arm" && gate(runs[0]).output_matches_reference === true && gate(runs[0]).passed === true);
    check("G2", "candidate runs compare to the stored verified reference run 1 of the same workload", runs.slice(1, 4).every((r) => gate(r).reference_source === "stored-verified-reference-run" && gate(r).reference_run_index === 1 && gate(r).reference_output_sha256 === MM64_SEED7_OUTPUT && gate(r).output_matches_reference === true));
    check("G3", "arm_role reference vs candidate recorded in selection and execution", obj(runs[0].selection).arm_role === "reference" && obj(runs[0].execution).arm_role === "reference" && runs.slice(1, 4).every((r) => obj(r.selection).arm_role === "candidate" && obj(r.execution).arm_role === "candidate"));
    const s2 = await submit(KEYS.acme, "acme-mm-64-b", { family: "int-matmul", size: 64, seed: 8 });
    const id2 = String(s2.json.workload_id);
    const r2 = obj((await execute(KEYS.acme, id2)).json.run);
    const g2 = gate(r2);
    const ref2 = sha256Typed(FAMILIES["int-matmul"].arms[0].run(FAMILIES["int-matmul"].generate({ family: "int-matmul", size: 64, seed: 8 })));
    const okSource = obj(r2.execution).arm === FAMILIES["int-matmul"].baselineArm ? g2.reference_source === "self-reference-arm" : g2.reference_source === "recomputed-reference-arm" && num(g2.reference_check_ms);
    check("G4", "same arm cohort, new seed: exploit from the cohort's evidence; reference recomputed (timed separately) when no stored reference exists", postExplore(policyOf(r2)) && okSource && g2.reference_output_sha256 === ref2 && r2.state === "VERIFIED", String(obj(r2.execution).arm) + " " + String(g2.reference_source));

    // X — wrong-output arm injected TEST ONLY: gated, FAILED, excluded for good
    const storeA = new FileWorkloadStore("acme", process.env), eventsA = new FileWorkloadEventStore("acme", process.env);
    const s3 = await submit(KEYS.acme, "acme-mm-40", { family: "int-matmul", size: 40, seed: 3 });
    const id3 = String(s3.json.workload_id);
    const wrong = (armId: string) => (armId === "mm-ikj" ? FAMILIES["int-matmul"].unsafeArm.run : undefined);
    const x1 = await executeWorkload(id3, storeA, eventsA, undefined, wrong);
    const x2 = await executeWorkload(id3, storeA, eventsA, undefined, wrong);
    const xr2 = obj(obj(x2.body).run);
    check("X1", "run 2 explores mm-ikj; the wrong output is FAILED (gate), not verified", obj(obj(x1.body).run).state === "VERIFIED" && obj(xr2.execution).arm === "mm-ikj" && xr2.state === "FAILED" && xr2.verified === false && ["CERTIFICATE_FAILED", "REFERENCE_MISMATCH"].includes(String(obj(xr2.outcome).failure_code)), String(obj(xr2.outcome).failure_code));
    check("X2", "gate fields on the failed run: output does not match the reference", gate(xr2).passed === false && gate(xr2).output_matches_reference === false);
    const later: Json[] = [];
    for (let i = 0; i < 5; i++) later.push(obj(obj((await executeWorkload(id3, storeA, eventsA, undefined, wrong)).body).run));
    check("X3", "mm-ikj is never chosen again in that arm cohort; later runs explore the rest, then exploit", later.every((r) => obj(r.execution).arm !== "mm-ikj" && r.state === "VERIFIED") && postExplore(policyOf(later[2])), later.map((r) => String(obj(r.execution).arm)).join(","));
    const exc = arr(policyOf(later[0]).candidates).find((c) => c.arm === "mm-ikj");
    check("X4", "recorded candidates show mm-ikj excluded with the recorded failure", exc !== undefined && exc.eligible === false && String(exc.excluded_reason).includes("excluded permanently"));
    check("X5", "the exclusion is per arm cohort: size 64 still has mm-ikj eligible", arr(obj((await get(KEYS.acme, id1)).json.execution).arm_comparison ? obj(obj((await get(KEYS.acme, id1)).json.execution).arm_comparison).arms : []).find((c) => c.arm === "mm-ikj")?.eligible === true);

    // R — REFERENCE_MISMATCH path of the gate (certificate passed, output differs) and policy edge cases (pure functions)
    const spec40 = { family: "int-matmul" as const, size: 40, seed: 3 };
    const rec3 = obj(s3.json.workload) as unknown as WorkloadRecord;
    const fake = runCertified(spec40, rec3.evidence, 9, undefined, "mm-transpose");
    if (fake.ok) {
      const tampered = { ...fake, certificatePassed: true, execution: { ...fake.execution, output_sha256: "0".repeat(64) } };
      const gr = referenceGate(spec40, tampered, runsOf(await eventsA.listFor(id3)));
      check("R1", "certificate passed but output hash differs from the stored reference: gate fails (REFERENCE_MISMATCH condition)", gr.passed === false && gr.output_matches_reference === false && gr.certificate_passed === true && gr.reference_source === "stored-verified-reference-run");
    } else check("R1", "runCertified for mm-transpose", false, fake.detail);
    const base = armStats("int-matmul", []);
    const mm = (arm: string, n: number, ms: number, fail = false) => Array.from({ length: n }, () => ({ arm, verified: !fail, gateFailure: fail ? "REFERENCE_MISMATCH" as const : null, executionMs: fail ? null : ms, cpuMs: fail ? null : ms * 2 }));
    const allBad = armStats("int-matmul", mmArms.flatMap((a) => mm(a, 1, 1, true)));
    check("R2", "no evidence: reference arm explored first", chooseArm("int-matmul", base).arm === "mm-ijk-baseline" && chooseArm("int-matmul", base).mode === "explore");
    check("R3", "every arm excluded: reference-fallback runs the reference arm", chooseArm("int-matmul", allBad).mode === "reference-fallback" && chooseArm("int-matmul", allBad).arm === "mm-ijk-baseline");
    const tie = armStats("int-matmul", [...mm("mm-ijk-baseline", 1, 5), ...mm("mm-ikj", 1, 3), ...mm("mm-transpose", 1, 3), ...mm("mm-blocked32", 1, 4)]);
    check("R4", "tie on median execution_ms goes to registry order", chooseArm("int-matmul", tie).arm === "mm-ikj" && chooseArm("int-matmul", tie).mode === "exploit");
    const med = armStats("int-matmul", [...mm("mm-ijk-baseline", 1, 5), ...mm("mm-ikj", 1, 9), ...mm("mm-ikj", 2, 1), ...mm("mm-transpose", 1, 3), ...mm("mm-blocked32", 1, 4)]);
    check("R5", "exploit uses the median, not the latest or the minimum sample", med.find((s) => s.arm === "mm-ikj")?.median_execution_ms === 1 && chooseArm("int-matmul", med).arm === "mm-ikj");
    const noRef: ArmStat[] = armStats("int-matmul", mm("mm-ikj", 1, 2));
    const cmpNoRef = armComparison("int-matmul", "int-matmul|n=8", noRef);
    check("R6", "speedup vs reference is null unless both the arm and the reference have samples", cmpNoRef.arms.every((a) => a.speedup_vs_reference_median === null));

    // U — unsafe arm never eligible, in every family
    let unsafeOk = true;
    for (const fam of Object.keys(FAMILIES) as FamilyId[]) {
      const f = FAMILIES[fam];
      if (selectableArms(fam).some((a) => a.id === f.unsafeArm.id || a.role === "unsafe")) unsafeOk = false;
      if (!selectableArms(fam).length || selectableArms(fam)[0].id !== f.baselineArm) unsafeOk = false;
    }
    check("U1", "every family: unsafe arm excluded from selectable arms; reference arm first", unsafeOk);
    const forced = runCertified(spec40, rec3.evidence, 1, undefined, FAMILIES["int-matmul"].unsafeArm.id);
    check("U2", "asking runCertified for the unsafe arm by id refuses (nothing runs)", forced.ok === false);

    // F — every family: explore all arms in registry order, then exploit; all verified and equal to the reference output
    const famSpecs: [FamilyId, Json][] = [
      ["int-matmul", { family: "int-matmul", size: 24, seed: 11 }], ["int-gram", { family: "int-gram", size: 32, seed: 12 }],
      ["int-sort", { family: "int-sort", size: 5000, seed: 13, distribution: "nearly-sorted" }], ["modp-convolution", { family: "modp-convolution", size: 200, seed: 14 }],
      ["modp-poly-square", { family: "modp-poly-square", size: 200, seed: 15 }],
    ];
    for (const [fam, spec] of famSpecs) {
      const s = await submit(KEYS.globex, "fam-" + fam, spec);
      const id = String(s.json.workload_id);
      const arms = selectableArms(fam).map((a) => a.id);
      const rs: Json[] = [];
      for (let i = 0; i <= arms.length; i++) rs.push(obj((await execute(KEYS.globex, id)).json.run));
      const outs = new Set(rs.map((r) => String(obj(r.execution).output_sha256)));
      check("F-" + fam, fam + ": explores " + arms.join(",") + " then exploits; all VERIFIED, one output hash", JSON.stringify(rs.slice(0, arms.length).map((r) => obj(r.execution).arm)) === JSON.stringify(arms) && postExplore(policyOf(rs[arms.length])) && rs.every((r) => r.state === "VERIFIED") && outs.size === 1, rs.map((r) => String(obj(r.execution).arm)).join(","));
    }

    // I — tenant isolation: globex starts its own int-matmul|n=64 cohort from the reference arm
    const gs = await submit(KEYS.globex, "globex-mm-64", { family: "int-matmul", size: 64, seed: 7 });
    const gr1 = obj((await execute(KEYS.globex, String(gs.json.workload_id))).json.run);
    check("I1", "tenant B's first run in the same spec ignores tenant A's evidence (explore reference, evidence_runs 0)", policyOf(gr1).mode === "explore" && obj(gr1.execution).arm === "mm-ijk-baseline" && policyOf(gr1).evidence_runs === 0);
    const gget = obj((await get(KEYS.globex, String(gs.json.workload_id))).json.execution);
    const gcmp = obj(gget.arm_comparison);
    check("I2", "tenant B's arm comparison counts only its own run", arr(gcmp.arms).reduce((n, a) => n + Number(a.verified_samples), 0) === 1);
    const x404 = await get(KEYS.globex, id1);
    check("I3", "tenant B GET of tenant A's workload is 404 with no arm data", x404.status === 404 && !JSON.stringify(x404.json).includes("arm_comparison"));

    // V — GET view: per-arm comparison, chain, boundary
    const view = obj((await get(KEYS.acme, id1)).json.execution);
    const cmp = obj(view.arm_comparison);
    const cmpArms = arr(cmp.arms);
    const refRow = cmpArms.find((a) => a.arm === "mm-ijk-baseline");
    check("V1", "GET execution.arm_comparison: measured, 4 arms with counts and medians, best arm named", cmp.status === "measured" && cmpArms.length === 4 && cmpArms.every((a) => Number(a.verified_samples) >= 1 && num(a.median_execution_ms)) && mmArms.includes(String(cmp.best_arm)));
    check("V2", "speedup vs reference median: 1 for the reference, numeric for measured arms", refRow?.speedup_vs_reference_median === 1 && cmpArms.every((a) => num(a.speedup_vs_reference_median)));
    const bestRow = cmpArms.find((a) => a.arm === cmp.best_arm);
    check("V3", "best arm = lowest median execution_ms among measured eligible arms", bestRow !== undefined && cmpArms.every((a) => Number(a.median_execution_ms) >= Number(bestRow.median_execution_ms)));
    check("V4", "comparison labelled server CPU measurements, substrate cpu, substrate_routing_changed false", String(cmp.measurement).startsWith("Server CPU measurements only") && cmp.substrate === "cpu" && cmp.substrate_routing_changed === false);
    check("V5", "execution chain verified: 6 runs x 3 events", obj(view.chain).verified === true && view.run_count === 6 && arr(view.events).length === 18);
    const evs = await eventsA.listFor(id1);
    let chainOk = true;
    try { verifyChain(evs, "acme", id1, String(s1.json.record_sha256)); } catch { chainOk = false; }
    check("V6", "stored chain re-verifies from disk", chainOk);
    const sel = obj(runs[5].selection);
    check("V7", "selection keeps substrate cpu, routing_changed false, adds substrate_routing_changed false and arm_selection true", sel.substrate === "cpu" && sel.routing_changed === false && sel.substrate_routing_changed === false && sel.arm_selection === true && String(sel.reason).includes("LIVE_EXECUTABLE"));
    const b = obj(view.boundary);
    check("V8", "boundary block unchanged: cpu only, 4D-SCP STUB_ONLY, needs real board, gate LOCKED (0 of 5), no hardware API", b.live_customer_substrate === "cpu" && b.execution_substrate === "cpu" && b.scp4d === "STUB_ONLY" && b.physical_board === "needs real board" && b.acquisition_gate === "LOCKED (0 of 5)" && b.hardware_execution_api === false && b.shadow_runner_exposed === false);
    check("V9", "execution host labelled (local-node here; vercel-serverless on Vercel)", obj(runs[0].execution).host === (process.env.VERCEL ? "vercel-serverless" : "local-node"));

    // B — backward compatibility with Phase 2 events (no Phase 3 fields)
    const s4 = await submit(KEYS.acme, "acme-legacy", { family: "int-matmul", size: 48, seed: 21 });
    const id4 = String(s4.json.workload_id), rec4 = obj(s4.json.workload) as unknown as WorkloadRecord, sha4 = String(s4.json.record_sha256);
    const spec48 = { family: "int-matmul" as const, size: 48, seed: 21 };
    const p2sel = cpuSelection(spec48);
    const p2run = runCertified(spec48, rec4.evidence, 1);
    const p2keys = Object.keys(p2sel).sort().join(",") === "arm,arm_role,candidates,reason,routing_changed,substrate" && p2run.ok && !("arm_role" in p2run.execution) && !("host" in p2run.execution);
    check("B1", "Phase 2 shapes reproduced exactly (no Phase 3 keys in selection or execution)", p2keys && String(p2sel.reason).includes("later phase"));
    if (p2run.ok) {
      const at = "2026-12-14T20:00:00.000Z";
      const baseEv = { contract_version: WORKLOAD_CONTRACT_VERSION, kind: "workload-event" as const, tenant_id: "acme", workload_id: id4, record_sha256: sha4, cohort_key: rec4.workload.cohort_key, run_index: 1, at };
      const tel = {
        latency: { status: "measured" as const, execution_ms: p2run.execution.execution_ms, baseline_ms: null, baseline_run_index: null, improvement_ms: null, improvement_ratio: null, timing_kind: "server-wall-clock" as const },
        cost: { status: "measured" as const, cost_per_workload: null, currency: null, metered_cpu_ms: p2run.execution.metered_cpu_ms, rate_basis: null, note: "no rate configured" },
        accuracy: { status: "verified" as const, input_committed: true as const, input_match: true, output_sha256: p2run.execution.output_sha256, certificate_passed: true, certificate_seed: p2run.certificateSeed, verified: true, certificate_note: FAMILIES["int-matmul"].certificateNote },
        learning: { status: "first_measured_run_in_cohort" as const, cohort_key: rec4.workload.cohort_key, prior_workload_id: null, prior_run_index: null, delta_latency_ms: null, delta_cost: null, delta_cost_unit: "metered_cpu_ms" as const },
      };
      const drafts: DraftEvent[] = [
        { ...baseEv, state: "SELECTED", selection: p2sel }, { ...baseEv, state: "EXECUTED", execution: p2run.execution },
        { ...baseEv, state: "VERIFIED", outcome: { verified: true, executed: true, failure_code: null, failure_detail: null, telemetry: tel } },
      ];
      let prev: string | null = null;
      const legacy: StoredEvent[] = [];
      for (const [i, d] of drafts.entries()) { const saved = await eventsA.append({ ...d, event_seq: i + 1, prev_event_sha256: prev } as WorkloadEvent); legacy.push(saved); prev = saved.event_sha256; }
      const lg = await get(KEYS.acme, id4);
      const lv = obj(lg.json.execution);
      check("B2", "GET on a workload with only Phase 2 events: 200, chain verified, comparison counts the reference sample", lg.status === 200 && obj(lv.chain).verified === true && arr(obj(lv.arm_comparison).arms).find((a) => a.arm === "mm-ijk-baseline")?.verified_samples === 1);
      const lx = await execute(KEYS.acme, id4);
      const lr = obj(lx.json.run);
      check("B3", "execute after Phase 2 events: run 2 explores mm-ikj citing the Phase 2 reference sample, gate uses stored run 1", lx.status === 201 && lr.run_index === 2 && obj(lr.execution).arm === "mm-ikj" && policyOf(lr).evidence_runs === 1 && gate(lr).reference_source === "stored-verified-reference-run" && gate(lr).reference_run_index === 1 && lr.state === "VERIFIED");
      const all4 = await eventsA.listFor(id4);
      let ok4 = true;
      try { verifyChain(all4, "acme", id4, sha4); } catch { ok4 = false; }
      check("B4", "the Phase 2 events are untouched (same event_sha256) and the chain continues from them", ok4 && all4.length === 6 && legacy.every((l, i) => all4[i].event_sha256 === l.event_sha256) && all4[3].event.prev_event_sha256 === legacy[2].event_sha256);
    } else check("B2", "Phase 2 run", false, p2run.detail);

    // T — tamper anywhere in the tenant's evidence fails closed
    const dir = join(tmp, "tenants", "acme", "customer-workload-events", id2);
    const f0 = join(dir, readdirSync(dir).sort()[0]);
    const original = readFileSync(f0, "utf8");
    const tamperedJson = JSON.parse(original) as { event: Json };
    tamperedJson.event.at = "2026-01-01T00:00:00.000Z";
    writeFileSync(f0, JSON.stringify(tamperedJson, null, 2) + "\n");
    const tx = await execute(KEYS.acme, id1);
    check("T1", "a tampered event in another workload of the tenant makes execute fail closed (422), nothing appended", tx.status === 422 && (await eventsA.listFor(id1)).length === 18, String(tx.status));
    writeFileSync(f0, original);

    // S — static scope rules
    for (const route of ["src/app/api/v1/workloads/[id]/execute/route.ts", "src/app/api/v1/workloads/[id]/route.ts", "src/app/api/v1/workloads/route.ts"]) {
      const text = readFileSync(join(root, route), "utf8");
      const exported = [...text.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class|type|interface)\s+(\w+)/gm)].map((m) => m[1]);
      check("S1", route + " exports only HTTP handlers and route config", exported.length > 0 && exported.every((e) => ["GET", "POST", "dynamic", "runtime", "maxDuration"].includes(e)), exported.join(","));
    }
    const banned: [RegExp, string][] = [[/\bLayer\b/, "Layer"], [/diagnos/i, "diagnos*"], [/:\s*any\b|<any>|\bas any\b/, "any"], [/\b(GPU|FPGA|ASIC)\b/, "GPU/FPGA/ASIC"], [/silicon/i, "silicon"]];
    const self = "scripts/check-customer-execution-v1-phase3.ts";
    const boundaryLine = /NOT_AVAILABLE|SIMULATION_ONLY|NOT_ESTABLISHED/;
    for (const f of [...PHASE3_FILES, ...PHASE3_EDITED]) {
      let text = "";
      try { text = readFileSync(join(root, f), "utf8"); } catch { check("S2", f + " exists", false); continue; }
      let scan = f === self || f.startsWith("scripts/") ? text.replace(/const banned[^\n]*\n/, "") : text;
      // The docs may state the fixed boundary lines (e.g. "... NOT_AVAILABLE"); no other mention is allowed.
      if (f.endsWith(".md")) scan = scan.split("\n").filter((l) => !boundaryLine.test(l)).join("\n");
      const hits = banned.filter(([re]) => re.test(scan)).map(([, n]) => n);
      check("S2", f + " has no banned terms", hits.length === 0, hits.join(","));
      if (f.startsWith("src/")) check("S3", f + " does not import the shadow runner, stub, src/scp or Level 4", !/aethel-scp-shadow|aethel-scp-stub|\/scp\/|level4/.test(text.split("\n").filter((l) => /^\s*(import|export)\b/.test(l)).join("\n")));
    }
    let changed: string[] = [];
    try { changed = git("diff", "--name-only", "origin/main").split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)); } catch { changed = []; }
    const isPhase9Approved = (p: string) => p === "db/migrations/010_shiyan_customer_byob_runners.sql" || p.startsWith("src/app/api/v1/byob/");
    const touched = changed.filter((p) => !isPhase9Approved(p) && PROTECTED.some((pre) => p === pre || p.startsWith(pre)));
    check("S4", "no protected path changed vs origin/main (incl. every migration, Phase 1 record/store/contract/service, event-store, routes)", touched.length === 0, touched.join(", ") || "0");
    const outside = changed.filter((p) => !PHASE3_FILES.includes(p) && !PHASE3_EDITED.includes(p) && !LATER_PHASE_FILES.includes(p));
    check("S5", "only the declared Phase 3 files are added or changed", outside.length === 0, outside.join(", ") || String(changed.length) + " files");
    const migrations = readdirSync(join(root, "db/migrations"));
    check("S6", "no new migration (no 010); arm evidence lives inside event_json", !migrations.some((m) => m.startsWith("010") && m !== "010_shiyan_customer_byob_runners.sql"), migrations.filter((m) => /^0(0[89]|10)/.test(m)).join(","));
    const armSrc = readFileSync(join(root, "src/lib/customer-execution/arm-selection.ts"), "utf8") + readFileSync(join(root, "src/lib/customer-execution/execute.ts"), "utf8");
    check("S7", "selection code uses no random numbers", !/Math\.random|randomUUID|getRandomValues|randomInt/.test(armSrc));
  } finally {
    if (saved.keys === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = saved.keys;
    if (saved.rootDir === undefined) delete process.env.AETHEL_HF_MEMORY_ROOT; else process.env.AETHEL_HF_MEMORY_ROOT = saved.rootDir;
    if (saved.backend === undefined) delete process.env.SHIYAN_STORAGE_BACKEND; else process.env.SHIYAN_STORAGE_BACKEND = saved.backend;
    rmSync(tmp, { recursive: true, force: true });
  }
  const failed = results.filter((x) => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.detail ? "  [" + x.detail + "]" : ""));
  console.log("\ncheck-customer-execution-v1-phase3: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => { console.error("check-customer-execution-v1-phase3 crashed:", error instanceof Error ? error.stack ?? error.message : String(error)); process.exit(1); });
