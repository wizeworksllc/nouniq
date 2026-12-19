CREATE TABLE kernel.equipment_loans (
  tenant uuid NOT NULL,id uuid NOT NULL,asset uuid NOT NULL,borrower text NOT NULL,
  issue_run uuid NOT NULL,issue_node text NOT NULL,issued_by text NOT NULL,issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  return_run uuid,return_node text,returned_by text,returned_at timestamptz,
  PRIMARY KEY(tenant,id),FOREIGN KEY(tenant,asset) REFERENCES kernel.directory_records,
  FOREIGN KEY(tenant,issue_run,issue_node) REFERENCES kernel.tasks,FOREIGN KEY(tenant,return_run,return_node) REFERENCES kernel.tasks,
  CHECK((return_run IS NULL AND return_node IS NULL AND returned_by IS NULL AND returned_at IS NULL) OR
        (return_run IS NOT NULL AND return_node IS NOT NULL AND returned_by IS NOT NULL AND returned_at IS NOT NULL))
);
CREATE UNIQUE INDEX equipment_held_once ON kernel.equipment_loans(tenant,asset) WHERE returned_at IS NULL;
CREATE INDEX equipment_issue_record ON kernel.equipment_loans(tenant,issue_run);
CREATE INDEX equipment_return_record ON kernel.equipment_loans(tenant,return_run) WHERE return_run IS NOT NULL;
ALTER TABLE kernel.equipment_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.equipment_loans FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.equipment_loans USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.equipment_loans TO nouniq_app;
GRANT UPDATE(return_run,return_node,returned_by,returned_at) ON kernel.equipment_loans TO nouniq_app;
