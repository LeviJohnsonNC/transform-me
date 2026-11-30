-- Optional plan metadata; no recorded workouts are changed.
ALTER TABLE public.workout_exercises
  ADD COLUMN target_weight numeric CHECK (target_weight >= 0 AND target_weight <= 10000),
  ADD COLUMN backoff_target_weight numeric CHECK (backoff_target_weight >= 0 AND backoff_target_weight <= 10000),
  ADD COLUMN rest_seconds integer CHECK (rest_seconds >= 0 AND rest_seconds <= 3600);

-- Reorder atomically, with invoker RLS and explicit owner/scope validation.
CREATE FUNCTION public.reorder_workout_exercises(
  p_plan_id uuid, p_tier text, p_ordered_ids uuid[]
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  total integer;
  matched integer;
  changed integer;
BEGIN
  IF p_tier IS NULL OR p_tier NOT IN ('minimum', 'good', 'max') OR
      COALESCE(cardinality(p_ordered_ids), 0) = 0 THEN
    RAISE EXCEPTION 'Invalid workout order';
  END IF;
  PERFORM id FROM public.workout_plans
    WHERE id = p_plan_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout plan not found'; END IF;
  PERFORM id FROM public.workout_exercises
    WHERE workout_plan_id = p_plan_id AND tier = p_tier FOR UPDATE;
  SELECT count(*) INTO total FROM public.workout_exercises
    WHERE workout_plan_id = p_plan_id AND tier = p_tier;
  SELECT count(*) INTO matched FROM public.workout_exercises
    WHERE workout_plan_id = p_plan_id AND tier = p_tier AND id = ANY(p_ordered_ids);
  IF total <> cardinality(p_ordered_ids) OR matched <> total THEN
    RAISE EXCEPTION 'Routine changed; reload and try again';
  END IF;
  UPDATE public.workout_exercises AS e SET order_index = (o.position - 1)::integer
    FROM unnest(p_ordered_ids) WITH ORDINALITY AS o(id, position)
    WHERE e.id = o.id AND e.workout_plan_id = p_plan_id AND e.tier = p_tier;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> total THEN RAISE EXCEPTION 'Could not update order'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.reorder_workout_exercises(uuid, text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reorder_workout_exercises(uuid, text, uuid[]) TO authenticated;

-- Copy into an empty tier only. Group IDs are interpreted within a day/tier.
CREATE FUNCTION public.copy_workout_tier(
  p_plan_id uuid, p_source_tier text, p_target_tier text
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE copied integer;
BEGIN
  IF p_source_tier IS NULL OR p_target_tier IS NULL OR
      p_source_tier NOT IN ('minimum', 'good', 'max') OR
      p_target_tier NOT IN ('minimum', 'good', 'max') OR p_source_tier = p_target_tier THEN
    RAISE EXCEPTION 'Invalid tiers';
  END IF;
  PERFORM id FROM public.workout_plans
    WHERE id = p_plan_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout plan not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.workout_exercises
    WHERE workout_plan_id = p_plan_id AND tier = p_target_tier) THEN
    RAISE EXCEPTION 'Destination tier already has exercises';
  END IF;
  INSERT INTO public.workout_exercises (
    workout_plan_id, tier, exercise_name, sets, reps, rep_type, order_index,
    reps_high, backoff_sets, backoff_reps, backoff_reps_high, notes,
    superset_group_id, target_weight, backoff_target_weight, rest_seconds
  )
  SELECT workout_plan_id, p_target_tier, exercise_name, sets, reps, rep_type, order_index,
    reps_high, backoff_sets, backoff_reps, backoff_reps_high, notes,
    superset_group_id, target_weight, backoff_target_weight, rest_seconds
    FROM public.workout_exercises WHERE workout_plan_id = p_plan_id AND tier = p_source_tier;
  GET DIAGNOSTICS copied = ROW_COUNT;
  IF copied = 0 THEN RAISE EXCEPTION 'Source tier is empty'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.copy_workout_tier(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copy_workout_tier(uuid, text, text) TO authenticated;
