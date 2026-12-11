// STARTER PLAN — v2.4 from the user's Excel (11 Dec 2026, built in the research chat):
// full-body A (home) → B (gym) → C (home); E = 4th day (gym, upper + arms); D = gym leg day (5th day);
// F → G = 2-day weeks (home); extras not in a turn: H (skill day), X (Heria leg video), ATG (knee).
// Source of truth: plan/starter-plan.xlsx. Rebuild: node tools/plan-xlsx.js import plan/starter-plan.xlsx,
// then copy workouts/rotations here (keep id/name/starter).
//
// This is data, not code: edit it in the app (Settings → Edit plan) or replace it by
// importing a plan JSON file. Item fields:
//   ex           exercise id from js/exercises.js
//   group        items with the same group letter in a workout form a superset (2, 3 or 4)
//   sets         working sets
//   reps         [min, max] target range (seconds for timed exercises)
//   rest         seconds of rest after a set of this exercise (in a superset: after the round)
//   progression  true = double progression picks the next target; false = repeat last time
//   startKg      first-time suggestion; the app keeps it updated with the kg last used
//   step         optional fixed kg step for this exercise (default: automatic, see settings)
//   alt          optional alternative exercise id (⇄ in the workout), e.g. lat-pulldown → pull-up
//   note         short cue shown under the exercise
//   source       where the choice comes from (shown in the Excel)
// Workout field rotation:false = extra workout. rotations: named turns picked on the home screen.
window.STARTER_PLAN = {
  "format": "edzes-plan",
  "version": 1,
  "id": "starter-2026-12f",
  "name": "Plan v2.4 (your Excel, 11 Dec)",
  "starter": true,
  "settings": {
    "loadStepKg": 2.5,
    "smallLoadStepKg": 1,
    "smallStepBelowKg": 15,
    "deloadEveryWeeks": 6,
    "rirTarget": "0–2",
    "weeklySetTarget": 10,
    "muscleTargets": {
      "chest": 10,
      "lats": 12,
      "midback": 9,
      "traps": 16,
      "frontdelts": 8,
      "sidedelts": 10,
      "reardelts": 6,
      "triceps": 10,
      "biceps": 9,
      "forearms": 5,
      "quads": 6,
      "hamstrings": 8,
      "glutes": 7,
      "adductors": 3,
      "calves": 6,
      "abs": 5,
      "lowerback": 3,
      "neck": 3
    }
  },
  "warmup": "5 min: ankle + hip mobility · single-leg stance 2 × 30 s per side · deep squat hold",
  "workouts": [
    {
      "id": "A",
      "name": "A · Full body 1 (home)",
      "items": [
        {
          "ex": "pull-up",
          "group": "a",
          "sets": 4,
          "reps": [
            6,
            12
          ],
          "rest": 20,
          "progression": true,
          "source": "Hypertrophy guide v3 (10 Dec): lats #1",
          "note": "Full hang at the bottom, chest to the bar. Above 12: add weight."
        },
        {
          "ex": "side-lying-neck-raise",
          "group": "a",
          "sets": 1,
          "reps": [
            15,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 2.5,
          "source": "Neck once a week for now (your call); 2nd weekly session after ~6 weeks",
          "note": "Weeks 1–2: 1 set. From week 3, if the neck had no pain or stiffness the next day, change Sets to 2. Per side, very light, slow."
        },
        {
          "ex": "ring-dip",
          "group": "a",
          "sets": 4,
          "reps": [
            6,
            12
          ],
          "rest": 90,
          "progression": true,
          "source": "Priority 3 + 5: chest, triceps",
          "note": "Rings turned out at the top, shoulders below elbows at the bottom."
        },
        {
          "ex": "db-row",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Priority 4: upper back",
          "note": "Full stretch at the bottom. Same dumbbells as the shrug."
        },
        {
          "ex": "lying-neck-curl",
          "group": "b",
          "sets": 1,
          "reps": [
            15,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 2.5,
          "source": "Neck once a week for now (your call); 2nd weekly session after ~6 weeks; flexion = front of the neck (SCM)",
          "note": "Weeks 1–2: 1 set. From week 3, if the neck had no pain or stiffness the next day, change Sets to 2. A few light sets as a grip break between row and shrug. Chin tucked first."
        },
        {
          "ex": "db-shrug",
          "group": "b",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 20,
          "source": "Priority 1: upper traps",
          "note": "1–2 s hold at the top. If 24 kg × 20 gets easy: 3 s lowering."
        },
        {
          "ex": "bulgarian-split-squat",
          "group": "c",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 12,
          "source": "Legs at maintenance-plus",
          "note": "Deep; front foot far enough forward to feel the glute."
        },
        {
          "ex": "lying-neck-extension",
          "group": "c",
          "sets": 1,
          "reps": [
            15,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 5,
          "source": "Neck once a week for now (your call); 2nd weekly session after ~6 weeks; Conley 1997",
          "note": "Weeks 1–2: 1 set. From week 3, if the neck had no pain or stiffness the next day, change Sets to 2. Very light, slow, no failure for the first 4 weeks."
        },
        {
          "ex": "l-sit-hold",
          "group": "c",
          "sets": 3,
          "reps": [
            10,
            20
          ],
          "rest": 90,
          "progression": false,
          "source": "Your pick for the 3rd slot",
          "note": "Parallettes ('air sit'). Abs, and builds toward the planche."
        },
        {
          "ex": "db-lateral-raise",
          "group": "d",
          "sets": 4,
          "reps": [
            12,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 7,
          "source": "Priority 2: side delts",
          "note": "Same light dumbbells as the reverse fly."
        },
        {
          "ex": "single-leg-calf-raise",
          "group": "d",
          "sets": 4,
          "reps": [
            6,
            10
          ],
          "rest": 20,
          "progression": true,
          "startKg": 16,
          "source": "Heavy calf protocol",
          "note": "Heavy, 3 s up / 3 s down. Third dumbbell handle or a loaded backpack, so the light pair stays set."
        },
        {
          "ex": "reverse-db-fly",
          "group": "d",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 7,
          "source": "Priority 7: rear delts",
          "note": ""
        }
      ]
    },
    {
      "id": "B",
      "name": "B · Full body 2 (gym)",
      "items": [
        {
          "ex": "db-squat",
          "group": "a",
          "sets": 3,
          "reps": [
            6,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 30,
          "source": "Your pick: deep squat with dumbbells",
          "note": "Two dumbbells at your sides or on the shoulders, as deep as you can with a flat back; heels on plates if needed."
        },
        {
          "ex": "lat-pulldown",
          "group": "a",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 70,
          "source": "Hypertrophy guide v3 (10 Dec): lats (gym)",
          "note": "Alternative: pull-up, if there is only a bar.",
          "alt": "pull-up"
        },
        {
          "ex": "hanging-leg-raise",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 90,
          "progression": true,
          "source": "Your pick: abs",
          "note": "No swinging."
        },
        {
          "ex": "chest-supported-row",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Priority 4",
          "note": "Incline bench block: all three on one bench. Chest on the pad."
        },
        {
          "ex": "db-incline-press",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Priority 3: upper chest",
          "note": "Same bench, ~30°. Sits between row and curl so the biceps get a break."
        },
        {
          "ex": "incline-db-curl",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 90,
          "progression": true,
          "startKg": 15,
          "source": "Hypertrophy guide v3 (10 Dec): biceps #1",
          "note": "Same bench. Arms hang behind the body."
        },
        {
          "ex": "db-shrug",
          "group": "c",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Priority 1: traps",
          "note": "Gym dumbbells: go heavier than 24 kg."
        },
        {
          "ex": "db-overhead-triceps",
          "group": "c",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 10,
          "source": "Hypertrophy guide v3 (10 Dec): triceps #1 (Maeo 2023)",
          "note": "Deep stretch behind the head."
        },
        {
          "ex": "seated-leg-curl",
          "group": "c",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 90,
          "progression": true,
          "startKg": 40,
          "source": "Hypertrophy guide v3 (10 Dec): hamstrings #1",
          "note": "Lean forward slightly."
        },
        {
          "ex": "machine-ohp",
          "group": "d",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 60,
          "source": "Your pick",
          "note": "Machine instead of free weights overhead."
        },
        {
          "ex": "back-extension",
          "group": "d",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Your pick: lower back",
          "note": "45° bench (gym only). Hold a plate when 15 is easy.",
          "alt": "lower-back-machine"
        },
        {
          "ex": "standing-calf-raise",
          "group": "d",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 90,
          "progression": true,
          "startKg": 40,
          "source": "Hypertrophy guide v3 (10 Dec)",
          "note": "Lighter, higher-rep calf day."
        }
      ]
    },
    {
      "id": "C",
      "name": "C · Full body 3 (home)",
      "items": [
        {
          "ex": "pull-up",
          "group": "a",
          "sets": 3,
          "reps": [
            6,
            12
          ],
          "rest": 20,
          "progression": true,
          "source": "Pull-up + push-up (your example)",
          "note": ""
        },
        {
          "ex": "deficit-push-up",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            20
          ],
          "rest": 20,
          "progression": true,
          "source": "Priority 3: chest",
          "note": "Chest below hand level. Above 20: backpack weight."
        },
        {
          "ex": "jackknife",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 90,
          "progression": true,
          "source": "Abs (no ab wheel at home)",
          "note": "V-up."
        },
        {
          "ex": "db-overhead-triceps",
          "group": "b",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 10,
          "source": "Priority 5: triceps",
          "note": "One dumbbell, both hands."
        },
        {
          "ex": "farmers-carry",
          "group": "b",
          "sets": 3,
          "reps": [
            30,
            45
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Priority 1 (home only)",
          "note": "Seconds walked. Re-set both handles to the carry weight. Tall, short steps."
        },
        {
          "ex": "nordic-curl",
          "group": "b",
          "sets": 3,
          "reps": [
            4,
            8
          ],
          "rest": 90,
          "progression": true,
          "source": "Hamstrings; ATG doc: keep Nordics",
          "note": "Lower as slowly as you can."
        },
        {
          "ex": "db-shrug",
          "group": "c",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Priority 1: traps",
          "note": "Heavy pair; then set the handles light for the two raises."
        },
        {
          "ex": "db-lateral-raise",
          "group": "c",
          "sets": 4,
          "reps": [
            12,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 7,
          "source": "Priority 2",
          "note": "Same light dumbbells as the reverse fly."
        },
        {
          "ex": "reverse-db-fly",
          "group": "c",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 7,
          "source": "Priority 7",
          "note": ""
        }
      ]
    },
    {
      "id": "E",
      "name": "E · Extra 4th day (gym, upper + arms)",
      "items": [
        {
          "ex": "chest-supported-row",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Priority 4",
          "note": "Incline bench block: all three on one bench."
        },
        {
          "ex": "db-incline-press",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "Priority 3",
          "note": "Same bench. Between row and curl so the biceps get a break."
        },
        {
          "ex": "incline-db-curl",
          "group": "a",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 90,
          "progression": true,
          "startKg": 12.5,
          "source": "Hypertrophy guide v3 (10 Dec)",
          "note": "Same bench."
        },
        {
          "ex": "hanging-leg-raise",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 20,
          "progression": true,
          "source": "Abs",
          "note": ""
        },
        {
          "ex": "db-overhead-triceps",
          "group": "b",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 10,
          "source": "Priority 5",
          "note": ""
        },
        {
          "ex": "reverse-db-fly",
          "group": "b",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 7,
          "source": "Priority 7",
          "note": "If the gym has a reverse fly machine, swap to reverse-machine-fly."
        },
        {
          "ex": "lat-pulldown",
          "group": "c",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 70,
          "source": "Hypertrophy guide v3 (10 Dec)",
          "note": "Alternative: pull-up.",
          "alt": "pull-up"
        },
        {
          "ex": "db-lateral-raise",
          "group": "c",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 7,
          "source": "Priority 2",
          "note": ""
        }
      ]
    },
    {
      "id": "D",
      "name": "D · Extra leg day (gym)",
      "items": [
        {
          "ex": "leg-press",
          "group": "a",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 100,
          "source": "Your pick",
          "note": "Deep, lower back stays on the pad."
        },
        {
          "ex": "seated-leg-curl",
          "group": "a",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 35,
          "source": "Hypertrophy guide v3 (10 Dec)",
          "note": ""
        },
        {
          "ex": "rotary-calf",
          "group": "a",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 90,
          "progression": true,
          "startKg": 40,
          "source": "Gym machine check (11 Dec): Rotary calf = straight-knee calf raise, the standing calf raise type",
          "note": "Single leg once you pass 25 reps. Legs almost straight, 2 s pause in the stretch. Machine taken: ⇄ offers the other straight-knee calf raises."
        },
        {
          "ex": "atg-split-squat",
          "group": "b",
          "sets": 3,
          "reps": [
            5,
            8
          ],
          "rest": 20,
          "progression": false,
          "source": "ATG doc: the one exercise worth adopting",
          "note": "Bodyweight, slow, back knee off the floor. Start pain-free."
        },
        {
          "ex": "nordic-curl",
          "group": "b",
          "sets": 3,
          "reps": [
            4,
            8
          ],
          "rest": 20,
          "progression": true,
          "source": "ATG doc: keep Nordics",
          "note": ""
        },
        {
          "ex": "tibialis-raise",
          "group": "b",
          "sets": 3,
          "reps": [
            15,
            25
          ],
          "rest": 90,
          "progression": false,
          "source": "ATG doc: optional",
          "note": "Optional (ATG doc: low evidence, cheap)."
        },
        {
          "ex": "hip-adduction",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 60,
          "progression": true,
          "startKg": 40,
          "source": "Hypertrophy guide v3 (10 Dec): adductors",
          "note": "Alone: the leg press already works the adductors."
        }
      ]
    },
    {
      "id": "F",
      "name": "F · 2-day week, day 1 (home)",
      "items": [
        {
          "ex": "pull-up",
          "group": "a",
          "sets": 4,
          "reps": [
            6,
            12
          ],
          "rest": 20,
          "progression": true,
          "source": "As A",
          "note": ""
        },
        {
          "ex": "ring-dip",
          "group": "a",
          "sets": 4,
          "reps": [
            6,
            12
          ],
          "rest": 90,
          "progression": true,
          "source": "As A",
          "note": ""
        },
        {
          "ex": "db-row",
          "group": "b",
          "sets": 4,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 20,
          "source": "As A",
          "note": "Same dumbbells as the shrug."
        },
        {
          "ex": "lying-neck-curl",
          "group": "b",
          "sets": 1,
          "reps": [
            15,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 2.5,
          "source": "Neck once a week (no side raise, your call)",
          "note": "Weeks 1–2: 1 set. From week 3, if the neck had no pain or stiffness the next day, change Sets to 2. Very light; grip break."
        },
        {
          "ex": "db-shrug",
          "group": "b",
          "sets": 4,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 20,
          "source": "As A",
          "note": ""
        },
        {
          "ex": "bulgarian-split-squat",
          "group": "c",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 12,
          "source": "As A",
          "note": ""
        },
        {
          "ex": "lying-neck-extension",
          "group": "c",
          "sets": 1,
          "reps": [
            15,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 5,
          "source": "Neck once a week",
          "note": "Weeks 1–2: 1 set. From week 3, if the neck had no pain or stiffness the next day, change Sets to 2. Very light."
        },
        {
          "ex": "db-lateral-raise",
          "group": "d",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 7,
          "source": "As A",
          "note": ""
        },
        {
          "ex": "single-leg-calf-raise",
          "group": "d",
          "sets": 3,
          "reps": [
            6,
            10
          ],
          "rest": 20,
          "progression": true,
          "startKg": 16,
          "source": "As A",
          "note": "Heavy, 3 s up / 3 s down."
        },
        {
          "ex": "reverse-db-fly",
          "group": "d",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 7,
          "source": "As A",
          "note": ""
        }
      ]
    },
    {
      "id": "G",
      "name": "G · 2-day week, day 2 (home)",
      "items": [
        {
          "ex": "single-leg-rdl",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": true,
          "startKg": 16,
          "source": "As v2.1",
          "note": "Same dumbbells as the shrug. Kept here: in a 2-day week it is the only hamstring work."
        },
        {
          "ex": "db-shrug",
          "group": "a",
          "sets": 4,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 20,
          "source": "As v2.1",
          "note": ""
        },
        {
          "ex": "chin-up",
          "group": "b",
          "sets": 3,
          "reps": [
            6,
            12
          ],
          "rest": 20,
          "progression": true,
          "source": "Hypertrophy guide v3 (10 Dec)",
          "note": "Chin-up this time for extra biceps."
        },
        {
          "ex": "deficit-push-up",
          "group": "b",
          "sets": 4,
          "reps": [
            8,
            20
          ],
          "rest": 20,
          "progression": true,
          "source": "As C",
          "note": ""
        },
        {
          "ex": "jackknife",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 90,
          "progression": true,
          "source": "Abs (no ab wheel)",
          "note": "Replaces the ab-wheel rollout."
        },
        {
          "ex": "goblet-squat",
          "group": "c",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 20,
          "progression": true,
          "startKg": 24,
          "source": "Your pick (deep dumbbell squat)",
          "note": "One dumbbell at the chest; at 24 kg add a 3 s lowering + pause."
        },
        {
          "ex": "farmers-carry",
          "group": "c",
          "sets": 3,
          "reps": [
            30,
            45
          ],
          "rest": 90,
          "progression": true,
          "startKg": 24,
          "source": "Priority 1",
          "note": "Both handles at the goblet weight (24 kg)."
        },
        {
          "ex": "reverse-db-fly",
          "group": "d",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 20,
          "progression": true,
          "startKg": 7,
          "source": "As C",
          "note": "Same light dumbbells as the lateral raise."
        },
        {
          "ex": "db-lateral-raise",
          "group": "d",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 90,
          "progression": true,
          "startKg": 7,
          "source": "As C",
          "note": ""
        }
      ]
    },
    {
      "id": "H",
      "name": "H · Skill day (home: rings, parallettes)",
      "items": [
        {
          "ex": "ring-support-hold",
          "group": "a",
          "sets": 3,
          "reps": [
            15,
            30
          ],
          "rest": 20,
          "progression": false,
          "source": "Goal 1 muscle-up: ring foundation",
          "note": "Rings turned out, arms locked, shoulders down. Also your warm-up."
        },
        {
          "ex": "false-grip-ring-pull-up",
          "group": "a",
          "sets": 4,
          "reps": [
            3,
            6
          ],
          "rest": 90,
          "progression": false,
          "source": "Goal 1: ring muscle-up",
          "note": "Keep the false grip all the way; rings to the lower chest."
        },
        {
          "ex": "planche-lean-hold",
          "group": "b",
          "sets": 4,
          "reps": [
            10,
            20
          ],
          "rest": 20,
          "progression": false,
          "source": "Goal 2: planche (Heria steps)",
          "note": "Parallettes, arms locked, lean until the shoulders pass the hands."
        },
        {
          "ex": "tuck-fl-hold",
          "group": "b",
          "sets": 4,
          "reps": [
            8,
            15
          ],
          "rest": 90,
          "progression": false,
          "source": "Goal 3: front lever (Heria steps)",
          "note": "Bar or rings, arms straight, hips level with the shoulders."
        },
        {
          "ex": "clap-push-up",
          "group": "c",
          "sets": 3,
          "reps": [
            5,
            10
          ],
          "rest": 20,
          "progression": false,
          "source": "Your pick",
          "note": "Power: stop when the clap or the landing gets sloppy. Next step in the app: pseudo planche push-up."
        },
        {
          "ex": "l-sit-hold",
          "group": "c",
          "sets": 3,
          "reps": [
            10,
            20
          ],
          "rest": 90,
          "progression": false,
          "source": "Goal 2: planche",
          "note": "Parallettes ('air sit'). 10 s L-sit is the planche prerequisite."
        }
      ],
      "rotation": false
    },
    {
      "id": "X",
      "name": "X · Leg video (Heria)",
      "items": [
        {
          "ex": "pistol-squat",
          "sets": 3,
          "reps": [
            6,
            10
          ],
          "rest": 20,
          "progression": false,
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds. Optional home leg day instead of D.",
          "note": "Box- or wall-assisted, 20 s per leg. Lower box = harder."
        },
        {
          "ex": "jump-squat",
          "sets": 3,
          "reps": [
            15,
            25
          ],
          "rest": 20,
          "progression": false,
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds. Optional home leg day instead of D.",
          "note": "Reps done in 40 s."
        },
        {
          "ex": "bulgarian-split-squat",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": false,
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds. Optional home leg day instead of D.",
          "note": "Bodyweight, 20 s per leg. Slow down, explode up."
        },
        {
          "ex": "side-to-side-jump-squat",
          "sets": 3,
          "reps": [
            15,
            25
          ],
          "rest": 20,
          "progression": false,
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds. Optional home leg day instead of D.",
          "note": "Reps done in 40 s."
        },
        {
          "ex": "single-leg-rdl",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 20,
          "progression": false,
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds. Optional home leg day instead of D.",
          "note": "Bodyweight, 20 s per leg."
        },
        {
          "ex": "jump-lunge",
          "sets": 3,
          "reps": [
            20,
            30
          ],
          "rest": 20,
          "progression": false,
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds. Optional home leg day instead of D.",
          "note": "Reps done in 40 s (both legs counted)."
        },
        {
          "ex": "single-leg-wall-sit",
          "sets": 3,
          "reps": [
            8,
            8
          ],
          "rest": 300,
          "progression": false,
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds. Optional home leg day instead of D.",
          "note": "8 × 5 s alternating = 40 s. Rest up to 5 min, then next round."
        }
      ],
      "rotation": false
    },
    {
      "id": "ATG",
      "name": "ATG · Knee mini-protocol",
      "items": [
        {
          "ex": "backward-walk",
          "sets": 1,
          "reps": [
            5,
            10
          ],
          "rest": 60,
          "progression": false,
          "source": "Ben Patrick (KneesOverToesGuy). ATG doc (10 Dec): optional, 1–2×/week at most – \"every other day\" is more than he does himself; the ATG split squat is now also in D.",
          "note": "1 rep = 1 minute backwards."
        },
        {
          "ex": "atg-split-squat",
          "sets": 2,
          "reps": [
            5,
            5
          ],
          "rest": 60,
          "progression": false,
          "source": "Ben Patrick (KneesOverToesGuy). ATG doc (10 Dec): optional, 1–2×/week at most – \"every other day\" is more than he does himself; the ATG split squat is now also in D.",
          "note": "Slow reps per side; or 30 s pause at the bottom = 1 rep."
        },
        {
          "ex": "tibialis-raise",
          "sets": 1,
          "reps": [
            15,
            25
          ],
          "rest": 60,
          "progression": false,
          "source": "Ben Patrick (KneesOverToesGuy). ATG doc (10 Dec): optional, 1–2×/week at most – \"every other day\" is more than he does himself; the ATG split squat is now also in D.",
          "note": "Build up to 25."
        }
      ],
      "rotation": false
    }
  ],
  "rotations": [
    {
      "name": "2 days",
      "order": [
        "F",
        "G"
      ]
    },
    {
      "name": "3 days",
      "order": [
        "A",
        "B",
        "C"
      ]
    },
    {
      "name": "4 days",
      "order": [
        "A",
        "B",
        "C",
        "E"
      ]
    },
    {
      "name": "5 days",
      "order": [
        "A",
        "B",
        "C",
        "E",
        "D"
      ]
    }
  ],
  "defaultRotation": "3 days"
};
