-- UNAPPLIED. Not run against any database, including production Neon.
-- Customer Execution v1, Phase 9 (Bring Your Own Box / BYOB CPU Runner): adds four additive tables under schema shiyan
-- for customer-hosted outbound-only CPU runners, job dispatch, bounded leases, and append-only server-rechecked results.
-- It does not ALTER or touch any existing table, including shiyan.customer_workloads (008) and
-- shiyan.customer_workload_events (009). Not a Level 4 store. No PHI.
-- Until this is applied, the neon backend of /api/v1/byob/** answers 503 STORE_UNAVAILABLE (never a silent fallback).
--
-- Apply as the database owner, after 001_shiyan_storage.sql (shiyan.reject_mutation, role shiyan_app) and
-- 008_shiyan_customer_workloads.sql (referenced by the foreign key):
--   psql "$SHIYAN_STORAGE_OWNER_URL" -v ON_ERROR_STOP=1 -f db/migrations/010_shiyan_customer_byob_runners.sql

BEGIN;

CREATE SCHEMA IF NOT EXISTS shiyan;

CREATE TABLE IF NOT EXISTS shiyan.customer_byob_runners (
  tenant_id      text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  runner_id      text        NOT NULL CHECK (runner_id ~ '^br-[0-9a-f]{32}$'),
  label          text        NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  status         text        NOT NULL CHECK (status IN ('ACTIVE', 'QUARANTINED', 'REVOKED')),
  token_sha256   text        NOT NULL CHECK (token_sha256 ~ '^[0-9a-f]{64}$'),
  token_prefix   text        NOT NULL CHECK (char_length(token_prefix) BETWEEN 4 AND 16),
  mismatch_count integer     NOT NULL DEFAULT 0 CHECK (mismatch_count >= 0),
  created_at     timestamptz NOT NULL DEFAULT now(),
  rotated_at     timestamptz,
  revoked_at     timestamptz,
  last_seen_at   timestamptz,
  PRIMARY KEY (tenant_id, runner_id),
  CONSTRAINT customer_byob_runners_token_unique UNIQUE (token_sha256)
);

CREATE TABLE IF NOT EXISTS shiyan.customer_byob_jobs (
  tenant_id        text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  job_id           text        NOT NULL CHECK (job_id ~ '^bj-[0-9a-f]{32}$'),
  workload_id      text        NOT NULL CHECK (workload_id ~ '^wl-[0-9a-f]{32}$'),
  target_runner_id text                 CHECK (target_runner_id IS NULL OR target_runner_id ~ '^br-[0-9a-f]{32}$'),
  status           text        NOT NULL CHECK (status IN ('QUEUED', 'LEASED', 'VERIFIED', 'FAILED')),
  attempt_count    integer     NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts     integer     NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
  idempotency_key  text        NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$'),
  created_at       timestamptz NOT NULL DEFAULT now(),
  finalized_at     timestamptz,
  PRIMARY KEY (tenant_id, job_id),
  CONSTRAINT customer_byob_jobs_workload_fk
    FOREIGN KEY (tenant_id, workload_id) REFERENCES shiyan.customer_workloads (tenant_id, workload_id),
  CONSTRAINT customer_byob_jobs_runner_fk
    FOREIGN KEY (tenant_id, target_runner_id) REFERENCES shiyan.customer_byob_runners (tenant_id, runner_id),
  CONSTRAINT customer_byob_jobs_idem_unique UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS shiyan.customer_byob_leases (
  tenant_id          text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  lease_id           text        NOT NULL CHECK (lease_id ~ '^bl-[0-9a-f]{32}$'),
  job_id             text        NOT NULL CHECK (job_id ~ '^bj-[0-9a-f]{32}$'),
  runner_id          text        NOT NULL CHECK (runner_id ~ '^br-[0-9a-f]{32}$'),
  attempt_number     integer     NOT NULL CHECK (attempt_number >= 1),
  lease_token_sha256 text        NOT NULL CHECK (lease_token_sha256 ~ '^[0-9a-f]{64}$'),
  state              text        NOT NULL CHECK (state IN ('ACTIVE', 'SUBMITTED', 'EXPIRED', 'ABORTED', 'REVOKED')),
  leased_at          timestamptz NOT NULL DEFAULT now(),
  heartbeat_at       timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  finalized_at       timestamptz,
  PRIMARY KEY (tenant_id, lease_id),
  CONSTRAINT customer_byob_leases_job_fk
    FOREIGN KEY (tenant_id, job_id) REFERENCES shiyan.customer_byob_jobs (tenant_id, job_id),
  CONSTRAINT customer_byob_leases_runner_fk
    FOREIGN KEY (tenant_id, runner_id) REFERENCES shiyan.customer_byob_runners (tenant_id, runner_id),
  CONSTRAINT customer_byob_leases_attempt_unique UNIQUE (tenant_id, job_id, attempt_number)
);

-- Append-only verification and mismatch audit trail (matches 008/009 immutability triggers)
CREATE TABLE IF NOT EXISTS shiyan.customer_byob_results (
  tenant_id                      text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  job_id                         text        NOT NULL CHECK (job_id ~ '^bj-[0-9a-f]{32}$'),
  attempt_number                 integer     NOT NULL CHECK (attempt_number >= 1),
  runner_id                      text        NOT NULL CHECK (runner_id ~ '^br-[0-9a-f]{32}$'),
  lease_id                       text        NOT NULL CHECK (lease_id ~ '^bl-[0-9a-f]{32}$'),
  outcome                        text        NOT NULL CHECK (outcome IN ('VERIFIED', 'FAILED')),
  failure_code                   text,
  provenance_label               text        NOT NULL CHECK (provenance_label = 'output verified, timing customer-reported'),
  timing_kind                    text        NOT NULL CHECK (timing_kind = 'customer-reported'),
  expected_output_sha256         text        NOT NULL CHECK (expected_output_sha256 ~ '^[0-9a-f]{64}$'),
  submitted_output_sha256        text        NOT NULL CHECK (submitted_output_sha256 ~ '^[0-9a-f]{64}$'),
  customer_reported_execution_ms numeric     NOT NULL CHECK (customer_reported_execution_ms >= 0),
  customer_reported_cpu_ms       numeric     NOT NULL CHECK (customer_reported_cpu_ms >= 0),
  server_recheck_ms              numeric     NOT NULL CHECK (server_recheck_ms >= 0),
  result_json                    text        NOT NULL CHECK (octet_length(result_json) <= 262144),
  content_sha256                 text        NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at                     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, job_id, attempt_number),
  CONSTRAINT customer_byob_results_lease_fk
    FOREIGN KEY (tenant_id, lease_id) REFERENCES shiyan.customer_byob_leases (tenant_id, lease_id),
  CONSTRAINT customer_byob_results_bytes_match
    CHECK (content_sha256 = encode(sha256(convert_to(result_json, 'UTF8')), 'hex'))
);

CREATE INDEX IF NOT EXISTS customer_byob_jobs_claim_idx
  ON shiyan.customer_byob_jobs (tenant_id, status, created_at);
CREATE INDEX IF NOT EXISTS customer_byob_leases_expiry_idx
  ON shiyan.customer_byob_leases (state, expires_at);

CREATE OR REPLACE TRIGGER customer_byob_results_no_update_delete
  BEFORE UPDATE OR DELETE ON shiyan.customer_byob_results
  FOR EACH ROW EXECUTE FUNCTION shiyan.reject_mutation();
CREATE OR REPLACE TRIGGER customer_byob_results_no_truncate
  BEFORE TRUNCATE ON shiyan.customer_byob_results
  FOR EACH STATEMENT EXECUTE FUNCTION shiyan.reject_mutation();

REVOKE ALL ON shiyan.customer_byob_runners, shiyan.customer_byob_jobs,
  shiyan.customer_byob_leases, shiyan.customer_byob_results FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON shiyan.customer_byob_runners, shiyan.customer_byob_jobs,
  shiyan.customer_byob_leases TO shiyan_app;
GRANT SELECT, INSERT ON shiyan.customer_byob_results TO shiyan_app;

COMMIT;
