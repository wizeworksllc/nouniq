CREATE TABLE kernel.equipment_returns(
 tenant uuid NOT NULL,loan uuid NOT NULL,run uuid NOT NULL,PRIMARY KEY(tenant,run),
 FOREIGN KEY(tenant,loan) REFERENCES kernel.equipment_loans,FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);
CREATE INDEX equipment_returns_by_loan ON kernel.equipment_returns(tenant,loan);
ALTER TABLE kernel.equipment_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.equipment_returns FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.equipment_returns USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.equipment_returns TO nouniq_app;
CREATE TABLE kernel.equipment_return_commands(
 tenant uuid NOT NULL,submission uuid NOT NULL,run uuid NOT NULL,PRIMARY KEY(tenant,submission),
 FOREIGN KEY(tenant,run) REFERENCES kernel.equipment_returns
);
ALTER TABLE kernel.equipment_return_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.equipment_return_commands FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.equipment_return_commands USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.equipment_return_commands TO nouniq_app;
