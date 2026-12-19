ALTER TABLE kernel.tasks ADD COLUMN due_at timestamptz, ADD COLUMN escalated_at timestamptz;
GRANT UPDATE (escalated_at) ON kernel.tasks TO nouniq_app;
CREATE INDEX task_deadlines ON kernel.tasks(tenant,due_at) WHERE completed_by IS NULL AND escalated_at IS NULL AND due_at IS NOT NULL;

-- Work intervals are constructed in the selected local zone before measuring elapsed time.
CREATE FUNCTION kernel.deadline(opened timestamptz, minutes integer, calendar_name text, zone_name text)
RETURNS timestamptz LANGUAGE plpgsql STABLE STRICT SET search_path=pg_catalog AS $$
DECLARE day date := (opened AT TIME ZONE zone_name)::date; begins timestamptz; ends timestamptz;
        remaining interval := make_interval(mins=>minutes);
BEGIN
  IF minutes NOT BETWEEN 1 AND 43200 THEN RAISE EXCEPTION 'Invalid deadline'; END IF;
  IF calendar_name='elapsed' THEN RETURN opened+remaining; END IF;
  IF calendar_name<>'weekdays' THEN RAISE EXCEPTION 'Unknown work calendar'; END IF;
  LOOP
    IF extract(isodow FROM day)<=5 THEN
      begins := greatest(opened,(day+time '09:00') AT TIME ZONE zone_name);
      ends := (day+time '17:00') AT TIME ZONE zone_name;
      IF ends>begins THEN
        IF remaining<=ends-begins THEN RETURN begins+remaining; END IF;
        remaining := remaining-(ends-begins);
      END IF;
    END IF;
    day := day+1;
  END LOOP;
END $$;

CREATE TABLE kernel.attachments(
  tenant uuid NOT NULL, run uuid NOT NULL, id uuid NOT NULL, uploader text NOT NULL,
  name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120), content_type text NOT NULL,
  bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 1 AND 2097152),
  at_intake boolean NOT NULL, added_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant,run,id), FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);

CREATE TABLE kernel.mail_preferences(tenant uuid NOT NULL, actor text NOT NULL, enabled boolean NOT NULL, PRIMARY KEY(tenant,actor));
CREATE TABLE kernel.mail(
  tenant uuid NOT NULL, run uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint NOT NULL, recipient text NOT NULL, required_role text NOT NULL,
  event text NOT NULL, node text, state text NOT NULL DEFAULT 'queued'
    CHECK(state IN ('queued','sending','sent','blocked','suppressed')),
  attempts integer NOT NULL DEFAULT 0, cycle integer NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL DEFAULT now(), lease uuid, problem text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), sent_at timestamptz,
  PRIMARY KEY(tenant,id), UNIQUE(tenant,seq,recipient), FOREIGN KEY(tenant,run) REFERENCES kernel.runs,
  CHECK ((state='sending')=(lease IS NOT NULL))
);
CREATE INDEX pending_mail ON kernel.mail(tenant,due_at) WHERE state IN ('queued','sending');
DO $$ DECLARE rel text; BEGIN
  FOREACH rel IN ARRAY ARRAY['attachments','mail','mail_preferences'] LOOP
    EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
    EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
    EXECUTE format('CREATE POLICY tenant_scope ON kernel.%I USING (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid) WITH CHECK (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)',rel);
  END LOOP;
END $$;
GRANT SELECT, INSERT ON kernel.attachments,kernel.mail TO nouniq_app;
GRANT SELECT,INSERT ON kernel.mail_preferences TO nouniq_app;
GRANT UPDATE(enabled) ON kernel.mail_preferences TO nouniq_app;
GRANT UPDATE(state,attempts,cycle,due_at,lease,problem,sent_at) ON kernel.mail TO nouniq_app;

CREATE FUNCTION kernel.queue_mail() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF NEW.event IN ('run.started','information.requested','approval.approved','approval.rejected','run.completed') THEN
    INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
      SELECT NEW.tenant,NEW.run,NEW.seq,started_by,'initiator',NEW.event,NEW.node FROM kernel.runs
      WHERE tenant=NEW.tenant AND run=NEW.run;
  ELSIF NEW.event IN ('task.opened','task.reassigned','approval.requested','information.received') THEN
    INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
      SELECT NEW.tenant,NEW.run,NEW.seq,assignee,CASE WHEN kind='approval' THEN 'manager' ELSE 'provider' END,NEW.event,NEW.node
      FROM kernel.tasks WHERE tenant=NEW.tenant AND run=NEW.run AND node=NEW.node;
  ELSIF NEW.event='task.escalated' THEN
    INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
      SELECT NEW.tenant,NEW.run,NEW.seq,actor,role,NEW.event,NEW.node FROM kernel.memberships WHERE tenant=NEW.tenant AND role='manager';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER queue_mail AFTER INSERT ON kernel.events FOR EACH ROW EXECUTE FUNCTION kernel.queue_mail();

-- A leased notification is the only path from the worker to an account address.
CREATE FUNCTION kernel.mail_address(message_id uuid, claim uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE address text;
BEGIN
  SELECT u.email INTO address FROM kernel.mail m
  JOIN kernel.memberships member ON (member.tenant,member.actor,member.role)=(m.tenant,m.recipient,m.required_role)
  JOIN auth."user" u ON u.id=m.recipient
  WHERE m.tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid AND m.id=message_id
    AND m.lease=claim AND m.state='sending' AND m.due_at>clock_timestamp()
    AND NOT EXISTS (SELECT 1 FROM kernel.mail_preferences pref WHERE (pref.tenant,pref.actor)=(m.tenant,m.recipient) AND NOT pref.enabled)
    AND (m.event NOT IN ('task.opened','task.reassigned','approval.requested','information.received') OR EXISTS (
      SELECT 1 FROM kernel.tasks t WHERE (t.tenant,t.run,t.node)=(m.tenant,m.run,m.node) AND t.assignee=m.recipient AND t.completed_by IS NULL));
  RETURN address;
END $$;
REVOKE ALL ON FUNCTION kernel.mail_address(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.mail_address(uuid,uuid) TO nouniq_app;
