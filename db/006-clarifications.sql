CREATE TABLE kernel.clarifications (
  tenant uuid NOT NULL, run uuid NOT NULL, node text NOT NULL, id uuid NOT NULL,
  asked_by text NOT NULL, question text NOT NULL CHECK (length(trim(question)) BETWEEN 1 AND 500),
  asked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  answer text CHECK (length(trim(answer)) BETWEEN 1 AND 1000), answered_at timestamptz,
  PRIMARY KEY (tenant,run,node,id),
  FOREIGN KEY (tenant,run,node) REFERENCES kernel.tasks,
  CHECK ((answer IS NULL) = (answered_at IS NULL))
);
CREATE UNIQUE INDEX one_open_question ON kernel.clarifications(tenant,run,node) WHERE answer IS NULL;
ALTER TABLE kernel.clarifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.clarifications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.clarifications USING (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid)
  WITH CHECK (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT, INSERT ON kernel.clarifications TO nouniq_app;
GRANT UPDATE (answer,answered_at) ON kernel.clarifications TO nouniq_app;
