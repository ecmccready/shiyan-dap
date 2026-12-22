-- M202 Additive Idempotent Schema: Durable Feedback & Decision-Making Ledger
-- Contract: aethel.durable-feedback-decisions/1
--
-- Placement rationale: db/migrations/ is sealed under M177 SEALED_PROTECTED_PREFIXES.
-- This additive DDL lives under src/lib/durable-feedback-decisions/schema/
-- (matching M185, M193, and M197) so zero sealed paths are modified.
-- It is NEVER auto-applied to production Neon; operators apply it explicitly.
--
-- Persists hash-chained, optimistic-epoch-fenced verified CPU_LIVE feedback
-- entries and auditable Workspace A decision records across cold restarts and
-- multi-instance handoffs for the Compute/Silicon first vertical.

CREATE TABLE IF NOT EXISTS aethel_m202_feedback_ledger (
  tenant_id TEXT NOT NULL,
  vertical_id TEXT NOT NULL CHECK (vertical_id = 'COMPUTE_SILICON'),
  seq BIGINT NOT NULL CHECK (seq >= 1),
  epoch BIGINT NOT NULL CHECK (epoch >= 1),
  prev_entry_digest TEXT NOT NULL,
  entry_digest TEXT NOT NULL,
  source_receipt_digest TEXT,
  substrate TEXT NOT NULL CHECK (substrate = 'CPU_LIVE'),
  bit_exact_parity BOOLEAN NOT NULL,
  baseline_outcomes_per_sec DOUBLE PRECISION NOT NULL,
  optimized_outcomes_per_sec DOUBLE PRECISION NOT NULL,
  efficiency_ratio DOUBLE PRECISION NOT NULL,
  entry_json JSONB NOT NULL,
  instance_id TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m202_feedback_ledger_tenant_epoch
  ON aethel_m202_feedback_ledger (tenant_id, epoch DESC);

CREATE INDEX IF NOT EXISTS idx_aethel_m202_feedback_ledger_digest
  ON aethel_m202_feedback_ledger (tenant_id, entry_digest);

CREATE TABLE IF NOT EXISTS aethel_m202_decision_records (
  tenant_id TEXT NOT NULL,
  vertical_id TEXT NOT NULL CHECK (vertical_id = 'COMPUTE_SILICON'),
  seq BIGINT NOT NULL CHECK (seq >= 1),
  epoch BIGINT NOT NULL CHECK (epoch >= 1),
  prev_decision_digest TEXT NOT NULL,
  decision_digest TEXT NOT NULL,
  decision_kind TEXT NOT NULL CHECK (
    decision_kind IN (
      'OPTIMIZED_CANDIDATE',
      'BASELINE_SAFE_FALLBACK',
      'PRIOR_RERANK',
      'DRIFT_CONTAINMENT_HALT'
    )
  ),
  chosen_execution_mode TEXT NOT NULL CHECK (
    chosen_execution_mode IN ('OPTIMIZED_CANDIDATE', 'BASELINE_SAFE_FALLBACK')
  ),
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  linked_feedback_digest TEXT NOT NULL,
  outbound_executed BOOLEAN NOT NULL DEFAULT FALSE CHECK (outbound_executed = FALSE),
  human_approval_executed BOOLEAN NOT NULL DEFAULT FALSE CHECK (human_approval_executed = FALSE),
  record_json JSONB NOT NULL,
  instance_id TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_aethel_m202_decision_records_tenant_epoch
  ON aethel_m202_decision_records (tenant_id, epoch DESC);

CREATE INDEX IF NOT EXISTS idx_aethel_m202_decision_records_feedback
  ON aethel_m202_decision_records (tenant_id, linked_feedback_digest);
