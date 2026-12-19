ALTER TABLE kernel.retention_policies ADD COLUMN backup_days integer CHECK(backup_days IN (30,90,180,365,730)),
  ADD COLUMN backup_keep integer NOT NULL DEFAULT 1 CHECK(backup_keep BETWEEN 1 AND 50);

-- Never replay a deletion approval or an inventory from a restored workspace.
CREATE SCHEMA backup_store;
CREATE TABLE backup_store.archives(
  tenant uuid NOT NULL, id uuid PRIMARY KEY, digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), revision integer NOT NULL DEFAULT 1,
  held boolean NOT NULL DEFAULT false, approved_policy integer, approved_by text, approved_at timestamptz,
  state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','retiring','removed')), removed_at timestamptz,
  CHECK(NOT held OR approved_policy IS NULL), CHECK((state='removed')=(removed_at IS NOT NULL))
);
CREATE INDEX archive_age ON backup_store.archives(tenant,created_at DESC,id);
ALTER TABLE backup_store.archives ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_store.archives FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON backup_store.archives USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT USAGE ON SCHEMA backup_store TO nouniq_app;
GRANT SELECT,UPDATE(held,revision,approved_policy,approved_at,approved_by) ON backup_store.archives TO nouniq_app;

CREATE FUNCTION backup_store.inventory(workspace uuid)
 RETURNS TABLE(id uuid,revision integer,created_at timestamptz,held boolean,approved boolean,eligible boolean,protected boolean,state text)
 LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 WITH ranked AS (
   SELECT a.*,p.backup_days,p.revision AS policy_revision,
     row_number() OVER(PARTITION BY a.state ORDER BY a.created_at DESC,a.id)<=coalesce(p.backup_keep,1) AS recent
   FROM backup_store.archives a LEFT JOIN kernel.retention_policies p USING(tenant) WHERE a.tenant=workspace
 )
 SELECT a.id,a.revision,a.created_at,a.held,coalesce(a.approved_policy=a.policy_revision,false),
   a.state='active' AND NOT a.held AND NOT a.recent AND a.backup_days IS NOT NULL
     AND a.created_at<=now()-a.backup_days*interval '24 hours',
   a.state='active' AND a.recent,a.state FROM ranked a
$$;
REVOKE ALL ON FUNCTION backup_store.inventory(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION backup_store.inventory(uuid) TO nouniq_app;
