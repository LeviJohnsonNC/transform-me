import { plannedSets, resultMap, sessionBlocks, type SessionExercisePlan, type SessionResult, type PlannedSet } from './workoutSession.ts';
import type { SetType } from './recordMath.ts';

export interface ProgressionEvidence {
  plan: readonly SessionExercisePlan[];
  results: readonly SessionResult[];
}
export type ProgressionKind = 'increase' | 'hold' | 'reduce' | 'baseline';
export type TargetColumn = 'target_weight' | 'backoff_target_weight';
export interface ProgressionReview {
  key: string;
  exerciseId: string;
  exerciseName: string;
  setType: SetType;
  column: TargetColumn;
  kind: ProgressionKind;
  currentWeight: number | null;
  observedWeight: number;
  reps: number[];
  low: number;
  high: number;
  suggestedWeight: number | null;
  reason: string;
}

/** A changed sequence, pairing, prescription, rest or technique makes the
 * source less comparable. Exclude load targets here: each set type checks
 * its own load separately, so accepting a top-set change doesn't invalidate
 * an independent back-off recommendation. */
export function routineStructure(plan: readonly SessionExercisePlan[]): string {
  return JSON.stringify(sessionBlocks(plan).map(block => block.members.map(({ exercise: e }) => [
    e.id, e.exercise_name, e.sets, e.reps, e.reps_high ?? null, e.rep_type,
    e.backoff_sets ?? 0, e.backoff_reps ?? null, e.backoff_reps_high ?? null,
    e.rest_seconds ?? null, e.notes ?? null, e.superset_group_id ?? null,
  ])));
}

function phaseSlots(exercise: SessionExercisePlan, type: SetType): PlannedSet[] {
  return plannedSets(exercise).filter(s => s.setType === type);
}

function observed(slots: readonly PlannedSet[], rows: readonly SessionResult[]) {
  const map = resultMap(rows);
  const actuals = slots.map(s => map.get(s.key));
  if (!slots.length || actuals.some(r => !r || r.actual_reps == null || !Number.isInteger(r.actual_reps) || r.actual_reps < 1)) return null;
  const first = Number(actuals[0]!.current_weight);
  if (!Number.isFinite(first) || first <= 0 || actuals.some(r => Number(r!.current_weight) !== first)) return null;
  return { weight: first, reps: actuals.map(r => r!.actual_reps!) };
}

/** Defaults are modest, in recorded pounds (per dumbbell where applicable).
 * The user can adjust for available equipment, within a 10% guardrail. */
export function suggestedIncrement(weight: number): number {
  return [5, 2.5, 1, 0.5, 0.25, 0.1].find(step => step <= weight * 0.05 + 1e-8) ?? 0;
}

const rounded = (value: number) => Math.round(value * 100) / 100;
export function validProgressionWeight(review: ProgressionReview, weight: number): boolean {
  if (!Number.isFinite(weight) || weight <= 0 || weight > 9999.99 || Math.abs(weight - rounded(weight)) > 1e-8) return false;
  if (review.kind === 'baseline') return weight === review.observedWeight;
  const from = review.currentWeight;
  if (from == null || from <= 0) return false;
  if (review.kind === 'increase') return weight > from && weight <= from * 1.1 + 1e-8;
  if (review.kind === 'reduce') return weight < from && weight >= from * 0.9 - 1e-8;
  return false;
}

const mostBelow = (reps: readonly number[], low: number) =>
  reps.filter(r => r < low).length >= Math.ceil(reps.length / 2);

/** Deterministic double progression, not a claim about recovery or RIR.
 * Only full, uniform-load phases with an explicit rep target are reviewed.
 * The source must be a finished session, enforced by the caller. */
export function reviewProgression(
  latest: ProgressionEvidence,
  current: readonly SessionExercisePlan[],
  previous?: ProgressionEvidence,
): ProgressionReview[] {
  const structure = routineStructure(latest.plan);
  if (structure !== routineStructure(current)) return [];
  const comparablePrevious = previous && routineStructure(previous.plan) === structure ? previous : undefined;
  const reviews: ProgressionReview[] = [];
  for (const exercise of latest.plan) {
    const live = current.find(e => e.id === exercise.id);
    if (!live || /\b(assist\w*|negative\w*|eccentric\w*)\b/i.test(exercise.exercise_name + ' ' + (exercise.notes ?? ''))) continue;
    const allSlots = plannedSets(exercise);
    for (const setType of [...new Set(allSlots.map(s => s.setType))]) {
      const slots = allSlots.filter(s => s.setType === setType);
      const slot = slots[0];
      if (!slot || slot.unit !== 'lbs' || slot.amrap || slot.repsLow == null || slot.repsLow < 1) continue;
      const low = slot.repsLow;
      const high = slot.repsHigh ?? low;
      if (high < low) continue;
      const column: TargetColumn = setType === 'backoff' ? 'backoff_target_weight' : 'target_weight';
      const target = slot.targetWeight;
      if ((live[column] ?? null) !== target || target === 0) continue;
      const actual = observed(slots, latest.results);
      if (!actual) continue;
      // If the user chose another weight, the prescribed-load phase is not
      // comparable. They can still change it directly in the routine editor.
      if (target != null && actual.weight !== target) continue;
      const priorExercise = comparablePrevious?.plan.find(e => e.id === exercise.id);
      const prior = priorExercise && (priorExercise[column] ?? null) === target
        ? observed(phaseSlots(priorExercise, setType), comparablePrevious!.results) : null;
      const priorAtTarget = prior?.weight === target ? prior : null;
      let kind: ProgressionKind = 'hold';
      let reason: string;
      let suggestedWeight: number | null = null;
      if (target == null) {
        if (!actual.reps.every(r => r >= low)) continue;
        kind = 'baseline';
        suggestedWeight = actual.weight;
        reason = 'Every set met the minimum reps at the same load. Save that load as your starting target.';
      } else if (high > low && actual.reps.every(r => r >= high)) {
        kind = 'increase';
        reason = 'Every planned set reached the top of the rep range at the prescribed load.';
      } else if (high === low && actual.reps.every(r => r >= high + 2) &&
          priorAtTarget?.reps.every(r => r >= high + 2)) {
        kind = 'increase';
        reason = 'All sets exceeded the fixed target by at least two reps in two comparable sessions.';
      } else if (mostBelow(actual.reps, low) && priorAtTarget && mostBelow(priorAtTarget.reps, low)) {
        kind = 'reduce';
        reason = 'At least half the sets missed the minimum reps in two comparable sessions. Consider a lighter target or review recovery and technique.';
      } else if (actual.reps.some(r => r < low)) {
        reason = 'Some sets missed the minimum. Keep the load for now and review rest, form and recovery.';
      } else if (high === low) {
        reason = 'Fixed rep target met. Keep this load unless you have clear evidence it is becoming easier.';
      } else {
        reason = 'Minimum reps met. Build toward the top of the range on every set before increasing weight.';
      }
      if (target != null && (kind === 'increase' || kind === 'reduce')) {
        const step = suggestedIncrement(target);
        const proposed = rounded(target + (kind === 'increase' ? step : -step));
        if (step > 0 && proposed > 0 && proposed <= 9999.99 && proposed !== target) suggestedWeight = proposed;
        else { kind = 'hold'; reason = 'No suitable small load adjustment is available. Review equipment and keep the current target for now.'; }
      }
      reviews.push({
        key: exercise.id + ':' + setType, exerciseId: exercise.id, exerciseName: exercise.exercise_name,
        setType, column, kind, currentWeight: target, observedWeight: actual.weight, reps: actual.reps,
        low, high, suggestedWeight, reason,
      });
    }
  }
  return reviews;
}
