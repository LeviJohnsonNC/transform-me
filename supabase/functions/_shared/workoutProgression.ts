import { plannedSets, resultMap, sessionBlocks, normalizeRir, type SessionExercisePlan, type SessionResult, type PlannedSet } from './workoutSession.ts';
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
  rir: Array<number | null>;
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
  return { weight: first, reps: actuals.map(r => r!.actual_reps!), rir: actuals.map(r => normalizeRir(r!.rir)) };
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

/** Deterministic double progression with optional self-reported effort, not an inference about recovery.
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
      const nearLimit = actual.rir.some(r => r != null && r <= 1);
      const priorNearLimit = priorAtTarget?.rir.some(r => r != null && r <= 1) ?? false;
      const comfortablyMet = (a: typeof actual) => a.reps.every(r => r >= low) && (a.rir[a.rir.length - 1] ?? -1) >= 2 && !a.rir.some(r => r != null && r <= 1);
      const missedWithReserve = (a: typeof actual) => a.reps.some((r, i) => r < low && (a.rir[i] ?? -1) >= 2);
      let kind: ProgressionKind = 'hold';
      let reason: string;
      let suggestedWeight: number | null = null;
      if (target == null) {
        if (!actual.reps.every(r => r >= low)) continue;
        kind = 'baseline';
        suggestedWeight = actual.weight;
        reason = 'Every set met the minimum reps at the same load. Save that load as your starting target.';
      } else if (high > low && actual.reps.every(r => r >= high)) {
        if (nearLimit) {
          reason = 'All sets reached the rep ceiling, but at least one was logged at 0–1 reps in reserve. Keep the load until it is more comfortable.';
        } else {
          kind = 'increase';
          reason = actual.rir[actual.rir.length - 1] != null
            ? 'Every set reached the rep ceiling, and the final set had at least two reps in reserve with no logged 0–1 RIR sets.'
            : 'Every set reached the rep ceiling. Final-set effort is unknown; confirm you had enough reserve before increasing.';
        }
      } else if (high === low && !nearLimit && !priorNearLimit && priorAtTarget &&
          ((actual.reps.every(r => r >= high + 2) && priorAtTarget.reps.every(r => r >= high + 2))
            || (comfortablyMet(actual) && comfortablyMet(priorAtTarget)))) {
        kind = 'increase';
        reason = comfortablyMet(actual) && comfortablyMet(priorAtTarget)
          ? 'Fixed targets met in two comparable sessions with at least two reps in reserve on both final sets and no logged 0–1 RIR sets.'
          : 'All sets exceeded the fixed target by at least two reps in two comparable sessions.';
      } else if (mostBelow(actual.reps, low) && priorAtTarget && mostBelow(priorAtTarget.reps, low)
          && !missedWithReserve(actual) && !missedWithReserve(priorAtTarget)) {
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
        const configured = live.progression_increment ?? null;
        const step = configured == null ? suggestedIncrement(target) : Number(configured);
        // Avoid proposing an equipment jump above the existing 10% guardrail.
        if (!Number.isFinite(step) || step <= 0 || step > target * 0.1 + 1e-8) {
          kind = 'hold';
          reason = 'The configured equipment increment exceeds a small safe adjustment for this load. Keep the target or review available increments.';
        } else {
        const proposed = rounded(target + (kind === 'increase' ? step : -step));
        if (step > 0 && proposed > 0 && proposed <= 9999.99 && proposed !== target) suggestedWeight = proposed;
        else { kind = 'hold'; reason = 'No suitable small load adjustment is available. Review equipment and keep the current target for now.'; }
        }
      }
      reviews.push({
        key: exercise.id + ':' + setType, exerciseId: exercise.id, exerciseName: exercise.exercise_name,
        setType, column, kind, currentWeight: target, observedWeight: actual.weight, reps: actual.reps, rir: actual.rir,
        low, high, suggestedWeight, reason,
      });
    }
  }
  return reviews;
}
