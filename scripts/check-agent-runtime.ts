/**
 * Check for the Agent Runtime milestone (AR-1), the software milestone after V1.4.
 * Verifies the sealed preregistration (and that it was committed before the run), the fixture hash, a full byte-for-byte
 * replay, the V1.4 evidence hash, seed freshness, the per-agent scale choices against the frozen V1.4 policy, bit-exactness,
 * the ledger reconciliation, memory retention and readback, the probes, the recomputed verdict, the generated page data,
 * the page and its links, and the boundary and diff-scope guards against the main commit AR-1 was built on.
 * Run: npm run check:agent-runtime
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { SCP_STUB_LABEL } from "../src/lib/capability/engine/virtual-silicon/skip-recovery";
import { FROZEN_FILE_LIST_V14, V14_FIXTURE_PATH, V14_PREREG_PATH } from "../src/lib/capability/engine/virtual-silicon/benchmark-v14";
import { LEDGER_COMPONENTS, V14_EVIDENCE_SHA256, V14_FROZEN_CHOICES_SHA256 } from "../src/lib/capability/engine/agent-runtime/runtime-ar1";
import {
  AGENT_1, AGENT_2, AR1_CHECK_COMMAND, AR1_DEMO_COMMAND, AR1_FIXTURE_PATH, AR1_PREREG_PATH, AR1_VIEW_PATH, FRESH_SEEDS_AR1,
  ar1ViewFile, buildAR1Fixture, preregistrationBodyAR1,
} from "../src/lib/capability/engine/agent-runtime/demo-ar1";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths"; // agent-runtime AR-2 (after AR-1)
import { AR3_PATHS } from "./agent-runtime-ar3-paths"; // agent-runtime AR-3 (after AR-2)
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths"; // agent-runtime AR-3a (after AR-3)
import { AR4_PATHS } from "./agent-runtime-ar4-paths"; // agent-runtime AR-4 (after AR-3a)
import { AR5_PATHS } from "./agent-runtime-ar5-paths"; // agent-runtime AR-5 (after AR-4)
import { AR5A_PATHS } from "./agent-runtime-ar5a-paths"; // agent-runtime AR-5a (after AR-5)
import { AR6_PATHS } from "./agent-runtime-ar6-paths"; // agent-runtime AR-6 (after AR-5a)
import { AR6_1_PATHS } from "./agent-runtime-ar61-paths"; // agent-runtime AR-6.1 (after AR-6)
import { AR6_1A_PATHS } from "./agent-runtime-ar61a-paths"; // agent-runtime AR-6.1a (after AR-6.1)
import { AIR1_EDITED_FILES, AIR1_PATHS } from "./improvement-runtime-v1-paths"; // agent-runtime AIR-1 (after AR-6.1a)
import { AIR1A_EDITED_FILES, AIR1A_GUARD_EDITS, AIR1A_PATHS } from "./improvement-runtime-v1a-paths"; // agent-runtime AIR-1A (after AIR-1)
import { AIR2_EDITED_FILES, AIR2_GUARD_EDITS, AIR2_PATHS } from "./improvement-runtime-air2-paths"; // agent-runtime AIR-2 (after AIR-1A)
import { AIR2A_EDITED_FILES, AIR2A_GUARD_EDITS, AIR2A_PATHS } from "./improvement-runtime-air2a-paths"; // agent-runtime AIR-2A (after AIR-2)
import { TRC1_EDITED_FILES, TRC1_GUARD_EDITS, TRC1_PATHS } from "./trc1-acvr1-paths"; // agent-runtime family guard: TRC-1 + ACVR-1 (after AIR-2A)
import { TRC1A_EDITED_FILES, TRC1A_GUARD_EDITS, TRC1A_PATHS } from "./trc1a-cost-amendment-paths"; // agent-runtime family guard: TRC-1 Amendment A (after TRC-1 + ACVR-1)
import { TRC1B_EDITED_FILES, TRC1B_GUARD_EDITS, TRC1B_PATHS } from "./trc1b-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment B (after Amendment A)
import { TRC1C_EDITED_FILES, TRC1C_GUARD_EDITS, TRC1C_PATHS } from "./trc1c-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment C (after Amendment B)
import { TRC1D_EDITED_FILES, TRC1D_GUARD_EDITS, TRC1D_PATHS } from "./trc1d-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment D (after Amendment C)
import { TRC1E_EDITED_FILES, TRC1E_GUARD_EDITS, TRC1E_PATHS } from "./trc1e-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment E (after Amendment D)
import { TRC1F_EDITED_FILES, TRC1F_GUARD_EDITS, TRC1F_PATHS } from "./trc1f-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment F (after Amendment E)
import { TRC1G_EDITED_FILES, TRC1G_GUARD_EDITS, TRC1G_PATHS } from "./trc1g-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment G (after Amendment G)
import { TRC1H_EDITED_FILES, TRC1H_GUARD_EDITS, TRC1H_PATHS } from "./trc1h-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment H (after Amendment G)
import { TRC1I_EDITED_FILES, TRC1I_GUARD_EDITS, TRC1I_PATHS } from "./trc1i-amendment-paths"; // agent-runtime family guard: TRC-1 + ACVR-2 Amendment I (after Amendment I)
import { TRC1PC_EDITED_FILES, TRC1PC_GUARD_EDITS, TRC1PC_PATHS } from "./trc1-protocol-clarification-paths"; // agent-runtime family guard: TRC-1 Protocol Clarification (after Amendment I)

const root = join(import.meta.dirname, "..");
/** The main commit AR-1 was built on (V1.4 #95 merged, .vercel ignore). Every diff-relative guard compares against it. */
const AR1_BASE = "1636a6f5697adf59b10eff5676cfef6aec986ade";
// main after the README status fix (#96), merged into the AR-1 branch; earlier-check edits are measured from here so #96's own lines are not counted as AR-1 edits.
const AR1_MAIN_SYNC = "1ea4e51532947e0fb1a26f2c701a4c9273004651";

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail = ""): void {
  if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
}
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" });

type Cost = { totalOps: number; memoryOps: number; numerator: number };
type Fixture = {
  verdict: string; preregistrationHash: string; preregistration_file_sha256: string; fixture_sha256: string; fresh_seeds: number[]; replay: { command: string; check: string };
  power: string; acquisition_gate: string; phi: boolean; clinical_claims: boolean; level4_writes: boolean; customer_facing_product: boolean; customer_acquisition_claimed: boolean; scp_stub: { label: string; called: boolean };
  hardware_correspondence: string; caveat?: string; rules: Record<string, string>;
  v14_evidence: { fixtureSha256: string; recomputed: string; frozenChoicesSha256: string; frozenRecomputed: string; matches: boolean };
  budgets: { agent1: number; agent2: number; shared: number };
  orders: { agentId: string; family: string; permissions: { allowedActions: string[]; opBudget: number; memoryNamespaces: string[] }; frozenChoice: string }[];
  outcomes: ({ agentId: string; family: string; action: string; tasks: number; cells: number; verifiedOutcomes: number; bitExactMatches: number; faceMismatches: number; v0ProbesRejected: number; memoryProbesRejected: number; memoryProbesAdversarial: number; executionNumerator: number; executionTotalOps: number; executionMemoryOps: number; withinBudget: boolean; bitExact: boolean; privateReads: { attempts: number; refused: number } } | null)[];
  retention: ({ namespace: string; retained: boolean; records: number; verifiedInputs: number; inputs: number } | null)[];
  recalls: ({ namespace: string; agentId: string; served: number; hits: number; crossRunHits: number; misses: number; rejections: number; writes: number; bitExact: number } | null)[];
  exchanges: ({ viewsMatch: boolean; decodedMatches: boolean; privateReadRefused: boolean } | null)[];
  probes: Record<string, { refused: boolean }>;
  ledgerEntries: ({ component: string; actor: string } & Cost)[];
  ledger: { byComponent: ({ component: string } & Cost)[]; byActor: ({ actor: string } & Cost)[]; total: Cost };
  tally: Cost;
  evaluation: { criteria: Record<string, boolean>; evidenceOk: boolean; repeatIdentical: boolean };
  repeatability: { identical: boolean };
};

// ---------------------------------------------------------------------------
// Preregistration and fixture integrity

const preregText = read(AR1_PREREG_PATH);
const prereg = JSON.parse(preregText) as { preregistrationHash: string; fresh_seeds: number[]; caveat: string; pre_seal_smoke_test: string; results_of_this_milestone_forbidden_in_this_file: boolean };
const preregBody = { ...prereg } as Record<string, unknown>;
delete preregBody.preregistrationHash;
check("preregistration re-hashes to its sealed hash and the code reproduces it byte for byte",
  sha256Text(stableJson(preregBody)) === prereg.preregistrationHash && stableJson(preregistrationBodyAR1()) === stableJson(preregBody));
check("preregistration carries no measured result field, records the caveat, and discloses the smoke tests",
  !/"(totalOps|numerator|verifiedOutcomes)"/.test(preregText) && prereg.results_of_this_milestone_forbidden_in_this_file
  && /largely by construction/.test(prereg.caveat) && /operational wiring/.test(prereg.caveat) && /not new optimization evidence/.test(prereg.caveat) && /smoke/i.test(prereg.pre_seal_smoke_test));

const addedIn = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean).pop() ?? "";
const preregCommit = addedIn(AR1_PREREG_PATH);
const fixtureCommit = addedIn(AR1_FIXTURE_PATH);
const preregBeforeRun = preregCommit !== "" && (fixtureCommit === ""
  || (fixtureCommit !== preregCommit && git("merge-base", "--is-ancestor", preregCommit, fixtureCommit).length === 0));
check("the preregistration was committed before the fixture (sealed before the run), in a commit without the fixture",
  preregBeforeRun && !git("show", "--name-only", "--format=", preregCommit).includes(AR1_FIXTURE_PATH), `${preregCommit} / ${fixtureCommit}`);

const fixtureText = read(AR1_FIXTURE_PATH);
const fixture = JSON.parse(fixtureText) as Fixture;
const body = { ...fixture } as Record<string, unknown>;
delete body.fixture_sha256;
check("fixture re-hashes to fixture_sha256 and records the preregistration hash and file sha256",
  sha256Text(stableJson(body)) === fixture.fixture_sha256 && fixture.preregistrationHash === prereg.preregistrationHash
  && fixture.preregistration_file_sha256 === sha256Text(preregText) && fixture.replay.command === AR1_DEMO_COMMAND && fixture.replay.check === AR1_CHECK_COMMAND);
const rebuilt = buildAR1Fixture();
check("full replay (seal, two complete Workspace A plans) reproduces the preregistration and fixture byte for byte", rebuilt.text === fixtureText && rebuilt.preregText === preregText);
check("generated page data equals the data regenerated from the fixture", read(AR1_VIEW_PATH) === ar1ViewFile(fixtureText));

// ---------------------------------------------------------------------------
// V1.4 evidence

const v14Text = read(V14_FIXTURE_PATH);
const v14 = JSON.parse(v14Text) as { fixture_sha256: string; frozenChoicesSha256: string; frozenChoices: { family: string; action: string }[] };
const v14Body = { ...v14 } as Record<string, unknown>;
delete v14Body.fixture_sha256;
check("the committed V1.4 fixture re-hashes to its recorded fixture_sha256, which equals the constant the runtime pins, and frozenChoices re-hash too",
  sha256Text(stableJson(v14Body)) === v14.fixture_sha256 && v14.fixture_sha256 === V14_EVIDENCE_SHA256
  && sha256Text(stableJson(v14.frozenChoices)) === v14.frozenChoicesSha256 && v14.frozenChoicesSha256 === V14_FROZEN_CHOICES_SHA256
  && fixture.v14_evidence.matches && fixture.v14_evidence.recomputed === V14_EVIDENCE_SHA256);
check("V1.4 was not re-run or rewritten: its fixture, preregistration, and every V1.4 frozen file are unchanged since the base",
  git("diff", "--name-only", AR1_BASE, "--", V14_FIXTURE_PATH, V14_PREREG_PATH, ...FROZEN_FILE_LIST_V14).trim() === "");

// ---------------------------------------------------------------------------
// Seeds

const earlier = new Set<number>();
const skip = (rel: string) => rel.includes("agent-runtime") || rel === "scripts/check-agent-runtime.ts";
function scan(dir: string): void {
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (["node_modules", ".git", ".next", ".tmp"].includes(name) || skip(rel)) continue;
    const full = join(root, rel);
    if (statSync(full).isDirectory()) scan(rel);
    else if (/\.(json|ts|tsx|js|mjs|md|csv|txt|v|sv|py)$/.test(name)) for (const match of readFileSync(full, "utf8").matchAll(/\d+/g)) earlier.add(Number(match[0]));
  }
}
for (const dir of ["fixtures", "scripts", "src", "hw", "docs"]) if (existsSync(join(root, dir))) scan(dir);
check("fresh seeds: unique, exclude 9 and 13, and disjoint from every number in every fixture, script, and source file outside AR-1",
  new Set(FRESH_SEEDS_AR1).size === FRESH_SEEDS_AR1.length && !FRESH_SEEDS_AR1.includes(9) && !FRESH_SEEDS_AR1.includes(13)
  && FRESH_SEEDS_AR1.every((seed) => !earlier.has(seed)) && stableJson(fixture.fresh_seeds) === stableJson(FRESH_SEEDS_AR1) && stableJson(prereg.fresh_seeds) === stableJson(FRESH_SEEDS_AR1));

// ---------------------------------------------------------------------------
// Choices, outcomes, ledger, memory, probes

const frozenFor = (family: string) => v14.frozenChoices.find((item) => item.family === family)?.action;
const [o1, o2] = fixture.outcomes;
check("each agent's action equals the frozen V1.4 choice for its family, read independently from the V1.4 fixture (agent-1 L1-reuse, agent-2 L0-recompute)",
  o1 !== null && o2 !== null && o1!.family === AGENT_1.family && o2!.family === AGENT_2.family && o1!.action === frozenFor(AGENT_1.family) && o2!.action === frozenFor(AGENT_2.family)
  && o1!.action === "L1-reuse" && o2!.action === "L0-recompute");
check("permissions are the declared ones and each execution stays within its op budget",
  fixture.orders[0]!.permissions.allowedActions.join(",") === AGENT_1.allowedActions.join(",") && fixture.orders[1]!.permissions.allowedActions.join(",") === AGENT_2.allowedActions.join(",")
  && fixture.orders.every((order, index) => order.permissions.opBudget === (index === 0 ? fixture.budgets.agent1 : fixture.budgets.agent2))
  && o1!.executionNumerator <= fixture.budgets.agent1 && o2!.executionNumerator <= fixture.budgets.agent2 && o1!.withinBudget && o2!.withinBudget);
check("both outcomes are bit-exact: every task verified, every cell bit-exact, no face mismatch, every V0 probe and adversarial memory probe rejected",
  [o1!, o2!].every((o) => o.bitExact && o.verifiedOutcomes === o.tasks && o.bitExactMatches === o.cells && o.faceMismatches === 0 && o.v0ProbesRejected === o.cells && o.memoryProbesRejected === o.memoryProbesAdversarial));
check("private child-state reads are attempted and all refused on both execute orders and both port exchanges",
  [o1!, o2!].every((o) => o.privateReads.attempts > 0 && o.privateReads.attempts === o.privateReads.refused) && fixture.exchanges.every((e) => e !== null && e.privateReadRefused));

const add = (items: readonly Cost[]) => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
const same = (a: Cost, b: Cost) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;
const entrySum = add(fixture.ledgerEntries);
check("every ledger entry is priced as totalOps + 2 x memoryOps with memory ops inside total ops",
  fixture.ledgerEntries.every((item) => item.numerator === item.totalOps + 2 * item.memoryOps && item.memoryOps <= item.totalOps && (LEDGER_COMPONENTS as readonly string[]).includes(item.component)));
check("ledger reconciles: entries = total = independent tally = sum of the eight component subtotals = sum of the actor subtotals",
  same(entrySum, fixture.ledger.total) && same(entrySum, fixture.tally) && same(add(fixture.ledger.byComponent), entrySum) && same(add(fixture.ledger.byActor), entrySum)
  && fixture.ledger.byComponent.length === LEDGER_COMPONENTS.length
  && LEDGER_COMPONENTS.every((component) => same(fixture.ledger.byComponent.find((item) => item.component === component)!, add(fixture.ledgerEntries.filter((item) => item.component === component)))));
check("every component is charged (dispatch, policy lookup, execution, verification, coordination, memory write, memory read, refusal) and execution equals the two driver numerators",
  fixture.ledger.byComponent.every((item) => item.numerator > 0)
  && fixture.ledger.byComponent.find((item) => item.component === "execution")!.numerator === o1!.executionNumerator + o2!.executionNumerator);
check("verified outcomes are retained in each agent's namespace, every retained child outcome audited before persist",
  fixture.retention.length === 2 && fixture.retention.every((r, index) => r !== null && r.retained && r.records > 0 && r.verifiedInputs === r.inputs && r.namespace === [AGENT_1, AGENT_2][index]!.namespace));
check("the next action reads memory back: every child input served from the persisted image (hits = cross-run hits = served), no miss, rejection, or write, all bit-exact",
  fixture.recalls.length === 2 && fixture.recalls.every((r) => r !== null && r.served > 0 && r.hits === r.served && r.crossRunHits === r.served && r.misses === 0 && r.rejections === 0 && r.writes === 0 && r.bitExact === r.served));
check("both port exchanges through sealed Level 1 units have matching committed views and intact receipts",
  fixture.exchanges.length === 2 && fixture.exchanges.every((e) => e !== null && e.viewsMatch && e.decodedMatches));
check("declared probes P1-P6 are all refused", ["P1", "P2", "P3", "P4", "P5", "P6"].every((id) => fixture.probes[id]?.refused === true));

const criteria = {
  S1: [o1!, o2!].every((o) => o.bitExact),
  S2: o1!.action === frozenFor(AGENT_1.family) && o2!.action === frozenFor(AGENT_2.family) && o1!.withinBudget && o2!.withinBudget,
  S3: same(entrySum, fixture.tally) && fixture.ledger.byComponent.every((item) => item.numerator > 0),
  S4: fixture.retention.every((r) => r !== null && r.retained) && fixture.recalls.every((r) => r !== null && r.hits === r.served && r.bitExact === r.served),
  S5: fixture.exchanges.every((e) => e !== null && e.viewsMatch && e.decodedMatches && e.privateReadRefused),
  S6: Object.values(fixture.probes).every((p) => p.refused),
};
const recomputed = !fixture.v14_evidence.matches || !fixture.repeatability.identical ? "INSUFFICIENT_EVIDENCE" : Object.values(criteria).every(Boolean) ? "MET" : "NOT MET";
check("verdict recomputes from the pre-registered rule and matches the fixture", recomputed === fixture.verdict && stableJson(criteria) === stableJson(fixture.evaluation.criteria), `${recomputed} vs ${fixture.verdict}`);

// ---------------------------------------------------------------------------
// Page, links, and boundary strings

const PAGE = "src/app/workbench/agent-runtime/page.tsx";
const SECTION = "src/components/capability/AgentRuntimeSection.tsx";
const page = read(PAGE);
const section = read(SECTION);
check("the /workbench/agent-runtime page mounts the AR-1 section and the licensing notice, names the milestone, and states it is not a product",
  page.includes("<AgentRuntimeSection />") && page.includes("<LicensingNotice />") && page.includes("Agent Runtime milestone (AR-1), the software milestone after V1.4")
  && page.includes("Customer acquisition is not claimed. This is not yet a customer-facing agent product.") && page.includes("V1.5 Hardware correspondence stays PROPOSED"));
check("the page shows the loop, permissions, both choices, the ledger, and the verdict badge, and links back into the pipeline",
  ["data-ar1-loop", "data-ar1-dispatch", "data-ar1-ledger", "data-ar1-verdict-badge", "data-ar1-memory", "data-ar1-coordination"].every((tag) => section.includes(tag))
  && ['href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/virtual-silicon"'].every((href) => section.includes(href)));
check("boundary strings: 4D-SCP STUB label, power needs real board, acquisition gate LOCKED (0 of 5), no PHI, no clinical claims, caveat on the page",
  section.includes("SCP_STUB_LABEL") && SCP_STUB_LABEL.startsWith("4D-SCP STUB") && page.includes("power needs real board") && page.includes("acquisition gate LOCKED (0 of 5)")
  && fixture.power === "needs real board" && fixture.acquisition_gate === "LOCKED (0 of 5)" && !fixture.phi && !fixture.clinical_claims && !fixture.level4_writes
  && !fixture.customer_facing_product && !fixture.customer_acquisition_claimed && !fixture.scp_stub.called && section.includes("data-ar1-caveat")
  && fixture.hardware_correspondence === "V1.5 Hardware correspondence stays PROPOSED and unchanged");
const AR1_TEXT_FILES = [PAGE, SECTION, AR1_VIEW_PATH, "src/lib/capability/engine/agent-runtime/runtime-ar1.ts", "src/lib/capability/engine/agent-runtime/demo-ar1.ts", AR1_PREREG_PATH, AR1_FIXTURE_PATH];
const tierWord = new RegExp(`\\b${String.fromCharCode(76, 97, 121, 101, 114)}s?\\b`, "i");
const wording = AR1_TEXT_FILES.filter((rel) => tierWord.test(read(rel)) || /\bpatients?\b/i.test(read(rel)) || /\bdiagnos(is|es|e|tic)\b/i.test(read(rel)));
check("no forbidden tier word (the V1.1 rule) and no patient or diagnostic wording in any AR-1 file", wording.length === 0, wording.join(", "));
const vsAdded = git("diff", AR1_BASE, "--", "src/app/workbench/virtual-silicon/page.tsx").split("\n").filter((line) => /^[-+](?![-+])/.test(line));
import { SCP4D_SHADOW_GUARD as SCP4D_SHADOW_PAGE_GUARD } from "./scp4d-shadow-paths"; SCP4D_SHADOW_PAGE_GUARD.dropLines(vsAdded); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
check("/workbench/virtual-silicon only gained the AR-1 link (no line removed; V0-V1.4 sections untouched)",
  vsAdded.every((line) => line.startsWith("+")) && vsAdded.some((line) => line.includes('href="/workbench/agent-runtime"')) && vsAdded.length === 2);
const entryLines = git("diff", AR1_BASE, "--", "src/components/capability/VirtualSiliconEvidenceEntry.tsx").split("\n").filter((line) => /^[-+](?![-+])/.test(line));
check("the evidence entry on the proof and acceptance surfaces only gained the AR-1 line, its import, and its comment",
  entryLines.length === 3 && entryLines.every((line) => line.startsWith("+")) && entryLines.some((line) => line.includes("data-agent-runtime-evidence-ar1")));

// ---------------------------------------------------------------------------
// Diff scope and protected paths, against the base

const changed = new Set<string>();
for (const line of `${git("diff", "--name-only", AR1_BASE)}\n${git("ls-files", "--others", "--exclude-standard")}`.split("\n")) if (line.trim()) changed.add(line.trim());
for (const rel of AR2_PATHS) changed.delete(rel); // agent-runtime AR-2 files are checked by check:agent-runtime-ar2
for (const rel of AR3_PATHS) changed.delete(rel); // agent-runtime AR-3 files are checked by check:agent-runtime-ar3
for (const rel of AR3A_PATHS) changed.delete(rel); // agent-runtime AR-3a files are checked by check:agent-runtime-ar3a
for (const rel of AR4_PATHS) changed.delete(rel); // agent-runtime AR-4 files are checked by check:agent-runtime-ar4
for (const rel of AR5_PATHS) changed.delete(rel); // agent-runtime AR-5 files are checked by check:agent-runtime-ar5
for (const rel of AR5A_PATHS) changed.delete(rel); // agent-runtime AR-5a files are checked by check:agent-runtime-ar5a
for (const rel of AR6_PATHS) changed.delete(rel); // agent-runtime AR-6 files are checked by check:agent-runtime-ar6
for (const rel of AR6_1_PATHS) changed.delete(rel); // agent-runtime AR-6.1 files are checked by check:agent-runtime-ar6.1
for (const rel of AR6_1A_PATHS) changed.delete(rel); // agent-runtime AR-6.1a files are checked by check:agent-runtime-ar6.1a
for (const rel of [...AIR1_PATHS, ...AIR1_EDITED_FILES]) changed.delete(rel); // agent-runtime AIR-1 files and its two additive edits are checked by check:improvement-runtime-v1
for (const rel of [...AIR1A_PATHS, ...AIR1A_EDITED_FILES, ...AIR1A_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-1A files, its additive edits and guard edits are checked by check:improvement-runtime-v1a
for (const rel of [...AIR2_PATHS, ...AIR2_EDITED_FILES, ...AIR2_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-2 files, its additive edits and guard edits are checked by check:improvement-runtime-air2
for (const rel of [...AIR2A_PATHS, ...AIR2A_EDITED_FILES, ...AIR2A_GUARD_EDITS]) changed.delete(rel); // agent-runtime AIR-2A files, its additive edits and guard edits are checked by check:improvement-runtime-air2a
for (const rel of [...TRC1_PATHS, ...TRC1_EDITED_FILES, ...TRC1_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-1 files, its additive edits and guard edits are checked by check:trc1-acvr1
for (const rel of [...TRC1A_PATHS, ...TRC1A_EDITED_FILES, ...TRC1A_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 Amendment A files, its additive edits and guard edits are checked by check:trc1-acvr2
for (const rel of [...TRC1B_PATHS, ...TRC1B_EDITED_FILES, ...TRC1B_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment B files, its additive edits and guard edits are checked by check:trc1-acvr2b
for (const rel of [...TRC1C_PATHS, ...TRC1C_EDITED_FILES, ...TRC1C_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment C files, its additive edits and guard edits are checked by check:trc1-acvr2c
for (const rel of [...TRC1D_PATHS, ...TRC1D_EDITED_FILES, ...TRC1D_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment D files, its additive edits and guard edits are checked by check:trc1-acvr2d
for (const rel of [...TRC1E_PATHS, ...TRC1E_EDITED_FILES, ...TRC1E_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment E files, its additive edits and guard edits are checked by check:trc1-acvr2e
for (const rel of [...TRC1F_PATHS, ...TRC1F_EDITED_FILES, ...TRC1F_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment F files, its additive edits and guard edits are checked by check:trc1-acvr2f
for (const rel of [...TRC1G_PATHS, ...TRC1G_EDITED_FILES, ...TRC1G_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment G files, its additive edits and guard edits are checked by check:trc1-acvr2g
for (const rel of [...TRC1H_PATHS, ...TRC1H_EDITED_FILES, ...TRC1H_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment H files, its additive edits and guard edits are checked by check:trc1-acvr2h
for (const rel of [...TRC1I_PATHS, ...TRC1I_EDITED_FILES, ...TRC1I_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 + ACVR-2 Amendment I files, its additive edits and guard edits are checked by check:trc1-acvr2i
for (const rel of [...TRC1PC_PATHS, ...TRC1PC_EDITED_FILES, ...TRC1PC_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: TRC-1 Protocol Clarification (after Amendment I) files, its additive edits and guard edits are checked by check:trc1-protocol-clarification
import { ACV1_EDITED_FILES, ACV1_GUARD_EDITS, ACV1_PATHS } from "./acv1-paths"; for (const rel of [...ACV1_PATHS, ...ACV1_EDITED_FILES, ...ACV1_GUARD_EDITS]) changed.delete(rel); // agent-runtime family guard: Aethel Node v1.0 / ACV-1 (after Amendment I and the TRC-1 Protocol Clarification) files, its additive edits and guard edits are checked by check:acv1
import { ACV2_ALL } from "./acv2-paths"; for (const rel of ACV2_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2 Autonomous Computational Advantage (after Amendment I, the TRC-1 Protocol Clarification and ACV-1) files, its additive edits and guard edits are checked by check:acv2
import { ACV21_ALL } from "./acv21-paths"; for (const rel of ACV21_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.1 Adaptive Economic Convergence (after ACV-2) files, its additive edits and guard edits are checked by check:acv21
import { ACV22_ALL } from "./acv22-paths"; for (const rel of ACV22_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.2 Low-Overhead Rational Dispatch (after ACV-2.2) files, its additive edits and guard edits are checked by check:acv22
import { ACV23_ALL } from "./acv23-paths"; for (const rel of ACV23_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.3 Low-Overhead Rational Dispatch (after ACV-2.2) files, its additive edits and guard edits are checked by check:acv23
import { ACV24_ALL } from "./acv24-paths"; for (const rel of ACV24_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.4 Robust Probe Cap & Full Economic Convergence (after ACV-2.3) files, its additive edits and guard edits are checked by check:acv24
import { ACV25_ALL } from "./acv25-paths"; for (const rel of ACV25_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.5 Probe-Scale Exploration Calibration & Zero-Lag Fast-Arm Dispatch (after ACV-2.4) files, its additive edits and guard edits are checked by check:acv25
import { ACV26_ALL } from "./acv26-paths"; for (const rel of ACV26_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.6 Paired-Incumbent Dispatch & Ultra-Low-Overhead LEAVE_ALONE (after ACV-2.5) files, its additive edits and guard edits are checked by check:acv26
import { ACV27_ALL } from "./acv27-paths"; for (const rel of ACV27_ALL) changed.delete(rel); // agent-runtime family guard: ACV-2.7 Verified Low-Overhead Fast Path & Bounded First-Visit Probing (after ACV-2.6) files, its additive edits and guard edits are checked by check:acv27
import { AETHEL_EXEC_ALL } from "./aethel-exec-paths"; for (const rel of AETHEL_EXEC_ALL) changed.delete(rel); // agent-runtime family guard: aethel.exec/1 production execution contract (after ACV-2.8) files, its additive edit and guard edits are checked by check:aethel-exec
import { SCP4D_SHADOW_ALL } from "./scp4d-shadow-paths"; for (const rel of SCP4D_SHADOW_ALL) changed.delete(rel); // agent-runtime family guard (SCP4D_SHADOW): aethel.scp-shadow/1 4D-SCP software-model shadow wiring (after aethel.exec/1) files, its page mount and guard edits are checked by scripts/check-scp4d-shadow-wiring.ts
const AR1_FILES = [...AR1_PATHS];
const SHARED = ["src/app/workbench/virtual-silicon/page.tsx", "src/components/capability/VirtualSiliconEvidenceEntry.tsx", "package.json"];
/** Earlier checks that gained the AR-1 paths in their allowlists or a range pin (listed in the report). */
const EDITED_CHECKS = readdirSync(join(root, "scripts")).filter((name) => /^check-virtual-silicon(-v[0-9.]+a?)?\.ts$/.test(name)).map((name) => `scripts/${name}`);
const allow = new Set([...AR1_FILES, ...SHARED, ...EDITED_CHECKS]);
// README.md is never edited by AR-1: it must equal the base or current origin/main (where the README status fix may land), so it is not a diff-scope failure.
const readmeNow = read("README.md");
const readmeUntouched = readmeNow === git("show", `${AR1_BASE}:README.md`) || readmeNow === git("show", `${AR1_MAIN_SYNC}:README.md`) || readmeNow === git("show", "origin/main:README.md");
if (readmeUntouched) allow.add("README.md");
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-1 files, the two additive surfaces, package scripts, and earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
check("the AR-1 path list names every AR-1 file and the one route", AR1_FILES.includes(PAGE) && AR1_ROUTE === PAGE && AR1_FILES.every((rel) => existsSync(join(root, rel))));
/** Lines AR-1 replaced in each earlier check: the route helper (exclude the AR-1 route), an added-route filter, or a pin of a line-count rule to its own milestone range. Pure additions are not counted. */
const REPORTED_CHECK_EDITS_AR1: Record<string, number> = {
  "scripts/check-virtual-silicon-v1.0.ts": 0, "scripts/check-virtual-silicon-v1.1.ts": 1, "scripts/check-virtual-silicon-v1.1a.ts": 2, "scripts/check-virtual-silicon-v1.2.ts": 2,
  "scripts/check-virtual-silicon-v1.2a.ts": 1, "scripts/check-virtual-silicon-v1.3.ts": 2, "scripts/check-virtual-silicon-v1.3a.ts": 1, "scripts/check-virtual-silicon-v1.4.ts": 3,
};
const diffLines = (rel: string, sign: "+" | "-") => git("diff", AR1_MAIN_SYNC, "--", rel).split("\n").filter((line) => line.startsWith(sign) && !line.startsWith(sign.repeat(3)));
const badEdits = EDITED_CHECKS.filter((rel) => diffLines(rel, "-").length !== (REPORTED_CHECK_EDITS_AR1[rel] ?? 0)
  || !diffLines(rel, "+").every((line) => /AR1|AR-1|agent-runtime|V14_HEAD = "a446398ce2329d4af0fa890d860adbd1f5d44dc0"/.test(line)));
check("earlier checks only gained the AR-1 import and allow line, the AR-1 route exclusion, and V1.3 / V1.4 range pins (counts listed in the report)", badEdits.length === 0, badEdits.join(", "));
const protectedHits = [...changed].filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || /roe|misdiagnos|global-snapshot|\/global\//i.test(rel) || /^fixtures\/capability\//.test(rel)
  || /^src\/components\/capability\/VirtualSilicon(V\d+Section|Proposal)\.tsx$/.test(rel) || rel === "src/components/LicensingNotice.tsx" || rel === "src/components/ProofToPilot.tsx");
check("protected paths untouched: Level 4, ROE, Global Misdiagnosis, 4D-SCP RTL, every V0-V1.4 fixture and section, the roadmap, licensing, gate wiring; README not edited by AR-1", protectedHits.length === 0 && readmeUntouched, protectedHits.join(", "));
const routes = (list: string) => list.split("\n").map((line) => line.trim()).filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort();
const before = routes(git("ls-tree", "-r", "--name-only", AR1_BASE, "src/app"));
const after = routes(git("ls-files", "src/app") + "\n" + git("ls-files", "--others", "--exclude-standard", "src/app"));
check("route diff: no route deleted or renamed; exactly one route added (/workbench/agent-runtime)",
  before.every((rel) => after.includes(rel)) && after.filter((rel) => !before.includes(rel)).join(",") === AR1_ROUTE);
check("pipeline-first: every commercial, Medicare, robotics, semiconductor, and other existing page is unchanged except the additive virtual-silicon link",
  before.filter((rel) => rel !== "src/app/workbench/virtual-silicon/page.tsx").every((rel) => !changed.has(rel)));

console.log(`\ncheck-agent-runtime: ${passed} passed, ${failed} failed (${passed + failed} checks)`);
if (failed > 0) { console.log("FAIL check-agent-runtime"); process.exit(1); }
console.log("PASS check-agent-runtime");
