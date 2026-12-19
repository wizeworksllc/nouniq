ALTER TABLE kernel.clarifications ADD COLUMN reminded_at timestamptz, ADD COLUMN withdrawn_at timestamptz,
  ADD CHECK (withdrawn_at IS NULL OR (NOT confirmation AND answer IS NULL));
GRANT UPDATE (reminded_at,withdrawn_at) ON kernel.clarifications TO nouniq_app;
DROP INDEX kernel.one_open_question;
CREATE UNIQUE INDEX one_open_question ON kernel.clarifications(tenant,run,node)
  WHERE answer IS NULL AND withdrawn_at IS NULL;

-- Child tasks can ask questions too. Keep the mail link on the same conversation.
CREATE FUNCTION kernel.question_followup_mail() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
    SELECT NEW.tenant,NEW.run,NEW.seq,started_by,'initiator',NEW.event,NEW.node FROM kernel.runs
    WHERE tenant=NEW.tenant AND run=NEW.run;
  RETURN NULL;
END $$;
CREATE TRIGGER question_followup_mail AFTER INSERT ON kernel.events FOR EACH ROW
  WHEN (NEW.event IN ('information.reminded','information.withdrawn')) EXECUTE FUNCTION kernel.question_followup_mail();
