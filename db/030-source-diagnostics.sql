CREATE TABLE kernel.source_diagnostics(
 tenant uuid NOT NULL, run uuid NOT NULL, url text NOT NULL CHECK(length(url) BETWEEN 1 AND 2048),
 PRIMARY KEY(tenant,run), FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);
ALTER TABLE kernel.source_diagnostics ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.source_diagnostics FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.source_diagnostics USING (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT, INSERT ON kernel.source_diagnostics TO nouniq_app;
