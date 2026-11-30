import React, { useState } from 'react';
import { ArrowLeft, ClipboardPaste, ClipboardCopy, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useImportWorkout, type WorkoutTier, type WorkoutExercise } from '@/hooks/useWorkoutPlans';
import { parseWorkout, importDiff, formatImportPrescription, formatWorkoutForPaste, IMPORT_PROMPT, WORKOUT_EXAMPLE, type ParsedWorkout, type ImportMode } from '../../supabase/functions/_shared/workoutImport';
import { groupWorkoutExercises, groupRestSeconds } from '../../supabase/functions/_shared/workoutGroups';
import { formatRest } from '../../supabase/functions/_shared/routineTargets';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

interface Props {
  planId: string; dayName: string; tier: WorkoutTier; existing: readonly WorkoutExercise[];
  catalog: readonly string[]; onClose: () => void;
}

export const PasteWorkout: React.FC<Props> = ({ planId, dayName, tier, existing, catalog, onClose }) => {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<ImportMode>('append');
  const [preview, setPreview] = useState<{ parsed: ParsedWorkout; existing: WorkoutExercise[] } | null>(null);
  const [error, setError] = useState('');
  const mutation = useImportWorkout();
  const { toast } = useToast();
  const tierLabel = tier === 'minimum' ? 'MED' : tier === 'good' ? 'Good' : 'Max';
  const diff = preview ? importDiff(preview.parsed.exercises, preview.existing, mode) : null;
  const ready = !!preview && !preview.parsed.issues.length && !!diff && !diff.conflicts.length && !diff.duplicateExisting;
  const groups = preview ? groupWorkoutExercises(preview.parsed.exercises.map(e => ({ ...e, superset_group_id: e.superset_key }))) : [];
  const setInput = (value: string) => { setText(value); setPreview(null); setError(''); };
  const review = () => {
    setError('');
    setPreview({ parsed: parseWorkout(text, catalog, existing.map(e => e.exercise_name)), existing: [...existing] });
  };
  const copy = async (value: string, message: string) => {
    try { await navigator.clipboard.writeText(value); toast({ title: message }); }
    catch { toast({ title: 'Clipboard unavailable', description: 'You can select and copy the example or current routine from the text field.', variant: 'destructive' }); }
  };
  const save = async () => {
    if (!ready || !preview || mutation.isPending) return;
    setError('');
    try {
      const count = await mutation.mutateAsync({ planId, tier, mode, exercises: preview.parsed.exercises,
        expected: preview.existing.map(e => ({ id: e.id, updated_at: e.updated_at })) });
      toast({ title: 'Workout imported', description: count + ' exercises saved to ' + tierLabel + '.' });
      onClose();
    } catch (err) {
      setError(err && typeof err === 'object' && 'message' in err ? String(err.message) : 'Could not import. Nothing was partially saved.');
      // A fresh review is required, especially if a concurrent edit invalidated the preview.
      setPreview(null);
    }
  };
  return <div className="workout-mobile min-h-screen bg-background pb-[calc(6rem_+_env(safe-area-inset-bottom))]">
    <header className="sticky top-0 z-40 bg-background/90 backdrop-blur border-b border-border/50">
      <div className="p-4 max-w-lg mx-auto flex items-center gap-3">
        <Button variant="ghost" size="icon" disabled={mutation.isPending} onClick={onClose} aria-label="Back to workout plan"><ArrowLeft size={20}/></Button>
        <div><h1 className="text-xl font-display font-bold">Paste Workout</h1><p className="text-sm text-muted-foreground">{dayName} · {tierLabel}</p></div>
      </div>
    </header>
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <Card className="p-4 space-y-3 border-cyan/25">
        <h2 className="font-display font-semibold flex items-center gap-2"><ClipboardPaste size={18} className="text-cyan"/> Import from ChatGPT or your notes</h2>
        <p className="text-sm text-muted-foreground">One exercise per line. Include optional weights, back-off sets, rest and technique notes. Matching bracket labels create a superset.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => setInput(WORKOUT_EXAMPLE)}>Load example</Button>
          <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => void copy(IMPORT_PROMPT, 'ChatGPT instructions copied')}><ClipboardCopy size={14} className="mr-1"/> Copy ChatGPT prompt</Button>
          {!!existing.length && <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => {
            setInput(formatWorkoutForPaste(existing)); setMode('replace');
          }}>Load current routine</Button>}
        </div>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium">Supported format</summary>
          <pre className="mt-2 p-2 rounded-md bg-muted whitespace-pre-wrap break-words text-xs">{WORKOUT_EXAMPLE}</pre>
          <p className="mt-2">Use lbs; rest in seconds or minutes; notes last. The importer flags unsupported lines rather than guessing.</p>
        </details>
        <label htmlFor="workout-paste" className="text-sm font-medium">Workout text</label>
        <textarea id="workout-paste" value={text} onChange={e => setInput(e.target.value)} rows={10} disabled={mutation.isPending}
          placeholder="Bench Press: 1x5 @ 170 lbs; backoff 3x9-11 @ 145 lbs; rest 180s"
          className="block w-full rounded-md border border-input bg-background px-3 py-2 text-base font-mono leading-relaxed"/>
        <Button className="w-full" disabled={!text.trim() || mutation.isPending} onClick={review}>Review workout</Button>
      </Card>
      {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
      {preview && <Card className="p-4 space-y-3">
        <h2 className="font-display font-semibold">Review import</h2>
        {!!preview.parsed.issues.length && <div role="alert" className="rounded-md border border-destructive/40 p-3 space-y-1">
          <p className="text-sm font-semibold text-destructive flex gap-2"><AlertCircle size={16}/>Fix these lines before importing</p>
          {preview.parsed.issues.map((issue, i) => <p key={i} className="text-xs">{issue.line ? 'Line ' + issue.line + ': ' : ''}{issue.message}</p>)}
        </div>}
        <p className="text-sm text-muted-foreground">{preview.parsed.exercises.length} exercises · {preview.parsed.exercises.reduce((n, e) => n + e.sets + (e.backoff_sets ?? 0), 0)} working sets · {groups.filter(g => g.id).length} supersets</p>
        {groups.map((g, i) => <div key={g.id ?? i} className={'p-3 rounded-md border space-y-2 ' + (g.id ? 'border-cyan/35 bg-cyan/5' : 'border-border/60')}>
          {g.id && <p className="text-xs font-display font-semibold text-cyan">SUPERSET {g.id}{groupRestSeconds(g.exercises) != null ? ' · Rest after round: ' + formatRest(groupRestSeconds(g.exercises)!) : ''}</p>}
          {g.exercises.map(e => <div key={e.exercise_name}>
            <p className="font-medium text-sm">{e.exercise_name}</p>
            <p className="text-sm text-muted-foreground">{formatImportPrescription(e)}</p>
            {!g.id && e.rest_seconds != null && <p className="text-xs text-muted-foreground">Rest: {formatRest(e.rest_seconds)}</p>}
            {e.notes && <p className="text-xs text-muted-foreground">{e.notes}</p>}
          </div>)}
        </div>)}
        <div className="space-y-2 border-t border-border/50 pt-3">
          <p className="text-sm font-medium">Save to {dayName} · {tierLabel}</p>
          <label className="flex min-h-11 gap-2 items-center text-sm"><input type="radio" name="import-mode" checked={mode === 'append'} disabled={mutation.isPending} onChange={() => setMode('append')} className="h-5 w-5 shrink-0"/> Append new exercises (keep existing)</label>
          <label className="flex min-h-11 gap-2 items-center text-sm"><input type="radio" name="import-mode" checked={mode === 'replace'} disabled={mutation.isPending} onChange={() => setMode('replace')} className="h-5 w-5 shrink-0"/> Replace this tier (update matching names and remove omitted exercises)</label>
          {diff && <>
            <p className="text-xs text-muted-foreground">{diff.added.length} added · {diff.updated.length} updated · {diff.removed.length} removed</p>
            {!!diff.updated.length && <p className="text-xs">Update: {diff.updated.join(', ')}</p>}
            {!!diff.removed.length && <p className="text-xs text-amber">Remove from routine: {diff.removed.join(', ')}</p>}
            {!!diff.conflicts.length && <p role="alert" className="text-xs text-destructive">Already in this tier: {diff.conflicts.join(', ')}. Choose Replace or edit the pasted text.</p>}
            {diff.duplicateExisting && <p role="alert" className="text-xs text-destructive">Resolve duplicate names in the existing tier before replacing.</p>}
          </>}
          <p className="text-xs text-muted-foreground">Other tiers, workout records and existing session snapshots stay unchanged. A session already started will continue using its original routine.</p>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild><Button className="w-full bg-cyan text-background hover:bg-cyan-soft" disabled={!ready || mutation.isPending}>{mutation.isPending ? 'Importing…' : 'Import workout'}</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>{mode === 'replace' ? 'Replace this workout tier?' : 'Append these exercises?'}</AlertDialogTitle>
              <AlertDialogDescription>{dayName} · {tierLabel}: {diff?.added.length ?? 0} added, {diff?.updated.length ?? 0} updated, {diff?.removed.length ?? 0} removed. Your completed and unfinished sessions are not changed.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction disabled={!ready || mutation.isPending} onClick={() => void save()}>Confirm import</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Card>}
    </div>
  </div>;
};
