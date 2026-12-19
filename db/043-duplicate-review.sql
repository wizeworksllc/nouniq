CREATE TABLE kernel.duplicate_decisions (
  tenant uuid NOT NULL,
  run uuid NOT NULL,
  revision integer NOT NULL CHECK(revision>0),
  primary_run uuid,
  command uuid NOT NULL,
  actor text NOT NULL,
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
  reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant,run,revision),
  UNIQUE(tenant,command),
  CHECK(run<>primary_run),
  FOREIGN KEY(tenant,run) REFERENCES kernel.runs,
  FOREIGN KEY(tenant,primary_run) REFERENCES kernel.runs,
  FOREIGN KEY(tenant,actor) REFERENCES kernel.people
);
CREATE INDEX duplicate_group_members ON kernel.duplicate_decisions(tenant,primary_run,run,revision);
ALTER TABLE kernel.duplicate_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.duplicate_decisions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.duplicate_decisions USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.duplicate_decisions TO nouniq_app;
