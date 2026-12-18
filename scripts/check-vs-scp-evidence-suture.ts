/**
 * Offline determinism and boundary check for aethel.vs-scp-evidence/1 (Virtual Silicon + 4D-SCP evidence-only suture;
 * docs/virtual-silicon-4d-scp-evidence-suture-design.md, Gate 3). No server, no database, no network, no migration.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-vs-scp-evidence-suture.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VirtualSiliconEvidenceEntry } from "../src/components/capability/VirtualSiliconEvidenceEntry";
import { canonicalJson, sha256Hex } from "../src/lib/aethel-v1/sha256";
import { SCP_SHADOW_PRESETS, SCP_SHADOW_PRESET_IDS, runScpShadowAdvisory } from "../src/lib/aethel-scp-shadow";
import {
  VS_SCP_EVIDENCE_CONTRACT_VERSION,
  VS_SCP_EVIDENCE_DEFAULT_INPUT,
  VS_SCP_EVIDENCE_LABELS,
  VS_SCP_EVIDENCE_VS_LINES,
  composeVsScpEvidence,
  recomputeVsScpEvidenceSha256,
  type VsScpEvidenceOutcome,
} from "../src/lib/vs-scp-evidence";

const root = resolve(__dirname, "..");
const BASE = process.env.VS_SCP_EVIDENCE_BASE ?? "a815f63c";
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const results: { id: string; name: string; pass: boolean; detail: string }[] = [];
function check(id: string, name: string, pass: boolean, detail = "") {
  results.push({ id, name, pass, detail });
}

const LABELS = [
  "Virtual Silicon SIMULATION_ONLY",
  "4D-SCP STUB_ONLY",
  "energy: not measured — needs real board",
  "evidence-only — not live customer execution",
] as const;

const MODULE = "src/lib/vs-scp-evidence/index.ts";
const CARD = "src/components/proof/VsScpEvidenceCard.tsx";
const SELF = "scripts/check-vs-scp-evidence-suture.ts";
const ROOT_LAYOUT = "src/app/layout.tsx";
const NEW_FILES = [MODULE, CARD, SELF];
const EDITED_FILES = [ROOT_LAYOUT, "scripts/uiux-pr2-scope-allowlist.json", "scripts/scp4d-stub-paths.ts"];

function labelsOf(o: VsScpEvidenceOutcome): readonly string[] {
  return o.ok ? o.bundle.labels : o.labels;
}
function hasAllLabels(o: VsScpEvidenceOutcome): boolean {
  const l = labelsOf(o);
  return LABELS.every((x) => l.includes(x));
}
function unfrozen(v: unknown, path = "$"): string[] {
  if (v === null || typeof v !== "object") return [];
  const out: string[] = [];
  if (!Object.isFrozen(v)) out.push(path);
  for (const [k, item] of Object.entries(v as Record<string, unknown>)) out.push(...unfrozen(item, path + "." + k));
  return out;
}
/** Paragraphs of VirtualSiliconEvidenceEntry as rendered (server render), link labels such as "V1.0 record" removed. */
function renderedEntryParagraphs(): string[] {
  const html = renderToStaticMarkup(createElement(VirtualSiliconEvidenceEntry));
  const decode = (t: string) => t.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#x2F;/g, "/").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  return [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) =>
    decode(m[1].replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, "").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim(),
  );
}
function walk(dir: string): string[] {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap((n) => {
    const rel = dir + "/" + n;
    return statSync(join(root, rel)).isDirectory() ? walk(rel) : /\.(tsx?|mjs|js)$/.test(n) ? [rel] : [];
  });
}

// D — determinism
const inputs: unknown[] = [
  VS_SCP_EVIDENCE_DEFAULT_INPUT,
  ...SCP_SHADOW_PRESET_IDS.map((p) => ({ request_id: "suture-" + p, preset: p })),
  { request_id: "suture-custom", events_per_frame: [3, 40, 3, 40, 2, 2, 2, 96, 2, 2] },
  { request_id: "suture-edge-1", events_per_frame: [0] },
  { request_id: "suture-edge-256", events_per_frame: [256, 256] },
  { request_id: "suture-subset", preset: "bursty", virtual_silicon_lines: ["v1.3", "v1.1"] },
];
{
  let stable = 0;
  let hashed = 0;
  for (const input of inputs) {
    const first = JSON.stringify(composeVsScpEvidence(input));
    let same = true;
    for (let i = 1; i < 20 && same; i++) same = JSON.stringify(composeVsScpEvidence(structuredClone(input))) === first;
    if (same) stable++;
    const o = composeVsScpEvidence(input);
    if (o.ok && o.bundle.bundle_sha256 === recomputeVsScpEvidenceSha256(o.bundle)) hashed++;
  }
  check("D1", "20 repeated calls per input give byte-identical bundles", stable === inputs.length, stable + "/" + inputs.length);
  check("D2", "bundle_sha256 recomputes from the canonical JSON of the bundle without that field", hashed === inputs.length, hashed + "/" + inputs.length);
  const tmp = mkdtempSync(join(tmpdir(), "vs-scp-evidence-"));
  const runner = join(tmp, "run.ts");
  writeFileSync(runner, "import { composeVsScpEvidence } from " + JSON.stringify(join(root, MODULE)) + ";\nprocess.stdout.write(JSON.stringify(composeVsScpEvidence(" + JSON.stringify(VS_SCP_EVIDENCE_DEFAULT_INPUT) + ")))\n");
  const runs = [0, 1, 2].map(() => execFileSync("npx", ["--yes", "tsx@4", "--tsconfig", join(root, "tsconfig.json"), runner], { cwd: root, encoding: "utf8" }));
  rmSync(tmp, { recursive: true, force: true });
  const inProcess = JSON.stringify(composeVsScpEvidence(VS_SCP_EVIDENCE_DEFAULT_INPUT));
  check("D3", "separate process runs give the same bytes as this process", runs.every((r) => r === inProcess), runs[0].length + " bytes");
  const o = composeVsScpEvidence(VS_SCP_EVIDENCE_DEFAULT_INPUT);
  check("D4", "default bundle contract_version is aethel.vs-scp-evidence/1", o.ok && o.bundle.contract_version === VS_SCP_EVIDENCE_CONTRACT_VERSION);
  const a = composeVsScpEvidence({ request_id: "x", preset: "alternating" });
  const b = composeVsScpEvidence({ preset: "alternating", request_id: "x" });
  check("D5", "key order of the input does not change the bundle", JSON.stringify(a) === JSON.stringify(b));
  const sub = composeVsScpEvidence({ request_id: "suture-subset", preset: "bursty", virtual_silicon_lines: ["v1.3", "v1.1"] });
  check("D6", "a cited subset keeps the published order of the Virtual Silicon lines", sub.ok && JSON.stringify(sub.bundle.virtual_silicon.lines.map((l) => l.id)) === JSON.stringify(["v1.1", "v1.3"]));
  void canonicalJson; void sha256Hex;
}

// V — verbatim Virtual Silicon citation
{
  const paras = renderedEntryParagraphs();
  const joined = paras.join(" ");
  const o = composeVsScpEvidence(VS_SCP_EVIDENCE_DEFAULT_INPUT);
  const lines = o.ok ? o.bundle.virtual_silicon.lines : [];
  check("V1", "the bundle cites all 8 published Virtual Silicon lines (V1.0 through V1.4, amendments included)",
    lines.length === 8 && JSON.stringify(lines.map((l) => l.id)) === JSON.stringify(["v1.0", "v1.1", "v1.1a", "v1.2", "v1.2a", "v1.3", "v1.3a", "v1.4"]));
  const missing: string[] = [];
  const groups: Record<string, number> = { "v1.0": 3, "v1.1": 1, "v1.1a": 1, "v1.2": 1, "v1.2a": 1, "v1.3": 1, "v1.3a": 1, "v1.4": 1 };
  let cursor = 0;
  for (const line of VS_SCP_EVIDENCE_VS_LINES) {
    if (!existsSync(join(root, line.source))) missing.push(line.id + " source missing");
    const n = groups[line.id] ?? 1;
    const rendered = paras.slice(cursor, cursor + n).join(" ");
    cursor += n;
    if (rendered !== line.text) missing.push(line.id + " differs from rendered entry text");
    if (!line.text.includes("verdict " + line.verdict)) missing.push(line.id + " verdict text");
    if (line.original_verdict && !line.text.includes("stays " + line.original_verdict)) missing.push(line.id + " original verdict");
  }
  void joined;
  check("V2", "every cited line equals the rendered VirtualSiliconEvidenceEntry text verbatim (sealed verdicts unchanged, NOT MET kept)", missing.length === 0, missing.join(" | ") || "8/8 lines");
  const notMet = lines.filter((l) => l.verdict === "NOT MET").map((l) => l.id);
  check("V3", "NOT MET verdicts are cited as sealed (V1.1, V1.2, V1.3)", JSON.stringify(notMet) === JSON.stringify(["v1.1", "v1.2", "v1.3"]), notMet.join(", "));
  const fixtureMiss: string[] = [];
  for (const line of VS_SCP_EVIDENCE_VS_LINES) {
    const fx = JSON.parse(read(line.source)) as Record<string, unknown>;
    const text = JSON.stringify(fx);
    if (!text.includes('"' + line.verdict + '"')) fixtureMiss.push(line.id);
  }
  check("V4", "each cited verdict appears in its sealed fixture record", fixtureMiss.length === 0, fixtureMiss.join(", ") || "8/8");
}

// S — shadow passthrough
{
  const bad: string[] = [];
  for (const p of SCP_SHADOW_PRESET_IDS) {
    const rid = "suture-" + p;
    const o = composeVsScpEvidence({ request_id: rid, preset: p });
    const s = runScpShadowAdvisory({ request_id: rid, events_per_frame: SCP_SHADOW_PRESETS[p].events_per_frame.slice() });
    if (!o.ok || !s.ok) { bad.push(p + " rejected"); continue; }
    const b = o.bundle.scp_shadow;
    const e = s.body;
    const same = b.request_sha256 === e.request_sha256 && b.response_sha256 === e.response_sha256 && b.roundtrip_sha256 === e.roundtrip_sha256 &&
      b.shadow_sha256 === e.shadow_sha256 && b.bit_exact === true && e.bit_exact === true && b.bit_mismatches === 0 && e.bit_mismatches === 0 &&
      b.availability === "STUB_ONLY" && b.timing_ms === null && b.executed === false && b.advisory === true && b.power === e.power &&
      b.acquisition_gate === "LOCKED (0 of 5)" && b.customer_execution_substrate === "cpu" &&
      JSON.stringify(b.route_codes.map((f) => f.code)) === JSON.stringify(e.frames.map((f) => f.code));
    if (!same) bad.push(p);
  }
  check("S1", "shadow fields equal runScpShadowAdvisory output for the same trace (bit_exact true, bit_mismatches 0, STUB_ONLY, timing_ms null)", bad.length === 0, bad.join(", ") || SCP_SHADOW_PRESET_IDS.length + "/" + SCP_SHADOW_PRESET_IDS.length);
}

// L — labels
{
  check("L1", "the exported label list is exactly the four mandatory labels", JSON.stringify(VS_SCP_EVIDENCE_LABELS) === JSON.stringify(LABELS));
  const all = inputs.map((i) => composeVsScpEvidence(i));
  check("L2", "every bundle carries all four mandatory labels", all.every((o) => o.ok && hasAllLabels(o)));
  const card = read(CARD);
  check("L3", "the card renders the bundle labels (which are the four mandatory labels) and the rejection labels", card.includes("outcome.bundle.labels.map") && card.includes("outcome.labels.map"));
  check("L4", "the card links back to Workspace A and Workbench B and carries data-vs-scp-evidence", card.includes('href="/workspace"') && card.includes('href="/workbench"') && card.includes("data-vs-scp-evidence"));
}

// F — fail closed
{
  const badInputs: unknown[] = [
    null, undefined, 1, "alternating", true, [], [1, 2],
    {}, { request_id: "x" }, { preset: "alternating" }, { request_id: 5, preset: "alternating" },
    { request_id: "x", preset: "alternating", extra: 1 },
    { request_id: "x", preset: "unknown" },
    { request_id: "x", preset: "alternating", events_per_frame: [1] },
    { request_id: "x", events_per_frame: "1,2" },
    { request_id: "x", events_per_frame: [] },
    { request_id: "x", events_per_frame: [257] },
    { request_id: "x", events_per_frame: [-1] },
    { request_id: "x", events_per_frame: [1.5] },
    { request_id: "x", events_per_frame: ["3"] },
    { request_id: "x", events_per_frame: new Array(1025).fill(1) },
    { request_id: "x", preset: "alternating", virtual_silicon_lines: [] },
    { request_id: "x", preset: "alternating", virtual_silicon_lines: ["v9.9"] },
    { request_id: "x", preset: "alternating", virtual_silicon_lines: ["v1.0", "v1.0"] },
    { request_id: "x", preset: "alternating", virtual_silicon_lines: "v1.0" },
    Object.create({ request_id: "x", preset: "alternating" }) as unknown,
    { get request_id(): string { throw new Error("boom"); }, preset: "alternating" },
  ];
  let rejected = 0;
  let threw = 0;
  const problems: string[] = [];
  for (const [i, input] of badInputs.entries()) {
    let o: VsScpEvidenceOutcome | null = null;
    try { o = composeVsScpEvidence(input); } catch { threw++; }
    if (o && !o.ok && o.code === "INVALID_SUBMISSION" && hasAllLabels(o) && unfrozen(o).length === 0 && !("bundle" in o)) rejected++;
    else problems.push(String(i));
  }
  check("F1", "null, primitives, arrays, unknown fields and malformed traces return a frozen rejection with all labels and never throw",
    rejected === badInputs.length && threw === 0, rejected + "/" + badInputs.length + " rejected, " + threw + " thrown" + (problems.length ? " (bad: " + problems.join(",") + ")" : ""));
  const ok = composeVsScpEvidence(VS_SCP_EVIDENCE_DEFAULT_INPUT);
  check("F2", "the bundle is deeply frozen", ok.ok && unfrozen(ok).length === 0, ok.ok ? unfrozen(ok).join(", ") : "rejected");
  let mutationThrew = false;
  try { if (ok.ok) (ok.bundle.labels as string[]).push("x"); } catch { mutationThrew = true; }
  check("F3", "strict-mode mutation of the bundle throws TypeError", mutationThrew);
  const after = composeVsScpEvidence(VS_SCP_EVIDENCE_DEFAULT_INPUT);
  check("F4", "a valid call after malformed ones still gives the same bundle", JSON.stringify(after) === JSON.stringify(ok));
}

// I — isolation
{
  const mod = read(MODULE);
  const imports = [...mod.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  check("I1", "module imports only ../aethel-scp-shadow and ../aethel-v1/sha256", imports.length === 2 && imports.every((s) => s === "../aethel-scp-shadow" || s === "../aethel-v1/sha256"), imports.join(", "));
  const card = read(CARD);
  const cardImports = [...card.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  check("I2", "card imports only next/link, next/navigation and @/lib/vs-scp-evidence (client bundle free of node:, pg, stores)",
    /^"use client";/.test(card) && cardImports.every((s) => s === "next/link" || s === "next/navigation" || s === "@/lib/vs-scp-evidence"), cardImports.join(", "));
  const banned = /node:|\bpg\b|process\.env|Date\.now|new Date|Math\.random|fetch\(|localStorage|writeFile|INSERT|UPDATE /;
  const code = (src: string) => src.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
  check("I3", "module and card use no node:, pg, environment, clock, randomness, network or storage", !banned.test(code(mod)) && !banned.test(code(card)));
  const importers = [...walk("src"), ...walk("scripts")].filter((p) => p !== MODULE && p !== CARD && p !== SELF && p !== "scripts/scp4d-stub-paths.ts" && /vs-scp-evidence|VsScpEvidenceCard/.test(read(p)));
  check("I4", "only the card, the root layout mount and this check reference the suture (no execution, BYOB, metering, arm-selection or API path)",
    JSON.stringify(importers.sort()) === JSON.stringify([ROOT_LAYOUT]), importers.join(", ") || "0");
  const live = ["src/lib/customer-execution", "src/lib/customer-execution-byob", "src/lib/customer-execution-operator", "src/app/api", "src/core"].flatMap(walk);
  const coupled = live.filter((p) => /vs-scp-evidence|VsScpEvidence/.test(read(p)));
  check("I5", "zero live-execution, BYOB, metering or DB coupling", coupled.length === 0, coupled.join(", ") || live.length + " live files scanned");
}

// P — scope and sealed paths
{
  let changed: string[] = [];
  try {
    changed = git("diff", "--name-only", BASE).split("\n").filter(Boolean).concat(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean));
  } catch { changed = []; }
  const outside = changed.filter((p) => !NEW_FILES.includes(p) && !EDITED_FILES.includes(p));
  check("P1", "only the declared suture files and the three additive edits differ from base " + BASE, outside.length === 0, outside.join(", ") || changed.length + " files");
  const sealed = ["db/migrations/", "src/app/api/", "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
    "README.md", "package.json", "package-lock.json", "next.config.ts", "tsconfig.tsbuildinfo", "src/lib/customer-execution/", "src/lib/customer-execution-byob/",
    "src/lib/aethel-scp-shadow/", "src/lib/aethel-scp-stub/", "src/components/virtual-silicon/", "src/components/capability/VirtualSiliconEvidenceEntry.tsx",
    "src/app/workbench/proof/", "src/app/workbench/acceptance/"];
  const hit = changed.filter((p) => sealed.some((s) => p === s || p.startsWith(s)));
  check("P2", "sealed and zero-edit paths byte-identical (incl. Proof and Acceptance pages and layouts)", hit.length === 0, hit.join(", ") || "0");
  const removed = git("diff", "-U0", BASE).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
  check("P3", "0 removed lines anywhere in the diff (additive only)", removed.length === 0, String(removed.length));
  const layoutAdds = git("diff", "-U0", BASE, "--", ROOT_LAYOUT).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1).trim());
  check("P4", "root layout gains only the card import and the card element, after the page and the next-step call to action",
    layoutAdds.length === 2 && layoutAdds.every((l) => l.includes("VsScpEvidenceCard")) && /<PipelineNextStep placement="bottom" \/>\s*<VsScpEvidenceCard \/>/.test(read(ROOT_LAYOUT)), layoutAdds.join(" | "));
  const newRoutes = changed.filter((p) => /(^|\/)(route|page|layout|template)\.tsx?$/.test(p) && p !== ROOT_LAYOUT);
  check("P5", "no new API endpoint, page, layout or template; no migration", newRoutes.length === 0 && !changed.some((p) => p.startsWith("src/app/api/") || p.startsWith("db/")), newRoutes.join(", ") || "0");
}

// W — wording
{
  const files = [...NEW_FILES, ROOT_LAYOUT];
  const hits: string[] = [];
  for (const f of files) {
    const src = f === ROOT_LAYOUT ? git("diff", "-U0", BASE, "--", ROOT_LAYOUT).split("\n").filter((l) => l.startsWith("+")).join("\n") : read(f);
    const scan = f === SELF ? src.replace(/const bannedTerms[^\n]*\n/, "") : src;
    if (new RegExp("lay" + "er", "i").test(scan)) hits.push(f + ": banned term 1");
    if (new RegExp("diag" + "nos", "i").test(scan)) hits.push(f + ": banned term 2");
    if (new RegExp(":\\s*" + "an" + "y\\b|<" + "an" + "y>\\b").test(scan)) hits.push(f + ": untyped");
    if (new RegExp("\\b(G" + "PU|FP" + "GA|AS" + "IC)\\b").test(scan)) hits.push(f + ": accelerator mention");
  }
  const bannedTerms = true; void bannedTerms;
  check("W1", "zero banned terms, no TypeScript " + "an" + "y, no G" + "PU/FP" + "GA/AS" + "IC mention in the suture files", hits.length === 0, hits.join(", ") || files.length + " files");
  const claim = /silicon performance|\b(faster|speed-?up|outperform)\b|\bsav(es|ed|ings)\b|\bachieved savings\b/i;
  const claimHits = [MODULE, CARD].filter((f) => claim.test(read(f)));
  check("W2", "no performance claim and no achieved-savings claim on the card or in the module", claimHits.length === 0, claimHits.join(", ") || "0");
}

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.id + "  " + r.name + (r.detail ? "  [" + r.detail + "]" : ""));
console.log("\ncheck-vs-scp-evidence-suture: " + (results.length - failed.length) + "/" + results.length + " PASS" + (failed.length ? " — FAILED" : ""));
process.exit(failed.length ? 1 : 0);
