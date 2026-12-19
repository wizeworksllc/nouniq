-- Applied once under the migration runner's advisory lock and transaction.
ALTER TABLE kernel.memberships DROP CONSTRAINT memberships_role_check,
  ADD CHECK (role IN ('designer','initiator','provider','manager','worker'));
ALTER TABLE kernel.runs DROP CONSTRAINT runs_state_check, DROP CONSTRAINT runs_check,
  ADD CHECK (state IN ('ready','waiting','completed','rejected')),
  ADD CHECK ((state IN ('completed','rejected')) = (outcome IS NOT NULL));
ALTER TABLE kernel.tasks ADD COLUMN kind text NOT NULL DEFAULT 'humanTask' CHECK (kind IN ('humanTask','approval')),
  ADD COLUMN decision text CHECK (decision IN ('approved','rejected'));
CREATE TABLE kernel.workspaces (
  tenant uuid PRIMARY KEY, title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 100),
  created_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  creation_key uuid NOT NULL, UNIQUE (created_by,creation_key)
);
CREATE TABLE kernel.people (
  tenant uuid NOT NULL REFERENCES kernel.workspaces, actor text NOT NULL, name text NOT NULL,
  PRIMARY KEY (tenant,actor)
);
CREATE TABLE kernel.invites (
  digest text PRIMARY KEY, tenant uuid NOT NULL REFERENCES kernel.workspaces, role text NOT NULL
    CHECK (role IN ('initiator','provider','manager')), issued_by text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '1 day', redeemed_by text, redeemed_at timestamptz
);
CREATE INDEX memberships_by_actor ON kernel.memberships(actor,tenant);
DO $$
DECLARE rel text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['workspaces','people','invites'] LOOP
    EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
    EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
    EXECUTE format('CREATE POLICY tenant_scope ON kernel.%I USING
      (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)', rel);
  END LOOP;
END $$;
GRANT SELECT ON kernel.people,kernel.workspaces TO nouniq_app;
GRANT INSERT ON kernel.invites TO nouniq_app;
GRANT UPDATE(decision) ON kernel.tasks TO nouniq_app;

-- Cross-tenant discovery/provisioning is limited to these operations. The HTTP host supplies
-- the session subject. Privileged functions qualify all names and never execute dynamic SQL.
CREATE FUNCTION kernel.list_workspaces(subject text)
RETURNS TABLE(tenant uuid,title text,roles text[]) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT w.tenant,w.title,array_agg(m.role ORDER BY m.role) FROM kernel.workspaces w
  JOIN kernel.memberships m ON m.tenant=w.tenant WHERE m.actor=subject
  GROUP BY w.tenant,w.title ORDER BY w.title,w.tenant
$$;
CREATE FUNCTION kernel.create_workspace(subject text,display_name text,title text,request_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE workspace uuid := gen_random_uuid();
BEGIN
  INSERT INTO kernel.workspaces(tenant,title,created_by,creation_key) VALUES(workspace,title,subject,request_id)
    ON CONFLICT (created_by,creation_key) DO NOTHING;
  IF NOT FOUND THEN
    SELECT w.tenant INTO workspace FROM kernel.workspaces w WHERE w.created_by=subject AND w.creation_key=request_id AND w.title=$3;
    RETURN workspace;
  END IF;
  INSERT INTO kernel.people VALUES(workspace,subject,display_name);
  INSERT INTO kernel.memberships SELECT workspace,subject,r FROM unnest(ARRAY['designer','initiator','manager','provider']) r;
  INSERT INTO kernel.memberships VALUES(workspace,'local-worker','worker');
  RETURN workspace;
END $$;
CREATE FUNCTION kernel.join_workspace(subject text,display_name text,code_digest text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE invitation kernel.invites;
BEGIN
  SELECT * INTO invitation FROM kernel.invites WHERE digest=code_digest FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF invitation.redeemed_by=subject THEN RETURN invitation.tenant; END IF;
  IF invitation.redeemed_by IS NOT NULL OR invitation.expires_at <= now() THEN RETURN NULL; END IF;
  INSERT INTO kernel.people VALUES(invitation.tenant,subject,display_name) ON CONFLICT DO NOTHING;
  INSERT INTO kernel.memberships VALUES(invitation.tenant,subject,invitation.role) ON CONFLICT DO NOTHING;
  UPDATE kernel.invites SET redeemed_by=subject,redeemed_at=now() WHERE digest=code_digest;
  RETURN invitation.tenant;
END $$;
REVOKE ALL ON FUNCTION kernel.list_workspaces(text),kernel.create_workspace(text,text,text,uuid),kernel.join_workspace(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.list_workspaces(text),kernel.create_workspace(text,text,text,uuid),kernel.join_workspace(text,text,text) TO nouniq_app;
