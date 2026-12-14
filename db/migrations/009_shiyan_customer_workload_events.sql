-- UNAPPLIED. Not run against any database, including production Neon.
-- Customer Execution v1, Phase 2 (aethel.workload/1 execute): adds one new append-only table for hash-chained workload
-- lifecycle events (SELECTED -> EXECUTED -> VERIFIED | FAILED). It does not ALTER or touch any existing table, including
-- shiyan.customer_workloads (migration 008). Not a Level 4 store. No PHI.
-- Until this is applied, the neon backend of POST /api/v1/workloads/{id}/execute answers 503 STORE_UNAVAILABLE (never a
-- silent fallback), and GET /api/v1/workloads/{id} serves the Phase 1 record with execution.available = false.
--
-- Apply as the database owner, after 001_shiyan_storage.sql (shiyan.reject_mutation, role shiyan_app) and
-- 008_shiyan_customer_workloads.sql (referenced by the foreign key):
--   psql "$SHIYAN_STORAGE_OWNER_URL" -v ON_ERROR_STOP=1 -f db/migrations/009_shiyan_customer_workload_events.sql

BEGIN;

CREATE SCHEMA IF NOT EXISTS shiyan;

CREATE TABLE IF NOT EXISTS shiyan.customer_workload_events (
  tenant_id          text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  workload_id        text        NOT NULL CHECK (workload_id ~ '^wl-[0-9a-f]{32}$'),
  event_seq          integer     NOT NULL CHECK (event_seq BETWEEN 1 AND 150),
  run_index          integer     NOT NULL CHECK (run_index BETWEEN 1 AND 50),
  state              text        NOT NULL CHECK (state IN ('SELECTED', 'EXECUTED', 'VERIFIED', 'FAILED')),
  event_json         text        NOT NULL CHECK (octet_length(event_json) <= 65536),
  event_sha256       text        NOT NULL CHECK (event_sha256 ~ '^[0-9a-f]{64}$'),
  prev_event_sha256  text                 CHECK (prev_event_sha256 IS NULL OR prev_event_sha256 ~ '^[0-9a-f]{64}$'),
  content_sha256     text        NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, workload_id, event_seq),
  CONSTRAINT customer_workload_events_workload_fk FOREIGN KEY (tenant_id, workload_id) REFERENCES shiyan.customer_workloads (tenant_id, workload_id),
  CONSTRAINT customer_workload_events_chain_start CHECK ((event_seq = 1) = (prev_event_sha256 IS NULL)),
  CONSTRAINT customer_workload_events_bytes_match CHECK (content_sha256 = encode(sha256(convert_to(event_json, 'UTF8')), 'hex')),
  CONSTRAINT customer_workload_events_tenant_matches CHECK ((event_json::jsonb ->> 'tenant_id') = tenant_id),
  CONSTRAINT customer_workload_events_id_matches CHECK ((event_json::jsonb ->> 'workload_id') = workload_id),
  CONSTRAINT customer_workload_events_seq_matches CHECK ((event_json::jsonb ->> 'event_seq')::integer = event_seq),
  CONSTRAINT customer_workload_events_run_matches CHECK ((event_json::jsonb ->> 'run_index')::integer = run_index),
  CONSTRAINT customer_workload_events_state_matches CHECK ((event_json::jsonb ->> 'state') = state),
  CONSTRAINT customer_workload_events_prev_matches CHECK ((event_json::jsonb ->> 'prev_event_sha256') IS NOT DISTINCT FROM prev_event_sha256)
);

CREATE OR REPLACE TRIGGER customer_workload_events_no_update_delete
  BEFORE UPDATE OR DELETE ON shiyan.customer_workload_events FOR EACH ROW EXECUTE FUNCTION shiyan.reject_mutation();
CREATE OR REPLACE TRIGGER customer_workload_events_no_truncate
  BEFORE TRUNCATE ON shiyan.customer_workload_events FOR EACH STATEMENT EXECUTE FUNCTION shiyan.reject_mutation();

REVOKE ALL ON shiyan.customer_workload_events FROM PUBLIC;
GRANT SELECT, INSERT ON shiyan.customer_workload_events TO shiyan_app;

COMMIT;
