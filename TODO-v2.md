# Ideas for version 2 (not built)

- **Strava import:** read runs and 4×4 sessions from Strava (needs a small OAuth helper; Strava's API cannot be called from a static page without exposing a client secret).
- **Cardio details:** heart-rate zones, 4×4 interval quality, weekly running km trend.
- **Hard-session bedtime hint:** "finish at least 4 h before bed" reminder based on the planned bedtime.
- **Body measurements:** weekly bodyweight average, waist, InBody/DEXA entries, resting heart rate (deload signal from the summary).
- **Retest tracker:** 5 km time, grip, one-leg stance, sitting-rising test (longevity doc §10).
- **Richer charts:** weekly volume per muscle over time, PR list, per-exercise rep-range heatmap.
- **Per-exercise load steps:** e.g. 1 kg for lateral raises, 5 kg for machines (today: one plan-wide step, overridable per item with `step` in the plan file).
- **Plate pack:** when the 2 × 17.5 kg pack arrives, allow heavier dumbbell steps.
- **Sync file per year** once the data file grows past a few MB (several years away).
- **Web push rest alarm** while the phone is locked (needs a small server to send the push; not free-and-serverless).
- **Hungarian UI** option.

## From the ChatGPT audit (not needed now)
- Sync file size: GitHub's contents API stops at 100 MB. At ~150 bytes per set that is many decades of logging, but a file per year (already listed above) would remove the limit.
- Full operation-log / per-field conflict merge instead of "one version wins + conflict list" (only matters if the same set is edited on two devices before either syncs).
