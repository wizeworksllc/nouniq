CREATE TABLE kernel.retention_policies(
  tenant uuid PRIMARY KEY, revision integer NOT NULL CHECK(revision>0),
  draft_days integer CHECK(draft_days IN (30,90,180,365,730)),
  file_days integer CHECK(file_days IN (30,90,180,365,730))
);
ALTER TABLE kernel.retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.retention_policies FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON kernel.retention_policies USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid)
  WITH CHECK(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE ON kernel.retention_policies TO nouniq_app;

-- An administrator receives totals only. Never expose the owners or contents of private drafts.
CREATE FUNCTION kernel.retention_drafts(expected text) RETURNS TABLE(total integer,fingerprint text)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE workspace uuid:=nullif(current_setting('nouniq.tenant',true),'')::uuid;
  ages integer; batch jsonb; removed integer;
BEGIN
 IF NOT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=workspace AND m.role='designer'
     AND m.actor=current_setting('nouniq.actor',true)) THEN RAISE EXCEPTION 'Access denied'; END IF;
 SELECT draft_days INTO ages FROM kernel.retention_policies WHERE tenant=workspace;
 SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.updated_at,s.id,s.actor),'[]') INTO batch FROM (
   SELECT actor,id,revision,updated_at FROM kernel.intake_drafts
    WHERE tenant=workspace AND updated_at<=now()-ages*interval '24 hours'
    ORDER BY updated_at,id,actor LIMIT 100 FOR UPDATE
 ) s;
 total:=jsonb_array_length(batch);
 fingerprint:=encode(sha256(convert_to(batch::text,'UTF8')),'hex');
 IF expected IS NOT NULL AND fingerprint=expected THEN
   DELETE FROM kernel.intake_drafts d USING jsonb_to_recordset(batch) AS b(actor text,id uuid,revision integer)
   WHERE d.tenant=workspace AND (d.actor,d.id,d.revision)=(b.actor,b.id,b.revision);
   GET DIAGNOSTICS removed=ROW_COUNT;
   IF removed<>total THEN RAISE EXCEPTION 'Draft batch changed'; END IF;
 END IF;
 RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION kernel.retention_drafts(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.retention_drafts(text) TO nouniq_app;
