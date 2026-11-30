import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { WorkoutPlan } from '@/components/DayPlanCard';
import type { ImportedExercise, ImportMode } from '../../supabase/functions/_shared/workoutImport';
import type { Json } from '@/integrations/supabase/types';

export type WorkoutTier = 'minimum' | 'good' | 'max';

export interface WorkoutExercise {
  id: string;
  workout_plan_id: string;
  exercise_name: string;
  sets: number;
  reps: number;
  rep_type: 'fixed' | 'amrap';
  order_index: number;
  /** Shared only within this plan and tier. Null means standalone. */
  superset_group_id?: string | null;
  tier: WorkoutTier;
  reps_high: number | null;
  backoff_sets: number | null;
  backoff_reps: number | null;
  backoff_reps_high: number | null;
  notes: string | null;
  target_weight?: number | null;
  backoff_target_weight?: number | null;
  rest_seconds?: number | null;
  progression_increment?: number | null;
  created_at: string;
  updated_at: string;
}

interface AddExerciseData {
  workout_plan_id: string;
  exercise_name: string;
  sets: number;
  reps: number;
  rep_type: 'fixed' | 'amrap';
  order_index: number;
  tier: WorkoutTier;
  reps_high?: number;
  backoff_sets?: number;
  backoff_reps?: number;
  backoff_reps_high?: number;
  notes?: string | null;
  target_weight?: number | null;
  backoff_target_weight?: number | null;
  rest_seconds?: number | null;
  progression_increment?: number | null;
}

interface UpdateExerciseData {
  id: string;
  sets?: number;
  reps?: number;
  rep_type?: 'fixed' | 'amrap';
  reps_high?: number | null;
  backoff_sets?: number | null;
  backoff_reps?: number | null;
  backoff_reps_high?: number | null;
  notes?: string | null;
  target_weight?: number | null;
  backoff_target_weight?: number | null;
  rest_seconds?: number | null;
  progression_increment?: number | null;
}

export const useWorkoutPlans = () => {
  return useQuery({
    queryKey: ['workoutPlans'],
    queryFn: async (): Promise<WorkoutPlan[]> => {
      const { data, error } = await supabase
        .from('workout_plans')
        .select('*')
        .order('day_number');

      if (error) throw error;
      return data || [];
    }
  });
};

export const useWorkoutExercises = (workoutPlanId: string, tier: WorkoutTier = 'good') => {
  return useQuery({
    queryKey: ['workoutExercises', workoutPlanId, tier],
    queryFn: async (): Promise<WorkoutExercise[]> => {
      const { data, error } = await supabase
        .from('workout_exercises')
        .select('*')
        .eq('workout_plan_id', workoutPlanId)
        .eq('tier', tier)
        .order('order_index');

      if (error) throw error;
      return (data || []).map(exercise => ({
        ...exercise,
        rep_type: exercise.rep_type as 'fixed' | 'amrap',
        tier: exercise.tier as WorkoutTier,
      }));
    },
    enabled: !!workoutPlanId
  });
};

export const useAddExercise = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (exerciseData: AddExerciseData) => {
      const { data, error } = await supabase
        .from('workout_exercises')
        .insert(exerciseData)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workoutExercises', data.workout_plan_id] });
      queryClient.invalidateQueries({ queryKey: ['allWorkoutExercises'] });
    }
  });
};

export const useUpdateExercise = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updateData }: UpdateExerciseData) => {
      const { data, error } = await supabase
        .from('workout_exercises')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workoutExercises', data.workout_plan_id] });
      queryClient.invalidateQueries({ queryKey: ['allWorkoutExercises'] });
    }
  });
};

/** Link or unlink members together in one scoped database update. */
export const useUpdateSuperset = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ workoutPlanId, tier, exerciseIds, groupId }: {
      workoutPlanId: string;
      tier: WorkoutTier;
      exerciseIds: string[];
      groupId: string | null;
    }) => {
      const ids = [...new Set(exerciseIds)];
      if (ids.length < 2) throw new Error('Choose at least two exercises');
      const { data, error } = await supabase
        .from('workout_exercises')
        .update({ superset_group_id: groupId })
        .eq('workout_plan_id', workoutPlanId)
        .eq('tier', tier)
        .in('id', ids)
        .select('id');
      if (error) throw error;
      if (data?.length !== ids.length) throw new Error('The routine changed; reload and try again');
    },
    onSettled: (_data, _error, variables) => {
      return queryClient.invalidateQueries({ queryKey: ['workoutExercises', variables.workoutPlanId] });
    },
  });
};

export const useReorderExercises = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ workoutPlanId, tier, orderedIds }: { workoutPlanId: string; tier: WorkoutTier; orderedIds: string[] }) => {
      const { error } = await supabase.rpc('reorder_workout_exercises', {
        p_plan_id: workoutPlanId, p_tier: tier, p_ordered_ids: orderedIds,
      });
      if (error) throw error;
    },
    onSettled: (_data, _error, { workoutPlanId }) =>
      queryClient.invalidateQueries({ queryKey: ['workoutExercises', workoutPlanId] }),
  });
};

export const useCopyWorkoutTier = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ workoutPlanId, sourceTier, targetTier }: { workoutPlanId: string; sourceTier: WorkoutTier; targetTier: WorkoutTier }) => {
      const { error } = await supabase.rpc('copy_workout_tier', {
        p_plan_id: workoutPlanId, p_source_tier: sourceTier, p_target_tier: targetTier,
      });
      if (error) throw error;
    },
    onSettled: (_data, _error, { workoutPlanId }) =>
      queryClient.invalidateQueries({ queryKey: ['workoutExercises', workoutPlanId] }),
  });
};

/** Atomic import with a stale-preview guard. */
export const useImportWorkout = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ planId, tier, mode, exercises, expected }: {
      planId: string; tier: WorkoutTier; mode: ImportMode; exercises: ImportedExercise[];
      expected: Array<{ id: string; updated_at: string }>;
    }) => {
      const { data, error } = await supabase.rpc('import_workout_tier', {
        p_plan_id: planId, p_tier: tier, p_mode: mode, p_exercises: exercises as unknown as Json,
        p_expected: expected as unknown as Json,
      });
      if (error) throw error;
      return data;
    },
    onSettled: async (_data, _error, { planId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workoutExercises', planId] }),
        queryClient.invalidateQueries({ queryKey: ['allWorkoutExercises'] }),
      ]);
    },
  });
};

export const useRemoveExercise = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (exerciseId: string) => {
      const { data: exercise } = await supabase
        .from('workout_exercises')
        .select('workout_plan_id')
        .eq('id', exerciseId)
        .single();

      const { error } = await supabase
        .from('workout_exercises')
        .delete()
        .eq('id', exerciseId);

      if (error) throw error;
      return exercise?.workout_plan_id;
    },
    onSuccess: (workoutPlanId) => {
      if (workoutPlanId) {
        queryClient.invalidateQueries({ queryKey: ['workoutExercises', workoutPlanId] });
        queryClient.invalidateQueries({ queryKey: ['allWorkoutExercises'] });
      }
    }
  });
};

export const useAddWorkoutDay = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ dayName, dayNumber }: { dayName: string; dayNumber: number }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('workout_plans')
        .insert({
          day_name: dayName,
          day_number: dayNumber,
          user_id: user.id
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workoutPlans'] });
    }
  });
};

export const useRenameWorkoutDay = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, dayName }: { id: string; dayName: string }) => {
      const { data, error } = await supabase
        .from('workout_plans')
        .update({ day_name: dayName })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workoutPlans'] });
    }
  });
};

export const useDeleteWorkoutDay = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await supabase
        .from('workout_exercises')
        .delete()
        .eq('workout_plan_id', id);

      const { error } = await supabase
        .from('workout_plans')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workoutPlans'] });
      queryClient.invalidateQueries({ queryKey: ['workoutExercises'] });
    }
  });
};

// Moved beside the `api` edge function, which describes the plan the same way.
export { formatExercisePrescription } from '../../supabase/functions/_shared/plan.ts';
