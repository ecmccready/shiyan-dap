import {
  M480_CONTRACT,
  buildM480AdvantageScoreboardManifest,
  verifyM480AdvantageScoreboardManifest,
} from "../src/lib/aethel-asset/m480-advantage-scoreboard";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

const m = buildM480AdvantageScoreboardManifest();
const v = verifyM480AdvantageScoreboardManifest(m);
assert(v.accepted, "manifest verification failed: " + v.rejectionCodes.join(","));
assert(m.contract === M480_CONTRACT, "unexpected contract");
assert(m.counts.totalScoreboardRows === 9, "expected 9 scoreboard rows");
assert(m.counts.promotedRowCount === 7, "expected 7 promoted rows");
assert(m.counts.notPromotedRowCount === 2, "expected 2 honestly NOT_PROMOTED rows");
assert(m.counts.nonWinRegistryCount >= 13, "expected all non-wins preserved in registry");
assert(m.honesty.zeroHardwareParityOrSpeedupClaim === true, "zeroHardwareParityOrSpeedupClaim must be true");

const m2 = buildM480AdvantageScoreboardManifest();
assert(
  m.m480AdvantageScoreboardManifestSha256 === m2.m480AdvantageScoreboardManifestSha256,
  "manifest digest not deterministic",
);

const tampered = { ...m, honesty: { ...m.honesty, zeroHardwareParityOrSpeedupClaim: false } };
assert(!verifyM480AdvantageScoreboardManifest(tampered).accepted, "tampered manifest must be rejected");

console.log(
  JSON.stringify(
    {
      ok: true,
      milestone: m.milestone,
      manifestSha256: m.m480AdvantageScoreboardManifestSha256,
      counts: m.counts,
    },
    null,
    2,
  ),
);
