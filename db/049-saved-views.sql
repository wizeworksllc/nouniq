CREATE TABLE kernel.saved_views(
  tenant uuid NOT NULL, actor text NOT NULL, role text NOT NULL CHECK(role IN ('initiator','provider','manager','designer')),
  id uuid NOT NULL, revision integer NOT NULL CHECK(revision>0),name text,filters jsonb,
  PRIMARY KEY(tenant,actor,role,id),
  CHECK((name IS NULL AND filters IS NULL) OR
        (name IS NOT NULL AND filters IS NOT NULL AND length(trim(name)) BETWEEN 1 AND 60 AND jsonb_typeof(filters)='object'))
);
CREATE UNIQUE INDEX private_view_name ON kernel.saved_views(tenant,actor,role,lower(name)) WHERE name IS NOT NULL;
ALTER TABLE kernel.saved_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.saved_views FORCE ROW LEVEL SECURITY;
CREATE POLICY private_view ON kernel.saved_views USING (
  tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid AND actor=current_setting('nouniq.actor',true)
);
GRANT SELECT,INSERT ON kernel.saved_views TO nouniq_app;
GRANT UPDATE(name,filters,revision) ON kernel.saved_views TO nouniq_app;
