# Test checklist

## Your iPhone results (10 Dec 2026)
- 📱✅ Data survives, ticks, offline start, sync with GitHub, screen stays awake, exports.
- 📱✅ Beep at the end of rest (app open). No beep with the screen locked — iPhone limit, as expected.
- 📱⚠ Sound once stopped until the app was reopened → v1.2: the sound is rebuilt at the next tap (Start / ✓) when iOS has stuck it. Please re-check.
- 📱 "Finish" with zero ticked sets offers to discard the workout, so it doesn't appear in History (intended).
- v1.2 asks: number of beeps (3 / 5 / 10, Settings → During the workout); 60 s rest after supersets.

## v1.5.0 — swap groups, ⏭ Later, reps carry forward, change a logged set's exercise (plan v2.4)
Checked by Claude (11 Dec, browser at iPhone size with a copy of your synced data; logic 76/76, sync 23/23): every step below passed, except the iPhone-only parts (update banner on the phone, real sync).
By hand on the iPhone:
1. Update the app. Your plan was saved at Finish, so Today shows "New plan ready: Plan v2.4" → **Use new plan** (D gets the Rotary calf; your history and kg stay).
2. History → the D workout of 11 Dec → tap a "Seated calf raise" set → Exercise: **Rotary calf** → leave "All 3 sets…" ticked → Save. All three move; the Exercises tab lists them under Rotary calf (65 kg).
3. Start D → Rotary calf → **⇄ Swap**: standing calf raise, leg-press calf raise, single-leg calf raise are listed as "(same group)"; seated calf raise is not.
4. Tick 1 set of Rotary calf, ⇄ → standing calf raise: 1 set stays Rotary, 2 move to standing. ⇄ on the new card → back to Rotary works too.
5. On another exercise tap **⏭ Later**: its sets appear at the end; with nothing ticked the old place shows "Moved to the end ↓". In a superset the partner exercise now gets the full rest after its own set.
6. Change reps on set 2 → sets 3 and 4 get the same number, set 1 doesn't. Same as kg.
7. B → 45° back extension → the button reads "⇄ Lower back machine".
8. kg boxes show 52.5, 67.5 (and 102.5) in full; before, anything like 22.5 was cut to "22." at iPhone width.
9. Discard the test workout afterwards (Finish with nothing ticked offers it).

## v1.4.3 — plan v2.3, muscles on the home screen
By hand:
1. Update the app (Today → Update). A never-edited starter plan becomes "Plan v2.3" by itself; an imported or edited plan stays as it is.
2. Today: a muscle line under the next workout and under every other workout button; muscles listed most-trained first (no numbers); D lists quads, adductors, hamstrings first; nothing runs off the screen.
3. Settings → Training plan: "10 workouts · 45 different exercises (83 entries)".
4. Settings → Reset to starter (only if you want it): A has lateral raise 4 sets, the three neck rows 1 set with a "Weeks 1–2" note; F neck rows 1 set.
5. Week bars: Neck target 3, Tibialis grey (no target).
6. H → Tuck front lever hold → ▶ Demo opens the Chris Heria video.

## v1.4.1 — fixes from the ChatGPT audit of v1.4.0 (logic 67/67, sync 23/23, browser)
- ✅ Finishing a workout no longer saves the whole plan (current kg is read from the log): no overwrite of a plan edited on the other device.
- ✅ A workout still in progress on the other device (synced half-way) never counts as "last time".
- ✅ Only light/deload sessions so far → their kg is kept, but their reps are not a progression base.
- ✅ Superset timer: 4 pull-ups + 2 neck sets, 3 pull-ups ticked first → no timer; unticking stops it; a drop set in a round changes nothing.
- ✅ Superset limit counts exercises, not cards split by a swap.
- ✅ Switch workout asks whether to keep added/removed exercises in the old workout's plan.
- ✅ Snacks: one id per date (snack-YYYY-MM-DD), so offline snacks on phone and PC merge into one entry.
- ✅ Settings: changes sync right away; a running app picks up settings from the other device.
- ✅ Beep retried while the sound is blocked (after a call); vibration once.
- ✅ Neck exercises show a visible caution line in the workout.
- Not changed (content, for the research chat): weekly volume vs targets, tibialis target, neck sets in the first session. Not changed: conflict log is per device; a mid-workout backup does not restore the open workout screen.

## v1.4 (checked by Claude, 10 Dec 2026, browser at iPhone size + automated tests: logic 64/64, sync 23/23)
- ✅ Plan v2.2 from the Excel (10 workouts, 83 rows, 4 new library exercises); Excel → app → Excel round trip identical (incl. Alternative column and kg).
- ✅ Edited old starter on a device → "New plan ready" banner; Use new plan → plan replaced, kg from history filled in (shrug 22 kg in A, B, C, F, G).
- ✅ Workout top bar solid from the top edge (no see-through blur).
- ✅ Tri-set: no timer after A1/A2, 1:30 after A3; next round's first ✓ stops the timer. Setting "rest after every exercise" → 20 s after A1.
- ✅ Swap lat pulldown → pull-up after 2 ticked sets: 2 sets stay lat pulldown, 1 set moves to pull-up; round counting still right.
- ✅ ⇅ Order moves an exercise inside its superset, rest stays with the position; 4th exercise can join a tri-set, 5th refused.
- ✅ Switch workout B → E: ticked sets kept (shared exercises continue, others stay at the top), session renamed.
- ✅ Finish: plan kg updated in every workout with that exercise (not X/ATG); next start shows last kg × last reps, goal in the hint.
- ✅ Snacks: same-day snacks in one entry, weekly sets up, turn and targets unchanged, listed in exercise history as "snack".
- ✅ Sync keeps snack days, chosen turn, beep count and the new setting (before: turn and beep count were reset by a sync).
- ✅ Alternative field in the plan editor saved; unknown/hostile alternative ids dropped. No horizontal overflow, no console errors.
- 📱 To check on the iPhone: top bar while scrolling a workout; rest beep after a full round.

## v1.3 (checked by Claude, 10 Dec 2026, browser at iPhone size + automated tests)
- ✅ Turns 2/3/4/5 days on the home screen; after D in the 4-day turn → A; extras listed apart; unknown/renamed turn falls back to the default.
- ✅ Plan editor: edit turn order (unknown codes dropped), rename the default, add/delete turns; new workouts get the next free letter (F).
- ✅ Empty workout: "+ Add exercise at the end" works; Finish → kept in the plan.
- ✅ Hostile turn names in an imported plan show as plain text. Reset to starter restores the turns.
- ✅ Updates: the new version now installs with fresh files (old styles.css could be reused from the 10-minute web cache), and the app looks for a new version each time it comes to the front.
- ✅ Excel round-trip incl. the new Rotations sheet. Logic 54/54, storage + sync 23/23.

## v1.2 (checked by Claude, 10 Dec 2026, browser at iPhone size + automated tests)
- ✅ + Exercise: whole library (148) with search and last result; "superset with" joins the superset (rest moved to the new last one); "on its own" is placed after the superset, never inside it.
- ✅ ✕ Remove (ticked sets deleted); Finish → "keep in plan?" → plan updated.
- ✅ kg +/−: 14 → 15 → 17.5 → 15 (1 kg steps under 15 kg, 2.5 kg from 15).
- ✅ Extra workouts X and ATG don't move the turn; a bodyweight Bulgarian split squat in X doesn't lower A's target.
- ✅ Workouts logged with v1.1's renamed ids (w1/w2/w3) are relinked to A/B/C by name at start.
- ✅ Workout history shows sets per muscle for that workout.
- ✅ All 148 demo links open. Logic tests 48/48, storage + sync tests 23/23.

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
