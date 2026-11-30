-- Freeze a routine when training starts; old workout_records remain legacy summaries.
CREATE TABLE public.workout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_plan_id uuid NOT NULL REFERENCES public.workout_plans(id) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('minimum', 'good', 'max')),
  session_date date NOT NULL,
  plan_snapshot jsonb NOT NULL CHECK (jsonb_typeof(plan_snapshot) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (user_id, workout_plan_id, tier, session_date),
  UNIQUE (id, user_id, workout_plan_id, session_date)
);
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own workout sessions" ON public.workout_sessions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
GRANT SELECT ON public.workout_sessions TO authenticated;
-- Mutations go through owner-checked RPCs. No direct client edits to snapshots.

ALTER TABLE public.workout_records
  ADD COLUMN session_id uuid,
  ADD COLUMN session_exercise_id uuid,
  ADD COLUMN set_index integer,
  ADD CONSTRAINT workout_records_session_shape CHECK (
    (session_id IS NULL AND session_exercise_id IS NULL AND set_index IS NULL) OR
    (session_id IS NOT NULL AND user_id IS NOT NULL AND session_exercise_id IS NOT NULL
      AND set_index IS NOT NULL AND set_index >= 1 AND set_type IN ('standard', 'top', 'backoff'))
  ),
  ADD CONSTRAINT workout_records_session_owner_fkey
    FOREIGN KEY (session_id, user_id, workout_plan_id, date_recorded)
    REFERENCES public.workout_sessions(id, user_id, workout_plan_id, session_date) ON DELETE CASCADE,
  ADD CONSTRAINT workout_records_session_slot_unique UNIQUE (session_id, session_exercise_id, set_type, set_index);
-- NULL session IDs do not collide: legacy rows retain exactly their old shape.

CREATE FUNCTION public.start_workout_session(p_plan_id uuid, p_tier text, p_date date)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  owner_id uuid := auth.uid();
  new_id uuid;
  snapshot jsonb;
BEGIN
  IF owner_id IS NULL OR p_date IS NULL OR p_tier IS NULL OR p_tier NOT IN ('minimum', 'good', 'max') THEN
    RAISE EXCEPTION 'Invalid workout session';
  END IF;
  PERFORM id FROM public.workout_plans WHERE id = p_plan_id AND user_id = owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout plan not found'; END IF;
  SELECT id INTO new_id FROM public.workout_sessions
    WHERE user_id = owner_id AND workout_plan_id = p_plan_id AND tier = p_tier AND session_date = p_date;
  IF FOUND THEN RETURN new_id; END IF;
  SELECT jsonb_agg(to_jsonb(e) ORDER BY e.order_index, e.id) INTO snapshot
    FROM public.workout_exercises e WHERE e.workout_plan_id = p_plan_id AND e.tier = p_tier;
  IF snapshot IS NULL THEN RAISE EXCEPTION 'This tier has no exercises'; END IF;
  INSERT INTO public.workout_sessions (user_id, workout_plan_id, tier, session_date, plan_snapshot)
    VALUES (owner_id, p_plan_id, p_tier, p_date, snapshot) RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

-- Stable identity: one row per actual set. Repeating a save updates that slot,
-- not a different set or any historical summary. Null weight explicitly undoes a set.
CREATE FUNCTION public.save_workout_session_set(
  p_session_id uuid, p_exercise_id uuid, p_set_type text, p_set_index integer,
  p_weight numeric, p_actual_reps integer
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  owner_id uuid := auth.uid();
  s public.workout_sessions%ROWTYPE;
  exercise jsonb;
  set_count integer;
  has_backoff boolean;
  exercise_name_value text;
  best_weight numeric;
  best_reps integer;
BEGIN
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO s FROM public.workout_sessions WHERE id = p_session_id AND user_id = owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout session not found'; END IF;
  IF s.completed_at IS NOT NULL THEN RAISE EXCEPTION 'Reopen this session before editing'; END IF;
  SELECT item INTO exercise FROM jsonb_array_elements(s.plan_snapshot) AS x(item)
    WHERE item->>'id' = p_exercise_id::text;
  IF NOT FOUND THEN RAISE EXCEPTION 'Exercise not in session'; END IF;
  has_backoff := COALESCE((exercise->>'backoff_sets')::integer, 0) > 0;
  IF p_set_type = 'backoff' AND has_backoff THEN
    set_count := (exercise->>'backoff_sets')::integer;
  ELSIF (p_set_type = 'top' AND has_backoff) OR (p_set_type = 'standard' AND NOT has_backoff) THEN
    set_count := (exercise->>'sets')::integer;
  ELSE
    RAISE EXCEPTION 'Invalid set type';
  END IF;
  IF p_set_index IS NULL OR p_set_index < 1 OR p_set_index > set_count THEN RAISE EXCEPTION 'Invalid set index'; END IF;
  IF p_weight IS NULL THEN
    DELETE FROM public.workout_records WHERE session_id = s.id AND session_exercise_id = p_exercise_id
      AND set_type = p_set_type AND set_index = p_set_index AND user_id = owner_id;
    RETURN;
  END IF;
  IF p_weight < 0 OR p_weight > 9999.99 OR p_weight::text IN ('NaN', 'Infinity', '-Infinity')
      OR (p_actual_reps IS NOT NULL AND (p_actual_reps < 1 OR p_actual_reps > 10000))
      OR (p_actual_reps IS NULL AND p_weight <= 0) THEN
    RAISE EXCEPTION 'Invalid set result';
  END IF;
  exercise_name_value := exercise->>'exercise_name';
  SELECT current_weight, actual_reps INTO best_weight, best_reps FROM public.workout_records
    WHERE user_id = owner_id AND workout_plan_id = s.workout_plan_id AND exercise_name = exercise_name_value
      AND set_type = p_set_type AND date_recorded < s.session_date
    ORDER BY current_weight DESC, COALESCE(actual_reps, 0) DESC LIMIT 1;
  INSERT INTO public.workout_records (
    user_id, workout_plan_id, exercise_name, set_type, date_recorded, current_weight, actual_reps,
    previous_best, previous_best_reps, session_id, session_exercise_id, set_index
  ) VALUES (
    owner_id, s.workout_plan_id, exercise_name_value, p_set_type, s.session_date, p_weight, p_actual_reps,
    best_weight, best_reps, s.id, p_exercise_id, p_set_index
  ) ON CONFLICT ON CONSTRAINT workout_records_session_slot_unique DO UPDATE
    SET current_weight = EXCLUDED.current_weight, actual_reps = EXCLUDED.actual_reps,
      previous_best = EXCLUDED.previous_best, previous_best_reps = EXCLUDED.previous_best_reps;
END;
$$;

CREATE FUNCTION public.set_workout_session_completed(p_session_id uuid, p_completed boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE owner_id uuid := auth.uid();
BEGIN
  IF owner_id IS NULL OR p_completed IS NULL THEN RAISE EXCEPTION 'Invalid session update'; END IF;
  PERFORM id FROM public.workout_sessions WHERE id = p_session_id AND user_id = owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout session not found'; END IF;
  IF p_completed AND NOT EXISTS (SELECT 1 FROM public.workout_records WHERE session_id = p_session_id AND user_id = owner_id) THEN
    RAISE EXCEPTION 'Log at least one set before finishing';
  END IF;
  UPDATE public.workout_sessions SET completed_at = CASE WHEN p_completed THEN COALESCE(completed_at, now()) ELSE NULL END
    WHERE id = p_session_id AND user_id = owner_id;
END;
$$;

REVOKE ALL ON FUNCTION public.start_workout_session(uuid, text, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_workout_session_set(uuid, uuid, text, integer, numeric, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_workout_session_completed(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_workout_session(uuid, text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_workout_session_set(uuid, uuid, text, integer, numeric, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_workout_session_completed(uuid, boolean) TO authenticated;
