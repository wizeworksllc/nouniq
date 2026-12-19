-- Cancellation stops execution. The reviewed business outcome is separate.
ALTER TABLE kernel.runs ADD COLUMN closure_kind text
 CHECK (closure_kind IS NULL OR (state='cancelled' AND closure_kind IN ('failed','no_reply','false_alarm','withdrawn','related')));
GRANT UPDATE(closure_kind) ON kernel.runs TO nouniq_app;
-- Use only the recorded decision and event linkage. Never infer from prose.
UPDATE kernel.runs r SET closure_kind=CASE
 WHEN w.recovery AND (r.run=w.run OR r.run=w.recovery_run) THEN 'failed'
 WHEN r.run<>w.run THEN 'related' WHEN w.false_alarm THEN 'false_alarm'
 WHEN w.unanswered IS NOT NULL THEN 'no_reply' ELSE 'withdrawn' END
FROM kernel.events e JOIN kernel.withdrawals w ON e.tenant=w.tenant AND e.cause=w.id::text
WHERE (r.tenant,r.run)=(e.tenant,e.run) AND e.event='run.cancelled' AND w.state='accepted' AND r.state='cancelled';
CREATE INDEX reviewed_closures ON kernel.runs(tenant,closure_kind,queued_at DESC) WHERE closure_kind IS NOT NULL;
