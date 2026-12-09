# Test checklist

✅ = checked by Claude on 9 Dec 2026 in a desktop browser at iPhone size (375 × 812) and with the automated tests.
📱 = needs the real iPhone; please tick these yourself.

## Data survives
- ✅ Workout in progress survives a page reload (all 23 ticked sets and the running rest timer came back).
- ✅ Finished workout appears in History; next workout in the rotation moves on (A → B).
- 📱 Close the app completely (swipe up), reopen: workout in progress is still there.
- 📱 Restart the phone, reopen: history still there.

## Offline
- ✅ With the server switched off, the app still opened from its offline cache with all data.
- 📱 Airplane mode → open the app from the home screen → log a full workout → finish. Turn airplane mode off → (with sync on) "Synced" appears.

## Export → wipe → import
- ✅ Snapshot → wipe everything → import: identical data (same records, same edit times).
- ✅ Importing the same backup twice adds nothing (0 new, 0 updated).
- ✅ CSV export: one row per set and per cardio entry.
- 📱 Save backup → Save to Files works from the Share sheet; Import backup reads it back.

## Sync (tested against a local fake of GitHub's API with the same rules)
- ✅ Device 1 uploads; device 2 (empty) downloads all 24 records.
- ✅ Both devices change something without syncing (new cardio on each, one corrected set on one) → sync both, in either order → both identical, 26 records, no duplicates, the correction arrived.
- ✅ Two devices uploading at the same moment: GitHub's check refuses one, it re-merges and retries → nothing lost.
- ✅ The token never appears in the synced file.
- 📱 Real GitHub: set up the token (README → Sync setup) on phone and PC, log a set on the phone, "Sync now" on the PC → it appears.

## Training rules (node tools/test-logic.js — 40/40 pass) and storage + sync (node tools/test-sync.js — 23/23 pass)
- ✅ All sets at the top of the range → +2.5 kg, back to the bottom of the range.
- ✅ Not all at the top → same kg, +1 rep per set; fewer sets done than planned → no increase.
- ✅ Below the range twice → one step lighter.
- ✅ Bodyweight at the top → +2.5 kg added or harder variation (archer).
- ✅ Progression off → repeats last time. Light day / deload → half the sets, same kg. A light session does not lower the next target.
- ✅ Big drop warning (≥20 % fewer reps), stall warning (3 sessions), early-deload advice (two sessions in a row lower).
- ✅ Weekly sets: direct 1, indirect 0.5, warm-ups excluded, only this week.
- ✅ Deload due after 5 training weeks; cleared after a deload session.
- ✅ Rotation A → B → C → A.
- ✅ v1.1 (after the ChatGPT audit): weighted bodyweight below range twice → less added kg; heavier-with-fewer-reps is not a "drop"; fewer sets never "better"; back-off sets not main sets; light/deload effort also with progression off and on first sessions; swapped variation keeps a next target; deload sets not counted weekly; one exercise lower twice → warning.
- ✅ Storage: a failed save never shows as saved; a failed edit keeps the old value.
- ✅ Sync: same-time edits converge (other version logged), 45-min clock skew handled, set logged during an upload is synced, simultaneous uploads lose nothing, token only goes to api.github.com.
- ✅ Malicious backup / plan file: imported in the browser and every screen opened (home, history ×3, session, summary, exercise, settings, plan editor, workout) → nothing executed. Same tests fail on v1.0 code (15 of 23), so they really catch the bugs.

## Rest timer
- ✅ Starts after ✓ with the exercise's rest (30 s after the first of a superset, full rest after the last); −15 / +15 / ✕ work.
- 📱 Beep at 0:00 with the app open (Start and every ✓ unlock sound directly in the tap — the audit's iOS concern; still needs a real-iPhone check).
- 📱 Lock the phone during rest, unlock after it ended: timer shows the overtime (e.g. "+0:12") — no beep while locked (iPhone limit).
- 📱 Screen stays awake during the workout (iOS 18.4+).

## Screens
- ✅ Home, workout, summary, history (workouts / exercises / cardio), exercise detail, settings, plan editor (change exercise + sets, add exercise, save, reset to starter), cardio entry (decimal comma accepted).
- ✅ 70 of 71 demo links return the page; exrx.net (archer pull-up) blocks automated checks but opens in a browser.
