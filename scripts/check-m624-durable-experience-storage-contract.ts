/**
 * M624 verification suite: durable tenant-isolated experience storage contract (release-blocking, zero ephemeral temp storage).
 */
import assert from "node:assert/strict";
import path from "node:path";
import {
  M625_SCHEMA_DDL,
  buildM624ContractManifest,
  isValidTenantId,
  tenantNamespaceKey,
} from "../src/lib/enterprise-runtime/m624-durable-experience-storage-contract";

const ROOT = path.resolve(__dirname, "..");
const DURABLE_ROOT = path.join(ROOT, ".aethel", "enterprise-runtime-check", "m624-contract-root");

function main(): void {
  const a = buildM624ContractManifest(DURABLE_ROOT);
  const b = buildM624ContractManifest(DURABLE_ROOT);
  for (const p of a.probes) console.log((p.rejected ? "REJECTED " : "MISSED   ") + p.probeId + " " + p.attack + " -> " + p.code);
  assert.equal(a.contractSha256, b.contractSha256, "deterministic contract manifest");
  assert.equal(a.probesTotal, 12);
  assert.equal(a.probesRejected, 12);
  assert.equal(a.honestProposalAccepted, true);
  assert.equal(a.ddlAllIdempotent, true);
  assert.equal(a.ddlStatementCount, 5);
  assert.ok(M625_SCHEMA_DDL.some((s) => s.includes("CREATE TABLE IF NOT EXISTS aethel_tenant_experience_records")));
  assert.ok(M625_SCHEMA_DDL.some((s) => s.includes("CREATE TABLE IF NOT EXISTS aethel_tenant_experience_audit")));
  assert.equal(isValidTenantId("tenant-alpha"), true);
  assert.equal(isValidTenantId("ab"), false);
  assert.equal(isValidTenantId("Tenant-Alpha"), false);
  assert.notEqual(tenantNamespaceKey("tenant-alpha"), tenantNamespaceKey("tenant-beta"));
  assert.equal(tenantNamespaceKey("tenant-alpha"), tenantNamespaceKey("tenant-alpha"));
  assert.equal(a.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(a.honesty.physicalBoard, "needs real board");
  console.log("M624 PASS: contract " + a.contractId + " probes rejected " + a.probesRejected + "/" + a.probesTotal);
  console.log("  ddlSha256=" + a.ddlSha256);
  console.log("  contractSha256=" + a.contractSha256);
}

main();
