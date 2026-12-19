CREATE TABLE kernel.pending_source_signals (
  tenant uuid NOT NULL, actor text NOT NULL, source text NOT NULL, event_key text NOT NULL,
  definition text NOT NULL, version integer NOT NULL, node text NOT NULL, signal text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  PRIMARY KEY (tenant,actor,source,event_key,node),
  FOREIGN KEY (tenant,definition,version) REFERENCES kernel.versions(tenant,definition,version)
);
CREATE INDEX pending_source_expiry ON kernel.pending_source_signals(tenant,expires_at);
CREATE INDEX pending_source_capacity ON kernel.pending_source_signals(tenant,source);
ALTER TABLE kernel.pending_source_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.pending_source_signals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.pending_source_signals USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,DELETE ON kernel.pending_source_signals TO nouniq_app;
