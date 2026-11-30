// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { render, fireEvent, screen, cleanup, waitFor } from '@testing-library/react';
import type { WorkoutExercise } from '@/hooks/useWorkoutPlans';

const state = vi.hoisted(() => ({ mutate: vi.fn(), close: vi.fn() }));
vi.mock('@/hooks/useWorkoutPlans', () => ({
  useImportWorkout: () => ({ isPending: false, mutateAsync: state.mutate }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
import { PasteWorkout } from './PasteWorkout';

const existing: WorkoutExercise[] = [{
  id: 'bench', exercise_name: 'Bench Press', workout_plan_id: 'p1', tier: 'good', order_index: 0,
  sets: 1, reps: 5, rep_type: 'fixed', reps_high: null, notes: null,
  backoff_sets: null, backoff_reps: null, backoff_reps_high: null, target_weight: 165,
  created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-30T00:00:00Z',
}];
const show = () => render(<PasteWorkout planId="p1" dayName="Chest + Arms" tier="good" existing={existing} catalog={['Bench Press', 'Hammer Curl']} onClose={state.close}/>);
const paste = (value: string) => {
  fireEvent.change(screen.getByLabelText('Workout text'), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Review workout' }));
};

describe('paste workout review', () => {
  beforeEach(() => { state.mutate.mockReset().mockResolvedValue(2); state.close.mockReset(); });
  afterEach(cleanup);
  it('does not write on paste or preview, defaults to append, and requires confirmation to replace', async () => {
    show();
    paste('Bench: 1x5 @ 170 lbs; backoff 3x9-11 @ 145 lbs\nHammer Curl: 3x12 @ 30 lbs each');
    expect(state.mutate).not.toHaveBeenCalled();
    expect(screen.getByText(/Already in this tier/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Import workout' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /Replace this tier/ }));
    expect(screen.getByText('1 added · 1 updated · 0 removed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Import workout' }));
    expect(state.mutate).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm import' }));
    await waitFor(() => expect(state.mutate).toHaveBeenCalledTimes(1));
    expect(state.mutate).toHaveBeenCalledWith(expect.objectContaining({
      planId: 'p1', tier: 'good', mode: 'replace',
      expected: [{ id: 'bench', updated_at: '2026-11-30T00:00:00Z' }],
      exercises: expect.arrayContaining([expect.objectContaining({ exercise_name: 'Bench Press', target_weight: 170, backoff_target_weight: 145 })]),
    }));
    await waitFor(() => expect(state.close).toHaveBeenCalledTimes(1));
  });

  it('blocks invalid lines and invalidates a reviewed preview when the text changes', () => {
    show();
    paste('Hammer Curl: 3x12 @ 30 lbs each\nThis is not an exercise');
    expect(screen.getByText(/Line 2:/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Import workout' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Workout text'), { target: { value: 'Hammer Curl: 3x12 @ 30 lbs each' } });
    expect(screen.queryByRole('button', { name: 'Import workout' })).toBeNull();
    expect(state.mutate).not.toHaveBeenCalled();
  });

  it('keeps the pasted text and requires a fresh review after a stale preview error', async () => {
    state.mutate.mockRejectedValue({ message: 'Routine changed; review it again before importing' });
    show();
    const text = 'Hammer Curl: 3x12 @ 30 lbs each';
    paste(text);
    fireEvent.click(screen.getByRole('button', { name: 'Import workout' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm import' }));
    expect(await screen.findByText('Routine changed; review it again before importing')).toBeTruthy();
    expect((screen.getByLabelText('Workout text') as HTMLTextAreaElement).value).toBe(text);
    expect(screen.queryByRole('button', { name: 'Import workout' })).toBeNull();
    expect(state.close).not.toHaveBeenCalled();
  });
});
