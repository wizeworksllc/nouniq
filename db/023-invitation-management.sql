ALTER TABLE kernel.invites ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid(), ADD COLUMN revoked_at timestamptz;
CREATE UNIQUE INDEX invite_public_id ON kernel.invites(tenant,id);
CREATE INDEX invite_chronology ON kernel.invites(tenant,expires_at DESC,id);
GRANT SELECT(id,tenant,issued_by,role,expires_at,redeemed_at,redeemed_by,revoked_at),UPDATE(revoked_at) ON kernel.invites TO nouniq_app;
CREATE OR REPLACE FUNCTION kernel.join_workspace(subject text,display_name text,code_digest text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE invitation kernel.invites;
BEGIN
  SELECT * INTO invitation FROM kernel.invites WHERE digest=code_digest FOR UPDATE;
  IF NOT FOUND OR invitation.revoked_at IS NOT NULL THEN RETURN NULL; END IF;
  IF invitation.redeemed_by=subject THEN RETURN invitation.tenant; END IF;
  IF invitation.redeemed_by IS NOT NULL OR invitation.expires_at <= now() THEN RETURN NULL; END IF;
  INSERT INTO kernel.people VALUES(invitation.tenant,subject,display_name) ON CONFLICT DO NOTHING;
  INSERT INTO kernel.memberships VALUES(invitation.tenant,subject,invitation.role) ON CONFLICT DO NOTHING;
  UPDATE kernel.invites SET redeemed_by=subject,redeemed_at=now() WHERE digest=code_digest;
  INSERT INTO kernel.events(tenant,definition,revision,actor,authority,event,cause)
    VALUES(invitation.tenant,'Workspace membership',1,subject,invitation.role,'invitation.redeemed',json_build_object('id',invitation.id,'role',invitation.role)::text);
  RETURN invitation.tenant;
END $$;
