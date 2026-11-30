-- Optional effort data: NULL is unknown, 4 means four or more reps in reserve.
-- Existing sessions and results remain untouched.
ALTER TABLE public.workout_records
  ADD COLUMN IF NOT EXISTS rir smallint CHECK (rir IS NULL OR (rir BETWEEN 0 AND 4 AND session_id IS NOT NULL));
ALTER TABLE public.workout_exercises
  ADD COLUMN IF NOT EXISTS progression_increment numeric
    CHECK (progression_increment > 0 AND progression_increment <= 9999.99
      AND progression_increment = round(progression_increment, 2));

-- Preserve the old six-argument RPC for older clients. Its owner/slot checks,
-- row lock and actual-set write run in the same transaction as the effort update.
CREATE OR REPLACE FUNCTION public.save_workout_session_set_with_rir(
  p_session_id uuid, p_exercise_id uuid, p_set_type text, p_set_index integer,
  p_weight numeric, p_actual_reps integer, p_rir integer
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE changed integer;
BEGIN
  IF auth.uid() IS NULL OR (p_rir IS NOT NULL AND p_rir NOT BETWEEN 0 AND 4) THEN
    RAISE EXCEPTION 'Invalid reps in reserve';
  END IF;
  PERFORM public.save_workout_session_set(p_session_id, p_exercise_id, p_set_type, p_set_index, p_weight, p_actual_reps);
  IF p_weight IS NOT NULL THEN
    UPDATE public.workout_records SET rir = p_rir
      WHERE session_id = p_session_id AND session_exercise_id = p_exercise_id
        AND set_type = p_set_type AND set_index = p_set_index AND user_id = auth.uid();
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 1 THEN RAISE EXCEPTION 'Could not save effort for this set'; END IF;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.save_workout_session_set_with_rir(uuid, uuid, text, integer, numeric, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_workout_session_set_with_rir(uuid, uuid, text, integer, numeric, integer, integer) TO authenticated;

-- Copy configurable equipment increments along with an existing tier.
CREATE OR REPLACE FUNCTION public.copy_workout_tier(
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
    superset_group_id, target_weight, backoff_target_weight, rest_seconds, progression_increment
  )
  SELECT workout_plan_id, p_target_tier, exercise_name, sets, reps, rep_type, order_index,
    reps_high, backoff_sets, backoff_reps, backoff_reps_high, notes,
    superset_group_id, target_weight, backoff_target_weight, rest_seconds, progression_increment
    FROM public.workout_exercises WHERE workout_plan_id = p_plan_id AND tier = p_source_tier;
  GET DIAGNOSTICS copied = ROW_COUNT;
  IF copied = 0 THEN RAISE EXCEPTION 'Source tier is empty'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.copy_workout_tier(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copy_workout_tier(uuid, text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
