/**
 * TEST ONLY. aethel.exec/1 acceptance gates G1-G9, G11, G13, G14 (docs/aethel-exec-contract.md). G0, G10 and G12 are
 * command runs recorded in reports/aethel-exec/gate-runs.json. Offline: no network. Reads the tree, git and the sealed
 * ACV-2.8 reports; writes nothing unless --write is passed (then only reports/aethel-exec/check-aethel-exec.json).
 *
 * Run: npm run check:aethel-exec
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { GATES as ACV28_GATES, HARDWARE_STATUS, MECHANISMS, ACV28_ENGINE_ID, ACV28_SELECTOR_ID } from "../src/acv/acv28-predictive-contract";
import { SUBSTRATES, SUBSTRATE_IDS } from "../src/lib/aethel-v1/compute-abstraction";
import {
  ACV28_EVIDENCE, EXEC_CONTRACT_VERSION, EXEC_HARDWARE_STATUS, EXEC_LIMITS, EXEC_MECHANISMS, adviseEngineSelection, selectFrames,
} from "../src/lib/aethel-exec";
import { AETHEL_EXEC_BASE_COMMIT, AETHEL_EXEC_EDITED_FILES, AETHEL_EXEC_GUARD_EDITS, AETHEL_EXEC_NEW_PREFIXES, AETHEL_EXEC_ROUTE } from "./aethel-exec-paths";

const root = resolve(join(import.meta.dirname, ".."));
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const read = (rel: string) => readFileSync(join(root, rel));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();

type Cond = { name: string; pass: boolean; detail: string };
const gates: { id: string; title: string; conditions: Cond[] }[] = [];
let current: Cond[] = [];
function gate(id: string, title: string, body: () => void | Promise<void>) { return { id, title, body }; }
function cond(name: string, pass: boolean, detail = "") { current.push({ name, pass, detail }); }

// ---------------------------------------------------------------- diff classification (G1, G11, G13)
const base = git("merge-base", "HEAD", "origin/main");
const status = new Map<string, string>();
for (const line of git("diff", "--name-status", "--no-renames", "origin/main").split("\n").filter(Boolean)) {
  const [s, p] = line.split("\t");
  status.set(p, s[0]);
}
for (const p of git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)) status.set(p, "A");
import { SCP4D_SHADOW_ALL } from "./scp4d-shadow-paths"; for (const p of SCP4D_SHADOW_ALL) status.delete(p); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const added = [...status].filter(([, s]) => s === "A").map(([p]) => p).sort();
const modified = [...status].filter(([, s]) => s === "M").map(([p]) => p).sort();
const deleted = [...status].filter(([, s]) => s === "D").map(([p]) => p).sort();
const FORBIDDEN_PREFIXES = ["src/lib/level4/", "src/app/api/level4/", "hw/scp4d/", "src/lib/aethel-v1/", "src/lib/acv2/", "src/scp/", "src/acv/",
  "reports/acv-", "fixtures/", "docs/acv/", "src/core/"];

// ---------------------------------------------------------------- sealed data (G2, G8, G9)
type Inst = { family: string; seed: number; eventsPerFrame: number[]; selCodes: number[]; earlyStops: number };
type Run = { phase: string; instances: Inst[]; totals: Record<string, number>; worstRegretFamily: string; seeds: { first: number; last: number; count: number };
  measurements: { C1: { earlyStops: number }; C2: { worstFamilyRegret: number }; E3: { familiesPositive: number; familiesMeasured: number }; hybridIntegrity: { tokensCompared: number; bitMismatches: number } } };
const dev = JSON.parse(read("reports/acv-2-8/dev/result.json").toString()) as Run;
const held = JSON.parse(read("reports/acv-2-8/heldout/result.json").toString()) as Run;
const seal = JSON.parse(read("reports/acv-2-8/seal.json").toString()) as { format: string; kind: string; status: string; sealedResidualsConsulted: boolean; files: Record<string, string>; sealSha256: string };

const TENANT_KEYS = { acme: "acme-test-key-0000000000000001", globex: "globex-test-key-000000000000002" };
const keyEnv = JSON.stringify(Object.fromEntries(Object.entries(TENANT_KEYS).map(([t, k]) => [t, sha(k)])));

function listTs(dir: string): string[] {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap((n) => { const rel = dir + "/" + n; return statSync(join(root, rel)).isDirectory() ? listTs(rel) : /\.tsx?$/.test(n) ? [rel] : []; });
}
const EXEC_MODULES = listTs("src/lib/aethel-exec");

const all = [
  gate("G1", "Protected paths untouched", () => {
    cond("base commit is " + AETHEL_EXEC_BASE_COMMIT, base.startsWith(AETHEL_EXEC_BASE_COMMIT), base);
    cond("no deleted files", deleted.length === 0, deleted.join(", "));
    const badMod = modified.filter((p) => !AETHEL_EXEC_EDITED_FILES.includes(p) && !AETHEL_EXEC_GUARD_EDITS.includes(p));
    cond("modified files are only package.json and declared guard edits", badMod.length === 0, badMod.join(", ") || modified.length + " modified");
    const badAdd = added.filter((p) => !AETHEL_EXEC_NEW_PREFIXES.some((x) => p === x || p.startsWith(x)) && p !== AETHEL_EXEC_ROUTE);
    cond("added files only under the declared new paths", badAdd.length === 0, badAdd.join(", ") || added.length + " added");
    const touchedForbidden = [...status.keys()].filter((p) => FORBIDDEN_PREFIXES.some((x) => p.startsWith(x)));
    cond("0 changed paths under Level 4, RTL, aethel-v1, acv2, src/scp, src/acv, sealed reports, fixtures, docs/acv, src/core", touchedForbidden.length === 0, touchedForbidden.join(", ") || "0");
    const guardOnlyAdds = AETHEL_EXEC_GUARD_EDITS.filter((p) => status.has(p)).flatMap((p) => git("diff", "-U0", "origin/main", "--", p).split("\n").filter((l) => /^[-+]/.test(l) && !/^(\+\+\+|---)/.test(l)));
    // A removed line is allowed only when an added line equals it plus the named route exception (the AR1_ROUTE precedent).
    const EXC = " || line.endsWith(AETHEL_EXEC_ROUTE)";
    const addedLines = guardOnlyAdds.filter((l) => l.startsWith("+")).map((l) => l.slice(1));
    const removedOk = (l: string) => addedLines.some((a) => a.includes(EXC) && a.replace(EXC, "") === l.slice(1));
    const nonGuard = guardOnlyAdds.filter((l) => l.startsWith("+") ? !l.includes("AETHEL_EXEC") : !removedOk(l));
    cond("guard edits are AETHEL_EXEC lines only; the one rewritten line only appends the named route exception", nonGuard.length === 0, nonGuard.slice(0, 3).join(" | ") || guardOnlyAdds.length + " guard diff lines");
  }),
  gate("G2", "Selector equivalence with the sealed RTL selector codes", () => {
    let frames = 0, match = 0, instOk = 0, inst = 0;
    for (const run of [dev, held]) for (const i of run.instances) {
      inst++;
      const got = selectFrames(i.eventsPerFrame);
      const ok = got.length === i.selCodes.length && got.every((c, k) => c === i.selCodes[k]);
      if (ok) instOk++;
      for (let k = 0; k < i.selCodes.length; k++) { frames++; if (got[k] === i.selCodes[k]) match++; }
    }
    cond("dev + held-out frames reproduced exactly", match === frames && frames === 1440, match + "/" + frames);
    cond("instances reproduced exactly", instOk === inst && inst === 60, instOk + "/" + inst);
  }),
  gate("G3", "Constants parity with the sealed ACV-2.8 contract", () => {
    cond("EXEC_MECHANISMS equals sealed MECHANISMS", JSON.stringify(EXEC_MECHANISMS) === JSON.stringify(MECHANISMS), JSON.stringify(EXEC_MECHANISMS));
    cond("EXEC_HARDWARE_STATUS equals sealed HARDWARE_STATUS", JSON.stringify(EXEC_HARDWARE_STATUS) === JSON.stringify(HARDWARE_STATUS), JSON.stringify(EXEC_HARDWARE_STATUS));
    cond("engine and selector ids equal the sealed ids", ACV28_EVIDENCE.engine === ACV28_ENGINE_ID && ACV28_EVIDENCE.selector === ACV28_SELECTOR_ID && ACV28_GATES.hybridIntegrity.engineId === ACV28_ENGINE_ID, ACV28_ENGINE_ID + " / " + ACV28_SELECTOR_ID);
  }),
  gate("G4", "Determinism and purity", () => {
    let stable = 0, traces = 0;
    for (const run of [dev, held]) for (const i of run.instances) {
      traces++;
      const body = { contract_version: EXEC_CONTRACT_VERSION, request_id: "det-" + i.seed, events_per_frame: i.eventsPerFrame };
      const first = adviseEngineSelection("acme", body);
      const h0 = sha(JSON.stringify(first.body));
      let same = first.ok;
      for (let r = 1; r < 100 && same; r++) same = sha(JSON.stringify(adviseEngineSelection("acme", body).body)) === h0;
      if (same) stable++;
    }
    cond("100 repeated calls per recorded trace give identical bytes", stable === traces && traces === 60, stable + "/" + traces + " traces x 100 calls");
    const banned: [RegExp, string][] = [[/\bDate\.now\s*\(|new Date\s*\(/, "clock"], [/\bMath\.random\s*\(/, "Math.random"], [/\bprocess\.env\b/, "process.env"], [/\bfetch\s*\(/, "fetch"], [/["']node:fs["']|["']fs["']/, "fs"], [/\bperformance\.now\s*\(/, "performance.now"]];
    const hits = EXEC_MODULES.flatMap((f) => { const t = read(f).toString(); return banned.filter(([re]) => re.test(t)).map(([, n]) => f + ": " + n); });
    cond("0 clock, randomness, environment, filesystem or network uses in src/lib/aethel-exec", hits.length === 0, hits.join(", ") || EXEC_MODULES.length + " modules scanned");
    const imports = EXEC_MODULES.flatMap((f) => [...read(f).toString().matchAll(/from\s+["']([^"']+)["']/g)].map((m) => f + " -> " + m[1]));
    const badImports = imports.filter((s) => !/-> (\.\/|\.\.\/aethel-v1\/(sha256|compute-abstraction)$)/.test(s));
    cond("runtime imports limited to ./*, aethel-v1/sha256 and aethel-v1/compute-abstraction (no src/scp, Level 4, src/acv, app routes)", badImports.length === 0, badImports.join(", ") || imports.length + " imports");
    const routeText = read(AETHEL_EXEC_ROUTE).toString();
    const routeImports = [...routeText.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    cond("route imports only next/server, core/tenant-auth and lib/aethel-exec", routeImports.every((s) => s === "next/server" || s.endsWith("core/tenant-auth") || s.includes("lib/aethel-exec/")), routeImports.join(", "));
  }),
  gate("G5", "Input validation fails closed", () => {
    const ok = (e: unknown, extra: Record<string, unknown> = {}) => ({ contract_version: EXEC_CONTRACT_VERSION, request_id: "v-1", events_per_frame: e, ...extra });
    const vectors: [string, unknown][] = [
      ["null body", null], ["array body", [1, 2]], ["string body", "x"], ["missing events", { contract_version: EXEC_CONTRACT_VERSION, request_id: "v-1" }],
      ["wrong contract_version", { ...ok([1]), contract_version: "aethel.run/1" }], ["bad request_id", { ...ok([1]), request_id: "-bad" }],
      ["request_id too long", { ...ok([1]), request_id: "a".repeat(65) }], ["empty frames", ok([])], ["1025 frames", ok(new Array(1025).fill(1))],
      ["non-integer", ok([1.5])], ["negative", ok([-1])], ["NaN", ok([Number.NaN])], ["Infinity", ok([Number.POSITIVE_INFINITY])],
      ["above 256", ok([257])], ["string event", ok(["3"])], ["null event", ok([null])], ["events not array", ok("3,3,3")],
      ["caller tenant", ok([1], { tenant: "globex" })], ["caller tenant_id", ok([1], { tenant_id: "globex" })], ["caller codes", ok([1], { codes: [2] })],
      ["caller verdict", ok([1], { verdict: "PASS" })], ["caller hash", ok([1], { response_sha256: "0".repeat(64) })], ["unknown field", ok([1], { foo: 1 })],
      ["caller substrates", ok([1], { substrates: [] })],
    ];
    const accepted = vectors.filter(([, v]) => adviseEngineSelection("acme", v).ok).map(([n]) => n);
    cond("invalid vectors rejected with 400 INVALID_SUBMISSION", accepted.length === 0, (vectors.length - accepted.length) + "/" + vectors.length + " rejected" + (accepted.length ? "; accepted: " + accepted.join(", ") : ""));
    const valid: [string, unknown][] = [["1 frame of 0", ok([0])], ["1024 frames of 256", ok(new Array(1024).fill(256))], ["mixed", ok([0, 12, 13, 16, 17, 256])]];
    const refused = valid.filter(([, v]) => !adviseEngineSelection("acme", v).ok).map(([n]) => n);
    cond("boundary-valid vectors accepted", refused.length === 0, (valid.length - refused.length) + "/" + valid.length + " accepted");
  }),
  gate("G7", "Honest substrate table", () => {
    const r = adviseEngineSelection("acme", { contract_version: EXEC_CONTRACT_VERSION, request_id: "s-1", events_per_frame: [3, 3, 3] });
    if (!r.ok) { cond("valid request accepted", false); return; }
    const s = r.body.substrates;
    cond("exactly six substrates in SUBSTRATE_IDS order", s.length === 6 && s.map((x) => x.id).join() === SUBSTRATE_IDS.join(), s.map((x) => x.id).join());
    cond("status, evidence class and boundary copied from SUBSTRATES", s.every((x) => x.status === SUBSTRATES[x.id].status && x.evidence_class === SUBSTRATES[x.id].evidenceClass && x.boundary === SUBSTRATES[x.id].boundary));
    const want: Record<string, string> = { cpu: "LIVE", gpu: "NOT_AVAILABLE", tpu: "NOT_AVAILABLE", "virtual-silicon": "SIMULATION_ONLY", "4d-scp": "STUB_ONLY", "physical-chip": "NOT_ESTABLISHED" };
    cond("availability: cpu LIVE, gpu/tpu NOT_AVAILABLE, virtual-silicon SIMULATION_ONLY, 4d-scp STUB_ONLY, physical-chip NOT_ESTABLISHED", s.every((x) => x.availability === want[x.id]), s.map((x) => x.id + "=" + x.availability).join(", "));
    cond("cpu is the only substrate that executes customer workloads", s.filter((x) => x.executes_customer_workloads).map((x) => x.id).join() === "cpu");
    cond("every timing_ms is null and nothing executed in this advisory", s.every((x) => x.timing_ms === null && x.executed_in_this_advisory === false) && r.body.executed === false && r.body.delivered_output === null);
    const text = JSON.stringify(r.body);
    const labels = ["4D-SCP STUB", "needs real board", "LOCKED (0 of 5)", "NOT_ESTABLISHED", "software simulation only"];
    cond("required labels present", labels.every((l) => text.includes(l)), labels.filter((l) => !text.includes(l)).join(", ") || labels.length + "/" + labels.length);
  }),
  gate("G8", "No unsupported claims; cited numbers equal the sealed result", () => {
    const r = adviseEngineSelection("acme", { contract_version: EXEC_CONTRACT_VERSION, request_id: "c-1", events_per_frame: [3, 20, 3] });
    if (!r.ok) { cond("valid request accepted", false); return; }
    const b = r.body;
    cond("executed_on is software-model and every claim flag is false", b.executed_on === "software-model" && Object.values(b.claims).every((v) => v === false), JSON.stringify(b.claims));
    // The six boundary strings are verbatim v1.0 disclaimers (G7 checks they equal SUBSTRATES); scan everything this contract authors.
    const text = JSON.stringify({ ...b, substrates: b.substrates.map((x) => ({ ...x, boundary: "" })) }).toLowerCase();
    const bannedClaims = [/\bwatts?\b/, /\bmilliwatts?\b/, /\bjoules?\b/, /power saving/, /measured power/, /board run (passed|completed)/, /fabricated aethel processor exists/, /gpu (result|timing) of/, /production silicon advantage is demonstrated/];
    const hits = bannedClaims.filter((re) => re.test(text)).map(String);
    cond("0 power, board, chip, GPU or TPU result claims in the response", hits.length === 0, hits.join(", ") || "0 hits");
    const e = ACV28_EVIDENCE.heldout, m = held.measurements;
    const pairs: [string, unknown, unknown][] = [
      ["seeds_first", e.seeds_first, held.seeds.first], ["seeds_last", e.seeds_last, held.seeds.last], ["instances", e.instances, held.instances.length],
      ["clocks_predictive", e.clocks_predictive, held.totals.predictive], ["clocks_pure_n4", e.clocks_pure_n4, held.totals.n4], ["clocks_pure_k1", e.clocks_pure_k1, held.totals.k1],
      ["worst_family_regret", e.worst_family_regret, m.C2.worstFamilyRegret], ["worst_regret_family", e.worst_regret_family, held.worstRegretFamily],
      ["families_positive", e.families_positive, m.E3.familiesPositive], ["families_measured", e.families_measured, m.E3.familiesMeasured],
      ["early_stops", e.early_stops, m.C1.earlyStops], ["tokens_compared", e.tokens_compared, m.hybridIntegrity.tokensCompared], ["bit_mismatches", e.bit_mismatches, m.hybridIntegrity.bitMismatches],
      ["status", ACV28_EVIDENCE.status, seal.status], ["seal_sha256", ACV28_EVIDENCE.seal_sha256, seal.sealSha256],
    ];
    const bad = pairs.filter(([, a, b2]) => a !== b2).map(([n, a, b2]) => n + ": " + String(a) + " != " + String(b2));
    cond("every cited number equals reports/acv-2-8", bad.length === 0, bad.join(", ") || pairs.length + "/" + pairs.length + " equal");
  }),
  gate("G9", "Sealed evidence intact", () => {
    const bad = Object.entries(seal.files).filter(([f, h]) => !existsSync(join(root, f)) || sha(read(f)) !== h).map(([f]) => f);
    cond("12 ACV-2.8 sealed file hashes match", bad.length === 0 && Object.keys(seal.files).length === 12, bad.join(", ") || "12/12");
    const body = { format: seal.format, kind: seal.kind, status: seal.status, sealedResidualsConsulted: seal.sealedResidualsConsulted, files: seal.files };
    cond("seal hash recomputes", sha(JSON.stringify(body)) === seal.sealSha256, seal.sealSha256);
    const prereg = JSON.parse(read("reports/acv-1/prereg.json").toString()) as { implementationSha256: Record<string, string> };
    const drift = Object.entries(prereg.implementationSha256).filter(([f, h]) => !existsSync(join(root, f)) || sha(read(f)) !== h).map(([f]) => f);
    cond("26 ACV-1 hash-pinned implementation files unchanged", drift.length === 0 && Object.keys(prereg.implementationSha256).length === 26, drift.join(", ") || "26/26");
    const resid = JSON.parse(read("reports/acv-2-7-scp/residual.json").toString()) as { sealSha256: string; status: string };
    cond("ACV-2.7-SCP residual seal 7fd9f779... unchanged", resid.sealSha256.startsWith("7fd9f779927413e2") && resid.status === "SEALED_RESIDUAL_NOT_MET" && !status.has("reports/acv-2-7-scp/residual.json"), resid.sealSha256);
  }),
  gate("G11", "Route pin", () => {
    const pages = [...status.keys()].filter((p) => /^src\/app\/.*page\.tsx$/.test(p));
    cond("0 page.tsx added, modified, renamed or deleted", pages.length === 0, pages.join(", ") || "0");
    const app = [...status.keys()].filter((p) => p.startsWith("src/app/"));
    cond("exactly one added file under src/app: the named AETHEL_EXEC_ROUTE", app.length === 1 && app[0] === AETHEL_EXEC_ROUTE && status.get(AETHEL_EXEC_ROUTE) === "A", app.join(", "));
  }),
  gate("G13", "Pipeline preserved", () => {
    const touched = [...status.keys()].filter((p) => p.startsWith("src/components/") || (p.startsWith("src/app/") && p !== AETHEL_EXEC_ROUTE) || p.startsWith("src/lib/") && !p.startsWith("src/lib/aethel-exec/"));
    cond("0 changes to existing pages, components or libraries (Commercial Entry, Workspace A, Workbench B, proof, acceptance, conversion)", touched.length === 0, touched.join(", ") || "0");
    const words = /medicare|robotic|semiconductor|commercial entry/i;
    const removed = git("diff", "-U0", "origin/main").split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---") && words.test(l));
    cond("0 removed lines mentioning commercial, Medicare, robotics or semiconductor content", removed.length === 0, String(removed.length));
  }),
  gate("G14", "No new performance claim", () => {
    const newReports = added.filter((p) => p.startsWith("reports/") && !p.startsWith("reports/aethel-exec/"));
    cond("no new sealed result or seed block (reports only under reports/aethel-exec/)", newReports.length === 0, newReports.join(", ") || "0");
    const doc = existsSync(join(root, "docs/aethel-exec-contract.md")) ? read("docs/aethel-exec-contract.md").toString() : "";
    cond("contract doc states it makes no new measurement and cites the ACV-2.8 seal", doc.includes("makes no new measurement") && doc.includes(ACV28_EVIDENCE.seal_sha256));
  }),
];

async function main() {
  // G6 runs the real route handler in-process with controlled tenant configuration.
  const g6: Cond[] = [];
  const prev = process.env.AETHEL_TENANT_KEYS;
  const { POST } = await import("../src/app/api/v1/exec/advise/route");
  const call = async (headers: Record<string, string>, body: string) => {
    const res = await POST(new Request("http://localhost/api/v1/exec/advise", { method: "POST", headers: { "content-type": "application/json", ...headers }, body }));
    return { status: res.status, json: (await res.json()) as Record<string, unknown> };
  };
  const valid = JSON.stringify({ contract_version: EXEC_CONTRACT_VERSION, request_id: "t-1", events_per_frame: [3, 3, 3, 20, 3] });
  const bearer = (k: string) => ({ authorization: "Bearer " + k });
  delete process.env.AETHEL_TENANT_KEYS;
  let r = await call(bearer(TENANT_KEYS.acme), valid);
  g6.push({ name: "unconfigured auth gives 503 AUTH_NOT_CONFIGURED", pass: r.status === 503 && r.json.code === "AUTH_NOT_CONFIGURED", detail: String(r.status) });
  process.env.AETHEL_TENANT_KEYS = "{not json";
  r = await call(bearer(TENANT_KEYS.acme), valid);
  g6.push({ name: "malformed tenant config gives 503", pass: r.status === 503, detail: String(r.status) });
  process.env.AETHEL_TENANT_KEYS = keyEnv;
  r = await call({}, valid);
  g6.push({ name: "missing bearer gives 401 UNAUTHENTICATED", pass: r.status === 401 && r.json.code === "UNAUTHENTICATED", detail: String(r.status) });
  r = await call(bearer("wrong-key-000000000000000000"), valid);
  g6.push({ name: "unknown key gives 401", pass: r.status === 401, detail: String(r.status) });
  r = await call({ authorization: "Basic " + TENANT_KEYS.acme }, valid);
  g6.push({ name: "non-bearer scheme gives 401", pass: r.status === 401, detail: String(r.status) });
  r = await call(bearer("wrong-key-000000000000000000"), "{not json");
  g6.push({ name: "auth is checked before the body (bad key + bad JSON gives 401)", pass: r.status === 401, detail: String(r.status) });
  r = await call(bearer(TENANT_KEYS.acme), valid);
  const acme = r;
  g6.push({ name: "valid key + valid body gives 200 with server-derived tenant", pass: r.status === 200 && r.json.tenant === "acme" && r.json.contract_version === EXEC_CONTRACT_VERSION, detail: String(r.status) + " tenant=" + String(r.json.tenant) });
  r = await call({ ...bearer(TENANT_KEYS.acme), "x-tenant-id": "globex" }, valid);
  g6.push({ name: "x-tenant-id header is ignored", pass: r.status === 200 && r.json.tenant === "acme", detail: String(r.json.tenant) });
  r = await call(bearer(TENANT_KEYS.acme), JSON.stringify({ ...JSON.parse(valid), tenant: "globex" }));
  g6.push({ name: "body tenant field gives 400 INVALID_SUBMISSION", pass: r.status === 400 && r.json.code === "INVALID_SUBMISSION", detail: String(r.status) });
  r = await call(bearer(TENANT_KEYS.acme), JSON.stringify({ ...JSON.parse(valid), tenant_id: "globex" }));
  g6.push({ name: "body tenant_id field gives 400", pass: r.status === 400, detail: String(r.status) });
  r = await call(bearer(TENANT_KEYS.acme), "{not json");
  g6.push({ name: "invalid JSON gives 400 INVALID_JSON", pass: r.status === 400 && r.json.code === "INVALID_JSON", detail: String(r.status) });
  r = await call(bearer(TENANT_KEYS.acme), JSON.stringify({ contract_version: EXEC_CONTRACT_VERSION, request_id: "t-2", events_per_frame: [257] }));
  g6.push({ name: "out-of-bounds payload gives 400 INVALID_SUBMISSION", pass: r.status === 400 && r.json.code === "INVALID_SUBMISSION", detail: String(r.status) });
  r = await call(bearer(TENANT_KEYS.acme), JSON.stringify({ contract_version: EXEC_CONTRACT_VERSION, request_id: "t-3", events_per_frame: [1], pad: "x".repeat(EXEC_LIMITS.maxBodyBytes) }));
  g6.push({ name: "oversized body gives 400 PAYLOAD_TOO_LARGE", pass: r.status === 400 && r.json.code === "PAYLOAD_TOO_LARGE", detail: String(r.status) });
  r = await call(bearer(TENANT_KEYS.globex), valid);
  const acmeNoTenant = { ...acme.json, tenant: null, response_sha256: null }, globexNoTenant = { ...r.json, tenant: null, response_sha256: null };
  g6.push({ name: "tenant B gets its own tenant and no tenant A data (stateless: identical advisory apart from tenant)", pass: r.status === 200 && r.json.tenant === "globex" && !JSON.stringify(r.json).includes("acme") && JSON.stringify(acmeNoTenant) === JSON.stringify(globexNoTenant), detail: String(r.json.tenant) });
  if (prev === undefined) delete process.env.AETHEL_TENANT_KEYS; else process.env.AETHEL_TENANT_KEYS = prev;

  for (const g of all) { current = []; await g.body(); gates.push({ id: g.id, title: g.title, conditions: current }); if (g.id === "G5") gates.push({ id: "G6", title: "Tenant boundary on POST /api/v1/exec/advise", conditions: g6 }); }
  let failed = 0;
  for (const g of gates) {
    const pass = g.conditions.length > 0 && g.conditions.every((c) => c.pass);
    if (!pass) failed++;
    console.log((pass ? "PASS " : "FAIL ") + g.id + " " + g.title);
    for (const c of g.conditions) console.log("  " + (c.pass ? "ok   " : "FAIL ") + c.name + (c.detail ? " (" + c.detail + ")" : ""));
  }
  const summary = { contract: EXEC_CONTRACT_VERSION, base: base, gates: gates.map((g) => ({ id: g.id, title: g.title, pass: g.conditions.length > 0 && g.conditions.every((c) => c.pass), conditions: g.conditions })), failed };
  if (process.argv.includes("--write")) {
    mkdirSync(join(root, "reports/aethel-exec"), { recursive: true });
    writeFileSync(join(root, "reports/aethel-exec/check-aethel-exec.json"), JSON.stringify(summary, null, 2) + "\n");
  }
  console.log(failed === 0 ? "aethel.exec/1: all " + gates.length + " in-script gates PASS" : "aethel.exec/1: " + failed + " gate(s) FAIL");
  process.exit(failed === 0 ? 0 : 1);
}
void main();
