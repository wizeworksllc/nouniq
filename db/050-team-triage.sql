GRANT UPDATE(team) ON kernel.tasks TO nouniq_app;

-- Honor the original workflow's routing contract even if a newer version is live.
CREATE FUNCTION kernel.triage_step(workspace uuid,request_id uuid,step_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT FROM kernel.runs r JOIN kernel.versions v USING(tenant,definition,version)
   WHERE r.tenant=workspace AND r.run=request_id AND r.node=step_id AND r.state='waiting'
     AND v.graph->'nodes' @> jsonb_build_array(jsonb_build_object('id',step_id,'type','humanTask','assignment','triage'))
     AND NOT EXISTS(SELECT FROM kernel.withdrawal_followups f WHERE f.tenant=workspace AND f.run=request_id)
     AND NOT EXISTS(SELECT FROM kernel.equipment_returns er WHERE er.tenant=workspace AND er.run=request_id))
$$;
REVOKE ALL ON FUNCTION kernel.triage_step(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.triage_step(uuid,uuid,text) TO nouniq_app;

-- If a task returns to a prior team, only the latest queue notice applies.
CREATE FUNCTION kernel.current_team_notice(workspace uuid,request_id uuid,step_id text,notice bigint) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT NOT EXISTS(SELECT FROM kernel.events e WHERE (e.tenant,e.run,e.node)=(workspace,request_id,step_id)
   AND e.event='task.queued' AND e.seq>notice)
$$;
REVOKE ALL ON FUNCTION kernel.current_team_notice(uuid,uuid,text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.current_team_notice(uuid,uuid,text,bigint) TO nouniq_app;

CREATE OR REPLACE FUNCTION kernel.assignment_notice_visible(workspace uuid,request_id uuid,step_id text,kind text,recipient_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='task.queued' THEN EXISTS(SELECT FROM kernel.tasks t JOIN kernel.team_members m USING(tenant,team)
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND m.actor=recipient_id)
 WHEN kind IN ('task.unrouted','approval.unrouted') THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.team IS NULL)
 WHEN kind='approval.requested' THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee=recipient_id AND t.completed_by IS NULL
   AND t.cancelled_at IS NULL AND kernel.coverage_valid(t.tenant,t.coverage_id))
 ELSE true END
$$;

CREATE OR REPLACE FUNCTION kernel.mail_address(message_id uuid, claim uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE address text;
BEGIN
  SELECT u.email INTO address FROM kernel.mail m
  JOIN kernel.memberships member ON (member.tenant,member.actor,member.role)=(m.tenant,m.recipient,m.required_role)
  JOIN auth."user" u ON u.id=m.recipient
  WHERE m.tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid AND m.id=message_id
    AND kernel.assignment_notice_visible(m.tenant,m.run,m.node,m.event,m.recipient)
        AND (m.event<>'task.queued' OR kernel.current_team_notice(m.tenant,m.run,m.node,m.seq))
    AND m.lease=claim AND m.state='sending' AND m.due_at>clock_timestamp()
    AND NOT EXISTS (SELECT 1 FROM kernel.mail_preferences pref WHERE (pref.tenant,pref.actor)=(m.tenant,m.recipient) AND NOT pref.enabled)
    AND (m.event NOT IN ('task.opened','task.reassigned','approval.requested','information.received') OR EXISTS (
      SELECT 1 FROM kernel.tasks t WHERE (t.tenant,t.run,t.node)=(m.tenant,m.run,m.node) AND t.assignee=m.recipient AND t.completed_by IS NULL));
  RETURN address;
END $$;
