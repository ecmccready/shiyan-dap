/**
 * TEST ONLY. aethel.scp-stub/1 acceptance gates T1-T10 (docs/scp4d-engine-reference-stub.md). Offline: no network. Reads the tree, git and
 * the sealed ACV-2.7-SCP and ACV-2.8 reports; writes nothing.
 *
 * Run: npx tsx scripts/check-scp4d-engine-stub.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ACV28_EVIDENCE, EXEC_CONTRACT_VERSION, EXEC_HARDWARE_STATUS } from "../src/lib/aethel-exec";
import { SCP_SHADOW_CONTRACT_VERSION, SCP_SHADOW_PRESETS, SCP_SHADOW_PRESET_IDS, runScpShadowAdvisory } from "../src/lib/aethel-scp-shadow";
import {
  SCP_ENGINE_BOUNDARY, SCP_ENGINE_REFERENCE, SCP_ENGINE_STUB_VERSION, SCP_PROMOTION_CRITERIA, evaluateScpEngineReference, getScpEngineReference,
  type ScpEngineEvaluation,
} from "../src/lib/aethel-scp-stub";
import {
  SCP4D_STUB_BASE_COMMIT, SCP4D_STUB_HARDENING_BASE_COMMIT, SCP4D_STUB_EDITED_FILES, SCP4D_STUB_HARDENED_EXCLUDES, SCP4D_STUB_HARDENED_FILES, SCP4D_STUB_LINE, SCP4D_STUB_NEW_PATHS, SCP4D_STUB_PANEL,
} from "./scp4d-stub-paths";
import { deepCloneAndFreeze } from "../src/lib/aethel-scp-shadow";

const root = resolve(join(import.meta.dirname, ".."));
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const read = (rel: string) => readFileSync(join(root, rel));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

type Cond = { name: string; pass: boolean; detail: string };
const gates: { id: string; title: string; conditions: Cond[] }[] = [];
let current: Cond[] = [];
const cond = (name: string, pass: boolean, detail = "") => { current.push({ name, pass, detail }); };
const gate = (id: string, title: string, body: () => void) => { current = []; body(); gates.push({ id, title, conditions: current }); };

// ---------------------------------------------------------------- diff classification (against the merge base, so the check stays valid after merge)
const head = git("rev-parse", "HEAD");
const mergeBase = git("merge-base", "HEAD", "origin/main");
const merged = mergeBase === head;
const status = new Map<string, string>();
for (const line of git("diff", "--name-status", "--no-renames", mergeBase).split("\n").filter(Boolean)) {
  const [s, p] = line.split("\t");
  status.set(p, s[0]);
}
for (const p of git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)) status.set(p, "A");
const added = [...status].filter(([, s]) => s === "A").map(([p]) => p).sort();
const modified = [...status].filter(([, s]) => s === "M").map(([p]) => p).sort();
const deleted = [...status].filter(([, s]) => s === "D").map(([p]) => p).sort();
const PROTECTED = ["src/lib/level4/", "hw/scp4d/", "src/app/api/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/scp/", "src/acv/", "reports/",
  "fixtures/", "scripts/check-acv-2-7-scp.ts", "README.md", "package.json", "package-lock.json", "tsconfig.tsbuildinfo"];
const diffLines = (p: string) => git("diff", "-U0", mergeBase, "--", p).split("\n").filter((l) => /^[-+]/.test(l) && !/^(\+\+\+|---)/.test(l));

// ---------------------------------------------------------------- sealed data (read here only; the stub module never imports it)
type Seal = { format: string; kind: string; status: string; files: Record<string, string>; sealSha256: string } & Record<string, unknown>;
const residual = JSON.parse(read("reports/acv-2-7-scp/residual.json").toString()) as Seal;
const seal28 = JSON.parse(read("reports/acv-2-8/seal.json").toString()) as Seal;
type Run = {
  verdict: string; worstRegretFamily: string; seeds: { first: number; last: number; count: number };
  totals: Record<string, number>; families: { positive: boolean }[];
  measurements: { C1: { earlyStops: number }; C2: { worstFamilyRegret: number }; E3: { familiesPositive: number; familiesMeasured: number };
    hybridIntegrity: { tokensCompared: number; bitMismatches: number; engineId: string; selectorId?: string } };
  instances: { family: string; seed: number; eventsPerFrame: number[] }[];
};
const scpDev = JSON.parse(read("reports/acv-2-7-scp/dev/result.json").toString()) as Run;
const dev28 = JSON.parse(read("reports/acv-2-8/dev/result.json").toString()) as Run;
const held28 = JSON.parse(read("reports/acv-2-8/heldout/result.json").toString()) as Run;
/** Seal recomputation: SHA-256 of the seal object without sealedAt and sealSha256, keys in file order. */
const recompute = (s: Seal) => sha(JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => k !== "sealedAt" && k !== "sealSha256"))));

const LIB = "src/lib/aethel-scp-stub/index.ts";
const STRIP = "src/components/virtual-silicon/ScpEngineReferenceStrip.tsx";
const DOC = "docs/scp4d-engine-reference-stub.md";
const RESIDUAL_SHA = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const SEAL28_SHA = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";

const traces: { name: string; events: number[] }[] = [
  ...SCP_SHADOW_PRESET_IDS.map((id) => ({ name: "preset " + id, events: SCP_SHADOW_PRESETS[id].events_per_frame.slice() })),
  { name: "1 frame of 0", events: [0] },
  { name: "1 frame of 256", events: [256] },
  { name: "1024 frames of 0", events: new Array(1024).fill(0) },
  { name: "1024 frames of 256", events: new Array(1024).fill(256) },
  { name: "thresholds", events: [0, 11, 12, 13, 15, 16, 17, 255, 256, 1, 2, 3] },
  ...[...dev28.instances, ...held28.instances].map((i) => ({ name: "sealed " + i.family + " " + i.seed, events: i.eventsPerFrame })),
];
const rid = (name: string) => ("t-" + name).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 64);
const evalTrace = (t: { name: string; events: number[] }) => evaluateScpEngineReference({ request_id: rid(t.name), events_per_frame: t.events });
const holdsBoundary = (o: Record<string, unknown>) => Object.entries(SCP_ENGINE_BOUNDARY).every(([k, v]) => o[k] === v) &&
  o.advisory === true && o.executed === false && o.executed_on === "software-model" && o.substrate === "4d-scp" && o.availability === "STUB_ONLY" &&
  o.timing_ms === null && o.power === "needs real board" && o.acquisition_gate === "LOCKED (0 of 5)" && o.live_customer_substrate === "cpu";
const bodies: ScpEngineEvaluation[] = [];

gate("T1", "Protected paths untouched; changes limited to the declared paths, strictly additive", () => {
  const hardeningBase = mergeBase.startsWith(SCP4D_STUB_HARDENING_BASE_COMMIT);
  cond("base commit is " + SCP4D_STUB_BASE_COMMIT + " or the hardening base " + SCP4D_STUB_HARDENING_BASE_COMMIT + " (or the branch is already merged into origin/main)", merged || mergeBase.startsWith(SCP4D_STUB_BASE_COMMIT) || hardeningBase, mergeBase.slice(0, 12) + (merged ? " (merged)" : ""));
  cond("no deleted files", deleted.length === 0, deleted.join(", ") || "0");
  const badAdd = added.filter((p) => !SCP4D_STUB_NEW_PATHS.includes(p));
  cond("added files are only the declared new paths", badAdd.length === 0, badAdd.join(", ") || added.length + " added");
  const badMod = modified.filter((p) => !SCP4D_STUB_EDITED_FILES.includes(p) && !SCP4D_STUB_HARDENED_FILES.includes(p));
  cond("modified files are only the declared additive edits and the declared hardening files", badMod.length === 0, badMod.join(", ") || modified.length + " modified");
  const hit = [...status.keys()].filter((p) => PROTECTED.some((x) => p === x || p.startsWith(x)));
  cond("0 changed paths under Level 4, RTL, API routes (aethel.run/1, aethel.exec/1), aethel-v1, aethel-exec, src/scp, src/acv, reports, fixtures, check-acv-2-7-scp, README, package files, tsbuildinfo", hit.length === 0, hit.join(", ") || "0");
  const removed = git("diff", "-U0", mergeBase, "--", ".", ...SCP4D_STUB_HARDENED_EXCLUDES).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
  cond("0 removed lines anywhere in the diff outside the two hardened libs and this check (the only declared in-place rewrites)", removed.length === 0, String(removed.length));
  const panel = diffLines(SCP4D_STUB_PANEL);
  const panelText = readFileSync(SCP4D_STUB_PANEL, "utf8");
  const stripMounted = (panelText.match(/<ScpEngineReferenceStrip \/>/g) ?? []).length === 1 && panelText.includes('import { ScpEngineReferenceStrip }');
  cond("panel diff: exactly the strip import line and the strip element line added (on the hardening base: panel unchanged and strip still mounted once)",
    merged || (panel.length === 2 && panel.every((l) => l.startsWith("+") && l.includes("ScpEngineReferenceStrip"))) || (hardeningBase && panel.length === 0 && stripMounted), panel.length + " diff lines");
  const guard = SCP4D_STUB_EDITED_FILES.filter((p) => p !== SCP4D_STUB_PANEL).flatMap((p) => diffLines(p));
  cond("guard edits add SCP4D_STUB lines only", guard.every((l) => l.startsWith("+") && l.includes("SCP4D_STUB") && SCP4D_STUB_LINE.test(l)), guard.length + " guard lines");
});

gate("T2", "historical_baseline equals the sealed ACV-2.7-SCP residual (NOT MET)", () => {
  const b = SCP_ENGINE_REFERENCE.historical_baseline;
  cond("residual.json: SEALED_RESIDUAL_NOT_MET, seal " + RESIDUAL_SHA.slice(0, 8) + "..., seal recomputes",
    residual.status === "SEALED_RESIDUAL_NOT_MET" && residual.sealSha256 === RESIDUAL_SHA && recompute(residual) === RESIDUAL_SHA, residual.sealSha256);
  const bad = Object.entries(residual.files).filter(([f, h]) => !existsSync(join(root, f)) || sha(read(f)) !== h).map(([f]) => f);
  cond("10 sealed ACV-2.7-SCP file hashes match (incl. check-acv-2-7-scp.ts and the RTL engine pair)", bad.length === 0 && Object.keys(residual.files).length === 10, bad.join(", ") || "10/10");
  cond("status, seal path and seal SHA-256 cited verbatim", b.status === residual.status && b.seal_sha256 === residual.sealSha256 && b.seal_path === "reports/acv-2-7-scp/residual.json" && b.verdict === scpDev.verdict);
  const m = scpDev.measurements;
  const d = b.dev;
  const pos = scpDev.families.filter((f) => f.positive).length;
  cond("dev metrics equal dev/result.json (seeds, clocks, net, regret, family, positive, early stops, tokens, mismatches)",
    d.seeds_first === scpDev.seeds.first && d.seeds_last === scpDev.seeds.last && d.instances === scpDev.seeds.count &&
    d.clocks_hybrid === scpDev.totals.hybrid && d.clocks_pure_n4 === scpDev.totals.n4 && d.clocks_pure_k1 === scpDev.totals.k1 &&
    d.net_saving_vs_pure_n4 === round6(scpDev.totals.netSavingVsCurrent) && d.worst_family_regret === m.C2.worstFamilyRegret &&
    d.worst_regret_family === scpDev.worstRegretFamily && d.families_positive === m.E3.familiesPositive && d.families_positive === pos &&
    d.families_measured === m.E3.familiesMeasured && d.early_stops === m.C1.earlyStops && d.tokens_compared === m.hybridIntegrity.tokensCompared &&
    d.bit_mismatches === m.hybridIntegrity.bitMismatches && b.engine === m.hybridIntegrity.engineId,
    d.clocks_hybrid + " vs " + d.clocks_pure_n4 + ", regret " + d.worst_family_regret + " (" + d.worst_regret_family + "), " + d.families_positive + "/" + d.families_measured);
  cond("held-out never opened", b.heldout_opened === false && !existsSync(join(root, "reports/acv-2-7-scp/heldout")));
});

gate("T3", "verified_reference equals the sealed ACV-2.8 result (MET) and points to aethel.exec/1 and aethel.scp-shadow/1", () => {
  const v = SCP_ENGINE_REFERENCE.verified_reference;
  cond("seal.json: SEALED_MET, seal " + SEAL28_SHA.slice(0, 8) + "..., seal recomputes", seal28.status === "SEALED_MET" && seal28.sealSha256 === SEAL28_SHA && recompute(seal28) === SEAL28_SHA, seal28.sealSha256);
  const bad = Object.entries(seal28.files).filter(([f, h]) => !existsSync(join(root, f)) || sha(read(f)) !== h).map(([f]) => f);
  cond("12 sealed ACV-2.8 file hashes match", bad.length === 0 && Object.keys(seal28.files).length === 12, bad.join(", ") || "12/12");
  cond("status, seal path and seal SHA-256 cited verbatim", v.status === seal28.status && v.seal_sha256 === seal28.sealSha256 && v.seal_path === "reports/acv-2-8/seal.json" && v.verdict === held28.verdict);
  const m = held28.measurements;
  const h = v.heldout;
  cond("held-out metrics equal heldout/result.json (seeds, clocks incl. scp4d_hybrid_ff, net, regret, family, positive, early stops, tokens, mismatches)",
    h.seeds_first === held28.seeds.first && h.seeds_last === held28.seeds.last && h.instances === held28.seeds.count &&
    h.clocks_predictive === held28.totals.predictive && h.clocks_pure_n4 === held28.totals.n4 && h.clocks_pure_k1 === held28.totals.k1 &&
    h.clocks_hybrid_ff === held28.totals.hybridFf && h.net_saving_vs_pure_n4 === round6(held28.totals.netSavingVsCurrent) &&
    h.worst_family_regret === m.C2.worstFamilyRegret && h.worst_regret_family === held28.worstRegretFamily && h.families_positive === m.E3.familiesPositive &&
    h.families_measured === m.E3.familiesMeasured && h.early_stops === m.C1.earlyStops && h.tokens_compared === m.hybridIntegrity.tokensCompared &&
    h.bit_mismatches === m.hybridIntegrity.bitMismatches && v.engine === m.hybridIntegrity.engineId && v.selector === m.hybridIntegrity.selectorId,
    h.clocks_predictive + " vs " + h.clocks_pure_n4 + " vs " + h.clocks_hybrid_ff + ", regret " + h.worst_family_regret + " (" + h.worst_regret_family + "), " + h.families_positive + "/" + h.families_measured);
  cond("verified_reference agrees with ACV28_EVIDENCE (aethel.exec/1 provenance)", v.seal_sha256 === ACV28_EVIDENCE.seal_sha256 && v.status === ACV28_EVIDENCE.status && h.clocks_predictive === ACV28_EVIDENCE.heldout.clocks_predictive);
  cond("forward pointers: aethel.exec/1 POST /api/v1/exec/advise and aethel.scp-shadow/1 runScpShadowAdvisory",
    v.software_paths.exec.contract_version === EXEC_CONTRACT_VERSION && v.software_paths.exec.route === "POST /api/v1/exec/advise" &&
    v.software_paths.shadow.contract_version === SCP_SHADOW_CONTRACT_VERSION && existsSync(join(root, v.software_paths.shadow.module)) &&
    v.software_paths.stub.contract_version === SCP_ENGINE_STUB_VERSION && existsSync(join(root, v.software_paths.stub.module)));
});

gate("T4", "Determinism", () => {
  const first = JSON.stringify(getScpEngineReference());
  let same = true;
  for (let r = 0; r < 20 && same; r++) same = JSON.stringify(getScpEngineReference()) === first;
  cond("getScpEngineReference(): 20 calls give identical bytes", same);
  const ref = getScpEngineReference();
  const { reference_sha256: refSha, ...unsigned } = ref;
  cond("reference_sha256 is a 64-hex digest that recomputes from the canonical descriptor", /^[0-9a-f]{64}$/.test(refSha) && refSha === createHash("sha256").update(canonicalOf(unsigned)).digest("hex"), refSha);
  let stable = 0;
  for (const t of traces) {
    const a = JSON.stringify(evalTrace(t));
    let ok = true;
    for (let r = 1; r < 5 && ok; r++) ok = JSON.stringify(evalTrace(t)) === a;
    if (ok) stable++;
  }
  cond("evaluateScpEngineReference(): 5 repeated calls per trace give identical bytes (presets, edge cases, 60 sealed ACV-2.8 instances)", stable === traces.length, stable + "/" + traces.length);
});

/** Canonical JSON (sorted keys, two-space indent, trailing newline; the aethel-v1/sha256 rule), re-implemented here so the check is independent. */
function sortedOf(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortedOf);
  if (v === null || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  return Object.fromEntries(Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => [k, sortedOf(o[k])]));
}
function canonicalOf(v: unknown): string {
  return JSON.stringify(sortedOf(v), null, 2) + "\n";
}

gate("T5", "Boundary fields on the descriptor, every evaluation and every rejection", () => {
  const ref = getScpEngineReference();
  cond("SCP_ENGINE_REFERENCE and getScpEngineReference() carry every boundary field", holdsBoundary(SCP_ENGINE_REFERENCE) && holdsBoundary(ref) && ref.contract_version === SCP_ENGINE_STUB_VERSION);
  let good = 0;
  for (const t of traces) {
    const o = evalTrace(t);
    if (!o.ok) continue;
    bodies.push(o.body);
    if (holdsBoundary(o.body) && holdsBoundary({ ...o.body.shadow, live_customer_substrate: o.body.shadow.customer_execution_substrate }) && o.body.contract_version === SCP_ENGINE_STUB_VERSION) good++;
  }
  cond("all traces accepted", bodies.length === traces.length, bodies.length + "/" + traces.length);
  cond("advisory true, executed false, executed_on software-model, 4d-scp STUB_ONLY, timing_ms null, power needs real board, LOCKED (0 of 5), live customer substrate cpu (stub and nested shadow)", good === traces.length, good + "/" + traces.length);
  cond("descriptor is deep-frozen (immutable)", Object.isFrozen(SCP_ENGINE_REFERENCE) && Object.isFrozen(SCP_ENGINE_REFERENCE.historical_baseline) && Object.isFrozen(SCP_ENGINE_REFERENCE.historical_baseline.dev) &&
    Object.isFrozen(SCP_ENGINE_REFERENCE.verified_reference.heldout) && Object.isFrozen(SCP_PROMOTION_CRITERIA));
  cond("four promotion criteria", SCP_PROMOTION_CRITERIA.length === 4 && /^1\. Synthesizable RTL/.test(SCP_PROMOTION_CRITERIA[0]) && /^2\. Physical FPGA board/.test(SCP_PROMOTION_CRITERIA[1]) &&
    /^3\. Measured real wall-clock throughput/.test(SCP_PROMOTION_CRITERIA[2]) && /^4\. Explicit owner approval/.test(SCP_PROMOTION_CRITERIA[3]));
});

gate("T6", "Clean delegation to aethel.scp-shadow/1, bit-exact", () => {
  let parity = 0;
  for (const t of traces) {
    const o = evalTrace(t);
    const s = runScpShadowAdvisory({ request_id: rid(t.name), events_per_frame: t.events });
    if (o.ok && s.ok && JSON.stringify(o.body.shadow) === JSON.stringify(s.body)) parity++;
  }
  cond("body.shadow equals runScpShadowAdvisory byte for byte on every trace", parity === traces.length, parity + "/" + traces.length);
  const bad = bodies.filter((b) => !(b.bit_exact === true && b.bit_mismatches === 0 && b.shadow.bit_exact === true && b.shadow.bit_mismatches === 0 && /^[0-9a-f]{64}$/.test(b.stub_response_sha256)));
  const tokens = bodies.reduce((s, b) => s + b.shadow.roundtrip.tokens_compared, 0);
  cond("bit_exact true and 0 mismatches on every trace; stub_response_sha256 present", bad.length === 0 && bodies.length === traces.length, (bodies.length - bad.length) + "/" + bodies.length + "; " + tokens + " tokens compared");
  const resign = bodies.filter((b) => { const { stub_response_sha256: h, ...u } = b; return h !== createHash("sha256").update(canonicalOf(u)).digest("hex"); });
  cond("stub_response_sha256 recomputes from the canonical body", resign.length === 0, (bodies.length - resign.length) + "/" + bodies.length);
  const ref = getScpEngineReference();
  cond("every evaluation cites the same reference_sha256, baseline 7fd9f779... and reference 902f03ad...", bodies.every((b) => b.reference_sha256 === ref.reference_sha256 &&
    b.historical_baseline.seal_sha256 === RESIDUAL_SHA && b.verified_reference.seal_sha256 === SEAL28_SHA));
});

gate("T7", "Input validation fails closed, with boundary fields", () => {
  const bad: [string, number[]][] = [["empty", []], ["1025 frames", new Array(1025).fill(1)], ["257", [257]], ["negative", [-1]], ["fraction", [1.5]], ["NaN", [Number.NaN]]];
  const outs = bad.map(([n, e]) => evaluateScpEngineReference({ request_id: rid(n), events_per_frame: e }));
  cond("invalid traces rejected with INVALID_SUBMISSION", outs.every((o) => !o.ok && o.status === 400 && o.code === "INVALID_SUBMISSION"), outs.filter((o) => !o.ok).length + "/" + bad.length);
  cond("every rejection carries the boundary fields", outs.every((o) => !o.ok && holdsBoundary(o) && o.contract_version === SCP_ENGINE_STUB_VERSION));
  const badId = evaluateScpEngineReference({ request_id: "-bad", events_per_frame: [1] });
  cond("invalid request_id rejected", !badId.ok);
});

gate("T8", "Isolation of the stub module and strip", () => {
  const banned: [RegExp, string][] = [[/src\/lib\/level4|lib\/level4|\/level4\//, "Level 4"], [/src\/scp|["'][^"']*\/scp\//, "src/scp"], [/hw\/scp4d/, "hw/scp4d"],
    [/from\s+["'][^"']*reports\//, "reports import"], [/src\/acv|["'][^"']*\/acv\//, "src/acv"], [/\bprocess\.env\b/, "process.env"], [/\bDate\.now\s*\(|new Date\s*\(/, "clock"],
    [/\bMath\.random\s*\(/, "Math.random"], [/\bfetch\s*\(/, "fetch"], [/localStorage|sessionStorage|indexedDB|document\.cookie/, "storage"], [/["']node:|["']fs["']/, "node built-ins"],
    [/\bperformance\.now\s*\(/, "performance.now"], [/XMLHttpRequest|WebSocket/, "network"]];
  const code = (f: string) => read(f).toString().replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const hits = [LIB, STRIP].flatMap((f) => banned.filter(([re]) => re.test(code(f))).map(([, n]) => f + ": " + n));
  cond("0 Level 4, src/scp, hw/scp4d, reports, src/acv, process.env, clock, Math.random, network, storage or node imports", hits.length === 0, hits.join(", ") || "2 files scanned");
  const libImports = [...read(LIB).toString().matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  cond("stub module imports only ../aethel-scp-shadow, ../aethel-exec and ../aethel-v1/sha256",
    libImports.length > 0 && libImports.every((s) => s === "../aethel-scp-shadow" || s === "../aethel-exec" || s.startsWith("../aethel-exec/") || s === "../aethel-v1/sha256"), libImports.join(", "));
  const stripImports = [...read(STRIP).toString().matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  cond("strip imports only next/link and @/lib/aethel-scp-stub", stripImports.every((s) => s === "next/link" || s === "@/lib/aethel-scp-stub"), stripImports.join(", "));
  const users = (() => { try { return git("grep", "--untracked", "-l", "aethel-scp-stub", "--", "src"); } catch { return ""; } })().split("\n").filter(Boolean).filter((p) => p !== LIB && p !== STRIP);
  cond("only the strip imports the stub under src (no API route, no Level 4)", users.length === 0, users.join(", ") || "0");
});

gate("T9", "Wording and claims", () => {
  const layer = new RegExp("\\bLay" + "er\\b");
  const diag = new RegExp("diag" + "nos", "i");
  const anyType = new RegExp(":\\s*an" + "y\\b|<an" + "y>|\\bas an" + "y\\b|an" + "y\\[\\]");
  const texts: [string, string][] = [
    ...SCP4D_STUB_NEW_PATHS.map((p): [string, string] => [p, read(p).toString()]),
    ...SCP4D_STUB_EDITED_FILES.map((p): [string, string] => [p + " (added lines)", diffLines(p).filter((l) => l.startsWith("+")).join("\n")]),
  ];
  const hits = texts.flatMap(([p, t]) => [[layer, "L-word"], [diag, "diag-word"], [anyType, "TypeScript any"]].filter(([re]) => (re as RegExp).test(t)).map(([, n]) => p + ": " + String(n)));
  cond("0 banned wording (the capitalized L-word, the diag-word family) and 0 TypeScript any in new files and added lines", hits.length === 0, hits.join(", ") || texts.length + " files scanned");
  const claims = [/\bwatts?\b/i, /\bmilliwatts?\b/i, /\bjoules?\b/i, /power saving/i, /measured power/i, /board run (passed|completed)/i, /\bfaster than (a |the )?(gpu|tpu|cpu)\b/i,
    /\b(gpu|fpga|asic|silicon) (speedup|result|timing) of\b/i, /\bspeedup\b/i];
  const claimHits = [LIB, STRIP, DOC].flatMap((f) => claims.filter((re) => re.test(read(f).toString())).map((re) => f + ": " + String(re)));
  cond("0 power, board, GPU, FPGA, ASIC or silicon performance claims", claimHits.length === 0, claimHits.join(", ") || "0");
  const doc = read(DOC).toString();
  cond("doc states no new measurement, the lineage seals, the four criteria, needs real board and LOCKED (0 of 5)",
    doc.includes("makes no new measurement") && doc.includes(RESIDUAL_SHA) && doc.includes(SEAL28_SHA) && /1\. Synthesizable RTL/.test(doc) && /2\. Physical FPGA board/.test(doc) &&
    /3\. Measured real wall-clock throughput/.test(doc) && /4\. Explicit owner approval/.test(doc) && doc.includes('"needs real board"') && doc.includes("LOCKED (0 of 5)"));
  const strip = read(STRIP).toString();
  cond("strip shows the boundary labels and links back to Workspace A and Workbench B", ["STUB_ONLY", "timing_ms: null", "needs real board", "LOCKED (0 of 5)", "software-model",
    "CPU is the only substrate that executes customer workloads"].every((s) => strip.includes(s)) && strip.includes('href="/workspace"') && strip.includes('href="/workbench"'));
  cond("panel mounts the strip exactly once", (read(SCP4D_STUB_PANEL).toString().match(/<ScpEngineReferenceStrip \/>/g) ?? []).length === 1);
});

gate("T10", "Sealed residuals, seals and hardware boundary intact", () => {
  const r27 = JSON.parse(read("reports/acv-2-7/residual.json").toString()) as { status: string };
  cond("ACV-2.7 residual SEALED_RESIDUAL_MET and unchanged", r27.status === "SEALED_RESIDUAL_MET" && ![...status.keys()].some((p) => p.startsWith("reports/acv-2-7/")), r27.status);
  cond("ACV-2.7-SCP residual and check-acv-2-7-scp.ts unchanged (sealed NOT MET intact)", !status.has("reports/acv-2-7-scp/residual.json") && !status.has("scripts/check-acv-2-7-scp.ts") &&
    sha(read("scripts/check-acv-2-7-scp.ts")) === residual.files["scripts/check-acv-2-7-scp.ts"]);
  const sealed = [...status.keys()].filter((p) => p.startsWith("reports/") || p.startsWith("src/acv/"));
  cond("0 changes under reports/** and src/acv/**", sealed.length === 0, sealed.join(", ") || "0");
  const ca = read("src/lib/aethel-v1/compute-abstraction.ts").toString();
  cond("compute-abstraction keeps 4d-scp on UnavailableAdapter (STUB_ONLY) and is unchanged", ca.includes('new UnavailableAdapter("4d-scp")') && !status.has("src/lib/aethel-v1/compute-abstraction.ts"));
  const ref = getScpEngineReference();
  const want: Record<string, string> = { cpu: "LIVE", gpu: "NOT_AVAILABLE", tpu: "NOT_AVAILABLE", "virtual-silicon": "SIMULATION_ONLY", "4d-scp": "STUB_ONLY", "physical-chip": "NOT_ESTABLISHED" };
  cond("honest substrate table: cpu LIVE and the only customer executor, 4d-scp STUB_ONLY, every timing_ms null", ref.substrates.length === 6 &&
    ref.substrates.every((s) => s.availability === want[s.id] && s.timing_ms === null && s.executed_in_this_advisory === false) &&
    ref.substrates.filter((s) => s.executes_customer_workloads).map((s) => s.id).join() === "cpu", ref.substrates.map((s) => s.id + "=" + s.availability).join(", "));
  cond("hardware_status equals aethel.exec/1 (4D-SCP STUB, needs real board, LOCKED (0 of 5))", JSON.stringify(ref.hardware_status) === JSON.stringify(EXEC_HARDWARE_STATUS) &&
    EXEC_HARDWARE_STATUS.scp4d === "STUB" && EXEC_HARDWARE_STATUS.scp4dPower === "needs real board" && EXEC_HARDWARE_STATUS.acquisitionGate === "LOCKED (0 of 5)");
});

// ---------------------------------------------------------------- hardening gate (feat/scp4d-stub-hardening)
/** Paths of every object or array reachable from v that is not frozen. */
function unfrozen(v: unknown, path = "$", seen = new Set<object>()): string[] {
  if (v === null || typeof v !== "object" || seen.has(v)) return [];
  seen.add(v);
  const out: string[] = Object.isFrozen(v) ? [] : [path];
  for (const [k, c] of Object.entries(v as Record<string, unknown>)) out.push(...unfrozen(c, path + "." + k, seen));
  return out;
}
/** True when assigning to a property of a frozen object throws TypeError (this module is strict ESM). */
function mutationThrows(target: unknown, key: string): boolean {
  try { (target as Record<string, unknown>)[key] = "mutated"; return false; } catch (e) { return e instanceof TypeError; }
}
function pushThrows(arr: unknown): boolean {
  try { (arr as unknown[]).push("mutated"); return false; } catch (e) { return e instanceof TypeError; }
}
const throwingGetter = Object.defineProperty({}, "request_id", { enumerable: true, get(): string { throw new Error("getter must not run unguarded"); } });
const throwingProxy = new Proxy({}, { ownKeys(): never { throw new Error("proxy trap"); }, getPrototypeOf(): never { throw new Error("proxy trap"); } });
const malformed: [string, unknown][] = [
  ["null", null], ["undefined", undefined], ["42", 42], ['"bad"', "bad"], ["[]", []], ["{}", {}], ["true", true], ["function", () => 1], ["symbol", Symbol("x")], ["bigint", BigInt(1)],
  ["request_id null", { request_id: null, events_per_frame: [1] }], ["request_id number", { request_id: 7, events_per_frame: [1] }], ["request_id bad pattern", { request_id: "-bad", events_per_frame: [1] }],
  ["events null", { request_id: "ok-1", events_per_frame: null }], ["events undefined", { request_id: "ok-1" }], ["events string", { request_id: "ok-1", events_per_frame: "1,2" }], ["events object", { request_id: "ok-1", events_per_frame: { 0: 1, length: 1 } }],
  ["events [NaN]", { request_id: "ok-1", events_per_frame: [Number.NaN] }], ["events [Infinity]", { request_id: "ok-1", events_per_frame: [Number.POSITIVE_INFINITY] }],
  ["events [-Infinity]", { request_id: "ok-1", events_per_frame: [Number.NEGATIVE_INFINITY] }], ["events [1.5]", { request_id: "ok-1", events_per_frame: [1.5] }],
  ["events [-1]", { request_id: "ok-1", events_per_frame: [-1] }], ["events [257]", { request_id: "ok-1", events_per_frame: [257] }], ["events []", { request_id: "ok-1", events_per_frame: [] }],
  ["events 1025 frames", { request_id: "ok-1", events_per_frame: new Array(1025).fill(1) }], ["events huge sparse length", { request_id: "ok-1", events_per_frame: new Array(4294967295) }],
  ["events non-numeric", { request_id: "ok-1", events_per_frame: [1, "2"] }], ["events sparse hole", { request_id: "ok-1", events_per_frame: [1, , 3] }], ["events null element", { request_id: "ok-1", events_per_frame: [1, null] }],
  ["extra field", { request_id: "ok-1", events_per_frame: [1], extra: true }], ["caller tenant field", { request_id: "ok-1", events_per_frame: [1], tenant: "x" }],
  ["contract_version field", { contract_version: "aethel.exec/1", request_id: "ok-1", events_per_frame: [1] }],
  ["class instance", new (class Foo { request_id = "ok-1"; events_per_frame = [1]; })()], ["throwing getter", throwingGetter], ["throwing proxy", throwingProxy],
];
const SHADOW_BOUNDARY_KEYS: [string, unknown][] = [["advisory", true], ["executed", false], ["executed_on", "software-model"], ["substrate", "4d-scp"], ["availability", "STUB_ONLY"],
  ["timing_ms", null], ["power", "needs real board"], ["acquisition_gate", "LOCKED (0 of 5)"]];
const rejectionShape = (o: unknown, extra: [string, unknown][]): boolean => {
  const r = o as Record<string, unknown>;
  return typeof o === "object" && o !== null && r.ok === false && r.status === 400 && r.code === "INVALID_SUBMISSION" && typeof r.error === "string" && r.error.length > 0 &&
    Array.isArray(r.problems) && r.problems.length > 0 && (r.problems as unknown[]).every((p) => typeof p === "string" && p.length > 0) &&
    [...SHADOW_BOUNDARY_KEYS, ...extra].every(([k, v]) => r[k] === v);
};

gate("T11", "Hardening: deep copy and deep freeze, defensive copies, non-throwing malformed-input rejections", () => {
  // deepCloneAndFreeze itself
  const src = { a: [1, { b: 2 }], c: { d: [3] }, e: null, f: "x" };
  const cl = deepCloneAndFreeze(src);
  cond("deepCloneAndFreeze clones (no aliasing), preserves content and key order, freezes every nested object and array",
    cl !== src && cl.a !== src.a && cl.c !== src.c && cl.c.d !== src.c.d && JSON.stringify(cl) === JSON.stringify(src) && unfrozen(cl).length === 0 && !Object.isFrozen(src) && !Object.isFrozen(src.a));
  cond("deepCloneAndFreeze passes primitives and null through and is idempotent on content", deepCloneAndFreeze(5) === 5 && deepCloneAndFreeze(null) === null && deepCloneAndFreeze("s") === "s" && JSON.stringify(deepCloneAndFreeze(cl)) === JSON.stringify(cl));

  // recursively frozen outputs
  const ref1 = getScpEngineReference();
  const ref2 = getScpEngineReference();
  const sample = [...SCP_SHADOW_PRESET_IDS.map((id) => ({ name: id, events: SCP_SHADOW_PRESETS[id].events_per_frame.slice() })), traces[SCP_SHADOW_PRESET_IDS.length + 2], traces[traces.length - 1]];
  const evals = sample.map((t) => evalTrace(t));
  const shadows = sample.map((t) => runScpShadowAdvisory({ request_id: rid(t.name), events_per_frame: t.events }));
  cond("SCP_ENGINE_REFERENCE: every nested object and array frozen", unfrozen(SCP_ENGINE_REFERENCE).length === 0, unfrozen(SCP_ENGINE_REFERENCE).slice(0, 3).join(", ") || "0 unfrozen");
  cond("getScpEngineReference(): every nested object and array frozen (substrates, hardware_status, historical_baseline, verified_reference)", unfrozen(ref1).length === 0, unfrozen(ref1).slice(0, 3).join(", ") || "0 unfrozen");
  cond("evaluateScpEngineReference() valid: every nested object and array frozen (shadow, frames, summary, by_code, substrates, hardware_status, evidence, historical_baseline, verified_reference)",
    evals.every((o) => o.ok) && evals.every((o) => unfrozen(o).length === 0), evals.length + " traces");
  cond("runScpShadowAdvisory() valid: every nested object and array frozen", shadows.every((o) => o.ok) && shadows.every((o) => unfrozen(o).length === 0), shadows.length + " traces");

  // strict-mode mutation attempts and independent copies
  const e0 = evals[0];
  const eb = e0.ok ? e0.body : null;
  const s0 = shadows[0];
  const sb = s0.ok ? s0.body : null;
  cond("strict-mode mutation of nested evaluation fields throws TypeError (top level, shadow.frames[0], summary.by_code, substrates[0], hardware_status, evidence, baseline, reference)",
    eb !== null && [mutationThrows(eb, "advisory"), mutationThrows(eb.shadow, "bit_mismatches"), mutationThrows(eb.shadow.frames[0], "code"), mutationThrows(eb.shadow.summary.by_code, "0"),
      mutationThrows(eb.substrates[0], "availability"), mutationThrows(eb.hardware_status, "scp4d"), mutationThrows(eb.shadow.evidence, "seal_sha256"),
      mutationThrows(eb.historical_baseline.dev, "clocks_hybrid"), mutationThrows(eb.verified_reference.heldout, "bit_mismatches"), pushThrows(eb.shadow.frames), pushThrows(eb.substrates)].every(Boolean));
  cond("strict-mode mutation of shadow, reference and constants throws TypeError", sb !== null && [mutationThrows(sb, "timing_ms"), mutationThrows(sb.frames[0], "route"), mutationThrows(sb.summary, "frames"), pushThrows(sb.frames),
    mutationThrows(ref1, "availability"), mutationThrows(ref1.substrates[0], "availability"), mutationThrows(ref1.hardware_status, "scp4dPower"), mutationThrows(SCP_ENGINE_REFERENCE.historical_baseline, "status"),
    mutationThrows(SCP_ENGINE_REFERENCE.verified_reference.heldout, "clocks_predictive"), pushThrows(SCP_ENGINE_REFERENCE.promotion_criteria), pushThrows(SCP_ENGINE_REFERENCE.lineage)].every(Boolean));
  const again = evalTrace(sample[0]);
  const againShadow = runScpShadowAdvisory({ request_id: rid(sample[0].name), events_per_frame: sample[0].events });
  cond("consecutive calls return independent defensive copies with identical bytes (reference, evaluation, shadow)",
    ref1 !== ref2 && ref1.substrates !== ref2.substrates && ref1.hardware_status !== ref2.hardware_status && JSON.stringify(ref1) === JSON.stringify(ref2) &&
    e0.ok && again.ok && e0.body !== again.body && e0.body.shadow !== again.body.shadow && e0.body.shadow.frames !== again.body.shadow.frames && e0.body.substrates !== again.body.substrates &&
    JSON.stringify(e0) === JSON.stringify(again) && s0.ok && againShadow.ok && s0.body !== againShadow.body && s0.body.frames !== againShadow.body.frames && JSON.stringify(s0) === JSON.stringify(againShadow));
  cond("returned values do not alias the static descriptor or aethel.exec/1 evidence and hardware status",
    ref1.historical_baseline !== SCP_ENGINE_REFERENCE.historical_baseline && ref1.hardware_status !== EXEC_HARDWARE_STATUS && e0.ok && e0.body.shadow.evidence !== ACV28_EVIDENCE &&
    e0.body.historical_baseline !== SCP_ENGINE_REFERENCE.historical_baseline && e0.body.hardware_status !== EXEC_HARDWARE_STATUS && JSON.stringify(ACV28_EVIDENCE) === JSON.stringify(e0.body.shadow.evidence));
  const caller = [3, 40, 2, 44];
  const callerIn = { request_id: "ok-1", events_per_frame: caller };
  evaluateScpEngineReference(callerIn);
  cond("caller input is neither frozen nor mutated", !Object.isFrozen(caller) && !Object.isFrozen(callerIn) && JSON.stringify(caller) === "[3,40,2,44]" && callerIn.events_per_frame === caller);

  // malformed input: never throws, structured frozen rejection with every boundary field
  let thrown = 0;
  const stubRes: [string, unknown][] = [];
  const shadowRes: [string, unknown][] = [];
  for (const [n, v] of malformed) {
    try { stubRes.push([n, evaluateScpEngineReference(v)]); } catch { thrown++; }
    try { shadowRes.push([n, runScpShadowAdvisory(v)]); } catch { thrown++; }
  }
  cond("evaluateScpEngineReference() and runScpShadowAdvisory() never throw on " + malformed.length + " malformed inputs (null, undefined, primitives, arrays, missing, wrong-typed, out-of-range, extra fields, throwing getter and proxy)", thrown === 0 && stubRes.length === malformed.length && shadowRes.length === malformed.length, thrown + " threw");
  const badStub = stubRes.filter(([, o]) => !rejectionShape(o, [["contract_version", SCP_ENGINE_STUB_VERSION], ["live_customer_substrate", "cpu"], ["executed_on", "software-model"]])).map(([n]) => n);
  cond("every stub rejection: ok false, status 400, INVALID_SUBMISSION, non-empty error and problems, all boundary fields incl. live_customer_substrate cpu", badStub.length === 0, badStub.join(", ") || stubRes.length + "/" + stubRes.length);
  const badShadow = shadowRes.filter(([, o]) => !rejectionShape(o, [["contract_version", SCP_SHADOW_CONTRACT_VERSION], ["customer_execution_substrate", "cpu"]])).map(([n]) => n);
  cond("every shadow rejection: ok false, status 400, INVALID_SUBMISSION, non-empty error and problems, all boundary fields incl. customer_execution_substrate cpu", badShadow.length === 0, badShadow.join(", ") || shadowRes.length + "/" + shadowRes.length);
  const loose = [...stubRes, ...shadowRes].filter(([, o]) => unfrozen(o).length > 0).map(([n]) => n);
  cond("every rejection (stub and shadow) is recursively frozen, and mutating its problems or fields throws TypeError", loose.length === 0 && stubRes.every(([, o]) => mutationThrows(o, "ok") && pushThrows((o as { problems: unknown }).problems)) &&
    shadowRes.every(([, o]) => mutationThrows(o, "code") && pushThrows((o as { problems: unknown }).problems)), loose.join(", ") || "0 unfrozen");
  const a = evaluateScpEngineReference({ request_id: "ok-1", events_per_frame: [1], extra: true });
  const b = evaluateScpEngineReference({ request_id: "ok-1", events_per_frame: [1], extra: true });
  cond("rejections are deterministic and independent copies", a !== b && !a.ok && !b.ok && a.problems !== b.problems && JSON.stringify(a) === JSON.stringify(b) && a.problems.some((p) => p.includes("extra")));
  cond("a valid submission right after malformed ones still evaluates (no shared mutable state)", (() => { const o = evaluateScpEngineReference({ request_id: "ok-1", events_per_frame: [3, 40, 2, 44] }); return o.ok && o.body.bit_mismatches === 0 && o.body.availability === "STUB_ONLY" && o.body.timing_ms === null; })());
});

let failed = 0;
for (const g of gates) {
  const pass = g.conditions.length > 0 && g.conditions.every((c) => c.pass);
  if (!pass) failed++;
  console.log((pass ? "PASS " : "FAIL ") + g.id + " " + g.title);
  for (const c of g.conditions) console.log("  " + (c.pass ? "ok   " : "FAIL ") + c.name + (c.detail ? " (" + c.detail + ")" : ""));
}
console.log(failed === 0 ? "aethel.scp-stub/1: all " + gates.length + " gates PASS" : "aethel.scp-stub/1: " + failed + " gate(s) FAIL");
process.exit(failed === 0 ? 0 : 1);
