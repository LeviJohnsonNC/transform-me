DELETE FROM public.habit_entries a
USING public.habit_entries b
WHERE a.habit_id = b.habit_id
  AND a.date = b.date
  AND a.user_id IS NOT DISTINCT FROM b.user_id
  AND (
    (b.completed, b.updated_at, b.id) > (a.completed, a.updated_at, a.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS habit_entries_user_habit_date_key
  ON public.habit_entries (user_id, habit_id, date);

CREATE UNIQUE INDEX IF NOT EXISTS habit_entries_orphan_habit_date_key
  ON public.habit_entries (habit_id, date)
  WHERE user_id IS NULL;