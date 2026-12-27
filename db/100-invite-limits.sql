-- ADR-043: NounIQ sends only a small number of invites a day, so nobody can use it for spam.
-- This is what one person, or one workspace, sent in the last 24 hours. It counts all workspaces of the person,
-- so a second workspace gives no more invites. The history counts an invite that went out again, too.
CREATE INDEX invites_mailed ON kernel.events(actor,occurred_at) WHERE event IN ('invitation.created','invitation.sent_again');
CREATE INDEX invites_mailed_here ON kernel.events(tenant,occurred_at) WHERE event IN ('invitation.created','invitation.sent_again');
CREATE FUNCTION kernel.invites_today(workspace uuid,subject text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT greatest(
    (SELECT count(*) FROM kernel.events WHERE actor=subject AND occurred_at>now()-interval '1 day'
      AND event IN ('invitation.created','invitation.sent_again') AND cause LIKE '%"sent":true%'),
    (SELECT count(*) FROM kernel.events WHERE tenant=workspace AND occurred_at>now()-interval '1 day'
      AND event IN ('invitation.created','invitation.sent_again') AND cause LIKE '%"sent":true%'))::integer
$$;
REVOKE ALL ON FUNCTION kernel.invites_today(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.invites_today(uuid,text) TO nouniq_app;

-- A locked account cannot sign in, also not with a new password. Only an operator sets or clears this.
-- A staged copy of one workspace has no accounts.
DO $$ BEGIN
  IF to_regclass('auth."user"') IS NOT NULL THEN
    ALTER TABLE auth."user" ADD COLUMN "lockedAt" timestamptz;
    -- An operator can lock an account before this version by putting "locked:" before the password hash.
    UPDATE auth."user" u SET "lockedAt"=now() FROM auth.account a WHERE a."userId"=u.id AND a.password LIKE 'locked:%';
  END IF;
END $$;
