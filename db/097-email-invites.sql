-- ADR-039: NounIQ sends an invite by email. The code is in the link, and only the inbox gets it.
-- sent_at says that the code went out by email. An administrator never sees such a code.
ALTER TABLE kernel.invites ADD COLUMN sent_at timestamptz, ADD CHECK(sent_at IS NULL OR address IS NOT NULL);
-- "Send again" puts a new code in the same row, so the old link stops.
GRANT SELECT(sent_at),UPDATE(digest,role,issued_by,expires_at,sent_at) ON kernel.invites TO nouniq_app;

-- For the page behind the link, before the person has an account. The answer has the address, so it is only for a
-- code that went to that address. A code that somebody copied by hand gives no answer here.
CREATE FUNCTION kernel.look_invite(code_digest text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT jsonb_build_object('title',w.title,'from',p.name,'role',i.role,'address',i.address,'until',i.expires_at)
  FROM kernel.invites i JOIN kernel.workspaces w USING(tenant) LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(i.tenant,i.issued_by)
  WHERE i.digest=code_digest AND i.sent_at IS NOT NULL AND i.redeemed_by IS NULL AND i.revoked_at IS NULL AND i.expires_at>now()
$$;
REVOKE ALL ON FUNCTION kernel.look_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.look_invite(text) TO nouniq_app;
