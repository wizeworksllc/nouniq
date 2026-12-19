CREATE TABLE kernel.support_drafts (
 tenant uuid NOT NULL REFERENCES kernel.workspaces, actor text NOT NULL CHECK (actor LIKE 'portal:%'),
 id uuid NOT NULL, topic text NOT NULL, revision integer NOT NULL CHECK(revision>0),
 form_revision integer NOT NULL, subject text NOT NULL, details text NOT NULL,
 responses jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tenant,actor,id), UNIQUE(tenant,actor,topic)
);
ALTER TABLE kernel.support_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.support_drafts FORCE ROW LEVEL SECURITY;
CREATE POLICY own_draft ON kernel.support_drafts USING(
 tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid AND actor=current_setting('nouniq.actor',true)
);
GRANT SELECT,INSERT,DELETE ON kernel.support_drafts TO nouniq_app;
GRANT UPDATE(subject,details,responses,revision,updated_at) ON kernel.support_drafts TO nouniq_app;
ALTER TABLE kernel.support_tickets ADD COLUMN service_answers jsonb NOT NULL DEFAULT '[]';
