ALTER TABLE kernel.equipment_loans ADD COLUMN initial_due date;

CREATE TABLE kernel.equipment_terms (
 tenant uuid NOT NULL,loan uuid NOT NULL,revision integer NOT NULL CHECK(revision>0),
 action text NOT NULL CHECK(action IN ('schedule','extend','approve','decline','withdraw')),
 actor text NOT NULL,due date NOT NULL,requested date,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant,loan,revision),
 FOREIGN KEY(tenant,loan) REFERENCES kernel.equipment_loans,
 FOREIGN KEY(tenant,actor) REFERENCES kernel.people,
 CHECK((action='extend')=(requested IS NOT NULL)),CHECK(requested>due)
);
ALTER TABLE kernel.equipment_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.equipment_terms FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON kernel.equipment_terms USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.equipment_terms TO nouniq_app;
