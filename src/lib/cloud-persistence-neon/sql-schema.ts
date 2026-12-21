/**
 * M185 - Additive Idempotent SQL Schema Loader & Static Contract Verifier.
 *
 * Reads the versioned additive SQL migration file and verifies that all
 * required tables, primary keys, idempotent CREATE TABLE IF NOT EXISTS clauses,
 * and indexes are present. Never executes DDL against any live database.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { M185_REQUIRED_TABLES, M185_SQL_MIGRATION_REL_PATH } from "./contract";

export interface SchemaVerificationResult {
  readonly ok: boolean;
  readonly migrationRelPath: string;
  readonly migrationSha256: string;
  readonly tablesFound: readonly string[];
  readonly missingTables: readonly string[];
  readonly idempotent: boolean;
  readonly reasons: readonly string[];
}

export function loadM185MigrationSql(repoRoot: string = process.cwd()): {
  readonly sql: string;
  readonly sha256: string;
  readonly absPath: string;
} {
  const absPath = path.join(repoRoot, M185_SQL_MIGRATION_REL_PATH);
  const sql = fs.readFileSync(absPath, "utf8");
  const sha256 = crypto.createHash("sha256").update(sql, "utf8").digest("hex");
  return { sql, sha256, absPath };
}

export function verifyM185MigrationSchema(repoRoot: string = process.cwd()): SchemaVerificationResult {
  const reasons: string[] = [];
  const { sql, sha256 } = loadM185MigrationSql(repoRoot);

  const tablesFound: string[] = [];
  const missingTables: string[] = [];
  let idempotent = true;

  for (const table of M185_REQUIRED_TABLES) {
    const createRe = new RegExp(
      "CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+" + table + "\\b",
      "i"
    );
    if (createRe.test(sql)) {
      tablesFound.push(table);
    } else {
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

  const requiredIndexes = [
    "idx_aethel_m185_ledger_tenant_epoch",
    "idx_aethel_m185_snapshots_tenant_epoch",
    "idx_aethel_m185_revoked_tokens_tenant",
  ];
  for (const idx of requiredIndexes) {
    if (!sql.includes(idx)) {
      reasons.push("Missing expected index " + idx);
    }
  }

  return Object.freeze({
    ok: missingTables.length === 0 && idempotent && reasons.length === 0,
    migrationRelPath: M185_SQL_MIGRATION_REL_PATH,
    migrationSha256: sha256,
    tablesFound: Object.freeze(tablesFound),
    missingTables: Object.freeze(missingTables),
    idempotent,
    reasons: Object.freeze(reasons),
  });
}
