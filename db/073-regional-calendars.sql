-- A service consumes a minute once if any of its regional desks is open.
-- Clip to the primary calendar day so that deadlines and requester pauses
-- share the same intervals, including across daylight saving boundaries.
ALTER FUNCTION kernel.work_windows(date,jsonb) RENAME TO local_windows;
CREATE FUNCTION kernel.work_windows(day date,policy jsonb)
 RETURNS TABLE(starts timestamptz,finishes timestamptz) LANGUAGE plpgsql STABLE STRICT SET search_path=pg_catalog AS $$
DECLARE lo timestamptz; hi timestamptz;
BEGIN
 IF NOT policy ? 'regions' THEN
   RETURN QUERY SELECT * FROM kernel.local_windows(day,policy);
   RETURN;
 END IF;
 lo:=day::timestamp AT TIME ZONE (policy->>'zone');
 hi:=(day+1)::timestamp AT TIME ZONE (policy->>'zone');
 RETURN QUERY WITH desks AS (
   SELECT value AS desk FROM jsonb_array_elements(jsonb_build_array(policy-'regions')||(policy->'regions'))
 ), slots AS (
   SELECT greatest(w.starts,lo) AS a,least(w.finishes,hi) AS b
   FROM desks CROSS JOIN LATERAL generate_series((lo AT TIME ZONE (desk->>'zone'))::date::timestamp,
     ((hi-interval '1 microsecond') AT TIME ZONE (desk->>'zone'))::date::timestamp, interval '1 day') d
   CROSS JOIN LATERAL kernel.local_windows(d::date,desk) w
 ), merged AS (
   SELECT unnest(range_agg(tstzrange(a,b,'[)'))) AS span FROM slots WHERE b>a
 )
 SELECT lower(span),upper(span) FROM merged ORDER BY lower(span);
END $$;
REVOKE ALL ON FUNCTION kernel.work_windows(date,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION kernel.work_windows(date,jsonb) TO nouniq_app;
