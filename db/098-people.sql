-- ADR-039: People has everybody at the company. A person without an account is a row that nobody can sign in to.
ALTER TABLE kernel.people
  ADD COLUMN job text CHECK(length(btrim(job)) BETWEEN 1 AND 100),
  ADD COLUMN email text CHECK(length(email)<=254 AND email=lower(email)),
  ADD COLUMN phone text CHECK(length(btrim(phone)) BETWEEN 1 AND 40),
  -- The team that the person belongs to. It gives no work. kernel.team_members does that.
  ADD COLUMN team uuid,
  ADD COLUMN revision integer NOT NULL DEFAULT 0,
  ADD FOREIGN KEY(tenant,team) REFERENCES kernel.teams;
CREATE UNIQUE INDEX one_person_per_email ON kernel.people(tenant,email) WHERE email IS NOT NULL;

-- The app writes the details. It can add and delete only a person without an account.
-- Only joining makes a person who can sign in.
GRANT INSERT(tenant,actor,name,job,email,phone,team),UPDATE(name,job,email,phone,team,revision),DELETE ON kernel.people TO nouniq_app;
CREATE POLICY add_without_account ON kernel.people AS RESTRICTIVE FOR INSERT TO nouniq_app WITH CHECK(actor LIKE 'person:%');
CREATE POLICY delete_without_account ON kernel.people AS RESTRICTIVE FOR DELETE TO nouniq_app USING(actor LIKE 'person:%');

-- The same as in 094, and: a person who was in the list without an account stays the same person.
-- The address must be proven. Without that, anybody could take the place of somebody else.
CREATE OR REPLACE FUNCTION kernel.join_workspace(subject text,display_name text,code_digest text,email text,proven boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE invitation kernel.invites; allowed text[]; place text; known kernel.people;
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
  IF EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=invitation.tenant AND m.actor=subject AND m.role<>invitation.role
    AND (m.role='agent' OR invitation.role='agent')) THEN RETURN jsonb_build_object('title',place,'alone',true); END IF;
  INSERT INTO kernel.people(tenant,actor,name) VALUES(invitation.tenant,subject,CASE WHEN invitation.role='agent' AND display_name NOT ILIKE '%(agent)'
    THEN left(display_name,100)||' (agent)' ELSE display_name END) ON CONFLICT DO NOTHING;
  IF proven IS TRUE AND invitation.role<>'agent' THEN
    SELECT p.* INTO known FROM kernel.people p WHERE p.tenant=invitation.tenant AND p.email=lower(join_workspace.email) AND p.actor LIKE 'person:%' FOR UPDATE;
    IF FOUND THEN
      UPDATE kernel.people p SET email=NULL WHERE p.tenant=known.tenant AND p.actor=known.actor;
      UPDATE kernel.people p SET job=coalesce(p.job,known.job),email=coalesce(p.email,known.email),phone=coalesce(p.phone,known.phone),
        team=coalesce(p.team,known.team),revision=p.revision+1 WHERE p.tenant=known.tenant AND p.actor=subject;
      INSERT INTO kernel.reporting_lines(tenant,actor,manager) SELECT l.tenant,subject,l.manager FROM kernel.reporting_lines l
        WHERE l.tenant=known.tenant AND l.actor=known.actor AND l.manager<>subject ON CONFLICT DO NOTHING;
      DELETE FROM kernel.reporting_lines l WHERE l.tenant=known.tenant AND l.actor=known.actor;
      UPDATE kernel.directory_records d SET custodian=subject WHERE d.tenant=known.tenant AND d.custodian=known.actor;
      DELETE FROM kernel.people p WHERE p.tenant=known.tenant AND p.actor=known.actor;
    END IF;
  END IF;
  INSERT INTO kernel.memberships VALUES(invitation.tenant,subject,invitation.role) ON CONFLICT DO NOTHING;
  UPDATE kernel.invites SET redeemed_by=subject,redeemed_at=now(),address='@'||split_part(address,'@',2) WHERE digest=code_digest;
  INSERT INTO kernel.events(tenant,definition,revision,actor,authority,event,cause)
    VALUES(invitation.tenant,'Workspace membership',1,subject,invitation.role,'invitation.redeemed',json_build_object('id',invitation.id,'role',invitation.role)::text);
  RETURN jsonb_build_object('tenant',invitation.tenant);
END $$;
