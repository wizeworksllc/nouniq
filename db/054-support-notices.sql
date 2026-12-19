-- The portal authentication instance stores the verified delivery address in its private name field.
-- Only the worker with a live notification lease can resolve an external recipient.
CREATE FUNCTION kernel.support_address(message_id uuid,claim uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE address text;
BEGIN
  IF to_regclass('auth.support_user') IS NULL THEN RETURN NULL; END IF;
  SELECT nullif(u.name,'') INTO address FROM kernel.mail m
    JOIN kernel.support_tickets s USING(tenant,run)
    JOIN kernel.support_portals p USING(tenant)
    JOIN kernel.runs r USING(tenant,run)
    JOIN auth.support_user u ON 'portal:'||u.id=m.recipient
    WHERE m.tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid AND m.id=message_id
      AND m.lease=claim AND m.state='sending' AND m.due_at>clock_timestamp()
      AND p.enabled AND m.required_role='initiator' AND m.recipient=r.started_by
      AND u."emailVerified" AND split_part(u.email,'@',1)=m.tenant::text;
  RETURN address;
END $$;
REVOKE ALL ON FUNCTION kernel.support_address(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.support_address(uuid,uuid) TO nouniq_app;
