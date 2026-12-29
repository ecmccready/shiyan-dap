import {
  buildM643FrontierRedefinitionResponse,
  FRONTIER_REDEFINITION_SECTIONS,
  parseFrontierRedefinitionQuery,
} from "@/lib/frontier-redefinition/m643-frontier-redefinition-payload";
import { buildFrontierRedefinitionCardView } from "@/components/FrontierRedefinitionCard";

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`M643 check failed: ${message}`);
  }
}

const r1 = buildM643FrontierRedefinitionResponse(null);
const r2 = buildM643FrontierRedefinitionResponse(null);
assert(r1.payloadSha256 === r2.payloadSha256, "payloadSha256 must be deterministic");
assert(
  r1.frontierRedefinitionMerkleRoot === r2.frontierRedefinitionMerkleRoot,
  "frontierRedefinitionMerkleRoot must be deterministic",
);
assert(r1.ok === true && r1.readOnly === true && r1.section === "all", "full response shape");
assert(
  r1.honesty?.liveCustomerSubstrate === "CPU_LIVE" &&
    r1.honesty?.gpuTpu === "NOT_AVAILABLE" &&
    r1.honesty?.virtualSilicon === "SIMULATION_ONLY" &&
    r1.honesty?.physicalChip === "NOT_ESTABLISHED" &&
    r1.honesty?.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN",
  "honesty boundaries must hold",
);

for (const sec of FRONTIER_REDEFINITION_SECTIONS) {
  const parsed = parseFrontierRedefinitionQuery(new URLSearchParams({ section: sec }));
  assert(parsed.ok && parsed.section === sec, `section query failed for ${sec}`);
  const resp = buildM643FrontierRedefinitionResponse(sec);
  assert(resp.section === sec && resp[sec] !== undefined, `section payload missing for ${sec}`);
}

const invalidSection = parseFrontierRedefinitionQuery(
  new URLSearchParams({ section: "bogus" }),
);
assert(!invalidSection.ok, "invalid section must fail closed");

const invalidKey = parseFrontierRedefinitionQuery(new URLSearchParams({ foo: "bar" }));
assert(!invalidKey.ok, "unknown query key must fail closed");

const cardView = buildFrontierRedefinitionCardView();
assert(cardView.milestone === "M643", "card view milestone");
assert(cardView.standingRules.length === 3, "card view must show 3 standing rules");
assert(cardView.trajectory.length === 5, "card view must show 5 trajectory stages");
assert(cardView.cpuAmortization.substrate === "MODELED", "card view amortization substrate must be MODELED");
assert(cardView.cpuAmortization.evidenceClass === "MODELED", "card view amortization evidenceClass must be MODELED");
assert(cardView.cpuAmortization.claimStatus === "UNPROVEN", "card view amortization claimStatus must be UNPROVEN");
assert(cardView.cpuAmortization.liveHardwareMeasured === false, "card view amortization must not claim measured");
assert(cardView.cpuAmortization.n1Verdict !== "PROMOTED" && cardView.cpuAmortization.n10Verdict !== "PROMOTED", "card view modeled amortization must not carry unqualified PROMOTED");
assert(
  cardView.merkleRootFull === r1.frontierRedefinitionMerkleRoot,
  "card view Merkle root must match API payload",
);

console.log(
  JSON.stringify(
    {
      milestone: r1.milestone,
      route: r1.route,
      sectionsVerified: FRONTIER_REDEFINITION_SECTIONS.length,
      frontierRedefinitionMerkleRoot: r1.frontierRedefinitionMerkleRoot,
      payloadSha256: r1.payloadSha256,
      cardStandingRules: cardView.standingRules.length,
      cardTrajectoryStages: cardView.trajectory.length,
    },
    null,
    2,
  ),
);
