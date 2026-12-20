-- A company's own address for its support page (ADR-031).
-- The company points <hostname> at <target> by CNAME. The target is new for each address,
-- so a CNAME that another workspace left behind cannot prove ownership.
-- The worker waits for the record, asks the edge for a certificate, and then connects the
-- address to the page through support_portals.domain. Network calls happen outside transactions.
CREATE TABLE kernel.portal_addresses(
  tenant uuid PRIMARY KEY REFERENCES kernel.support_portals,
  hostname text NOT NULL, target text NOT NULL UNIQUE,
  dns_host text NOT NULL DEFAULT '', zone text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT 'waiting' CHECK(state IN ('waiting','pending','active','stuck','removing')),
  edge_id text, seen text NOT NULL DEFAULT '', problem text,
  attempts integer NOT NULL DEFAULT 0, lease uuid, due_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), live_at timestamptz
);
CREATE UNIQUE INDEX portal_address_host ON kernel.portal_addresses(hostname);
CREATE INDEX portal_address_due ON kernel.portal_addresses(due_at) WHERE state IN ('waiting','pending','removing');
ALTER TABLE kernel.portal_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.portal_addresses FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.portal_addresses USING (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid)
  WITH CHECK (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,DELETE ON kernel.portal_addresses TO nouniq_app;
GRANT UPDATE(state,edge_id,seen,problem,attempts,lease,due_at,created_at,live_at) ON kernel.portal_addresses TO nouniq_app;

CREATE OR REPLACE FUNCTION kernel.worker_workspaces(subject text,queue_name text)
RETURNS TABLE(tenant uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH due AS (
    SELECT r.tenant FROM kernel.runs r WHERE queue_name='workflow' AND r.state='ready'
    UNION ALL
    SELECT r.tenant FROM kernel.runs r WHERE queue_name='workflow' AND r.state='waiting' AND r.wake_at<=statement_timestamp()
    UNION ALL
    SELECT r.tenant FROM kernel.runs c JOIN kernel.runs r ON (r.tenant,r.run,r.node)=(c.tenant,c.parent,c.parent_node)
      WHERE queue_name='workflow' AND c.parent IS NOT NULL AND c.state NOT IN ('ready','waiting') AND r.state='waiting'
        AND NOT EXISTS(SELECT FROM kernel.runs s WHERE (s.tenant,s.parent,s.parent_node)=(r.tenant,r.run,r.node)
          AND s.state IN ('ready','waiting'))
    UNION ALL
    SELECT s.tenant FROM kernel.schedules s WHERE queue_name='workflow' AND s.state='active' AND s.next_at<=statement_timestamp()
    UNION ALL
    SELECT t.tenant FROM kernel.tasks t WHERE queue_name='workflow' AND t.completed_by IS NULL AND t.cancelled_at IS NULL
      AND t.escalated_at IS NULL AND t.due_at<=statement_timestamp()
    UNION ALL
    SELECT p.tenant FROM kernel.pending_source_signals p WHERE queue_name='workflow' AND p.expires_at<=statement_timestamp()
    UNION ALL
    SELECT t.tenant FROM kernel.tasks t JOIN kernel.approval_coverage c ON (t.tenant,t.coverage_id)=(c.tenant,c.id)
      WHERE queue_name='workflow' AND t.coverage_id IS NOT NULL AND t.cancelled_at IS NULL AND t.completed_by IS NULL
        AND (c.cancelled_at IS NOT NULL OR c.ends_at<=statement_timestamp() OR c.starts_at>statement_timestamp())
    UNION ALL
    SELECT c.tenant FROM kernel.approval_coverage c JOIN kernel.tasks t ON (t.tenant,t.assignee)=(c.tenant,c.owner)
      JOIN kernel.runs r ON (r.tenant,r.run)=(t.tenant,t.run)
      WHERE queue_name='workflow' AND c.cancelled_at IS NULL AND c.starts_at<=statement_timestamp() AND c.ends_at>statement_timestamp()
        AND t.coverage_id IS NULL AND t.kind='approval' AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND r.started_by<>c.delegate
    UNION ALL
    SELECT d.tenant FROM kernel.deliveries d WHERE queue_name='receipt' AND d.state IN ('queued','retrying','sending')
      AND d.due_at<=statement_timestamp()
    UNION ALL
    SELECT m.tenant FROM kernel.mail m WHERE queue_name='mail' AND m.state IN ('queued','sending') AND m.due_at<=statement_timestamp()
    UNION ALL
    SELECT p.tenant FROM kernel.provisioning p JOIN kernel.workspaces w USING(tenant) WHERE queue_name='directory'
      AND NOT w.directory_paused AND p.state IN ('queued','sending') AND p.due_at<=statement_timestamp()
    UNION ALL
    SELECT j.tenant FROM kernel.webhook_deliveries j JOIN kernel.webhook_subscriptions s ON (s.tenant,s.id)=(j.tenant,j.subscription)
      WHERE queue_name='webhook' AND s.enabled AND j.state IN ('queued','sending') AND j.due_at<=statement_timestamp()
    UNION ALL
    SELECT a.tenant FROM kernel.portal_addresses a WHERE queue_name='address'
      AND a.state IN ('waiting','pending','removing') AND a.due_at<=statement_timestamp()
 )
 SELECT DISTINCT d.tenant FROM due d JOIN kernel.workspaces w USING(tenant)
   JOIN kernel.memberships m USING(tenant) WHERE m.role='worker' AND m.actor=subject ORDER BY d.tenant
$$;
