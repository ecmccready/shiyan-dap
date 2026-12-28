import { buildM640Manifest } from "@/lib/frontier-redefinition/m640-frontier-delta-engine";

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`M640 check failed: ${message}`);
  }
}

const m1 = buildM640Manifest();
const m2 = buildM640Manifest();

assert(m1.manifestSha256 === m2.manifestSha256, "manifestSha256 must be deterministic");
assert(
  m1.status === "M640_FRONTIER_DELTA_ENGINE_VERIFIED",
  `unexpected status: ${m1.status}`,
);
assert(
  m1.referenceAcceptedCount === 6 && m1.referenceTotalCount === 6,
  `expected 6/6 reference iterations accepted, got ${m1.referenceAcceptedCount}/${m1.referenceTotalCount}`,
);
assert(
  m1.adversarialSuite.totalProbes === 12 &&
    m1.adversarialSuite.rejectedCount === 12 &&
    m1.adversarialSuite.matchedExpectedCodeCount === 12 &&
    m1.adversarialSuite.allRejected,
  `expected 12/12 adversarial probes rejected, got ${m1.adversarialSuite.rejectedCount}/${m1.adversarialSuite.totalProbes}`,
);

console.log(
  JSON.stringify(
    {
      milestone: m1.milestone,
      status: m1.status,
      equation: m1.equation,
      referenceAccepted: `${m1.referenceAcceptedCount}/${m1.referenceTotalCount}`,
      adversarialRejected: `${m1.adversarialSuite.rejectedCount}/${m1.adversarialSuite.totalProbes}`,
      manifestSha256: m1.manifestSha256,
    },
    null,
    2,
  ),
);
