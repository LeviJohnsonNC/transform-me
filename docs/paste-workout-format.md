# Paste Workout format

Settings → Weightlifting Plan → choose a day and tier → Paste Workout.

Each nonblank line contains an exercise name, colon, and one prescription:

    Bench Press: 1x5 @ 170 lbs; backoff 3x9-11 @ 145 lbs; rest 180s
    Incline Dumbbell Bench: 3x8-10 @ 60 lbs each; rest 150s
    Assisted Dips: 2x6-10; rest 120s; notes: Light band assistance
    [A] Lateral Raise: 3x12-20 @ 15 lbs each; rest 90s
    [A] Barbell Curl: 3x8-10 @ 85 lbs; rest 90s
    [B] Skull Crushers: 3x9-12 @ 60 lbs; rest 90s
    [B] Hammer Curl: 3x10-12 @ 30 lbs each; rest 90s

- Same bracket label on consecutive lines creates a superset; A1. / A2. prefixes are also accepted. Use a different label per group.
- x or ×, fixed reps, ranges, AMRAP, and "3 sets of 10" are supported.
- Optional load is in pounds, with the existing exercise load convention. Rep-only and timed exercises use rep/time targets; assistance and tempo belong in notes.
- Optional backoff and rest fields use semicolons. Notes must be last; use one rest duration per exercise (the longest member duration applies to the whole superset round).
- Unknown text, contradictory units, unsupported prescriptions, duplicate names and incomplete groups are errors; no partial import.
- Append keeps existing exercises and refuses conflicts. Replace updates matching names in place, removes omitted exercises from this tier only and adds new ones. Existing sessions are frozen and unchanged.
- The source text remains editable; review again after changes. Current routine can be loaded as text; multiline notes are flattened to one line.

Use Copy ChatGPT prompt to request compatible text without any API integration.
