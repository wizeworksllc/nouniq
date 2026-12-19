ALTER TABLE kernel.attachments
  ADD COLUMN quarantined boolean NOT NULL DEFAULT false,
  ADD COLUMN hold boolean NOT NULL DEFAULT false,
  ADD COLUMN control_revision integer NOT NULL DEFAULT 1;
GRANT UPDATE(quarantined,hold,control_revision) ON kernel.attachments TO nouniq_app;
CREATE FUNCTION kernel.protect_held_attachment() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF OLD.hold THEN RAISE EXCEPTION 'Release the retention hold before deleting this file.'; END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER protect_held_attachment BEFORE DELETE ON kernel.attachments FOR EACH ROW EXECUTE FUNCTION kernel.protect_held_attachment();
