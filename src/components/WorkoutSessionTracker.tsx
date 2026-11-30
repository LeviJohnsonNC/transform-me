import React, { useEffect, useState } from 'react';
import { Check, Dumbbell, Play, RotateCcw, Timer, Undo2, ArrowRight, List, Crosshair } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { todayKey } from '@/lib/dates';
import { getExerciseArt } from '@/lib/exerciseArt';
import { weightLabel, formatAmount, type StoredRecord, type Unit } from '@/lib/recordMath';
import { useUserStats } from '@/hooks/useUserStats';
import { useLiftHistory } from '@/hooks/useWorkoutRecords';
import { useWorkoutExercises, type WorkoutTier } from '@/hooks/useWorkoutPlans';
import { CardRating } from '@/components/RecordCard';
import { RestTimerPanel } from '@/components/RestTimerPanel';
import { RirPicker } from '@/components/RirPicker';
import { WorkoutProgressionCoach } from '@/components/WorkoutProgressionCoach';
import { useRestTimer } from '@/hooks/useRestTimer';
import { useWorkoutSessions, useSessionResults, useStartWorkoutSession, useSaveWorkoutSet, useCompleteWorkoutSession } from '@/hooks/useWorkoutSessions';
import { sessionBlocks, sessionStats, priorResult, resultMap, setTargetLabel, remainingTrainingSteps, restAfterCompletion, normalizeRir, type PlannedSet, type SessionResult } from '../../supabase/functions/_shared/workoutSession';
import { formatLoadTarget, formatRest } from '../../supabase/functions/_shared/routineTargets';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

interface SetRowProps {
  slot: PlannedSet;
  result?: SessionResult;
  previous?: SessionResult;
  disabled: boolean;
  finished: boolean;
  recommended?: boolean;
  onSave: (slot: PlannedSet, weight: number | null, reps: number | null, rir?: number | null) => Promise<void>;
}

/** Keep the existing best-weight/rep convention, using all actual and legacy
 * records, not the current plan targets. */
const ExerciseBest: React.FC<{ name: string; unit: Unit }> = ({ name, unit }) => {
  const { data } = useLiftHistory(name);
  const best = data?.reduce<{ weight: number; reps: number | null } | null>((winner, row) =>
    !winner || row.weight > winner.weight || (row.weight === winner.weight && (row.reps ?? 0) > (winner.reps ?? 0))
      ? row : winner, null);
  const amount = best ? formatAmount(best.weight, unit) : null;
  return <div className="flex justify-between gap-2 items-center">
    <span className="font-display text-[10px] tracking-[0.15em] text-faint">PERSONAL BEST · ALL SESSIONS</span>
    <span className="font-display font-semibold text-cyan tabular">{best && amount
      ? `${amount.value}${amount.suffix ? ' ' + amount.suffix : ''}${unit === 'lbs' && best.reps ? ' × ' + best.reps : ''}` : '—'}</span>
  </div>;
};

const SessionSetRow: React.FC<SetRowProps> = ({ slot, result, previous, disabled, finished, recommended, onSave }) => {
  const weighted = slot.unit === 'lbs';
  const initialWeight = String(result?.current_weight ?? (weighted
    ? slot.targetWeight ?? previous?.current_weight ?? ''
    : (slot.amrap ? previous?.current_weight : slot.repsLow ?? previous?.current_weight) ?? ''));
  const initialReps = String(result ? result.actual_reps ?? '' : (slot.amrap ? previous?.actual_reps : slot.repsLow ?? previous?.actual_reps) ?? '');
  const [weight, setWeight] = useState(initialWeight);
  const [reps, setReps] = useState(initialReps);
  const initialRir = normalizeRir(result?.rir);
  const [rir, setRir] = useState(initialRir);
  const supportsRir = slot.unit !== 'seconds';
  useEffect(() => { setRir(initialRir); }, [initialRir]);
  // Only reset when this slot's recorded values or initial suggestion change.
  useEffect(() => { setWeight(initialWeight); setReps(initialReps); }, [initialWeight, initialReps]);
  const amount = Number(weight);
  const count = Number(reps);
  const valid = weight.trim() !== '' && Number.isFinite(amount) && amount >= (weighted ? 0 : 1) &&
    amount <= 9999.99 && (weighted ? (reps.trim() !== '' && Number.isInteger(count) && count >= 1 && count <= 10000) : Number.isInteger(amount));
  const dirty = !result || Number(result.current_weight) !== amount || (weighted && result.actual_reps !== count) || (supportsRir && rir !== initialRir);
  const label = slot.setType === 'top' ? 'Top' : slot.setType === 'backoff' ? 'Back-off' : 'Set';
  const target = [setTargetLabel(slot), weighted && slot.targetWeight != null ? formatLoadTarget(slot.exerciseName, slot.targetWeight) : null].filter(Boolean).join(' · ');
  return (
    <div className={cn('min-w-0 rounded-md border p-2 sm:p-3 space-y-2', result ? 'border-cyan/35 bg-cyan/5' : recommended ? 'border-cyan/50' : 'border-border/60')}>
      <div className="flex justify-between gap-2">
        <div className="min-w-0 break-words">
          <div className="text-sm font-semibold">{label} {slot.setIndex} <span className="text-xs font-normal text-muted-foreground">· {target}</span></div>
          {previous && <p className="text-xs text-muted-foreground">Previous: {weighted
            ? `${previous.current_weight} lbs × ${previous.actual_reps ?? '?'}`
            : `${previous.current_weight} ${slot.unit === 'seconds' ? 'sec' : 'reps'}`}{previous.rir != null && supportsRir ? ` · ${previous.rir === 4 ? '4+' : previous.rir} RIR` : ''}</p>}
        </div>
        {result && <Check size={16} className="text-cyan shrink-0" aria-label="Logged" />}
      </div>
      <div className={cn('grid gap-2 items-end', weighted ? 'grid-cols-2' : 'grid-cols-1')}>
        <div className="min-w-0">
          <label className="text-xs text-muted-foreground">{weighted ? weightLabel(slot.exerciseName) : slot.unit === 'seconds' ? 'Seconds' : 'Reps'}</label>
          <Input type="number" inputMode={weighted ? 'decimal' : 'numeric'} step={weighted ? 'any' : 1} min={weighted ? 0 : 1}
            aria-label={`${slot.exerciseName} ${label} ${slot.setIndex} ${weighted ? 'weight' : slot.unit}`}
            value={weight} disabled={finished || disabled} onChange={e => setWeight(e.target.value)} className="h-11 mt-1 tabular" />
        </div>
        {weighted && <div className="min-w-0">
          <label className="text-xs text-muted-foreground">Actual reps</label>
          <Input type="number" inputMode="numeric" min={1} step={1}
            aria-label={`${slot.exerciseName} ${label} ${slot.setIndex} actual reps`}
            value={reps} disabled={finished || disabled} onChange={e => setReps(e.target.value)} className="h-11 mt-1 tabular" />
        </div>}
      </div>
      {supportsRir && (finished ? (initialRir != null && <p className="text-xs text-cyan">{initialRir === 4 ? '4+' : initialRir} reps in reserve</p>)
        : <RirPicker value={rir} onChange={setRir} disabled={disabled} />)}
      {!finished && <div className="flex items-center gap-2">
        <Button size="lg" className="h-12 flex-1 min-w-0 bg-cyan text-background hover:bg-cyan-soft" disabled={disabled || !valid || !dirty}
          aria-label={`${result && !dirty ? 'Logged' : result ? 'Update' : 'Log'} ${slot.exerciseName} ${label} ${slot.setIndex}`}
          onClick={() => void onSave(slot, amount, weighted ? count : null, supportsRir ? rir : null)}>
          {result && !dirty ? <><Check size={14} className="mr-1" />Logged</> : result ? 'Update' : 'Log'}
        </Button>}
        {result && <Button variant="outline" size="icon" className="h-12 w-12 shrink-0" disabled={disabled}
          aria-label={`Undo ${slot.exerciseName} ${label} ${slot.setIndex}`}
          onClick={() => void onSave(slot, null, null, null)}><Undo2 size={16} /></Button>}
      </div>}
    </div>
  );
};

export const WorkoutSessionTracker: React.FC<{ planId: string; tier: WorkoutTier }> = ({ planId, tier }) => {
  const [date, setDate] = useState(todayKey);
  const [mode, setMode] = useState<'guided' | 'all'>('guided');
  const today = todayKey();
  const plans = useWorkoutExercises(planId, tier);
  const sessions = useWorkoutSessions(planId, tier);
  const session = sessions.data?.find(s => s.session_date === date);
  const unfinished = sessions.data?.find(s => !s.completed_at && s.session_date < today);
  const previousSession = sessions.data?.find(s => s.session_date < date);
  const results = useSessionResults(session?.id);
  const prior = useSessionResults(previousSession?.id);
  const start = useStartWorkoutSession(planId, tier);
  const save = useSaveWorkoutSet(planId, session?.id);
  const complete = useCompleteWorkoutSession(planId, tier, session?.id);
  const { data: userStats } = useUserStats();
  const busy = start.isPending || save.isPending || complete.isPending;
  const blocks = sessionBlocks(session?.plan_snapshot ?? plans.data ?? []);
  const slots = blocks.flatMap(block => block.sequence);
  const byKey = resultMap(results.data ?? []);
  const stats = sessionStats(slots, results.data ?? []);
  const finished = !!session?.completed_at;
  const rest = useRestTimer(session?.id);
  const completedKeys = new Set(byKey.keys());
  const [next, following] = remainingTrainingSteps(blocks, completedKeys);
  const isGuided = !!session && !finished && mode === 'guided';
  // Only review the most recent finished workout, never an old session or an
  // earlier workout while another session for this tier is active.
  const latestSession = sessions.data?.[0];
  const coachSource = date === today && latestSession?.completed_at && (!session || finished) ? latestSession : undefined;
  const coachPrior = coachSource ? sessions.data?.find(s => s.session_date < coachSource.session_date) : undefined;

  const saveSet = async (slot: PlannedSet, weight: number | null, reps: number | null, rir: number | null = null) => {
    if (busy) return;
    const alreadyLogged = completedKeys.has(slot.key);
    const loggedAt = Date.now();
    try {
      await save.mutateAsync({ slot, weight, reps, rir });
      // Edits never start another timer. Undo clears any outstanding guidance.
      if (weight === null) rest.clear();
      else if (!alreadyLogged) {
        const duration = restAfterCompletion(blocks, completedKeys, slot.key);
        if (duration !== null) rest.start(duration, loggedAt);
        else rest.clear();
      }
    } catch { toast.error('Could not save set. Your input is still here; try again.'); }
  };
  const setFinished = async (value: boolean) => {
    try {
      await complete.mutateAsync(value);
      if (value) rest.clear();
      toast.success(value ? 'Workout saved' : 'Workout reopened');
    }
    catch { toast.error('Could not update workout'); }
  };

  if (sessions.isLoading || (session && results.isLoading) || (!session && plans.isLoading)) {
    return <p className="p-6 text-center text-muted-foreground">Loading workout…</p>;
  }
  if (sessions.isError || (session && results.isError) || (!session && plans.isError)) {
    return <Card className="p-4 space-y-3"><p className="text-sm">Could not load your workout. Nothing has been overwritten.</p>
      <Button variant="outline" onClick={() => { void sessions.refetch(); if (session) void results.refetch(); else void plans.refetch(); }}>Retry</Button></Card>;
  }

  return <div className="space-y-4">
    {!!sessions.data?.some(s => s.session_date !== today) && <div>
      <label htmlFor="session-date" className="text-xs text-muted-foreground">Recent workouts</label>
      <select id="session-date" className="w-full h-10 mt-1 rounded-md border border-input bg-background px-2 text-sm"
        disabled={busy} value={date} onChange={e => setDate(e.target.value)}>
        <option value={today}>Today · {today}</option>
        {sessions.data.filter(s => s.session_date !== today).map(s => <option key={s.id} value={s.session_date}>
          {s.session_date} · {s.completed_at ? 'Finished' : 'Unfinished'}
        </option>)}
      </select>
    </div>}
    {date !== today && <Button variant="outline" className="w-full" disabled={busy} onClick={() => setDate(today)}>Back to today</Button>}
    {date === today && unfinished && unfinished.id !== session?.id && <Button variant="outline" className="w-full" disabled={busy} onClick={() => setDate(unfinished.session_date)}>
      <RotateCcw size={14} className="mr-2" /> Resume unfinished workout · {unfinished.session_date}
    </Button>}
    <Card className="surface rounded-[3px] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div><p className="font-display text-xs text-cyan tracking-widest">{finished ? 'SESSION COMPLETE' : session ? 'SESSION IN PROGRESS' : 'WORKOUT PLAN'}</p>
          <p className="text-sm text-muted-foreground">{date}</p></div>
        <Dumbbell className="text-cyan" size={22} />
      </div>
      <div className="flex flex-wrap gap-2 justify-between items-end">
        <div><p className="text-xs text-muted-foreground">Sets logged</p><p className="text-2xl font-display font-bold tabular">{stats.completed}/{stats.total}</p></div>
        <div className="text-right"><p className="text-xs text-muted-foreground">Logged load × reps</p><p className="text-xl font-display font-bold tabular">{Math.round(stats.loadReps).toLocaleString()} lbs</p></div>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full bg-cyan transition-all" style={{ width: `${stats.total ? stats.completed / stats.total * 100 : 0}%` }} /></div>
      {!isGuided && <p className="text-xs text-muted-foreground">Volume uses the recorded load convention (e.g. weight per dumbbell). Bodyweight and timed sets are counted as sets, not load volume.</p>}
      {!session && <Button className="w-full" disabled={busy || slots.length === 0} onClick={async () => {
        try { await start.mutateAsync(date); } catch { toast.error('Could not start workout'); }
      }}><Play size={16} className="mr-2" />{start.isPending ? 'Starting…' : 'Start workout'}</Button>}
      {!session && !slots.length && <p className="text-sm text-muted-foreground">No exercises in this tier. Add them in Settings.</p>}
      {session && !isGuided && <p className="text-xs text-muted-foreground">Saved sessions use the routine from when you started.</p>}
    </Card>
    {coachSource && plans.data && !plans.isError && <WorkoutProgressionCoach
      key={coachSource.id} planId={planId} tier={tier} source={coachSource} previous={coachPrior} current={plans.data} busy={busy} />}
    {session && previousSession && prior.isError && <p className="text-xs text-muted-foreground">Previous-session results are unavailable. You can still log this workout.</p>}
    {session && !finished && <div className="flex gap-2">
      <Button variant={isGuided ? 'default' : 'outline'} className={cn('flex-1', isGuided && 'bg-cyan text-background hover:bg-cyan-soft')}
        disabled={busy} aria-pressed={isGuided} onClick={() => setMode('guided')}><Crosshair size={16} className="mr-2" />Guided</Button>
      <Button variant={!isGuided ? 'default' : 'outline'} className="flex-1"
        disabled={busy} aria-pressed={!isGuided} onClick={() => setMode('all')}><List size={16} className="mr-2" />All sets</Button>
    </div>}
    {session && !finished && next && <RestTimerPanel deadline={rest.deadline} remaining={rest.remaining}
      nextExercise={next.slot.exerciseName} disabled={busy} onExtend={rest.add30} onClear={rest.clear} />}
    {isGuided && next && (() => {
      const { slot, block, blockIndex, memberIndex } = next;
      const member = block.members[memberIndex];
      const exercise = member.exercise;
      const art = getExerciseArt(slot.exerciseName);
      const saved = member.sets.map(s => byKey.get(s.key)) as Array<StoredRecord | undefined>;
      const groupNumber = blocks.slice(0, blockIndex + 1).filter(b => b.id).length;
      return <Card className="surface rounded-[3px] border-cyan/40 overflow-hidden">
        <div className="p-3 sm:p-4 space-y-3">
          <div className="flex gap-3 items-center">
            {art && <img src={art} alt="" className="w-16 h-14 sm:w-24 sm:h-16 shrink-0 object-cover rounded-sm" />}
            <div className="min-w-0 break-words">
            <p className="font-display text-xs tracking-widest text-cyan">{block.id
              ? `SUPERSET ${groupNumber} · ROUND ${slot.round}/${block.rounds} · EXERCISE ${memberIndex + 1}/${block.members.length}`
              : `EXERCISE ${blockIndex + 1}/${blocks.length} · SET ${slot.round}/${member.sets.length}`}</p>
            <h2 className="font-display text-xl sm:text-2xl font-bold mt-1">{slot.exerciseName}</h2>
            {block.id && <p className="text-sm text-muted-foreground mt-1">Alternate with {block.members.filter(m => m.exercise.id !== slot.exerciseId).map(m => m.exercise.exercise_name).join(' + ')}</p>}
            </div>
          </div>
          {exercise.notes && <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">{exercise.notes}</p>}
          <SessionSetRow key={session.id + ':' + slot.key} slot={slot} previous={priorResult(slot, prior.data ?? [])}
            disabled={busy || (!!previousSession && prior.isLoading)} finished={false} recommended onSave={saveSet} />
          <details className="rounded-md border border-border/50 p-2">
            <summary className="py-3 cursor-pointer text-sm text-muted-foreground">Personal best &amp; strength rating</summary>
            <div className="space-y-2"><ExerciseBest name={exercise.exercise_name} unit={slot.unit} />
              <CardRating exerciseName={exercise.exercise_name} unit={slot.unit} records={saved} userStats={userStats} /></div>
          </details>
          {block.restSeconds != null && <p className="text-xs text-muted-foreground flex items-center gap-1"><Timer size={14} /> {block.id ? 'After round' : 'After set'}: {formatRest(block.restSeconds)}</p>}
          {rest.deadline === null && <Button variant="outline" className="w-full" disabled={busy} onClick={() => rest.start(block.restSeconds && block.restSeconds > 0 ? block.restSeconds : 90)}>
            <Timer size={15} className="mr-2" />Start {formatRest(block.restSeconds && block.restSeconds > 0 ? block.restSeconds : 90)} rest manually
          </Button>}
          {following && <div className="border-t border-border/50 pt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <ArrowRight size={15} className="text-cyan shrink-0" /><span>After this: <strong className="text-foreground">{following.slot.exerciseName}</strong> · {setTargetLabel(following.slot)}</span>
          </div>}
          <p className="text-xs text-muted-foreground">Need to change the order? Open All sets and log any set.</p>
        </div>
      </Card>;
    })()}
    {isGuided && !next && <Card className="surface p-4 border-cyan/30">
      <p className="font-display font-semibold text-cyan">ALL SETS LOGGED</p>
      <p className="text-sm text-muted-foreground mt-1">Finish your workout below, or open All sets to review and correct any result.</p>
    </Card>}
    {!isGuided && blocks.map((block, bi) => <section key={block.id ?? block.members[0].exercise.id} className={cn('space-y-3', block.id && 'rounded-lg border border-cyan/30 bg-cyan/5 p-2 sm:p-3')}>
      {block.id && <header><p className="font-display text-sm tracking-widest text-cyan">SUPERSET {blocks.slice(0, bi + 1).filter(b => b.id).length} · {block.rounds} rounds</p>
        <p className="text-xs text-muted-foreground">Alternate exercises each round. Log in any order.</p></header>}
      {block.restSeconds != null && <p className="text-xs text-cyan flex items-center gap-1"><Timer size={14} /> Rest {block.id ? 'after round' : 'after set'}: {formatRest(block.restSeconds)}</p>}
      {block.members.map(({ exercise, sets }) => {
        const art = getExerciseArt(exercise.exercise_name);
        const saved = sets.map(s => byKey.get(s.key)) as Array<StoredRecord | undefined>;
        return <Card key={exercise.id} className="surface rounded-[3px] overflow-hidden">
          <div className="flex items-center gap-3 p-3 border-b border-border/50">
            {art ? <img src={art} alt="" loading="lazy" className="h-14 w-20 object-cover rounded-sm" /> : <Dumbbell className="text-cyan" size={24} />}
            <div className="min-w-0"><h3 className="font-display font-semibold">{exercise.exercise_name}</h3><p className="text-xs text-muted-foreground">{sets.length} working sets</p></div>
          </div>
          <div className="p-2 sm:p-3 space-y-2">
            {exercise.notes && <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">{exercise.notes}</p>}
            <ExerciseBest name={exercise.exercise_name} unit={sets[0]?.unit ?? 'lbs'} />
            <CardRating exerciseName={exercise.exercise_name} unit={sets[0]?.unit ?? 'lbs'} records={saved} userStats={userStats} />
            {session ? sets.map(slot => <SessionSetRow key={session.id + ':' + slot.key} slot={slot} result={byKey.get(slot.key)}
              previous={priorResult(slot, prior.data ?? [])} disabled={busy || (!!previousSession && prior.isLoading)}
              finished={finished} recommended={!finished && slot.key === next?.slot.key} onSave={saveSet} />)
              : sets.map(slot => <p key={slot.key} className="text-sm text-muted-foreground">{slot.setType === 'top' ? 'Top' : slot.setType === 'backoff' ? 'Back-off' : 'Set'} {slot.setIndex} · {setTargetLabel(slot)}{slot.targetWeight != null && slot.unit === 'lbs' ? ` · ${formatLoadTarget(slot.exerciseName, slot.targetWeight)}` : ''}</p>)}
          </div>
        </Card>;
      })}
    </section>)}
    {session && (finished
      ? <Button variant="outline" className="w-full" disabled={busy} onClick={() => void setFinished(false)}>Reopen workout</Button>
      : stats.completed === stats.total && stats.total > 0
        ? <Button className="w-full" disabled={busy} onClick={() => void setFinished(true)}>Finish workout</Button>
        : <AlertDialog>
            <AlertDialogTrigger asChild><Button className="w-full" disabled={busy || stats.completed === 0}>Finish partial workout</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Finish with {stats.total - stats.completed} sets unlogged?</AlertDialogTitle>
                <AlertDialogDescription>Your logged sets will be kept. Unlogged sets won't count as completed. You can reopen the workout later.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Keep training</AlertDialogCancel><AlertDialogAction onClick={() => void setFinished(true)}>Finish workout</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>)}
  </div>;
};
