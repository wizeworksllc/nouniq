-- The anchor is the first Monday of a recurring week. Overnight
-- windows follow the rotation of the shift start, even across Sunday.
CREATE OR REPLACE FUNCTION kernel.on_shift(plan jsonb,at_time timestamptz DEFAULT statement_timestamp())
RETURNS boolean LANGUAGE plpgsql STABLE STRICT SET search_path=pg_catalog AS $$
DECLARE local_time timestamp:=at_time AT TIME ZONE (plan->>'zone'); interval_day date;
  slot jsonb; begins time; ends time;
BEGIN
 IF plan->'off' ? to_char(local_time,'YYYY-MM-DD') THEN RETURN false; END IF;
 IF jsonb_array_length(plan->'shifts')=0 THEN RETURN true; END IF;
 FOR slot IN SELECT value FROM jsonb_array_elements(plan->'shifts') LOOP
   begins:=(slot->>'opens')::time; ends:=(slot->>'closes')::time;
   interval_day:=local_time::date;
   IF ends<begins AND local_time::time<ends THEN interval_day:=interval_day-1; END IF;
   IF slot->'days' @> jsonb_build_array(extract(isodow FROM interval_day)::int)
      AND NOT (plan->'off' ? to_char(interval_day,'YYYY-MM-DD'))
      AND (NOT slot ? 'anchor' OR (interval_day>=(slot->>'anchor')::date AND
        ((interval_day-(slot->>'anchor')::date)/7) % (slot->>'weeks')::int=0))
      AND local_time>=interval_day+begins AND local_time<interval_day+ends+
        (CASE WHEN ends<begins THEN interval '1 day' ELSE interval '0' END)
   THEN RETURN true; END IF;
 END LOOP;
 RETURN false;
END $$;

-- The maximum is four windows per desk per day. The default set-returning
-- function estimate can trigger compilation for a handful of rows.
ALTER FUNCTION kernel.local_windows(date,jsonb) ROWS 4;
ALTER FUNCTION kernel.work_windows(date,jsonb) ROWS 16;
ALTER FUNCTION kernel.work_windows(date,jsonb) SET jit TO off;
