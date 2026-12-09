# Audit request for ChatGPT (copy everything below the line)

---

Please audit a small workout-logging web app. The code is public: **https://github.com/morzsakutyam/edzes** (live: https://morzsakutyam.github.io/edzes/). Read README.md first, then the files in `js/`.

**What it is:** an offline iPhone home-screen web app (no build step, plain JS, IndexedDB, service worker). One person logs strength workouts: the app suggests today's sets × reps × kg from the last session, the user confirms with ✓ or adjusts with − / +. Optional sync through one JSON file in a private GitHub repo (fine-grained token, Contents read/write).

**Please check these, and for each finding give: file + line, what goes wrong, a concrete scenario, and a fix. Say clearly when something is fine.**

1. **Data safety (most important).** `js/db.js` and `js/sync.js`. Claim: records are merged by id, newer `updatedAt` wins, deletes are tombstones, and GitHub's sha check + retry means two devices can log offline and sync in any order without losing or duplicating a set. Try to break it: clock skew between phone and PC, edits of the same set on two devices, a delete on one device and an edit on the other, a sync interrupted halfway, a backup imported after newer edits, the 1 MB contents-API limit, token errors. Can any path silently lose a logged set?
2. **Progression rules** in `js/logic.js` (`targetFor`, `compare`, `sessionFeedback`, `deloadStatus`, `weeklySets`). README "How the app decides" lists the intended rules (double progression, below-range-twice → lighter, light/deload days, ≥20 % drop warning, stall after 3 sessions, early deload after two lower sessions, deload every 6th week, weekly hard sets with direct = 1 / indirect = 0.5). Are they implemented as described? Edge cases: fewer sets than planned, mixed weights within one exercise, bodyweight with added kg, timed exercises, drop sets, warm-ups, a swapped variation, the first session ever.
3. **Training content.** `js/starter-plan.js` and `js/exercises.js`. Is the starter plan a sensible reading of: the longevity doc's A (legs + pull) / B (push + shoulders + trunk) / C (full body) rotation, its per-muscle weekly set table (most big muscles ~10), 0–2 reps in reserve, supersets of non-competing muscles, rep ranges 6–30 near failure, 60–120 s rest? Are the muscle weights (direct/indirect) reasonable? Any demo link pointing to the wrong exercise?
4. **iPhone behaviour.** Service-worker update flow (`sw.js`, `registerSW` in `js/app.js`), storage persistence, Web Share for saving backups, clipboard, wake lock, audio unlock for the timer beep, `inputmode` keyboards with a decimal comma (Hungarian locale). Anything that will break on iOS Safari 17–26 in standalone mode?
5. **Security.** XSS through imported plan/backup files (everything is rendered with `innerHTML` + an `esc()` helper), token storage, CORS.
6. **Simplicity.** Anything that is over-engineered or confusing for a single user mid-set with one hand?

Do not rewrite the app. Return a prioritised list: **must fix** (data loss / wrong training advice), **should fix**, **nice to have**.
