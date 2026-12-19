CREATE TABLE kernel.handoff_notes (
  tenant uuid NOT NULL, run uuid NOT NULL, node text NOT NULL, id uuid NOT NULL,
  author text NOT NULL, body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 1000),
  PRIMARY KEY (tenant,run,id),
  FOREIGN KEY (tenant,run,node) REFERENCES kernel.tasks
);
ALTER TABLE kernel.handoff_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.handoff_notes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.handoff_notes
  USING (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid)
  WITH CHECK (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT, INSERT ON kernel.handoff_notes TO nouniq_app;
CREATE INDEX task_open_events ON kernel.events(tenant,run,node,occurred_at)
  WHERE event IN ('task.opened','approval.requested');
