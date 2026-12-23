#!/bin/sh
# Run as postgres inside the database container, with the source database name as argument.
set -eu
source_db=${1:?Supply source database}
scratch=$(mktemp -d)
target=nouniq_restore_$(basename "$scratch" | tr -dc 'a-zA-Z0-9' | tr '[:upper:]' '[:lower:]')
created=no
cleanup() {
  if [ "$created" = yes ]; then dropdb -- "$target"; fi
  rm -f -- "$scratch/archive"
  rmdir -- "$scratch"
}
trap cleanup EXIT
pg_dump --format=custom --file="$scratch/archive" --dbname="$source_db"
createdb --template=template0 -- "$target"
created=yes
pg_restore --exit-on-error --single-transaction --dbname="$target" "$scratch/archive"
psql -X --set=ON_ERROR_STOP=on --dbname="$target" <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='055-portal-content.sql') OR EXISTS(
    SELECT FROM kernel.request_updates u WHERE NOT EXISTS(
      SELECT FROM kernel.events e WHERE (e.tenant,e.run,e.node,e.cause)=(u.tenant,u.run,u.node,u.id::text)
        AND (e.actor=u.author OR EXISTS(SELECT FROM kernel.agent_drafts d WHERE (d.tenant,d.run,d.id,d.agent,d.reviewed_by)=(u.tenant,u.run,u.id,u.author,e.actor)))
        AND e.event=CASE WHEN u.role='initiator' THEN 'requester.message' ELSE 'provider.message' END)) THEN
    RAISE EXCEPTION 'Request conversation is missing its audit reference';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='051-worker-discovery.sql') OR EXISTS(
    SELECT FROM kernel.worker_workspaces('local-worker','workflow') d WHERE NOT EXISTS(
      SELECT FROM kernel.memberships m WHERE m.tenant=d.tenant AND m.actor='local-worker' AND m.role='worker')) THEN
    RAISE EXCEPTION 'Worker queue discovery is missing or includes an unauthorized workspace';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='050-team-triage.sql') OR EXISTS(
    SELECT FROM kernel.events e WHERE e.event='task.team_changed' AND NOT EXISTS(
      SELECT FROM kernel.handoff_notes n WHERE (n.tenant,n.run,n.node,n.id::text)=(e.tenant,e.run,e.node,e.cause::jsonb->>'note'))) THEN
    RAISE EXCEPTION 'Team routing is missing handoff evidence';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='049-saved-views.sql') OR NOT EXISTS(
    SELECT FROM pg_class WHERE oid='kernel.saved_views'::regclass AND relrowsecurity AND relforcerowsecurity
  ) OR EXISTS(SELECT FROM kernel.saved_views WHERE (name IS NULL)<>(filters IS NULL)) THEN
    RAISE EXCEPTION 'Private view protection or removal is incomplete';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='048-false-alarm.sql') OR EXISTS(
    SELECT FROM kernel.withdrawals w JOIN kernel.runs r USING(tenant,run)
      WHERE w.false_alarm AND (r.command NOT LIKE '@source/%' OR w.state='accepted' AND
        (r.state<>'cancelled' OR r.outcome IS DISTINCT FROM 'Closed as a false alarm'))) THEN
    RAISE EXCEPTION 'False alarm review does not match the monitored run';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='047-question-followup.sql') OR EXISTS(
    SELECT FROM kernel.clarifications c WHERE (c.reminded_at IS NOT NULL OR c.withdrawn_at IS NOT NULL) AND NOT EXISTS(
      SELECT FROM kernel.events e WHERE (e.tenant,e.run,e.node,e.cause)=(c.tenant,c.run,c.node,c.id::text)
        AND e.event=CASE WHEN c.withdrawn_at IS NOT NULL THEN 'information.withdrawn' ELSE 'information.reminded' END)) THEN
    RAISE EXCEPTION 'A restored question is missing follow-up history';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='046-manual-access-outcome.sql') OR EXISTS(
    SELECT FROM kernel.events e JOIN kernel.runs r USING(tenant,run)
    WHERE e.event='provisioning.unavailable' AND (r.state<>'rejected' OR NOT EXISTS(
      SELECT FROM kernel.tasks t WHERE (t.tenant,t.run,t.node)=(e.tenant,e.run,e.node)
        AND t.decision='rejected' AND t.completed_by=e.actor))) THEN
    RAISE EXCEPTION 'A failed access request has inconsistent task history';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='045-approval-deadline.sql') OR EXISTS(
    SELECT FROM kernel.events e JOIN kernel.runs r USING(tenant,run) JOIN kernel.tasks t
      ON (t.tenant,t.run,t.node)=(e.tenant,e.run,e.node)
    WHERE e.event='approval.timed_out' AND (r.state<>'rejected' OR t.cancelled_at IS NULL OR t.completed_by IS NOT NULL
      OR r.outcome IS DISTINCT FROM t.deadline_policy->>'onTimeout')) THEN
    RAISE EXCEPTION 'An expired approval has inconsistent decision history';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='044-approval-coverage.sql') OR EXISTS(
    SELECT FROM kernel.tasks t JOIN kernel.approval_coverage c ON (c.tenant,c.id)=(t.tenant,t.coverage_id)
    JOIN kernel.runs r ON (r.tenant,r.run)=(t.tenant,t.run)
    WHERE t.assignee IS DISTINCT FROM c.delegate OR r.started_by=c.delegate OR r.requested_for=c.delegate) THEN
    RAISE EXCEPTION 'Restored approval coverage has an invalid assignment';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='043-duplicate-review.sql') OR EXISTS(
    WITH latest AS (SELECT DISTINCT ON(tenant,run) tenant,run,primary_run FROM kernel.duplicate_decisions ORDER BY tenant,run,revision DESC)
    SELECT FROM latest a JOIN latest b ON (b.tenant,b.run)=(a.tenant,a.primary_run) WHERE b.primary_run IS NOT NULL) THEN
    RAISE EXCEPTION 'Restored duplicate request groups contain a chain or cycle';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='042-privileged-read-audit.sql') OR
    to_regclass('kernel.workspace_access_events') IS NULL THEN
    RAISE EXCEPTION 'The restored workspace access audit index is missing';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='041-equipment-returns.sql') OR EXISTS(
    SELECT FROM kernel.equipment_returns er JOIN kernel.equipment_loans l ON (l.tenant,l.id)=(er.tenant,er.loan)
    JOIN kernel.runs r ON (r.tenant,r.run)=(er.tenant,er.run) WHERE l.borrower<>r.started_by OR (r.state='completed' AND l.returned_at IS NULL)) THEN
    RAISE EXCEPTION 'A restored equipment return is inconsistent with the loan';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='040-directory-dispatch.sql') OR EXISTS(
    SELECT FROM kernel.workspaces WHERE directory_paused AND (directory_revision<1 OR directory_reason IS NULL)) THEN
    RAISE EXCEPTION 'The directory dispatch state is incomplete';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='039-resolution-confirmation.sql') OR EXISTS(
    SELECT FROM kernel.tasks t WHERE t.confirmation_required AND t.completed_by IS NOT NULL AND
    (SELECT c.verdict FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node)
      AND c.confirmation ORDER BY c.asked_at DESC,c.id DESC LIMIT 1) IS DISTINCT FROM 'confirmed') THEN
    RAISE EXCEPTION 'A restored task is missing its required resolution confirmation';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='038-equipment-loans.sql') OR EXISTS(
    SELECT FROM kernel.equipment_loans l JOIN kernel.directory_records d ON (l.tenant,l.asset)=(d.tenant,d.id)
    JOIN kernel.runs r ON (l.tenant,l.issue_run)=(r.tenant,r.run)
    WHERE d.kind<>'asset' OR l.borrower<>coalesce(r.requested_for,r.started_by) OR r.request_type IS DISTINCT FROM 'asset') THEN
    RAISE EXCEPTION 'Restored equipment custody no longer matches the request or inventory record';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='037-mail-reports.sql') OR EXISTS(
    SELECT FROM kernel.mail_reports x JOIN kernel.mail m ON (m.tenant,m.id)=(x.tenant,x.mail)
    WHERE m.state<>'sent' OR m.attempts=0) THEN
    RAISE EXCEPTION 'A restored gateway report is missing its SMTP submission';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='036-withdrawal-followups.sql') OR EXISTS(
    SELECT FROM kernel.withdrawal_followups f JOIN kernel.withdrawals w ON (w.tenant,w.id)=(f.tenant,f.withdrawal)
    LEFT JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(f.tenant,f.run,'fulfill')
    WHERE w.state<>'accepted' OR f.reported_by IS DISTINCT FROM t.completed_by) THEN
    RAISE EXCEPTION 'Restored withdrawal follow-ups are inconsistent with the request or provider completion';
  END IF;
  IF NOT EXISTS(SELECT FROM kernel.migrations WHERE name='035-package-baselines.sql') THEN
    RAISE EXCEPTION 'The restored database is missing workflow package baselines';
  END IF;
  IF EXISTS(SELECT FROM kernel.package_baselines b JOIN kernel.drafts d USING(tenant,definition)
    WHERE b.imported_revision>d.revision OR NOT EXISTS (SELECT FROM kernel.drafts r WHERE (r.tenant,r.definition)=(b.tenant,b.root))) THEN
    RAISE EXCEPTION 'A restored package baseline is inconsistent with its destination';
  END IF;
  IF EXISTS(SELECT FROM kernel.pending_source_signals p JOIN kernel.versions v USING(tenant,definition,version)
      WHERE NOT EXISTS(SELECT FROM jsonb_array_elements(v.graph->'nodes') step
        WHERE step->>'id'=p.node AND step->>'type'='signal' AND step->>'name'=p.signal)) THEN
    RAISE EXCEPTION 'A restored pending signal does not match its pinned workflow';
  END IF;
  IF EXISTS(SELECT FROM kernel.runs r LEFT JOIN kernel.versions v USING(tenant,definition,version) WHERE v.version IS NULL) THEN
    RAISE EXCEPTION 'A restored request is missing its publication';
  END IF;
  IF EXISTS(SELECT FROM kernel.member_access a JOIN kernel.memberships m USING(tenant,actor) WHERE a.suspended) THEN
    RAISE EXCEPTION 'A suspended member has active workspace roles';
  END IF;
  IF EXISTS(SELECT FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
    WHERE r.state='cancelled' AND t.completed_by IS NULL AND t.cancelled_at IS NULL) THEN
    RAISE EXCEPTION 'A withdrawn workflow still has actionable work';
  END IF;
  IF EXISTS(SELECT FROM kernel.withdrawals w JOIN kernel.runs r USING(tenant,run)
    WHERE w.state='pending' AND r.state NOT IN ('ready','waiting')) THEN
    RAISE EXCEPTION 'A closed workflow still has a pending withdrawal review';
  END IF;
  IF EXISTS(SELECT FROM kernel.directory_records d LEFT JOIN kernel.noun_items i USING(tenant,id)
    WHERE (d.kind='custom')<>(i.id IS NOT NULL)) THEN
    RAISE EXCEPTION 'A restored custom record is missing its schema binding';
  END IF;
  IF EXISTS(SELECT FROM kernel.mail_reviews m WHERE (m.state='received') <>
      EXISTS(SELECT FROM kernel.inbound_email i WHERE i.tenant=m.tenant AND i.source=m.source AND i.identifier=m.message_key)) THEN
    RAISE EXCEPTION 'A restored mail review has inconsistent delivery state';
  END IF;
  IF EXISTS(SELECT FROM kernel.provisioning WHERE state='sending' AND lease IS NULL) THEN
    RAISE EXCEPTION 'A restored provisioning lease is incomplete';
  END IF;
  IF NOT EXISTS(SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='kernel' AND c.relname='runs' AND c.relrowsecurity AND c.relforcerowsecurity) THEN
    RAISE EXCEPTION 'Restored tenant isolation is incomplete';
  END IF;
END $$;
SELECT (SELECT count(*) FROM kernel.workspaces) AS workspaces,
  (SELECT count(*) FROM kernel.runs) AS requests,(SELECT count(*) FROM kernel.runs WHERE state='waiting') AS waiting,
  (SELECT count(*) FROM kernel.attachments) AS files,(SELECT count(*) FROM kernel.events) AS events;
SQL
exit 0
