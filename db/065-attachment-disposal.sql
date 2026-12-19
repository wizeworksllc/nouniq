-- Preserve replay verification without retaining the original filename or payload.
CREATE TABLE kernel.attachment_disposals (
  tenant uuid NOT NULL,run uuid NOT NULL,id uuid NOT NULL,at_intake boolean NOT NULL,
  name_hash text NOT NULL,content_hash text NOT NULL,revision integer NOT NULL,
  actor text NOT NULL,reason text NOT NULL,disposed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant,run,id),FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);
ALTER TABLE kernel.attachment_disposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.attachment_disposals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.attachment_disposals USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT ON kernel.attachment_disposals TO nouniq_app;

-- No general DELETE privilege. Recheck the current file revision, digest,
-- request status, hold and administrator membership under the same statement.
CREATE FUNCTION kernel.dispose_attachment(request_id uuid,file_id uuid,expected int,digest text,code text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE workspace uuid:=nullif(current_setting('nouniq.tenant',true),'')::uuid;
  principal text:=current_setting('nouniq.actor',true);
BEGIN
 IF code IS NULL OR code NOT IN ('expired','mistake','privacy') OR NOT EXISTS(
   SELECT FROM kernel.memberships m WHERE m.tenant=workspace AND m.actor=principal AND m.role='designer'
 ) THEN RAISE EXCEPTION 'Access denied'; END IF;
 WITH removed AS (
    DELETE FROM kernel.attachments a USING kernel.runs r
    WHERE a.tenant=workspace AND a.run=request_id AND a.id=file_id AND a.control_revision=expected
      AND NOT a.hold AND (a.tenant,a.run)=(r.tenant,r.run) AND r.state IN ('completed','cancelled','rejected')
      AND encode(sha256(a.bytes),'hex')=digest
    RETURNING a.run,a.id,a.at_intake,a.name,a.bytes
 ) INSERT INTO kernel.attachment_disposals(tenant,run,id,at_intake,name_hash,content_hash,revision,actor,reason)
 SELECT workspace,run,id,at_intake,encode(sha256(convert_to(name,'UTF8')),'hex'),encode(sha256(bytes),'hex'),expected,principal,code FROM removed;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION kernel.dispose_attachment(uuid,uuid,int,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.dispose_attachment(uuid,uuid,int,text,text) TO nouniq_app;
