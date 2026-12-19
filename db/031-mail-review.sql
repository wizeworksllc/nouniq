CREATE TABLE kernel.mail_reviews(
 tenant uuid NOT NULL REFERENCES kernel.workspaces, source text NOT NULL, message_key text NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid(), reason text NOT NULL,
 state text NOT NULL DEFAULT 'held' CHECK(state IN ('held','retry','dismissed','received')),
 revision integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,source,message_key), UNIQUE(tenant,id)
);
CREATE INDEX mail_reviews_open ON kernel.mail_reviews(tenant,updated_at,id) WHERE state IN ('held','retry');
ALTER TABLE kernel.mail_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.mail_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.mail_reviews USING (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.mail_reviews TO nouniq_app;
GRANT UPDATE(reason,state,revision,updated_at) ON kernel.mail_reviews TO nouniq_app;
