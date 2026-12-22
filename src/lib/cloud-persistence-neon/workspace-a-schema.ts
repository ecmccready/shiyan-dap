/**
 * P0 additive schema verifier for unified Workspace A tables on the M185 adapter.
 * Never executes DDL against a live database.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const P0_WORKSPACE_A_SQL_MIGRATION_REL_PATH =
  "src/lib/cloud-persistence-neon/schema/002_p0_unified_workspace_a.sql" as const;

export const P0_WORKSPACE_A_REQUIRED_TABLES = Object.freeze([
  "aethel_m186_lifecycle_snapshots",
  "aethel_m186_lifecycle_audit",
  "aethel_m185_workspace_a_module_stores",
  "aethel_m185_workspace_a_identities",
  "aethel_m185_workspace_a_event_ledger",
] as const);

export interface P0SchemaVerificationResult {
  readonly ok: boolean;
  readonly migrationRelPath: string;
  readonly migrationSha256: string;
  readonly tablesFound: readonly string[];
  readonly missingTables: readonly string[];
  readonly idempotent: boolean;
  readonly reasons: readonly string[];
}

export function loadP0WorkspaceAMigrationSql(repoRoot: string = process.cwd()): {
  readonly sql: string;
  readonly sha256: string;
  readonly absPath: string;
} {
  const absPath = path.join(repoRoot, P0_WORKSPACE_A_SQL_MIGRATION_REL_PATH);
  const sql = fs.readFileSync(absPath, "utf8");
  const sha256 = crypto.createHash("sha256").update(sql, "utf8").digest("hex");
  return { sql, sha256, absPath };
}

export function verifyP0WorkspaceAMigrationSchema(
  repoRoot: string = process.cwd()
): P0SchemaVerificationResult {
  const reasons: string[] = [];
  const { sql, sha256 } = loadP0WorkspaceAMigrationSql(repoRoot);
  const tablesFound: string[] = [];
  const missingTables: string[] = [];
  let idempotent = true;

  for (const table of P0_WORKSPACE_A_REQUIRED_TABLES) {
    const createRe = new RegExp("CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+" + table + "\\b", "i");
    if (createRe.test(sql)) tablesFound.push(table);
    else {
      missingTables.push(table);
      idempotent = false;
      reasons.push("Missing idempotent CREATE TABLE IF NOT EXISTS for " + table);
    }
  }

  if (/CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql)) {
    idempotent = false;
    reasons.push("Found non-idempotent CREATE TABLE without IF NOT EXISTS");
  }
  if (/CREATE\s+INDEX\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql)) {
    idempotent = false;
    reasons.push("Found non-idempotent CREATE INDEX without IF NOT EXISTS");
  }
  if (/DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM/i.test(sql)) {
    reasons.push("Additive migration must not contain destructive DDL/DML statements");
  }

  return Object.freeze({
    ok: missingTables.length === 0 && idempotent && reasons.length === 0,
    migrationRelPath: P0_WORKSPACE_A_SQL_MIGRATION_REL_PATH,
    migrationSha256: sha256,
    tablesFound: Object.freeze(tablesFound),
    missingTables: Object.freeze(missingTables),
    idempotent,
    reasons: Object.freeze(reasons),
  });
}

export function splitSqlStatements(sql: string): readonly string[] {
  return sql
    .split(";")
    .map((part) =>
      part
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim()
    )
    .filter((part) => part.length > 0);
}
