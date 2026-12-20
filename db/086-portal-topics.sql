-- A topic that is off stays in the settings, but the public page does not have it.
CREATE OR REPLACE FUNCTION kernel.public_portal(address text) RETURNS TABLE(
  tenant uuid,revision int,title text,intro text,accent text,forms jsonb,
  articles jsonb,"identityLabel" text,footer text,branded boolean,domain text
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.tenant,p.revision,p.title,p.intro,p.accent,
   (SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('topic',f->>'topic','prompt',f->>'prompt','questions',f->'questions')) ORDER BY n)
    FROM jsonb_array_elements(p.forms) WITH ORDINALITY AS form(f,n) WHERE f->>'off' IS NULL),
   COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a->>'id','title',a->>'title','category',a->>'category','body',a->>'body') ORDER BY n)
    FROM jsonb_array_elements(p.articles) WITH ORDINALITY AS article(a,n) WHERE a->>'published'='true'),'[]'::jsonb),
   p.identity_label,p.footer,p.logo IS NOT NULL,CASE WHEN p.verified THEN p.domain END
 FROM kernel.support_portals p WHERE p.slug=address AND p.enabled
$$;
