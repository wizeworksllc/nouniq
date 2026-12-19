ALTER TABLE kernel.service_directory ADD COLUMN targets jsonb;
GRANT UPDATE(targets) ON kernel.service_directory TO nouniq_app;
ALTER TABLE kernel.runs ADD COLUMN targets jsonb;
CREATE OR REPLACE FUNCTION kernel.working_deadline(opened timestamptz,remaining interval,policy jsonb)
 RETURNS timestamptz LANGUAGE plpgsql STABLE STRICT SET search_path=pg_catalog AS $$
DECLARE zone_name text:=policy->>'zone';day date:=(opened AT TIME ZONE zone_name)::date;begins timestamptz;ends timestamptz;
BEGIN
 IF remaining<interval '0 seconds' OR remaining>interval '30 days' THEN RAISE EXCEPTION 'Invalid work allowance'; END IF;
 IF policy->>'calendar'='elapsed' THEN RETURN opened+remaining; END IF;
 IF policy->>'calendar' IS DISTINCT FROM 'weekdays' THEN RAISE EXCEPTION 'Unknown work calendar'; END IF;
 IF coalesce((policy->>'opens')::time,time '09:00')>=coalesce((policy->>'closes')::time,time '17:00') THEN
  RAISE EXCEPTION 'Invalid weekday shift';
 END IF;
 LOOP
  IF extract(isodow FROM day)<=5 AND NOT coalesce(policy->'holidays' ? to_char(day,'YYYY-MM-DD'),false) THEN
   begins:=greatest(opened,(day+coalesce((policy->>'opens')::time,time '09:00')) AT TIME ZONE zone_name);ends:=(day+coalesce((policy->>'closes')::time,time '17:00')) AT TIME ZONE zone_name;
   IF ends>begins THEN
    IF remaining<=ends-begins THEN RETURN begins+remaining; END IF;
    remaining:=remaining-(ends-begins);
   END IF;
  END IF;
  day:=day+1;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION kernel.working_time(opens timestamptz,closes timestamptz,policy jsonb)
 RETURNS interval LANGUAGE sql STABLE STRICT SET search_path=pg_catalog AS $$
 SELECT CASE WHEN policy->>'calendar'='elapsed' THEN greatest(interval '0 seconds',closes-opens)
 ELSE (SELECT coalesce(sum(greatest(interval '0 seconds',
  least(closes,(d::date+coalesce((policy->>'closes')::time,time '17:00')) AT TIME ZONE (policy->>'zone'))-
  greatest(opens,(d::date+coalesce((policy->>'opens')::time,time '09:00')) AT TIME ZONE (policy->>'zone')))),interval '0 seconds')
  FROM generate_series(date_trunc('day',opens AT TIME ZONE (policy->>'zone')),
   date_trunc('day',closes AT TIME ZONE (policy->>'zone')),interval '1 day') d
  WHERE extract(isodow FROM d)<=5 AND NOT coalesce(policy->'holidays' ? to_char(d,'YYYY-MM-DD'),false)) END
$$;
REVOKE ALL ON FUNCTION kernel.working_deadline(timestamptz,interval,jsonb),kernel.working_time(timestamptz,timestamptz,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.working_deadline(timestamptz,interval,jsonb),kernel.working_time(timestamptz,timestamptz,jsonb) TO nouniq_app;
