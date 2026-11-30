# Configurable workout builder and session tracking

## Product intent
Keep the existing day/tier rotation, exercise catalog and strength ratings. Allow any user to build and adjust workouts without code or database edits. Plan targets must be separate from completed results.

## First slice: superset plan metadata
- Pair two standalone exercises within one day and tier, display a grouped block in the editor and logger, and unpair in one action.
- The block uses the position of its earliest exercise; members retain relative order. A lone remaining member is standalone.
- Existing exercises remain standalone; existing workout records are unchanged.
- The plan API exposes the nullable group ID. No per-set logs or timer yet.
- Deploy the additive database migration before enabling the updated client.

## Second slice: routine editor
- Optional top/standard and back-off targets in lbs, using existing exercise load conventions; optional rest and technique notes. These are displayed in the existing logger, not written as actual results.
- Move standalone or superset blocks up/down and reorder members within the group. Persist full tier order atomically using owner-checked invoker RPCs.
- Copy another tier into an empty tier without overwriting any prescriptions; copies are independently editable.
- Superset rest is the longest specified member rest, after the round only. Zero is explicit and null is unspecified.
- Deploy the additive targets/RPC migration before the client.

## Remaining routine-editor improvements
- Reorder blocks and exercises, duplicate days/tiers, edit notes and exercise variants.
- Add optional load targets for top and backoff sets, distinguish total vs per-dumbbell load, bodyweight, assistance and tempo/negative reps.
- Support per-exercise or per-group rest targets. Validate ranges, counts and units.
- Save a session-only change or explicitly promote it to the reusable routine.

## Third slice: session and individual sets
- A session freezes the selected day/tier and date. Each prescribed set has a stable exercise/type/index slot. Actuals use the existing workout_records table, linked to the session; the legacy rows remain untouched.
- Start/resume, log/edit/undo each set, finish with partial completion or reopen. A same-day tier reuses its session. Prior comparable individual results prefill where no target exists.
- Keep existing strength ratings and progress calculations over actual records. API/export distinguishes individual rows from legacy summaries; weekly API count remains training days.
- Recorded-load volume follows existing load conventions, excluding bodyweight and timed sets; it is not a reconstructed total for historic workouts.
- Additive migration creates sessions and slot identity plus owner-checked RPCs. Deploy before the new logger.
- Guided next-set order, timers, structured assistance, RIR, and mid-session plan edits are not included yet.

## Fourth slice: guided training and rest
- Guided mode shows one recommended unfinished slot at a time in frozen round-robin order. All sets remains available for manual ordering, correction and undo; completed sessions show the overview.
- Start an optional prescribed rest only after a newly saved set closes its round (standalone sets are one-member rounds). Do not start on edits, partial rounds, or after the final working set. Unspecified or zero rest never starts automatically.
- Display an optional manual rest, extend by 30 seconds, skip, or continue. A per-session local deadline catches up when the browser is suspended or reopened. No reliable background audio/lock-screen notification is promised; the timer is device-local.
- No new database schema required. Completed sets remain the source of truth for advancement, including out-of-order logging.

## Further session refinements
- Create a session with a snapshot of the selected tier and ordered groups. Each scheduled set has a stable ID, set type, round and planned target, with independent actual weight/reps and status.
- Do not invent multiple historical sets from one legacy summary record. Retain historical rows as legacy summaries; use a compatibility layer for PRs, ratings and history. Explicitly distinguish full session logs from summaries.
- Use RLS for session and set ownership; persist per-set changes idempotently, and restore interrupted sessions. Actual reps remain editable even for fixed targets.
- Supersets follow round order with unequal set counts handled by skipping completed members. Rest begins after the final member of a round. Logging out of order remains possible.
- Update read-only API plan/session/history/export payloads and progress calculations; never double count compatibility data.

## Fifth slice: progression coaching
- Review the latest finished session for the selected day/tier, after finishing or before starting a new workout. Standard, top and back-off phases are independent; compare only full phases at a uniform prescribed load.
- Rep range: every set at the ceiling suggests a small increase. Fixed rep target: require two comparable sessions exceeding it by at least two reps. Repeat misses in at least half the sets in two comparable sessions suggest a small reduction. Otherwise hold. An unconfigured load may be initialized from a complete phase meeting its rep floor.
- Skip unsupported modes (bodyweight, timed, assisted/negative, AMRAP), partial or mixed-load phases, stale or changed routines. Compare frozen structure, not imagined historical sets. Do not infer RIR from reps.
- User reviews each proposed change, may adjust a small equipment-compatible increment (up to 10%), and explicitly confirms it. Recheck the latest session, actuals and plan at apply time and guard the row update with updated_at; RLS remains in force. No database migration or historical changes.

## Sixth slice: Paste Workout
- Paste a supported one-exercise-per-line text format from ChatGPT or notes. Validate every nonblank line and preview sets, loads, notes, supersets, and additions/updates/removals before confirming.
- Append by default, or explicitly replace the selected tier; update exact matching names in place, never modify another tier or historical session/record. Reject duplicates and stale previews. Use a single owner-checked atomic RPC with a new migration.
- The importer is deterministic, not an arbitrary-prose AI interpreter. Copy the formatting prompt or load the current routine as text; edit and review again before saving.

## Seventh slice: effort-aware training and mobile-first polish
- Optional per-set RIR, 0–4+; no default and no effort inferred for older sets. Tap the same value to clear. Timed work has no RIR control. Reps-only work can record it but load coaching remains limited to weighted phases.
- A range topped at 0–1 recorded RIR holds the load. A fixed target can increase after two comparable sessions meeting the target with final-set RIR at least 2 and no recorded near-limit sets. Existing missing-RIR results fall back to the rep-based rule with an explicit caveat. Misses with known reserve do not trigger automatic reduction advice.
- Optional equipment increment per exercise, with the existing 10% bound; copied into new tiers. Current routine imports preserve increments on matched exercises; the text format does not yet include increments.
- Mobile: compact guided cards, actuals and effort above optional ratings, full-width log buttons, larger inputs/touch controls, safe-area-aware padding, wrapping and scrollable confirmation dialogs. Keep the all-sets view editable.
- Apply the effort migration using the project's Lovable/Drizzle pipeline (mirrored under Supabase migrations), then refresh PostgREST. Redeploy the read-only api edge function to expose RIR in API history.

- CI phone-width Chromium/WebKit checks and a physical iPhone acceptance checklist in docs/mobile-workout-checklist.md. Treat these as a gate for future workout work.

## Later
- Add warmups, estimated session time, and reliable volume/progression views.

## Acceptance and regression tests
- Existing tiers and independent exercises still render; create/unpair stays scoped to the selected day and tier.
- Group order and member order are stable; deleting one member leaves a standalone exercise.
- Changing a plan does not rewrite completed sessions or PR history.
- A top set plus three backoff sets can record four independent actuals; reloading restores the same results.
- Superset rounds can be logged independently, including unequal set counts, without duplicate sets or lost records.
- Test bodyweight, assisted, timed, and dumbbell units; preserve existing strength rating semantics and local date boundaries.
