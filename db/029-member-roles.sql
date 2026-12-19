CREATE FUNCTION kernel.change_member_roles(workspace uuid,person text,expected integer,old_roles text[],new_roles text[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE previous kernel.member_access; actual text[]; desired text[]; administrator text:=current_setting('nouniq.actor',true);
BEGIN
 IF workspace IS DISTINCT FROM nullif(current_setting('nouniq.tenant',true),'')::uuid OR person=administrator
   OR NOT EXISTS(SELECT FROM kernel.memberships WHERE tenant=workspace AND actor=administrator AND role='designer') THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(workspace::text,87));
 SELECT * INTO previous FROM kernel.member_access WHERE tenant=workspace AND actor=person;
 SELECT array_agg(role ORDER BY role) INTO actual FROM kernel.memberships WHERE tenant=workspace AND actor=person;
 SELECT array_agg(DISTINCT r ORDER BY r) INTO desired FROM unnest(new_roles) r;
 IF actual IS NULL OR actual && ARRAY['designer','worker'] OR previous.suspended IS TRUE
   OR coalesce(previous.revision,0)<>expected OR old_roles IS DISTINCT FROM actual OR desired IS NULL OR actual=desired
   OR cardinality(desired)<>cardinality(new_roles) OR array_position(desired,NULL) IS NOT NULL
   OR NOT desired <@ ARRAY['initiator','provider','manager'] THEN RETURN false; END IF;
 DELETE FROM kernel.memberships WHERE tenant=workspace AND actor=person AND NOT role=ANY(desired);
 INSERT INTO kernel.memberships(tenant,actor,role) SELECT workspace,person,r FROM unnest(desired) r ON CONFLICT DO NOTHING;
 INSERT INTO kernel.member_access VALUES(workspace,person,false,desired,expected+1)
   ON CONFLICT(tenant,actor) DO UPDATE SET roles=excluded.roles,revision=excluded.revision;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION kernel.change_member_roles(uuid,text,integer,text[],text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.change_member_roles(uuid,text,integer,text[],text[]) TO nouniq_app;
