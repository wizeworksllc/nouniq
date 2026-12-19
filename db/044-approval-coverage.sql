CREATE TABLE kernel.approval_coverage (
  tenant uuid NOT NULL,
  id uuid NOT NULL,
  owner text NOT NULL,
  delegate text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
  cancelled_at timestamptz,
  PRIMARY KEY(tenant,id),
  FOREIGN KEY(tenant,owner) REFERENCES kernel.people,
  FOREIGN KEY(tenant,delegate) REFERENCES kernel.people,
  CHECK(owner<>delegate AND starts_at<ends_at)
);
ALTER TABLE kernel.approval_coverage ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.approval_coverage FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.approval_coverage USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
CREATE INDEX active_approval_coverage ON kernel.approval_coverage(tenant,ends_at,owner) WHERE cancelled_at IS NULL;
GRANT SELECT,INSERT,UPDATE(cancelled_at) ON kernel.approval_coverage TO nouniq_app;

ALTER TABLE kernel.tasks ADD COLUMN coverage_id uuid,
  ADD COLUMN decision_message text,
  ADD FOREIGN KEY(tenant,coverage_id) REFERENCES kernel.approval_coverage,
  ADD CHECK(coverage_id IS NULL OR kind='approval'),
  ADD CHECK(decision_message IS NULL OR (kind='approval' AND completed_by IS NOT NULL AND length(btrim(decision_message)) BETWEEN 1 AND 500));
GRANT UPDATE(coverage_id,decision_message) ON kernel.tasks TO nouniq_app;
CREATE INDEX covered_approvals ON kernel.tasks(tenant,coverage_id)
  WHERE coverage_id IS NOT NULL AND completed_by IS NULL AND cancelled_at IS NULL;

CREATE FUNCTION kernel.coverage_valid(workspace uuid,coverage uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT coverage IS NULL OR EXISTS(SELECT FROM kernel.approval_coverage c
   WHERE c.tenant=workspace AND c.id=coverage AND c.cancelled_at IS NULL
     AND c.starts_at<=statement_timestamp() AND c.ends_at>statement_timestamp())
$$;
REVOKE ALL ON FUNCTION kernel.coverage_valid(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.coverage_valid(uuid,uuid) TO nouniq_app;

CREATE OR REPLACE FUNCTION kernel.assignment_notice_visible(workspace uuid,request_id uuid,step_id text,kind text,recipient_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN kind='task.queued' THEN EXISTS(SELECT FROM kernel.tasks t JOIN kernel.team_members m USING(tenant,team)
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL AND m.actor=recipient_id)
 WHEN kind IN ('task.unrouted','approval.unrouted') THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee IS NULL AND t.completed_by IS NULL)
 WHEN kind='approval.requested' THEN EXISTS(SELECT FROM kernel.tasks t
   WHERE (t.tenant,t.run,t.node)=(workspace,request_id,step_id) AND t.assignee=recipient_id AND t.completed_by IS NULL
   AND t.cancelled_at IS NULL AND kernel.coverage_valid(t.tenant,t.coverage_id))
 ELSE true END
$$;
