// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, fireEvent, screen, cleanup, waitFor } from '@testing-library/react';
import { todayKey } from '@/lib/dates';
import type { SessionResult, PlannedSet } from '../../supabase/functions/_shared/workoutSession';

const state = vi.hoisted(() => ({ rows: [] as SessionResult[], calls: [] as { slot: PlannedSet; weight: number | null; reps: number | null; rir?: number | null }[] }));
vi.mock('@/hooks/useUserStats', () => ({ useUserStats: () => ({ data: undefined }) }));
vi.mock('@/hooks/useWorkoutRecords', () => ({ useLiftHistory: () => ({ data: [] }) }));
vi.mock('@/components/RecordCard', () => ({ CardRating: () => null }));
vi.mock('@/hooks/useWorkoutPlans', () => ({ useWorkoutExercises: () => ({ data: [] }) }));
vi.mock('@/hooks/useWorkoutSessions', () => {
  const plan = [{ id: 'bench', exercise_name: 'Bench Press', sets: 1, reps: 5, rep_type: 'fixed', order_index: 0,
    backoff_sets: 3, backoff_reps: 9, backoff_reps_high: 11, target_weight: 170, backoff_target_weight: 145, rest_seconds: 180 }];
  return {
    useWorkoutSessions: () => ({ data: [{ id: 's1', session_date: todayKey(), tier: 'good', completed_at: null, plan_snapshot: plan }] }),
    useSessionResults: (id: string | undefined) => ({ data: id ? [...state.rows] : [] }),
    useStartWorkoutSession: () => ({ isPending: false }),
    useCompleteWorkoutSession: () => ({ isPending: false, mutateAsync: vi.fn() }),
    useSaveWorkoutSet: () => ({
      isPending: false,
      mutateAsync: async (input: { slot: PlannedSet; weight: number; reps: number; rir?: number | null }) => {
        state.calls.push(input);
        const { slot, weight, reps, rir } = input;
        state.rows = state.rows.filter(r => !(r.session_exercise_id === slot.exerciseId && r.set_type === slot.setType && r.set_index === slot.setIndex));
        if (weight != null) state.rows.push({
          session_exercise_id: slot.exerciseId, exercise_name: slot.exerciseName, set_type: slot.setType, set_index: slot.setIndex,
          current_weight: weight, actual_reps: reps, previous_best: null, previous_best_reps: null, rir: rir ?? null,
        });
      },
    }),
  };
});
import { WorkoutSessionTracker } from './WorkoutSessionTracker';

describe('session set logging', () => {
  beforeEach(() => { state.rows = []; state.calls = []; localStorage.clear(); });
  afterEach(cleanup);

  it('guides the next unsaved slot and starts a timer after a successful set', async () => {
    const view = render(<WorkoutSessionTracker planId="p1" tier="good" />);
    expect(screen.getByLabelText('Bench Press Top 1 actual reps')).toBeTruthy();
    expect(screen.queryByLabelText('Bench Press Back-off 1 actual reps')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Two more reps' }));
    fireEvent.click(screen.getByRole('button', { name: 'Log Bench Press Top 1' }));
    await waitFor(() => expect(screen.getByText('REST TIMER')).toBeTruthy());
    expect(state.calls[0].rir).toBe(2);
    view.rerender(<WorkoutSessionTracker planId="p1" tier="good" />);
    expect(screen.getByLabelText('Bench Press Back-off 1 actual reps')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Two more reps' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByLabelText('Bench Press Top 1 actual reps')).toBeNull();
    expect(screen.getByRole('timer').textContent).toMatch(/^([23]):[0-5][0-9]$/);
    fireEvent.click(screen.getByRole('button', { name: 'Skip rest' }));
    expect(screen.queryByRole('timer')).toBeNull();
  });

  it('logs separate backoff slots and restores actual values on remount', async () => {
    const view = render(<WorkoutSessionTracker planId="p1" tier="good" />);
    expect(screen.getByText('0/4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All sets' }));
    const first = screen.getByLabelText('Bench Press Back-off 1 actual reps');
    fireEvent.change(first, { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log Bench Press Back-off 1' }));
    await waitFor(() => expect(state.calls).toHaveLength(1));
    expect(state.calls[0]).toMatchObject({ slot: { setType: 'backoff', setIndex: 1 }, weight: 145, reps: 11, rir: null });
    const second = screen.getByLabelText('Bench Press Back-off 2 actual reps');
    fireEvent.change(second, { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log Bench Press Back-off 2' }));
    await waitFor(() => expect(state.calls).toHaveLength(2));
    expect(state.calls[1]).toMatchObject({ slot: { setType: 'backoff', setIndex: 2 }, weight: 145, reps: 10 });
    view.unmount();
    render(<WorkoutSessionTracker planId="p1" tier="good" />);
    expect(screen.getByText('2/4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All sets' }));
    expect((screen.getByLabelText('Bench Press Back-off 1 actual reps') as HTMLInputElement).value).toBe('11');
    expect((screen.getByLabelText('Bench Press Back-off 2 actual reps') as HTMLInputElement).value).toBe('10');
  });
});
