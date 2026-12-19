CREATE TABLE kernel.intake_drafts (
  tenant uuid NOT NULL,
  actor text NOT NULL,
  id uuid NOT NULL,
  definition text NOT NULL,
  version integer NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  answers jsonb NOT NULL DEFAULT '{}',
  last_change uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant,actor,id),
  FOREIGN KEY (tenant,definition,version) REFERENCES kernel.versions(tenant,definition,version)
);
CREATE TABLE kernel.intake_draft_files (
  tenant uuid NOT NULL, actor text NOT NULL, draft uuid NOT NULL,
  id uuid NOT NULL, name text NOT NULL, bytes bytea NOT NULL,
  PRIMARY KEY (tenant,actor,draft,id),
  FOREIGN KEY (tenant,actor,draft) REFERENCES kernel.intake_drafts(tenant,actor,id) ON DELETE CASCADE
);
DO $$ DECLARE rel text; BEGIN
  FOREACH rel IN ARRAY ARRAY['intake_drafts','intake_draft_files'] LOOP
    EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
    EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
    EXECUTE format('CREATE POLICY requester_only ON kernel.%I USING
      (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid AND actor=current_setting(''nouniq.actor'',true))',rel);
  END LOOP;
END $$;
GRANT SELECT,INSERT,DELETE ON kernel.intake_drafts,kernel.intake_draft_files TO nouniq_app;
GRANT UPDATE(revision,answers,last_change,updated_at) ON kernel.intake_drafts TO nouniq_app;
