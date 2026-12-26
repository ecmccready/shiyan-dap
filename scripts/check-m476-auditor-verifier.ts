import assert from "node:assert/strict";
import {
  M476_CONTRACT,
  auditPortableEvalReceipt,
  buildM476AuditorReport,
  buildM476AuditorReportUncached,
  verifyM476AuditorReport,
} from "../src/lib/aethel-asset/m476-auditor-verifier";
import { buildM475EvalProofReceipt } from "../src/lib/aethel-asset/m475-eval-receipt";

function main(): void {
  const r1 = buildM476AuditorReportUncached();
  const r2 = buildM476AuditorReport();

  assert.equal(r1.contract, M476_CONTRACT);
  assert.equal(r1.auditorReportSha256, r2.auditorReportSha256);
  assert.equal(r1.independentAudit.verdict, "VERIFIED_AUDIT_PASS");
  assert.equal(r1.independentAudit.passed, true);
  assert.equal(r1.deterministicReplayVerified, true);
  assert.equal(r1.independentAudit.checks.length, 5);
  assert.ok(r1.independentAudit.checks.every((c) => c.passed));

  const ok = verifyM476AuditorReport(r1);
  assert.equal(ok.valid, true, "expected valid M476 report: " + ok.reasons.join(","));

  const receipt = buildM475EvalProofReceipt();
  const overclaimVerdict = auditPortableEvalReceipt({
    ...receipt,
    honesty: { ...receipt.honesty, customerSavingsStatus: "ACHIEVED_SAVINGS" },
  });
  assert.equal(overclaimVerdict.verdict, "AUDIT_REJECTED_FAIL_CLOSED");
  assert.equal(overclaimVerdict.passed, false);
  assert.ok(overclaimVerdict.failureReasons.includes("CUSTOMER_SAVINGS_OVERCLAIM"));

  console.log(
    JSON.stringify(
      {
        milestone: r1.milestone,
        status: "PASS",
        verdict: r1.independentAudit.verdict,
        checksPassed: r1.independentAudit.checks.filter((c) => c.passed).length + "/" + r1.independentAudit.checks.length,
        auditedReceiptSha256: r1.auditedReceiptSha256,
        auditorReportSha256: r1.auditorReportSha256,
      },
      null,
      2,
    ),
  );
}

main();
