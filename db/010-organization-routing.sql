CREATE TABLE kernel.departments (
  tenant uuid NOT NULL REFERENCES kernel.workspaces, id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
  PRIMARY KEY(tenant,id), UNIQUE(tenant,name)
);
CREATE TABLE kernel.teams (
  tenant uuid NOT NULL REFERENCES kernel.workspaces, id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100), department uuid,
  PRIMARY KEY(tenant,id), UNIQUE(tenant,name), FOREIGN KEY(tenant,department) REFERENCES kernel.departments
);
CREATE TABLE kernel.team_members (
  tenant uuid NOT NULL, team uuid NOT NULL, actor text NOT NULL,
  PRIMARY KEY(tenant,team,actor), FOREIGN KEY(tenant,team) REFERENCES kernel.teams,
  FOREIGN KEY(tenant,actor) REFERENCES kernel.people
);
CREATE TABLE kernel.reporting_lines (
  tenant uuid NOT NULL, actor text NOT NULL, manager text NOT NULL CHECK(actor<>manager),
  PRIMARY KEY(tenant,actor), FOREIGN KEY(tenant,actor) REFERENCES kernel.people,
  FOREIGN KEY(tenant,manager) REFERENCES kernel.people
);
ALTER TABLE kernel.tasks ALTER COLUMN assignee DROP NOT NULL, ADD COLUMN team uuid,
  ADD FOREIGN KEY(tenant,team) REFERENCES kernel.teams,
  ADD CHECK(completed_by IS NULL OR assignee IS NOT NULL);
CREATE INDEX team_queue ON kernel.tasks(tenant,team) WHERE assignee IS NULL AND completed_by IS NULL;
DO $$
DECLARE rel text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['departments','teams','team_members','reporting_lines'] LOOP
    EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
    EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
    EXECUTE format('CREATE POLICY tenant_scope ON kernel.%I USING
      (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)',rel);
  END LOOP;
END $$;
GRANT SELECT,INSERT ON kernel.departments,kernel.teams,kernel.team_members,kernel.reporting_lines TO nouniq_app;
GRANT DELETE ON kernel.team_members,kernel.reporting_lines TO nouniq_app;
GRANT UPDATE(manager) ON kernel.reporting_lines TO nouniq_app;
CREATE OR REPLACE FUNCTION kernel.queue_mail() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF NEW.event IN ('run.started','information.requested','approval.approved','approval.rejected','run.completed') THEN
    INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
      SELECT NEW.tenant,NEW.run,NEW.seq,started_by,'initiator',NEW.event,NEW.node FROM kernel.runs
      WHERE tenant=NEW.tenant AND run=NEW.run;
  ELSIF NEW.event IN ('task.opened','task.reassigned','approval.requested','information.received') THEN
    INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
      SELECT NEW.tenant,NEW.run,NEW.seq,assignee,CASE WHEN kind='approval' THEN 'manager' ELSE 'provider' END,NEW.event,NEW.node
      FROM kernel.tasks WHERE tenant=NEW.tenant AND run=NEW.run AND node=NEW.node AND assignee IS NOT NULL;
  ELSIF NEW.event='task.escalated' THEN
    INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
      SELECT NEW.tenant,NEW.run,NEW.seq,actor,role,NEW.event,NEW.node FROM kernel.memberships WHERE tenant=NEW.tenant AND role='manager';
  END IF;
  RETURN NULL;
END $$;
