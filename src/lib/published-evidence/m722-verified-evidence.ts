import paired from "@/lib/optimization-intelligence-plane/receipts/m722-paired-savings-derived.json";
import protocol from "@/lib/optimization-intelligence-plane/receipts/m722-protocol.json";
import heldout from "@/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout.json";
import repeat from "@/lib/optimization-intelligence-plane/receipts/m722-sealed-heldout-repeat.json";
import replication1 from "@/lib/optimization-intelligence-plane/receipts/m722-replication-seed1.json";
import replication2 from "@/lib/optimization-intelligence-plane/receipts/m722-replication-seed2.json";
import prereg from "@/lib/optimization-intelligence-plane/receipts/m722-replication-preregistration.json";
import aa from "@/lib/optimization-intelligence-plane/receipts/m722-v21-aa-calibration.json";
import aa1 from "@/lib/optimization-intelligence-plane/receipts/m722-v21-aa-calibration-attempt-1-failed.json";
import aa2 from "@/lib/optimization-intelligence-plane/receipts/m722-v21-aa-calibration-attempt-2-inconclusive.json";
import h713 from "@/lib/optimization-intelligence-plane/receipts/m713-sealed-heldout.json";
import h714 from "@/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout.json";
import h715 from "@/lib/optimization-intelligence-plane/receipts/m715-sealed-heldout.json";
import h716 from "@/lib/optimization-intelligence-plane/receipts/m716-sealed-heldout-repeat.json";
import h718 from "@/lib/optimization-intelligence-plane/receipts/m718-m717-replication-seed2.json";
import h717 from "@/lib/optimization-intelligence-plane/receipts/m717-sealed-heldout.json";
import h719 from "@/lib/optimization-intelligence-plane/receipts/m718-sealed-heldout.json";
import h719r from "@/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed1.json";
import h720 from "@/lib/optimization-intelligence-plane/receipts/m720-replication-seed2.json";
import h721 from "@/lib/optimization-intelligence-plane/receipts/m721-replication-seed2.json";

export const M722_RECEIPT_DIR = "src/lib/optimization-intelligence-plane/receipts";
export const M722_GITHUB = "https://github.com/ecmccready/shiyan-dap";

export const M722_PAIRED_SAVINGS_FILE = "m722-paired-savings-derived.json";

const rangeText = (min: number, max: number): string =>
  min === max ? min.toFixed(2) + "%" : min.toFixed(2) + "–" + max.toFixed(2) + "%";

export const M722_SAVINGS_COLUMN = "Paired per-job saving (deployed wins)";

export const M722_RECEIPT_FILES = [
  "m722-protocol.json",
  "m722-sealed-heldout.json",
  "m722-sealed-heldout-repeat.json",
  "m722-replication-seed1.json",
  "m722-replication-seed2.json",
  "m722-replication-preregistration.json",
  "m722-v21-aa-calibration.json",
] as const;

export type EvidencePart = string | { text: string; path?: string; commit?: string; code?: boolean };

const shortLength = 8;

function ensure(condition: boolean, message: string): void {
  if (!condition) throw new Error("M722 published evidence: " + message);
}

const receipt = (text: string, file: string): EvidencePart => ({
  text,
  path: M722_RECEIPT_DIR + "/" + file,
});

const file = (name: string): EvidencePart => receipt(name, name);

const commit = (sha: string): EvidencePart => ({
  text: sha.slice(0, shortLength),
  commit: sha,
  code: true,
});

export function buildM722Evidence() {
  const runs = [
    { stage: "Held-out", name: "m722-sealed-heldout.json", data: heldout as typeof heldout & { preregistrationCommitSha?: string } },
    { stage: "Repeat", name: "m722-sealed-heldout-repeat.json", data: repeat as typeof repeat & { preregistrationCommitSha?: string } },
    { stage: "Pre-registered replication " + String(replication1.slot), name: "m722-replication-seed1.json", data: replication1 },
    { stage: "Pre-registered replication " + String(replication2.slot), name: "m722-replication-seed2.json", data: replication2 },
  ];
  const p = protocol.protocolV21;
  const criterion = prereg.replicationCriterion;
  const labels = protocol.honestyLabels;

  ensure(protocol.billing.primaryBilling === "FULL_BUILD", "primary billing is not full-build");
  ensure(aa.passed && aa.method === "EXACT_WILCOXON_HODGES_LEHMANN_Z", "calibration did not pass with the expected method");
  ensure(protocol.aaCalibrationReceiptSha256 === aa.receiptSha256, "calibration link mismatch");

  const rows = runs.map(({ stage, name, data }) => {
    ensure(data.freezeCommitSha === prereg.freezeCommitSha, "freeze commit differs in " + name);
    ensure(data.protocolSha256 === protocol.protocolSha256, "protocol differs in " + name);
    ensure(data.m722EngineSha256 === protocol.m722EngineSha256, "engine differs in " + name);
    ensure(Date.parse(data.executedAtUtc) > Date.parse(protocol.frozenAtUtc), "run predates freeze in " + name);
    ensure(JSON.stringify(data.honestyLabels) === JSON.stringify(labels), "labels differ in " + name);
    ensure(data.billing.primaryBilling === protocol.billing.primaryBilling, "billing differs in " + name);

    const full = data.results.filter((r) => r.fullBuildV21Win100).length;
    const amortized = data.results.filter((r) => r.amortizedV21Win100).length;
    const worst = Math.max(...data.results.map((r) => r.perJobDeltaPct));
    ensure(
      full === data.summary.v21Wins100 &&
        amortized === data.summary.amortizedV21Wins100 &&
        worst === data.summary.worstPerJobDeltaPct,
      "summary does not match workload rows in " + name
    );
    ensure(
      full >= criterion.minFullBuildV21WinsPerSeed &&
        worst <= 0 &&
        data.results.every((r) => r.answerPassed && !r.inconclusive) &&
        data.summary.verdict.startsWith("PASS"),
      "receipt does not support the published claim: " + name
    );
    const source = paired.inputs.find((i) => i.path === M722_RECEIPT_DIR + "/" + name);
    ensure(source?.receiptSha256 === data.receiptSha256, "derived paired savings source mismatch in " + name);
    for (const r of data.results) {
      const d = paired.workloads.find((w) => w.seed === data.seed && w.workloadId === r.workloadId);
      ensure(
        d !== undefined &&
          d.fullBuildV21Win100 === r.fullBuildV21Win100 &&
          d.deployed === !r.keptFallback &&
          d.originalFullBuildZ100.zMs === r.fullBuildV21Z100Ms,
        "derived paired savings row mismatch in " + name
      );
    }
    const seedSavings = paired.workloads.filter((w) => w.seed === data.seed && w.deployedWin);
    const seedPcts = seedSavings.map((w) => w.pairedSavingPct);
    const pairedSaving = seedPcts.length > 0 ? rangeText(Math.min(...seedPcts), Math.max(...seedPcts)) : "—";

    return {
      stage,
      seed: String(data.seed),
      full: String(full) + "/" + String(data.results.length),
      amortized: String(amortized) + "/" + String(data.results.length),
      pairedSaving,
      verdict: data.summary.verdict,
      path: M722_RECEIPT_DIR + "/" + name,
      file: name,
    };
  });

  for (const rep of [replication1, replication2]) {
    ensure(rep.preregistrationSha256 === prereg.receiptSha256, "pre-registration link mismatch");
    ensure(Date.parse(rep.executedAtUtc) > Date.parse(prereg.preregisteredAtUtc), "replication predates pre-registration");
  }
  ensure(replication1.preregistrationCommitSha === replication2.preregistrationCommitSha, "replication commits differ");

  const all = runs.flatMap((r) => r.data.results);
  const medium = all.filter((r) => r.specialistClass === "medium_gemm");
  const mediumMisses = medium.filter((r) => !r.fullBuildV21Win100).length;
  const misses = all.filter((r) => !r.fullBuildV21Win100);
  const totalWins = all.length - misses.length;
  const workloadsPerSeed = heldout.results.length;

  const history = [
    { name: "m713-sealed-heldout.json", data: h713 },
    { name: "m714-sealed-heldout.json", data: h714 },
    { name: "m715-sealed-heldout.json", data: h715 },
    { name: "m716-sealed-heldout-repeat.json", data: h716 },
    { name: "m717-sealed-heldout.json", data: h717 },
    { name: "m718-sealed-heldout.json", data: h719 },
    { name: "m719-m718-replication-seed1.json", data: h719r },
    { name: "m720-replication-seed2.json", data: h720 },
    { name: "m721-replication-seed2.json", data: h721 },
  ];
  const historyLinks: EvidencePart[] = [];
  history.forEach((h, i) => {
    if (i > 0) historyLinks.push(", ");
    historyLinks.push(receipt(h.data.milestone, h.name));
  });
  const firstHistory = history[0].data.milestone;
  const lastHistory = history[history.length - 1].data.milestone;

  const claim =
    "In four sealed held-out tests of one frozen system, including a pre-registered replication, Shiyan beat the best free tools on at least 3 of 4 compute workloads every time, with full kernel build cost charged to every run and no regressions. Measured live on our CPU, not yet a customer result.";

  // The fixed claim wording above is valid only for these receipt-derived conditions.
  const claimedWords = ["zero", "one", "two", "three", "four", "five"];
  ensure(
    claim.startsWith("In " + claimedWords[runs.length] + " sealed") &&
      claim.includes("at least " + String(criterion.minFullBuildV21WinsPerSeed) + " of " + String(workloadsPerSeed) + " compute workloads"),
    "claim wording does not match receipts"
  );

  const summary = protocol.milestone + ": " + String(totalWins) + "/" + String(all.length) + " workloads won under full-build billing across " + String(runs.length) + " sealed seeds.";

  const billing: EvidencePart[] = [
    "Wins are counted at " + String(p.primaryJobCount) + " jobs per workload. The primary verdict uses full-build billing, which charges the full kernel build to every run. The secondary amortized view spreads each build across " +
      String(protocol.billing.amortizationWorkloadsPerClass) + " workloads per class.",
  ];

  const overall = paired.deployedWins.overall;
  if (!overall) throw new Error("M722 published evidence: no deployed wins in paired savings");
  ensure(overall.count === paired.workloads.filter((w) => w.deployed && w.fullBuildV21Win100).length, "paired savings summary mismatch");
  const classLabels: Record<string, string> = {
    small_gemm: "small gemm",
    medium_gemm: "medium gemm",
    small_fused: "small fused",
    medium_fused: "medium fused",
  };
  const byRegime = paired.deployedWins.byRegime as Record<string, { count: number; minSavingPct: number; maxSavingPct: number }>;
  const classRanges = Object.keys(classLabels)
    .filter((k) => byRegime[k] !== undefined)
    .map((k) => {
      const v = byRegime[k]!;
      return classLabels[k] + " " + rangeText(v.minSavingPct, v.maxSavingPct) + " (" + String(v.count) + (v.count === 1 ? " win)" : " wins)");
    });

  const savings: EvidencePart[] = [
    "Paired per-job execution saving across " + String(overall.count) + " deployed full-build wins: " +
      rangeText(overall.minSavingPct, overall.maxSavingPct) + " of the free arm's execution time in the same interleaved measurement (" +
      overall.minSavingMs.toFixed(2) + "–" + overall.maxSavingMs.toFixed(2) + " ms per job). By workload: " +
      classRanges.join("; ") +
      ". These percentages exclude one-time build and search costs, which are included in the verdicts (",
    file(M722_PAIRED_SAVINGS_FILE),
    ").",
  ];
  const disclosure =
    "Correction: per-job percentages in earlier reports used a non-paired comparison and overstated savings; the verdicts, which use paired measurements, are unaffected.";


  const method: EvidencePart[][] = [
    [
      "The system was frozen in commit ",
      commit(prereg.freezeCommitSha),
      " (",
      file("m722-protocol.json"),
      ") before any held-out seed was drawn. The repeat test followed the sealed held-out test, and the confirmatory replication on " + String(criterion.requiredFreshSeeds) + " further fresh seeds was pre-registered in commit ",
      commit(replication1.preregistrationCommitSha),
      " (",
      file("m722-replication-preregistration.json"),
      ").",
    ],
    [
      "Protocol " + p.version + " uses an exact Wilcoxon test with the Hodges-Lehmann estimate, one-sided alpha " + String(p.alphaOneSided) + ", and a noise guard with a minimum of " + String(p.noiseFloorMinPct) + "%. Each seed passes with at least " +
        String(criterion.minFullBuildV21WinsPerSeed) + " of " + String(workloadsPerSeed) + " full-build wins and no per-job regression above " + String(criterion.maxWorstPerJobRegressionPct) + "%.",
    ],
    [
      "A/A calibration (identical arms compared with each other) recorded " + String(aa.falseWins) + "/" + String(aa.totalChecks) + " false wins on attempt " + String(aa.attempt) + " (",
      file("m722-v21-aa-calibration.json"),
      "). Calibration attempts " + String(aa1.attempt) + " and " + String(aa2.attempt) + " did not pass and remain disclosed: ",
      receipt("attempt " + String(aa1.attempt) + (aa1.passed ? "" : " failed"), "m722-v21-aa-calibration-attempt-1-failed.json"),
      " (a result-tallying bug and a file-write bias between arms) and ",
      receipt("attempt " + String(aa2.attempt) + (aa2.passed ? "" : " inconclusive"), "m722-v21-aa-calibration-attempt-2-inconclusive.json"),
      " (" + String(aa2.inconclusiveCount) + "/" + String(aa2.totalChecks) + " checks retained too few clean timing blocks).",
    ],
    [
      "Earlier rounds " + firstHistory + "–" + lastHistory + " remain in the record, including their losses and failed replications: ",
      ...historyLinks,
      ". The failed replication of " + h717.milestone + " is also preserved (",
      file("m718-m717-replication-seed2.json"),
      ").",
    ],
  ];
  ensure(!aa1.passed && !aa2.passed, "earlier calibration status changed");
  ensure(h718.milestone === h719.milestone, "historical receipt mismatch");

  const pairedSlower = paired.workloads.filter((w) => w.pairedSavingMs < 0);
  const limits: EvidencePart[][] = [
    ...pairedSlower.map((w): EvidencePart[] => [
      "In the paired per-job measurement, " + (w.deployed ? "a deployed workload" : "the fallback workload") +
        " on seed " + String(w.seed) + " (" + (classLabels[w.regime] ?? w.regime) + ") was " +
        Math.abs(w.pairedSavingMs).toFixed(3) + " ms (" + Math.abs(w.pairedSavingPct).toFixed(2) + "%) slower per job than the free arm" +
        (w.ci ? " [paired saving interval " + w.ci.pct[0]!.toFixed(2) + "% to " + w.ci.pct[1]!.toFixed(2) + "%]" : "") +
        ". It was a missed win, and its full-build cost includes the build charged to that run.",
    ]),
    [
      "Medium matrix multiplication (medium gemm) missed under full-build billing on " + String(mediumMisses) + "/" + String(medium.length) + " seeds" +
        (misses.every((r) => r.specialistClass === "medium_gemm") ? "; these were all of the misses." : "."),
    ],
    [
      "These are our benchmark workloads on our own host (" + labels.matrixBenchmarks + "). " +
        (labels.customerResult ? "Customer result." : "This is not a customer result."),
    ],
    [
      "Virtual Silicon: " + labels.virtualSilicon + ". ECP5: " + labels.ecp5Status.split(" ")[0] + ". Physical board: " + labels.physicalBoardStatus + ".",
    ],
    [ "Symmetric post-decision evaluation harness time was applied identically to both arms and reported separately; Shiyan's search, probe, load, verification and build overhead was billed in full." ],
  ];

  return {
    milestone: protocol.milestone,
    claim,
    summary,
    billing,
    savings,
    disclosure,
    rows,
    method,
    limits,
    labels,
    freezeCommit: prereg.freezeCommitSha,
  };
}
