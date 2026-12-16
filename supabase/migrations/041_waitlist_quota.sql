-- 041_waitlist_quota.sql
-- W3 hardening: DB-level daily quota on waitlist_leads so even direct anon
-- PostgREST inserts cannot flood the table if app-layer rate limiting is bypassed.

CREATE OR REPLACE FUNCTION public.enforce_waitlist_daily_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recent_count integer;
BEGIN
  SELECT count(*) INTO recent_count
  FROM public.waitlist_leads
  WHERE created_at >= now() - interval '24 hours';

  IF recent_count >= 500 THEN
    RAISE EXCEPTION 'Waitlist daily quota exceeded'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_waitlist_daily_quota ON public.waitlist_leads;
CREATE TRIGGER trg_waitlist_daily_quota
  BEFORE INSERT ON public.waitlist_leads
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_waitlist_daily_quota();
