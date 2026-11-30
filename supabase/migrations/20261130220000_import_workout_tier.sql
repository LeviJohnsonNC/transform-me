-- Import only routine prescriptions, never workout_sessions or workout_records.
-- One transaction, scoped by the caller's plan ownership and existing RLS.
CREATE FUNCTION public.import_workout_tier(
  p_plan_id uuid, p_tier text, p_mode text, p_exercises jsonb, p_expected jsonb
) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  item record;
  incoming record;
  group_ids jsonb := '{}'::jsonb;
  group_id uuid;
  existing_id uuid;
  existing_count integer;
  offset_index integer;
  names text[] := ARRAY[]::text[];
  seen_groups text[] := ARRAY[]::text[];
  previous_group text := NULL;
  normalized_name text;
  total integer;
BEGIN
  IF auth.uid() IS NULL OR p_tier IS NULL OR p_tier NOT IN ('minimum', 'good', 'max')
    OR p_mode IS NULL OR p_mode NOT IN ('append', 'replace')
    OR jsonb_typeof(p_exercises) IS DISTINCT FROM 'array'
    OR jsonb_typeof(p_expected) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid workout import';
  END IF;
  total := jsonb_array_length(p_exercises);
  IF total < 1 OR total > 40 THEN RAISE EXCEPTION 'Import 1–40 exercises'; END IF;
  PERFORM id FROM public.workout_plans WHERE id = p_plan_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workout plan not found'; END IF;
  PERFORM id FROM public.workout_exercises WHERE workout_plan_id = p_plan_id AND tier = p_tier FOR UPDATE;
  SELECT count(*), COALESCE(max(order_index), -1) + 1 INTO existing_count, offset_index
    FROM public.workout_exercises WHERE workout_plan_id = p_plan_id AND tier = p_tier;

  -- Reject stale previews rather than unexpectedly removing concurrent edits.
  IF existing_count <> jsonb_array_length(p_expected) OR EXISTS (
    SELECT 1 FROM public.workout_exercises e WHERE e.workout_plan_id = p_plan_id AND e.tier = p_tier
      AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(p_expected) AS expected(id uuid, updated_at timestamptz)
        WHERE expected.id = e.id AND expected.updated_at = e.updated_at)
  ) THEN RAISE EXCEPTION 'Routine changed; review it again before importing'; END IF;

  IF p_mode = 'replace' THEN
    offset_index := 0;
    IF EXISTS (SELECT 1 FROM public.workout_exercises WHERE workout_plan_id = p_plan_id AND tier = p_tier
      GROUP BY lower(btrim(exercise_name)) HAVING count(*) > 1) THEN
      RAISE EXCEPTION 'Resolve duplicate exercise names in the existing routine before replacing';
    END IF;
  END IF;

  -- The client validates units and text; enforce structural/range constraints
  -- here too so a malformed payload cannot partially mutate the routine.
  FOR item IN SELECT value, ordinality FROM jsonb_array_elements(p_exercises) WITH ORDINALITY LOOP
    SELECT * INTO incoming FROM jsonb_to_record(item.value) AS x(
      exercise_name text, sets integer, reps integer, reps_high integer, rep_type text,
      backoff_sets integer, backoff_reps integer, backoff_reps_high integer,
      target_weight numeric, backoff_target_weight numeric, rest_seconds integer, notes text, superset_key text
    );
    normalized_name := lower(btrim(incoming.exercise_name));
    IF normalized_name IS NULL OR normalized_name = '' OR length(incoming.exercise_name) > 120
      OR normalized_name = ANY(names)
      OR incoming.sets IS NULL OR incoming.sets NOT BETWEEN 1 AND 10
      OR incoming.reps IS NULL OR incoming.reps NOT BETWEEN 1 AND 100
      OR incoming.rep_type IS NULL OR incoming.rep_type NOT IN ('fixed', 'amrap')
      OR (incoming.reps_high IS NOT NULL AND (incoming.rep_type = 'amrap' OR incoming.reps_high NOT BETWEEN incoming.reps AND 100))
      OR (incoming.backoff_sets IS NULL AND (incoming.backoff_reps IS NOT NULL OR incoming.backoff_reps_high IS NOT NULL OR incoming.backoff_target_weight IS NOT NULL))
      OR (incoming.backoff_sets IS NOT NULL AND (incoming.rep_type = 'amrap' OR incoming.backoff_sets NOT BETWEEN 1 AND 10 OR incoming.backoff_reps IS NULL OR incoming.backoff_reps NOT BETWEEN 1 AND 100))
      OR (incoming.backoff_reps_high IS NOT NULL AND incoming.backoff_reps_high NOT BETWEEN incoming.backoff_reps AND 100)
      OR (incoming.target_weight IS NOT NULL AND (incoming.target_weight NOT BETWEEN 0 AND 9999.99 OR incoming.target_weight <> round(incoming.target_weight, 2)))
      OR (incoming.backoff_target_weight IS NOT NULL AND (incoming.backoff_target_weight NOT BETWEEN 0 AND 9999.99 OR incoming.backoff_target_weight <> round(incoming.backoff_target_weight, 2)))
      OR (incoming.rest_seconds IS NOT NULL AND incoming.rest_seconds NOT BETWEEN 0 AND 3600)
      OR length(incoming.notes) > 2000
      OR (incoming.superset_key IS NOT NULL AND incoming.superset_key !~ '^[A-Z][A-Z0-9_-]{0,11}$')
      THEN RAISE EXCEPTION 'Invalid or duplicate exercise at position %', item.ordinality;
    END IF;
    names := array_append(names, normalized_name);
    group_id := NULL;
    IF incoming.superset_key IS NOT NULL THEN
      IF incoming.superset_key IS DISTINCT FROM previous_group AND incoming.superset_key = ANY(seen_groups) THEN
        RAISE EXCEPTION 'Superset partners must be consecutive';
      END IF;
      IF NOT (group_ids ? incoming.superset_key) THEN
        IF (SELECT count(*) FROM jsonb_array_elements(p_exercises) AS p(value)
            WHERE p.value->>'superset_key' = incoming.superset_key) < 2 THEN
          RAISE EXCEPTION 'Superset needs at least two exercises';
        END IF;
        group_ids := group_ids || jsonb_build_object(incoming.superset_key, gen_random_uuid());
        seen_groups := array_append(seen_groups, incoming.superset_key);
      END IF;
      group_id := (group_ids->>incoming.superset_key)::uuid;
    END IF;
    previous_group := incoming.superset_key;

    SELECT id INTO existing_id FROM public.workout_exercises WHERE workout_plan_id = p_plan_id AND tier = p_tier
      AND lower(btrim(exercise_name)) = normalized_name LIMIT 1;
    IF existing_id IS NOT NULL AND p_mode = 'append' THEN RAISE EXCEPTION 'Exercise already exists: %', incoming.exercise_name; END IF;
    IF existing_id IS NULL THEN
      INSERT INTO public.workout_exercises (
        workout_plan_id, tier, exercise_name, order_index, sets, reps, reps_high, rep_type,
        backoff_sets, backoff_reps, backoff_reps_high, target_weight, backoff_target_weight, rest_seconds, notes, superset_group_id
      ) VALUES (
        p_plan_id, p_tier, btrim(incoming.exercise_name), offset_index + item.ordinality::integer - 1,
        incoming.sets, incoming.reps, incoming.reps_high, incoming.rep_type,
        incoming.backoff_sets, incoming.backoff_reps, incoming.backoff_reps_high, incoming.target_weight,
        incoming.backoff_target_weight, incoming.rest_seconds, incoming.notes, group_id
      );
    ELSE
      -- Keep the existing row ID AND name, preserving history identity.
      UPDATE public.workout_exercises SET
        order_index = offset_index + item.ordinality::integer - 1,
        sets = incoming.sets, reps = incoming.reps, reps_high = incoming.reps_high, rep_type = incoming.rep_type,
        backoff_sets = incoming.backoff_sets, backoff_reps = incoming.backoff_reps, backoff_reps_high = incoming.backoff_reps_high,
        target_weight = incoming.target_weight, backoff_target_weight = incoming.backoff_target_weight,
        rest_seconds = incoming.rest_seconds, notes = incoming.notes, superset_group_id = group_id
      WHERE id = existing_id AND workout_plan_id = p_plan_id AND tier = p_tier;
    END IF;
  END LOOP;
  IF p_mode = 'replace' THEN
    DELETE FROM public.workout_exercises WHERE workout_plan_id = p_plan_id AND tier = p_tier
      AND NOT (lower(btrim(exercise_name)) = ANY(names));
  END IF;
  RETURN total;
END;
$$;
REVOKE ALL ON FUNCTION public.import_workout_tier(uuid, text, text, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_workout_tier(uuid, text, text, jsonb, jsonb) TO authenticated;
