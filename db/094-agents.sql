-- ADR-038: an AI agent has its own role. It works only on the tickets that a person or a workflow gives it.
-- A manager reads everything that it wants to say, before anybody else can see it.
ALTER TABLE kernel.memberships DROP CONSTRAINT memberships_role_check,
  ADD CONSTRAINT memberships_role_check CHECK(role IN ('designer','initiator','provider','manager','worker','agent'));
ALTER TABLE kernel.invites DROP CONSTRAINT invites_role_check,
  ADD CONSTRAINT invites_role_check CHECK(role IN ('initiator','provider','manager','agent'));

-- An agent has no second role, and nobody with another role becomes an agent.
CREATE FUNCTION kernel.agent_stands_alone() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=NEW.tenant AND m.actor=NEW.actor AND m.role<>NEW.role
    AND (m.role='agent' OR NEW.role='agent')) THEN RAISE EXCEPTION 'An agent has no second role'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kernel.agent_stands_alone() FROM PUBLIC;
CREATE TRIGGER agent_stands_alone BEFORE INSERT OR UPDATE ON kernel.memberships FOR EACH ROW EXECUTE FUNCTION kernel.agent_stands_alone();

-- Who can have a job: a person who does the work, or an agent with a manager.
CREATE FUNCTION kernel.can_work(workspace uuid,person text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
  SELECT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=workspace AND m.actor=person AND (m.role='provider' OR m.role='agent'
    AND EXISTS(SELECT FROM kernel.reporting_lines l JOIN kernel.memberships b ON (b.tenant,b.actor)=(l.tenant,l.manager)
      WHERE l.tenant=m.tenant AND l.actor=m.actor AND b.role='manager')))
$$;
REVOKE ALL ON FUNCTION kernel.can_work(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.can_work(uuid,text) TO nouniq_app;

CREATE TABLE kernel.agent_drafts(
  tenant uuid NOT NULL,run uuid NOT NULL,node text NOT NULL,id uuid NOT NULL,
  agent text NOT NULL,assignment_revision integer NOT NULL CHECK(assignment_revision>0),
  kind text NOT NULL CHECK(kind IN ('question','confirmation','message','finish')),
  body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 4000),
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sent','answered','rejected','superseded')),
  -- What the manager sent when it is not the words of the agent, the answer to the agent, or the reason for a no.
  reply text CHECK(length(btrim(reply)) BETWEEN 1 AND 4000),
  reviewed_by text,created_at timestamptz NOT NULL DEFAULT now(),reviewed_at timestamptz,removed_at timestamptz,
  PRIMARY KEY(tenant,run,id),FOREIGN KEY(tenant,run,node) REFERENCES kernel.tasks,
  CHECK((state IN ('sent','answered','rejected'))=(reviewed_by IS NOT NULL)),
  CHECK(state NOT IN ('answered','rejected') OR reply IS NOT NULL)
);
-- One ticket has one draft at a time.
CREATE UNIQUE INDEX agent_draft_waits ON kernel.agent_drafts(tenant,run,node) WHERE state='pending';
ALTER TABLE kernel.agent_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.agent_drafts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.agent_drafts USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE(state,reply,reviewed_by,reviewed_at) ON kernel.agent_drafts TO nouniq_app;

-- An agent asks for its tickets. An email to it would go nowhere.
CREATE FUNCTION kernel.no_mail_to_agents() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=NEW.tenant AND m.actor=NEW.recipient AND m.role='agent') THEN RETURN NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER no_mail_to_agents BEFORE INSERT ON kernel.mail FOR EACH ROW EXECUTE FUNCTION kernel.no_mail_to_agents();

-- The manager of the agent gets the news. Without one, every manager does.
CREATE FUNCTION kernel.agent_draft_notice() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
    SELECT NEW.tenant,NEW.run,NEW.seq,m.actor,m.role,NEW.event,NEW.node FROM kernel.memberships m
    WHERE m.tenant=NEW.tenant AND m.role='manager' AND (NOT kernel.can_work(NEW.tenant,NEW.actor)
      OR m.actor=(SELECT l.manager FROM kernel.reporting_lines l WHERE l.tenant=NEW.tenant AND l.actor=NEW.actor));
  RETURN NULL;
END $$;
CREATE TRIGGER agent_draft_notice AFTER INSERT ON kernel.events FOR EACH ROW
  WHEN (NEW.event='agent.draft_submitted') EXECUTE FUNCTION kernel.agent_draft_notice();

CREATE OR REPLACE FUNCTION kernel.assignment_notice_visible(workspace uuid,request_id uuid,step_id text,kind text,recipient_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='task.queued' THEN EXISTS(SELECT FROM kernel.tasks t JOIN kernel.team_members m USING(tenant,team)
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND m.actor=recipient_id AND kernel.on_shift(m.staffing) AND kernel.current_skills(m.skills,m.staffing) @> t.required_skills)
 WHEN kind IN ('task.unrouted','approval.unrouted') THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.team IS NULL)
 WHEN kind='requester.message' THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee=recipient_id AND t.completed_by IS NULL AND t.cancelled_at IS NULL)
 WHEN kind='approval.requested' THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee=recipient_id AND t.completed_by IS NULL
   AND t.cancelled_at IS NULL AND kernel.coverage_valid(t.tenant,t.coverage_id))
 WHEN kind='agent.draft_submitted' THEN EXISTS(SELECT FROM kernel.agent_drafts d JOIN kernel.tasks t USING(tenant,run,node)
   WHERE (d.tenant,d.run,d.node)=(workspace,request_id,step_id) AND d.state='pending' AND t.assignee=d.agent
   AND t.assignment_revision=d.assignment_revision AND t.completed_by IS NULL AND t.cancelled_at IS NULL)
 ELSE true END
$$;

-- Nobody can turn an agent into a person who does the work, or the other way.
CREATE OR REPLACE FUNCTION kernel.change_member_roles(workspace uuid,person text,expected integer,old_roles text[],new_roles text[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous kernel.member_access; actual text[]; desired text[]; administrator text:=current_setting('nouniq.actor',true);
BEGIN
 IF workspace IS DISTINCT FROM nullif(current_setting('nouniq.tenant',true),'')::uuid OR person=administrator
   OR NOT EXISTS(SELECT FROM kernel.memberships WHERE tenant=workspace AND actor=administrator AND role='designer') THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(workspace::text,87));
 SELECT * INTO previous FROM kernel.member_access WHERE tenant=workspace AND actor=person;
 SELECT array_agg(role ORDER BY role) INTO actual FROM kernel.memberships WHERE tenant=workspace AND actor=person;
 SELECT array_agg(DISTINCT r ORDER BY r) INTO desired FROM unnest(new_roles) r;
 IF actual IS NULL OR actual && ARRAY['designer','worker','agent'] OR previous.suspended IS TRUE
   OR coalesce(previous.revision,0)<>expected OR old_roles IS DISTINCT FROM actual OR desired IS NULL OR actual=desired
   OR cardinality(desired)<>cardinality(new_roles) OR array_position(desired,NULL) IS NOT NULL
   OR NOT desired <@ ARRAY['initiator','provider','manager'] THEN RETURN false; END IF;
 DELETE FROM kernel.memberships WHERE tenant=workspace AND actor=person AND NOT role=ANY(desired);
 INSERT INTO kernel.memberships(tenant,actor,role) SELECT workspace,person,r FROM unnest(desired) r ON CONFLICT DO NOTHING;
 INSERT INTO kernel.member_access VALUES(workspace,person,false,desired,expected+1)
   ON CONFLICT(tenant,actor) DO UPDATE SET roles=excluded.roles,revision=excluded.revision;
 RETURN true;
END $$;

-- The same as in 093, and: an agent joins alone, and its name says what it is.
-- One more answer: {title, alone: true}, when this account has a different role here.
CREATE OR REPLACE FUNCTION kernel.join_workspace(subject text,display_name text,code_digest text,email text,proven boolean) RETURNS jsonb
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
  IF EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=invitation.tenant AND m.actor=subject AND m.role<>invitation.role
    AND (m.role='agent' OR invitation.role='agent')) THEN RETURN jsonb_build_object('title',place,'alone',true); END IF;
  INSERT INTO kernel.people VALUES(invitation.tenant,subject,CASE WHEN invitation.role='agent' AND display_name NOT ILIKE '%(agent)'
    THEN left(display_name,100)||' (agent)' ELSE display_name END) ON CONFLICT DO NOTHING;
  INSERT INTO kernel.memberships VALUES(invitation.tenant,subject,invitation.role) ON CONFLICT DO NOTHING;
  UPDATE kernel.invites SET redeemed_by=subject,redeemed_at=now(),address='@'||split_part(address,'@',2) WHERE digest=code_digest;
  INSERT INTO kernel.events(tenant,definition,revision,actor,authority,event,cause)
    VALUES(invitation.tenant,'Workspace membership',1,subject,invitation.role,'invitation.redeemed',json_build_object('id',invitation.id,'role',invitation.role)::text);
  RETURN jsonb_build_object('tenant',invitation.tenant);
END $$;

-- Old drafts go away with the other words of a request.
CREATE OR REPLACE FUNCTION kernel.retire_conversation(request_id uuid,expected integer) RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE workspace uuid:=nullif(current_setting('nouniq.tenant',true),'')::uuid;
  marker text:='[Removed by retention policy]'; affected integer; total integer:=0;
BEGIN
 IF NOT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=workspace AND m.role='designer'
    AND m.actor=current_setting('nouniq.actor',true)) THEN RAISE EXCEPTION 'Access denied'; END IF;
 IF NOT EXISTS(SELECT FROM kernel.runs r JOIN kernel.retention_policies p USING(tenant)
    WHERE r.tenant=workspace AND r.run=request_id AND r.message_revision=expected AND NOT r.message_hold
      AND r.state IN ('completed','cancelled','rejected') AND r.queued_at<=now()-p.message_days*interval '24 hours'
      AND NOT EXISTS(SELECT FROM kernel.attachments a WHERE a.tenant=workspace AND a.run=request_id AND a.hold)
    FOR UPDATE OF r) THEN RETURN 0; END IF;
 UPDATE kernel.request_updates SET body=marker,removed_at=now() WHERE tenant=workspace AND run=request_id AND removed_at IS NULL;
 GET DIAGNOSTICS affected=ROW_COUNT; total:=affected;
 UPDATE kernel.handoff_notes SET body=marker,removed_at=now() WHERE tenant=workspace AND run=request_id AND removed_at IS NULL;
 GET DIAGNOSTICS affected=ROW_COUNT; total:=total+affected;
 UPDATE kernel.agent_drafts SET body=marker,reply=CASE WHEN reply IS NOT NULL THEN marker END,removed_at=now()
   WHERE tenant=workspace AND run=request_id AND removed_at IS NULL;
 GET DIAGNOSTICS affected=ROW_COUNT; total:=total+affected;
 UPDATE kernel.clarifications SET question=marker,answer=CASE WHEN answer IS NOT NULL THEN marker END,removed_at=now()
   WHERE tenant=workspace AND run=request_id AND removed_at IS NULL;
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN total+affected;
END $$;

-- One row for each connection of an agent (OAuth). Better Auth ties the consent and every token to it by "referenceId".
-- The account side does not read workspaces. The kernel checks the role again on each call.
DO $$ BEGIN
  IF to_regclass('auth."oauthClient"') IS NOT NULL THEN
    CREATE TABLE auth.agent_grant(
      id text PRIMARY KEY,
      "userId" text NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
      tenant uuid NOT NULL,
      client text NOT NULL REFERENCES auth."oauthClient"("clientId") ON DELETE CASCADE,
      name text NOT NULL,
      "sessionId" text NOT NULL,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      "usedAt" timestamptz,
      "expiresAt" timestamptz NOT NULL
    );
    CREATE INDEX agent_grant_person ON auth.agent_grant("userId");
    CREATE INDEX agent_grant_place ON auth.agent_grant(tenant);
    CREATE INDEX agent_grant_session ON auth.agent_grant("sessionId");
    CREATE INDEX agent_grant_client ON auth.agent_grant(client);
    -- Anybody can register a client. The ones that nobody connected go away after a day.
    ALTER TABLE auth."oauthClient" ADD COLUMN "lastGrant" timestamptz;
    CREATE INDEX oauth_refresh_grant ON auth."oauthRefreshToken"("referenceId");
    CREATE INDEX oauth_access_grant ON auth."oauthAccessToken"("referenceId");
    CREATE INDEX oauth_consent_grant ON auth."oauthConsent"("referenceId");
    GRANT SELECT,INSERT,UPDATE,DELETE ON auth.agent_grant TO nouniq_auth;
  END IF;
END $$;
