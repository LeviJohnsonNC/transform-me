// Pure shaping for the `api` edge function: workout_records rows in, training
// sessions out. Kept free of Deno and Supabase imports so vitest can run it.
//
// Legacy rows are representative summaries; session-linked rows are individual sets.
// The API retains its existing one-entry-per-local-training-day aggregation.

import { unitFor, type Unit } from './recordMath.ts';

export interface RecordRow {
  date_recorded: string;
  workout_plan_id: string;
  exercise_name: string;
  set_type: string | null;
  current_weight: number;
  actual_reps: number | null;
  previous_best: number | null;
  previous_best_reps: number | null;
  session_id?: string | null;
  session_exercise_id?: string | null;
  set_index?: number | null;
  rir?: number | null;
}

export interface SessionExercise {
  exercise: string;
  set_type: string;
  /** What `weight` measures: lbs, or a rep or second count. */
  unit: Unit;
  weight: number;
  reps: number | null;
  previous_best: { weight: number; reps: number | null } | null;
  is_pr: boolean;
  tracking_kind: 'legacy_summary' | 'individual_set';
  session_id: string | null;
  session_exercise_id: string | null;
  set_index: number | null;
  rir: number | null;
}

export interface Session {
  date: string;
  plan_days: string[];
  exercises: SessionExercise[];
}

export interface WeekSummary {
  /** Monday of the week, `YYYY-MM-DD`. */
  week_start: string;
  sessions: number;
  dates: string[];
}

/**
 * Whether this set beat the best logged on earlier days. Mirrors `isBetter` in
 * useWorkoutRecords: heavier wins, equal weight goes to more reps. A first-ever
 * set has nothing to beat, so it is not a PR.
 */
export const isPersonalRecord = (row: RecordRow): boolean => {
  if (row.previous_best === null) return false;
  const weight = Number(row.current_weight);
  const best = Number(row.previous_best);
  if (weight > best) return true;
  return weight === best && (row.actual_reps ?? 0) > (row.previous_best_reps ?? 0);
};

/** Rows grouped into one session per day, oldest first. */
export const groupSessions = (rows: RecordRow[], planNames: Record<string, string>): Session[] => {
  const byDate = new Map<string, RecordRow[]>();
  for (const row of rows) {
    const list = byDate.get(row.date_recorded) ?? [];
    list.push(row);
    byDate.set(row.date_recorded, list);
  }

  return [...byDate.keys()].sort().map((date) => {
    const dayRows = byDate.get(date)!;
    const planDays = [...new Set(dayRows.map((r) => planNames[r.workout_plan_id] ?? 'Unknown'))];
    return {
      date,
      plan_days: planDays,
      exercises: dayRows.map((r) => ({
        exercise: r.exercise_name,
        set_type: r.set_type || 'standard',
        unit: unitFor(r.exercise_name),
        weight: Number(r.current_weight),
        reps: r.actual_reps,
        previous_best:
          r.previous_best === null
            ? null
            : { weight: Number(r.previous_best), reps: r.previous_best_reps },
        is_pr: isPersonalRecord(r),
        tracking_kind: r.session_id ? 'individual_set' : 'legacy_summary',
        session_id: r.session_id ?? null,
        session_exercise_id: r.session_exercise_id ?? null,
        set_index: r.set_index ?? null,
        rir: r.rir ?? null,
      })),
    };
  });
};

const parseDay = (key: string): Date => new Date(`${key}T00:00:00Z`);
const formatDay = (d: Date): string => d.toISOString().slice(0, 10);

/** The Monday on or before `key`, both as `YYYY-MM-DD`. */
export const weekStart = (key: string): string => {
  const d = parseDay(key);
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - sinceMonday);
  return formatDay(d);
};

/**
 * Sessions per Monday-to-Sunday week, for every week touching `from`..`to`,
 * including weeks with none — a zero week is exactly what a check-in needs to
 * see.
 */
export const weeklySummary = (sessions: Session[], from: string, to: string): WeekSummary[] => {
  const weeks: WeekSummary[] = [];
  const end = parseDay(to);
  for (let d = parseDay(weekStart(from)); d <= end; d.setUTCDate(d.getUTCDate() + 7)) {
    weeks.push({ week_start: formatDay(d), sessions: 0, dates: [] });
  }
  const index = new Map(weeks.map((w) => [w.week_start, w]));
  for (const s of sessions) {
    const week = index.get(weekStart(s.date));
    if (!week) continue;
    week.sessions += 1;
    week.dates.push(s.date);
  }
  return weeks;
};

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** A valid `YYYY-MM-DD` that is a real calendar day. */
export const isDayKey = (value: string): boolean =>
  DAY_KEY.test(value) && formatDay(parseDay(value)) === value;

/** `key` shifted by `days`, as `YYYY-MM-DD`. */
export const addDays = (key: string, days: number): string => {
  const d = parseDay(key);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDay(d);
};

/**
 * The calendar day it is now in an IANA timezone, as `YYYY-MM-DD`, or null
 * when the zone is not one the runtime knows.
 */
export const dayInZone = (timeZone: string, now: Date = new Date()): string | null => {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return null;
  }
};
