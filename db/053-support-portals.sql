-- Each address belongs to one workspace, even while its portal is offline.
CREATE TABLE kernel.support_portals(
  tenant uuid PRIMARY KEY REFERENCES kernel.workspaces,
  slug text NOT NULL UNIQUE CHECK(slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  revision int NOT NULL CHECK(revision>0),
  enabled boolean NOT NULL,
  title text NOT NULL,
  intro text NOT NULL,
  accent text NOT NULL,
  forms jsonb NOT NULL
);
CREATE TABLE kernel.support_tickets(
  tenant uuid NOT NULL REFERENCES kernel.support_portals, run uuid NOT NULL,
  topic text NOT NULL, provider text, revision int NOT NULL,
  PRIMARY KEY(tenant,run), FOREIGN KEY(tenant,run) REFERENCES kernel.runs,
  FOREIGN KEY(tenant,provider) REFERENCES kernel.people
);
DO $$ DECLARE rel text; BEGIN
  FOREACH rel IN ARRAY ARRAY['support_portals','support_tickets'] LOOP
    EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
    EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
    EXECUTE format('CREATE POLICY tenant_scope ON kernel.%I USING (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)',rel);
  END LOOP;
END $$;
GRANT SELECT,INSERT ON kernel.support_tickets,kernel.support_portals TO nouniq_app;
GRANT UPDATE(revision,enabled,title,intro,accent,forms) ON kernel.support_portals TO nouniq_app;

-- The only cross-tenant projection. Never expose internal routing or disabled portals.
CREATE FUNCTION kernel.find_portal(address text) RETURNS TABLE(
  tenant uuid,revision int,title text,intro text,accent text,forms jsonb
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.tenant,p.revision,p.title,p.intro,p.accent,
   (SELECT jsonb_agg(jsonb_build_object('topic',f->>'topic','prompt',f->>'prompt') ORDER BY n)
    FROM jsonb_array_elements(p.forms) WITH ORDINALITY AS form(f,n))
 FROM kernel.support_portals p WHERE p.slug=address AND p.enabled
$$;
REVOKE ALL ON FUNCTION kernel.find_portal(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.find_portal(text) TO nouniq_app;
