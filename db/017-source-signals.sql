CREATE TABLE kernel.source_signals(
 tenant uuid NOT NULL,run uuid NOT NULL,node text NOT NULL,signal text NOT NULL,source text NOT NULL,
 received_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(tenant,run,node),
 FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);
ALTER TABLE kernel.source_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.source_signals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.source_signals USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.source_signals TO nouniq_app;
