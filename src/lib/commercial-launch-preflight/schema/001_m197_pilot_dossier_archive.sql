-- M197 Additive Idempotent Schema: Persistent Pilot Dossier Archive
-- Contract: aethel.commercial-launch-preflight/1
--
-- Placement rationale: db/migrations/ is included in M177 SEALED_PROTECTED_PREFIXES.
-- This additive SQL is placed under src/lib/commercial-launch-preflight/schema/
-- (matching M185 and M193) so zero sealed paths are modified. It is NEVER
-- auto-applied to production Neon; operators apply it explicitly after review.
--
-- Stores, per (tenant_id, pilot_id), the latest sealed customer-pilot dossier
-- archive record plus an append-only hash-chained audit trail. The epoch column
-- enforces optimistic concurrency fencing across serverless instances.

CREATE TABLE IF NOT EXISTS aethel_m197_pilot_dossiers (
  tenant_id TEXT NOT NULL,
  pilot_id TEXT NOT NULL,
  customer_label TEXT NOT NULL,
  epoch BIGINT NOT NULL CHECK (epoch >= 1),
  record_json JSONB NOT NULL,
  record_sha256 TEXT NOT NULL,
  dossier_sha256 TEXT NOT NULL,
  archive_signature TEXT NOT NULL,
  prev_audit_sha256 TEXT NOT NULL,
  audit_entry_count BIGINT NOT NULL CHECK (audit_entry_count >= 0),
  updated_by_instance TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, pilot_id)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m197_pilot_dossiers_tenant
  ON aethel_m197_pilot_dossiers (tenant_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS aethel_m197_pilot_audit_entries (
  tenant_id TEXT NOT NULL,
  pilot_id TEXT NOT NULL,
  seq BIGINT NOT NULL CHECK (seq >= 1),
  epoch BIGINT NOT NULL CHECK (epoch >= 1),
  prev_sha256 TEXT NOT NULL,
  entry_sha256 TEXT NOT NULL,
  entry_json JSONB NOT NULL,
  instance_id TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, pilot_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m197_pilot_audit_tenant_pilot_epoch
  ON aethel_m197_pilot_audit_entries (tenant_id, pilot_id, epoch);
