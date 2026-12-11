# Edzés — workout log

A small offline web app for logging strength training on an iPhone. It shows the next workout from your plan, pre-fills each set with today's target, and you confirm or adjust each set with ✓ and − / +. History is kept forever. No accounts, no tracking, no ads; all data stays on your devices (and, if you switch it on, in your own private GitHub repository).

**App address:** https://morzsakutyam.github.io/edzes/

## Install on the iPhone (once)

1. Open the address above in **Safari** (not Chrome; only Safari can install it).
2. Tap the **Share** button (square with arrow) → **Add to Home Screen** → **Add**.
3. Open it from the home-screen icon from now on. It works with no signal after the first open.

Data lives inside the home-screen app. Safari and the home-screen app don't share storage, so always use the icon.

## Daily use

- **Muscles under each workout:** the muscles it trains, most sets first (direct sets count 1, indirect 0.5; 3 sets or more). Something sore? Pick a workout where it is missing or near the end.
- **Today:** the next workout in the rotation (A → B → C → A …) is shown; tap another one to do that instead.
  Pick **Normal**, **Light day** (after a night shift or short sleep: half the sets, 2 reps in reserve) or **Deload** (every 6th week; picked for you when due).
- **During the workout:** every set is pre-filled with last time's kg and reps (set by set); the hint above gives the goal (e.g. +1 rep per set, or +2.5 kg once every set reached the top). Tap **✓** when done. Wrong numbers? **− / +** or tap the number and type; a new kg or rep number also fills the later sets not ticked yet (never the earlier ones). Tap the set number to mark it a **warm-up** or **drop set**. **+ Set**, **+ Drop set**, **📝 Note**, **⇄ Variation** (switch to the harder version for today) are under each exercise. **▶ Demo** opens the demo page.
- **Supersets (2, 3 or 4 exercises):** one set of each (A1, A2, A3), then rest; the timer starts only when the round is complete, with the last exercise's rest. Settings → "Supersets: rest after every exercise" switches back to a timer after each ✓. **⇅ Order** swaps the places inside a superset (A1 ↔ A2).
- **⏭ Later** (machine taken): the sets not ticked yet move to the end of the workout; ticked sets stay where they are. Superset rest and the plan order don't change.
- **⇄ Swap / ⇄ Pull-up:** exercises from the same **swap group** (same muscle, same movement, e.g. standing calf raise ↔ Rotary calf ↔ leg-press calf raise), the plan's alternative (e.g. lat pulldown → pull-up), the plan's alternative (e.g. lat pulldown → pull-up when the machine is busy) or a harder version, for today. Sets are logged under the exercise actually done; sets already ticked stay with the first one.
- **⇄ Switch workout** (bottom of the workout): change to another workout half-way; ticked sets are kept and an exercise that is in both continues where you are.
- **Current kg:** the weight last used comes from the log (same weight in every workout with that exercise, e.g. shrug in A and C). The plan editor shows it as "now 22", and **Export plan file** writes it into "Start kg". It is not saved into the plan itself, so finishing a workout on the PC can't overwrite plan edits made on the phone. Workouts with progression off (X, ATG) are not touched.
- **+ Snack (home):** log a single exercise during the day (extra push-ups, pull-ups). Counts toward the weekly sets per muscle; doesn't move the turn or change workout targets. One "Exercise snacks" entry per day in History.
- **Finish:** shows what improved or dropped, the next targets, warnings, and hard sets per muscle this week.
- **+ Cardio:** 4×4, easy run (km), long run (km) or other.
- **History:** every workout, every exercise (with a progress chart), cardio. Tap a set to correct or delete it, or to move it to another exercise (logged under the wrong one: "All sets of … in this workout" moves them together).

**During a workout** every exercise has **+ Exercise** (add one from the whole library, on its own or as a superset with this one; each shows your last result) and **✕ Remove**. Changes are for today; at Finish the app asks whether to keep the new exercise list in the plan. An exercise's history belongs to the exercise, not the workout, so its last kg/reps come with it into any workout.

**Turns (2–5 days):** the home screen has 2 days / 3 days / 4 days / 5 days. The chosen turn sets the order (A → B, A → B → C, … → E); switching continues from the last workout you did. Workouts not in the chosen turn (X, ATG, …) are listed under "Extra workouts" and don't move the turn. Edit turns in Settings → Edit plan → Turns, or in the Excel's "Rotations" sheet. Plan v2.3 (10 Dec): 2 days F → G, 3 days A → B → C, 4 days + E, 5 days + D; extras H, X, ATG.

## How the app decides (all offline, no AI)

| Rule | Where it comes from |
|---|---|
| **Double progression:** keep the weight until every planned set reaches the top of the rep range (all at the same, heaviest weight), then add one load step (automatic: **+1 kg under 15 kg, +2.5 kg from 15 kg**; or the exercise's own fixed "kg step") and start again at the bottom. Otherwise aim for +1 rep per set (timed: +5 s). Can be turned off per exercise. Lighter back-off sets don't count — log them as drop sets. | Muscle-gain doc, "double progression" |
| **Bodyweight exercises:** at the top of the range, add +2.5 kg or move to the harder version (e.g. pull-up → archer pull-up → one-arm negatives). | Muscle-gain doc |
| **Below the range twice in a row** at the same weight → one step lighter. Weighted bodyweight exercises lose the step from the *added* kg (never below bodyweight); unweighted → suggestion to use an easier version. | Practical rule |
| **Big drop warning:** same weight and ≥20% fewer reps, or weight changed and the best set's estimated strength is ≥10% lower. (Fewer reps right after a weight increase is the plan, not a drop.) | Muscle-gain doc, warning signs |
| **Fewer sets than last time** is shown as "fewer sets", never as "better". | Practical rule |
| **Early deload advice:** two workouts in a row with 2+ exercises lower, or 2+ exercises each lower two sessions in a row. One exercise lower twice gets its own warning. | Muscle-gain doc, warning signs |
| **No progress in 3 sessions** → try a harder variation, a different rep range, or check recovery. | Practical rule |
| **Deload every 6th training week** (weeks you actually trained; time off doesn't count): half the sets, same weight, 3+ reps in reserve. | Longevity doc + Edzésterv rule |
| **Light day:** half the sets, 2 reps in reserve, never used as the base for the next target. Applies even with progression off and on a first-ever session. | Summary, sleep and on-call rules |
| **Working sets per muscle per week (estimate):** direct sets count 1, indirect 0.5; warm-ups, drop sets and deload sessions don't count. Target lines per muscle come from the longevity doc's table (quads/lats/chest/side delts/glutes 10, hamstrings 7, traps/biceps/triceps 6, calves 4 + running). The weights are rough heuristics, not physiology. | ACSM 2026 / Pelland, as in the longevity doc |
| **Variation for today** (⇄): the swapped exercise keeps the planned sets and rep range and gets its own history and next target. | — |

Kilos: dumbbells = kg **per hand**; bodyweight exercises = **added** kg (0 = bodyweight). "per side" exercises are counted per arm or leg.

## The training plan is data

The plan is a file, not code. Three ways to change it:

1. **In the app:** Settings → Edit plan (pick exercises from the library, sets, rep range, rest, superset letter, start kg, auto-progression on/off).
2. **Excel:** `plan/starter-plan.xlsx` (sheets: Plan, Weekly sets with targets, Exercise library with "Swap group", "Counted in" reps/seconds and "Move on when" notes; "In rotation" column per workout). Edit the yellow cells, then `node tools/plan-xlsx.js import your.xlsx` makes a plan file → Settings → **Import plan file**.
3. **Ask Claude** to write a plan file (format below) → Settings → Import plan file.

Your logged history is never touched when the plan changes.

<details><summary>Plan file format</summary>

```json
{
  "format": "edzes-plan", "version": 1, "id": "my-plan", "name": "My plan",
  "settings": { "loadStepKg": 2.5, "deloadEveryWeeks": 6, "weeklySetTarget": 10 },
  "warmup": "5 min mobility …",
  "workouts": [
    { "id": "A", "name": "A · Legs + pull", "items": [
      { "ex": "bulgarian-split-squat", "group": "a", "sets": 4, "reps": [8, 12], "rest": 30, "progression": true, "startKg": 16, "note": "Deep" },
      { "ex": "pull-up", "group": "a", "sets": 4, "reps": [6, 12], "rest": 120 }
    ]}
  ],
  "customExercises": [
    { "id": "my-new-exercise", "name": "My new exercise", "muscles": { "chest": 1, "triceps": 0.5 }, "load": "db", "demo": "https://…" }
  ]
}
```
Exercise ids are in `js/exercises.js` (and on the "Exercise library" sheet of the Excel file). Same `group` letter on neighbouring items = superset/tri-set.
</details>

## Backup, export, restore

Settings → Backup and export:

- **Save backup (JSON):** the complete data. On the iPhone the Share sheet opens → **Save to Files** (iCloud Drive or OneDrive). The app reminds you if there was no backup or sync for 7 days.
- **Export CSV:** one row per set (and per cardio entry), opens in Excel.
- **Copy for Claude:** a short text summary of the last 4 weeks (or everything), ready to paste into a chat.
- **Import backup:** merges a backup file into this device. Sets already there stay, new ones are added, **nothing is duplicated**. Use it to restore after a phone change, or to look at your data on the PC.

## Sync setup (optional, about 5 minutes, free)

Keeps the phone and the PC browser in step automatically through one file in a **private** GitHub repository. A private repository named `edzes-data` was created for this.

1. On github.com: profile picture → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Name: `edzes`. Expiration: up to you (1 year is fine; the app tells you when it stops working).
   **Repository access: Only select repositories → `edzes-data`.**
   **Permissions → Repository permissions → Contents: Read and write.** Nothing else.
3. Generate, copy the token (starts with `github_pat_`).
4. In the app, on **each** device: Settings → Automatic sync → GitHub user `morzsakutyam`, repo `edzes-data`, paste the token → **Sync now**.

From then on the app syncs on open, after every workout and cardio entry, and when the connection comes back. Without signal it simply logs and syncs later.

**How sync keeps data safe:** every set has its own id; deletes are kept as "deleted" markers. A sync = download, merge, upload; if you log something while a sync is running, it runs again before saying "synced". If two devices upload at the same moment GitHub refuses the second one, which then downloads, merges and tries again. An edit made after a device has seen the other's data always wins, even if the two clocks disagree. If the *same* set was changed on both devices before either synced, both devices keep the same version and the other one is listed under Settings → Sync → "sync conflicts", so nothing disappears silently. Backups and synced files are checked field by field before anything is stored. The token is only ever sent to api.github.com. Tested with `node tools/test-sync.js` (simulated phone + PC + GitHub: offline logging, same-time edits, a 45-minute clock difference, logging during an upload, simultaneous uploads, failed saves, malicious backup files).

The token is stored only on that device, never in backup files or in the synced file. **Turn off** in Settings removes it.

## Can the iPhone delete the data?

Rarely, but yes: if you delete the home-screen icon, clear website data in Settings → Safari, or (reported for some iOS versions) after a long time without opening the app. The app asks iOS to keep its storage ("persistent storage"), and the backup reminder + sync make a loss harmless. With sync on, a new install gets everything back on the first sync.

## Rest timer on the iPhone

- Counts correctly even if you lock the phone (it uses the clock, not a countdown).
- Beeps at the end **only while the app is on screen**. A web app cannot beep or vibrate while the phone is locked or the app is in the background, and iPhones don't vibrate for websites at all.
- Keeps the screen awake during a workout (iOS 18.4 or newer).
- If you want an alarm with the phone locked, use the Clock app's timer alongside.

## Update

When a new version is published, the app shows **"New version ready → Update"** on the Today screen (or Settings → Check for update). Your data is not affected.

## For developers / running locally

The exercise library (`js/exercises.js`) is generated from the Excel's "Exercise library" sheet: `node tools/library-from-xlsx.js plan.xlsx`. Exercises removed from the sheet stay as hidden entries so old history keeps its names.


No build step: plain HTML, CSS and JavaScript.

```
node tools/dev-server.js 8790        # serves the app on http://localhost:8790 (this PC only) + a fake GitHub API for sync tests
node tools/test-logic.js && node tools/test-sync.js   # automated checks: training rules, storage, sync
cd tools && npm install              # only needed for the Excel scripts
node tools/plan-xlsx.js export       # plan → plan/starter-plan.xlsx
node tools/plan-xlsx.js import x.xlsx out.json
node tools/make-icons.js             # regenerate icons
```

**Deploy:** push to `main`; GitHub Pages serves the repository root. Bump `VERSION` in `sw.js` on every release so phones pick up the update.

Files: `js/exercises.js` (exercise library + demo links), `js/starter-plan.js` (starter plan), `js/logic.js` (rules), `js/db.js` (storage + merge), `js/sync.js` (GitHub sync), `js/app.js` (screens), `sw.js` (offline cache).
