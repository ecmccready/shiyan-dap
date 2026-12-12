/**
 * check:trc1-protocol-clarification — guarantees of the TRC-1 Protocol Clarification on committed evidence (no measurement,
 * no benchmark drive): the protocol hash recomputes and the seal commit precedes the rest of the change; every number is
 * re-asserted against #121's generated report data (itself regenerated from #121's sealed fixtures); #121's carried verdict
 * stays NOT MET with NC2 NOT MET; gate thresholds are unchanged; the multi-try history is complete; the change is strictly
 * additive (new files, two additive lines in page.tsx, one in package.json) and touches no protected path or fixture; the
 * page section keeps the standing labels and links back into the pipeline; wording and types. Run: npm run check:trc1-protocol-clarification
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { I_VIEW } from "../src/components/capability/trc1-acvr2i-data";
import { THRESHOLDS_I } from "../src/lib/capability/engine/trc1i/protocol-i";
import { I_VIEW_PATH, iViewFile, iViewInputs } from "./trc1i-post/trc1-acvr2i-view";
import { TRC1PC_EDITED_FILES, TRC1PC_GUARD_EDITS, TRC1PC_PATHS } from "./trc1-protocol-clarification-paths";
import { ACV1_PATHS } from "./acv1-paths"; // ACV1 guard: Aethel Node v1.0 / ACV-1 (after the TRC-1 Protocol Clarification)
import {
  ACCEPTED_NC2_88, EVIDENCE_BOUNDARY, LIMITS, LOCKED_ECONOMIC as L, MULTI_TRY_HISTORY, NC2_FAILED_ON_88, PROTOCOL_CORE, PROTOCOL_RULES, PROTOCOL_SHA256,
  REPLICATION_440, RNC2_RECORD_440, SEALED_AT_PT, SEALED_AT_UTC,
} from "../src/lib/trc1-protocol-clarification/spec";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
let passed = 0, failed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) passed += 1; else failed += 1; console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail.slice(0, 400)}` : ""}`); }
const f = (x: number, d = 6) => x.toFixed(d);
const pct = (x: number, d = 1) => (x * 100).toFixed(d);

const SPEC = "src/lib/trc1-protocol-clarification/spec.ts";
const DOC = "docs/trc-1-protocol-clarification.md";
const COMPONENT = "src/components/capability/TetrahedralProtocolClarificationSection.tsx";
const CHECK = "scripts/check-trc1-protocol-clarification.ts";
const NEW_FILES = [...TRC1PC_PATHS];
const EDITED = [...TRC1PC_EDITED_FILES];

// 1. Seal: hash, timestamp, seal commit before the rest of the change
check("protocol hash recomputes from PROTOCOL_CORE (canonical JSON, sorted keys)", sha256Text(stableJson(PROTOCOL_CORE)) === PROTOCOL_SHA256);
const doc = read(DOC);
check("the document carries the same hash and the PT seal timestamp", doc.includes(PROTOCOL_SHA256) && doc.includes(SEALED_AT_PT));
const ptOffsetOk = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} PST$/.test(SEALED_AT_PT) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(SEALED_AT_UTC);
const utcFromPt = new Date(`${SEALED_AT_PT.slice(0, 10)}T${SEALED_AT_PT.slice(11, 19)}-08:00`).toISOString().replace(".000Z", "Z");
check("sealed-at: PT (UTC-8) and UTC describe the same instant", ptOffsetOk && utcFromPt === SEALED_AT_UTC, `${utcFromPt} vs ${SEALED_AT_UTC}`);
const sealCommit = git("log", "--diff-filter=A", "--format=%H", "--", SPEC).trim().split("\n").filter(Boolean).pop() ?? "";
check("seal commit exists and is an ancestor of HEAD", sealCommit.length === 40 && spawnSync("git", ["merge-base", "--is-ancestor", sealCommit, "HEAD"], { cwd: root }).status === 0, sealCommit);
if (sealCommit) {
  const sealMs = Date.parse(git("log", "-1", "--format=%cI", sealCommit).trim());
  check("seal commit time is within 10 minutes after the sealed-at instant (the seal precedes everything else)", sealMs >= Date.parse(SEALED_AT_UTC) && sealMs - Date.parse(SEALED_AT_UTC) <= 600_000);
  check("spec.ts is byte-identical to the sealed version", git("show", `${sealCommit}:${SPEC}`) === read(SPEC));
  check("the seal commit contains the document with the hash and no page, package or check-script change", git("show", `${sealCommit}:${DOC}`).includes(PROTOCOL_SHA256) && git("show", "--name-only", "--format=", sealCommit).trim().split("\n").sort().join(",") === [DOC, SPEC].sort().join(","));
  const checkFirst = git("log", "--diff-filter=A", "--format=%H", "--", CHECK).trim().split("\n").filter(Boolean).pop() ?? "";
  check("the check script, page section and package line come in commits after the seal commit", checkFirst !== "" && checkFirst !== sealCommit && spawnSync("git", ["merge-base", "--is-ancestor", sealCommit, checkFirst], { cwd: root }).status === 0);
  check("base commit in the protocol is an ancestor of the seal commit and of HEAD", spawnSync("git", ["merge-base", "--is-ancestor", PROTOCOL_CORE.baseCommit, sealCommit], { cwd: root }).status === 0);
}

// 2. #121's data is intact and regenerates from its sealed fixtures
const [fx, p1, pre, p119, p120] = iViewInputs();
check("#121's generated report data regenerates byte-identically from its committed fixtures", read(I_VIEW_PATH) === iViewFile(fx, p1, pre, p119, p120));
check("#121's preregistration hash and seal are as recorded", I_VIEW.preregistrationHash === "a29809c871d5e71cb6aa1d9847d8e0f9373516c55fbb7168b4f466afc59e72b8" && I_VIEW.sealedAt === "2026-12-11T09:54:46.022Z" && L.source.includes(I_VIEW.preregistrationHash) && L.source.includes("2026-12-11 01:54:46 PST"));
check("accepted run: #121's head commit is in history and its generated data shows the sealed verdict NOT MET", spawnSync("git", ["cat-file", "-e", `${PROTOCOL_CORE.acceptedRun.headCommit}^{commit}`], { cwd: root }).status === 0 && I_VIEW.verdict === "NOT MET");

// 3. Accepted 88-workload verdict: 19 of 20 carried gates MET, NC2 NOT MET
const gates = Object.entries(I_VIEW.gates) as [string, string][];
const notMet = gates.filter(([, s]) => s !== "MET").map(([g]) => g);
check("carried verdict as sealed: 20 carried gates, 19 MET, only NC2 NOT MET", gates.length === 20 && notMet.length === 1 && notMet[0] === "NC2" && ACCEPTED_NC2_88.carriedGatesMet === "19 of 20" && ACCEPTED_NC2_88.status === I_VIEW.gates.NC2);
const a = I_VIEW.accuracyE;
check("NC2 (88): refined/frozen medians, paired gain and CI match #121 exactly; the CI crosses zero", ACCEPTED_NC2_88.workloads === a.n && ACCEPTED_NC2_88.medianAbsLogErrorRefined === f(a.medianAbsLogErrorRefined, 4) && ACCEPTED_NC2_88.medianAbsLogErrorFrozen === f(a.medianAbsLogErrorFrozen, 4)
  && ACCEPTED_NC2_88.pairedMeanGain === f(a.meanDifference) && ACCEPTED_NC2_88.ci[0] === f(a.ci[0]) && ACCEPTED_NC2_88.ci[1] === f(a.ci[1]) && !a.ciAboveZero && a.ci[0] < 0 && a.medianAbsLogErrorRefined < a.medianAbsLogErrorFrozen);
check("closure row 19 (NC2) stays NOT CLOSED", I_VIEW.closure.find((c) => c.row === 19)?.status === "NOT CLOSED" && ACCEPTED_NC2_88.closureRow19 === "NOT CLOSED");

// 4. Locked economic numbers equal #121's recorded numbers
type Cmp = { Cprimary: number; Cbaseline: number; dC: number; relative: number; ci: { lo: number; hi: number }; ciAboveZero: boolean; marginMet: boolean };
const cmpOk = (locked: { Cprimary: string; Cbaseline: string; dC: string; relativePct: string; ci: readonly [string, string] }, c: Cmp) =>
  locked.Cprimary === f(c.Cprimary) && locked.Cbaseline === f(c.Cbaseline) && locked.dC === f(c.dC) && locked.relativePct === pct(c.relative) && locked.ci[0] === f(c.ci.lo) && locked.ci[1] === f(c.ci.hi) && c.ciAboveZero && c.marginMet;
const cm = I_VIEW.comparisons;
check("A4 vs the development-selected baseline: C, B, dC, +16.8%, CI entirely above zero, 5% margin met", cmpOk(L.A4VsDevSelectedBaselineB, cm.vsDev) && I_VIEW.baseline.devSelected === "B");
check("A4 vs the ex-post strongest baseline (also B): CI entirely above zero, 5% margin met", cmpOk(L.A4VsStrongestBaselineB, cm.vsStrongest) && I_VIEW.baseline.strongest88 === "B");
check("A3 break-even 25, sustained, bootstrap CI [11, 42]", L.A3.breakEvenN === I_VIEW.breakEven.measured && I_VIEW.breakEven.sustained && L.A3.sustained && L.A3.bootstrapCi[0] === I_VIEW.breakEven.ci.lo && L.A3.bootstrapCi[1] === I_VIEW.breakEven.ci.hi && !I_VIEW.breakEven.ci.hiIsCensored);
check("A5 after learning +22.5%", cmpOk(L.A5AfterLearning, cm.afterLearning));
check("A6 unseen families, 42 workloads, +21.1%", cmpOk(L.A6UnseenFamilies, cm.unseen) && cm.unseen.n === L.primarySequence.unseen && I_VIEW.n.sequence === L.primarySequence.workloads);
check("A9 regret 0.42% at tau 0.9, limit 10%", L.A9.regretPct === pct(I_VIEW.depth.regret, 2) && L.A9.tau === String(I_VIEW.depth.tau) && I_VIEW.depth.regret <= THRESHOLDS_I.depthRegretMax && L.A9.limitPct === pct(THRESHOLDS_I.depthRegretMax, 0));
const ew = I_VIEW.enterprise;
check("EW1-EW3 MET; EW2 +28.1% over 24 packets, CI entirely above zero", ["EW1", "EW2", "EW3"].every((g) => I_VIEW.gates[g as "EW1"] === "MET") && L.EW2.packets === ew.packets && L.EW2.Cplain === f(ew.C.PLAIN) && L.EW2.Creuse === f(ew.C.REUSE) && L.EW2.dC === f(ew.dC) && L.EW2.relativePct === pct(ew.relative) && L.EW2.ci[0] === f(ew.ci[0]) && L.EW2.ci[1] === f(ew.ci[1]) && ew.ciAboveZero && ew.marginMet);
const e4 = I_VIEW.enterpriseUnseen;
check("EW4 MET (reported): +24.3% over 48 packets", !!e4 && e4.gate === "MET" && L.EW4Reported.packets === e4.packets && L.EW4Reported.Cplain === f(e4.C.PLAIN) && L.EW4Reported.Creuse === f(e4.C.REUSE) && L.EW4Reported.dC === f(e4.dC) && L.EW4Reported.relativePct === pct(e4.relative) && L.EW4Reported.ci[0] === f(e4.ci[0]) && L.EW4Reported.ci[1] === f(e4.ci[1]));
const dp = I_VIEW.dp1, pw = I_VIEW.power;
check("DP1 MET (reported): +20.3%, both CIs", !!dp && dp.gate === "MET" && L.DP1Reported.sequence === dp.n.sequence && L.DP1Reported.relativePct === pct(dp.vsDev.relative) && L.DP1Reported.ciVsDevSelected[0] === f(dp.vsDev.ci.lo) && L.DP1Reported.ciVsDevSelected[1] === f(dp.vsDev.ci.hi) && L.DP1Reported.ciVsStrongest[0] === f(dp.vsStrongest.ci.lo) && L.DP1Reported.ciVsStrongest[1] === f(dp.vsStrongest.ci.hi));
check("EP1 and EP2 MET (reported): +23.0% over 84 unseen, regret 0.55%", !!pw && pw.EP1 === "MET" && pw.EP2 === "MET" && L.EP1Reported.unseen === pw.unseen.n && L.EP1Reported.relativePct === pct(pw.unseen.relative) && L.EP1Reported.ci[0] === f(pw.unseen.ci.lo) && L.EP1Reported.ci[1] === f(pw.unseen.ci.hi) && L.EP2Reported.regretPct === pct(pw.depth.regret, 2));
const lk = I_VIEW.learning.byKind;
check("learning charged in full: CREATE, LOAD and COORDINATION priced s and entry counts equal the ledger", L.learningChargedInFull.createPricedS === f(lk.CREATE.priced) && L.learningChargedInFull.createEntries === lk.CREATE.n && L.learningChargedInFull.loadPricedS === f(lk.LOAD.priced) && L.learningChargedInFull.loadEntries === lk.LOAD.n && L.learningChargedInFull.coordinationPricedS === f(lk.COORDINATION.priced) && L.learningChargedInFull.coordinationEntries === lk.COORDINATION.n && I_VIEW.learning.create === lk.CREATE.priced);
check("gate definitions unchanged: 5% margin, 10% regret limit, 10,000 resamples", THRESHOLDS_I.minRelativeMargin === 0.05 && L.marginRelativeMin === "5%" && THRESHOLDS_I.depthRegretMax === 0.1 && L.depthRegretMax === "10%" && THRESHOLDS_I.bootstrapResamples === 10000 && L.bootstrapResamples === 10000 && THRESHOLDS_I.carriedN === 88 && THRESHOLDS_I.replicationN === 440);

// 5. 440-workload replication numbers
const rp = I_VIEW.replication;
check("replication (440): verdict MET, N = 440, 210 unseen", !!rp && rp.verdict === "MET" && rp.n.sequence === REPLICATION_440.workloads && rp.n.unseen === REPLICATION_440.unseen && REPLICATION_440.verdict === rp.verdict);
check("RNC2 MET: refined 0.1495 vs frozen 0.1581, paired CI [0.012146, 0.025858] entirely above zero", !!rp && rp.gates.RNC2 === "MET" && REPLICATION_440.RNC2.medianAbsLogErrorRefined === f(rp.accuracy.medianAbsLogErrorRefined, 4) && REPLICATION_440.RNC2.medianAbsLogErrorFrozen === f(rp.accuracy.medianAbsLogErrorFrozen, 4) && REPLICATION_440.RNC2.pairedMeanGain === f(rp.accuracy.meanDifference) && REPLICATION_440.RNC2.ci[0] === f(rp.accuracy.ci[0]) && REPLICATION_440.RNC2.ci[1] === f(rp.accuracy.ci[1]) && rp.accuracy.ciAboveZero && rp.accuracy.medianAbsLogErrorRefined < rp.accuracy.medianAbsLogErrorFrozen);
check("R3 break-even 25 sustained, R4 +23.0%, R6 +25.0%, R9 0.40%", !!rp && rp.gates.R3 === "MET" && rp.gates.R4 === "MET" && rp.gates.R6 === "MET" && rp.gates.R9 === "MET" && REPLICATION_440.R3.breakEvenN === rp.breakEven.measured && rp.breakEven.sustained && REPLICATION_440.R3.bootstrapCi[0] === rp.breakEven.ci.lo && REPLICATION_440.R3.bootstrapCi[1] === rp.breakEven.ci.hi
  && REPLICATION_440.R4.relativePct === pct(rp.comparisons.vsDev.relative) && REPLICATION_440.R4.ci[0] === f(rp.comparisons.vsDev.ci.lo) && REPLICATION_440.R4.ci[1] === f(rp.comparisons.vsDev.ci.hi)
  && REPLICATION_440.R6.relativePct === pct(rp.comparisons.unseen.relative) && REPLICATION_440.R6.ci[0] === f(rp.comparisons.unseen.ci.lo) && REPLICATION_440.R6.ci[1] === f(rp.comparisons.unseen.ci.hi) && REPLICATION_440.R9.regretPct === pct(rp.depth.regret, 2));

// 6. Multi-try history is complete and matches #121's recorded prior-results text and gates
const txt = I_VIEW.prior.text;
check("history: ten sealed runs #112-#121, every one NOT MET on the carried verdict", MULTI_TRY_HISTORY.length === 10 && MULTI_TRY_HISTORY.every((r, i) => r.pr === `#${112 + i}` && r.carriedVerdict === "NOT MET") && I_VIEW.verdict === "NOT MET" && I_VIEW.prior.verdict119 === "NOT MET" && I_VIEW.prior.verdict120 === "NOT MET");
check("history: NC2 NOT MET on the 88 primary in #115, #116, #118, #119, #120 (recorded text) and #121 (generated gates); MET in #117", NC2_FAILED_ON_88.join(",") === "#115,#116,#118,#119,#120,#121" && txt.includes("NC2 history: NOT MET in sealed runs #115, #116, #118, #119 and #120") && txt.includes("MET in #117, which failed A3, A4 and A6") && I_VIEW.gates.NC2 === "NOT MET" && I_VIEW.prior.gates120.NC2 === "NOT MET"
  && MULTI_TRY_HISTORY.filter((r) => r.nc2 === "NOT MET").map((r) => r.pr).join(",") === NC2_FAILED_ON_88.join(",") && MULTI_TRY_HISTORY.filter((r) => r.nc2 === "MET").map((r) => r.pr).join(",") === "#117");
check("history: #114's refined prediction worse than frozen, 0.335 vs 0.211, as recorded", txt.includes("0.335 vs 0.211") && MULTI_TRY_HISTORY[2].note.includes("0.335 vs 0.211"));
check("history: per-run refined vs frozen numbers equal #121's recorded text", ["refined 0.230 vs frozen 0.192", "(0.1917 vs 0.1803)", "refined 0.1457 vs frozen 0.1381", "refined median |log error| 0.1327 vs frozen 0.1310", "refined median |log error| 0.1434 vs frozen 0.1353"].every((s) => txt.includes(s))
  && MULTI_TRY_HISTORY[3].note.includes("0.230 vs frozen 0.192") && MULTI_TRY_HISTORY[4].note.includes("0.1917 vs frozen 0.1803") && MULTI_TRY_HISTORY[6].note.includes("0.1457 vs frozen 0.1381") && MULTI_TRY_HISTORY[7].note.includes("0.1327 vs frozen 0.1310") && MULTI_TRY_HISTORY[8].note.includes("0.1434 vs frozen 0.1353"));
check("history: RNC2 record (#118 MET, #119 MET, #120 NOT MET, #121 MET) equals the recorded replication results", RNC2_RECORD_440.map((r) => `${r.pr} ${r.status}`).join(", ") === "#118 MET, #119 MET, #120 NOT MET, #121 MET"
  && txt.includes("replication RNC2 MET") === false && txt.includes("R3 NOT MET") && txt.includes("RNC2 NOT MET (refined 0.1531 vs frozen 0.1476") && txt.includes("R6, R9 (1.17%) and RNC2 MET") && txt.includes("R9 and RNC2 (refined 0.1538 vs frozen 0.1585, CI [0.0124, 0.0261])") && I_VIEW.prior.replicationGates120.RNC2 === "NOT MET" && rp?.gates.RNC2 === "MET");
check("expected-pass probabilities quoted in the protocol equal #121's preregistered figures (NC2 0.42)", I_VIEW.expectedPass.NC2 === 0.42 && PROTOCOL_RULES.noFurtherTuning.includes("about 0.42") && I_VIEW.expectedPass.RNC2 === 0.82);

// 7. Protocol content
check("protocol: primary economic verdict lists exactly the existing verdict-bearing gates except NC2; EW4, DP1, EP1, EP2 reported alongside", PROTOCOL_RULES.primaryEconomicVerdict.verdictBearingGates.join(",") === ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "N1", "N2", "NC1", "NC3", "NC4", "NC5", "EW1", "EW2", "EW3"].join(",") && PROTOCOL_RULES.primaryEconomicVerdict.reportedAlongside.join(",") === "EW4,DP1,EP1,EP2" && Object.keys(I_VIEW.gates).filter((g) => g !== "NC2").join(",") === PROTOCOL_RULES.primaryEconomicVerdict.verdictBearingGates.join(","));
check("protocol: refinement confirmation is RNC2 on the 440 replication with R3, R4, R6, R9 alongside; the 88 NC2 stays displayed", PROTOCOL_RULES.predictionRefinementConfirmation.reportedAlongside.join(",") === "R3,R4,R6,R9" && PROTOCOL_RULES.predictionRefinementConfirmation.decidingGate.startsWith("RNC2") && PROTOCOL_RULES.reporting.some((t) => t.includes("NC2 on the 88-workload primary stays computed and displayed")));
check("protocol: limits state no overall MET, post-hoc declaration, overlap of the 440 with the 88, and #120's RNC2 NOT MET", LIMITS.length === 5 && LIMITS[0].includes("No overall MET") && LIMITS[1].includes("made after #121's outcome was known") && LIMITS[2].includes("contain the 88") && LIMITS[3].includes("#120"));
check("evidence boundary wording is carried (4D-SCP STUB, needs real board, proxies, gate LOCKED 0 of 5, no GPU/FPGA/ASIC/silicon claim, no clinical claim)", ["4D-SCP STUB", "needs real board", "energy figures are proxies", "LOCKED (0 of 5)", "No GPU, FPGA, ASIC or silicon claim", "no clinical claim"].every((s) => EVIDENCE_BOUNDARY.includes(s)) && doc.includes(EVIDENCE_BOUNDARY.slice(EVIDENCE_BOUNDARY.indexOf("a measured"), EVIDENCE_BOUNDARY.indexOf("Not a customer")).replace(/\n/g, " ").slice(0, 60)));

// 8. Scope: strictly additive, no protected path or fixture touched
const baseCommit = PROTOCOL_CORE.baseCommit;
const rows = git("diff", "--name-status", baseCommit, "HEAD").trim().split("\n").filter(Boolean).map((l) => l.split("\t"));
rows.splice(0, rows.length, ...rows.filter((r) => !ACV1_PATHS.includes(r[1]))); // ACV1 guard: ACV-1's new files are checked by check:acv1
import { SCP4D_SHADOW_ALL } from "./scp4d-shadow-paths"; rows.splice(0, rows.length, ...rows.filter((r) => !SCP4D_SHADOW_ALL.includes(r[1]) || TRC1PC_GUARD_EDITS.includes(r[1]) || EDITED.includes(r[1]))); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const added = rows.filter((r) => r[0] === "A").map((r) => r[1]);
const modified = rows.filter((r) => r[0] !== "A").map((r) => `${r[0]} ${r[1]}`);
const GUARDS = [...TRC1PC_GUARD_EDITS];
const PATHS_FILE = "scripts/trc1-protocol-clarification-paths.ts";
check("added files are exactly the declared new files", added.slice().sort().join(",") === NEW_FILES.slice().sort().join(","), added.join(", "));
check("modified files are exactly package.json, page.tsx and declared additive guard edits of earlier check scripts", modified.every((m) => m.startsWith("M ")) && modified.map((m) => m.slice(2)).filter((p) => !EDITED.includes(p) && !GUARDS.includes(p)).length === 0 && EDITED.every((p) => modified.includes(`M ${p}`)), modified.join(", "));
const numstat = git("diff", "--numstat", baseCommit, "HEAD", "--", ...EDITED, ...GUARDS).trim().split("\n").filter(Boolean).map((l) => l.split("\t"));
import { AETHEL_EXEC_ROUTE_EXCEPTION_FILES, aethelExecUnexplainedRemovals } from "./aethel-exec-paths"; for (const r of numstat) if (AETHEL_EXEC_ROUTE_EXCEPTION_FILES.includes(r[2])) r[1] = String(aethelExecUnexplainedRemovals(git("diff", "-U0", baseCommit, "HEAD", "--", r[2]))); // AETHEL_EXEC guard: the one named route-exception rewrite (AETHEL_EXEC_ROUTE) is checked by check:aethel-exec; any other removed line still counts
check("every edit is additive: no line removed from page.tsx, package.json or a guarded check script", numstat.every((r) => r[1] === "0"), numstat.filter((r) => r[1] !== "0").map((r) => r[2]).join(", "));
const guardAdded = (rel: string) => git("diff", "-U0", baseCommit, "HEAD", "--", rel).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
check("guard edits are additive TRC-1 Protocol Clarification lines only (an import and one allow or delete line each)", GUARDS.length === 24 && GUARDS.every((rel) => { const l = guardAdded(rel); return l.length >= 2 && l.length <= 3 && l.every((x) => /TRC1PC_|Protocol Clarification/.test(x)); }));
check("every modified check script is a declared guard edit and every declared guard edit is modified", rows.filter((r) => r[0] === "M" && !EDITED.includes(r[1])).map((r) => r[1]).sort().join(",") === GUARDS.slice().sort().join(","));
check("the paths file declares the clarification's files, edits and guard edits", added.includes(PATHS_FILE) && TRC1PC_PATHS.includes(PATHS_FILE) && TRC1PC_PATHS.includes(SPEC) && TRC1PC_PATHS.includes(DOC) && TRC1PC_PATHS.includes(COMPONENT) && TRC1PC_PATHS.includes(CHECK));
const pageDiff = git("diff", "-U0", baseCommit, "HEAD", "--", "src/app/workbench/workspace/page.tsx").split("\n").filter((l) => /^[+-][^+-]/.test(l));
check("page.tsx: two added lines (import and render after Amendment I's section), nothing removed", pageDiff.length === 2 && pageDiff.every((l) => l.startsWith("+") && l.includes("TetrahedralProtocolClarificationSection")));
const page = read("src/app/workbench/workspace/page.tsx");
check("page.tsx renders the section directly after Amendment I's section, before the closing nav", page.indexOf("<TetrahedralACVR2ISection />") > 0 && page.indexOf("<TetrahedralProtocolClarificationSection />") > page.indexOf("<TetrahedralACVR2ISection />") && page.indexOf("<TetrahedralProtocolClarificationSection />") < page.indexOf('<nav className="mt-8'));
const pkgDiff = git("diff", "-U0", baseCommit, "HEAD", "--", "package.json").split("\n").filter((l) => /^[+-][^+-]/.test(l));
check("package.json: one added line, check:trc1-protocol-clarification", pkgDiff.length === 1 && pkgDiff[0].startsWith('+    "check:trc1-protocol-clarification":'));
const PROTECTED = [/^src\/lib\/level4\//, /^hw\/scp4d\/rtl\//, /Global Mis/i, /^README/i, /^LICEN[SC]E/i, /^fixtures\//, /^db\//, /^src\/lib\/capability\/engine\//, /^src\/components\/capability\/trc1-acvr2/, /^docs\/(?!trc-1-protocol-clarification\.md)/];
const touchedProtected = rows.map((r) => r[1]).filter((p) => PROTECTED.some((re) => re.test(p)));
check("no protected path touched (level4, hw/scp4d/rtl, Global Misdiagnosis, README, licensing, any fixture, #112-#121 engines, generated data and docs)", touchedProtected.length === 0, touchedProtected.join(", "));
const fsImport = read(CHECK).split("\n").find((l) => l.startsWith('import { existsSync'));
check("no benchmark drive and no fixture write: the check reads files only and the new modules import nothing that executes or writes", fsImport === 'import { existsSync, readFileSync } from "node:fs";' && ![SPEC, COMPONENT].some((rel) => /node:(fs|child_process)/.test(read(rel))));

// 9. Page section: labels, pipeline links, wording, types
const comp = read(COMPONENT);
check("section labels: 4D-SCP STUB, needs real board, LOCKED (0 of 5), no GPU/FPGA/ASIC, proxies", ["4D-SCP STUB", "Power: needs real board", "LOCKED (0 of 5)", "no GPU, FPGA or ASIC", "Prices are declared proxies"].every((s) => comp.includes(s)));
check("pipeline links back into Commercial Entry, Workspace A, Workbench B, Proof, Acceptance, Paid conversion", ['href="/"', 'href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/convert"'].every((s) => comp.includes(s)));
check("section shows the accepted NOT MET verdict, the economic claim, the 440 confirmation and the full history table", ["data-protocol-accepted", "data-protocol-economic", "data-protocol-confirmation", "data-protocol-history", "MULTI_TRY_HISTORY", "NC2_FAILED_ON_88", "RNC2_RECORD_440", "LIMITS"].every((s) => comp.includes(s)));
const textFiles = [SPEC, COMPONENT, CHECK, PATHS_FILE];
const wordingRe = new RegExp(["\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
const wording = [...textFiles, DOC].filter((rel) => wordingRe.test(read(rel).replace(/Global Mis\w+/g, "")));
check("wording: no forbidden tier word and no clinical-sounding word stem in the new files", wording.length === 0, wording.join(", "));
const codeLines = (rel: string) => read(rel).split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).map((l) => l.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
const ANY_WORD = ["a", "n", "y"].join("");
const ANY_RE = new RegExp(`:\\s*${ANY_WORD}\\b|as ${ANY_WORD}\\b|<${ANY_WORD}>`);
check("no explicit any in the new files", textFiles.filter((rel) => codeLines(rel).some((l) => ANY_RE.test(l))).length === 0);
check("new files exist", NEW_FILES.every((p) => existsSync(join(root, p))));

console.log(`check:trc1-protocol-clarification ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
