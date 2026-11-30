import React, { useState } from 'react';
import { TrendingUp, TrendingDown, Minus, Target, Check } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useSessionResults, type WorkoutSession } from '@/hooks/useWorkoutSessions';
import { useApplyProgression } from '@/hooks/useWorkoutProgression';
import type { WorkoutTier } from '@/hooks/useWorkoutPlans';
import type { SessionExercisePlan } from '../../supabase/functions/_shared/workoutSession';
import { reviewProgression, validProgressionWeight, type ProgressionReview } from '../../supabase/functions/_shared/workoutProgression';
import { formatLoadTarget } from '../../supabase/functions/_shared/routineTargets';
import { toast } from 'sonner';

const kindLabel = { increase: 'Ready to increase', reduce: 'Consider reducing', hold: 'Keep the load', baseline: 'Set starting target' };
const kindIcon = { increase: TrendingUp, reduce: TrendingDown, hold: Minus, baseline: Target };
const phaseLabel = { standard: 'Working sets', top: 'Top sets', backoff: 'Back-off sets' };

const ReviewRow: React.FC<{
  review: ProgressionReview;
  busy: boolean;
  onApply: (review: ProgressionReview, weight: number) => Promise<void>;
}> = ({ review, busy, onApply }) => {
  const [value, setValue] = useState(String(review.suggestedWeight ?? ''));
  const [dismissed, setDismissed] = useState(false);
  const Icon = kindIcon[review.kind];
  const weight = Number(value);
  const valid = value.trim() !== '' && validProgressionWeight(review, weight);
  if (dismissed) return null;
  return <div className="rounded-md border border-border/60 p-3 space-y-2">
    <div className="flex gap-2 items-start">
      <Icon size={18} className={review.kind === 'reduce' ? 'text-amber shrink-0' : 'text-cyan shrink-0'} />
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground">{phaseLabel[review.setType]} · {kindLabel[review.kind]}</p>
        <h3 className="font-display font-semibold break-words">{review.exerciseName}</h3>
      </div>
    </div>
    <p className="text-sm tabular">{formatLoadTarget(review.exerciseName, review.observedWeight)} · {review.reps.join(' / ')} reps
      <span className="text-muted-foreground text-xs"> · target {review.low === review.high ? review.low : `${review.low}–${review.high}`}</span></p>
    {review.rir.some(r => r != null) && <p className="text-xs text-cyan">RIR by set: {review.rir.map(r => r == null ? '–' : r === 4 ? '4+' : r).join(' / ')}</p>}
    <p className="text-sm text-muted-foreground">{review.reason}</p>
    {review.suggestedWeight != null && <>
      <div className="grid grid-cols-1 sm:grid-cols-2 sm:items-end gap-2">
        <div className="flex-1 min-w-0">
          <label className="text-xs text-muted-foreground">Next target (lbs)</label>
          <Input type="number" inputMode="decimal" step="any" min="0.01" max="9999.99"
            aria-label={`Next target for ${review.exerciseName} ${phaseLabel[review.setType]}`}
            value={value} disabled={busy || review.kind === 'baseline'} onChange={e => setValue(e.target.value)} className="mt-1 h-10" />
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button disabled={busy || !valid} className="min-h-11 w-full bg-cyan text-background hover:bg-cyan-soft">Review change</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Update {review.exerciseName}?</AlertDialogTitle>
              <AlertDialogDescription>
                {phaseLabel[review.setType]}: {review.currentWeight == null ? 'No target' : formatLoadTarget(review.exerciseName, review.currentWeight)}
                {' → '}{formatLoadTarget(review.exerciseName, weight)}. Your rep targets stay the same. This changes only future workouts in this tier.
                {review.kind === 'increase' ? ' Confirm you had clean form and sufficient reps in reserve, and have the equipment for this load.' : ' Confirm this is a comfortable, appropriate target.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction disabled={busy || !valid} onClick={() => void onApply(review, weight)}><Check size={15} className="mr-2" />Apply target</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {!valid && <p className="text-xs text-muted-foreground">Choose a small change in the recommended direction, no more than 10%.</p>}
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => setDismissed(true)}>Not now</Button>
    </>}
  </div>;
};

export const WorkoutProgressionCoach: React.FC<{
  planId: string; tier: WorkoutTier; source: WorkoutSession; previous?: WorkoutSession;
  current: readonly SessionExercisePlan[]; busy?: boolean;
}> = ({ planId, tier, source, previous, current, busy }) => {
  const actuals = useSessionResults(source.id);
  const prior = useSessionResults(previous?.completed_at ? previous.id : undefined);
  const apply = useApplyProgression(planId, tier);
  const pending = busy || apply.isPending;
  const reviews = actuals.data ? reviewProgression(
    { plan: source.plan_snapshot, results: actuals.data }, current,
    previous?.completed_at && prior.data ? { plan: previous.plan_snapshot, results: prior.data } : undefined,
  ) : [];
  const applyTarget = async (review: ProgressionReview, weight: number) => {
    try {
      await apply.mutateAsync({ sourceId: source.id, review, weight });
      toast.success('Future target updated');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not update the target. Refresh and retry.'); }
  };
  return <Card className="surface rounded-[3px] border-cyan/30 p-4 space-y-3">
    <div className="flex items-center gap-2">
      <TrendingUp className="text-cyan" size={20} />
      <div><h2 className="font-display font-semibold">Progression coach</h2><p className="text-xs text-muted-foreground">Based on completed workout · {source.session_date}</p></div>
    </div>
    <p className="text-xs text-muted-foreground">Double progression compares actual sets with your rep targets and optional reps in reserve. Review form, effort and recovery before changing a load. Nothing changes automatically.</p>
    {actuals.isLoading || (previous?.completed_at && prior.isLoading) ? <p className="text-sm text-muted-foreground">Reviewing logged sets…</p>
      : actuals.isError ? <p className="text-sm text-muted-foreground">Results unavailable. Try reopening this workout.</p>
      : reviews.length ? reviews.map(review => <ReviewRow key={source.id + ':' + review.key + ':' + review.kind + ':' + review.suggestedWeight + ':' + review.reps.join(',') + ':' + review.rir.join(',')}
          review={review} busy={!!pending} onApply={applyTarget} />)
        : <p className="text-sm text-muted-foreground">No comparable targets to review. Incomplete, mixed-load, assisted, bodyweight, AMRAP or changed prescriptions are not used for load recommendations.</p>}
    {prior.isError && <p className="text-xs text-muted-foreground">Earlier results unavailable; recommendations requiring two sessions are withheld.</p>}
  </Card>;
};
