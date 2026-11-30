import { unitFor, weightLabel } from './recordMath.ts';

export interface RoutineTargets {
  target_weight?: number | null;
  backoff_target_weight?: number | null;
  rest_seconds?: number | null;
}

export function formatLoadTarget(exerciseName: string, weight: number): string {
  const label = weightLabel(exerciseName);
  const suffix = label.includes('per dumbbell') ? ' each'
    : label.includes('both hands') ? ' total' : label.includes('Added') ? ' added' : '';
  return `${weight} lbs${suffix}`;
}

export function formatRoutineLoads(exerciseName: string, exercise: RoutineTargets & { backoff_sets?: number | null }): string | null {
  if (unitFor(exerciseName) !== 'lbs') return null;
  const labels: string[] = [];
  const hasBackoff = Boolean(exercise.backoff_sets && exercise.backoff_sets > 0);
  if (exercise.target_weight != null) labels.push(`${hasBackoff ? 'Top: ' : 'Target: '}${formatLoadTarget(exerciseName, exercise.target_weight)}`);
  if (hasBackoff && exercise.backoff_target_weight != null) labels.push(`Back-off: ${formatLoadTarget(exerciseName, exercise.backoff_target_weight)}`);
  return labels.join(' · ') || null;
}

export function formatRest(seconds: number): string {
  if (seconds === 0) return 'No rest';
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return [minutes ? `${minutes}m` : '', remainder ? `${remainder}s` : ''].filter(Boolean).join(' ');
}

export function validateRoutineTargets(exerciseName: string, targets: RoutineTargets): string | null {
  for (const weight of [targets.target_weight, targets.backoff_target_weight]) {
    if (weight != null && (!Number.isFinite(weight) || weight < 0 || weight > 10000)) return 'Target weight must be between 0 and 10,000 lbs.';
    if (weight != null && unitFor(exerciseName) !== 'lbs') return 'Use rep or time targets for this exercise.';
  }
  const rest = targets.rest_seconds;
  if (rest != null && (!Number.isInteger(rest) || rest < 0 || rest > 3600)) return 'Rest must be a whole number of seconds from 0 to 3,600.';
  return null;
}
