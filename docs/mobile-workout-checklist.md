# Mobile workout acceptance checklist

Mobile is the primary medium for Transform's workout experience. Do not ship new workout UI until its core flows pass narrow-screen checks.

## Automated
The CI mobile job renders real Records, guided/all-sets, settings, import, confirmation and progression components with an isolated local fixture. It uses Chromium and WebKit at 320, 375 and 430 CSS pixels, with touch enabled. It checks horizontal overflow, key 44px targets, 16px input text, persisted optional RIR after reload, guided superset/rest sequencing and the edit/reorder/preview/approval flows. No real credentials or backend writes are used. Fixture coverage does not replace migration integration tests.

## Physical iPhone / installed PWA
- Pick a day and tier, start a workout, log a set with 0 RIR, one with 2 and one with no effort estimate. Use numeric keyboards and confirm the screen does not zoom or hide the log action.
- Alternate superset partners, ensure rest starts after a round, lock phone for 30 seconds, reopen and check countdown.
- Switch Guided / All sets, correct an actual, clear a logged RIR by tapping its selected value and update. Check prior results and optional ratings.
- Finish a partial workout, review a proposed weight, cancel and approve separately. Confirm only future targets change.
- In Settings, edit a narrow-screen exercise, pair/unpair, reorder, import a long text workout and cancel/confirm the preview. Check the bottom action clears the home indicator and fixed navigation.
- Verify in Safari and Home Screen mode with keyboard up/down, display zoom and larger text. Background audio/lock-screen notifications are not promised.

## Design rules
- Primary set inputs/actions above optional ratings or large art. Log is full width on mobile.
- Optional inputs never block the normal workflow; no RIR preselection.
- 44px minimum height for primary controls; make narrow grids fit, allow text to wrap, use 16px input text to avoid Safari focus zoom.
- Safe-area-aware bottom padding and scrollable confirmation dialogs. Avoid sticky controls that obscure the software keyboard or fixed navigation.
- Test touch and keyboard accessibility without requiring real production data.
