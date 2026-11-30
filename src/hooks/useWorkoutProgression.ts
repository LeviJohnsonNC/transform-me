import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { WorkoutTier } from '@/hooks/useWorkoutPlans';
import type { SessionExercisePlan, SessionResult } from '../../supabase/functions/_shared/workoutSession';
import { reviewProgression, validProgressionWeight, type ProgressionReview } from '../../supabase/functions/_shared/workoutProgression';

async function readResults(sessionId: string): Promise<SessionResult[]> {
  const rows: SessionResult[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('workout_records')
      .select('session_exercise_id, set_type, set_index, exercise_name, current_weight, actual_reps, previous_best, previous_best_reps, rir')
      .eq('session_id', sessionId).order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

/** Re-read the latest session, actual sets and live routine at acceptance.
 * Compare-and-swap the target row via updated_at; RLS still scopes writes.
 * No historical row or session snapshot is updated. */
export const useApplyProgression = (planId: string, tier: WorkoutTier) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sourceId, review, weight }: { sourceId: string; review: ProgressionReview; weight: number }) => {
      const [sessions, routine] = await Promise.all([
        supabase.from('workout_sessions').select('id, completed_at, plan_snapshot, session_date')
          .eq('workout_plan_id', planId).eq('tier', tier).order('session_date', { ascending: false }).limit(2),
        supabase.from('workout_exercises').select('*').eq('workout_plan_id', planId).eq('tier', tier).order('order_index'),
      ]);
      if (sessions.error) throw sessions.error;
      if (routine.error) throw routine.error;
      const [source, prior] = sessions.data ?? [];
      if (!source || source.id !== sourceId || !source.completed_at) throw new Error('A newer or reopened workout exists. Refresh the recommendation.');
      const live = routine.data ?? [];
      const [actuals, previousResults] = await Promise.all([
        readResults(sourceId), prior?.completed_at ? readResults(prior.id) : Promise.resolve([]),
      ]);
      const fresh = reviewProgression(
        { plan: source.plan_snapshot as unknown as SessionExercisePlan[], results: actuals }, live,
        prior?.completed_at ? { plan: prior.plan_snapshot as unknown as SessionExercisePlan[], results: previousResults } : undefined,
      ).find(r => r.key === review.key);
      if (!fresh || fresh.kind !== review.kind || fresh.currentWeight !== review.currentWeight ||
        fresh.observedWeight !== review.observedWeight || JSON.stringify(fresh.reps) !== JSON.stringify(review.reps) ||
        JSON.stringify(fresh.rir) !== JSON.stringify(review.rir) || fresh.suggestedWeight !== review.suggestedWeight || fresh.reason !== review.reason ||
        !validProgressionWeight(fresh, weight)) throw new Error('The workout or target has changed. Refresh and review again.');
      const row = live.find(e => e.id === fresh.exerciseId);
      if (!row) throw new Error('Exercise no longer exists.');
      const patch = fresh.column === 'target_weight' ? { target_weight: weight } : { backoff_target_weight: weight };
      const { data, error } = await supabase.from('workout_exercises').update(patch)
        .eq('id', row.id).eq('workout_plan_id', planId).eq('tier', tier).eq('updated_at', row.updated_at).select('id').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('The routine changed before saving. Refresh and try again.');
    },
    onSettled: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['workoutExercises', planId, tier] }),
        qc.invalidateQueries({ queryKey: ['workoutSessions', planId, tier] }),
        qc.invalidateQueries({ queryKey: ['workoutSessionResults'] }),
      ]);
    },
  });
};
