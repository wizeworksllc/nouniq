CREATE TABLE kernel.member_access(
  tenant uuid NOT NULL,actor text NOT NULL,suspended boolean NOT NULL,roles text[] NOT NULL,
  revision integer NOT NULL CHECK(revision>0),PRIMARY KEY(tenant,actor),
  FOREIGN KEY(tenant,actor) REFERENCES kernel.people
);
ALTER TABLE kernel.member_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.member_access FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.member_access USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT ON kernel.member_access TO nouniq_app;

CREATE FUNCTION kernel.change_member_access(workspace uuid,person text,disable boolean,expected integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous kernel.member_access; saved text[]; administrator text:=current_setting('nouniq.actor',true);
BEGIN
  IF workspace IS DISTINCT FROM nullif(current_setting('nouniq.tenant',true),'')::uuid OR person=administrator
    OR NOT EXISTS(SELECT FROM kernel.memberships WHERE tenant=workspace AND actor=administrator AND role='designer')
    OR NOT EXISTS(SELECT FROM kernel.people WHERE tenant=workspace AND actor=person) THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(workspace::text,87));
  SELECT * INTO previous FROM kernel.member_access WHERE tenant=workspace AND actor=person;
  IF coalesce(previous.revision,0)<>expected OR coalesce(previous.suspended,false)=disable THEN RETURN false; END IF;
  IF disable THEN
    SELECT array_agg(role ORDER BY role) INTO saved FROM kernel.memberships WHERE tenant=workspace AND actor=person;
    IF saved IS NULL OR saved && ARRAY['designer','worker'] THEN RETURN false; END IF;
    DELETE FROM kernel.memberships WHERE tenant=workspace AND actor=person;
  ELSE
    saved:=previous.roles;
    IF saved IS NULL OR saved && ARRAY['designer','worker'] THEN RETURN false; END IF;
    INSERT INTO kernel.memberships(tenant,actor,role) SELECT workspace,person,unnest(saved);
  END IF;
  INSERT INTO kernel.member_access VALUES(workspace,person,disable,saved,expected+1)
    ON CONFLICT(tenant,actor) DO UPDATE SET suspended=excluded.suspended,roles=excluded.roles,revision=excluded.revision;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION kernel.change_member_access(uuid,text,boolean,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.change_member_access(uuid,text,boolean,integer) TO nouniq_app;

CREATE OR REPLACE FUNCTION kernel.join_workspace(subject text,display_name text,code_digest text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE invitation kernel.invites;
BEGIN
  SELECT * INTO invitation FROM kernel.invites WHERE digest=code_digest FOR UPDATE;
  IF NOT FOUND OR invitation.revoked_at IS NOT NULL THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock_shared(hashtextextended(invitation.tenant::text,87));
  IF EXISTS(SELECT FROM kernel.member_access WHERE tenant=invitation.tenant AND actor=subject AND suspended) THEN RETURN NULL; END IF;
  IF invitation.redeemed_by=subject THEN RETURN invitation.tenant; END IF;
  IF invitation.redeemed_by IS NOT NULL OR invitation.expires_at <= now() THEN RETURN NULL; END IF;
  INSERT INTO kernel.people VALUES(invitation.tenant,subject,display_name) ON CONFLICT DO NOTHING;
  INSERT INTO kernel.memberships VALUES(invitation.tenant,subject,invitation.role) ON CONFLICT DO NOTHING;
  UPDATE kernel.invites SET redeemed_by=subject,redeemed_at=now() WHERE digest=code_digest;
  INSERT INTO kernel.events(tenant,definition,revision,actor,authority,event,cause)
    VALUES(invitation.tenant,'Workspace membership',1,subject,invitation.role,'invitation.redeemed',json_build_object('id',invitation.id,'role',invitation.role)::text);
  RETURN invitation.tenant;
END $$;
