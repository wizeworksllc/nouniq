CREATE TABLE kernel.schedules(
  tenant uuid NOT NULL,id uuid NOT NULL,definition text NOT NULL,version integer NOT NULL,
  requester text NOT NULL,minutes integer NOT NULL CHECK(minutes BETWEEN 15 AND 525600),
  answers jsonb NOT NULL,start_at timestamptz NOT NULL,next_at timestamptz NOT NULL,
  state text NOT NULL CHECK(state IN ('active','paused','blocked')),revision integer NOT NULL DEFAULT 1,
  last_run uuid, problem text,PRIMARY KEY(tenant,id),
  FOREIGN KEY(tenant,definition,version) REFERENCES kernel.versions,
  FOREIGN KEY(tenant,requester) REFERENCES kernel.people,
  FOREIGN KEY(tenant,last_run) REFERENCES kernel.runs
);
CREATE INDEX scheduled_starts ON kernel.schedules(tenant,next_at) WHERE state='active';
ALTER TABLE kernel.schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.schedules FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.schedules USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.schedules TO nouniq_app;
GRANT UPDATE(next_at,state,last_run,problem,revision) ON kernel.schedules TO nouniq_app;
