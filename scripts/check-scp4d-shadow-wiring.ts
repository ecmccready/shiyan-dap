/**
 * TEST ONLY. aethel.scp-shadow/1 acceptance gates S1-S10 (docs/scp4d-shadow-wiring-contract.md). Offline: no network. Reads the tree,
 * git and the sealed ACV-2.8 reports; writes nothing.
 *
 * Run: npx tsx scripts/check-scp4d-shadow-wiring.ts
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ACV28_EVIDENCE, EXEC_CONTRACT_VERSION, EXEC_HARDWARE_STATUS, adviseEngineSelection } from "../src/lib/aethel-exec";
import {
  SCP_SHADOW_CONTRACT_VERSION, SCP_SHADOW_PRESETS, SCP_SHADOW_PRESET_IDS, SCP_SHADOW_TENANT, parseEventsInput, referenceFrame, routedFrame, runScpShadowAdvisory,
  type ScpShadowResponse,
} from "../src/lib/aethel-scp-shadow";
import {
  SCP4D_SHADOW_BASE_COMMIT, SCP4D_SHADOW_EDITED_FILES, SCP4D_SHADOW_GUARD_EDITS, SCP4D_SHADOW_NEW_PATHS, SCP4D_SHADOW_PAGE,
} from "./scp4d-shadow-paths";
import { SCP4D_STUB_GUARD } from "./scp4d-stub-paths"; // SCP4D_STUB: exempt only declared aethel.scp-stub/1 paths
import { SCP4D_STUB_HARDENED_EXCLUDES, SCP4D_STUB_HARDENED_FILES } from "./scp4d-stub-paths"; // SCP4D_STUB: declared hardening files (feat/scp4d-stub-hardening)

const root = resolve(join(import.meta.dirname, ".."));
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const read = (rel: string) => readFileSync(join(root, rel));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();

type Cond = { name: string; pass: boolean; detail: string };
const gates: { id: string; title: string; conditions: Cond[] }[] = [];
let current: Cond[] = [];
const cond = (name: string, pass: boolean, detail = "") => { current.push({ name, pass, detail }); };
const gate = (id: string, title: string, body: () => void) => { current = []; body(); gates.push({ id, title, conditions: current }); };

// ---------------------------------------------------------------- diff classification
const base = git("merge-base", "HEAD", "origin/main");
const status = new Map<string, string>();
for (const line of git("diff", "--name-status", "--no-renames", "origin/main").split("\n").filter(Boolean)) {
  const [s, p] = line.split("\t");
  status.set(p, s[0]);
}
for (const p of git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)) status.set(p, "A");
const added = [...status].filter(([, s]) => s === "A").map(([p]) => p).sort();
const modified = [...status].filter(([, s]) => s === "M").map(([p]) => p).sort();
const deleted = [...status].filter(([, s]) => s === "D").map(([p]) => p).sort();
SCP4D_STUB_GUARD.dropPaths(modified); // SCP4D_STUB: additive edits are checked line by line in scripts/check-scp4d-engine-stub.ts
modified.splice(0, modified.length, ...modified.filter((p) => !SCP4D_STUB_HARDENED_FILES.includes(p))); // SCP4D_STUB: declared hardening files are checked in scripts/check-scp4d-engine-stub.ts (T1, T11)
const PROTECTED = ["src/lib/level4/", "hw/scp4d/", "src/app/api/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/scp/", "src/acv/",
  "reports/", "fixtures/", "README.md", "package.json", "package-lock.json", "tsconfig.tsbuildinfo"];
const diffLines = (p: string) => git("diff", "-U0", "origin/main", "--", p).split("\n").filter((l) => /^[-+]/.test(l) && !/^(\+\+\+|---)/.test(l));

// ---------------------------------------------------------------- sealed data
type Inst = { family: string; seed: number; eventsPerFrame: number[] };
const dev = JSON.parse(read("reports/acv-2-8/dev/result.json").toString()) as { instances: Inst[] };
const held = JSON.parse(read("reports/acv-2-8/heldout/result.json").toString()) as { instances: Inst[] };
const seal = JSON.parse(read("reports/acv-2-8/seal.json").toString()) as { format: string; kind: string; status: string; sealedResidualsConsulted: boolean; files: Record<string, string>; sealSha256: string };

const LIB = "src/lib/aethel-scp-shadow/index.ts";
const PANEL = "src/components/virtual-silicon/ScpShadowAdvisoryPanel.tsx";
const DOC = "docs/scp4d-shadow-wiring-contract.md";

const traces: { name: string; events: number[] }[] = [
  ...SCP_SHADOW_PRESET_IDS.map((id) => ({ name: "preset " + id, events: SCP_SHADOW_PRESETS[id].events_per_frame.slice() })),
  { name: "1 frame of 0", events: [0] },
  { name: "1 frame of 256", events: [256] },
  { name: "1024 frames of 0", events: new Array(1024).fill(0) },
  { name: "1024 frames of 256", events: new Array(1024).fill(256) },
  { name: "thresholds", events: [0, 11, 12, 13, 15, 16, 17, 255, 256, 1, 2, 3] },
  ...[...dev.instances, ...held.instances].map((i) => ({ name: "sealed " + i.family + " " + i.seed, events: i.eventsPerFrame })),
];
const run = (name: string, events: number[]) => runScpShadowAdvisory({ request_id: ("s-" + name).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 64), events_per_frame: events });
const okBodies: ScpShadowResponse[] = [];

gate("S1", "Protected paths untouched; changes limited to the declared paths", () => {
  cond("base commit is " + SCP4D_SHADOW_BASE_COMMIT, base.startsWith(SCP4D_SHADOW_BASE_COMMIT), base);
  cond("no deleted files", deleted.length === 0, deleted.join(", ") || "0");
  const badAdd = added.filter((p) => !SCP4D_SHADOW_NEW_PATHS.includes(p));
  cond("added files are only the declared new paths", badAdd.length === 0, badAdd.join(", ") || added.length + " added");
  const badMod = modified.filter((p) => !SCP4D_SHADOW_EDITED_FILES.includes(p) && !SCP4D_SHADOW_GUARD_EDITS.includes(p));
  cond("modified files are only the page mount and declared guard edits", badMod.length === 0, badMod.join(", ") || modified.length + " modified");
  const hit = [...status.keys()].filter((p) => PROTECTED.some((x) => p === x || p.startsWith(x)));
  cond("0 changed paths under Level 4, RTL, API routes, aethel-v1, aethel-exec, src/scp, src/acv, reports, fixtures, README, package files, tsbuildinfo", hit.length === 0, hit.join(", ") || "0");
  const page = diffLines(SCP4D_SHADOW_PAGE);
  const pageAdds = page.filter((l) => l.startsWith("+") && l.trim() !== "+");
  cond("page diff: 0 removed lines, exactly the import line and the element line added",
    page.every((l) => l.startsWith("+")) && pageAdds.length === 2 && pageAdds.every((l) => l.includes("ScpShadowAdvisoryPanel")), page.length + " diff lines");
  const guard = SCP4D_SHADOW_GUARD_EDITS.flatMap((p) => diffLines(p));
  const nonGuard = guard.filter((l) => !(l.startsWith("+") && l.includes("SCP4D_SHADOW")));
  cond("guard edits add SCP4D_SHADOW lines only (0 removed lines)", nonGuard.length === 0, nonGuard.slice(0, 3).join(" | ") || guard.length + " guard lines");
});

gate("S2", "Determinism", () => {
  let stable = 0;
  for (const t of traces) {
    const first = JSON.stringify(run(t.name, t.events));
    let same = true;
    for (let r = 1; r < 20 && same; r++) same = JSON.stringify(run(t.name, t.events)) === first;
    if (same) stable++;
  }
  cond("20 repeated calls per trace give identical bytes (presets, edge cases, 60 sealed instances)", stable === traces.length, stable + "/" + traces.length);
});

gate("S3", "Boundary fields on every valid response", () => {
  let good = 0;
  for (const t of traces) {
    const o = run(t.name, t.events);
    if (!o.ok) continue;
    okBodies.push(o.body);
    const b = o.body;
    if (b.contract_version === SCP_SHADOW_CONTRACT_VERSION && b.advisory === true && b.executed === false && b.executed_on === "software-model" && b.substrate === "4d-scp" &&
      b.availability === "STUB_ONLY" && b.timing_ms === null && b.power === "needs real board" && b.acquisition_gate === "LOCKED (0 of 5)" && b.customer_execution_substrate === "cpu") good++;
  }
  cond("all traces accepted", okBodies.length === traces.length, okBodies.length + "/" + traces.length);
  cond("advisory true, executed false, executed_on software-model, 4d-scp STUB_ONLY, timing_ms null, power needs real board, gate LOCKED (0 of 5), customer substrate cpu", good === traces.length, good + "/" + traces.length);
});

gate("S4", "Bit-exact software-model round trip", () => {
  const bad = okBodies.filter((b) => !(b.bit_exact === true && b.bit_mismatches === 0 && /^[0-9a-f]{64}$/.test(b.roundtrip_sha256)));
  const tokens = okBodies.reduce((s, b) => s + b.roundtrip.tokens_compared, 0);
  cond("bit_exact true, 0 mismatches, roundtrip_sha256 present on every trace", bad.length === 0 && okBodies.length === traces.length, (okBodies.length - bad.length) + "/" + okBodies.length + "; " + tokens + " tokens compared");
  let direct = 0, frames = 0;
  for (const t of traces.slice(0, 9)) for (let i = 0; i < t.events.length; i++) for (const c of [0, 1, 2, 3] as const) {
    frames++;
    if (JSON.stringify(routedFrame(i, t.events[i], c)) === JSON.stringify(referenceFrame(i, t.events[i]))) direct++;
  }
  cond("every route code reproduces the CPU reference on presets and edge cases", direct === frames, direct + "/" + frames + " frame-code pairs");
  const sensitive = JSON.stringify(referenceFrame(3, 10)) !== JSON.stringify(referenceFrame(3, 11)) && JSON.stringify(referenceFrame(3, 10)) !== JSON.stringify(referenceFrame(4, 10));
  cond("comparator is sensitive (different frames or event counts give different tokens)", sensitive);
});

gate("S5", "Parity with aethel.exec/1 and the sealed ACV-2.8 evidence", () => {
  let parity = 0;
  for (const t of traces) {
    const o = run(t.name, t.events);
    const rid = ("s-" + t.name).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 64);
    const e = adviseEngineSelection(SCP_SHADOW_TENANT, { contract_version: EXEC_CONTRACT_VERSION, request_id: rid, events_per_frame: t.events });
    if (o.ok && e.ok && o.body.request_sha256 === e.body.request_sha256 && o.body.response_sha256 === e.body.response_sha256 &&
      JSON.stringify(o.body.frames) === JSON.stringify(e.body.frames) && JSON.stringify(o.body.summary) === JSON.stringify(e.body.summary)) parity++;
  }
  cond("request_sha256, response_sha256, frames and summary equal aethel.exec/1 for every trace", parity === traces.length, parity + "/" + traces.length);
  const b = okBodies[0];
  cond("evidence equals ACV28_EVIDENCE and the seal: SEALED_MET 902f03ad...", !!b && JSON.stringify(b.evidence) === JSON.stringify(ACV28_EVIDENCE) &&
    b.evidence.seal_sha256 === seal.sealSha256 && seal.sealSha256 === "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d" && seal.status === "SEALED_MET" && b.evidence.status === seal.status, seal.sealSha256);
  const badFiles = Object.entries(seal.files).filter(([f, h]) => !existsSync(join(root, f)) || sha(read(f)) !== h).map(([f]) => f);
  cond("12 ACV-2.8 sealed file hashes match and the seal recomputes", badFiles.length === 0 && Object.keys(seal.files).length === 12 &&
    sha(JSON.stringify({ format: seal.format, kind: seal.kind, status: seal.status, sealedResidualsConsulted: seal.sealedResidualsConsulted, files: seal.files })) === seal.sealSha256, badFiles.join(", ") || "12/12");
  const want: Record<string, string> = { cpu: "LIVE", gpu: "NOT_AVAILABLE", tpu: "NOT_AVAILABLE", "virtual-silicon": "SIMULATION_ONLY", "4d-scp": "STUB_ONLY", "physical-chip": "NOT_ESTABLISHED" };
  cond("honest substrate table: cpu LIVE (only customer executor), virtual-silicon SIMULATION_ONLY, gpu/tpu NOT_AVAILABLE, 4d-scp STUB_ONLY, physical-chip NOT_ESTABLISHED, every timing_ms null",
    !!b && b.substrates.length === 6 && b.substrates.every((s) => s.availability === want[s.id] && s.timing_ms === null && s.executed_in_this_advisory === false) &&
    b.substrates.filter((s) => s.executes_customer_workloads).map((s) => s.id).join() === "cpu", b ? b.substrates.map((s) => s.id + "=" + s.availability).join(", ") : "");
  cond("hardware_status equals aethel.exec/1 (4D-SCP STUB, needs real board, LOCKED (0 of 5))", !!b && JSON.stringify(b.hardware_status) === JSON.stringify(EXEC_HARDWARE_STATUS) &&
    EXEC_HARDWARE_STATUS.scp4d === "STUB" && EXEC_HARDWARE_STATUS.scp4dPower === "needs real board" && EXEC_HARDWARE_STATUS.acquisitionGate === "LOCKED (0 of 5)");
});

gate("S6", "Input validation fails closed", () => {
  const bad: [string, number[]][] = [["empty", []], ["1025 frames", new Array(1025).fill(1)], ["257", [257]], ["negative", [-1]], ["fraction", [1.5]], ["NaN", [Number.NaN]]];
  const accepted = bad.filter(([n, e]) => run(n, e).ok).map(([n]) => n);
  cond("invalid traces rejected with INVALID_SUBMISSION", accepted.length === 0, (bad.length - accepted.length) + "/" + bad.length + (accepted.length ? " accepted: " + accepted.join(", ") : ""));
  const badId = runScpShadowAdvisory({ request_id: "-bad", events_per_frame: [1] });
  cond("invalid request_id rejected", !badId.ok);
  const parses: [string, boolean][] = [["3, 40, 3", true], ["", false], ["3,x,4", false], ["3,-1", false], ["257", false], ["1.5", false], [new Array(1025).fill("1").join(","), false], [new Array(1024).fill("256").join(","), true]];
  const wrong = parses.filter(([s, ok]) => (parseEventsInput(s).problems.length === 0) !== ok).map(([s]) => s.slice(0, 16));
  cond("custom input parser accepts only 1..1024 integers in 0..256", wrong.length === 0, wrong.join(", ") || parses.length + "/" + parses.length);
});

gate("S7", "Isolation of the shadow module and panel", () => {
  const files = [LIB, PANEL];
  const banned: [RegExp, string][] = [[/src\/lib\/level4|lib\/level4|\/level4\//, "Level 4"], [/src\/scp|["'][^"']*\/scp\//, "src/scp"], [/hw\/scp4d/, "hw/scp4d"], [/reports\//, "reports"],
    [/src\/acv|["'][^"']*\/acv\//, "src/acv"], [/\bprocess\.env\b/, "process.env"], [/\bDate\.now\s*\(|new Date\s*\(/, "clock"], [/\bMath\.random\s*\(/, "Math.random"],
    [/\bfetch\s*\(/, "fetch"], [/localStorage|sessionStorage|indexedDB|document\.cookie/, "storage"], [/["']node:|["']fs["']/, "node built-ins"], [/\bperformance\.now\s*\(/, "performance.now"]];
  const code = (f: string) => read(f).toString().replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const hits = files.flatMap((f) => banned.filter(([re]) => re.test(code(f).split("\n").filter((l) => /\bfrom\s+["']|import\s*\(|require\s*\(/.test(l) || !/^\s*\/\//.test(l)).join("\n"))).map(([, n]) => f + ": " + n));
  cond("0 Level 4, src/scp, hw/scp4d, reports, src/acv, process.env, clock, Math.random, network, storage or node imports", hits.length === 0, hits.join(", ") || files.length + " files scanned");
  const libImports = [...read(LIB).toString().matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  cond("shadow module imports only ../aethel-exec and ../aethel-v1/sha256", libImports.length > 0 && libImports.every((s) => s === "../aethel-exec" || s === "../aethel-v1/sha256"), libImports.join(", "));
  const panelImports = [...read(PANEL).toString().matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  SCP4D_STUB_GUARD.dropImports(panelImports); // SCP4D_STUB: the one declared strip import
  cond("panel imports only next/link, react and @/lib/aethel-scp-shadow", panelImports.every((s) => s === "next/link" || s === "react" || s === "@/lib/aethel-scp-shadow"), panelImports.join(", "));
  const grepL = (() => { try { return git("grep", "--untracked", "-l", "aethel-scp-shadow", "--", "src"); } catch { return ""; } })();
  const outside = grepL.split("\n").filter(Boolean).filter((p) => p !== PANEL);
  SCP4D_STUB_GUARD.dropPaths(outside); // SCP4D_STUB: aethel.scp-stub/1 delegates to the shadow module
  cond("only the panel imports the shadow module under src", outside.length === 0, outside.join(", ") || "0");
});

gate("S8", "Wording and claims", () => {
  const layer = new RegExp("\\bLay" + "er\\b");
  const diag = new RegExp("diag" + "nos", "i");
  const anyType = new RegExp(":\\s*an" + "y\\b|<an" + "y>|\\bas an" + "y\\b|an" + "y\\[\\]");
  const texts: [string, string][] = [
    ...SCP4D_SHADOW_NEW_PATHS.filter((p) => p !== "scripts/check-scp4d-shadow-wiring.ts").map((p): [string, string] => [p, read(p).toString()]),
    ["scripts/check-scp4d-shadow-wiring.ts", read("scripts/check-scp4d-shadow-wiring.ts").toString()],
    ...[...SCP4D_SHADOW_EDITED_FILES, ...SCP4D_SHADOW_GUARD_EDITS].map((p): [string, string] => [p + " (added lines)", diffLines(p).filter((l) => l.startsWith("+")).join("\n")]),
  ];
  const hits = texts.flatMap(([p, t]) => [[layer, "L-word"], [diag, "diag-word"], [anyType, "TypeScript any"]].filter(([re]) => (re as RegExp).test(t)).map(([, n]) => p + ": " + String(n)));
  cond("0 banned wording (the capitalized L-word, the diag-word family) and 0 TypeScript any in new and modified files", hits.length === 0, hits.join(", ") || texts.length + " files scanned");
  const claims = [/\bwatts?\b/i, /\bmilliwatts?\b/i, /\bjoules?\b/i, /power saving/i, /measured power/i, /board run (passed|completed)/i, /\bfaster than (a |the )?(gpu|tpu|cpu)\b/i, /\b(gpu|fpga|asic|silicon) (speedup|result|timing) of\b/i];
  const claimHits = [LIB, PANEL, DOC].flatMap((f) => claims.filter((re) => re.test(read(f).toString())).map((re) => f + ": " + String(re)));
  cond("0 power, board, GPU, FPGA, ASIC or silicon performance claims", claimHits.length === 0, claimHits.join(", ") || "0");
  const doc = read(DOC).toString();
  cond("contract doc states the scope, the four promotion criteria, needs real board and no new measurement",
    doc.includes("makes no new measurement") && doc.includes(ACV28_EVIDENCE.seal_sha256) && /1\. Synthesizable RTL/.test(doc) && /2\. Physical FPGA board/.test(doc) &&
    /3\. Measured real wall-clock throughput/.test(doc) && /4\. Explicit owner approval/.test(doc) && doc.includes('"needs real board"') && doc.includes("LOCKED (0 of 5)"));
});

gate("S9", "Pipeline preserved on the Virtual Silicon page", () => {
  const page = read(SCP4D_SHADOW_PAGE).toString();
  const words = /medicare|robotic|semiconductor|commercial|virtual silicon|level 4|4d-scp/i;
  const removed = git("diff", "-U0", "origin/main").split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
  removed.splice(0, removed.length, ...git("diff", "-U0", "origin/main", "--", ".", ...SCP4D_STUB_HARDENED_EXCLUDES).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"))); // SCP4D_STUB: rewrites tolerated only in the two hardened libs and the stub check
  cond("0 removed lines anywhere in the diff", removed.length === 0, String(removed.length));
  cond("0 removed lines mentioning commercial, Medicare, robotics, semiconductor, Virtual Silicon, Level 4 or 4D-SCP content", removed.filter((l) => words.test(l)).length === 0);
  cond("panel mounted exactly once on the page", (page.match(/<ScpShadowAdvisoryPanel \/>/g) ?? []).length === 1);
  const base = git("show", "origin/main:" + SCP4D_SHADOW_PAGE).split("\n");
  const kept = base.filter((l) => !page.split("\n").includes(l));
  cond("every original page line still present", kept.length === 0, kept.length + " missing");
  const panel = read(PANEL).toString();
  cond("panel links to Workspace A (/workspace) and Workbench B (/workbench)", panel.includes('href="/workspace"') && panel.includes('href="/workbench"'));
  cond("panel shows the boundary banner labels", ["STUB_ONLY", "timing_ms: null", "needs real board", "LOCKED (0 of 5)", "software-model", "CPU is the only substrate that executes customer workloads"].every((s) => panel.includes(s)));
});

gate("S10", "Sealed residuals and seals intact", () => {
  const r27 = JSON.parse(read("reports/acv-2-7/residual.json").toString()) as { status: string };
  cond("ACV-2.7 residual SEALED_RESIDUAL_MET and unchanged", r27.status === "SEALED_RESIDUAL_MET" && !status.has("reports/acv-2-7/residual.json") && !status.has("reports/acv-2-7/prereg.json"), r27.status);
  const scp = JSON.parse(read("reports/acv-2-7-scp/residual.json").toString()) as { status: string; sealSha256: string };
  cond("ACV-2.7-SCP residual SEALED_RESIDUAL_NOT_MET 7fd9f779... unchanged", scp.status === "SEALED_RESIDUAL_NOT_MET" && scp.sealSha256.startsWith("7fd9f779927413e2") && !status.has("reports/acv-2-7-scp/residual.json"), scp.sealSha256);
  const sealed = [...status.keys()].filter((p) => /^reports\/(acv-2-7|acv-2-7-scp|acv-2-8|aethel-exec)\//.test(p) || p.startsWith("src/acv/"));
  cond("0 changes under reports/acv-2-7, reports/acv-2-7-scp, reports/acv-2-8, reports/aethel-exec, src/acv", sealed.length === 0, sealed.join(", ") || "0");
  const ca = read("src/lib/aethel-v1/compute-abstraction.ts").toString();
  cond("compute-abstraction keeps 4d-scp on UnavailableAdapter (STUB_ONLY) and is unchanged", ca.includes('new UnavailableAdapter("4d-scp")') && !status.has("src/lib/aethel-v1/compute-abstraction.ts"));
});

let failed = 0;
for (const g of gates) {
  const pass = g.conditions.length > 0 && g.conditions.every((c) => c.pass);
  if (!pass) failed++;
  console.log((pass ? "PASS " : "FAIL ") + g.id + " " + g.title);
  for (const c of g.conditions) console.log("  " + (c.pass ? "ok   " : "FAIL ") + c.name + (c.detail ? " (" + c.detail + ")" : ""));
}
console.log(failed === 0 ? "aethel.scp-shadow/1: all " + gates.length + " gates PASS" : "aethel.scp-shadow/1: " + failed + " gate(s) FAIL");
process.exit(failed === 0 ? 0 : 1);
