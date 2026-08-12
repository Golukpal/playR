CREATE OR REPLACE FUNCTION public.admin_product_metrics(_days integer, _actor uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  win integer := least(greatest(COALESCE(_days, 30), 1), 365);
  since timestamptz;
  total_users integer;
  new_users integer;
  active_users integer;
  matches_created integer;
  matches_joined integer;
  completed_matches integer;
  submitted integer;
  confirmed integer;
  disputed integer;
  participations integer;
BEGIN
  IF _actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _actor AND ur.role = 'admin'::public.app_role
  ) THEN
    RAISE EXCEPTION 'Admins only';
  END IF;

  since := now() - make_interval(days => win);

  SELECT count(*) INTO total_users FROM public.profiles;
  SELECT count(*) INTO new_users FROM public.profiles WHERE created_at >= since;

  SELECT count(DISTINCT user_id) INTO active_users
  FROM public.analytics_events
  WHERE created_at >= since AND user_id IS NOT NULL;

  SELECT count(*) INTO matches_created FROM public.matches WHERE created_at >= since;

  SELECT count(*) INTO matches_joined
  FROM public.match_participants
  WHERE created_at >= since AND is_host = false;

  SELECT count(*) INTO participations
  FROM public.match_participants
  WHERE created_at >= since;

  SELECT count(*) INTO completed_matches
  FROM public.match_results
  WHERE status = 'confirmed' AND COALESCE(confirmed_at, updated_at) >= since;

  SELECT
    count(*),
    count(*) FILTER (WHERE status = 'confirmed'),
    count(*) FILTER (WHERE status = 'disputed')
  INTO submitted, confirmed, disputed
  FROM public.match_results
  WHERE created_at >= since;

  RETURN jsonb_build_object(
    'window_days', win,
    'since', since,
    'total_users', total_users,
    'new_users', new_users,
    'active_users', active_users,
    'matches_created', matches_created,
    'matches_joined', matches_joined,
    'completed_matches', completed_matches,
    'results_submitted', submitted,
    'results_confirmed', confirmed,
    'results_disputed', disputed,
    'confirmation_rate', CASE WHEN submitted > 0 THEN round(confirmed::numeric * 100 / submitted, 1) ELSE NULL END,
    'dispute_rate', CASE WHEN submitted > 0 THEN round(disputed::numeric * 100 / submitted, 1) ELSE NULL END,
    'avg_matches_per_active_player', CASE WHEN active_users > 0 THEN round(participations::numeric / active_users, 2) ELSE NULL END,
    'event_counts', COALESCE((
      SELECT jsonb_agg(x ORDER BY (x ->> 'count')::int DESC)
      FROM (
        SELECT jsonb_build_object('event', event, 'count', count(*), 'users', count(DISTINCT user_id)) AS x
        FROM public.analytics_events
        WHERE created_at >= since
        GROUP BY event
      ) e
    ), '[]'::jsonb),
    'daily', COALESCE((
      SELECT jsonb_agg(x ORDER BY (x ->> 'day'))
      FROM (
        SELECT jsonb_build_object(
          'day', to_char(date_trunc('day', created_at), 'YYYY-MM-DD'),
          'events', count(*),
          'users', count(DISTINCT user_id)
        ) AS x
        FROM public.analytics_events
        WHERE created_at >= since
        GROUP BY date_trunc('day', created_at)
      ) d
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_product_metrics(integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_product_metrics(integer, uuid) TO service_role;

DROP FUNCTION IF EXISTS public.admin_product_metrics(integer);