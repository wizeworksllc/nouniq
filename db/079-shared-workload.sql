-- Optional workspace-level guardrails across team queues. Named individual work is separate.
CREATE TABLE kernel.provider_limits (
 tenant uuid NOT NULL,actor text NOT NULL,revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 concurrent integer CHECK(concurrent BETWEEN 0 AND 1000),
 daily_minutes integer NOT NULL DEFAULT 480 CHECK(daily_minutes BETWEEN 1 AND 1440),
 PRIMARY KEY(tenant,actor),FOREIGN KEY(tenant,actor) REFERENCES kernel.people
);
-- Each assignment has a separate running total, including returns to the same person.
CREATE TABLE kernel.task_effort (
 tenant uuid NOT NULL,run uuid NOT NULL,node text NOT NULL,assignment_revision integer NOT NULL,
 actor text NOT NULL,team uuid NOT NULL,minutes integer NOT NULL CHECK(minutes BETWEEN 0 AND 100000),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(tenant,run,node,assignment_revision),
 FOREIGN KEY(tenant,run,node) REFERENCES kernel.tasks,
 FOREIGN KEY(tenant,team) REFERENCES kernel.teams,
 FOREIGN KEY(tenant,actor) REFERENCES kernel.people
);
ALTER TABLE kernel.provider_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.provider_limits FORCE ROW LEVEL SECURITY;
ALTER TABLE kernel.task_effort ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.task_effort FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON kernel.provider_limits USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
CREATE POLICY workspace ON kernel.task_effort USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE(concurrent,daily_minutes,revision) ON kernel.provider_limits TO nouniq_app;
GRANT SELECT,INSERT,UPDATE(minutes,revision) ON kernel.task_effort TO nouniq_app;
CREATE INDEX workload_open ON kernel.tasks(tenant,assignee) WHERE team IS NOT NULL AND completed_by IS NULL AND cancelled_at IS NULL;

CREATE FUNCTION kernel.shared_load(workspace uuid,provider text) RETURNS integer
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT count(*)::int FROM kernel.tasks WHERE tenant=workspace AND assignee=provider
  AND team IS NOT NULL AND completed_by IS NULL AND cancelled_at IS NULL
$$;
CREATE FUNCTION kernel.shared_room(workspace uuid,provider text) RETURNS integer
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN concurrent IS NOT NULL THEN greatest(0,concurrent-kernel.shared_load(workspace,provider)) END
 FROM kernel.provider_limits WHERE tenant=workspace AND actor=provider
$$;
REVOKE ALL ON FUNCTION kernel.shared_load(uuid,text),kernel.shared_room(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.shared_load(uuid,text),kernel.shared_room(uuid,text) TO nouniq_app;
