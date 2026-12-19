ALTER TABLE kernel.support_portals ADD COLUMN draft_days int CHECK (draft_days IN (7,30,90,180,365));
ALTER TABLE kernel.support_drafts ADD COLUMN expires_at timestamptz;
GRANT UPDATE(draft_days) ON kernel.support_portals TO nouniq_app;
GRANT UPDATE(expires_at) ON kernel.support_drafts TO nouniq_app;
CREATE INDEX expiring_drafts ON kernel.support_drafts(expires_at,tenant) WHERE expires_at IS NOT NULL;

CREATE FUNCTION kernel.portal_draft_days(address text) RETURNS integer
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT draft_days FROM kernel.support_portals WHERE slug=address AND enabled
$$;
CREATE FUNCTION kernel.draft_workspaces(subject text) RETURNS TABLE(tenant uuid)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT DISTINCT d.tenant FROM kernel.support_drafts d JOIN kernel.memberships m USING(tenant)
 WHERE m.actor=$1 AND m.role='worker' AND d.expires_at<=statement_timestamp()
$$;

-- Neither worker nor portal staff receive draft text or customer identifiers.
CREATE FUNCTION kernel.expire_drafts() RETURNS int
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
 RETURN removed;
END $$;
REVOKE ALL ON FUNCTION kernel.portal_draft_days(text),kernel.draft_workspaces(text),kernel.expire_drafts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.portal_draft_days(text),kernel.draft_workspaces(text),kernel.expire_drafts() TO nouniq_app;
