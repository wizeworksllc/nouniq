-- Message bodies stay in the conversation. The audit event references only the submission ID.
CREATE TABLE kernel.request_updates(
  tenant uuid NOT NULL, run uuid NOT NULL, node text NOT NULL, id uuid NOT NULL,
  author text NOT NULL, role text NOT NULL CHECK(role IN ('initiator','provider')),
  assignment_revision integer NOT NULL CHECK(assignment_revision>0),
  body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 1000),
  sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant,run,id), FOREIGN KEY(tenant,run,node) REFERENCES kernel.tasks
);
CREATE INDEX request_update_order ON kernel.request_updates(tenant,run,sent_at DESC,id DESC);
ALTER TABLE kernel.request_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.request_updates FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.request_updates USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.request_updates TO nouniq_app;

CREATE FUNCTION kernel.update_notice() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
    SELECT NEW.tenant,NEW.run,NEW.seq,
      CASE WHEN NEW.event='provider.message' THEN r.started_by ELSE t.assignee END,
      CASE WHEN NEW.event='provider.message' THEN 'initiator' ELSE 'provider' END, NEW.event, NEW.node
    FROM kernel.runs r JOIN kernel.tasks t USING(tenant,run,node)
    WHERE (t.tenant,t.run,t.node)=(NEW.tenant,NEW.run,NEW.node) AND t.assignee IS NOT NULL
      AND r.started_by<>t.assignee;
  RETURN NULL;
END $$;
CREATE TRIGGER update_notice AFTER INSERT ON kernel.events FOR EACH ROW
  WHEN (NEW.event IN ('provider.message','requester.message')) EXECUTE FUNCTION kernel.update_notice();

CREATE OR REPLACE FUNCTION kernel.assignment_notice_visible(workspace uuid,request_id uuid,step_id text,kind text,recipient_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='task.queued' THEN EXISTS(SELECT FROM kernel.tasks t JOIN kernel.team_members m USING(tenant,team)
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND m.actor=recipient_id)
 WHEN kind IN ('task.unrouted','approval.unrouted') THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.team IS NULL)
 WHEN kind='requester.message' THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee=recipient_id AND t.completed_by IS NULL AND t.cancelled_at IS NULL)
 WHEN kind='approval.requested' THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee=recipient_id AND t.completed_by IS NULL
   AND t.cancelled_at IS NULL AND kernel.coverage_valid(t.tenant,t.coverage_id))
 ELSE true END
$$;
