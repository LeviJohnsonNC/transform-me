import { describe, expect, it } from 'vitest';
import { groupWorkoutExercises } from './workoutGroups';

describe('groupWorkoutExercises', () => {
  it('keeps the first occurrence position and relative member order', () => {
    const groups = groupWorkoutExercises([
      { name: 'Bench', superset_group_id: null },
      { name: 'Raise', superset_group_id: 'a' },
      { name: 'Dips', superset_group_id: null },
      { name: 'Curl', superset_group_id: 'a' },
      { name: 'Extension', superset_group_id: 'b' },
      { name: 'Hammer curl', superset_group_id: 'b' },
    ]);
    expect(groups.map(g => [g.id, g.exercises.map(e => e.name)])).toEqual([
      [null, ['Bench']], ['a', ['Raise', 'Curl']], [null, ['Dips']], ['b', ['Extension', 'Hammer curl']],
    ]);
  });

  it('does not treat a missing or orphaned link as a superset', () => {
    const exercises = [{ name: 'Bench' }, { name: 'Curl', superset_group_id: 'orphan' }];
    expect(groupWorkoutExercises(exercises)).toEqual(exercises.map(e => ({ id: null, exercises: [e] })));
    expect(groupWorkoutExercises([])).toEqual([]);
  });
});
