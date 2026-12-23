-- ADR-042: a person can ask for something for another person. started_by asked. requested_for needs it.
-- NULL says that the person asked for themselves.
ALTER TABLE kernel.runs ADD COLUMN requested_for text CHECK(requested_for<>started_by),
  ADD FOREIGN KEY(tenant,requested_for) REFERENCES kernel.people ON DELETE SET NULL (requested_for);
CREATE INDEX runs_for_person ON kernel.runs(tenant,requested_for) WHERE requested_for IS NOT NULL;
ALTER TABLE kernel.intake_drafts ADD COLUMN requested_for text CHECK(requested_for<>actor),
  ADD FOREIGN KEY(tenant,requested_for) REFERENCES kernel.people ON DELETE SET NULL (requested_for);
-- A related request gets the person together with its parent.
GRANT UPDATE(requested_for) ON kernel.runs TO nouniq_app;

-- The link in an email to a person without an account. It opens one request. We keep only the digest of its key.
CREATE TABLE kernel.request_links(
  digest text PRIMARY KEY, tenant uuid NOT NULL, run uuid NOT NULL, person text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now()+interval '30 days',
  FOREIGN KEY(tenant,run) REFERENCES kernel.runs, FOREIGN KEY(tenant,person) REFERENCES kernel.people ON DELETE CASCADE
);
CREATE INDEX request_link_person ON kernel.request_links(tenant,person);
ALTER TABLE kernel.request_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.request_links FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.request_links USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,DELETE ON kernel.request_links TO nouniq_app;

-- The page behind the link knows only the key. A link stops when the person joins, is deleted, or does not need the request anymore.
CREATE FUNCTION kernel.open_request_link(link_digest text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT jsonb_build_object('tenant',k.tenant,'run',k.run,'person',k.person) FROM kernel.request_links k
    JOIN kernel.runs r ON (r.tenant,r.run,r.requested_for)=(k.tenant,k.run,k.person)
  WHERE k.digest=link_digest AND k.expires_at>now() AND k.person LIKE 'person:%'
$$;
REVOKE ALL ON FUNCTION kernel.open_request_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.open_request_link(text) TO nouniq_app;

-- The person who needs it gets the same news as the person who asked. A related request sends only its questions.
-- A person without an account cannot read messages in the app, so those stay with the person who asked.
CREATE FUNCTION kernel.news_for_person() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
    SELECT NEW.tenant,NEW.run,NEW.seq,r.requested_for,'initiator',NEW.event,NEW.node FROM kernel.runs r
    JOIN kernel.people p ON (p.tenant,p.actor)=(r.tenant,r.requested_for)
    WHERE (r.tenant,r.run)=(NEW.tenant,NEW.run) AND (r.parent IS NULL OR NEW.event LIKE 'information.%')
      AND NEW.actor<>r.requested_for
      AND (p.actor NOT LIKE 'person:%' OR p.email IS NOT NULL AND NEW.event<>'provider.message');
  RETURN NULL;
END $$;
CREATE TRIGGER news_for_person AFTER INSERT ON kernel.events FOR EACH ROW
  WHEN (NEW.event IN ('run.started','information.requested','information.reminded','information.withdrawn','approval.approved','approval.rejected',
    'approval.timed_out','provisioning.unavailable','requester.update','provider.message','withdrawal.declined','run.cancelled','run.completed'))
  EXECUTE FUNCTION kernel.news_for_person();

-- The same as in 098, and: the requests, links and loans go along when the person joins.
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
      UPDATE kernel.runs r SET requested_for=nullif(join_workspace.subject,r.started_by) WHERE r.tenant=known.tenant AND r.requested_for=known.actor;
      UPDATE kernel.intake_drafts d SET requested_for=nullif(join_workspace.subject,d.actor) WHERE d.tenant=known.tenant AND d.requested_for=known.actor;
      UPDATE kernel.equipment_loans l SET borrower=subject WHERE l.tenant=known.tenant AND l.borrower=known.actor;
      DELETE FROM kernel.request_links k WHERE k.tenant=known.tenant AND k.person=known.actor;
      DELETE FROM kernel.mail_preferences f WHERE f.tenant=known.tenant AND f.actor=known.actor;
      DELETE FROM kernel.people p WHERE p.tenant=known.tenant AND p.actor=known.actor;
    END IF;
  END IF;
  INSERT INTO kernel.memberships VALUES(invitation.tenant,subject,invitation.role) ON CONFLICT DO NOTHING;
  UPDATE kernel.invites SET redeemed_by=subject,redeemed_at=now(),address='@'||split_part(address,'@',2) WHERE digest=code_digest;
  INSERT INTO kernel.events(tenant,definition,revision,actor,authority,event,cause)
    VALUES(invitation.tenant,'Workspace membership',1,subject,invitation.role,'invitation.redeemed',json_build_object('id',invitation.id,'role',invitation.role)::text);
  RETURN jsonb_build_object('tenant',invitation.tenant);
END $$;
