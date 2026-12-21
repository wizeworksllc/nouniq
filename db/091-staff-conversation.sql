-- A team lead takes part in the conversation of a customer question, and messages can hold formatted words with pictures.
-- The pictures are files of the same request. The message holds only their ids.
ALTER TABLE kernel.request_updates DROP CONSTRAINT request_updates_role_check;
ALTER TABLE kernel.request_updates ADD CONSTRAINT request_updates_role_check CHECK(role IN ('initiator','provider','manager'));
ALTER TABLE kernel.request_updates DROP CONSTRAINT request_updates_body_check;
ALTER TABLE kernel.request_updates ADD CONSTRAINT request_updates_body_check CHECK(length(btrim(body)) BETWEEN 1 AND 20000);

-- An answer from the team reaches the person who asked, also when nobody has the job yet and a team lead writes it.
CREATE OR REPLACE FUNCTION kernel.update_notice() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
    SELECT NEW.tenant,NEW.run,NEW.seq,
      CASE WHEN NEW.event='provider.message' THEN r.started_by ELSE t.assignee END,
      CASE WHEN NEW.event='provider.message' THEN 'initiator' ELSE 'provider' END, NEW.event, NEW.node
    FROM kernel.runs r JOIN kernel.tasks t USING(tenant,run,node)
    WHERE (t.tenant,t.run,t.node)=(NEW.tenant,NEW.run,NEW.node)
      AND CASE WHEN NEW.event='provider.message' THEN r.started_by<>NEW.actor ELSE t.assignee IS NOT NULL AND r.started_by<>t.assignee END;
  RETURN NULL;
END $$;
