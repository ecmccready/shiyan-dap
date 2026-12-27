/**
 * M512 verification suite: Multiscale Virtual Silicon Metric (CELL -> CLUSTER -> GLOBAL).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  MULTISCALE_LEVELS,
  VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M512,
  buildM512MultiscaleMetricManifest,
  buildM512MultiscaleMetricManifestUncached,
  verifyM512MultiscaleMetricManifest,
} from "../src/lib/virtual-silicon-foundry/m512-multiscale-metric";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM512MultiscaleMetricManifest();
  const m2 = buildM512MultiscaleMetricManifestUncached();
  assert.equal(m1.m512MultiscaleMetricManifestSha256, m2.m512MultiscaleMetricManifestSha256, "deterministic across runs");
  assert.deepEqual([...MULTISCALE_LEVELS], ["CELL", "CLUSTER", "GLOBAL"]);
  assert.equal(m1.classCount, 4);
  assert.equal(m1.scaleCount, 3);
  assert.equal(m1.recordCount, 12);
  assert.equal(m1.profileId, "PROFILE_B_VIRTUAL_REFERENCE");
  assert.equal(m1.mode, "SIMULATION_ONLY");
  assert.equal(m1.evidenceOnly, true);
  assert.equal(m1.canOverrideCpuGate, false);
  assert.equal(m1.upstreamEvidenceVerified, true, "M511/M469/M434 upstream evidence verified");
  assert.equal(m1.allConservationInvariantsHold, true);
  assert.equal(m1.allFormulaIdentitiesHold, true);
  assert.equal(m1.allTermsStrictlyPositive, true);
  assert.equal(m1.globalNetworkCoordinationShareExceedsCell, true);
  assert.equal(m1.honesty.physicalBoardStatus, "needs real board");
  for (const c of m1.classSummaries) {
    assert.ok(Number.isFinite(c.m434HeldOutEquivalentLinearRmse), "M434 calibration anchor present " + c.classId);
    const cluster = c.scales[1];
    assert.ok(Math.abs(cluster.value - c.cpuLiveStructuredValue) < 1e-7, "CLUSTER reproduces CPU_LIVE-calibrated M469 value");
  }

  const ok = verifyM512MultiscaleMetricManifest(m1);
  assert.equal(ok.accepted, true, "valid manifest accepted: " + ok.rejectionCodes.join(","));

  let rejected = 0;
  const first = m1.classSummaries[0];
  const forgedDen = { ...first.scales[0].denominator, compute: first.scales[0].denominator.compute + 0.25 };
  const probes: ReadonlyArray<readonly [string, unknown]> = [
    ["not object", 42],
    [
      "forged conservation",
      {
        ...m1,
        classSummaries: [
          { ...first, scales: [{ ...first.scales[0], denominator: forgedDen }, ...first.scales.slice(1)] },
          ...m1.classSummaries.slice(1),
        ],
      },
    ],
    ["mode promoted", { ...m1, mode: "CPU_LIVE" }],
    ["cpu gate override", { ...m1, canOverrideCpuGate: true }],
    ["not evidence only", { ...m1, evidenceOnly: false }],
    ["profile changed", { ...m1, profileId: "PROFILE_A_CPU_LIVE" }],
    ["anchor tamper", { ...m1, sourceM469ManifestSha256: "f".repeat(64) }],
    ["digest tamper", { ...m1, m512MultiscaleMetricManifestSha256: "0".repeat(64) }],
    ["physical chip established", { ...m1, honesty: { ...m1.honesty, physicalChipStatus: "ESTABLISHED" } }],
    [
      "record claims live",
      {
        ...m1,
        classSummaries: [
          { ...first, scales: [{ ...first.scales[2], mode: "LIVE" }, ...first.scales.slice(0, 2)] },
          ...m1.classSummaries.slice(1),
        ],
      },
    ],
  ];
  for (const [label, p] of probes) {
    assert.equal(verifyM512MultiscaleMetricManifest(p).accepted, false, "probe rejected: " + label);
    rejected += 1;
  }

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  const protectedRe = new RegExp("/r" + "oe|misdia" + "gnos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  for (const rel of VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M512) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(protectedRe.test(rel), false, "protected path " + rel);
  }

  console.log("M512 PASS:");
  for (const c of m1.classSummaries) {
    console.log(
      "  " +
        c.classId +
        ": CELL=" +
        c.scales[0].value.toFixed(4) +
        " CLUSTER=" +
        c.scales[1].value.toFixed(4) +
        " GLOBAL=" +
        c.scales[2].value.toFixed(4) +
        " netCoordShare CELL=" +
        c.networkPlusCoordinationShareCell.toFixed(4) +
        " GLOBAL=" +
        c.networkPlusCoordinationShareGlobal.toFixed(4) +
        " m434Rmse=" +
        c.m434HeldOutEquivalentLinearRmse,
    );
  }
  for (const a of m1.scaleAggregates) {
    console.log("  " + a.scale + ": meanValue=" + a.meanValue.toFixed(4) + " meanNetCoordShare=" + a.meanNetworkPlusCoordinationShare.toFixed(4));
  }
  console.log("  tamper probes rejected: " + rejected + "/" + probes.length);
  console.log("  Manifest SHA-256: " + m1.m512MultiscaleMetricManifestSha256);
}

run();
