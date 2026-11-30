import { describe, expect, it } from 'vitest';
import { reviewProgression, validProgressionWeight, suggestedIncrement } from './workoutProgression';
import { plannedSets, type SessionExercisePlan, type SessionResult } from './workoutSession';

const exercise = (overrides: Partial<SessionExercisePlan> = {}): SessionExercisePlan => ({
  id: 'bench', exercise_name: 'Bench Press', order_index: 0, sets: 1, reps: 5, rep_type: 'fixed',
  target_weight: 170, backoff_sets: 3, backoff_reps: 9, backoff_reps_high: 11, backoff_target_weight: 145, ...overrides,
});
function evidence(e: SessionExercisePlan, reps: number[], weights?: number[]) {
  const results: SessionResult[] = plannedSets(e).slice(0, reps.length).map((slot, i) => ({
    session_exercise_id: e.id, exercise_name: e.exercise_name, set_type: slot.setType, set_index: slot.setIndex,
    current_weight: weights?.[i] ?? slot.targetWeight ?? 60, actual_reps: reps[i], previous_best: null, previous_best_reps: null,
  }));
  return { plan: [e], results };
}
describe('conservative progression coaching', () => {
  it('reviews top and back-off phases independently and does not increase a fixed target just for hitting it', () => {
    const e = exercise();
    const reviews = reviewProgression(evidence(e, [5, 11, 11, 11]), [e]);
    expect(reviews.map(r => [r.setType, r.kind, r.suggestedWeight])).toEqual([['top', 'hold', null], ['backoff', 'increase', 150]]);
    expect(validProgressionWeight(reviews[1], 150)).toBe(true);
    expect(validProgressionWeight(reviews[1], 170)).toBe(false);
    expect(validProgressionWeight(reviews[1], 145)).toBe(false);
  });
  it('holds when range is not topped, or after a single poor session', () => {
    const e = exercise();
    expect(reviewProgression(evidence(e, [5, 11, 10, 9]), [e])[1].kind).toBe('hold');
    expect(reviewProgression(evidence(e, [5, 8, 8, 9]), [e])[1].kind).toBe('hold');
  });
  it('suggests reduction only after repeated misses at the same prescription', () => {
    const e = exercise();
    const latest = evidence(e, [5, 8, 8, 9]);
    expect(reviewProgression(latest, [e], evidence(e, [5, 8, 9, 8]))[1]).toMatchObject({ kind: 'reduce', suggestedWeight: 140 });
    expect(reviewProgression(latest, [e], evidence(exercise({ backoff_target_weight: 150 }), [5, 8, 8, 8]))[1].kind).toBe('hold');
  });
  it('requires two comparable sessions with surplus reps for fixed targets', () => {
    const e = exercise();
    const latest = evidence(e, [7, 9, 9, 9]);
    expect(reviewProgression(latest, [e])[0].kind).toBe('hold');
    expect(reviewProgression(latest, [e], evidence(e, [7, 9, 9, 9]))[0]).toMatchObject({ kind: 'increase', suggestedWeight: 175 });
  });
  it('does not infer completed or comparable results from partial, mixed, different-load or legacy sets', () => {
    const e = exercise();
    expect(reviewProgression(evidence(e, [5, 11, 11]), [e]).map(r => r.setType)).toEqual(['top']);
    expect(reviewProgression(evidence(e, [5, 11, 11, 11], [170, 145, 150, 145]), [e]).map(r => r.setType)).toEqual(['top']);
    expect(reviewProgression(evidence(e, [5, 11, 11, 11], [170, 150, 150, 150]), [e]).map(r => r.setType)).toEqual(['top']);
    const latest = evidence(e, [5, 11, 11, 11]);
    expect(reviewProgression({ ...latest, results: latest.results.map(r => ({ ...r, session_exercise_id: null, set_index: null })) }, [e])).toEqual([]);
  });
  it('ignores stale prescriptions and permits an independent back-off change after updating top weight', () => {
    const e = exercise();
    const latest = evidence(e, [5, 11, 11, 11]);
    expect(reviewProgression(latest, [exercise({ reps: 6 })])).toEqual([]);
    expect(reviewProgression(latest, [exercise({ rest_seconds: 180 })])).toEqual([]);
    expect(reviewProgression(latest, [exercise({ target_weight: 175 })]).map(r => r.setType)).toEqual(['backoff']);
    expect(reviewProgression(latest, [exercise({ backoff_target_weight: 150 })]).map(r => r.setType)).toEqual(['top']);
  });
  it('offers a baseline without a load, skips bodyweight, AMRAP and assisted/negative work', () => {
    const e = exercise({ exercise_name: 'Incline Dumbbell Bench', sets: 3, reps: 8, reps_high: 10, target_weight: null, backoff_sets: null });
    const [review] = reviewProgression(evidence(e, [8, 9, 8]), [e]);
    expect(review).toMatchObject({ kind: 'baseline', suggestedWeight: 60 });
    expect(validProgressionWeight(review, 65)).toBe(false);
    for (const variant of [exercise({ exercise_name: 'Dips' }), exercise({ exercise_name: 'Plank' }),
      exercise({ notes: 'Slow negatives' }), exercise({ exercise_name: 'Assisted Bench Press' }),
      exercise({ rep_type: 'amrap', backoff_sets: null }), exercise({ target_weight: 0, backoff_sets: null })]) {
      expect(reviewProgression(evidence(variant, [12, 12, 12, 12]), [variant])).toEqual([]);
    }
    expect(suggestedIncrement(15)).toBe(0.5);
  });
});

describe('effort-aware progression', () => {
  const withRir = (e: SessionExercisePlan, reps: number[], rir: Array<number | null>) => {
    const session = evidence(e, reps);
    return { ...session, results: session.results.map((r, i) => ({ ...r, rir: rir[i] ?? null })) };
  };
  it('holds a topped-out range when any recorded set was near failure', () => {
    const e = exercise();
    const review = reviewProgression(withRir(e, [5, 11, 11, 11], [2, null, 1, 2]), [e])[1];
    expect(review).toMatchObject({ kind: 'hold', rir: [null, 1, 2] });
    expect(reviewProgression(withRir(e, [5, 11, 11, 11], [2, null, null, 2]), [e])[1].kind).toBe('increase');
  });
  it('uses two comfortable fixed-rep sessions without asking the lifter to exceed their reps', () => {
    const e = exercise();
    const comfortable = withRir(e, [5, 9, 9, 9], [2, null, null, null]);
    expect(reviewProgression(comfortable, [e])[0].kind).toBe('hold');
    expect(reviewProgression(comfortable, [e], comfortable)[0].kind).toBe('increase');
    const nearLimit = withRir(e, [5, 9, 9, 9], [0, null, null, null]);
    expect(reviewProgression(comfortable, [e], nearLimit)[0].kind).toBe('hold');
  });
  it('does not infer low strength from sets voluntarily stopped with reserve', () => {
    const e = exercise();
    const miss = withRir(e, [5, 8, 8, 9], [2, 3, null, null]);
    expect(reviewProgression(miss, [e], miss)[1].kind).toBe('hold');
  });
  it('uses configured increments and avoids excessive equipment jumps', () => {
    const e = exercise();
    const latest = evidence(e, [5, 11, 11, 11]);
    expect(reviewProgression(latest, [{ ...e, progression_increment: 2.5 }])[1]).toMatchObject({ kind: 'increase', suggestedWeight: 147.5 });
    expect(reviewProgression(latest, [{ ...e, progression_increment: 20 }])[1]).toMatchObject({ kind: 'hold', suggestedWeight: null });
  });
});
