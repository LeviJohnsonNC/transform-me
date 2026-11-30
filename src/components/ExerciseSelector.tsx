import React, { useState } from 'react';
import { ArrowLeft, Pencil, Plus, Trash2, Save, ArrowUp, ArrowDown, ArrowUpDown, ClipboardPaste } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useWorkoutExercises, useAddExercise, useUpdateExercise, useRemoveExercise, useUpdateSuperset, useReorderExercises, useCopyWorkoutTier, WorkoutTier, WorkoutExercise, formatExercisePrescription } from '@/hooks/useWorkoutPlans';
import { WorkoutPlan } from './DayPlanCard';
import { PasteWorkout } from './PasteWorkout';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { groupWorkoutExercises, moveWorkoutItem, groupRestSeconds } from '../../supabase/functions/_shared/workoutGroups';
import { formatRoutineLoads, formatRest, validateRoutineTargets } from '../../supabase/functions/_shared/routineTargets';
import { unitFor, weightLabel } from '@/lib/recordMath';

export const EXERCISES = [
  // Chest
  'Bench Press', 'Incline Bench Press', 'Incline Dumbbell Bench', 'Flat Dumbbell Bench', 'Close-Grip Bench', 'Push-Ups',
  // Back
  'Barbell Row', '1-Arm DB Row', 'Lat Pulldown', 'Seated Cable Row', 'Inverted Row', 'Chin-Ups', 'Pull-Ups',
  // Shoulders
  'Overhead Press', 'DB Shoulder Press', 'Lateral Raise', 'Rear Delt DB Fly', 'Upright Row',
  // Arms
  'Barbell Curl', 'Hammer Curl', 'Skull Crushers', 'Dips', 'Triceps Extensions',
  // Lower Body
  'Back Squat', 'Deadlift', 'Romanian Deadlift', 'Goblet Squat', 'Bulgarian Split Squat',
  'Front Squat', 'Leg Press', 'Trap Bar Deadlift', 'Walking Lunges', 'Lunges', 'Barbell Hip Thrust',
  'Standing Calf Raise', 'Calf Raises',
  // Core
  'Ab Wheel', 'Hanging Leg Raise', 'Plank', 'Side Plank', 'Dead Bug',
  // Other
  'Fun (Any lift)', 'Active Recovery',
];

const TIER_OPTIONS: { value: WorkoutTier; label: string }[] = [
  { value: 'minimum', label: 'MED' },
  { value: 'good', label: 'Good' },
  { value: 'max', label: 'Max' },
];

interface ExerciseSelectorProps {
  workoutPlan: WorkoutPlan;
  onBack: () => void;
}

interface NewExercise {
  exercise_name: string;
  rep_type: 'fixed' | 'amrap';
  sets: number;
  reps: number;
  reps_high: number | null;
  backoff_sets: number | null;
  backoff_reps: number | null;
  backoff_reps_high: number | null;
  target_weight: number | null;
  backoff_target_weight: number | null;
  rest_seconds: number | null;
  progression_increment: number | null;
  notes: string | null;
}

type ExerciseFieldValues = Omit<NewExercise, 'exercise_name'>;

/** The sets, reps, backoff and fixed/AMRAP inputs, shared by add and edit. */
const ExerciseFields: React.FC<{
  value: ExerciseFieldValues;
  exerciseName: string;
  grouped?: boolean;
  onChange: (patch: Partial<ExerciseFieldValues>) => void;
}> = ({ value, exerciseName, grouped, onChange }) => (
  <>
    <div className="grid grid-cols-2 gap-3">
      <div>
        <Label className="text-xs">Sets (top set)</Label>
        <Input type="number" inputMode="numeric" min="1" max="10" value={value.sets || ''}
          onChange={(e) => onChange({ sets: Number(e.target.value) })}
          className="mt-1 h-11 text-base" />
      </div>
      <div>
        <Label className="text-xs">Reps</Label>
        <Input type="number" inputMode="numeric" min="1" max="100" value={value.reps || ''}
          onChange={(e) => onChange({ reps: Number(e.target.value) })}
          className="mt-1 h-11 text-base" />
      </div>
      <div>
        <Label className="text-xs">Reps High (optional, for range)</Label>
        <Input type="number" inputMode="numeric" min="0" max="100"
          value={value.reps_high ?? ''}
          placeholder="e.g. 10"
          onChange={(e) => onChange({ reps_high: e.target.value ? parseInt(e.target.value) : null })}
          className="mt-1 h-11 text-base" />
      </div>
    </div>

    <div>
      <Label className="text-xs font-medium">Backoff Sets (optional)</Label>
      <div className="grid grid-cols-3 gap-2 mt-1">
        <div>
          <Label className="text-xs text-muted-foreground">Sets</Label>
          <Input type="number" inputMode="numeric" min="0" max="10"
            value={value.backoff_sets ?? ''}
            placeholder="0"
            onChange={(e) => onChange({ backoff_sets: e.target.value ? parseInt(e.target.value) : null })}
            className="mt-1 h-11 text-base" />
        </div>
        <div>
          <Label className="text-xs text-muted-foreground">Reps</Label>
          <Input type="number" inputMode="numeric" min="0" max="100"
            value={value.backoff_reps ?? ''}
            placeholder="0"
            onChange={(e) => onChange({ backoff_reps: e.target.value ? parseInt(e.target.value) : null })}
            className="mt-1 h-11 text-base" />
        </div>
        <div>
          <Label className="text-xs text-muted-foreground">Reps High</Label>
          <Input type="number" inputMode="numeric" min="0" max="100"
            value={value.backoff_reps_high ?? ''}
            placeholder=""
            onChange={(e) => onChange({ backoff_reps_high: e.target.value ? parseInt(e.target.value) : null })}
            className="mt-1 h-11 text-base" />
        </div>
      </div>
    </div>

    <div className="flex gap-2">
      <Button
        variant={value.rep_type === 'fixed' ? 'default' : 'outline'}
        size="sm" className="flex-1"
        onClick={() => onChange({ rep_type: 'fixed' })}
      >Fixed</Button>
      <Button
        variant={value.rep_type === 'amrap' ? 'default' : 'outline'}
        size="sm" className="flex-1"
        onClick={() => onChange({ rep_type: 'amrap' })}
      >AMRAP</Button>
    </div>
    <div className="space-y-3 border-t border-border/50 pt-3">
      <h4 className="text-sm font-medium">Targets &amp; technique <span className="text-xs text-muted-foreground">(optional)</span></h4>
      {unitFor(exerciseName) === 'lbs' && exerciseName.trim() && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs">{value.backoff_sets ? 'Top target' : 'Target'} · {weightLabel(exerciseName)}</Label>
            <Input aria-label="Target weight" type="number" inputMode="decimal" min="0" max="10000" step="any" value={value.target_weight ?? ''}
              placeholder="Not set" onChange={e => onChange({ target_weight: e.target.value === '' ? null : Number(e.target.value) })} className="mt-1 h-11" />
          </div>
          {!!value.backoff_sets && (
            <div>
              <Label className="text-xs">Back-off target · {weightLabel(exerciseName)}</Label>
              <Input aria-label="Back-off target weight" type="number" inputMode="decimal" min="0" max="10000" step="any" value={value.backoff_target_weight ?? ''}
                placeholder="Not set" onChange={e => onChange({ backoff_target_weight: e.target.value === '' ? null : Number(e.target.value) })} className="mt-1 h-11" />
            </div>
          )}
        </div>
      )}
      {unitFor(exerciseName) === 'lbs' && exerciseName.trim() && <div>
        <Label className="text-xs">Weight increment (lbs)</Label>
        <Input aria-label="Weight increment" type="number" inputMode="decimal" min="0.01" max="9999.99" step="0.01"
          value={value.progression_increment ?? ''} placeholder="Automatic"
          onChange={e => onChange({ progression_increment: e.target.value === '' ? null : Number(e.target.value) })} className="mt-1 h-11" />
        <p className="mt-1 text-xs text-muted-foreground">Optional. Use your smallest available increase in this lift's weight convention, e.g. 2.5 lbs per dumbbell or 5 lbs total barbell load.</p>
      </div>}
      <div>
        <Label className="text-xs">Rest (seconds)</Label>
        <Input aria-label="Rest seconds" type="number" inputMode="numeric" min="0" max="3600" step="1" value={value.rest_seconds ?? ''}
          placeholder="e.g. 120" onChange={e => onChange({ rest_seconds: e.target.value === '' ? null : Number(e.target.value) })} className="mt-1 h-11" />
        <p className="mt-1 text-xs text-muted-foreground">{grouped ? 'Rest after a superset round uses the longest member rest.' : 'Rest after each set. Leave blank for no prescribed rest.'}</p>
      </div>
      <div>
        <Label className="text-xs">Technique / notes</Label>
        <textarea aria-label="Technique notes" value={value.notes ?? ''} onChange={e => onChange({ notes: e.target.value })}
          placeholder="e.g. 5-second negatives, light band assistance, 1–2 reps in reserve"
          rows={3} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-base" />
      </div>
    </div>
  </>
);

function normalizeExerciseFields(exerciseName: string, value: ExerciseFieldValues): ExerciseFieldValues {
  const hasBackoff = !!value.backoff_sets;
  const weighted = unitFor(exerciseName) === 'lbs';
  return {
    ...value, reps_high: value.reps_high || null,
    backoff_sets: hasBackoff ? value.backoff_sets : null,
    backoff_reps: hasBackoff ? value.backoff_reps : null,
    backoff_reps_high: hasBackoff ? value.backoff_reps_high || null : null,
    progression_increment: weighted ? value.progression_increment : null,
    target_weight: weighted ? value.target_weight : null,
    backoff_target_weight: weighted && hasBackoff ? value.backoff_target_weight : null,
    notes: value.notes?.trim() || null,
  };
}

function validateExerciseFields(exerciseName: string, value: ExerciseFieldValues): string | null {
  if (!Number.isInteger(value.sets) || value.sets < 1 || value.sets > 10 ||
      !Number.isInteger(value.reps) || value.reps < 1 || value.reps > 100) return 'Enter 1–10 sets and 1–100 reps.';
  if (value.reps_high != null && (value.reps_high < value.reps || value.reps_high > 100)) return 'High reps must be at least the low reps and no more than 100.';
  if (value.backoff_sets != null && (!Number.isInteger(value.backoff_sets) || value.backoff_sets < 1 || value.backoff_sets > 10 ||
      value.backoff_reps == null || value.backoff_reps < 1 || value.backoff_reps > 100)) return 'Enter valid back-off sets and reps.';
  if (value.backoff_reps_high != null && (value.backoff_reps_high < (value.backoff_reps ?? 1) || value.backoff_reps_high > 100)) return 'Back-off high reps must be at least the low reps and no more than 100.';
  if (value.progression_increment != null && (!Number.isFinite(value.progression_increment) || value.progression_increment <= 0 || value.progression_increment > 9999.99 || Math.abs(value.progression_increment * 100 - Math.round(value.progression_increment * 100)) > 1e-6)) return 'Enter a positive weight increment with at most two decimal places.';
  return validateRoutineTargets(exerciseName, value);
}

export const ExerciseSelector: React.FC<ExerciseSelectorProps> = ({ workoutPlan, onBack }) => {
  const { toast } = useToast();
  const [selectedTier, setSelectedTier] = useState<WorkoutTier>('good');
  const { data: exercises, isLoading } = useWorkoutExercises(workoutPlan.id, selectedTier);
  const addExercise = useAddExercise();
  const updateExercise = useUpdateExercise();
  const removeExercise = useRemoveExercise();
  const updateSuperset = useUpdateSuperset();
  const reorder = useReorderExercises();
  const copyTier = useCopyWorkoutTier();
  const [reordering, setReordering] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const busy = reorder.isPending || updateSuperset.isPending || addExercise.isPending || removeExercise.isPending || updateExercise.isPending || copyTier.isPending;
  const groups = groupWorkoutExercises(exercises ?? []);
  const standalone = groups.filter(g => !g.id).flatMap(g => g.exercises);

  const [isAddingExercise, setIsAddingExercise] = useState(false);
  const [customExerciseName, setCustomExerciseName] = useState('');
  const [newExercise, setNewExercise] = useState<NewExercise>({
    exercise_name: '',
    rep_type: 'fixed',
    sets: 3,
    reps: 10,
    reps_high: null,
    backoff_sets: null,
    backoff_reps: null,
    backoff_reps_high: null,
    target_weight: null, backoff_target_weight: null, rest_seconds: null, progression_increment: null, notes: null,
  });

  // The exercise being edited, and its fields as typed so far.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ExerciseFieldValues | null>(null);

  const startEditing = (exercise: WorkoutExercise) => {
    setEditingId(exercise.id);
    setDraft({
      rep_type: exercise.rep_type,
      sets: exercise.sets,
      reps: exercise.reps,
      reps_high: exercise.reps_high,
      backoff_sets: exercise.backoff_sets,
      backoff_reps: exercise.backoff_reps,
      backoff_reps_high: exercise.backoff_reps_high,
      target_weight: exercise.target_weight ?? null,
      backoff_target_weight: exercise.backoff_target_weight ?? null,
      rest_seconds: exercise.rest_seconds ?? null,
      progression_increment: exercise.progression_increment ?? null,
      notes: exercise.notes,
    });
  };

  const stopEditing = () => {
    setEditingId(null);
    setDraft(null);
  };

  const handleSaveEdit = async () => {
    const exercise = exercises?.find(e => e.id === editingId);
    if (!editingId || !draft || !exercise || busy) return;
    const values = normalizeExerciseFields(exercise.exercise_name, draft);
    const error = validateExerciseFields(exercise.exercise_name, values);
    if (error) { toast({ title: 'Check your targets', description: error, variant: 'destructive' }); return; }
    try {
      await updateExercise.mutateAsync({ id: editingId, ...values });
      stopEditing();
      toast({ title: "Success", description: "Exercise updated" });
    } catch (error) {
      toast({ title: "Error", description: "Failed to update exercise", variant: "destructive" });
    }
  };

  const handleAddExercise = async () => {
    if (busy) return;
    const name = (customExerciseName || newExercise.exercise_name).trim();
    if (!name) {
      toast({ title: "Error", description: "Please select or enter an exercise name", variant: "destructive" });
      return;
    }

    if (exercises?.some(e => e.exercise_name.trim().toLowerCase() === name.toLowerCase())) {
      toast({ title: 'Exercise already added', description: 'Edit the existing exercise or use a distinct variant name.', variant: 'destructive' });
      return;
    }
    const values = normalizeExerciseFields(name, newExercise);
    const error = validateExerciseFields(name, values);
    if (error) { toast({ title: 'Check your targets', description: error, variant: 'destructive' }); return; }
    try {
      await addExercise.mutateAsync({
        workout_plan_id: workoutPlan.id,
        ...values,
        exercise_name: name,
        order_index: Math.max(-1, ...(exercises ?? []).map(e => e.order_index)) + 1,
        tier: selectedTier,
        reps_high: values.reps_high ?? undefined,
        backoff_sets: values.backoff_sets ?? undefined,
        backoff_reps: values.backoff_reps ?? undefined,
        backoff_reps_high: values.backoff_reps_high ?? undefined,
      });

      setNewExercise({
        exercise_name: '', rep_type: 'fixed',
        sets: 3, reps: 10, reps_high: null,
        backoff_sets: null, backoff_reps: null, backoff_reps_high: null,
        target_weight: null, backoff_target_weight: null, rest_seconds: null, progression_increment: null, notes: null,
      });
      setCustomExerciseName('');
      setIsAddingExercise(false);
      toast({ title: "Success", description: "Exercise added" });
    } catch (error) {
      toast({ title: "Error", description: "Failed to add exercise", variant: "destructive" });
    }
  };

  const saveSuperset = async (exerciseIds: string[], groupId: string | null) => {
    if (busy) return;
    try {
      await updateSuperset.mutateAsync({
        workoutPlanId: workoutPlan.id, tier: selectedTier, exerciseIds, groupId,
      });
      toast({ title: 'Success', description: groupId ? 'Superset created' : 'Superset removed' });
    } catch {
      toast({ title: 'Error', description: 'Failed to update superset', variant: 'destructive' });
    }
  };

  const persistOrder = async (orderedIds: string[]) => {
    if (busy) return;
    try {
      await reorder.mutateAsync({ workoutPlanId: workoutPlan.id, tier: selectedTier, orderedIds });
    } catch {
      toast({ title: 'Could not reorder', description: 'Refresh the routine and try again.', variant: 'destructive' });
    }
  };
  const moveGroup = (from: number, to: number) =>
    persistOrder(moveWorkoutItem(groups, from, to).flatMap(g => g.exercises.map(e => e.id)));
  const moveMember = (groupIndex: number, from: number, to: number) =>
    persistOrder(groups.flatMap((g, index) => (index === groupIndex
      ? moveWorkoutItem(g.exercises, from, to) : g.exercises).map(e => e.id)));
  const handleCopyTier = async (sourceTier: WorkoutTier) => {
    if (busy) return;
    try {
      await copyTier.mutateAsync({ workoutPlanId: workoutPlan.id, sourceTier, targetTier: selectedTier });
      toast({ title: 'Workout copied', description: 'Adjust this tier independently.' });
    } catch {
      toast({ title: 'Could not copy tier', description: 'The source may be empty or the destination may have changed.', variant: 'destructive' });
    }
  };

  const handleRemoveExercise = async (exerciseId: string) => {
    try {
      await removeExercise.mutateAsync(exerciseId);
      toast({ title: "Success", description: "Exercise removed" });
    } catch (error) {
      toast({ title: "Error", description: "Failed to remove exercise", variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-neon"></div>
      </div>
    );
  }

  if (showImport) return <PasteWorkout planId={workoutPlan.id} dayName={workoutPlan.day_name} tier={selectedTier}
    existing={exercises ?? []} catalog={EXERCISES} onClose={() => setShowImport(false)} />;

  return (
    <div className="workout-mobile min-h-screen bg-background pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-lg border-b border-border/50">
        <div className="flex items-center p-4 max-w-lg mx-auto">
          <Button onClick={onBack} variant="ghost" size="icon" className="mr-3">
            <ArrowLeft size={20} />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{workoutPlan.day_name}</h1>
            <p className="text-sm text-muted-foreground">
              {exercises?.length || 0} exercises · {TIER_OPTIONS.find(t => t.value === selectedTier)?.label}
            </p>
          </div>
        </div>
      </header>

      <div className="p-4 max-w-lg mx-auto space-y-4">
        {/* Tier selector */}
        <div className="flex gap-2">
          {TIER_OPTIONS.map((tier) => (
            <Button
              key={tier.value}
              variant={selectedTier === tier.value ? 'default' : 'outline'}
              size="sm"
              onClick={() => { setSelectedTier(tier.value); stopEditing(); setIsAddingExercise(false); setReordering(false); }}
              disabled={busy}
              className={cn(
                "flex-1",
                selectedTier === tier.value && "bg-primary text-primary-foreground"
              )}
            >
              {tier.label}
            </Button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">{reordering ? 'Move blocks or individual superset members.' : 'Adjust exercises, targets and supersets.'}</p>
          <Button size="sm" variant={reordering ? 'default' : 'outline'} disabled={busy || !!editingId || isAddingExercise || !groups.length}
            onClick={() => setReordering(v => !v)}><ArrowUpDown size={14} className="mr-2" />{reordering ? 'Done' : 'Reorder'}</Button>
        </div>
        {!reordering && <Button variant="outline" className="w-full" disabled={busy || !!editingId || isAddingExercise || !exercises}
          onClick={() => setShowImport(true)}><ClipboardPaste size={16} className="mr-2" /> Paste Workout</Button>}
        {!groups.length && !isAddingExercise && (
          <Card className="p-4 space-y-3">
            <p className="text-sm text-muted-foreground">This tier is empty. Start from another tier or build from scratch.</p>
            <div className="flex gap-2">
              {TIER_OPTIONS.filter(t => t.value !== selectedTier).map(t => (
                <Button key={t.value} variant="outline" size="sm" disabled={busy} onClick={() => void handleCopyTier(t.value)}>Copy {t.label}</Button>
              ))}
            </div>
          </Card>
        )}
        {groups.map((group, groupIndex) => (
          <div key={group.id ?? group.exercises[0].id} className={cn('space-y-3', group.id && 'rounded-lg border border-cyan/30 bg-cyan/5 p-3')}>
            {reordering && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{groupIndex + 1} · {group.id ? 'Superset block' : group.exercises[0].exercise_name}</span>
                <div className="flex gap-1 shrink-0">
                  <Button variant="outline" size="icon" aria-label={`Move block ${groupIndex + 1} up`} disabled={busy || groupIndex === 0} onClick={() => void moveGroup(groupIndex, groupIndex - 1)}><ArrowUp size={16} /></Button>
                  <Button variant="outline" size="icon" aria-label={`Move block ${groupIndex + 1} down`} disabled={busy || groupIndex === groups.length - 1} onClick={() => void moveGroup(groupIndex, groupIndex + 1)}><ArrowDown size={16} /></Button>
                </div>
              </div>
            )}
            {group.id && (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-cyan">SUPERSET {groups.slice(0, groupIndex + 1).filter(g => g.id).length}</p>
                  <p className="text-xs text-muted-foreground">Alternate sets in this group</p>
                  {groupRestSeconds(group.exercises) != null && <p className="text-xs text-cyan">After round: {formatRest(groupRestSeconds(group.exercises)!)}</p>}
                </div>
                {!reordering && <Button size="sm" variant="outline" disabled={busy}
                  onClick={() => void saveSuperset(group.exercises.map(e => e.id), null)}>Unpair</Button>}
              </div>
            )}
            {group.exercises.map((exercise, memberIndex) =>
          editingId === exercise.id && draft ? (
            <Card key={exercise.id} className="bg-card/30 border-border/50 p-4">
              <div className="space-y-4">
                <h3 className="font-semibold">{exercise.exercise_name}</h3>
                <ExerciseFields value={draft} exerciseName={exercise.exercise_name} grouped={!!group.id} onChange={(patch) => setDraft(prev => ({ ...prev, ...patch }))} />
                <div className="flex gap-2">
                  <Button onClick={handleSaveEdit} className="flex-1" disabled={updateExercise.isPending}>
                    <Save size={16} className="mr-2" />
                    {updateExercise.isPending ? 'Saving...' : 'Save'}
                  </Button>
                  <Button onClick={stopEditing} variant="outline" className="flex-1">
                    Cancel
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <Card key={exercise.id} className="bg-card/30 border-border/50 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0 break-words">
                  <h3 className="font-semibold">{exercise.exercise_name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {formatExercisePrescription(exercise)}
                  </p>
                  {formatRoutineLoads(exercise.exercise_name, exercise) && <p className="mt-1 text-xs text-cyan">{formatRoutineLoads(exercise.exercise_name, exercise)}</p>}
                  {exercise.progression_increment != null && <p className="mt-1 text-xs text-muted-foreground">Weight increment: {exercise.progression_increment} lbs</p>}
                  {!group.id && exercise.rest_seconds != null && <p className="mt-1 text-xs text-muted-foreground">Rest: {formatRest(exercise.rest_seconds)}</p>}
                  {exercise.notes && (
                    <p className="text-xs text-muted-foreground/70 mt-1 italic break-words">{exercise.notes}</p>
                  )}
                </div>
                {reordering ? (group.id && <div className="flex gap-1 shrink-0">
                  <Button variant="ghost" size="icon" aria-label={`Move ${exercise.exercise_name} earlier in superset`} disabled={busy || memberIndex === 0} onClick={() => void moveMember(groupIndex, memberIndex, memberIndex - 1)}><ArrowUp size={16} /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Move ${exercise.exercise_name} later in superset`} disabled={busy || memberIndex === group.exercises.length - 1} onClick={() => void moveMember(groupIndex, memberIndex, memberIndex + 1)}><ArrowDown size={16} /></Button>
                </div>) : <div className="flex shrink-0">
                  <Button
                    disabled={busy}
                    onClick={() => startEditing(exercise)}
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${exercise.exercise_name}`}
                    className="text-primary-neon hover:text-primary-neon/80"
                  >
                    <Pencil size={16} />
                  </Button>
                  <Button
                    onClick={() => handleRemoveExercise(exercise.id)}
                    disabled={busy}
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${exercise.exercise_name}`}
                    className="text-destructive hover:text-destructive/80"
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>}
              </div>
              {!reordering && !group.id && standalone.some(other => other.id !== exercise.id) && (
                <select
                  aria-label={`Superset ${exercise.exercise_name} with`}
                  className="mt-3 w-full min-w-0 h-11 rounded-md border border-input bg-background px-2 text-base"
                  value=""
                  disabled={busy}
                  onChange={e => {
                    if (e.target.value) void saveSuperset([exercise.id, e.target.value], crypto.randomUUID());
                  }}
                >
                  <option value="">Superset with…</option>
                  {standalone.filter(other => other.id !== exercise.id).map(other => (
                    <option key={other.id} value={other.id}>{other.exercise_name}</option>
                  ))}
                </select>
              )}
            </Card>
          ),
        )}
          </div>
        ))}

        {isAddingExercise && (
          <Card className="bg-card/30 border-border/50 p-4">
            <div className="space-y-4">
              <h3 className="font-semibold">Add Exercise ({TIER_OPTIONS.find(t => t.value === selectedTier)?.label})</h3>

              <div>
                <Label className="text-sm">Exercise (select or type custom)</Label>
                <select
                  value={newExercise.exercise_name}
                  onChange={(e) => {
                    setNewExercise(prev => ({ ...prev, exercise_name: e.target.value }));
                    setCustomExerciseName('');
                  }}
                  className="w-full mt-1 h-11 rounded-md border border-input bg-background px-3 text-base"
                >
                  <option value="">-- Select --</option>
                  {EXERCISES.map((ex) => (
                    <option key={ex} value={ex}>{ex}</option>
                  ))}
                </select>
                <Input
                  placeholder="Or type a custom name..."
                  value={customExerciseName}
                  onChange={(e) => {
                    setCustomExerciseName(e.target.value);
                    setNewExercise(prev => ({ ...prev, exercise_name: '' }));
                  }}
                  className="mt-2"
                />
              </div>

              <ExerciseFields value={newExercise} exerciseName={customExerciseName || newExercise.exercise_name} onChange={(patch) => setNewExercise(prev => ({ ...prev, ...patch }))} />

              <div className="flex gap-2">
                <Button onClick={handleAddExercise} className="flex-1" disabled={addExercise.isPending}>
                  <Save size={16} className="mr-2" />
                  {addExercise.isPending ? 'Adding...' : 'Add'}
                </Button>
                <Button onClick={() => setIsAddingExercise(false)} variant="outline" className="flex-1">
                  Cancel
                </Button>
              </div>
            </div>
          </Card>
        )}

        <Button
          onClick={() => setIsAddingExercise(true)}
          className="w-full"
          variant="outline"
          disabled={isAddingExercise || reordering || busy}
        >
          <Plus size={16} className="mr-2" />
          Add Exercise
        </Button>
      </div>
    </div>
  );
};
