CREATE TABLE kernel.withdrawal_followups (
  tenant uuid NOT NULL,withdrawal uuid NOT NULL,effect_run uuid NOT NULL,node text NOT NULL,kind text NOT NULL,
  run uuid NOT NULL,provider text NOT NULL,instructions text NOT NULL CHECK(length(trim(instructions)) BETWEEN 1 AND 500),
  disposition text CHECK(disposition IN ('reversed','retained','no_effect')),
  evidence text CHECK(length(trim(evidence)) BETWEEN 1 AND 500),reported_by text,reported_at timestamptz,
  PRIMARY KEY(tenant,withdrawal,effect_run,node,kind),UNIQUE(tenant,run),
  FOREIGN KEY(tenant,withdrawal) REFERENCES kernel.withdrawals(tenant,id),
  FOREIGN KEY(tenant,effect_run) REFERENCES kernel.runs,FOREIGN KEY(tenant,run) REFERENCES kernel.runs,
  CHECK((disposition IS NULL AND evidence IS NULL AND reported_by IS NULL AND reported_at IS NULL)
    OR (disposition IS NOT NULL AND evidence IS NOT NULL AND reported_by IS NOT NULL AND reported_at IS NOT NULL))
);
ALTER TABLE kernel.withdrawal_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.withdrawal_followups FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.withdrawal_followups USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.withdrawal_followups TO nouniq_app;
GRANT UPDATE(disposition,evidence,reported_by,reported_at) ON kernel.withdrawal_followups TO nouniq_app;
