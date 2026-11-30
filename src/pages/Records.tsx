import React, { useState, useMemo, useEffect } from 'react';
import { DaySelector } from '@/components/DaySelector';
import { WorkoutSessionTracker } from '@/components/WorkoutSessionTracker';
import { readResume, writeResume } from '@/lib/resumeState';
import {
  useWorkoutPlans,
  type WorkoutTier,
} from '@/hooks/useWorkoutPlans';
import { useLoggedToday } from '@/hooks/useWorkoutRecords';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ProgressView } from '@/components/progress/ProgressView';

const TIER_OPTIONS: { value: WorkoutTier; label: string; ariaLabel: string }[] = [
  { value: 'minimum', label: 'MED', ariaLabel: 'Minimum effective dose' },
  { value: 'good', label: 'GOOD', ariaLabel: 'Good' },
  { value: 'max', label: 'MAX', ariaLabel: 'Max' },
];

export const Records: React.FC = () => {
  // Reopen on the day and tier you were logging, if you left recently — the
  // difference between coming back to your workout and re-picking it.
  const [selectedDay, setSelectedDay] = useState<number | null>(
    () => readResume()?.recordsDay ?? null,
  );
  const [selectedTier, setSelectedTier] = useState<WorkoutTier | null>(() => {
    const tier = readResume()?.recordsTier;
    return tier === 'minimum' || tier === 'good' || tier === 'max' ? tier : null;
  });

  const [view, setView] = useState<'log' | 'progress'>(() =>
    readResume()?.recordsView === 'progress' ? 'progress' : 'log',
  );

  useEffect(() => {
    writeResume({ recordsDay: selectedDay, recordsTier: selectedTier, recordsView: view });
  }, [selectedDay, selectedTier, view]);
  
  const { data: workoutPlans, isLoading: plansLoading } = useWorkoutPlans();
  const { data: loggedToday } = useLoggedToday();
  
  const { data: allExercises } = useQuery({
    queryKey: ['allWorkoutExercises'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workout_exercises')
        .select('workout_plan_id, exercise_name');
      if (error) throw error;
      return data || [];
    }
  });
  
  const { data: sessionPlanIds } = useQuery({
    queryKey: ['workoutSessionPlanIds'],
    queryFn: async () => {
      const { data, error } = await supabase.from('workout_sessions').select('workout_plan_id').limit(1000);
      if (error) throw error;
      return new Set((data ?? []).map(s => s.workout_plan_id));
    },
  });
  const plansWithExercises = useMemo(() => {
    if (!workoutPlans || !allExercises) return [];
    return workoutPlans.filter(plan => 
      allExercises.some(exercise => exercise.workout_plan_id === plan.id) || sessionPlanIds?.has(plan.id)
    );
  }, [workoutPlans, allExercises, sessionPlanIds]);
  
  const selectedPlan = selectedDay !== null 
    ? workoutPlans?.find(plan => plan.day_number === selectedDay) 
    : undefined;

  const handleDaySelect = (day: number) => {
    setSelectedDay(day);
    setSelectedTier(null);
  };

  if (plansLoading) {
    return (
      <div className="workout-mobile container mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/3"></div>
          <div className="h-10 bg-muted rounded"></div>
        </div>
      </div>
    );
  }

  const plannedNames = [...new Set((allExercises ?? []).map((e) => e.exercise_name))];
  const header = (
    <>
      <h1 className="text-2xl font-bold mb-5">Weightlifting Records</h1>
      <SegmentedControl
        ariaLabel="Records view"
        className="mb-6"
        segmentClassName="h-11 text-[12px] font-bold tracking-[0.18em]"
        value={view}
        onChange={(v) => setView(v as 'log' | 'progress')}
        segments={[
          { value: 'log', label: 'LOG' },
          { value: 'progress', label: 'PROGRESS' },
        ]}
      />
    </>
  );

  if (view === 'progress') {
    return (
      <div className="workout-mobile container mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
        {header}
        <ProgressView planned={plannedNames} />
      </div>
    );
  }

  if (!plansWithExercises?.length) {
    return (
      <div className="workout-mobile container mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
        {header}
        <div className="text-center py-8">
          <p className="text-muted-foreground mb-4">
            No workout plans with exercises found. Set up your workout plan in Settings first.
          </p>
        </div>
      </div>
    );
  }

  const showTierSelector = selectedDay !== null;
  const showExercises = selectedDay !== null && selectedTier !== null;

  return (
    <div className="workout-mobile container mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
      {header}
      
      <div className="mb-4">
        <DaySelector 
          selectedDay={selectedDay}
          onDaySelect={handleDaySelect}
          workoutPlans={plansWithExercises}
          loggedToday={loggedToday}
        />
      </div>

      {showTierSelector && (
        <SegmentedControl
          ariaLabel="Workout level"
          tone="cyan"
          className="mb-6"
          segmentClassName="h-11 text-[13px] font-semibold tracking-[0.12em]"
          value={selectedTier}
          onChange={(v) => setSelectedTier(v as WorkoutTier)}
          segments={TIER_OPTIONS}
        />
      )}

      {!showTierSelector && (
        <div className="text-center py-8">
          <p className="text-muted-foreground">Select a day to get started.</p>
        </div>
      )}

      {showTierSelector && !showExercises && (
        <div className="text-center py-8">
          <p className="text-muted-foreground">Select a tier to see exercises.</p>
        </div>
      )}

      {showExercises && selectedPlan && selectedTier && (
        <WorkoutSessionTracker key={`${selectedPlan.id}:${selectedTier}`} planId={selectedPlan.id} tier={selectedTier} />
      )}
    </div>
  );
};
