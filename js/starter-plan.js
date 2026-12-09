// STARTER PLAN — sessions A, B, C from the longevity doc (section 8), plus the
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
//   step         optional kg step for this exercise (default: settings.loadStepKg)
//   note         short cue shown under the exercise
window.STARTER_PLAN = {
  format: 'edzes-plan',
  version: 1,
  id: 'starter-2026-12',
  name: 'Starter plan (longevity doc A/B/C)',
  starter: true,
  settings: {
    loadStepKg: 2.5,        // GazoFitness Hardcore set: 2.5 kg steps
    deloadEveryWeeks: 6,    // every 6th week is a deload: half the sets, 3+ RIR
    rirTarget: '0–2',
    weeklySetTarget: 10,    // used for any muscle without its own target below
    // Weekly set targets from the longevity doc's table (section 8). Direct sets there; the app's
    // estimate also counts indirect work as 0.5, so it reads a little higher for some muscles.
    // Muscles not listed (front/rear delts, mid-back, forearms, adductors, abs) have no target line.
    muscleTargets: { quads: 10, hamstrings: 7, glutes: 10, lats: 10, chest: 10, sidedelts: 10, traps: 6, biceps: 6, triceps: 6, calves: 4 }
  },
  warmup: '5 min: ankle + hip mobility · single-leg stance 2 × 30 s per side · deep squat hold',
  workouts: [
    {
      id: 'A', name: 'A · Legs + pull',
      items: [
        { ex: 'bulgarian-split-squat', group: 'a', sets: 4, reps: [8, 12], rest: 30, progression: true, note: 'Deep. Front foot far enough forward to feel the glute.' },
        { ex: 'pull-up', group: 'a', sets: 4, reps: [6, 12], rest: 120, progression: true, note: 'Full hang at the bottom. Above 12 reps: add weight or go archer.' },
        { ex: 'single-leg-rdl', group: 'b', sets: 4, reps: [8, 12], rest: 30, progression: true, note: 'Hips back, flat back, feel the hamstring stretch.' },
        { ex: 'db-row', group: 'b', sets: 3, reps: [8, 12], rest: 90, progression: true, note: 'Full stretch at the bottom.' },
        { ex: 'single-leg-calf-raise', group: 'c', sets: 4, reps: [10, 20], rest: 30, progression: true, note: 'On a step, 2 s pause in the bottom stretch.' },
        { ex: 'incline-db-curl', group: 'c', sets: 3, reps: [8, 15], rest: 60, progression: true, note: 'Arm add-on (summary). Arms hang behind the body.' }
      ]
    },
    {
      id: 'B', name: 'B · Push + shoulders + trunk',
      items: [
        { ex: 'dip', group: 'a', sets: 4, reps: [6, 12], rest: 30, progression: true, note: 'Deep, controlled. Above 12 reps: add weight or rings.' },
        { ex: 'hanging-leg-raise', group: 'a', sets: 3, reps: [8, 15], rest: 120, progression: true, note: 'No swinging.' },
        { ex: 'db-ohp', group: 'b', sets: 3, reps: [8, 12], rest: 30, progression: true, note: '' },
        { ex: 'db-shrug', group: 'b', sets: 3, reps: [15, 30], rest: 90, progression: true, note: '1–2 s hold at the top (rankings: 15–30 reps at home).' },
        { ex: 'deficit-push-up', group: 'c', sets: 3, reps: [8, 20], rest: 30, progression: true, note: 'Chest below hand level. Above 20: feet in rings or archer.' },
        { ex: 'db-lateral-raise', group: 'c', sets: 4, reps: [12, 20], rest: 90, progression: true, note: '' },
        { ex: 'db-overhead-triceps', sets: 3, reps: [10, 15], rest: 60, progression: true, note: 'Arm add-on (summary). Best evidence for the long head.' }
      ]
    },
    {
      id: 'C', name: 'C · Full body',
      items: [
        { ex: 'goblet-squat', group: 'a', sets: 3, reps: [8, 15], rest: 30, progression: true, note: 'As deep as you can with a flat back. When 24 kg is too light: pause or pistol.' },
        { ex: 'pull-up', group: 'a', sets: 3, reps: [6, 12], rest: 120, progression: true, note: '' },
        { ex: 'db-floor-press', group: 'b', sets: 3, reps: [8, 12], rest: 30, progression: true, note: '' },
        { ex: 'nordic-curl', group: 'b', sets: 3, reps: [4, 8], rest: 120, progression: true, note: 'Lower as slowly as you can; stop when you cannot slow the fall.' },
        { ex: 'step-up', group: 'c', sets: 3, reps: [8, 12], rest: 30, progression: true, note: 'Push with the top leg only.' },
        { ex: 'db-lateral-raise', group: 'c', sets: 3, reps: [12, 20], rest: 90, progression: true, note: '' },
        { ex: 'db-shrug', sets: 3, reps: [15, 30], rest: 60, progression: true, note: '' }
      ]
    }
  ]
};
