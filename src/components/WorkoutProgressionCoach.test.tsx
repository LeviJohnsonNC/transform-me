// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import type { WorkoutSession } from '@/hooks/useWorkoutSessions';
import type { SessionExercisePlan, SessionResult } from '../../supabase/functions/_shared/workoutSession';

const state = vi.hoisted(() => ({ actuals: [] as SessionResult[], apply: vi.fn() }));
vi.mock('@/hooks/useWorkoutSessions', () => ({
  useSessionResults: (id?: string) => ({ data: id === 's1' ? state.actuals : [] }),
}));
vi.mock('@/hooks/useWorkoutProgression', () => ({
  useApplyProgression: () => ({ isPending: false, mutateAsync: state.apply }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { WorkoutProgressionCoach } from './WorkoutProgressionCoach';

const exercise: SessionExercisePlan = {
  id: 'bench', exercise_name: 'Bench Press', order_index: 0,
  sets: 3, reps: 8, reps_high: 10, rep_type: 'fixed', target_weight: 145,
};
const source: WorkoutSession = {
  id: 's1', session_date: '2026-11-30', tier: 'good', completed_at: '2026-11-30T19:00:00Z',
  plan_snapshot: [exercise],
};
const show = (current: SessionExercisePlan[] = [exercise]) =>
  render(<WorkoutProgressionCoach planId="p1" tier="good" source={source} current={current} />);

describe('progression review approval', () => {
  beforeEach(() => {
    state.apply.mockReset().mockResolvedValue(undefined);
    state.actuals = [1, 2, 3].map(set_index => ({
      session_exercise_id: exercise.id, exercise_name: exercise.exercise_name, set_type: 'standard',
      set_index, current_weight: 145, actual_reps: 10, previous_best: null, previous_best_reps: null,
    }));
  });
  afterEach(cleanup);

  it('requires explicit confirmation before changing a future target', async () => {
    show();
    expect(screen.getByText(/Ready to increase/)).toBeTruthy();
    expect((screen.getByLabelText('Next target for Bench Press Working sets') as HTMLInputElement).value).toBe('150');
    expect(state.apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Review change' }));
    expect(state.apply).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Apply target' }));
    await waitFor(() => expect(state.apply).toHaveBeenCalledTimes(1));
    expect(state.apply).toHaveBeenCalledWith(expect.objectContaining({ sourceId: 's1', weight: 150 }));
  });
  it('blocks an excessive increase and supports declining the suggestion', () => {
    show();
    fireEvent.change(screen.getByLabelText('Next target for Bench Press Working sets'), { target: { value: '175' } });
    expect((screen.getByRole('button', { name: 'Review change' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('button', { name: 'Review change' })).toBeNull();
    expect(state.apply).not.toHaveBeenCalled();
  });
  it('does not offer a change after the prescribed load has already changed', () => {
    show([{ ...exercise, target_weight: 150 }]);
    expect(screen.getByText(/No comparable targets to review/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Review change' })).toBeNull();
  });
});
