CREATE TABLE kernel.package_baselines (
  tenant uuid NOT NULL, root text NOT NULL, definition text NOT NULL,
  issuer text NOT NULL, source_name text NOT NULL, source_version integer NOT NULL CHECK (source_version>0),
  imported_revision integer NOT NULL CHECK (imported_revision>0), graph jsonb,
  PRIMARY KEY (tenant,definition),
  FOREIGN KEY (tenant,definition) REFERENCES kernel.drafts
);
CREATE INDEX package_family ON kernel.package_baselines(tenant,root);

-- A signed draft predating this migration may have been edited before its first publication.
-- Leave that baseline unknown. Updating it requires an explicit choice between the two graphs.
WITH RECURSIVE latest AS MATERIALIZED (
  SELECT DISTINCT ON (tenant,definition) tenant,definition,revision,cause::jsonb AS metadata
  FROM kernel.events WHERE event='workflow.imported' ORDER BY tenant,definition,seq DESC
), imports AS MATERIALIZED (
  SELECT e.*,e.metadata->'provenance'->>'issuer' AS issuer,
    COALESCE(v.graph,CASE WHEN d.revision=e.revision THEN d.graph END) AS base
  FROM latest e JOIN kernel.drafts d USING(tenant,definition)
  LEFT JOIN kernel.versions v ON (v.tenant,v.definition,v.version)=(e.tenant,e.definition,e.revision)
  WHERE e.metadata->'provenance'->>'issuer' IS NOT NULL
), links AS (
  SELECT DISTINCT p.tenant,p.definition AS parent,c.definition AS child,c.metadata->>'name' AS source_name
  FROM imports p CROSS JOIN LATERAL jsonb_array_elements(p.base->'nodes') n
  CROSS JOIN LATERAL jsonb_array_elements(n->'workflows') w
  JOIN imports c ON c.definition=w->>'definition'
  JOIN kernel.service_directory sd ON (sd.tenant,sd.definition)=(c.tenant,c.definition)
  WHERE p.tenant=c.tenant AND p.issuer=c.issuer AND n->>'type'='children' AND sd.child_only
), tree(tenant,root,definition) AS (
  SELECT i.tenant,i.definition,i.definition FROM imports i
  UNION
  SELECT t.tenant,t.root,l.child FROM tree t JOIN links l ON (l.tenant,l.parent)=(t.tenant,t.definition)
  WHERE l.child=left(t.root,44)||' · '||left(l.source_name,42)||' · '||substring(l.child FROM '([1-9][0-9]?)$')
)
INSERT INTO kernel.package_baselines(tenant,root,definition,issuer,source_name,source_version,imported_revision,graph)
SELECT i.tenant,COALESCE((SELECT min(t.root) FROM tree t WHERE (t.tenant,t.definition)=(i.tenant,i.definition) AND t.root<>t.definition
  HAVING count(DISTINCT t.root)=1),i.definition),i.definition,i.issuer,i.metadata->>'name',
  (i.metadata->>'version')::integer,i.revision,i.base FROM imports i;

ALTER TABLE kernel.package_baselines ADD CONSTRAINT package_family_root FOREIGN KEY (tenant,root)
  REFERENCES kernel.drafts DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE kernel.package_baselines ENABLE ROW LEVEL SECURITY;
ALTER TABLE kernel.package_baselines FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON kernel.package_baselines USING(tenant=nullif(current_setting('nouniq.tenant',true),'')::uuid);
GRANT SELECT,INSERT ON kernel.package_baselines TO nouniq_app;
GRANT UPDATE(source_version,imported_revision,graph) ON kernel.package_baselines TO nouniq_app;
