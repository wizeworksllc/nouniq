ALTER TABLE kernel.team_members ADD COLUMN staffing jsonb NOT NULL DEFAULT '{"zone":"UTC","expires":{},"shifts":[],"off":[]}';
GRANT UPDATE(staffing) ON kernel.team_members TO nouniq_app;

CREATE FUNCTION kernel.current_skills(tags text[],plan jsonb,at_time timestamptz DEFAULT statement_timestamp())
RETURNS text[] LANGUAGE sql STABLE STRICT SET search_path=pg_catalog AS $$
 SELECT ARRAY(SELECT tag FROM unnest(tags) tag
   WHERE plan->'expires'->>tag IS NULL OR (plan->'expires'->>tag)::date >= (at_time AT TIME ZONE (plan->>'zone'))::date)
$$;

-- Local wall time, inclusive starts and exclusive ends. A day off blocks
-- spillover from the previous night as well as a shift starting that day.
CREATE FUNCTION kernel.on_shift(plan jsonb,at_time timestamptz DEFAULT statement_timestamp())
RETURNS boolean LANGUAGE plpgsql STABLE STRICT SET search_path=pg_catalog AS $$
DECLARE local_time timestamp:=at_time AT TIME ZONE (plan->>'zone'); interval_day date;
  slot jsonb; begins time; ends time;
BEGIN
 IF plan->'off' ? to_char(local_time,'YYYY-MM-DD') THEN RETURN false; END IF;
 IF jsonb_array_length(plan->'shifts')=0 THEN RETURN true; END IF;
 FOR slot IN SELECT value FROM jsonb_array_elements(plan->'shifts') LOOP
   begins:=(slot->>'opens')::time; ends:=(slot->>'closes')::time;
   interval_day:=local_time::date;
   IF ends<begins AND local_time::time<ends THEN interval_day:=interval_day-1; END IF;
   IF slot->'days' @> jsonb_build_array(extract(isodow FROM interval_day)::int)
      AND NOT (plan->'off' ? to_char(interval_day,'YYYY-MM-DD'))
      AND local_time>=interval_day+begins AND local_time<interval_day+ends+
        (CASE WHEN ends<begins THEN interval '1 day' ELSE interval '0' END)
   THEN RETURN true; END IF;
 END LOOP;
 RETURN false;
END $$;

CREATE FUNCTION kernel.lapsed_workspaces(subject text) RETURNS TABLE(tenant uuid)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT DISTINCT t.tenant FROM kernel.tasks t JOIN kernel.team_members tm ON
   (tm.tenant,tm.team,tm.actor)=(t.tenant,t.team,t.assignee)
 JOIN kernel.memberships m ON m.tenant=t.tenant AND m.role='worker' AND m.actor=$1
 WHERE t.completed_by IS NULL AND t.cancelled_at IS NULL AND cardinality(t.required_skills)>0
 AND NOT (kernel.current_skills(tm.skills,tm.staffing) @> t.required_skills)
$$;
REVOKE ALL ON FUNCTION kernel.current_skills(text[],jsonb,timestamptz),kernel.on_shift(jsonb,timestamptz),kernel.lapsed_workspaces(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.current_skills(text[],jsonb,timestamptz),kernel.on_shift(jsonb,timestamptz),kernel.lapsed_workspaces(text) TO nouniq_app;

CREATE OR REPLACE FUNCTION kernel.assignment_notice_visible(workspace uuid,request_id uuid,step_id text,kind text,recipient_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='task.queued' THEN EXISTS(SELECT FROM kernel.tasks t JOIN kernel.team_members m USING(tenant,team)
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND m.actor=recipient_id AND kernel.on_shift(m.staffing) AND kernel.current_skills(m.skills,m.staffing) @> t.required_skills)
 WHEN kind IN ('task.unrouted','approval.unrouted') THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.team IS NULL)
 WHEN kind='requester.message' THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee=recipient_id AND t.completed_by IS NULL AND t.cancelled_at IS NULL)
 WHEN kind='approval.requested' THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee=recipient_id AND t.completed_by IS NULL
   AND t.cancelled_at IS NULL AND kernel.coverage_valid(t.tenant,t.coverage_id))
 ELSE true END
$$;
