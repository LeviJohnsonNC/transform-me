import { describe, expect, it } from 'vitest';
import { plannedSets, sessionBlocks, sessionStats, priorResult, setTargetLabel, type SessionExercisePlan, type SessionResult } from './workoutSession';

const exercise = (patch: Partial<SessionExercisePlan> = {}): SessionExercisePlan => ({
  id: 'bench', exercise_name: 'Bench Press', order_index: 0, sets: 1, reps: 5, rep_type: 'fixed',
  backoff_sets: 3, backoff_reps: 9, backoff_reps_high: 11, target_weight: 170, backoff_target_weight: 145, ...patch,
});
const result = (patch: Partial<SessionResult> = {}): SessionResult => ({
  session_exercise_id: 'bench', exercise_name: 'Bench Press', set_type: 'backoff', set_index: 1,
  current_weight: 145, actual_reps: 11, previous_best: null, previous_best_reps: null, ...patch,
});

describe('planned workout sessions', () => {
  it('expands a top set and three backoffs into four stable independent slots', () => {
    const slots = plannedSets(exercise());
    expect(slots.map(s => [s.key, s.targetWeight, setTargetLabel(s)])).toEqual([
      ['bench:top:1', 170, '5 reps'], ['bench:backoff:1', 145, '9–11 reps'],
      ['bench:backoff:2', 145, '9–11 reps'], ['bench:backoff:3', 145, '9–11 reps'],
    ]);
    expect(sessionStats(slots, [result(), result({ set_index: 2, actual_reps: 10 }), result({ set_index: 3, actual_reps: 9 })]))
      .toEqual({ completed: 3, total: 4, loadReps: 4350 });
  });
  it('alternates unequal superset members, preserving the unmatched last set', () => {
    const blocks = sessionBlocks([
      exercise({ superset_group_id: 'g', rest_seconds: 90 }),
      exercise({ id: 'curl', exercise_name: 'Hammer Curl', order_index: 1, superset_group_id: 'g',
        sets: 3, backoff_sets: null, rest_seconds: 120 }),
    ]);
    expect(blocks[0].sequence.map(s => s.key)).toEqual(['bench:top:1', 'curl:standard:1', 'bench:backoff:1',
      'curl:standard:2', 'bench:backoff:2', 'curl:standard:3', 'bench:backoff:3']);
    expect(blocks[0].restSeconds).toBe(120);
  });
  it('never expands legacy summaries or matches them to actual slots', () => {
    const slots = plannedSets(exercise());
    const legacy = result({ session_exercise_id: null, set_index: null });
    expect(sessionStats(slots, [legacy]).completed).toBe(0);
    expect(priorResult(slots[1], [legacy])).toBeUndefined();
    expect(priorResult(slots[1], [result({ session_exercise_id: 'old-bench' })])?.actual_reps).toBe(11);
  });
  it('counts bodyweight and timed sets without inventing loaded volume', () => {
    const dips = plannedSets(exercise({ id: 'dips', exercise_name: 'Dips', sets: 2, backoff_sets: null, reps: 6 }));
    const plank = plannedSets(exercise({ id: 'plank', exercise_name: 'Plank', sets: 1, backoff_sets: null, reps: 60 }));
    expect(dips[0].unit).toBe('reps');
    expect(setTargetLabel(plank[0])).toBe('60 sec');
    expect(sessionStats([...dips, ...plank], [result({ session_exercise_id: 'dips', exercise_name: 'Dips', set_type: 'standard', current_weight: 6, actual_reps: null }),
      result({ session_exercise_id: 'plank', exercise_name: 'Plank', set_type: 'standard', current_weight: 60, actual_reps: null })])).toEqual({ completed: 2, total: 3, loadReps: 0 });
  });
});
