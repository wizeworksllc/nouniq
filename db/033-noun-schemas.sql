ALTER TABLE kernel.directory_records DROP CONSTRAINT directory_records_kind_check;
ALTER TABLE kernel.directory_records ADD CHECK(kind IN ('asset','place','custom'));
ALTER TABLE kernel.intake_drafts DROP CONSTRAINT intake_drafts_request_type_check;
ALTER TABLE kernel.intake_drafts ADD CHECK(request_type IN ('general','asset','place','custom'));
CREATE TABLE kernel.noun_types(
 tenant uuid NOT NULL REFERENCES kernel.workspaces,id uuid NOT NULL,title text NOT NULL,revision int NOT NULL,
 PRIMARY KEY(tenant,id)
);
CREATE UNIQUE INDEX noun_type_titles ON kernel.noun_types(tenant,lower(title));
CREATE TABLE kernel.noun_schemas(
 tenant uuid NOT NULL,type_id uuid NOT NULL,version int NOT NULL,title text NOT NULL,fields jsonb NOT NULL,
 PRIMARY KEY(tenant,type_id,version),FOREIGN KEY(tenant,type_id) REFERENCES kernel.noun_types
);
CREATE TABLE kernel.noun_items(
 tenant uuid NOT NULL,id uuid NOT NULL,type_id uuid NOT NULL,version int NOT NULL,properties jsonb NOT NULL,
 PRIMARY KEY(tenant,id),FOREIGN KEY(tenant,id) REFERENCES kernel.directory_records,
 FOREIGN KEY(tenant,type_id,version) REFERENCES kernel.noun_schemas
);
CREATE INDEX noun_item_search ON kernel.noun_items USING gin(jsonb_to_tsvector('simple',properties,'["string"]'));
CREATE TABLE kernel.noun_relations(
 tenant uuid NOT NULL,id uuid NOT NULL,field text NOT NULL,related uuid NOT NULL,
 PRIMARY KEY(tenant,id,field),FOREIGN KEY(tenant,id) REFERENCES kernel.noun_items,
 FOREIGN KEY(tenant,related) REFERENCES kernel.directory_records
);
DO $$ DECLARE rel text; BEGIN
 FOREACH rel IN ARRAY ARRAY['noun_types','noun_schemas','noun_items','noun_relations'] LOOP
   EXECUTE format('ALTER TABLE kernel.%I ENABLE ROW LEVEL SECURITY',rel);
   EXECUTE format('ALTER TABLE kernel.%I FORCE ROW LEVEL SECURITY',rel);
   EXECUTE format('CREATE POLICY tenant_scope ON kernel.%I USING (tenant=nullif(current_setting(''nouniq.tenant'',true),'''')::uuid)',rel);
 END LOOP;
END $$;
GRANT SELECT,INSERT ON kernel.noun_types,kernel.noun_schemas,kernel.noun_items,kernel.noun_relations TO nouniq_app;
GRANT UPDATE(title,revision) ON kernel.noun_types TO nouniq_app;
GRANT UPDATE(version,properties) ON kernel.noun_items TO nouniq_app;
GRANT DELETE ON kernel.noun_relations TO nouniq_app;
