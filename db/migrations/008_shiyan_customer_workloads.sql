-- UNAPPLIED. Not run against any database, including production Neon.
-- Customer Execution v1, Phase 1 (aethel.workload/1): adds one new append-only table for customer workload records.
-- It does not ALTER or touch any existing table. Not a Level 4 store. No PHI.
-- Until this is applied, the neon backend of /api/v1/workloads answers 503 STORE_UNAVAILABLE (never a silent fallback).
--
-- Apply as the database owner, after 001_shiyan_storage.sql (which creates shiyan.reject_mutation and role shiyan_app):
--   psql "$SHIYAN_STORAGE_OWNER_URL" -v ON_ERROR_STOP=1 -f db/migrations/008_shiyan_customer_workloads.sql

BEGIN;

CREATE SCHEMA IF NOT EXISTS shiyan;

CREATE TABLE IF NOT EXISTS shiyan.customer_workloads (
  tenant_id       text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  workload_id     text        NOT NULL CHECK (workload_id ~ '^wl-[0-9a-f]{32}$'),
  record_json     text        NOT NULL CHECK (octet_length(record_json) <= 262144),
  record_sha256   text        NOT NULL CHECK (record_sha256 ~ '^[0-9a-f]{64}$'),
  content_sha256  text        NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, workload_id),
  CONSTRAINT customer_workloads_bytes_match CHECK (content_sha256 = encode(sha256(convert_to(record_json, 'UTF8')), 'hex')),
  CONSTRAINT customer_workloads_tenant_matches CHECK ((record_json::jsonb ->> 'tenant_id') = tenant_id),
  CONSTRAINT customer_workloads_id_matches CHECK ((record_json::jsonb ->> 'workload_id') = workload_id)
);

CREATE OR REPLACE TRIGGER customer_workloads_no_update_delete
  BEFORE UPDATE OR DELETE ON shiyan.customer_workloads FOR EACH ROW EXECUTE FUNCTION shiyan.reject_mutation();
CREATE OR REPLACE TRIGGER customer_workloads_no_truncate
  BEFORE TRUNCATE ON shiyan.customer_workloads FOR EACH STATEMENT EXECUTE FUNCTION shiyan.reject_mutation();

REVOKE ALL ON shiyan.customer_workloads FROM PUBLIC;
GRANT SELECT, INSERT ON shiyan.customer_workloads TO shiyan_app;

COMMIT;
