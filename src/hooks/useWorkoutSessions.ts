import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { WorkoutTier } from '@/hooks/useWorkoutPlans';
import type { SessionExercisePlan, SessionResult, PlannedSet } from '../../supabase/functions/_shared/workoutSession';

export interface WorkoutSession {
  id: string;
  session_date: string;
  tier: string;
  completed_at: string | null;
  plan_snapshot: SessionExercisePlan[];
}

export const useWorkoutSessions = (planId: string, tier: WorkoutTier) =>
  useQuery({
    queryKey: ['workoutSessions', planId, tier],
    queryFn: async (): Promise<WorkoutSession[]> => {
      const { data, error } = await supabase.from('workout_sessions').select('id, session_date, tier, completed_at, plan_snapshot')
        .eq('workout_plan_id', planId).eq('tier', tier).order('session_date', { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []).map(row => ({ ...row, plan_snapshot: row.plan_snapshot as unknown as SessionExercisePlan[] }));
    },
    enabled: !!planId,
  });

export const useSessionResults = (sessionId: string | undefined) =>
  useQuery({
    queryKey: ['workoutSessionResults', sessionId],
    queryFn: async (): Promise<SessionResult[]> => {
      const rows: SessionResult[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('workout_records')
          .select('session_exercise_id, set_type, set_index, exercise_name, current_weight, actual_reps, previous_best, previous_best_reps, rir')
          .eq('session_id', sessionId!).order('id').range(from, from + 999);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) return rows;
      }
    },
    enabled: !!sessionId,
  });

export const useStartWorkoutSession = (planId: string, tier: WorkoutTier) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (date: string) => {
      const { data, error } = await supabase.rpc('start_workout_session', { p_plan_id: planId, p_tier: tier, p_date: date });
      if (error) throw error;
      return data;
    },
    onSettled: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['workoutSessions', planId, tier] }),
        qc.invalidateQueries({ queryKey: ['workoutSessionPlanIds'] }),
      ]);
    },
  });
};

export const useSaveWorkoutSet = (planId: string, sessionId: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ slot, weight, reps, rir }: { slot: PlannedSet; weight: number | null; reps: number | null; rir?: number | null }) => {
      if (!sessionId) throw new Error('Start a workout first');
      const { error } = await supabase.rpc('save_workout_session_set_with_rir', {
        p_session_id: sessionId, p_exercise_id: slot.exerciseId, p_set_type: slot.setType,
        p_set_index: slot.setIndex, p_weight: weight, p_actual_reps: reps, p_rir: rir ?? null,
      });
      if (error) throw error;
    },
    onSettled: async (_data, _error, { slot }) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['workoutSessionResults', sessionId] }),
        qc.invalidateQueries({ queryKey: ['workoutRecords', planId] }),
        qc.invalidateQueries({ queryKey: ['liftHistory', slot.exerciseName] }),
        qc.invalidateQueries({ queryKey: ['allLoggedSets'] }),
        qc.invalidateQueries({ queryKey: ['loggedToday'] }),
      ]);
    },
  });
};

export const useCompleteWorkoutSession = (planId: string, tier: WorkoutTier, sessionId: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (completed: boolean) => {
      if (!sessionId) throw new Error('No workout selected');
      const { error } = await supabase.rpc('set_workout_session_completed', { p_session_id: sessionId, p_completed: completed });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['workoutSessions', planId, tier] }),
  });
};
