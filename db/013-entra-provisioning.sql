CREATE TABLE kernel.entra_members(
 tenant uuid NOT NULL,actor text NOT NULL,object_id uuid NOT NULL,
 PRIMARY KEY(tenant,actor), UNIQUE(tenant,object_id),FOREIGN KEY(tenant,actor) REFERENCES kernel.people
);
CREATE TABLE kernel.provisioning(
 tenant uuid NOT NULL,run uuid NOT NULL,node text NOT NULL, group_id uuid NOT NULL,object_id uuid,
 fallback text NOT NULL, state text NOT NULL CHECK(state IN ('queued','sending','confirmed','manual')),
 attempts integer NOT NULL DEFAULT 0,lease uuid,due_at timestamptz NOT NULL DEFAULT now(), problem text,
 PRIMARY KEY(tenant,run,node),FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);
CREATE INDEX provisioning_due ON kernel.provisioning(tenant,due_at) WHERE state IN ('queued','sending');
DO $$ DECLARE rel text; BEGIN FOREACH rel IN ARRAY ARRAY['entra_members','provisioning'] LOOP
 EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
 EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
 EXECUTE format('CREATE POLICY tenant_scope ON kernel.%I USING (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)',rel);
END LOOP;END $$;
GRANT SELECT,INSERT ON kernel.entra_members,kernel.provisioning TO nouniq_app;
GRANT UPDATE(object_id),DELETE ON kernel.entra_members TO nouniq_app;
GRANT UPDATE(state,attempts,lease,due_at,problem) ON kernel.provisioning TO nouniq_app;
