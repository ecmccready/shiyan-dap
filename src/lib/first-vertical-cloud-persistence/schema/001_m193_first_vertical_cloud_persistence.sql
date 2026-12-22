-- M193 Additive Idempotent Schema: Multi-Instance Cloud Persistence for M188-M191
-- Contract: aethel.first-vertical-cloud-persistence/1
--
-- Placement rationale: db/migrations/ is included in M177 SEALED_PROTECTED_PREFIXES.
-- This additive SQL is placed under src/lib/first-vertical-cloud-persistence/schema/
-- (matching the M185 pattern) so zero sealed paths are modified. It is NEVER
-- auto-applied to production Neon; operators apply it explicitly after review.
--
-- Stores, per (tenant_id, subsystem), the latest sealed first-vertical state
-- snapshot plus an append-only hash-chained cloud audit log. The epoch column is
-- the optimistic fence: a writer must present the epoch it last observed.

CREATE TABLE IF NOT EXISTS aethel_m193_sealed_states (
  tenant_id TEXT NOT NULL,
  subsystem TEXT NOT NULL CHECK (subsystem IN ('M188_COORDINATION', 'M189_ONBOARDING', 'M190_ACQUISITION', 'M191_PROGRESSION')),
  epoch BIGINT NOT NULL CHECK (epoch >= 1),
  state_json JSONB NOT NULL,
  state_sha256 TEXT NOT NULL,
  prev_audit_sha256 TEXT NOT NULL,
  audit_entry_count BIGINT NOT NULL CHECK (audit_entry_count >= 0),
  source_store_sha256 TEXT NOT NULL,
  source_audit_head_sha256 TEXT NOT NULL,
  source_audit_entry_count BIGINT NOT NULL CHECK (source_audit_entry_count >= 0),
  updated_by_instance TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, subsystem)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m193_sealed_states_tenant
  ON aethel_m193_sealed_states (tenant_id, subsystem);

CREATE TABLE IF NOT EXISTS aethel_m193_audit_entries (
  tenant_id TEXT NOT NULL,
  subsystem TEXT NOT NULL CHECK (subsystem IN ('M188_COORDINATION', 'M189_ONBOARDING', 'M190_ACQUISITION', 'M191_PROGRESSION')),
  seq BIGINT NOT NULL CHECK (seq >= 1),
  epoch BIGINT NOT NULL CHECK (epoch >= 1),
  prev_sha256 TEXT NOT NULL,
  entry_sha256 TEXT NOT NULL,
  entry_json JSONB NOT NULL,
  instance_id TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, subsystem, seq)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m193_audit_tenant_subsystem_epoch
  ON aethel_m193_audit_entries (tenant_id, subsystem, epoch);
