-- ADR-044: the staff of WizeWorks can stop spam from their own console.
-- invite_limit: an operator gave this workspace its own number of invites a day. Empty means the normal rule (ADR-043).
-- invites_stopped_at: this workspace cannot send invites by email.
ALTER TABLE kernel.workspaces ADD COLUMN invite_limit integer CHECK(invite_limit BETWEEN 1 AND 5000),ADD COLUMN invites_stopped_at timestamptz;

-- What operators did. It has the id of an account, never its email. It belongs to no workspace, so it has its own schema:
-- the copy of a workspace does not have it, and it stays when a workspace goes away. The app role reaches it only by the functions below.
CREATE SCHEMA staff;
REVOKE ALL ON SCHEMA staff FROM PUBLIC;
CREATE TABLE staff.operator_log(
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  happened_at timestamptz NOT NULL DEFAULT now(),
  operator text NOT NULL CHECK(length(operator) BETWEEN 1 AND 254),
  action text NOT NULL CHECK(action IN ('account.locked','account.unlocked','invites.stopped','invites.allowed','invites.limit')),
  target text NOT NULL CHECK(length(target) BETWEEN 1 AND 200),
  detail jsonb NOT NULL DEFAULT '{}',
  note text NOT NULL DEFAULT '' CHECK(length(note)<=300)
);
CREATE INDEX operator_log_target ON staff.operator_log(target,id DESC);

-- These functions show the size of a workspace and its invites, never its requests, files or messages.
CREATE FUNCTION kernel.operator_workspaces(term text,owners text[],show text,most integer,skip integer)
RETURNS TABLE(tenant uuid,title text,created_by text,created_at timestamptz,accounts integer,sent_today integer,sent_total integer,open_invites integer,
  invite_limit integer,invites_stopped_at timestamptz,total integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  WITH found AS (
    SELECT w.*,count(*) OVER()::integer AS matched FROM kernel.workspaces w
    WHERE (term='' OR strpos(lower(w.title),lower(term))>0 OR w.tenant::text=lower(term) OR w.created_by=ANY(owners))
      AND CASE show WHEN 'stopped' THEN w.invites_stopped_at IS NOT NULL
        WHEN 'sending' THEN EXISTS(SELECT FROM kernel.invites i WHERE i.tenant=w.tenant AND i.sent_at>now()-interval '1 day') ELSE true END
    ORDER BY w.created_at DESC,w.tenant LIMIT least(greatest(most,1),100) OFFSET greatest(skip,0))
  SELECT f.tenant,f.title,f.created_by,f.created_at,
    (SELECT count(DISTINCT m.actor)::integer FROM kernel.memberships m WHERE m.tenant=f.tenant AND m.role<>'worker'),
    kernel.invites_today(f.tenant,''),i.sent,i.waiting,f.invite_limit,f.invites_stopped_at,f.matched
  FROM found f CROSS JOIN LATERAL (SELECT count(*) FILTER(WHERE v.sent_at IS NOT NULL)::integer AS sent,
    count(*) FILTER(WHERE v.sent_at IS NOT NULL AND v.redeemed_at IS NULL AND v.revoked_at IS NULL AND v.expires_at>now())::integer AS waiting
    FROM kernel.invites v WHERE v.tenant=f.tenant) i
  ORDER BY f.created_at DESC,f.tenant
$$;
CREATE FUNCTION kernel.operator_members(workspace uuid) RETURNS TABLE(actor text,roles text[],total integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT m.actor,array_agg(m.role ORDER BY m.role),count(*) OVER()::integer FROM kernel.memberships m
  WHERE m.tenant=workspace AND m.role<>'worker' GROUP BY m.actor ORDER BY bool_or(m.role='designer') DESC,m.actor LIMIT 50
$$;

-- Stopping also cancels each emailed invite that still waits. The lock is the one of sending, so no invite goes out in between.
CREATE FUNCTION kernel.operator_invites(workspace uuid,stop boolean,daily integer,who text,why text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE before kernel.workspaces; canceled integer:=0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(workspace::text,100));
  SELECT * INTO before FROM kernel.workspaces WHERE tenant=workspace FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF stop AND before.invites_stopped_at IS NULL THEN
    UPDATE kernel.invites SET revoked_at=now() WHERE tenant=workspace AND sent_at IS NOT NULL AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>now();
    GET DIAGNOSTICS canceled=ROW_COUNT;
    INSERT INTO staff.operator_log(operator,action,target,detail,note) VALUES(who,'invites.stopped',workspace::text,jsonb_build_object('canceled',canceled),why);
  ELSIF NOT stop AND before.invites_stopped_at IS NOT NULL THEN
    INSERT INTO staff.operator_log(operator,action,target,note) VALUES(who,'invites.allowed',workspace::text,why);
  END IF;
  IF before.invite_limit IS DISTINCT FROM daily THEN
    INSERT INTO staff.operator_log(operator,action,target,detail,note) VALUES(who,'invites.limit',workspace::text,jsonb_build_object('from',before.invite_limit,'to',daily),why);
  END IF;
  UPDATE kernel.workspaces SET invites_stopped_at=CASE WHEN stop THEN coalesce(before.invites_stopped_at,now()) END,invite_limit=daily WHERE tenant=workspace;
  RETURN canceled;
END $$;
CREATE FUNCTION kernel.operator_note(who text,did text,account text,why text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  INSERT INTO staff.operator_log(operator,action,target,note) SELECT who,did,account,why WHERE did IN ('account.locked','account.unlocked')
$$;
CREATE FUNCTION kernel.operator_history(about text,most integer,skip integer)
RETURNS TABLE(id bigint,happened_at timestamptz,operator text,action text,target text,title text,detail jsonb,note text,total integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT l.id,l.happened_at,l.operator,l.action,l.target,(SELECT w.title FROM kernel.workspaces w WHERE w.tenant::text=l.target),l.detail,l.note,count(*) OVER()::integer
  FROM staff.operator_log l WHERE about='' OR l.target=about ORDER BY l.id DESC LIMIT least(greatest(most,1),100) OFFSET greatest(skip,0)
$$;
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['operator_workspaces(text,text[],text,integer,integer)','operator_members(uuid)','operator_invites(uuid,boolean,integer,text,text)',
    'operator_note(text,text,text,text)','operator_history(text,integer,integer)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION kernel.'||f||' FROM PUBLIC';
    EXECUTE 'GRANT EXECUTE ON FUNCTION kernel.'||f||' TO nouniq_app';
  END LOOP;
END $$;
