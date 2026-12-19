CREATE FUNCTION kernel.assignment_notice_visible(workspace uuid,request_id uuid,step_id text,kind text,recipient_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='task.queued' THEN EXISTS(SELECT FROM kernel.tasks t JOIN kernel.team_members m USING(tenant,team)
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND m.actor=recipient_id)
 WHEN kind IN ('task.unrouted','approval.unrouted') THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL)
 ELSE true END
$$;
REVOKE ALL ON FUNCTION kernel.assignment_notice_visible(uuid,uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.assignment_notice_visible(uuid,uuid,text,text,text) TO nouniq_app;
CREATE FUNCTION kernel.queue_assignment_notice() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
    SELECT NEW.tenant,NEW.run,NEW.seq,m.actor,m.role,NEW.event,NEW.node FROM kernel.memberships m
    WHERE m.tenant=NEW.tenant AND m.role=CASE WHEN NEW.event='task.queued' THEN 'provider' ELSE 'manager' END
    AND kernel.assignment_notice_visible(NEW.tenant,NEW.run,NEW.node,NEW.event,m.actor);
  RETURN NULL;
END $$;
CREATE TRIGGER queue_assignment_notice AFTER INSERT ON kernel.events FOR EACH ROW
 WHEN (NEW.event IN ('task.unrouted','approval.unrouted','task.queued')) EXECUTE FUNCTION kernel.queue_assignment_notice();
CREATE OR REPLACE FUNCTION kernel.mail_address(message_id uuid, claim uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE address text;
BEGIN
  SELECT u.email INTO address FROM kernel.mail m
  JOIN kernel.memberships member ON (member.tenant,member.actor,member.role)=(m.tenant,m.recipient,m.required_role)
  JOIN auth."user" u ON u.id=m.recipient
  WHERE m.tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid AND m.id=message_id
    AND kernel.assignment_notice_visible(m.tenant,m.run,m.node,m.event,m.recipient)
    AND m.lease=claim AND m.state='sending' AND m.due_at>clock_timestamp()
    AND NOT EXISTS (SELECT 1 FROM kernel.mail_preferences pref WHERE (pref.tenant,pref.actor)=(m.tenant,m.recipient) AND NOT pref.enabled)
    AND (m.event NOT IN ('task.opened','task.reassigned','approval.requested','information.received') OR EXISTS (
      SELECT 1 FROM kernel.tasks t WHERE (t.tenant,t.run,t.node)=(m.tenant,m.run,m.node) AND t.assignee=m.recipient AND t.completed_by IS NULL));
  RETURN address;
END $$;
