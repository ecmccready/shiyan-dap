-- M204 Additive Idempotent Schema: Serverless-Durable Predictive Control State
-- Contract: aethel.serverless-durable-control-state/1
--
-- Placement rationale: db/migrations/ is sealed under M177 SEALED_PROTECTED_PREFIXES.
-- This canonical additive DDL lives under src/lib/serverless-durable-control-state/schema/
-- so zero sealed paths are modified. It is automatically and idempotently bootstrapped
-- by ServerlessDurableControlStore.ensureSchema() on Neon Postgres using a transaction
-- advisory lock (pg_advisory_xact_lock) and CREATE TABLE/INDEX IF NOT EXISTS so parallel
-- Vercel serverless cold starts converge safely without race failures.

CREATE TABLE IF NOT EXISTS aethel_m204_control_prior_state (
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL DEFAULT 'workspace-a-compute-silicon',
  sequence_number BIGINT NOT NULL CHECK (sequence_number >= 0),
  prev_state_digest TEXT NOT NULL,
  state_digest TEXT NOT NULL,
  instance_id TEXT NOT NULL,
  vercel_region TEXT NOT NULL,
  vercel_deployment_id TEXT NOT NULL,
  vercel_env TEXT NOT NULL,
  state_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, workspace_id)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m204_control_prior_state_tenant_seq
  ON aethel_m204_control_prior_state (tenant_id, sequence_number DESC);
