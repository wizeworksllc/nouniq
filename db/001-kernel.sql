BEGIN;
CREATE SCHEMA kernel;
REVOKE ALL ON SCHEMA kernel FROM PUBLIC;
SET search_path TO kernel;

CREATE TABLE memberships (
  tenant uuid NOT NULL, actor text NOT NULL, role text NOT NULL
    CHECK (role IN ('designer','initiator','provider','worker')),
  PRIMARY KEY (tenant, actor, role)
);
CREATE TABLE drafts (
  tenant uuid NOT NULL, definition text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
  graph jsonb NOT NULL, PRIMARY KEY (tenant, definition)
);
CREATE TABLE versions (
  tenant uuid NOT NULL, definition text NOT NULL, version integer NOT NULL, graph jsonb NOT NULL,
  PRIMARY KEY (tenant, definition, version),
  FOREIGN KEY (tenant, definition) REFERENCES drafts
);
CREATE TABLE runs (
  tenant uuid NOT NULL, run uuid NOT NULL, definition text NOT NULL, version integer NOT NULL,
  started_by text NOT NULL, command text NOT NULL, node text NOT NULL, state text NOT NULL
    CHECK (state IN ('ready','waiting','completed')), outcome text, facts jsonb NOT NULL DEFAULT '{}',
  queued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant, run), UNIQUE (tenant, started_by, command),
  FOREIGN KEY (tenant, definition, version) REFERENCES versions,
  CHECK ((state = 'completed') = (outcome IS NOT NULL))
);
CREATE INDEX ready_queue ON runs (tenant, queued_at, run) WHERE state='ready';
CREATE TABLE tasks (
  tenant uuid NOT NULL, run uuid NOT NULL, node text NOT NULL, assignee text NOT NULL,
  instructions text NOT NULL, completed_by text, PRIMARY KEY (tenant, run, node),
  FOREIGN KEY (tenant, run) REFERENCES runs, CHECK (completed_by = assignee)
);
CREATE INDEX assigned_queue ON tasks (tenant, assignee) WHERE completed_by IS NULL;
CREATE TABLE events (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tenant uuid NOT NULL, definition text NOT NULL,
  revision integer NOT NULL, run uuid, node text, actor text NOT NULL, authority text NOT NULL,
  cause text NOT NULL, event text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (tenant, run) REFERENCES runs
);
CREATE INDEX run_history ON events (tenant, run, seq);
DO $$
DECLARE rel text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['memberships','drafts','versions','runs','tasks','events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', rel);
    EXECUTE format('CREATE POLICY tenant_scope ON %I USING
      (tenant = nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)
      WITH CHECK (tenant = nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)', rel);
  END LOOP;
END $$;
GRANT USAGE ON SCHEMA kernel TO nouniq_app;
GRANT SELECT ON ALL TABLES IN SCHEMA kernel TO nouniq_app;
GRANT INSERT ON drafts, versions, runs, tasks, events TO nouniq_app;
GRANT UPDATE (revision, graph) ON drafts TO nouniq_app;
GRANT UPDATE (node,state,outcome,facts,queued_at) ON runs TO nouniq_app;
GRANT UPDATE (completed_by) ON tasks TO nouniq_app;
COMMIT;
