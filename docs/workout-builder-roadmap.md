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

## Next slice: session and individual sets
- Create a session with a snapshot of the selected tier and ordered groups. Each scheduled set has a stable ID, set type, round and planned target, with independent actual weight/reps and status.
- Do not invent multiple historical sets from one legacy summary record. Retain historical rows as legacy summaries; use a compatibility layer for PRs, ratings and history. Explicitly distinguish full session logs from summaries.
- Use RLS for session and set ownership; persist per-set changes idempotently, and restore interrupted sessions. Actual reps remain editable even for fixed targets.
- Supersets follow round order with unequal set counts handled by skipping completed members. Rest begins after the final member of a round. Logging out of order remains possible.
- Update read-only API plan/session/history/export payloads and progress calculations; never double count compatibility data.

## Later
- Suggest double-progression targets from comparable completed sets, with user acceptance before updating plans.
- Add optional RIR, warmups, timers, estimated session time, and reliable volume/progression views.

## Acceptance and regression tests
- Existing tiers and independent exercises still render; create/unpair stays scoped to the selected day and tier.
- Group order and member order are stable; deleting one member leaves a standalone exercise.
- Changing a plan does not rewrite completed sessions or PR history.
- A top set plus three backoff sets can record four independent actuals; reloading restores the same results.
- Superset rounds can be logged independently, including unequal set counts, without duplicate sets or lost records.
- Test bodyweight, assisted, timed, and dumbbell units; preserve existing strength rating semantics and local date boundaries.
