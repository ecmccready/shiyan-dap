import { buildM641Manifest } from "@/lib/frontier-redefinition/m641-full-system-economics-challenge";

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`M641 check failed: ${message}`);
  }
}

const m1 = buildM641Manifest();
const m2 = buildM641Manifest();

assert(m1.manifestSha256 === m2.manifestSha256, "manifestSha256 must be deterministic");
assert(
  m1.status === "M641_FULL_SYSTEM_ECONOMICS_VERIFIED",
  `unexpected status: ${m1.status}`,
);
assert(
  m1.cpuAmortization.singleRunN1.verdict === "NOT_PROMOTED" &&
    m1.cpuAmortization.singleRunN1.netAdvantagePct < 0,
  "N=1 must be honestly NOT_PROMOTED with negative net advantage",
);
assert(m1.cpuAmortization.breakEvenRunsNStar === 2, "expected N* = 2");
assert(
  m1.cpuAmortization.tenRunN10.verdict === "PROMOTED" &&
    m1.cpuAmortization.tenRunN10.netAdvantagePct > 0,
  "N=10 must be PROMOTED with positive net advantage",
);
assert(
  m1.evidenceOnly === true &&
    m1.canOverrideCpuGate === false &&
    m1.liveHardwareMeasured === false &&
    m1.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN",
  "honesty flags must hold",
);
assert(
  m1.adversarialSuite.totalProbes === 12 &&
    m1.adversarialSuite.rejectedCount === 12 &&
    m1.adversarialSuite.allRejected,
  `expected 12/12 adversarial rejections, got ${m1.adversarialSuite.rejectedCount}/${m1.adversarialSuite.totalProbes}`,
);

console.log(
  JSON.stringify(
    {
      milestone: m1.milestone,
      status: m1.status,
      n1: {
        verdict: m1.cpuAmortization.singleRunN1.verdict,
        netAdvantagePct: m1.cpuAmortization.singleRunN1.netAdvantagePct,
      },
      breakEvenNStar: m1.cpuAmortization.breakEvenRunsNStar,
      n10: {
        verdict: m1.cpuAmortization.tenRunN10.verdict,
        netAdvantagePct: m1.cpuAmortization.tenRunN10.netAdvantagePct,
      },
      multiscaleValueRatios: m1.multiscaleEnvelope.map((p) => ({
        scale: p.scale,
        ratio: p.fullSystemValueRatio,
      })),
      adversarialRejected: `${m1.adversarialSuite.rejectedCount}/${m1.adversarialSuite.totalProbes}`,
      manifestSha256: m1.manifestSha256,
    },
    null,
    2,
  ),
);
