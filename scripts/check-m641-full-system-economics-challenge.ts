import {
  buildM641Manifest,
  evaluateCpuAmortizationPoint,
  REFERENCE_CPU_AMORTIZATION_PARAMS,
} from "@/lib/frontier-redefinition/m641-full-system-economics-challenge";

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

// Label checks: M641 amortization is MODELED and UNPROVEN, never CPU_LIVE measured or unqualified PROMOTED
assert(m1.cpuAmortization.substrate === "MODELED", "amortization substrate must be MODELED");
assert(m1.cpuAmortization.evidenceClass === "MODELED", "amortization evidenceClass must be MODELED");
assert(m1.cpuAmortization.liveHardwareMeasured === false, "amortization must not claim liveHardwareMeasured");
assert(m1.cpuAmortization.claimStatus === "UNPROVEN", "modeled claimStatus must be UNPROVEN");
assert(
  (m1.cpuAmortization.singleRunN1.verdict as string) !== "PROMOTED" &&
    (m1.cpuAmortization.tenRunN10.verdict as string) !== "PROMOTED",
  "modeled amortization must not carry unqualified PROMOTED",
);

// Arithmetic consistency checks (independent of any target outcome)
const recomputedN1 = evaluateCpuAmortizationPoint(REFERENCE_CPU_AMORTIZATION_PARAMS, 1);
const recomputedN10 = evaluateCpuAmortizationPoint(REFERENCE_CPU_AMORTIZATION_PARAMS, 10);
assert(
  m1.cpuAmortization.singleRunN1.netAdvantagePct === recomputedN1.netAdvantagePct &&
    m1.cpuAmortization.singleRunN1.adaptedTotalUnits === recomputedN1.adaptedTotalUnits,
  "N=1 amortization arithmetic must match formula",
);
assert(
  m1.cpuAmortization.tenRunN10.netAdvantagePct === recomputedN10.netAdvantagePct &&
    m1.cpuAmortization.tenRunN10.adaptedTotalUnits === recomputedN10.adaptedTotalUnits,
  "N=10 amortization arithmetic must match formula",
);
const perRunSavings =
  REFERENCE_CPU_AMORTIZATION_PARAMS.baselinePerRunUnits -
  (REFERENCE_CPU_AMORTIZATION_PARAMS.adaptedPerRunUnits +
    REFERENCE_CPU_AMORTIZATION_PARAMS.lookupCostPerRunUnits);
const expectedNStar =
  perRunSavings > 0
    ? Math.floor(REFERENCE_CPU_AMORTIZATION_PARAMS.constructionCostUnits / perRunSavings) + 1
    : null;
assert(
  m1.cpuAmortization.breakEvenRunsNStar === expectedNStar,
  "break-even N* must match arithmetic formula",
);

assert(
  m1.evidenceClass === "MODELED" &&
    m1.claimStatus === "UNPROVEN" &&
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
      evidenceClass: m1.evidenceClass,
      claimStatus: m1.claimStatus,
      liveHardwareMeasured: m1.liveHardwareMeasured,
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
