-- ADR-038: an agent adds pictures and documents to its drafts. A file waits here, where only a manager can open it.
-- When the manager sends the draft, the file becomes a file of the request. Every other answer removes it.
CREATE TABLE kernel.agent_files(
  tenant uuid NOT NULL,run uuid NOT NULL,node text NOT NULL,id uuid NOT NULL,
  agent text NOT NULL,assignment_revision integer NOT NULL CHECK(assignment_revision>0),
  name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
  -- The agent sends the bytes to an address that has a secret. We keep only the hash of the secret.
  digest text NOT NULL UNIQUE CHECK(length(digest)=64),expires_at timestamptz NOT NULL,
  content_type text,bytes bytea CHECK(octet_length(bytes) BETWEEN 1 AND 10485760),
  draft uuid,added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant,run,id),FOREIGN KEY(tenant,run,node) REFERENCES kernel.tasks,
  FOREIGN KEY(tenant,run,draft) REFERENCES kernel.agent_drafts(tenant,run,id),
  CHECK((bytes IS NULL)=(content_type IS NULL)),CHECK(draft IS NULL OR bytes IS NOT NULL)
);
CREATE INDEX agent_file_drafts ON kernel.agent_files(tenant,run,draft);
CREATE INDEX old_agent_files ON kernel.agent_files(added_at,tenant);
ALTER TABLE kernel.agent_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.agent_files FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.agent_files USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE(content_type,bytes,draft),DELETE ON kernel.agent_files TO nouniq_app;

-- The upload has no sign-in, only the secret. This says whose it is. The kernel checks the agent and the ticket again.
CREATE FUNCTION kernel.agent_upload(secret text) RETURNS TABLE(tenant uuid,agent text,run uuid,id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT f.tenant,f.agent,f.run,f.id FROM kernel.agent_files f WHERE f.digest=secret AND f.expires_at>statement_timestamp()
$$;
REVOKE ALL ON FUNCTION kernel.agent_upload(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.agent_upload(text) TO nouniq_app;

-- A file goes after one day, if no draft that still counts holds it.
CREATE FUNCTION kernel.agent_file_is_old(f kernel.agent_files) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
  SELECT f.added_at<=statement_timestamp()-interval '1 day' AND NOT EXISTS(SELECT FROM kernel.agent_drafts d JOIN kernel.tasks t USING(tenant,run,node)
    WHERE (d.tenant,d.run,d.id)=(f.tenant,f.run,f.draft) AND d.state='pending' AND t.assignee=d.agent
      AND t.assignment_revision=d.assignment_revision AND t.completed_by IS NULL AND t.cancelled_at IS NULL)
$$;
REVOKE ALL ON FUNCTION kernel.agent_file_is_old(kernel.agent_files) FROM PUBLIC;

-- The same as in 090, and the old files of agents.
CREATE OR REPLACE FUNCTION kernel.draft_workspaces(subject text) RETURNS TABLE(tenant uuid)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT DISTINCT d.tenant FROM kernel.support_drafts d JOIN kernel.memberships m USING(tenant)
 WHERE m.actor=$1 AND m.role='worker' AND d.expires_at<=statement_timestamp()
 UNION
 SELECT DISTINCT u.tenant FROM kernel.support_uploads u JOIN kernel.memberships m USING(tenant)
 WHERE m.actor=$1 AND m.role='worker' AND u.added_at<=statement_timestamp()-interval '1 day'
   AND NOT EXISTS(SELECT FROM kernel.support_drafts d WHERE (d.tenant,d.actor,d.id)=(u.tenant,u.actor,u.draft)
     AND (d.expires_at IS NULL OR d.expires_at>statement_timestamp()))
 UNION
 SELECT DISTINCT f.tenant FROM kernel.agent_files f JOIN kernel.memberships m USING(tenant)
 WHERE m.actor=$1 AND m.role='worker' AND kernel.agent_file_is_old(f)
$$;
CREATE OR REPLACE FUNCTION kernel.expire_drafts() RETURNS int
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE workspace uuid:=nullif(current_setting('nouniq.tenant',true),'')::uuid; removed int;
BEGIN
 IF NOT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=workspace AND m.role='worker'
     AND m.actor=current_setting('nouniq.actor',true)) THEN RAISE EXCEPTION 'Access denied'; END IF;
 WITH batch AS (SELECT d.actor,d.id FROM kernel.support_drafts d WHERE d.tenant=workspace
    AND d.expires_at<=statement_timestamp() ORDER BY d.expires_at,d.id LIMIT 256 FOR UPDATE SKIP LOCKED)
 DELETE FROM kernel.support_drafts d USING batch b
 WHERE d.tenant=workspace AND (d.actor,d.id)=(b.actor,b.id);
 GET DIAGNOSTICS removed = ROW_COUNT;
 WITH old AS (SELECT u.actor,u.id FROM kernel.support_uploads u WHERE u.tenant=workspace
    AND u.added_at<=statement_timestamp()-interval '1 day'
    AND NOT EXISTS(SELECT FROM kernel.support_drafts d WHERE (d.tenant,d.actor,d.id)=(u.tenant,u.actor,u.draft)
      AND (d.expires_at IS NULL OR d.expires_at>statement_timestamp()))
    ORDER BY u.added_at,u.id LIMIT 256 FOR UPDATE SKIP LOCKED)
 DELETE FROM kernel.support_uploads u USING old o WHERE u.tenant=workspace AND (u.actor,u.id)=(o.actor,o.id);
 WITH old AS (SELECT f.run,f.id FROM kernel.agent_files f WHERE f.tenant=workspace AND kernel.agent_file_is_old(f)
    ORDER BY f.added_at,f.id LIMIT 256 FOR UPDATE SKIP LOCKED)
 DELETE FROM kernel.agent_files f USING old o WHERE f.tenant=workspace AND (f.run,f.id)=(o.run,o.id);
 RETURN removed;
END $$;
