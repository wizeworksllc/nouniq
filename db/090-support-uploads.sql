-- A customer adds files one at a time while they write. A file waits here until the question goes out,
-- so a picture can stand in the text before the request exists. Each file belongs to one question that
-- is not sent yet (draft: the same id as the saved draft, if there is one). Only the customer who added it can read it.
CREATE TABLE kernel.support_uploads (
 tenant uuid NOT NULL REFERENCES kernel.workspaces, actor text NOT NULL CHECK (actor LIKE 'portal:%'),
 draft uuid NOT NULL, id uuid NOT NULL, name text NOT NULL, content_type text NOT NULL, bytes bytea NOT NULL,
 added_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (tenant,actor,id)
);
ALTER TABLE kernel.support_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.support_uploads FORCE ROW LEVEL SECURITY;
CREATE POLICY own_upload ON kernel.support_uploads USING(
 tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid AND actor=current_setting('nouniq.actor',true)
);
GRANT SELECT,INSERT,DELETE ON kernel.support_uploads TO nouniq_app;
CREATE INDEX support_upload_drafts ON kernel.support_uploads(tenant,actor,draft);
CREATE INDEX old_support_uploads ON kernel.support_uploads(added_at,tenant);

-- The customer's own words with their marks and pictures. The request keeps the same words without marks.
ALTER TABLE kernel.support_tickets ADD COLUMN description text CHECK (length(description)<=20000);

-- Files of a question that was not kept as a draft go after one day. Files of an old draft go with the draft.
CREATE OR REPLACE FUNCTION kernel.draft_workspaces(subject text) RETURNS TABLE(tenant uuid)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT DISTINCT d.tenant FROM kernel.support_drafts d JOIN kernel.memberships m USING(tenant)
 WHERE m.actor=$1 AND m.role='worker' AND d.expires_at<=statement_timestamp()
 UNION
 SELECT DISTINCT u.tenant FROM kernel.support_uploads u JOIN kernel.memberships m USING(tenant)
 WHERE m.actor=$1 AND m.role='worker' AND u.added_at<=statement_timestamp()-interval '1 day'
   AND NOT EXISTS(SELECT FROM kernel.support_drafts d WHERE (d.tenant,d.actor,d.id)=(u.tenant,u.actor,u.draft)
     AND (d.expires_at IS NULL OR d.expires_at>statement_timestamp()))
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
 RETURN removed;
END $$;
