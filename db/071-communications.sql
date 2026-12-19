ALTER TABLE kernel.retention_policies ADD COLUMN message_days integer CHECK(message_days IN (30,90,180,365,730));
ALTER TABLE kernel.runs ADD COLUMN message_hold boolean NOT NULL DEFAULT false,
  ADD COLUMN message_revision integer NOT NULL DEFAULT 1;
GRANT UPDATE(message_hold,message_revision) ON kernel.runs TO nouniq_app;
ALTER TABLE kernel.request_updates ADD COLUMN removed_at timestamptz;
ALTER TABLE kernel.handoff_notes ADD COLUMN removed_at timestamptz;
ALTER TABLE kernel.clarifications ADD COLUMN removed_at timestamptz;

-- Keep the original record IDs, response timing and confirmation decisions.
-- No general update privilege on the stored conversation is needed.
CREATE FUNCTION kernel.retire_conversation(request_id uuid,expected integer) RETURNS integer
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
 UPDATE kernel.clarifications SET question=marker,answer=CASE WHEN answer IS NOT NULL THEN marker END,removed_at=now()
   WHERE tenant=workspace AND run=request_id AND removed_at IS NULL;
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN total+affected;
END $$;
REVOKE ALL ON FUNCTION kernel.retire_conversation(uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.retire_conversation(uuid,integer) TO nouniq_app;
