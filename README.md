# Edzés — workout log

A small offline web app for logging strength training on an iPhone. It shows the next workout from your plan, pre-fills each set with today's target, and you confirm or adjust each set with ✓ and − / +. History is kept forever. No accounts, no tracking, no ads; all data stays on your devices (and, if you switch it on, in your own private GitHub repository).

**App address:** https://morzsakutyam.github.io/edzes/

## Install on the iPhone (once)

1. Open the address above in **Safari** (not Chrome; only Safari can install it).
2. Tap the **Share** button (square with arrow) → **Add to Home Screen** → **Add**.
3. Open it from the home-screen icon from now on. It works with no signal after the first open.

Data lives inside the home-screen app. Safari and the home-screen app don't share storage, so always use the icon.

## Daily use

- **Today:** the next workout in the rotation (A → B → C → A …) is shown; tap another one to do that instead.
  Pick **Normal**, **Light day** (after a night shift or short sleep: half the sets, 2 reps in reserve) or **Deload** (every 6th week; picked for you when due).
- **During the workout:** every set is pre-filled with the target. Tap **✓** when done. Wrong numbers? **− / +** or tap the number and type. Tap the set number to mark it a **warm-up** or **drop set**. **+ Set**, **+ Drop set**, **📝 Note**, **⇄ Variation** (switch to the harder version for today) are under each exercise. **▶ Demo** opens the demo page.
- **Supersets:** exercises in one box are done alternately (A1, A2, A1, A2 …). The rest timer starts after each ✓ (short after the first exercise, full rest after the last).
- **Finish:** shows what improved or dropped, the next targets, warnings, and hard sets per muscle this week.
- **+ Cardio:** 4×4, easy run (km), long run (km) or other.
- **History:** every workout, every exercise (with a progress chart), cardio. Tap a set to correct or delete it.

## How the app decides (all offline, no AI)

| Rule | Where it comes from |
|---|---|
| **Double progression:** keep the weight until every planned set reaches the top of the rep range, then +2.5 kg and start again at the bottom. Otherwise aim for +1 rep per set. Can be turned off per exercise. | Muscle-gain doc, "double progression" |
| **Bodyweight exercises:** at the top of the range, add +2.5 kg or move to the harder version (e.g. pull-up → archer pull-up → one-arm negatives). | Muscle-gain doc |
| **Below the range twice in a row** at the same weight → one step lighter. | Practical rule |
| **≥20% fewer reps than last time** → warning (sleep, shift, fatigue?). **Two sessions in a row lower** → "take a deload week early". | Muscle-gain doc, warning signs |
| **No progress in 3 sessions** → try a harder variation, a different rep range, or check recovery. | Practical rule |
| **Deload every 6th week:** half the sets, same weight, 3+ reps in reserve. | Longevity doc + Edzésterv rule |
| **Light day:** half the sets, 2 reps in reserve, never used as the base for the next target. | Summary, sleep and on-call rules |
| **Hard sets per muscle per week:** direct sets count 1, indirect 0.5; target line at 10. Warm-ups and drop sets don't count. | ACSM 2026 / Pelland, as in the longevity doc |

Kilos: dumbbells = kg **per hand**; bodyweight exercises = **added** kg (0 = bodyweight). "per side" exercises are counted per arm or leg.

## The training plan is data

The plan is a file, not code. Three ways to change it:

1. **In the app:** Settings → Edit plan (pick exercises from the library, sets, rep range, rest, superset letter, start kg, auto-progression on/off).
2. **Excel:** `plan/starter-plan.xlsx`. Edit the yellow cells, then `node tools/plan-xlsx.js import your.xlsx` makes a plan file → Settings → **Import plan file**.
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

**Why it cannot desynchronise:** every set has its own id and is never overwritten by an older copy; deletes are kept as "deleted" markers. A sync = download, merge (union by id, newer edit wins), upload. If two devices upload at the same moment GitHub refuses the second one, which then downloads, merges and tries again. Tested: two devices logging offline, then syncing in any order, end up identical with no duplicates.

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

No build step: plain HTML, CSS and JavaScript.

```
node tools/dev-server.js 8790        # serves the app on http://localhost:8790 (this PC only) + a fake GitHub API for sync tests
node tools/test-logic.js             # automated checks of the training rules
cd tools && npm install              # only needed for the Excel scripts
node tools/plan-xlsx.js export       # plan → plan/starter-plan.xlsx
node tools/plan-xlsx.js import x.xlsx out.json
node tools/make-icons.js             # regenerate icons
```

**Deploy:** push to `main`; GitHub Pages serves the repository root. Bump `VERSION` in `sw.js` on every release so phones pick up the update.

Files: `js/exercises.js` (exercise library + demo links), `js/starter-plan.js` (starter plan), `js/logic.js` (rules), `js/db.js` (storage + merge), `js/sync.js` (GitHub sync), `js/app.js` (screens), `sw.js` (offline cache).
