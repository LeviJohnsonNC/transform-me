ALTER TABLE public.workout_exercises
  ADD COLUMN IF NOT EXISTS superset_group_id uuid;

COMMENT ON COLUMN public.workout_exercises.superset_group_id IS
  'Nullable group identifier; interpreted within a single workout plan and tier.';