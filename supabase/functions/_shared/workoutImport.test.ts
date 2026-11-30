import { describe, expect, it } from 'vitest';
import { parseWorkout, importDiff, formatWorkoutForPaste, WORKOUT_EXAMPLE } from './workoutImport';

describe('paste workout parser', () => {
  it('reads the complete chest workout, including all 21 sets and two supersets', () => {
    const result = parseWorkout(WORKOUT_EXAMPLE);
    expect(result.issues).toEqual([]);
    expect(result.exercises).toHaveLength(7);
    expect(result.exercises.reduce((n, e) => n + e.sets + (e.backoff_sets ?? 0), 0)).toBe(21);
    expect(result.exercises[0]).toMatchObject({
      exercise_name: 'Bench Press', sets: 1, reps: 5, target_weight: 170,
      backoff_sets: 3, backoff_reps: 9, backoff_reps_high: 11, backoff_target_weight: 145, rest_seconds: 180,
    });
    expect(result.exercises[2]).toMatchObject({ exercise_name: 'Assisted Dips', target_weight: null, notes: 'Light band assistance' });
    expect(result.exercises.map(e => e.superset_key)).toEqual([null, null, null, 'A', 'A', 'B', 'B']);
  });

  it('accepts common notation, Markdown bullets, and existing exercise aliases', () => {
    const result = parseWorkout([
      '- **Bench:** 1 × 5 @ 170 lb; back-off: 3 sets × 9–11 @ 145; rest 3m',
      '2. Incline DB Press - 3 sets of 8 @ 60 lbs each; rest 2m 30s',
      'A1. Barbell Curls: 3x8–10 @ 85; rest 90',
      'A2. Hammer Curls: 3x12 @ 30 lbs each; notes: controlled; no swing',
    ].join('\n'), [], ['Incline Dumbbell Press']);
    expect(result.issues).toEqual([]);
    expect(result.exercises.map(e => e.exercise_name)).toEqual(['Bench Press', 'Incline Dumbbell Press', 'Barbell Curl', 'Hammer Curl']);
    expect(result.exercises[1].rest_seconds).toBe(150);
    expect(result.exercises[3].notes).toBe('controlled; no swing');
    expect(result.exercises.slice(2).map(e => e.superset_key)).toEqual(['A', 'A']);
  });

  it('supports counted, timed, AMRAP and bodyweight exercises without inventing weight', () => {
    const result = parseWorkout('Dips: 3x5; notes: slow negatives\nPlank: 3x60 sec; rest 0s\nPush-Ups: 2xAMRAP @ BW\nCalf Raises: 3x15 @ BW');
    expect(result.issues).toEqual([]);
    expect(result.exercises[0]).toMatchObject({ target_weight: null, reps: 5 });
    expect(result.exercises[1]).toMatchObject({ target_weight: null, reps: 60, rest_seconds: 0 });
    expect(result.exercises[2]).toMatchObject({ rep_type: 'amrap', target_weight: null });
    expect(result.exercises[3].target_weight).toBe(0);
  });

  it('reports all invalid lines without treating partial success as importable', () => {
    const result = parseWorkout([
      'Bench Press: 1x5 @ 170 lbs',
      'Bench: 3x10 @ 145 lbs',
      'Incline DB: 3x10 @ 27 kg',
      'Dips: 3x5 @ 30 lbs',
      'Plank: 3x10 reps',
      'Lateral Raise: 3x20-12 @ 15 lbs',
      'Hammer Curl: 3x12 @ 30 lbs total',
      'Skull Crushers: 3x10 @ 60 lbs; rest 60-90s',
      'An unknown explanation',
    ].join('\n'));
    expect(result.exercises).toHaveLength(1);
    expect(result.issues.map(i => i.line)).toEqual([2,3,4,5,6,7,8,9]);
  });

  it('rejects incomplete and disjoint supersets, AMRAP backoffs and empty text', () => {
    expect(parseWorkout('[A] Bench: 1x5\nHammer Curl: 3x10').issues).toHaveLength(1);
    expect(parseWorkout('[A] Bench: 1x5\nHammer Curl: 3x10\n[A] Barbell Curl: 3x10').issues).toHaveLength(1);
    expect(parseWorkout('Bench: 2xAMRAP; backoff 2x8').issues).toHaveLength(1);
    expect(parseWorkout(' ').issues).toHaveLength(1);
  });

  it('shows append conflicts and replacement changes without mutating existing rows', () => {
    const incoming = parseWorkout('Bench: 1x5 @ 170\nHammer Curl: 3x10 @ 30').exercises;
    const existing = [
      { id: 'b', exercise_name: 'Bench Press', updated_at: '2026-11-30T00:00:00Z' },
      { id: 'p', exercise_name: 'Push-Ups', updated_at: '2026-11-30T00:00:00Z' },
    ];
    expect(importDiff(incoming, existing, 'append')).toEqual({
      added: ['Hammer Curl'], updated: [], removed: [], conflicts: ['Bench Press'], duplicateExisting: false,
    });
    expect(importDiff(incoming, existing, 'replace')).toEqual({
      added: ['Hammer Curl'], updated: ['Bench Press'], removed: ['Push-Ups'], conflicts: [], duplicateExisting: false,
    });
    expect(importDiff(incoming, [...existing, { ...existing[0], id: 'b2' }], 'replace').duplicateExisting).toBe(true);
  });

  it('round-trips the current routine text including grouping and optional fields', () => {
    const { exercises } = parseWorkout(WORKOUT_EXAMPLE);
    const exported = formatWorkoutForPaste(exercises.map(e => ({ ...e, superset_group_id: e.superset_key })));
    const parsed = parseWorkout(exported);
    expect(parsed.issues).toEqual([]);
    expect(parsed.exercises.map(e => ({ ...e, superset_key: null }))).toEqual(exercises.map(e => ({ ...e, superset_key: null })));
    expect(parsed.exercises.map(e => e.superset_key)).toEqual([null,null,null,'G1','G1','G2','G2']);
  });
});
