-- ADR-036: a person changes the email address of an account, and the old address can undo it.
-- The administrators of each workspace of that person see it in the history. The history keeps only the part after the @.
CREATE FUNCTION kernel.tell_email_changed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  INSERT INTO kernel.events(tenant,definition,revision,actor,authority,event,cause)
    SELECT w.tenant,'Workspace membership',1,NEW.id,'account','membership.email_changed',
      json_build_object('actor',NEW.id,'from',split_part(OLD.email,'@',2),'to',split_part(NEW.email,'@',2))::text
    FROM (SELECT tenant FROM kernel.memberships WHERE actor=NEW.id
      UNION SELECT tenant FROM kernel.member_access WHERE actor=NEW.id AND suspended) w;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION kernel.tell_email_changed() FROM PUBLIC;

-- A staged copy of one workspace has no accounts, so it has nothing to change there.
DO $$ BEGIN
  IF to_regclass('auth."user"') IS NOT NULL THEN
    -- One row is one change: first the code (10 minutes), then the way back (7 days).
    CREATE TABLE auth.email_change(
      id uuid PRIMARY KEY,
      "userId" text NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
      "sessionId" text NOT NULL,
      "oldEmail" text NOT NULL,
      "newEmail" text NOT NULL,
      "codeHash" text,
      tries integer NOT NULL DEFAULT 0,
      device text,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      "expiresAt" timestamptz NOT NULL,
      "changedAt" timestamptz,
      "undoneAt" timestamptz,
      "noticeAt" timestamptz,
      "noticeSentAt" timestamptz
    );
    CREATE UNIQUE INDEX email_change_waiting ON auth.email_change("userId") WHERE "changedAt" IS NULL;
    CREATE INDEX email_change_person ON auth.email_change("userId");
    CREATE INDEX email_change_kept ON auth.email_change("oldEmail") WHERE "changedAt" IS NOT NULL AND "undoneAt" IS NULL;
    GRANT SELECT,INSERT,UPDATE,DELETE ON auth.email_change TO nouniq_auth;
    CREATE TRIGGER tell_email_changed AFTER UPDATE OF email ON auth."user" FOR EACH ROW
      WHEN (OLD.email IS DISTINCT FROM NEW.email) EXECUTE FUNCTION kernel.tell_email_changed();
  END IF;
END $$;
