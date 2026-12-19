ALTER TABLE kernel.runs DROP CONSTRAINT runs_state_check, DROP CONSTRAINT runs_check,
 ADD CHECK(state IN ('ready','waiting','completed','rejected','cancelled')),
 ADD CHECK((state IN ('completed','rejected','cancelled'))=(outcome IS NOT NULL));
ALTER TABLE kernel.tasks ADD COLUMN cancelled_at timestamptz;
GRANT UPDATE(cancelled_at) ON kernel.tasks TO nouniq_app;
ALTER TABLE kernel.deliveries DROP CONSTRAINT deliveries_state_check,
 ADD CHECK(state IN ('queued','sending','retrying','blocked','confirmed','cancelled'));
ALTER TABLE kernel.provisioning DROP CONSTRAINT provisioning_state_check,
 ADD CHECK(state IN ('queued','sending','confirmed','manual','cancelled'));
CREATE TABLE kernel.withdrawals(
 tenant uuid NOT NULL,run uuid NOT NULL,id uuid NOT NULL,requested_by text NOT NULL,reason text NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT now(),state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','declined','superseded')),
 resolved_by text,resolution text,resolved_at timestamptz, PRIMARY KEY(tenant,id),FOREIGN KEY(tenant,run) REFERENCES kernel.runs
);
CREATE UNIQUE INDEX one_pending_withdrawal ON kernel.withdrawals(tenant,run) WHERE state='pending';
ALTER TABLE kernel.withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.withdrawals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.withdrawals USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.withdrawals TO nouniq_app;
GRANT UPDATE(state,resolved_by,resolution,resolved_at) ON kernel.withdrawals TO nouniq_app;
CREATE FUNCTION kernel.finish_withdrawals() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 UPDATE kernel.withdrawals SET state='superseded',resolved_at=now() WHERE tenant=NEW.tenant AND run=NEW.run AND state='pending';
 RETURN NULL;
END $$;
CREATE TRIGGER finish_withdrawals AFTER UPDATE OF state ON kernel.runs FOR EACH ROW WHEN(NEW.state IN ('completed','rejected','cancelled') AND NEW.state<>OLD.state) EXECUTE FUNCTION kernel.finish_withdrawals();
CREATE FUNCTION kernel.withdrawal_notice() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.event='withdrawal.requested' THEN
  INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
  SELECT NEW.tenant,NEW.run,NEW.seq,m.actor,'manager',NEW.event,NEW.node FROM kernel.memberships m WHERE m.tenant=NEW.tenant AND m.role='manager';
 ELSE
  INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
  SELECT NEW.tenant,NEW.run,NEW.seq,r.started_by,'initiator',NEW.event,NEW.node FROM kernel.runs r
  WHERE r.tenant=NEW.tenant AND r.run=NEW.run AND r.parent IS NULL;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER withdrawal_notice AFTER INSERT ON kernel.events FOR EACH ROW WHEN(NEW.event IN ('withdrawal.requested','withdrawal.declined','run.cancelled')) EXECUTE FUNCTION kernel.withdrawal_notice();
CREATE TRIGGER cancellation_webhook AFTER INSERT ON kernel.events FOR EACH ROW WHEN(NEW.event='run.cancelled') EXECUTE FUNCTION kernel.enqueue_webhook();
