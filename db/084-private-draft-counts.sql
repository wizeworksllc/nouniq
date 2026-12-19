-- Requester-only row policies stay intact. This fixed projection has no caller-supplied filters.
CREATE FUNCTION kernel.current_draft_counts()
RETURNS TABLE(channel text,pending integer,inactive integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE workspace uuid:=nullif(current_setting('nouniq.tenant',true),'')::uuid;
BEGIN
 IF NOT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=workspace AND m.role='manager'
   AND m.actor=current_setting('nouniq.actor',true)) THEN RAISE EXCEPTION 'Access denied'; END IF;
 RETURN QUERY
   SELECT 'Workspace'::text,count(*)::integer,count(*) FILTER(WHERE updated_at<=now()-interval '168 hours')::integer
     FROM kernel.intake_drafts WHERE tenant=workspace
   UNION ALL
   SELECT 'Portal'::text,count(*)::integer,count(*) FILTER(WHERE updated_at<=now()-interval '168 hours')::integer
     FROM kernel.support_drafts WHERE tenant=workspace AND (expires_at IS NULL OR expires_at>now());
END $$;
REVOKE ALL ON FUNCTION kernel.current_draft_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.current_draft_counts() TO nouniq_app;
