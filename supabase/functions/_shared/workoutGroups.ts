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
