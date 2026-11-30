// Input is one day/tier, already ordered by order_index. A superset occupies
// the position of its first member, and members retain their relative order.
// A leftover single member (e.g. after deleting its partner) is standalone.
export interface WorkoutGroup<T> {
  id: string | null;
  exercises: T[];
}

export function groupWorkoutExercises<T extends { superset_group_id?: string | null }>(
  exercises: readonly T[],
): WorkoutGroup<T>[] {
  const groups: WorkoutGroup<T>[] = [];
  const byId = new Map<string, WorkoutGroup<T>>();
  for (const exercise of exercises) {
    const id = exercise.superset_group_id;
    if (!id) {
      groups.push({ id: null, exercises: [exercise] });
      continue;
    }
    const existing = byId.get(id);
    if (existing) {
      existing.exercises.push(exercise);
    } else {
      const group = { id, exercises: [exercise] };
      byId.set(id, group);
      groups.push(group);
    }
  }
  return groups.map((group) => group.exercises.length === 1 ? { ...group, id: null } : group);
}

export function moveWorkoutItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length) return [...items];
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** No rest is prescribed between members. Use the longest configured member rest after the round. */
export function groupRestSeconds(exercises: readonly { rest_seconds?: number | null }[]): number | null {
  const specified = exercises.flatMap(e => e.rest_seconds == null ? [] : [e.rest_seconds]);
  return specified.length ? Math.max(...specified) : null;
}
