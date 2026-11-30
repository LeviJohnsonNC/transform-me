import { describe, expect, it } from 'vitest';
import { formatRoutineLoads, formatRest, validateRoutineTargets } from './routineTargets';
import { groupWorkoutExercises, moveWorkoutItem, groupRestSeconds } from './workoutGroups';

describe('routine targets', () => {
  it('distinguishes top, back-off and dumbbell loads from rep-only exercises', () => {
    expect(formatRoutineLoads('Bench Press', { target_weight: 170, backoff_target_weight: 145, backoff_sets: 3 })).toBe('Top: 170 lbs · Back-off: 145 lbs');
    expect(formatRoutineLoads('Incline Dumbbell Bench', { target_weight: 60 })).toBe('Target: 60 lbs each');
    expect(formatRoutineLoads('Dips', { target_weight: 20 })).toBeNull();
    expect(formatRoutineLoads('Bench Press', {})).toBeNull();
  });
  it('validates weights and rest without treating zero as missing', () => {
    expect(validateRoutineTargets('Bench Press', { target_weight: 0, rest_seconds: 0 })).toBeNull();
    expect(validateRoutineTargets('Bench Press', { target_weight: -1 })).not.toBeNull();
    expect(validateRoutineTargets('Dips', { target_weight: 20 })).not.toBeNull();
    expect(validateRoutineTargets('Bench Press', { rest_seconds: 2.5 })).not.toBeNull();
    expect(formatRest(90)).toBe('1m 30s');
    expect(formatRest(0)).toBe('No rest');
  });
  it('moves complete groups or members, and resolves a round rest', () => {
    const groups = groupWorkoutExercises([
      { id: 'a', superset_group_id: 'g' }, { id: 'b', superset_group_id: 'g' }, { id: 'c' },
    ]);
    const moved = moveWorkoutItem(groups, 0, 1);
    expect(moved.flatMap(g => g.exercises.map(e => e.id))).toEqual(['c', 'a', 'b']);
    expect(moveWorkoutItem(moved[1].exercises, 1, 0).map(e => e.id)).toEqual(['b', 'a']);
    expect(groups[0].exercises.map(e => e.id)).toEqual(['a', 'b']);
    expect(groupRestSeconds([{}, { rest_seconds: null }])).toBeNull();
    expect(groupRestSeconds([{ rest_seconds: 0 }])).toBe(0);
    expect(groupRestSeconds([{ rest_seconds: 90 }, { rest_seconds: 120 }])).toBe(120);
  });
});
