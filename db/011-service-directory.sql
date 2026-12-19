CREATE TABLE kernel.service_directory (
 tenant uuid NOT NULL, definition text NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
 managed boolean NOT NULL DEFAULT false, retired boolean NOT NULL DEFAULT false, audience uuid, review_on date, hours text NOT NULL DEFAULT '',
 revision integer NOT NULL DEFAULT 1, PRIMARY KEY(tenant,definition), UNIQUE(tenant,id),
 FOREIGN KEY(tenant,definition) REFERENCES kernel.drafts, FOREIGN KEY(tenant,audience) REFERENCES kernel.teams
);
INSERT INTO kernel.service_directory(tenant,definition) SELECT tenant,definition FROM kernel.drafts;
CREATE FUNCTION kernel.register_service() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO kernel.service_directory(tenant,definition) VALUES(NEW.tenant,NEW.definition); RETURN NEW; END $$;
CREATE TRIGGER register_service AFTER INSERT ON kernel.drafts FOR EACH ROW EXECUTE FUNCTION kernel.register_service();
CREATE TABLE kernel.directory_records(
 tenant uuid NOT NULL REFERENCES kernel.workspaces, id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('asset','place')),
 reference text NOT NULL, title text NOT NULL, custodian text, archived boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1, created_by text NOT NULL, PRIMARY KEY(tenant,id), UNIQUE(tenant,kind,reference),
 FOREIGN KEY(tenant,custodian) REFERENCES kernel.people
);
CREATE TABLE kernel.notification_reads(
 tenant uuid NOT NULL, actor text NOT NULL, mail uuid NOT NULL, PRIMARY KEY(tenant,actor,mail),
 FOREIGN KEY(tenant,mail) REFERENCES kernel.mail(tenant,id)
);
DO $$ DECLARE rel text;
BEGIN FOREACH rel IN ARRAY ARRAY['service_directory','directory_records','notification_reads'] LOOP
 EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
 EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
 EXECUTE format('CREATE POLICY tenant_scope ON kernel.%I USING (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)',rel);
END LOOP; END $$;
GRANT SELECT,INSERT ON kernel.service_directory,kernel.directory_records,kernel.notification_reads TO nouniq_app;
GRANT UPDATE(managed,retired,audience,review_on,hours,revision) ON kernel.service_directory TO nouniq_app;
GRANT UPDATE(title,custodian,archived,revision) ON kernel.directory_records TO nouniq_app;
CREATE FUNCTION kernel.service_available(workspace uuid,service text,subject text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM kernel.service_directory s WHERE s.tenant=workspace AND s.definition=service AND NOT s.managed AND NOT s.retired
   AND (s.audience IS NULL OR EXISTS(SELECT FROM kernel.team_members m WHERE (m.tenant,m.team)=(s.tenant,s.audience) AND m.actor=subject)))
$$;
REVOKE ALL ON FUNCTION kernel.service_available(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.service_available(uuid,text,text) TO nouniq_app;

CREATE UNIQUE INDEX one_general_service ON kernel.service_directory(tenant) WHERE managed;
ALTER TABLE kernel.runs ADD COLUMN subject text;
GRANT UPDATE(subject) ON kernel.runs TO nouniq_app;
