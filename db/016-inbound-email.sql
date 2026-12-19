CREATE TABLE kernel.inbound_email(
 tenant uuid NOT NULL,source text NOT NULL,identifier text NOT NULL,actor text NOT NULL,digest text NOT NULL,run uuid NOT NULL,
 PRIMARY KEY(tenant,source,identifier),FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);
ALTER TABLE kernel.inbound_email ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.inbound_email FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.inbound_email USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.inbound_email TO nouniq_app;
