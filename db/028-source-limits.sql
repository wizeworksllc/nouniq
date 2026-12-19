CREATE TABLE kernel.source_limits(
 tenant uuid NOT NULL,source text NOT NULL,window_start timestamptz NOT NULL,used integer NOT NULL CHECK(used>0),
 PRIMARY KEY(tenant,source)
);
ALTER TABLE kernel.source_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.source_limits FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.source_limits USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.source_limits TO nouniq_app;
GRANT UPDATE(window_start,used) ON kernel.source_limits TO nouniq_app;

CREATE TABLE kernel.source_events(
 tenant uuid NOT NULL,actor text NOT NULL,source text NOT NULL,event_key text NOT NULL,run uuid NOT NULL,
 summary text NOT NULL CHECK(length(summary) BETWEEN 1 AND 240),PRIMARY KEY(tenant,actor,source,event_key),
 FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);
ALTER TABLE kernel.source_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.source_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.source_events USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.source_events TO nouniq_app;
