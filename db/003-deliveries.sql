CREATE TABLE kernel.deliveries (
  tenant uuid NOT NULL, run uuid NOT NULL, node text NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  scenario text NOT NULL CHECK (scenario IN ('normal','recovery-drill')),
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','sending','retrying','blocked','confirmed')),
  attempts integer NOT NULL DEFAULT 0, cycle_attempts integer NOT NULL DEFAULT 0 CHECK (cycle_attempts BETWEEN 0 AND 3),
  due_at timestamptz NOT NULL DEFAULT clock_timestamp(), lease uuid, problem text, receipt uuid,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant,id), UNIQUE (tenant,run,node), FOREIGN KEY (tenant,run) REFERENCES kernel.runs,
  CHECK ((state='sending')=(lease IS NOT NULL)), CHECK ((state='confirmed')=(receipt IS NOT NULL))
);
CREATE INDEX delivery_queue ON kernel.deliveries(tenant,due_at) WHERE state IN ('queued','sending','retrying');
ALTER TABLE kernel.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.deliveries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.deliveries USING (tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT, INSERT ON kernel.deliveries TO nouniq_app;
GRANT UPDATE(state,attempts,cycle_attempts,due_at,lease,problem,receipt,changed_at) ON kernel.deliveries TO nouniq_app;
