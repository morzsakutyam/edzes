// STARTER PLAN — sessions A, B, C from the longevity doc (section 8) and the extra workouts
// X (Heria leg video) and ATG (knee mini-protocol) from the user's Excel (10 Dec 2026), plus the
// 2–3 arm sets per week the research summary recommends (overhead triceps extension,
// incline curls). Rep ranges, rest and effort follow the muscle-gain doc and the
// exercise rankings (6–30 reps all grow muscle near failure; 2–3 min rest on big lifts,
// 60–90 s on isolation or inside supersets; sets end 0–2 reps in reserve).
//
// This is data, not code: edit it in the app (Settings → Plan) or replace it by
// importing a plan JSON file. Item fields:
//   ex           exercise id from js/exercises.js
//   group        items with the same group letter in a workout form a superset (2 or 3)
//   sets         working sets
//   reps         [min, max] target range (seconds for timed exercises)
//   rest         seconds of rest after a set of this exercise
//   progression  true = double progression picks the next target; false = repeat last time
//   startKg      optional first-time suggestion
//   step         optional fixed kg step for this exercise (default: automatic, see settings)
//   source       where the choice comes from (shown in the Excel)
// Workout field rotation:false = extra workout, not part of the suggested A → B → C turn.
// Rest: 60 s after the last exercise of a superset (user's choice, 10 Dec 2026).
//   note         short cue shown under the exercise
// rotations: named turns you pick on the home screen (2–5 workouts); workouts not in the active
//   turn are listed as extra workouts. D and E are placeholders until the real ones are written.
window.STARTER_PLAN = {
  "format": "edzes-plan",
  "version": 1,
  "id": "starter-2026-12c",
  "name": "Starter plan (A–E turns + X, ATG)",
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
      "lats": 10,
      "midback": 7,
      "traps": 10,
      "frontdelts": 10,
      "sidedelts": 10,
      "reardelts": 5,
      "triceps": 6,
      "biceps": 6,
      "forearms": 6,
      "quads": 10,
      "hamstrings": 7,
      "glutes": 10,
      "adductors": 4,
      "calves": 4,
      "abs": 5
    }
  },
  "warmup": "5 min: ankle + hip mobility · single-leg stance 2 × 30 s per side · deep squat hold",
  "workouts": [
    {
      "id": "A",
      "name": "A · Legs + pull",
      "items": [
        {
          "ex": "bulgarian-split-squat",
          "group": "a",
          "sets": 4,
          "reps": [
            8,
            12
          ],
          "rest": 30,
          "progression": true,
          "note": "Deep. Front foot far enough forward to feel the glute.",
          "source": "Longevity doc §8 session A (4 sets); rankings: home quads/glutes"
        },
        {
          "ex": "pull-up",
          "group": "a",
          "sets": 4,
          "reps": [
            6,
            12
          ],
          "rest": 60,
          "progression": true,
          "note": "Full hang at the bottom. Above 12 reps: add weight, or move to the harder version (L-sit pull-up).",
          "source": "Longevity §8 A (4 sets); rankings: lats #1"
        },
        {
          "ex": "single-leg-rdl",
          "group": "b",
          "sets": 4,
          "reps": [
            8,
            12
          ],
          "rest": 30,
          "progression": true,
          "note": "Hips back, flat back, feel the hamstring stretch.",
          "source": "Longevity §8 A hip hinge (4 sets); rankings: home hamstrings"
        },
        {
          "ex": "db-row",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 60,
          "progression": true,
          "note": "Full stretch at the bottom.",
          "source": "Longevity §8 A (3 sets); rankings: lats/mid-back #2"
        },
        {
          "ex": "single-leg-calf-raise",
          "group": "c",
          "sets": 4,
          "reps": [
            10,
            20
          ],
          "rest": 30,
          "progression": true,
          "note": "On a step, 2 s pause in the bottom stretch.",
          "source": "Longevity §8 A (4 sets); rankings: home calves, 2 s bottom pause"
        },
        {
          "ex": "incline-db-curl",
          "group": "c",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 60,
          "progression": true,
          "note": "Arm add-on (summary). Arms hang behind the body.",
          "source": "Summary: add 2–3 arm sets; rankings: biceps #1"
        }
      ]
    },
    {
      "id": "B",
      "name": "B · Push + shoulders + trunk",
      "items": [
        {
          "ex": "dip",
          "group": "a",
          "sets": 4,
          "reps": [
            6,
            12
          ],
          "rest": 30,
          "progression": true,
          "note": "Deep, controlled. Above 12 reps: add weight or rings.",
          "source": "Longevity §8 B (4 sets); rankings: chest #4"
        },
        {
          "ex": "hanging-leg-raise",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 60,
          "progression": true,
          "note": "No swinging.",
          "source": "Longevity §8 B (3 sets); rankings: abs"
        },
        {
          "ex": "db-ohp",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 30,
          "progression": true,
          "note": "",
          "source": "Longevity §8 B (3 sets); rankings: front delts"
        },
        {
          "ex": "db-shrug",
          "group": "b",
          "sets": 3,
          "reps": [
            15,
            30
          ],
          "rest": 60,
          "progression": true,
          "note": "1–2 s hold at the top (rankings: 15–30 reps at home).",
          "source": "Longevity §8 B (3 sets); rankings home: 15–30 reps"
        },
        {
          "ex": "deficit-push-up",
          "group": "c",
          "sets": 3,
          "reps": [
            8,
            20
          ],
          "rest": 30,
          "progression": true,
          "note": "Chest below hand level. Above 20: harder version (explosive push-up), or diamond for triceps.",
          "source": "Longevity §8 B (3 sets); rankings: home chest"
        },
        {
          "ex": "db-lateral-raise",
          "group": "c",
          "sets": 4,
          "reps": [
            12,
            20
          ],
          "rest": 60,
          "progression": true,
          "note": "",
          "source": "Longevity §8 B (4 sets); rankings: side delts #1"
        },
        {
          "ex": "db-overhead-triceps",
          "sets": 3,
          "reps": [
            10,
            15
          ],
          "rest": 60,
          "progression": true,
          "note": "Arm add-on (summary). Best evidence for the long head.",
          "source": "Summary: add 2–3 arm sets; rankings: triceps #1 (Maeo 2023)"
        }
      ]
    },
    {
      "id": "C",
      "name": "C · Full body",
      "items": [
        {
          "ex": "goblet-squat",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            15
          ],
          "rest": 30,
          "progression": true,
          "note": "As deep as you can with a flat back. When 24 kg is too light: pause or pistol.",
          "source": "Longevity §8 C (3 sets); muscle-gain doc 8–15 reps"
        },
        {
          "ex": "pull-up",
          "group": "a",
          "sets": 3,
          "reps": [
            6,
            12
          ],
          "rest": 60,
          "progression": true,
          "note": "",
          "source": "Longevity §8 C (3 sets)"
        },
        {
          "ex": "db-floor-press",
          "group": "b",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 30,
          "progression": true,
          "note": "",
          "source": "Longevity §8 C floor/bench press (3 sets)"
        },
        {
          "ex": "nordic-curl",
          "group": "b",
          "sets": 3,
          "reps": [
            4,
            8
          ],
          "rest": 60,
          "progression": true,
          "note": "Lower as slowly as you can; stop when you cannot slow the fall.",
          "source": "Longevity §8 C Nordic or hip thrust (3 sets); muscle-gain doc 4–8"
        },
        {
          "ex": "step-up",
          "group": "c",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 30,
          "progression": true,
          "note": "Push with the top leg only.",
          "source": "Longevity §8 C (3 sets)"
        },
        {
          "ex": "db-lateral-raise",
          "group": "c",
          "sets": 3,
          "reps": [
            12,
            20
          ],
          "rest": 60,
          "progression": true,
          "note": "",
          "source": "Longevity §8 C (3 sets)"
        },
        {
          "ex": "db-shrug",
          "sets": 3,
          "reps": [
            15,
            30
          ],
          "rest": 60,
          "progression": true,
          "note": "",
          "source": "Longevity §8 C (3 sets)"
        }
      ]
    },
    {
      "id": "D",
      "name": "D · Placeholder (upper)",
      "items": [
        {
          "ex": "db-floor-press",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 30,
          "progression": true,
          "note": "Placeholder",
          "source": "Placeholder — replace with your own D/E"
        },
        {
          "ex": "db-row",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 60,
          "progression": true,
          "note": "Placeholder",
          "source": "Placeholder — replace with your own D/E"
        },
        {
          "ex": "db-lateral-raise",
          "group": null,
          "sets": 2,
          "reps": [
            12,
            20
          ],
          "rest": 60,
          "progression": true,
          "note": "Placeholder",
          "source": "Placeholder — replace with your own D/E"
        }
      ]
    },
    {
      "id": "E",
      "name": "E · Placeholder (lower)",
      "items": [
        {
          "ex": "goblet-squat",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 30,
          "progression": true,
          "note": "Placeholder",
          "source": "Placeholder — replace with your own D/E"
        },
        {
          "ex": "single-leg-rdl",
          "group": "a",
          "sets": 3,
          "reps": [
            8,
            12
          ],
          "rest": 60,
          "progression": true,
          "note": "Placeholder",
          "source": "Placeholder — replace with your own D/E"
        },
        {
          "ex": "single-leg-calf-raise",
          "group": null,
          "sets": 2,
          "reps": [
            10,
            15
          ],
          "rest": 60,
          "progression": true,
          "note": "Placeholder",
          "source": "Placeholder — replace with your own D/E"
        }
      ]
    },
    {
      "id": "X",
      "name": "X · Leg video (Heria)",
      "rotation": false,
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
          "note": "Box- or wall-assisted, 20 s per leg. Lower box = harder.",
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds"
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
          "note": "Reps done in 40 s.",
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds"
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
          "note": "Bodyweight, 20 s per leg. Slow down, explode up.",
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds"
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
          "note": "Reps done in 40 s.",
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds"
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
          "note": "Bodyweight, 20 s per leg.",
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds"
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
          "note": "Reps done in 40 s (both legs counted).",
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds"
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
          "note": "8 × 5 s alternating = 40 s. Rest up to 5 min, then next round.",
          "source": "Heria \"Best Home Calisthenics Leg Workout\": 40 s work (20 s per leg), 20 s rest, 3 rounds"
        }
      ]
    },
    {
      "id": "ATG",
      "name": "ATG · Knee mini-protocol",
      "rotation": false,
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
          "note": "1 rep = 1 minute backwards.",
          "source": "Ben Patrick (KneesOverToesGuy) with Bryan Johnson: every other day"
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
          "note": "Slow reps per side; or 30 s pause at the bottom = 1 rep.",
          "source": "Ben Patrick (KneesOverToesGuy) with Bryan Johnson: every other day"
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
          "note": "Build up to 25.",
          "source": "Ben Patrick (KneesOverToesGuy) with Bryan Johnson: every other day"
        }
      ]
    }
  ],
  "rotations": [
    {
      "name": "2 days",
      "order": [
        "A",
        "B"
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
        "D"
      ]
    },
    {
      "name": "5 days",
      "order": [
        "A",
        "B",
        "C",
        "D",
        "E"
      ]
    }
  ],
  "defaultRotation": "3 days"
};
