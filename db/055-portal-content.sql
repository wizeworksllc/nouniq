ALTER TABLE kernel.support_portals
  ADD COLUMN articles jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN identity_label text NOT NULL DEFAULT '',
  ADD COLUMN footer text NOT NULL DEFAULT '',
  ADD COLUMN logo jsonb,
  ADD COLUMN domain text NOT NULL DEFAULT '',
  ADD COLUMN challenge uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN verified boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX portal_domain ON kernel.support_portals(domain) WHERE verified;
GRANT UPDATE(articles,identity_label,footer,logo,domain,challenge,verified) ON kernel.support_portals TO nouniq_app;
ALTER TABLE kernel.support_tickets ADD COLUMN responses jsonb NOT NULL DEFAULT '[]';

-- Exact lookups return only information intentionally published by the workspace.
CREATE FUNCTION kernel.public_portal(address text) RETURNS TABLE(
  tenant uuid,revision int,title text,intro text,accent text,forms jsonb,
  articles jsonb,"identityLabel" text,footer text,branded boolean,domain text
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.tenant,p.revision,p.title,p.intro,p.accent,
   (SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('topic',f->>'topic','prompt',f->>'prompt','questions',f->'questions')) ORDER BY n)
    FROM jsonb_array_elements(p.forms) WITH ORDINALITY AS form(f,n)),
   COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a->>'id','title',a->>'title','category',a->>'category','body',a->>'body') ORDER BY n)
    FROM jsonb_array_elements(p.articles) WITH ORDINALITY AS article(a,n) WHERE a->>'published'='true'),'[]'::jsonb),
   p.identity_label,p.footer,p.logo IS NOT NULL,CASE WHEN p.verified THEN p.domain END
 FROM kernel.support_portals p WHERE p.slug=address AND p.enabled
$$;
CREATE FUNCTION kernel.portal_host(hostname text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT slug FROM kernel.support_portals WHERE enabled AND verified AND domain=hostname
$$;
CREATE FUNCTION kernel.portal_logo(address text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT logo FROM kernel.support_portals WHERE enabled AND slug=address
$$;
REVOKE ALL ON FUNCTION kernel.public_portal(text),kernel.portal_host(text),kernel.portal_logo(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.public_portal(text),kernel.portal_host(text),kernel.portal_logo(text) TO nouniq_app;
