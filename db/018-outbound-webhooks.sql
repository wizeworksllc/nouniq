CREATE TABLE kernel.webhook_subscriptions(
 tenant uuid NOT NULL,id uuid NOT NULL,connection text NOT NULL,definition text NOT NULL,events text[] NOT NULL,
 enabled boolean NOT NULL DEFAULT true,revision integer NOT NULL DEFAULT 1,PRIMARY KEY(tenant,id),
 FOREIGN KEY(tenant,definition) REFERENCES kernel.drafts, UNIQUE(tenant,connection,definition)
);
CREATE TABLE kernel.webhook_deliveries(
 tenant uuid NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),subscription uuid NOT NULL,seq bigint NOT NULL,
 payload jsonb NOT NULL,state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sending','sent','blocked')),
 attempts integer NOT NULL DEFAULT 0,cycle integer NOT NULL DEFAULT 0,due_at timestamptz NOT NULL DEFAULT now(),lease uuid,problem text,
 PRIMARY KEY(tenant,id),UNIQUE(tenant,subscription,seq), FOREIGN KEY(tenant,subscription) REFERENCES kernel.webhook_subscriptions
);
CREATE INDEX webhook_ready ON kernel.webhook_deliveries(tenant,due_at) WHERE state IN ('queued','sending');
DO $$ DECLARE rel text; BEGIN FOREACH rel IN ARRAY ARRAY['webhook_subscriptions','webhook_deliveries'] LOOP
 EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
 EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
 EXECUTE format('CREATE POLICY tenant_scope ON kernel.%I USING (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)',rel);
END LOOP; END $$;
GRANT SELECT,INSERT ON kernel.webhook_subscriptions,kernel.webhook_deliveries TO nouniq_app;
GRANT UPDATE(enabled,revision) ON kernel.webhook_subscriptions TO nouniq_app;
GRANT UPDATE(state,attempts,cycle,lease,due_at,problem) ON kernel.webhook_deliveries TO nouniq_app;
CREATE FUNCTION kernel.enqueue_webhook() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO kernel.webhook_deliveries(tenant,subscription,seq,payload)
 SELECT NEW.tenant,s.id,NEW.seq,jsonb_build_object('version',1,'event',NEW.event,'workspace',NEW.tenant,'request',NEW.run,
 'workflow',NEW.definition,'workflowVersion',NEW.revision,'step',NEW.node,'occurredAt',NEW.occurred_at)
 FROM kernel.webhook_subscriptions s WHERE s.enabled AND s.tenant=NEW.tenant AND s.definition=NEW.definition AND NEW.event=ANY(s.events);
 RETURN NULL;
END $$;
CREATE TRIGGER enqueue_webhook AFTER INSERT ON kernel.events FOR EACH ROW WHEN
 (NEW.run IS NOT NULL AND NEW.event IN ('run.started','run.completed','approval.approved','approval.rejected','task.escalated','children.declined'))
 EXECUTE FUNCTION kernel.enqueue_webhook();
