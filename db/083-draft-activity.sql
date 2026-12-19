-- Aggregate only. No draft identifiers, actor identifiers or content.
CREATE TABLE kernel.draft_activity (
 tenant uuid NOT NULL REFERENCES kernel.workspaces,day date NOT NULL,
 channel text NOT NULL CHECK(channel IN ('Workspace','Portal')),
 action text NOT NULL CHECK(action IN ('created','submitted','discarded')),
 total integer NOT NULL CHECK(total>0),PRIMARY KEY(tenant,day,channel,action)
);
ALTER TABLE kernel.draft_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.draft_activity FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON kernel.draft_activity USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE(total) ON kernel.draft_activity TO nouniq_app;
