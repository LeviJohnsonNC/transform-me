import { unitFor, type SetType, type Unit } from './recordMath.ts';
import { groupWorkoutExercises, groupRestSeconds } from './workoutGroups.ts';

export interface SessionExercisePlan {
  id: string;
  exercise_name: string;
  order_index: number;
  superset_group_id?: string | null;
  sets: number;
  reps: number;
  reps_high?: number | null;
  rep_type: string;
  backoff_sets?: number | null;
  backoff_reps?: number | null;
  backoff_reps_high?: number | null;
  target_weight?: number | null;
  backoff_target_weight?: number | null;
  rest_seconds?: number | null;
  progression_increment?: number | null;
  notes?: string | null;
}

export interface PlannedSet {
  key: string;
  exerciseId: string;
  exerciseName: string;
  setType: SetType;
  setIndex: number;
  round: number;
  unit: Unit;
  repsLow: number | null;
  repsHigh: number | null;
  amrap: boolean;
  targetWeight: number | null;
}

export interface SessionResult {
  session_exercise_id: string | null;
  set_type: string;
  set_index: number | null;
  exercise_name: string;
  current_weight: number;
  actual_reps: number | null;
  previous_best: number | null;
  previous_best_reps: number | null;
  rir?: number | null;
}

/** A missing effort estimate is unknown, never zero or a guessed value. */
export const normalizeRir = (value: number | null | undefined): number | null =>
  value != null && Number.isInteger(value) && value >= 0 && value <= 4 ? value : null;

export const setKey = (exerciseId: string, type: string, index: number) =>
  `${exerciseId}:${type}:${index}`;

export function plannedSets(exercise: SessionExercisePlan): PlannedSet[] {
  const hasBackoff = (exercise.backoff_sets ?? 0) > 0;
  const rows: PlannedSet[] = [];
  function append(type: SetType, count: number, low: number | null, high: number | null, amrap: boolean, target: number | null) {
    for (let i = 1; i <= count; i++) {
      rows.push({
        key: setKey(exercise.id, type, i), exerciseId: exercise.id, exerciseName: exercise.exercise_name,
        setType: type, setIndex: i, round: rows.length + 1, unit: unitFor(exercise.exercise_name),
        repsLow: low, repsHigh: high, amrap, targetWeight: target,
      });
    }
  }
  append(hasBackoff ? 'top' : 'standard', exercise.sets, exercise.reps, exercise.reps_high ?? null,
    exercise.rep_type === 'amrap', exercise.target_weight ?? null);
  if (hasBackoff) append('backoff', exercise.backoff_sets!, exercise.backoff_reps ?? null,
    exercise.backoff_reps_high ?? null, false, exercise.backoff_target_weight ?? null);
  return rows;
}

/** Frozen block/member order, with round-robin order available for unequal supersets. */
export function sessionBlocks(exercises: readonly SessionExercisePlan[]) {
  const ordered = [...exercises].sort((a, b) => a.order_index - b.order_index || a.id.localeCompare(b.id));
  return groupWorkoutExercises(ordered).map(group => {
    const members = group.exercises.map(exercise => ({ exercise, sets: plannedSets(exercise) }));
    const rounds = Math.max(...members.map(m => m.sets.length));
    const sequence: PlannedSet[] = [];
    for (let i = 0; i < rounds; i++) {
      for (const member of members) if (member.sets[i]) sequence.push(member.sets[i]);
    }
    return { id: group.id, members, rounds, sequence, restSeconds: groupRestSeconds(group.exercises) };
  });
}

export function resultMap(results: readonly SessionResult[]): Map<string, SessionResult> {
  const map = new Map<string, SessionResult>();
  for (const row of results) {
    if (row.session_exercise_id != null && row.set_index != null) map.set(setKey(row.session_exercise_id, row.set_type, row.set_index), row);
  }
  return map;
}

/** A prior slot matches by exercise name, set type and index, not by an ID that
 * may change when a tier is rebuilt. Legacy summary rows never fill slots. */
export function priorResult(slot: PlannedSet, results: readonly SessionResult[]): SessionResult | undefined {
  return results.find(r => r.session_exercise_id != null && r.exercise_name === slot.exerciseName &&
    r.set_type === slot.setType && r.set_index === slot.setIndex);
}

export function sessionStats(slots: readonly PlannedSet[], results: readonly SessionResult[]) {
  const byKey = resultMap(results);
  let completed = 0;
  let loadReps = 0;
  for (const slot of slots) {
    const row = byKey.get(slot.key);
    if (!row) continue;
    completed++;
    if (slot.unit === 'lbs' && row.actual_reps != null) loadReps += Number(row.current_weight) * row.actual_reps;
  }
  return { completed, total: slots.length, loadReps };
}

export function setTargetLabel(slot: PlannedSet): string {
  if (slot.amrap) return 'AMRAP';
  const count = slot.repsLow == null ? 'Open target' : slot.repsHigh != null && slot.repsHigh !== slot.repsLow
    ? `${slot.repsLow}–${slot.repsHigh}` : String(slot.repsLow);
  return slot.repsLow == null ? count : `${count} ${slot.unit === 'seconds' ? 'sec' : 'reps'}`;
}

export type SessionBlock = ReturnType<typeof sessionBlocks>[number];

export interface TrainingStep {
  slot: PlannedSet;
  block: SessionBlock;
  blockIndex: number;
  memberIndex: number;
}

/** All unfinished slots in the frozen round-robin order. Saved sets are skipped,
 * including sets the user logged ahead of schedule from the full workout. */
export function remainingTrainingSteps(blocks: readonly SessionBlock[], completedKeys: ReadonlySet<string>): TrainingStep[] {
  return blocks.flatMap((block, blockIndex) => block.sequence
    .filter(slot => !completedKeys.has(slot.key))
    .map(slot => ({ slot, block, blockIndex, memberIndex: block.members.findIndex(m => m.exercise.id === slot.exerciseId) })));
}

/** Called only after a new set has successfully persisted. Start a rest when
 * this completes its round, regardless of which member was logged last.
 * A completed session, an edit of an existing set, an unknown slot, and an
 * unfinished round never start a timer. Null and zero mean no auto rest. */
export function restAfterCompletion(
  blocks: readonly SessionBlock[],
  completedBefore: ReadonlySet<string>,
  loggedKey: string,
): number | null {
  if (completedBefore.has(loggedKey)) return null;
  const block = blocks.find(b => b.sequence.some(s => s.key === loggedKey));
  const slot = block?.sequence.find(s => s.key === loggedKey);
  if (!block || !slot || !block.restSeconds || block.restSeconds <= 0) return null;
  const after = new Set(completedBefore);
  after.add(loggedKey);
  if (!remainingTrainingSteps(blocks, after).length) return null;
  return block.sequence.filter(s => s.round === slot.round).every(s => after.has(s.key))
    ? block.restSeconds : null;
}
