// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// The exercise list and its saves come from Supabase; stand it in with a
// table of rows and record what gets written.
const { rows, updates, rpcCalls } = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  rpcCalls: [] as Array<{ name: string; args: Record<string, unknown> }>,
  updates: [] as Array<{ id: string; patch: Record<string, unknown> }>,
}));

vi.mock('@/integrations/supabase/client', () => {
  const select = () => {
    const chain: Record<string, unknown> = {};
    chain.eq = () => chain;
    chain.order = () => Promise.resolve({ data: [...rows].sort((a,b) => Number(a.order_index) - Number(b.order_index)).map(row => ({ ...row })), error: null });
    return chain;
  };
  return {
    supabase: {
      rpc: (name: string, args: Record<string, unknown>) => {
        rpcCalls.push({ name, args });
        if (name === 'reorder_workout_exercises') {
          (args.p_ordered_ids as string[]).forEach((id, index) => {
            const row = rows.find(r => r.id === id);
            if (row) row.order_index = index;
          });
        }
        return Promise.resolve({ error: null });
      },
      from: () => ({
        select,
        update: (patch: Record<string, unknown>) => ({
          eq: (col: string, id: string) => ({
            ...(col === 'workout_plan_id' ? {
              eq: () => ({
                in: (_key: string, ids: string[]) => ({
                  select: () => {
                    for (const member of ids) {
                      updates.push({ id: member, patch });
                      const row = rows.find(r => r.id === member);
                      if (row) Object.assign(row, patch);
                    }
                    return Promise.resolve({ data: ids.map(id => ({ id })), error: null });
                  },
                }),
              }),
            } : {}),
            select: () => ({
              single: () => {
                updates.push({ id, patch });
                return Promise.resolve({ data: { id, workout_plan_id: 'p1', ...patch }, error: null });
              },
            }),
          }),
        }),
      }),
    },
  };
});

import { ExerciseSelector } from '@/components/ExerciseSelector';

const plan = { id: 'p1', day_number: 1, day_name: 'Chest + Arms', created_at: '', updated_at: '' };

const renderSelector = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ExerciseSelector workoutPlan={plan} onBack={() => {}} />
    </QueryClientProvider>,
  );

describe('editing an exercise', () => {
  beforeEach(() => {
    rows.length = 0;
    updates.length = 0;
    rpcCalls.length = 0;
    rows.push({
      id: 'x1', workout_plan_id: 'p1', exercise_name: 'Bench Press', tier: 'good', order_index: 0,
      sets: 1, reps: 5, reps_high: null, rep_type: 'fixed',
      backoff_sets: 3, backoff_reps: 8, backoff_reps_high: null, notes: null,
    });
  });
  afterEach(cleanup);

  it('widens a backoff to a rep range and saves it', async () => {
    renderSelector();
    expect(await screen.findByText('1×5, then 3×8')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit Bench Press' }));
    const backoffHigh = screen.getAllByRole('spinbutton')[5] as HTMLInputElement;
    expect(backoffHigh.value).toBe('');
    fireEvent.change(backoffHigh, { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    await waitFor(() => expect(updates).toHaveLength(1));
    expect(updates[0].id).toBe('x1');
    expect(updates[0].patch).toMatchObject({ sets: 1, reps: 5, backoff_sets: 3, backoff_reps: 8, backoff_reps_high: 10 });
  });

  it('pairs two exercises and removes the grouping without altering prescriptions', async () => {
    rows.push({ ...rows[0], id: 'x2', exercise_name: 'Hammer Curl', order_index: 1 });
    renderSelector();
    fireEvent.change(await screen.findByLabelText('Superset Bench Press with'), { target: { value: 'x2' } });
    await waitFor(() => expect(updates).toHaveLength(2));
    expect(updates[0].patch.superset_group_id).toBeTruthy();
    expect(updates[1].patch).toEqual(updates[0].patch);
    expect(await screen.findByText('SUPERSET 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Unpair' }));
    await waitFor(() => expect(updates).toHaveLength(4));
    expect(updates.slice(2).map(u => u.patch)).toEqual([
      { superset_group_id: null }, { superset_group_id: null },
    ]);
    await waitFor(() => expect(screen.queryByText('SUPERSET 1')).toBeNull());
  });

  it('moves the whole superset and can reorder its members', async () => {
    rows.push({ ...rows[0], id: 'x2', exercise_name: 'Hammer Curl', order_index: 1, superset_group_id: 'g' });
    rows.push({ ...rows[0], id: 'x3', exercise_name: 'Lateral Raise', order_index: 2, superset_group_id: 'g' });
    renderSelector();
    fireEvent.click(await screen.findByRole('button', { name: 'Reorder' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move block 2 up' }));
    await waitFor(() => expect(rpcCalls).toHaveLength(1));
    expect(rpcCalls[0]).toEqual({ name: 'reorder_workout_exercises', args: { p_plan_id: 'p1', p_tier: 'good', p_ordered_ids: ['x2', 'x3', 'x1'] } });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Move Lateral Raise earlier in superset' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Move Lateral Raise earlier in superset' }));
    await waitFor(() => expect(rpcCalls).toHaveLength(2));
    expect(rpcCalls[1].args.p_ordered_ids).toEqual(['x3', 'x2', 'x1']);
  });

  it('saves target weights, rest, and technique separately from records', async () => {
    renderSelector();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Bench Press' }));
    fireEvent.change(screen.getByLabelText('Target weight'), { target: { value: '170' } });
    fireEvent.change(screen.getByLabelText('Back-off target weight'), { target: { value: '145' } });
    fireEvent.change(screen.getByLabelText('Rest seconds'), { target: { value: '180' } });
    fireEvent.change(screen.getByLabelText('Weight increment'), { target: { value: '2.5' } });
    fireEvent.change(screen.getByLabelText('Technique notes'), { target: { value: 'Controlled lowering' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));
    await waitFor(() => expect(updates).toHaveLength(1));
    expect(updates[0].patch).toMatchObject({ target_weight: 170, backoff_target_weight: 145, rest_seconds: 180, progression_increment: 2.5, notes: 'Controlled lowering' });
  });

  it('starts from the saved values and discards them on cancel', async () => {
    renderSelector();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Bench Press' }));
    const inputs = screen.getAllByRole('spinbutton') as HTMLInputElement[];
    expect(inputs.map((i) => i.value)).toEqual(['1', '5', '', '3', '8', '', '', '', '', '']);

    fireEvent.change(inputs[4], { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(updates).toHaveLength(0);
    expect(screen.getByText('1×5, then 3×8')).toBeTruthy();
  });
});
