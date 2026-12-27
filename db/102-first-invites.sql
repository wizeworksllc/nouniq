-- ADR-045: the first invites of a new workspace are few, until real people joined.
-- The answer is how many more people can get an invite by email, or null when there is no such limit anymore.
-- A canceled invite counts, so canceling gives nothing back. Each different person who joined with an emailed link gives one more.
-- It looks at the workspace and at the person who invites, in all their workspaces, so a second workspace gives no more.
CREATE INDEX invites_mailed_by ON kernel.invites(issued_by) WHERE sent_at IS NOT NULL;
CREATE FUNCTION kernel.first_invites_left(workspace uuid,subject text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  WITH here AS (SELECT count(*) AS sent,count(DISTINCT redeemed_by) FILTER(WHERE redeemed_by<>issued_by) AS joined
      FROM kernel.invites WHERE tenant=workspace AND sent_at IS NOT NULL),
    mine AS (SELECT count(*) AS sent,count(DISTINCT redeemed_by) FILTER(WHERE redeemed_by<>issued_by) AS joined
      FROM kernel.invites WHERE issued_by=subject AND sent_at IS NOT NULL)
  SELECT CASE WHEN here.joined<3 AND mine.joined<3
    THEN greatest(least(3+here.joined-here.sent,3+mine.joined-mine.sent),0)::integer END FROM here,mine
$$;
REVOKE ALL ON FUNCTION kernel.first_invites_left(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.first_invites_left(uuid,text) TO nouniq_app;
