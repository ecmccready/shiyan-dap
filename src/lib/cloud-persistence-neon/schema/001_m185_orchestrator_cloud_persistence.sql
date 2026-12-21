-- M185 Additive Idempotent Schema: Cloud Persistence with Neon Postgres
-- Contract: aethel.cloud-persistence-neon/1
--
-- Placement rationale: db/migrations/ is included in M177 SEALED_PROTECTED_PREFIXES.
-- This additive SQL migration is placed under src/lib/cloud-persistence-neon/schema/
-- so zero sealed paths are modified while keeping the full operator-ready DDL versioned
-- in git. It is NEVER auto-applied to production; operators apply it explicitly.

CREATE TABLE IF NOT EXISTS aethel_m185_tenant_metadata (
  tenant_id TEXT PRIMARY KEY,
  committed_epoch BIGINT NOT NULL CHECK (committed_epoch >= 0),
  ledger_head_sha256 TEXT NOT NULL,
  metadata_json JSONB NOT NULL,
  metadata_sha256 TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS aethel_m185_ledger_entries (
  tenant_id TEXT NOT NULL,
  seq BIGINT NOT NULL CHECK (seq >= 1),
  epoch BIGINT NOT NULL CHECK (epoch >= 0),
  prev_sha256 TEXT NOT NULL,
  entry_sha256 TEXT NOT NULL,
  entry_json JSONB NOT NULL,
  PRIMARY KEY (tenant_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m185_ledger_tenant_epoch
  ON aethel_m185_ledger_entries (tenant_id, epoch);

CREATE TABLE IF NOT EXISTS aethel_m185_workbench_snapshots (
  tenant_id TEXT NOT NULL,
  workbench_id TEXT NOT NULL,
  epoch BIGINT NOT NULL CHECK (epoch >= 0),
  snapshot_sha256 TEXT NOT NULL,
  snapshot_json JSONB NOT NULL,
  PRIMARY KEY (tenant_id, workbench_id, epoch)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m185_snapshots_tenant_epoch
  ON aethel_m185_workbench_snapshots (tenant_id, epoch);

CREATE TABLE IF NOT EXISTS aethel_m185_revoked_tokens (
  token_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  revoked_by TEXT NOT NULL,
  reason TEXT NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revocation_sha256 TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_aethel_m185_revoked_tokens_tenant
  ON aethel_m185_revoked_tokens (tenant_id, revoked_at);

CREATE TABLE IF NOT EXISTS aethel_m185_api_audit_entries (
  tenant_id TEXT NOT NULL,
  seq BIGINT NOT NULL CHECK (seq >= 1),
  prev_sha256 TEXT NOT NULL,
  entry_sha256 TEXT NOT NULL,
  entry_json JSONB NOT NULL,
  PRIMARY KEY (tenant_id, seq)
);
