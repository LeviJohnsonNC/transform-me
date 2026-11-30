// Local-only fixtures for browser tests. No production URL, credentials or data.
import { todayKey } from '@/lib/dates';
import { plannedSets, type SessionExercisePlan } from '../../supabase/functions/_shared/workoutSession';

type Row = Record<string, unknown>;
type Data = Record<string, Row[]>;
const base = { workout_plan_id: 'p1', tier: 'good', rep_type: 'fixed', reps_high: null,
  backoff_sets: null, backoff_reps: null, backoff_reps_high: null, backoff_target_weight: null,
  notes: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  progression_increment: null, superset_group_id: null };
const exercises = [
  { ...base, id: 'bench', exercise_name: 'Bench Press', order_index: 0, sets: 1, reps: 5,
    target_weight: 170, backoff_sets: 1, backoff_reps: 9, backoff_reps_high: 11, backoff_target_weight: 145, rest_seconds: 180 },
  { ...base, id: 'raise', exercise_name: 'Lateral Raise', order_index: 1, sets: 2, reps: 12, reps_high: 15,
    target_weight: 15, progression_increment: 1, superset_group_id: 'g1', rest_seconds: 90 },
  { ...base, id: 'curl', exercise_name: 'Hammer Curl', order_index: 2, sets: 2, reps: 8, reps_high: 10,
    target_weight: 30, superset_group_id: 'g1', rest_seconds: 90 },
  { ...base, id: 'plank', exercise_name: 'Plank', order_index: 3, sets: 1, reps: 60, target_weight: null, rest_seconds: 0 },
];
const today = todayKey();
const storageKey = 'transform-mobile-fixture-v1';
function initial(): Data {
  return {
    workout_plans: [{ id: 'p1', day_number: 1, day_name: 'Upper Push', user_id: 'fixture', created_at: '', updated_at: '' }],
    workout_exercises: structuredClone(exercises),
    workout_sessions: [{ id: 's1', workout_plan_id: 'p1', tier: 'good', session_date: today, completed_at: null,
      created_at: new Date().toISOString(), plan_snapshot: structuredClone(exercises) }],
    workout_records: [],
    user_stats: [{ user_id: 'fixture', gender: 'male', age: 35, bodyweight_lbs: 180, rating_scale: 'male' }],
  };
}
function read(): Data {
  const raw = localStorage.getItem(storageKey);
  return raw ? JSON.parse(raw) : initial();
}
function write(db: Data) { localStorage.setItem(storageKey, JSON.stringify(db)); }

class Query {
  private filters: ((row: Row) => boolean)[] = [];
  private sorts: Array<{ key: string; ascending: boolean }> = [];
  private low = 0;
  private high = Infinity;
  private patch: Row | undefined;
  private singleRow = false;
  constructor(private table: string) {}
  select(_columns?: string) { return this; }
  eq(key: string, value: unknown) { this.filters.push(row => row[key] === value); return this; }
  order(key: string, opts?: { ascending?: boolean }) { this.sorts.push({ key, ascending: opts?.ascending !== false }); return this; }
  limit(n: number) { this.high = this.low + n; return this; }
  range(from: number, to: number) { this.low = from; this.high = to + 1; return this; }
  update(patch: Row) { this.patch = patch; return this; }
  single() { this.singleRow = true; return this; }
  maybeSingle() { this.singleRow = true; return this; }
  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    const db = read();
    const rows = (db[this.table] ?? []).filter(row => this.filters.every(f => f(row)));
    if (this.patch) {
      for (const row of rows) Object.assign(row, this.patch, { updated_at: new Date().toISOString() });
      write(db);
    }
    rows.sort((a, b) => {
      for (const s of this.sorts) {
        const av = a[s.key], bv = b[s.key];
        const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
        if (cmp) return s.ascending ? cmp : -cmp;
      }
      return 0;
    });
    const page = rows.slice(this.low, this.high);
    return Promise.resolve({ data: structuredClone(this.singleRow ? page[0] ?? null : page), error: null }).then(onfulfilled, onrejected);
  }
}

export function seedCoach() {
  const db = initial();
  db.workout_sessions[0].completed_at = new Date().toISOString();
  db.workout_records = exercises.flatMap(e => plannedSets(e as SessionExercisePlan).map(slot => ({
    id: slot.key, session_id: 's1', session_exercise_id: e.id, set_type: slot.setType, set_index: slot.setIndex,
    exercise_name: slot.exerciseName, workout_plan_id: 'p1', date_recorded: today,
    current_weight: slot.targetWeight ?? slot.repsLow,
    actual_reps: slot.unit === 'lbs' ? slot.repsHigh ?? slot.repsLow : null,
    previous_best: null, previous_best_reps: null, rir: slot.unit === 'seconds' ? null : 2,
  })));
  write(db);
}

export const supabase = {
  auth: { getUser: async () => ({ data: { user: { id: 'fixture' } } }) },
  from: (table: string) => new Query(table),
  rpc: async (name: string, args: Row) => {
    const db = read();
    if (name === 'save_workout_session_set_with_rir') {
      const id = [args.p_session_id, args.p_exercise_id, args.p_set_type, args.p_set_index].join(':');
      db.workout_records = db.workout_records.filter(r => r.id !== id);
      const exercise = exercises.find(e => e.id === args.p_exercise_id);
      if (args.p_weight != null) db.workout_records.push({
        id, session_id: args.p_session_id, session_exercise_id: args.p_exercise_id, set_type: args.p_set_type,
        set_index: args.p_set_index, exercise_name: exercise?.exercise_name, workout_plan_id: 'p1', date_recorded: today,
        current_weight: args.p_weight, actual_reps: args.p_actual_reps, rir: args.p_rir,
        previous_best: null, previous_best_reps: null,
      });
    } else if (name === 'set_workout_session_completed') {
      db.workout_sessions[0].completed_at = args.p_completed ? new Date().toISOString() : null;
    } else if (name === 'reorder_workout_exercises') {
      (args.p_ordered_ids as string[]).forEach((id, i) => { const row = db.workout_exercises.find(e => e.id === id); if (row) row.order_index = i; });
    } else return { data: null, error: { message: 'Unsupported fixture RPC: ' + name } };
    write(db);
    return { data: null, error: null };
  },
};
