-- ADR-037: a workspace can say whose email fits, and a code can be for one person.
CREATE TABLE kernel.email_rules(
  tenant uuid PRIMARY KEY REFERENCES kernel.workspaces,
  revision integer NOT NULL CHECK(revision>0),
  enabled boolean NOT NULL,
  -- Only the part after the @. The list stays when it is off.
  domains text[] NOT NULL CHECK(cardinality(domains) BETWEEN 1 AND 50 AND array_position(domains,NULL) IS NULL)
);
ALTER TABLE kernel.email_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.email_rules FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.email_rules USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE ON kernel.email_rules TO nouniq_app;

-- A code for one address. When the code is used, stopped or too old, only "@company.example" stays.
ALTER TABLE kernel.invites ADD COLUMN address text CHECK(address=lower(address) AND address LIKE '%@_%' AND length(address)<=254);
GRANT SELECT(address),UPDATE(address) ON kernel.invites TO nouniq_app;
CREATE FUNCTION kernel.forget_invite_addresses() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  UPDATE kernel.invites SET address='@'||split_part(address,'@',2)
  WHERE address NOT LIKE '@%' AND (redeemed_at IS NOT NULL OR revoked_at IS NOT NULL OR expires_at<=now())
$$;
REVOKE ALL ON FUNCTION kernel.forget_invite_addresses() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.forget_invite_addresses() TO nouniq_app;

-- The web host gives the address from its own session, and says if a code proved it.
-- The answer is null, or {tenant}, or {title, outside: the list}, or {title, prove: true}.
CREATE FUNCTION kernel.join_workspace(subject text,display_name text,code_digest text,email text,proven boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE invitation kernel.invites; allowed text[]; place text;
BEGIN
  SELECT * INTO invitation FROM kernel.invites WHERE digest=code_digest FOR UPDATE;
  IF NOT FOUND OR invitation.revoked_at IS NOT NULL THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock_shared(hashtextextended(invitation.tenant::text,87));
  IF EXISTS(SELECT FROM kernel.member_access WHERE tenant=invitation.tenant AND actor=subject AND suspended) THEN RETURN NULL; END IF;
  IF invitation.redeemed_by=subject THEN RETURN jsonb_build_object('tenant',invitation.tenant); END IF;
  IF invitation.redeemed_by IS NOT NULL OR invitation.expires_at <= now() THEN RETURN NULL; END IF;
  SELECT title INTO place FROM kernel.workspaces WHERE tenant=invitation.tenant;
  IF invitation.address IS NOT NULL THEN
    -- We do not say which address, because the code can be in the wrong hands.
    IF invitation.address IS DISTINCT FROM lower(email) THEN RETURN jsonb_build_object('title',place,'outside','[]'::jsonb); END IF;
  -- A person who is in already stays in, and can get one more job.
  ELSIF NOT EXISTS(SELECT FROM kernel.memberships WHERE tenant=invitation.tenant AND actor=subject) THEN
    SELECT domains INTO allowed FROM kernel.email_rules WHERE tenant=invitation.tenant AND enabled;
    IF allowed IS NOT NULL AND (split_part(lower(email),'@',2)=ANY(allowed)) IS NOT TRUE THEN
      RETURN jsonb_build_object('title',place,'outside',to_jsonb(allowed));
    END IF;
  END IF;
  IF (invitation.address IS NOT NULL OR allowed IS NOT NULL) AND proven IS NOT TRUE THEN
    RETURN jsonb_build_object('title',place,'prove',true);
  END IF;
  INSERT INTO kernel.people VALUES(invitation.tenant,subject,display_name) ON CONFLICT DO NOTHING;
  INSERT INTO kernel.memberships VALUES(invitation.tenant,subject,invitation.role) ON CONFLICT DO NOTHING;
  UPDATE kernel.invites SET redeemed_by=subject,redeemed_at=now(),address='@'||split_part(address,'@',2) WHERE digest=code_digest;
  INSERT INTO kernel.events(tenant,definition,revision,actor,authority,event,cause)
    VALUES(invitation.tenant,'Workspace membership',1,subject,invitation.role,'invitation.redeemed',json_build_object('id',invitation.id,'role',invitation.role)::text);
  RETURN jsonb_build_object('tenant',invitation.tenant);
END $$;
REVOKE ALL ON FUNCTION kernel.join_workspace(text,text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.join_workspace(text,text,text,text,boolean) TO nouniq_app;
-- The version before this one does not know the address. It must not go around the list, also after a rollback.
CREATE OR REPLACE FUNCTION kernel.join_workspace(subject text,display_name text,code_digest text) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT (kernel.join_workspace(subject,display_name,code_digest,'',false)->>'tenant')::uuid
$$;

-- The lists that a new address of this person must fit.
CREATE FUNCTION kernel.email_limits(subject text) RETURNS TABLE(title text,domains text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT w.title,r.domains FROM kernel.email_rules r JOIN kernel.workspaces w USING(tenant)
  WHERE r.enabled AND EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=r.tenant AND m.actor=subject) ORDER BY w.title,w.tenant
$$;
REVOKE ALL ON FUNCTION kernel.email_limits(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.email_limits(text) TO nouniq_app;

-- A code that proves an address: for a new account, or for an account from before.
-- A staged copy of one workspace has no accounts.
DO $$ BEGIN
  IF to_regclass('auth."user"') IS NOT NULL THEN
    CREATE TABLE auth.email_proof(
      id uuid PRIMARY KEY,
      email text NOT NULL,
      "userId" text REFERENCES auth."user"(id) ON DELETE CASCADE,
      "codeHash" text,
      tries integer NOT NULL DEFAULT 0,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      "expiresAt" timestamptz NOT NULL
    );
    CREATE INDEX email_proof_person ON auth.email_proof("userId");
    GRANT SELECT,INSERT,UPDATE,DELETE ON auth.email_proof TO nouniq_auth;
  END IF;
END $$;
