-- Return actual working intervals in the configured time zone. Work from
-- local dates, including when the server time zone differs from the policy.
CREATE FUNCTION kernel.work_windows(day date,policy jsonb)
 RETURNS TABLE(starts timestamptz,finishes timestamptz) LANGUAGE plpgsql STABLE STRICT SET search_path=pg_catalog AS $$
DECLARE key text:=to_char(day,'YYYY-MM-DD'); dow integer:=extract(isodow FROM day);
  windows jsonb; shift jsonb; zone_name text:=policy->>'zone'; previous_end timestamptz;
BEGIN
 IF policy->'holidays' ? key THEN RETURN; END IF;
 windows:=coalesce(policy->'hours'->key,policy->'hours'->(dow::text));
 IF windows IS NULL THEN
   IF dow>5 THEN RETURN; END IF;
   windows:=jsonb_build_array(jsonb_build_object('opens',coalesce(policy->>'opens','09:00'),'closes',coalesce(policy->>'closes','17:00')))
     ||coalesce(policy->'extraShifts','[]'::jsonb);
 END IF;
 FOR shift IN SELECT value FROM jsonb_array_elements(windows) LOOP
   starts:=greatest(previous_end,(day+(shift->>'opens')::time) AT TIME ZONE zone_name);
   finishes:=(day+(shift->>'closes')::time) AT TIME ZONE zone_name;
   IF finishes>starts THEN previous_end:=finishes; RETURN NEXT; END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION kernel.work_windows(date,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.work_windows(date,jsonb) TO nouniq_app;

CREATE OR REPLACE FUNCTION kernel.working_deadline(opened timestamptz,remaining interval,policy jsonb)
 RETURNS timestamptz LANGUAGE plpgsql STABLE STRICT SET search_path=pg_catalog AS $$
DECLARE first_day date:=(opened AT TIME ZONE (policy->>'zone'))::date; slot record; begins timestamptz;
BEGIN
 IF remaining<interval '0 seconds' OR remaining>interval '30 days' THEN RAISE EXCEPTION 'Invalid work allowance'; END IF;
 IF policy->>'calendar'='elapsed' THEN RETURN opened+remaining; END IF;
 IF policy->>'calendar' IS DISTINCT FROM 'weekdays' OR
   coalesce((policy->>'opens')::time,time '09:00')>=coalesce((policy->>'closes')::time,time '17:00')
   THEN RAISE EXCEPTION 'Invalid work calendar'; END IF;
 -- The legacy minimum was one minute on each of five weekdays.
 FOR offset_days IN 0..(CASE WHEN policy ? 'hours' THEN 6000 ELSE 62000 END) LOOP
   FOR slot IN SELECT * FROM kernel.work_windows(first_day+offset_days,policy) LOOP
     begins:=greatest(opened,slot.starts);
     IF slot.finishes>begins THEN
       IF remaining<=slot.finishes-begins THEN RETURN begins+remaining; END IF;
       remaining:=remaining-(slot.finishes-begins);
     END IF;
   END LOOP;
 END LOOP;
 RAISE EXCEPTION 'No working time available';
END $$;
CREATE OR REPLACE FUNCTION kernel.working_time(opens timestamptz,closes timestamptz,policy jsonb)
 RETURNS interval LANGUAGE sql STABLE STRICT SET search_path=pg_catalog AS $$
 SELECT CASE WHEN policy->>'calendar'='elapsed' THEN greatest(interval '0 seconds',closes-opens)
 ELSE (SELECT coalesce(sum(greatest(interval '0 seconds',least(closes,w.finishes)-greatest(opens,w.starts))),interval '0 seconds')
   FROM generate_series(date_trunc('day',opens AT TIME ZONE (policy->>'zone')),
     date_trunc('day',closes AT TIME ZONE (policy->>'zone')),interval '1 day') d
   CROSS JOIN LATERAL kernel.work_windows(d::date,policy) w) END
$$;
