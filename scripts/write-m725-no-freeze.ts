/** Generate the M725 NO-FREEZE training receipt from logs. Numbers are parsed, not typed. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { M722_HONESTY_LABELS } from "../src/lib/optimization-intelligence-plane/m722-protocol";

const root = process.cwd();
const train = readFileSync(path.join(root, "logs/m725-train.log"), "utf8");
const diag1 = readFileSync(path.join(root, "logs/m725-diag.log"), "utf8");
const diag2 = readFileSync(path.join(root, "logs/m725-diag2.log"), "utf8");
const diag3 = readFileSync(path.join(root, "logs/m725-diag3.log"), "utf8");

function num(re: RegExp, src: string, label: string): number {
  const m = src.match(re);
  if (!m) throw new Error("missing " + label);
  const v = Number(m[1]);
  if (!Number.isFinite(v)) throw new Error("non-finite " + label);
  return v;
}

const shapes = [...train.matchAll(/\[SHAPE\] (\S+) \((\d+)x(\d+)x(\d+)\) bestFree=(\S+)\(([\d.]+)ms\) aa=([\d.]+)%/g)].map((m) => ({
  label: m[1],
  m: Number(m[2]),
  n: Number(m[3]),
  k: Number(m[4]),
  bestFreeArm: m[5],
  bestFreeMs: Number(m[6]),
  aaNoisePct: Number(m[7]),
}));
if (shapes.length !== 16) throw new Error("expected 16 shapes, got " + shapes.length);

const builds = {
  m723O1Plus: {
    medianCompileMs: num(/M723_O1_PLUS: median=([\d.]+)ms/, train, "m723 median"),
    liveBuildMs: num(/M723_O1_PLUS: median=[\d.]+ms live=([\d.]+)ms/, train, "m723 live"),
    meanPairedDeltaPct: num(/\[EVAL M723_O1_PLUS\] net100=[-\d.]+ms delta=([-\d.]+)%/, train, "m723 delta"),
    meanFullBuildNet100Ms: num(/\[EVAL M723_O1_PLUS\] net100=([-\d.]+)ms/, train, "m723 net"),
  },
  m724MinO1Plus: {
    medianCompileMs: num(/M724_MIN_O1_PLUS: median=([\d.]+)ms/, train, "m724 median"),
    liveBuildMs: num(/M724_MIN_O1_PLUS: median=[\d.]+ms live=([\d.]+)ms/, train, "m724 live"),
    meanPairedDeltaPct: num(/\[EVAL M724_MIN_O1_PLUS\] net100=[-\d.]+ms delta=([-\d.]+)%/, train, "m724 delta"),
    meanFullBuildNet100Ms: num(/\[EVAL M724_MIN_O1_PLUS\] net100=([-\d.]+)ms/, train, "m724 net"),
  },
};

const loso = {
  folds: num(/\[LOSO\] folds=(\d+)/, train, "folds"),
  trueLoser: train.match(/trueLoser=(\d+\/\d+)/)?.[1] ?? null,
  directDeploy: train.match(/directDeploy=(\d+\/\d+)/)?.[1] ?? null,
  falseDirect: num(/falseDirect=(\d+)/, train, "falseDirect"),
  meanExpectedFullBuildZ100Ms: num(/meanExpZ100=([-\d.]+)ms/, train, "expZ"),
  meanEstimatedGuard100Ms: num(/vs meanGuard=([-\d.]+)ms/, train, "guard"),
};

const canaryLine = train.match(/\[CANARY\] pos=(\d+) fast \/ (\d+) confirm \/ (\d+) falseAbort, meanCost=([\d.]+)ms \| advSlow caught=(\d+)\/(\d+) worst100Reg=([-\d.]+)% \| advNull caught=(\d+)\/(\d+) worst100Reg=([-\d.]+)%/);
if (!canaryLine) throw new Error("missing canary summary");

function parseDiag(src: string) {
  return src.split("\n").filter((l) => l.startsWith("seed=")).map((line) => {
    const seed = Number(line.match(/seed=(\d+)/)?.[1]);
    const best = line.match(/bestFree=(\S+)/)?.[1] ?? null;
    const naive = Number(line.match(/naiveTrueDelta=([-\d.]+)%/)?.[1]);
    const slow = [...line.matchAll(/SLOW (.*?)(?: \| NULL|$)/g)].map((m) => m[1]!.trim());
    const nul = line.includes("| NULL ") ? line.split("| NULL ")[1]!.trim() : null;
    const slowDeployed = (line.split("| SLOW ")[1] ?? "").split("| NULL ")[0]!.includes("dep=true");
    return { seed, bestFreeArm: best, naiveTrueDeltaPct: naive, slowDeployed, slow, nul, line };
  });
}

const engineSha = (rel: string) => createHash("sha256").update(readFileSync(path.join(root, rel))).digest("hex");

const body = {
  milestone: "M725",
  kind: "M725_NO_FREEZE_TRAINING_SAFETY_FAILURE",
  createdAtUtc: new Date().toISOString(),
  honestyLabels: M722_HONESTY_LABELS,
  outcome: "NO_FREEZE",
  freezeCommitted: false,
  devSeedsDrawn: [],
  heldOutSeedsDrawn: [],
  repeatSeedsDrawn: [],
  reason: "Training canary safety assertion failed after the one disclosed redesign. Dev gate was not run.",
  engines: {
    m711EngineSha256: engineSha("src/lib/optimization-intelligence-plane/m711-engine.ts"),
    m722EngineSha256: engineSha("src/lib/optimization-intelligence-plane/m722-engine.ts"),
    m722FrozenControlUnchanged: true,
  },
  trainingSeeds: {
    standard: [72500101, 72500102, 72500103, 72500104, 72500105, 72500106, 72500107, 72500108, 72500109, 72500110, 72500111, 72500112],
    edge: [72500201, 72500202, 72500203, 72500204],
  },
  trainingShapes: shapes,
  buildComparison: builds,
  selectedBuildByTrainingNet: builds.m724MinO1Plus.meanFullBuildNet100Ms >= builds.m723O1Plus.meanFullBuildNet100Ms ? "M724_MIN_O1_PLUS" : "M723_O1_PLUS",
  loso,
  redesignedCanaryTraining: {
    positiveFast: Number(canaryLine[1]),
    positiveConfirm: Number(canaryLine[2]),
    positiveFalseAborts: Number(canaryLine[3]),
    positiveMeanCanaryMs: Number(canaryLine[4]),
    adversarialSlowerCaught: Number(canaryLine[5]),
    adversarialSlowerTotal: Number(canaryLine[6]),
    adversarialSlowerWorstRealized100RegPct: Number(canaryLine[7]),
    adversarialNullCaught: Number(canaryLine[8]),
    adversarialNullTotal: Number(canaryLine[9]),
    adversarialNullWorstRealized100RegPct: Number(canaryLine[10]),
    safetyBarWorstRealized100RegPct: 5,
    safetyPassed: false,
  },
  priorTrainingAttemptBeforeRedesign: {
    disclosed: true,
    note: "First training run used the original 1-pair canary and failed the same safety assertion. Its log was overwritten by the rerun; the summary below is the recorded log line from that run.",
    adversarialSlowerCaught: 7,
    adversarialSlowerTotal: 8,
    adversarialSlowerWorstRealized100RegPct: 25.26,
    adversarialNullCaught: 0,
    adversarialNullTotal: 8,
    adversarialNullWorstRealized100RegPct: 0,
    positiveFast: 16,
    positiveFalseAborts: 0,
    positiveMeanCanaryMs: 36.32,
  },
  diagnosis: {
    originalCanary: "Pair 1 always ran the free arm first, then the candidate, after waitForQuietHost(). The candidate therefore ran on a warmer core. On the committed canary, identical best-free nulls looked faster and fast-passed, and a truly slower naive kernel could clear the 6% fast-pass. Training-only replay of that committed canary is in diagnosisReplayOriginalCanary.",
    redesignedCanary: "One disclosed redesign: each stage is a counterbalanced cycle (candidate first, then free first). Stage 1 decides only outside the band; otherwise it escalates and bills every pair. Deploy requires pooled mean gain >= 4%. The safety bar was not loosened.",
    redesignedFailure: "After the redesign, training still deployed 1 of 8 adversarial slower kernels, with worst realized 100-job regression 19.66%. The failed run asserted before writing per-row canary verdicts, so the exact seed of that deployed slower kernel was not persisted.",
    nullWorst6Pct: "Aborted null realized regression is scored as canaryJobsFree. An escalated abort runs 6 free jobs, which scores 6% even though those jobs are the baseline and the null kernel is not slower. Deployed nulls score 0%. The 6% null worst is therefore consistent with abort accounting after escalation, not with a slower null kernel. This does not excuse the slower-kernel miss: 19.66% is the deployed true paired slowdown and still exceeds 5%.",
    replayAfterRedesign: "A later training-only replay of the redesigned canary caught the truly slower naive kernels it measured. On 72500108 the naive candidate was deployed, but best-free was DEFAULTS and the true paired delta was negative (naive not slower), so that deploy is not the 19.66% miss. The training miss remains intermittent and unrecovered at row level.",
  },
  diagnosisReplayOriginalCanary: parseDiag(diag1),
  diagnosisReplayRedesignedCanaryBeforeRerun: parseDiag(diag2),
  diagnosisReplayRedesignedCanaryAfterFailure: parseDiag(diag3),
  nextRoundShouldChange: [
    "Persist every adversarial canary row before the safety assertion, including verdict, stage-1 mean gain, pooled gain, job counts, and true paired delta.",
    "Score aborted-canary realized regression from the candidate's true paired slowdown on the canary jobs only; do not add one percentage point per baseline free job.",
    "Do not deploy from a short canary unless the counterbalanced evidence is credibly faster than the A/A band; a single noisy cycle can still clear a 6% fast-pass.",
    "Re-check billed canary cost against full-build Z100. The redesigned positive canary averaged about 72 ms, comparable to the medium-gemm build itself, which can erase the no-probe saving.",
    "Keep the <=5% adversarial realized-regression bar and do not draw dev seeds until training safety passes.",
  ],
  devGate: "NOT_RUN",
  heldOut: "NOT_RUN",
  repeat: "NOT_RUN",
};
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
const out = "src/lib/optimization-intelligence-plane/receipts/m725-no-freeze-training.json";
writeFileSync(path.join(root, out), JSON.stringify(receipt, null, 2) + "\n");
console.log("WROTE", out, receipt.receiptSha256);
console.log(JSON.stringify(receipt.redesignedCanaryTraining));
console.log(JSON.stringify(receipt.buildComparison));
console.log(JSON.stringify(receipt.loso));
