ALTER TABLE kernel.service_directory ADD COLUMN child_only boolean NOT NULL DEFAULT false;
GRANT UPDATE(child_only) ON kernel.service_directory TO nouniq_app;
CREATE FUNCTION kernel.service_available(workspace uuid,service text,subject text,child_run boolean) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM kernel.service_directory s WHERE s.tenant=workspace AND s.definition=service AND NOT s.managed AND NOT s.retired
   AND (child_run OR NOT s.child_only)
   AND (s.audience IS NULL OR EXISTS(SELECT FROM kernel.team_members m WHERE (m.tenant,m.team)=(s.tenant,s.audience) AND m.actor=subject)))
$$;
CREATE OR REPLACE FUNCTION kernel.service_available(workspace uuid,service text,subject text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT kernel.service_available(workspace,service,subject,false)
$$;
REVOKE ALL ON FUNCTION kernel.service_available(uuid,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.service_available(uuid,text,text,boolean) TO nouniq_app;
CREATE TABLE kernel.onboarding_installations(
 tenant uuid NOT NULL REFERENCES kernel.workspaces, actor text NOT NULL, command uuid NOT NULL, settings jsonb NOT NULL,
 PRIMARY KEY(tenant,actor,command)
);
ALTER TABLE kernel.onboarding_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.onboarding_installations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.onboarding_installations USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.onboarding_installations TO nouniq_app;
