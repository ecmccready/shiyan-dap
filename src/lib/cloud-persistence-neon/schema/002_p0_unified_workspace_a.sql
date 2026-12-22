-- P0 Additive Idempotent Schema: Unified Workspace A persistence on M185 Neon Postgres
-- Contract: aethel.unified-workspace-a/1
--
-- Placement rationale: db/migrations/ is included in M177 SEALED_PROTECTED_PREFIXES.
-- This additive SQL is placed under src/lib/cloud-persistence-neon/schema/ so zero
-- sealed paths are modified. It extends the M185 adapter; it does not introduce a
-- separate cloud store. Operators apply it explicitly; runtime never auto-applies
-- these tables to production Neon. Offline CI uses the M185 SqlQueryExecutor
-- contract (in-memory or deterministic disk-backed) when DATABASE_URL is absent.

CREATE TABLE IF NOT EXISTS aethel_m186_lifecycle_snapshots (
  tenant_id TEXT PRIMARY KEY,
  lifecycle_epoch INTEGER NOT NULL,
  audit_head_sha256 TEXT NOT NULL,
  snapshot_sha256 TEXT NOT NULL,
  snapshot_json JSONB NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS aethel_m186_lifecycle_audit (
  tenant_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  epoch INTEGER NOT NULL,
  prev_sha256 TEXT NOT NULL,
  entry_sha256 TEXT NOT NULL,
  entry_json JSONB NOT NULL,
  PRIMARY KEY (tenant_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m186_lifecycle_audit_tenant_epoch
  ON aethel_m186_lifecycle_audit (tenant_id, epoch);

CREATE TABLE IF NOT EXISTS aethel_m185_workspace_a_module_stores (
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  module_kind TEXT NOT NULL,
  committed_epoch BIGINT NOT NULL CHECK (committed_epoch >= 0),
  store_sha256 TEXT NOT NULL,
  store_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, workspace_id, module_kind)
);

CREATE TABLE IF NOT EXISTS aethel_m185_workspace_a_identities (
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  identity_kind TEXT NOT NULL,
  identity_id TEXT NOT NULL,
  source_module TEXT NOT NULL,
  canonical_key TEXT NOT NULL,
  record_sha256 TEXT NOT NULL,
  record_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, workspace_id, identity_kind, identity_id)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m185_workspace_a_identities_canonical
  ON aethel_m185_workspace_a_identities (canonical_key);

CREATE TABLE IF NOT EXISTS aethel_m185_workspace_a_event_ledger (
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  seq BIGINT NOT NULL CHECK (seq >= 1),
  prev_sha256 TEXT NOT NULL,
  entry_sha256 TEXT NOT NULL,
  entry_json JSONB NOT NULL,
  PRIMARY KEY (tenant_id, workspace_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m185_workspace_a_event_ledger_tenant
  ON aethel_m185_workspace_a_event_ledger (tenant_id, workspace_id, seq);
