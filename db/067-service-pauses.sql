-- A request can have several questions. Deduct working time only between waits.
-- A NULL deadline means an open wait began before the target was exhausted.
CREATE FUNCTION kernel.resolution_deadline(workspace uuid, request_id uuid, opened timestamptz,
  allowance interval, policy jsonb, resolved timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE mark timestamptz:=opened; question record; due timestamptz;
BEGIN
  IF policy @> '{"pauseOnReply":true}' THEN
    FOR question IN
      SELECT asked_at,coalesce(answered_at,withdrawn_at,resolved) AS finished
      FROM kernel.clarifications
      WHERE tenant=workspace AND run=request_id AND asked_at<=coalesce(resolved,now())
      ORDER BY asked_at,id
    LOOP
      IF question.finished<=mark THEN CONTINUE; END IF;
      due:=kernel.working_deadline(mark,allowance,policy);
      IF question.asked_at>=due THEN RETURN due; END IF;
      IF question.finished IS NULL THEN RETURN NULL; END IF;
      IF question.asked_at>mark THEN
        allowance:=allowance-kernel.working_time(mark,question.asked_at,policy);
      END IF;
      mark:=question.finished;
    END LOOP;
  END IF;
  RETURN kernel.working_deadline(mark,allowance,policy);
END $$;
REVOKE ALL ON FUNCTION kernel.resolution_deadline(uuid,uuid,timestamptz,interval,jsonb,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.resolution_deadline(uuid,uuid,timestamptz,interval,jsonb,timestamptz) TO nouniq_app;
