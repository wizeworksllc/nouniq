ALTER TABLE kernel.retention_policies ADD COLUMN capture_hours integer CHECK(capture_hours IN (6,12,24,168));
CREATE TABLE backup_store.checks(
  tenant uuid PRIMARY KEY, checked_at timestamptz NOT NULL, failed_at timestamptz
);
ALTER TABLE backup_store.checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_store.checks FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace ON backup_store.checks USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT ON backup_store.checks TO nouniq_app;

CREATE FUNCTION backup_store.schedule(workspace uuid)
 RETURNS TABLE(hours integer,latest timestamptz,due timestamptz,checked timestamptz,failed timestamptz,overdue boolean)
 LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 WITH status AS (
   SELECT p.capture_hours AS cadence,
     (SELECT max(a.created_at) FROM backup_store.archives a WHERE a.tenant=workspace AND a.state='active') AS last_copy,
     c.checked_at,c.failed_at FROM kernel.retention_policies p LEFT JOIN backup_store.checks c USING(tenant)
     WHERE p.tenant=workspace AND p.capture_hours IS NOT NULL
 )
 SELECT cadence,last_copy,last_copy+cadence*interval '1 hour',checked_at,failed_at,
   last_copy IS NULL OR last_copy+cadence*interval '1 hour'<=now() FROM status
$$;
REVOKE ALL ON FUNCTION backup_store.schedule(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION backup_store.schedule(uuid) TO nouniq_app;
