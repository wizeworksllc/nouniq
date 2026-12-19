CREATE TABLE kernel.approval_groups (
 tenant uuid NOT NULL, id uuid NOT NULL, name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 100),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), members text[] NOT NULL CHECK(cardinality(members)<=100),
 PRIMARY KEY(tenant,id)
);
CREATE UNIQUE INDEX approval_group_names ON kernel.approval_groups(tenant,lower(name));
ALTER TABLE kernel.approval_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.approval_groups FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON kernel.approval_groups USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE(name,members,revision) ON kernel.approval_groups TO nouniq_app;

ALTER TABLE kernel.tasks ADD COLUMN approval_group uuid CHECK(approval_group IS NULL OR kind='approval'),
  ADD FOREIGN KEY(tenant,approval_group) REFERENCES kernel.approval_groups(tenant,id);
GRANT INSERT(approval_group) ON kernel.tasks TO nouniq_app;
CREATE INDEX group_open_decisions ON kernel.tasks(tenant,approval_group)
 WHERE approval_group IS NOT NULL AND completed_by IS NULL AND cancelled_at IS NULL;

CREATE FUNCTION kernel.group_allows(workspace uuid,pool uuid,person text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT pool IS NULL OR EXISTS(SELECT FROM kernel.approval_groups g
   WHERE (g.tenant,g.id)=(workspace,pool) AND person=ANY(g.members))
$$;
REVOKE ALL ON FUNCTION kernel.group_allows(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.group_allows(uuid,uuid,text) TO nouniq_app;
