import { unitFor, weightLabel, allowsBodyweight } from './recordMath.ts';
import { formatLoadTarget } from './routineTargets.ts';
import { groupWorkoutExercises } from './workoutGroups.ts';

export interface ImportedExercise {
  exercise_name: string;
  sets: number;
  reps: number;
  reps_high: number | null;
  rep_type: 'fixed' | 'amrap';
  backoff_sets: number | null;
  backoff_reps: number | null;
  backoff_reps_high: number | null;
  target_weight: number | null;
  backoff_target_weight: number | null;
  rest_seconds: number | null;
  notes: string | null;
  superset_key: string | null;
}
export interface ImportIssue { line: number; message: string }
export interface ParsedWorkout { exercises: ImportedExercise[]; issues: ImportIssue[] }
export type ImportMode = 'append' | 'replace';
export interface ExistingExercise {
  id: string; exercise_name: string; updated_at: string;
}

export const WORKOUT_EXAMPLE = [
  'Bench Press: 1x5 @ 170 lbs; backoff 3x9-11 @ 145 lbs; rest 180s',
  'Incline Dumbbell Bench: 3x8-10 @ 60 lbs each; rest 150s',
  'Assisted Dips: 2x6-10; rest 120s; notes: Light band assistance',
  '[A] Lateral Raise: 3x12-20 @ 15 lbs each; rest 90s',
  '[A] Barbell Curl: 3x8-10 @ 85 lbs; rest 90s',
  '[B] Skull Crushers: 3x9-12 @ 60 lbs; rest 90s',
  '[B] Hammer Curl: 3x10-12 @ 30 lbs each; rest 90s',
].join('\n');

export const IMPORT_PROMPT = [
  'Format my workout for Transform Me as plain text only, one exercise per line.',
  'Use Exercise name: sets x reps or rep-range @ weight lbs; backoff sets x reps @ weight lbs; rest 90s; notes: technique.',
  'Omit optional fields you do not know. Use @ 60 lbs each for per-dumbbell loads; omit load for rep-only or timed exercises. Use 3xAMRAP if appropriate.',
  'For supersets prefix each consecutive partner with the same label, e.g. [A] Exercise name: 3x10. Give each different superset its own letter. No separate headings, tables, or commentary.',
  'Put rest after each standalone set or completed superset round, as one number of seconds. Use notes for assistance, tempo and RIR. Keep exercise names consistent with my existing routine.',
  'Example:',
  WORKOUT_EXAMPLE,
].join('\n');

const key = (name: string) => name.trim().toLowerCase();
const aliases: Record<string, string> = {
  'bench': 'Bench Press', 'barbell bench': 'Bench Press', 'barbell bench press': 'Bench Press',
  'flat barbell bench press': 'Bench Press', 'flat bench press': 'Bench Press',
  'incline db': 'Incline Dumbbell Bench', 'incline db press': 'Incline Dumbbell Bench',
  'incline dumbbell press': 'Incline Dumbbell Bench', 'incline db bench press': 'Incline Dumbbell Bench',
  'incline dumbbell bench press': 'Incline Dumbbell Bench',
  'bb curl': 'Barbell Curl', 'barbell curls': 'Barbell Curl',
  'hammer curls': 'Hammer Curl', 'dumbbell hammer curls': 'Hammer Curl',
  'lateral raises': 'Lateral Raise', 'dumbbell lateral raise': 'Lateral Raise',
  'dumbbell lateral raises': 'Lateral Raise', 'db lateral raises': 'Lateral Raise',
  'skull crusher': 'Skull Crushers', 'pushups': 'Push-Ups', 'push-ups': 'Push-Ups',
};
const canonical = (name: string) => Object.prototype.hasOwnProperty.call(aliases, key(name)) ? aliases[key(name)] : name.trim();
function resolveName(raw: string, known: readonly string[], existing: readonly string[]): string {
  const exactExisting = existing.find(n => key(n) === key(raw));
  if (exactExisting) return exactExisting;
  const canonicalName = canonical(raw);
  const matching = existing.filter(n => key(canonical(n)) === key(canonicalName));
  // Do not choose between two potentially distinct existing variants.
  if (matching.length > 1) throw Error('Ambiguous exercise name; use the exact existing name.');
  return matching[0] ?? known.find(n => key(n) === key(canonicalName)) ?? canonicalName;
}

function parsePhase(input: string, name: string) {
  const normalized = input.trim().replace(/^(\d+)\s+sets?\s+of\s+/i, '$1 x ');
  const m = normalized.match(/^(\d+)\s*(?:sets?\s*)?[x×]\s*(AMRAP|\d+)(?:\s*[-–—]\s*(\d+))?\s*(reps?|seconds?|secs?|s)?(?:\s*@\s*(.+))?$/i);
  if (!m) throw Error('Use sets x reps, e.g. 3x8-10 @ 60 lbs.');
  const sets = Number(m[1]);
  const amrap = m[2].toUpperCase() === 'AMRAP';
  const reps = amrap ? 1 : Number(m[2]);
  const high = m[3] === undefined ? null : Number(m[3]);
  if (!Number.isInteger(sets) || sets < 1 || sets > 10 || reps < 1 || reps > 100 ||
      (high !== null && (amrap || high < reps || high > 100))) throw Error('Sets must be 1–10 and rep/time targets 1–100, with a valid range.');
  const unit = unitFor(name);
  if (m[4] && (m[4].toLowerCase().startsWith('s') !== (unit === 'seconds'))) throw Error('Rep/time unit does not match this exercise.');
  let weight: number | null = null;
  if (m[5]) {
    if (/^(bw|bodyweight)$/i.test(m[5].trim())) {
      if (unit === 'seconds' || (unit === 'lbs' && !allowsBodyweight(name))) throw Error('Bodyweight is not a supported load for this exercise.');
      if (unit === 'lbs') weight = 0;
    } else {
      const load = m[5].trim().match(/^(\d+(?:\.\d{1,2})?)\s*(?:lbs?|pounds?)?\s*(each|per dumbbell|total|added)?$/i);
      if (!load) throw Error('Use a single weight in lbs, not kg or a weight range.');
      if (unit !== 'lbs') throw Error('Omit weights for rep-only or timed exercises; put assistance in notes.');
      weight = Number(load[1]);
      if (weight > 9999.99 || (weight === 0 && !allowsBodyweight(name))) throw Error('Invalid load for this exercise.');
      if (load[2]) {
        const label = weightLabel(name).toLowerCase();
        const suffix = load[2].toLowerCase();
        const agrees = suffix === 'each' || suffix === 'per dumbbell' ? label.includes('per dumbbell')
          : suffix === 'added' ? label.includes('added') : !label.includes('per dumbbell') && !label.includes('added');
        if (!agrees) throw Error('The load convention does not match this exercise. Check the exercise name or weight.');
      }
    }
  }
  return { sets, reps, high, amrap, weight };
}

function parseRest(value: string): number {
  const m = value.trim().match(/^(?:(\d+)\s*(?:m|min|mins|minutes?)\s*)?(?:(\d+)\s*(?:s|sec|secs|seconds?))?$/i);
  const plain = /^\d+$/.test(value.trim()) ? Number(value.trim()) : null;
  const seconds = plain ?? (m && (m[1] || m[2]) ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : NaN);
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 3600) throw Error('Use a single rest duration, e.g. 90s or 2m 30s.');
  return seconds;
}

/** Deterministic line parser. Unknown lines are errors, never silently dropped. */
export function parseWorkout(text: string, known: readonly string[] = [], existing: readonly string[] = []): ParsedWorkout {
  const exercises: ImportedExercise[] = [];
  const issues: ImportIssue[] = [];
  if (text.length > 30000) return { exercises, issues: [{ line: 0, message: 'Paste at most 30,000 characters.' }] };
  const names = new Set<string>();
  const sourceLines: number[] = [];
  text.split(/\r?\n/).forEach((original, index) => {
    const line = index + 1;
    let raw = original.trim();
    if (!raw || /^\x60{3}(?:text|plaintext|markdown)?$/i.test(raw)) return;
    raw = raw.replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '').replace(/\*\*/g, '');
    try {
      const group = raw.match(/^\[([A-Za-z][A-Za-z0-9_-]{0,11})\]\s*/);
      const letter = group ? null : raw.match(/^([A-Za-z])\d+[.)]\s+/);
      const superset_key = (group?.[1] ?? letter?.[1])?.toUpperCase() ?? null;
      if (group || letter) raw = raw.slice((group ?? letter)![0].length);
      const split = raw.match(/^(.+?)\s*(?::|\s[-–—]\s)\s*(.+)$/);
      if (!split) throw Error('Start each line with an exercise name followed by a colon.');
      const name = resolveName(split[1].trim(), known, existing);
      if (!name || name.length > 120) throw Error('Exercise name must be 1–120 characters.');
      if (names.has(key(name))) throw Error('Duplicate exercise. Combine top/back-off sets on one line or use distinct variant names.');
      const parts = split[2].split(';').map(p => p.trim());
      const top = parsePhase(parts.shift() ?? '', name);
      let backoff: ReturnType<typeof parsePhase> | null = null;
      let rest: number | null = null;
      let notes: string | null = null;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (!p) throw Error('Empty optional field; remove the extra semicolon.');
        const back = p.match(/^back[\s-]?off(?:\s*:\s*|\s+)(.+)$/i);
        const restMatch = p.match(/^rest(?:\s*:\s*|\s+)(.+)$/i);
        const note = p.match(/^notes?(?:\s*:\s*|\s+)(.+)$/i);
        if (back) {
          if (backoff) throw Error('Only one back-off prescription per exercise.');
          backoff = parsePhase(back[1], name);
          if (backoff.amrap || top.amrap) throw Error('AMRAP plus back-off sets is not supported.');
        } else if (restMatch) {
          if (rest !== null) throw Error('Only one rest duration per exercise.');
          rest = parseRest(restMatch[1]);
        } else if (note) {
          notes = [note[1], ...parts.slice(i + 1)].join('; ').trim();
          if (notes.length > 2000) throw Error('Notes must be 2,000 characters or fewer.');
          break;
        } else throw Error('Unknown field. Use backoff, rest, or notes: (notes must be last).');
      }
      exercises.push({
        exercise_name: name, sets: top.sets, reps: top.reps, reps_high: top.high,
        rep_type: top.amrap ? 'amrap' : 'fixed', target_weight: top.weight,
        backoff_sets: backoff?.sets ?? null, backoff_reps: backoff?.reps ?? null,
        backoff_reps_high: backoff?.high ?? null, backoff_target_weight: backoff?.weight ?? null,
        rest_seconds: rest, notes, superset_key,
      });
      names.add(key(name)); sourceLines.push(line);
    } catch (error) { issues.push({ line, message: error instanceof Error ? error.message : 'Could not parse line.' }); }
  });
  const groups = new Map<string, number[]>();
  exercises.forEach((e, i) => { if (e.superset_key) groups.set(e.superset_key, [...(groups.get(e.superset_key) ?? []), i]); });
  for (const [label, indices] of groups) {
    if (indices.length < 2 || indices.some((i, n) => n > 0 && i !== indices[n - 1] + 1)) {
      issues.push({ line: sourceLines[indices[0]], message: 'Superset [' + label + '] needs at least two consecutive exercises.' });
    }
  }
  if (!exercises.length && !issues.length) issues.push({ line: 0, message: 'Paste at least one exercise.' });
  if (exercises.length > 40) issues.push({ line: 0, message: 'Import at most 40 exercises at a time.' });
  return { exercises, issues };
}

export function importDiff(incoming: readonly ImportedExercise[], existing: readonly ExistingExercise[], mode: ImportMode) {
  const incomingNames = new Set(incoming.map(e => key(e.exercise_name)));
  const existingNames = new Set(existing.map(e => key(e.exercise_name)));
  const matched = incoming.filter(e => existingNames.has(key(e.exercise_name))).map(e => e.exercise_name);
  return {
    added: incoming.filter(e => !existingNames.has(key(e.exercise_name))).map(e => e.exercise_name),
    updated: mode === 'replace' ? matched : [],
    removed: mode === 'replace' ? existing.filter(e => !incomingNames.has(key(e.exercise_name))).map(e => e.exercise_name) : [],
    conflicts: mode === 'append' ? matched : [],
    duplicateExisting: mode === 'replace' && existingNames.size !== existing.length,
  };
}

function phaseText(sets: number, low: number, high: number | null | undefined, amrap: boolean, load: number | null | undefined, name: string) {
  const count = amrap ? 'AMRAP' : String(low) + (high != null ? '-' + high : '');
  return sets + 'x' + count + (load != null ? ' @ ' + formatLoadTarget(name, load) : '');
}
export function formatImportPrescription(e: ImportedExercise) {
  return phaseText(e.sets, e.reps, e.reps_high, e.rep_type === 'amrap', e.target_weight, e.exercise_name)
    + (e.backoff_sets && e.backoff_reps ? '; backoff ' + phaseText(e.backoff_sets, e.backoff_reps, e.backoff_reps_high, false, e.backoff_target_weight, e.exercise_name) : '');
}

type Exportable = Omit<ImportedExercise, 'superset_key' | 'target_weight' | 'backoff_target_weight' | 'rest_seconds'> & {
  superset_group_id?: string | null; target_weight?: number | null; backoff_target_weight?: number | null; rest_seconds?: number | null;
};
export function formatWorkoutForPaste(exercises: readonly Exportable[]): string {
  let index = 0;
  return groupWorkoutExercises(exercises).flatMap(g => {
    const prefix = g.id ? '[G' + (++index) + '] ' : '';
    return g.exercises.map(e => prefix + e.exercise_name + ': ' + formatImportPrescription({
      ...e, superset_key: null, target_weight: e.target_weight ?? null, backoff_target_weight: e.backoff_target_weight ?? null, rest_seconds: e.rest_seconds ?? null,
    }) + (e.rest_seconds != null ? '; rest ' + e.rest_seconds + 's' : '')
      + (e.notes?.trim() ? '; notes: ' + e.notes.trim().replace(/\r?\n/g, ' ') : ''));
  }).join('\n');
}
