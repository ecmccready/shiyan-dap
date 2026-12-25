/**
 * M343 verification suite (VL1-VL10): Fabric Value Ledger Panel.
 * PR 16 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout
 * (Pass 4: Premium Product UI/UX Loop).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FabricValueLedgerPanel, {
  AUDIT_DRAWER_LABEL,
  CONSERVATION_TOLERANCE,
  FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE,
  FabricValueLedgerPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  computeFabricCostConservation,
  validateFabricValueLedgerViewData,
  type FabricValueLedgerPanelProps,
} from "../src/components/distributed-fabric/FabricValueLedgerPanel";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/distributed-fabric/FabricValueLedgerPanel.tsx";
const CHECK = "scripts/check-m343-fabric-value-ledger-panel.ts";
const NEW_FILES = [COMPONENT, CHECK];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
];

const HEX64 = /^[0-9a-f]{64}$/;

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: FabricValueLedgerPanelProps): string {
  return renderToStaticMarkup(createElement(FabricValueLedgerPanel, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

type Json = Record<string, unknown>;

function cloneExample(): Json {
  return JSON.parse(JSON.stringify(FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE)) as Json;
}

function mutate(fn: (d: Json) => void): Json {
  const d = cloneExample();
  fn(d);
  return d;
}

function sub(d: Json, key: string): Json {
  return d[key] as Json;
}

function run(): void {
  const manifestParts: Record<string, unknown> = {};

  // VL1: "use client" and react-only imports
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const lines = src.split("\n");
  assert.equal(lines[0], '"use client";', "VL1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l) || /\brequire\(/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.length, 1, "VL1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "VL1: the only import is from react");
  assert.equal(/node:/.test(src), false, "VL1: zero node:* imports");
  assert.equal(/from "\.\.?\//.test(src), false, "VL1: zero relative (server/lib) imports");
  assert.equal(/from "@\//.test(src), false, "VL1: zero alias imports");
  assert.equal(FabricValueLedgerPanel, NamedPanel, "VL1: default and named export agree");
  manifestParts.vl1 = { directive: lines[0], imports: importLines };
  console.log('VL1 PASS: "use client" on line 1; exactly 1 import statement (react only); zero node:* or server/lib imports');

  // VL2: canonical data validates and SSR renders the ledger
  const valid = validateFabricValueLedgerViewData(FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE);
  assert.equal(valid.ok, true, "VL2: canonical example reference validates");
  const readyHtml = render({ data: FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE });
  const readyText = visibleText(readyHtml);
  for (const term of ["Compute", "Memory", "Network", "Coordination", "Overhead"]) {
    assert.ok(readyText.includes(term), "VL2: renders cost term " + term);
  }
  assert.ok(readyText.includes("CPU_LIVE"), "VL2: renders CPU_LIVE");
  assert.ok(readyText.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "VL2: renders UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.ok(readyHtml.includes('data-m343-state="ready"'), "VL2: ready state");
  assert.ok(readyText.includes("Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)"), "VL2: equation caption");
  assert.ok(readyText.includes("Example reference"), "VL2: example reference label");
  assert.ok(readyText.includes("5 terms conserved"), "VL2: conservation card");
  assert.ok(readyText.includes("Blocked until verified customer runs"), "VL2: acceptance card");
  assert.ok(readyText.includes("Baseline (P=1)") && readyText.includes("Warm Pool (P=4/8)"), "VL2: both view toggles");
  assert.ok(readyText.includes("warm pool") || readyText.includes("Warm pool"), "VL2: warm pool efficiency");
  assert.ok(readyText.includes("Cold spawn"), "VL2: cold spawn efficiency");
  assert.equal((readyHtml.match(/data-m343-card="/g) ?? []).length, 3, "VL2: exactly 3 top-level metric cards");
  assert.equal((readyHtml.match(/data-m343-cost-term="/g) ?? []).length, 5, "VL2: 5 cost term cells");
  const warmHtml = render({ data: FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE, defaultView: "warm_pool" });
  assert.ok(warmHtml.includes('data-m343-view="warm_pool"'), "VL2: warm pool view renders");
  assert.ok(visibleText(warmHtml).includes("3.00"), "VL2: warm pool system value 3.00");
  assert.ok(readyText.includes("2.00"), "VL2: baseline system value 2.00");
  assert.equal(/savings achieved|achieved savings/i.test(readyText), false, "VL2: never claims achieved savings");
  manifestParts.vl2 = { readySha: sha256(readyHtml), warmSha: sha256(warmHtml) };
  console.log("VL2 PASS: canonical view data validates; SSR shows Compute, Memory, Network, Coordination, Overhead, CPU_LIVE, UNMEASURED_UNTIL_CUSTOMER_RUN, 3 cards, both toggles");

  // VL3: progressive disclosure collapsed by default
  assert.ok(readyHtml.includes('aria-expanded="false"'), "VL3: drawer toggle aria-expanded=false by default");
  assert.equal(readyHtml.includes('aria-expanded="true"'), false, "VL3: nothing expanded by default");
  assert.equal(readyHtml.includes("data-m343-audit-drawer="), false, "VL3: drawer content not rendered by default");
  assert.ok(readyText.includes(AUDIT_DRAWER_LABEL), "VL3: drawer label visible");
  assert.equal(render({ data: FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE, defaultAuditExpanded: false }), readyHtml, "VL3: explicit false stays collapsed");
  const expandedHtml = render({ data: FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE, defaultAuditExpanded: true });
  assert.ok(expandedHtml.includes('aria-expanded="true"'), "VL3: drawer opens when requested");
  assert.ok(expandedHtml.includes("data-m343-audit-drawer="), "VL3: drawer content rendered when open");
  manifestParts.vl3 = { collapsed: true, expandedSha: sha256(expandedHtml) };
  console.log("VL3 PASS: verification & honesty drawer collapsed by default (aria-expanded=\"false\"), opens only on request");

  // VL4: fail-closed validator rejects 30+ invalid/adversarial inputs
  const circular: Json = cloneExample();
  circular.self = circular;
  const throwing = {
    get contract(): string {
      throw new Error("hostile getter");
    },
  };
  const cases: { label: string; input: unknown }[] = [
    { label: "undefined", input: undefined },
    { label: "null", input: null },
    { label: "string", input: "ledger" },
    { label: "number", input: 42 },
    { label: "boolean", input: true },
    { label: "array", input: [] },
    { label: "empty object", input: {} },
    { label: "hostile getter", input: throwing },
    { label: "circular", input: circular },
    { label: "wrong contract", input: mutate((d) => { d.contract = "other/1"; }) },
    { label: "missing contract", input: mutate((d) => { delete d.contract; }) },
    { label: "unknown ledger label", input: mutate((d) => { d.ledgerLabel = "CUSTOMER_LEDGER"; }) },
    { label: "ledger substrate SIMULATION_ONLY", input: mutate((d) => { d.substrate = "SIMULATION_ONLY"; }) },
    { label: "ledger substrate GPU_LIVE", input: mutate((d) => { d.substrate = "GPU_LIVE"; }) },
    { label: "baseline substrate RDMA_LIVE", input: mutate((d) => { sub(d, "baseline").substrate = "RDMA_LIVE"; }) },
    { label: "warm pool substrate TPU_LIVE", input: mutate((d) => { sub(d, "warmPool").substrate = "TPU_LIVE"; }) },
    { label: "nested fabricated FPGA_LIVE", input: mutate((d) => { d.notes = [{ hw: "fpga_live" }]; }) },
    { label: "missing baseline", input: mutate((d) => { delete d.baseline; }) },
    { label: "missing warm pool", input: mutate((d) => { delete d.warmPool; }) },
    { label: "baseline null", input: mutate((d) => { d.baseline = null; }) },
    { label: "costs missing", input: mutate((d) => { delete sub(d, "baseline").costs; }) },
    { label: "negative compute", input: mutate((d) => { sub(sub(d, "baseline"), "costs").compute = -40; }) },
    { label: "negative overhead warm", input: mutate((d) => { sub(sub(d, "warmPool"), "costs").overhead = -1; }) },
    { label: "NaN memory", input: mutate((d) => { sub(sub(d, "baseline"), "costs").memory = Number.NaN; }) },
    { label: "Infinity network", input: mutate((d) => { sub(sub(d, "baseline"), "costs").network = Number.POSITIVE_INFINITY; }) },
    { label: "string coordination", input: mutate((d) => { sub(sub(d, "baseline"), "costs").coordination = "8"; }) },
    { label: "missing cost term", input: mutate((d) => { delete sub(sub(d, "warmPool"), "costs").memory; }) },
    { label: "declared total NaN", input: mutate((d) => { sub(d, "baseline").declaredTotalCost = Number.NaN; }) },
    { label: "declared total negative", input: mutate((d) => { sub(d, "baseline").declaredTotalCost = -80; }) },
    { label: "conservation mismatch baseline", input: mutate((d) => { sub(d, "baseline").declaredTotalCost = 81; }) },
    { label: "conservation mismatch warm tiny", input: mutate((d) => { sub(d, "warmPool").declaredTotalCost = 58 + 1e-9; }) },
    { label: "zero total cost", input: mutate((d) => { const s = sub(d, "baseline"); s.costs = { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 }; s.declaredTotalCost = 0; }) },
    { label: "system value mismatch", input: mutate((d) => { sub(d, "baseline").systemValue = 9; }) },
    { label: "system value NaN", input: mutate((d) => { sub(d, "warmPool").systemValue = Number.NaN; }) },
    { label: "negative verified computation", input: mutate((d) => { sub(d, "baseline").verifiedUsefulComputation = -160; }) },
    { label: "verified computation Infinity", input: mutate((d) => { sub(d, "baseline").verifiedUsefulComputation = Number.POSITIVE_INFINITY; }) },
    { label: "baseline partition not 1", input: mutate((d) => { sub(d, "baseline").partitionCount = 2; }) },
    { label: "warm pool partition 3", input: mutate((d) => { sub(d, "warmPool").partitionCount = 3; }) },
    { label: "warm pool mode cold_spawn", input: mutate((d) => { sub(d, "warmPool").poolMode = "cold_spawn"; }) },
    { label: "efficiency missing", input: mutate((d) => { delete d.partitionEfficiency; }) },
    { label: "efficiency parity unconfirmed", input: mutate((d) => { sub(d, "partitionEfficiency").outputParityConfirmed = false; }) },
    { label: "efficiency partition disagrees", input: mutate((d) => { sub(d, "partitionEfficiency").warmPoolPartitionCount = 4; }) },
    { label: "efficiency NaN speedup", input: mutate((d) => { sub(d, "partitionEfficiency").warmPoolSpeedupVsBaseline = Number.NaN; }) },
    { label: "efficiency negative speedup", input: mutate((d) => { sub(d, "partitionEfficiency").coldSpawnSpeedupVsBaseline = -1; }) },
    { label: "acceptance missing", input: mutate((d) => { delete d.acceptance; }) },
    { label: "run count missing", input: mutate((d) => { delete sub(d, "acceptance").realCustomerRunCount; }) },
    { label: "run count negative", input: mutate((d) => { sub(d, "acceptance").realCustomerRunCount = -1; }) },
    { label: "run count fractional", input: mutate((d) => { sub(d, "acceptance").realCustomerRunCount = 0.5; }) },
    { label: "savings claimed at 0 runs", input: mutate((d) => { sub(d, "acceptance").claimedCustomerSavings = true; }) },
    { label: "savings pct claimed at 0 runs", input: mutate((d) => { sub(d, "acceptance").claimedCustomerSavingsPct = 35; }) },
    { label: "savings flag non-boolean", input: mutate((d) => { sub(d, "acceptance").claimedCustomerSavings = "false"; }) },
    { label: "measured status at 0 runs", input: mutate((d) => { sub(d, "acceptance").customerRunStatus = "MEASURED_CUSTOMER_RUN"; }) },
    { label: "accepted at 0 runs", input: mutate((d) => { sub(d, "acceptance").status = "ACCEPTED_CPU_LIVE_VERIFIED"; }) },
    { label: "boundaries missing", input: mutate((d) => { delete d.boundaries; }) },
    { label: "canOverrideCpuGate true", input: mutate((d) => { sub(d, "boundaries").canOverrideCpuGate = true; }) },
    { label: "nested canOverrideCpuGate true", input: mutate((d) => { d.foundry = { topology: { canOverrideCpuGate: true } }; }) },
    { label: "canOverrideCpuGate missing", input: mutate((d) => { delete sub(d, "boundaries").canOverrideCpuGate; }) },
    { label: "evidenceOnly false", input: mutate((d) => { sub(d, "boundaries").virtualSiliconEvidenceOnly = false; }) },
    { label: "GPU available claim", input: mutate((d) => { sub(d, "boundaries").gpuTpuStatus = "AVAILABLE"; }) },
    { label: "RDMA available claim", input: mutate((d) => { sub(d, "boundaries").rdmaStatus = "AVAILABLE"; }) },
    { label: "Virtual Silicon live claim", input: mutate((d) => { sub(d, "boundaries").virtualSiliconStatus = "LIVE"; }) },
    { label: "physical board altered", input: mutate((d) => { sub(d, "boundaries").physicalBoardStatus = "established"; }) },
  ];
  assert.ok(cases.length >= 30, "VL4: at least 30 fail-closed cases");
  const codes: Record<string, string> = {};
  for (const c of cases) {
    const res = validateFabricValueLedgerViewData(c.input);
    assert.equal(res.ok, false, "VL4: rejected " + c.label);
    if (!res.ok) codes[c.label] = res.code;
    const html = render({ data: c.input });
    assert.ok(html.includes('data-m343-state="unavailable"'), "VL4: panel fails closed for " + c.label);
  }
  // Positive controls: P=4 warm pool and a measured-run record with no savings claim still validate.
  const p4 = mutate((d) => { sub(d, "warmPool").partitionCount = 4; sub(d, "partitionEfficiency").warmPoolPartitionCount = 4; });
  assert.equal(validateFabricValueLedgerViewData(p4).ok, true, "VL4: P=4 warm pool accepted");
  const measured = mutate((d) => { const a = sub(d, "acceptance"); a.realCustomerRunCount = 3; a.customerRunStatus = "MEASURED_CUSTOMER_RUN"; });
  assert.equal(validateFabricValueLedgerViewData(measured).ok, true, "VL4: measured runs without savings claim accepted");
  manifestParts.vl4 = { caseCount: cases.length, codes };
  console.log("VL4 PASS: " + cases.length + " invalid/adversarial inputs rejected fail-closed (" + new Set(Object.values(codes)).size + " distinct rejection codes); P=4 and measured-run positive controls accepted");

  // VL5: error render is a calm no-number banner
  const errorInputs: unknown[] = [undefined, null, {}, "ledger", cases[21].input, cases[48].input, cases[54].input, throwing];
  const errorHtmls: string[] = [];
  for (const input of errorInputs) {
    const html = render({ data: input });
    const text = visibleText(html);
    assert.ok(text.includes(UNAVAILABLE_TITLE), "VL5: unavailable banner title");
    assert.equal(/\d/.test(text), false, "VL5: zero digits in visible error text: " + text);
    const outsideClasses = html.replace(/class="[^"]*"/g, "").replace(/style="[^"]*"/g, "").replace(/data-m343-[a-z-]*/g, "")
    assert.equal(/\d/.test(outsideClasses), false, "VL5: zero digits in error markup outside styling classes");
    assert.equal(html.includes("data-m343-card"), false, "VL5: no metric cards");
    assert.equal(html.includes("data-m343-cost-term"), false, "VL5: no cost terms");
    assert.equal(html.includes("data-m343-audit-drawer"), false, "VL5: no audit drawer");
    assert.equal(/stack|Error:|REJECTED_/i.test(html), false, "VL5: no stack traces or rejection codes leaked");
    errorHtmls.push(sha256(html));
  }
  assert.equal(new Set(errorHtmls).size, 1, "VL5: identical calm banner for every invalid input");
  assert.ok(render({}).includes('data-m343-state="unavailable"'), "VL5: missing data prop fails closed");
  manifestParts.vl5 = { bannerSha: errorHtmls[0], inputs: errorInputs.length };
  console.log("VL5 PASS: invalid/missing data renders one calm unavailable banner with zero numeric digits, zero metrics, zero stack traces (" + errorInputs.length + " inputs)");

  // VL6: honesty boundaries
  const expandedText = visibleText(expandedHtml);
  for (const phrase of [
    "CPU_LIVE",
    "GPU/TPU NOT_AVAILABLE",
    "RDMA NOT_AVAILABLE",
    "SIMULATION_ONLY",
    "cannot override CPU gate",
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    'Physical board remains "needs real board"',
    "realCustomerRunCount",
  ]) {
    assert.ok(expandedText.includes(phrase), "VL6: drawer shows " + phrase);
  }
  assert.ok(/realCustomerRunCount\s+0/.test(expandedText), "VL6: realCustomerRunCount: 0 shown");
  for (const phrase of ["CPU_LIVE", "GPU/TPU NOT_AVAILABLE", "RDMA NOT_AVAILABLE", "SIMULATION_ONLY", "UNMEASURED_UNTIL_CUSTOMER_RUN", 'needs real board']) {
    assert.ok(src.includes(phrase), "VL6: component source contains " + phrase);
    assert.ok(readyText.includes(phrase), "VL6: collapsed surface footer contains " + phrase);
  }
  manifestParts.vl6 = { drawerRows: (expandedHtml.match(/data-m343-audit-row="/g) ?? []).length };
  console.log("VL6 PASS: honesty boundaries present in component, collapsed footer, and open disclosure drawer (CPU_LIVE, GPU/TPU NOT_AVAILABLE, RDMA NOT_AVAILABLE, SIMULATION_ONLY, UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board)");

  // VL7: exact 5-term conservation
  const ex = FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE;
  const cb = computeFabricCostConservation(ex.baseline.costs, ex.baseline.declaredTotalCost);
  const cw = computeFabricCostConservation(ex.warmPool.costs, ex.warmPool.declaredTotalCost);
  assert.equal(cb.sumOfTerms, 80);
  assert.equal(cw.sumOfTerms, 58);
  assert.ok(cb.residual <= CONSERVATION_TOLERANCE && cb.conserved, "VL7: baseline conserved");
  assert.ok(cw.residual <= CONSERVATION_TOLERANCE && cw.conserved, "VL7: warm pool conserved");
  assert.equal(ex.baseline.verifiedUsefulComputation / cb.sumOfTerms, ex.baseline.systemValue, "VL7: baseline value exact");
  assert.equal(ex.warmPool.verifiedUsefulComputation / cw.sumOfTerms, ex.warmPool.systemValue, "VL7: warm pool value exact");
  const off = computeFabricCostConservation(ex.baseline.costs, 80.5);
  assert.equal(off.conserved, false, "VL7: mismatch detected");
  assert.equal(off.residual, 0.5);
  if (valid.ok) {
    assert.ok(valid.conservationResiduals[0] <= 1e-12 && valid.conservationResiduals[1] <= 1e-12, "VL7: validator residuals <= 1e-12");
  }
  const shares = ["compute", "memory", "network", "coordination", "overhead"] as const;
  const shareSum = shares.reduce((s, t) => s + ex.baseline.costs[t] / cb.sumOfTerms, 0);
  assert.ok(Math.abs(shareSum - 1) <= 1e-12, "VL7: shares sum to 1");
  manifestParts.vl7 = { baseline: cb, warm: cw, shareSum };
  console.log("VL7 PASS: 5-term conservation exact (baseline sum " + cb.sumOfTerms + " residual " + cb.residual + "; warm pool sum " + cw.sumOfTerms + " residual " + cw.residual + "; tolerance " + CONSERVATION_TOLERANCE + ")");

  // VL8: banned terms, escape types, protected paths, scope
  const bannedPatterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "VL8: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "VL8: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "VL8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "VL8: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "VL8: expected new file missing " + f);
  }
  manifestParts.vl8 = { files: NEW_FILES };
  console.log(
    "VL8 PASS: zero banned terms, zero escape types, protected-path regex clean, zero deletions; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M343 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // VL9: sealed ACV scripts untouched
  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "VL9: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  const acv27Main = sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" }));
  assert.equal(acv27, acv27Main, "VL9: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, acv28Main, "VL9: ACV-2.8 byte-identical to origin/main");
  manifestParts.vl9 = { acv27, acv28 };
  console.log("VL9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main)");

  // VL10: determinism
  assert.equal(render({ data: FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE }), readyHtml, "VL10: SSR deterministic");
  assert.equal(render({ data: FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE, defaultAuditExpanded: true }), expandedHtml, "VL10: expanded SSR deterministic");
  assert.equal(canonicalJson(validateFabricValueLedgerViewData(cloneExample())), canonicalJson(validateFabricValueLedgerViewData(cloneExample())), "VL10: validation deterministic");
  const m343FabricValueLedgerUiManifestSha256 = sha256(canonicalJson(manifestParts));
  assert.match(m343FabricValueLedgerUiManifestSha256, HEX64);
  console.log("VL10 PASS: repeated validation and SSR renders byte-identical");
  console.log("m343FabricValueLedgerUiManifestSha256: " + m343FabricValueLedgerUiManifestSha256);
  console.log("RESULT: VL1-VL10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
