// Exercise library. Built from the research docs (exercise rankings v2, longevity plan,
// muscle-gain doc). Demo links are the ones used in those docs; where the docs had none,
// a YouTube search link is used instead.
//
// Fields:
//   id        stable id (never change it once logged: history uses it)
//   name      display name
//   muscles   { muscle: weight } — 1 = direct (hard set counts fully), 0.5 = indirect
//   load      'db' dumbbell (kg per hand) | 'bw' bodyweight (+kg added) | 'machine' | 'cable' | 'band' | 'bb' barbell
//   perSide   true = reps are counted per arm/leg
//   mode      'reps' (default) | 'time' (seconds)
//   place     'home' | 'gym' | 'both'
//   harder    ids of harder variations (suggested when bodyweight sets top out)
//   demo      demo page
(function () {
  const yt = (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q + ' exercise form');
  const SL = (slug) => 'https://www.strengthlog.com/' + slug + '/';

  window.MUSCLES = {
    chest: 'Chest', lats: 'Lats / upper back', midback: 'Mid-back', traps: 'Upper traps',
    frontdelts: 'Front delts', sidedelts: 'Side delts', reardelts: 'Rear delts',
    triceps: 'Triceps', biceps: 'Biceps', forearms: 'Forearms',
    quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', adductors: 'Adductors',
    calves: 'Calves', abs: 'Abs / trunk'
  };

  window.EXERCISES = [
    // ---------- Chest / push ----------
    { id: 'db-press', name: 'Dumbbell bench press', muscles: { chest: 1, triceps: 0.5, frontdelts: 0.5 }, load: 'db', place: 'both', demo: SL('dumbbell-chest-press') },
    { id: 'db-incline-press', name: 'Incline dumbbell press', muscles: { chest: 1, frontdelts: 0.5, triceps: 0.5 }, load: 'db', place: 'both', demo: SL('dumbbell-incline-press') },
    { id: 'db-floor-press', name: 'Dumbbell floor press', muscles: { chest: 1, triceps: 0.5, frontdelts: 0.5 }, load: 'db', place: 'home', demo: SL('dumbbell-floor-press') },
    { id: 'db-fly', name: 'Dumbbell fly', muscles: { chest: 1 }, load: 'db', place: 'both', demo: SL('dumbbell-chest-fly') },
    { id: 'machine-chest-press', name: 'Machine chest press', muscles: { chest: 1, triceps: 0.5, frontdelts: 0.5 }, load: 'machine', place: 'gym', demo: SL('machine-chest-press') },
    { id: 'cable-fly', name: 'Cable fly', muscles: { chest: 1 }, load: 'cable', place: 'gym', demo: SL('standing-cable-chest-fly') },
    { id: 'push-up', name: 'Push-up', muscles: { chest: 1, triceps: 0.5, frontdelts: 0.5 }, load: 'bw', place: 'home', demo: SL('push-up'), harder: ['deficit-push-up'] },
    { id: 'deficit-push-up', name: 'Deficit push-up', muscles: { chest: 1, triceps: 0.5, frontdelts: 0.5 }, load: 'bw', place: 'home', demo: 'https://generationiron.com/deficit-push-up-exercise-guide/', harder: ['rings-push-up', 'archer-push-up'] },
    { id: 'rings-push-up', name: 'Push-up, feet in rings', muscles: { chest: 1, triceps: 0.5, frontdelts: 0.5, abs: 0.5 }, load: 'bw', place: 'home', demo: SL('push-ups-with-feet-in-rings'), harder: ['archer-push-up'] },
    { id: 'archer-push-up', name: 'Archer push-up', muscles: { chest: 1, triceps: 0.5, frontdelts: 0.5 }, load: 'bw', perSide: true, place: 'home', demo: yt('archer push up'), harder: ['one-arm-push-up'] },
    { id: 'one-arm-push-up', name: 'One-arm push-up', muscles: { chest: 1, triceps: 0.5, frontdelts: 0.5, abs: 0.5 }, load: 'bw', perSide: true, place: 'home', demo: 'https://www.puregym.com/exercises/chest/press-up/one-arm-push-ups/' },
    { id: 'dip', name: 'Dip (bar)', muscles: { chest: 1, triceps: 1, frontdelts: 0.5 }, load: 'bw', place: 'both', demo: SL('bar-dip'), harder: ['ring-dip'] },
    { id: 'ring-dip', name: 'Ring dip', muscles: { chest: 1, triceps: 1, frontdelts: 0.5 }, load: 'bw', place: 'home', demo: SL('ring-dip') },

    // ---------- Back / pull ----------
    { id: 'pull-up', name: 'Pull-up', muscles: { lats: 1, biceps: 0.5, midback: 0.5, traps: 0.5 }, load: 'bw', place: 'both', demo: SL('pull-up'), harder: ['archer-pull-up'] },
    { id: 'chin-up', name: 'Chin-up', muscles: { lats: 1, biceps: 1, midback: 0.5 }, load: 'bw', place: 'both', demo: SL('chin-up'), harder: ['archer-pull-up'] },
    { id: 'archer-pull-up', name: 'Archer pull-up', muscles: { lats: 1, biceps: 0.5, midback: 0.5 }, load: 'bw', perSide: true, place: 'home', demo: 'https://exrx.net/WeightExercises/LatissimusDorsi/BWArcherPullup', harder: ['one-arm-pull-up-neg'] },
    { id: 'one-arm-pull-up-neg', name: 'One-arm pull-up negative', muscles: { lats: 1, biceps: 0.5 }, load: 'bw', perSide: true, place: 'home', demo: yt('one arm pull up negative') },
    { id: 'lat-pulldown', name: 'Lat pulldown', muscles: { lats: 1, biceps: 0.5, midback: 0.5 }, load: 'machine', place: 'gym', demo: SL('lat-pulldown-with-pronated-grip') },
    { id: 'db-row', name: 'One-arm dumbbell row', muscles: { midback: 1, lats: 1, biceps: 0.5, reardelts: 0.5 }, load: 'db', perSide: true, place: 'both', demo: SL('dumbbell-row') },
    { id: 'chest-supported-row', name: 'Chest-supported dumbbell row', muscles: { midback: 1, lats: 1, reardelts: 0.5, biceps: 0.5 }, load: 'db', place: 'both', demo: SL('chest-supported-dumbbell-row') },
    { id: 'ring-row', name: 'Ring row', muscles: { midback: 1, lats: 1, biceps: 0.5, reardelts: 0.5 }, load: 'bw', place: 'home', demo: SL('ring-row') },
    { id: 'machine-row', name: 'Seated machine row', muscles: { midback: 1, lats: 1, biceps: 0.5 }, load: 'machine', place: 'gym', demo: SL('seated-machine-row') },
    { id: 'db-shrug', name: 'Dumbbell shrug', muscles: { traps: 1, forearms: 0.5 }, load: 'db', place: 'both', demo: SL('dumbbell-shrug') },

    // ---------- Shoulders ----------
    { id: 'db-ohp', name: 'Dumbbell overhead press', muscles: { frontdelts: 1, sidedelts: 0.5, triceps: 0.5 }, load: 'db', place: 'both', demo: SL('dumbbell-shoulder-press') },
    { id: 'machine-ohp', name: 'Machine shoulder press', muscles: { frontdelts: 1, sidedelts: 0.5, triceps: 0.5 }, load: 'machine', place: 'gym', demo: SL('machine-shoulder-press') },
    { id: 'db-lateral-raise', name: 'Dumbbell lateral raise', muscles: { sidedelts: 1 }, load: 'db', place: 'both', demo: SL('dumbbell-lateral-raise') },
    { id: 'cable-lateral-raise', name: 'Cable lateral raise', muscles: { sidedelts: 1 }, load: 'cable', perSide: true, place: 'gym', demo: SL('cable-lateral-raise') },
    { id: 'reverse-db-fly', name: 'Reverse dumbbell fly', muscles: { reardelts: 1, midback: 0.5 }, load: 'db', place: 'both', demo: SL('reverse-dumbbell-flyes') },
    { id: 'band-face-pull', name: 'Band face pull', muscles: { reardelts: 1, midback: 0.5 }, load: 'band', place: 'home', demo: SL('banded-face-pull') },
    { id: 'reverse-machine-fly', name: 'Reverse machine fly', muscles: { reardelts: 1 }, load: 'machine', place: 'gym', demo: SL('reverse-machine-fly') },

    // ---------- Arms ----------
    { id: 'db-overhead-triceps', name: 'Dumbbell overhead triceps extension', muscles: { triceps: 1 }, load: 'db', place: 'both', demo: SL('dumbbell-standing-triceps-extension') },
    { id: 'cable-overhead-triceps', name: 'Overhead cable triceps extension', muscles: { triceps: 1 }, load: 'cable', place: 'gym', demo: SL('overhead-cable-triceps-extension') },
    { id: 'pushdown', name: 'Triceps pushdown', muscles: { triceps: 1 }, load: 'cable', place: 'gym', demo: SL('tricep-pushdown-with-bar') },
    { id: 'incline-db-curl', name: 'Incline dumbbell curl', muscles: { biceps: 1, forearms: 0.5 }, load: 'db', place: 'both', demo: SL('incline-dumbbell-curl') },
    { id: 'db-preacher-curl', name: 'Dumbbell preacher curl', muscles: { biceps: 1, forearms: 0.5 }, load: 'db', place: 'gym', demo: SL('dumbbell-preacher-curl') },
    { id: 'hammer-curl', name: 'Hammer curl', muscles: { biceps: 1, forearms: 1 }, load: 'db', place: 'both', demo: SL('hammer-curl') },
    { id: 'bayesian-curl', name: 'Bayesian cable curl', muscles: { biceps: 1 }, load: 'cable', perSide: true, place: 'gym', demo: SL('bayesian-curl') },
    { id: 'wrist-curl', name: 'Dumbbell wrist curl', muscles: { forearms: 1 }, load: 'db', place: 'both', demo: SL('dumbbell-wrist-curl') },
    { id: 'wrist-extension', name: 'Dumbbell wrist extension', muscles: { forearms: 1 }, load: 'db', place: 'both', demo: SL('dumbbell-wrist-extension') },

    // ---------- Legs ----------
    { id: 'bulgarian-split-squat', name: 'Bulgarian split squat', muscles: { quads: 1, glutes: 1, adductors: 0.5 }, load: 'db', perSide: true, place: 'both', demo: SL('bulgarian-split-squat') },
    { id: 'goblet-squat', name: 'Goblet squat', muscles: { quads: 1, glutes: 0.5, adductors: 0.5 }, load: 'db', place: 'both', demo: SL('goblet-squat'), harder: ['pistol-squat'] },
    { id: 'pistol-squat', name: 'Pistol squat (to box)', muscles: { quads: 1, glutes: 0.5 }, load: 'bw', perSide: true, place: 'home', demo: SL('pistol-squat') },
    { id: 'step-up', name: 'Dumbbell step-up', muscles: { quads: 1, glutes: 0.5 }, load: 'db', perSide: true, place: 'both', demo: SL('step-up') },
    { id: 'sissy-squat', name: 'Sissy squat', muscles: { quads: 1 }, load: 'bw', place: 'home', demo: 'https://www.barbend.com/sissy-squat/' },
    { id: 'reverse-nordic', name: 'Reverse Nordic', muscles: { quads: 1 }, load: 'bw', place: 'home', demo: SL('reverse-nordic') },
    { id: 'squat', name: 'Squat (barbell)', muscles: { quads: 1, glutes: 1, adductors: 0.5 }, load: 'bb', place: 'gym', demo: SL('squat') },
    { id: 'hack-squat', name: 'Hack squat', muscles: { quads: 1, glutes: 0.5, adductors: 0.5 }, load: 'machine', place: 'gym', demo: SL('hack-squat-machine') },
    { id: 'leg-press', name: 'Leg press', muscles: { quads: 1, glutes: 1, adductors: 0.5 }, load: 'machine', place: 'gym', demo: SL('leg-press') },
    { id: 'leg-extension', name: 'Leg extension', muscles: { quads: 1 }, load: 'machine', place: 'gym', demo: SL('leg-extension') },
    { id: 'single-leg-rdl', name: 'Single-leg Romanian deadlift', muscles: { hamstrings: 1, glutes: 1 }, load: 'db', perSide: true, place: 'both', demo: SL('single-leg-romanian-deadlift') },
    { id: 'db-rdl', name: 'Dumbbell Romanian deadlift', muscles: { hamstrings: 1, glutes: 1 }, load: 'db', place: 'both', demo: SL('dumbbell-romanian-deadlift') },
    { id: 'nordic-curl', name: 'Nordic hamstring curl (lowering)', muscles: { hamstrings: 1 }, load: 'bw', place: 'home', demo: SL('nordic-hamstring-eccentric') },
    { id: 'band-leg-curl', name: 'Seated band leg curl', muscles: { hamstrings: 1 }, load: 'band', place: 'home', demo: 'https://www.puregym.com/exercises/legs/hamstring-exercises/hamstring-curls/banded-hamstring-curl/' },
    { id: 'ball-leg-curl', name: 'Leg curl on ball', muscles: { hamstrings: 1, glutes: 0.5 }, load: 'bw', place: 'home', demo: SL('leg-curl-on-ball'), harder: ['nordic-curl'] },
    { id: 'seated-leg-curl', name: 'Seated leg curl', muscles: { hamstrings: 1 }, load: 'machine', place: 'gym', demo: SL('seated-leg-curl') },
    { id: 'lying-leg-curl', name: 'Lying leg curl', muscles: { hamstrings: 1 }, load: 'machine', place: 'gym', demo: SL('lying-leg-curl') },
    { id: 'back-extension', name: '45° back extension', muscles: { hamstrings: 1, glutes: 1 }, load: 'bw', place: 'gym', demo: SL('back-extension') },
    { id: 'hip-thrust', name: 'Hip thrust', muscles: { glutes: 1, hamstrings: 0.5 }, load: 'db', place: 'both', demo: SL('hip-thrust') },
    { id: 'single-leg-hip-thrust', name: 'Single-leg hip thrust', muscles: { glutes: 1, hamstrings: 0.5 }, load: 'bw', perSide: true, place: 'home', demo: SL('one-legged-hip-thrust') },
    { id: 'copenhagen-plank', name: 'Copenhagen plank', muscles: { adductors: 1, abs: 0.5 }, load: 'bw', perSide: true, mode: 'time', place: 'home', demo: SL('copenhagen-plank') },
    { id: 'hip-adduction', name: 'Hip adduction machine', muscles: { adductors: 1 }, load: 'machine', place: 'gym', demo: SL('hip-adduction-machine') },
    { id: 'single-leg-calf-raise', name: 'Single-leg calf raise on a step', muscles: { calves: 1 }, load: 'db', perSide: true, place: 'home', demo: 'https://www.puregym.com/exercises/legs/calf-exercises/single-leg-calf-raises/' },
    { id: 'standing-calf-raise', name: 'Standing calf raise', muscles: { calves: 1 }, load: 'machine', place: 'gym', demo: SL('standing-calf-raise') },
    { id: 'seated-calf-raise', name: 'Seated calf raise', muscles: { calves: 1 }, load: 'machine', place: 'gym', demo: SL('seated-calf-raise') },

    // ---------- Trunk ----------
    { id: 'hanging-knee-raise', name: 'Hanging knee raise', muscles: { abs: 1 }, load: 'bw', place: 'both', demo: SL('hanging-knee-raise'), harder: ['hanging-leg-raise'] },
    { id: 'hanging-leg-raise', name: 'Hanging leg raise', muscles: { abs: 1 }, load: 'bw', place: 'both', demo: SL('hanging-leg-raise') },
    { id: 'ab-rollout', name: 'Ab-wheel / ring rollout', muscles: { abs: 1 }, load: 'bw', place: 'home', demo: SL('kneeling-ab-wheel-roll-out') },
    { id: 'cable-crunch', name: 'Cable crunch', muscles: { abs: 1 }, load: 'cable', place: 'gym', demo: SL('cable-crunch') },
    { id: 'plank', name: 'Plank', muscles: { abs: 1 }, load: 'bw', mode: 'time', place: 'home', demo: SL('plank') },
    { id: 'side-plank', name: 'Side plank', muscles: { abs: 1 }, load: 'bw', perSide: true, mode: 'time', place: 'home', demo: SL('side-plank') },
    { id: 'dead-hang', name: 'Dead hang', muscles: { forearms: 1 }, load: 'bw', mode: 'time', place: 'both', demo: yt('dead hang') }
  ];

  window.EXERCISE_BY_ID = Object.fromEntries(window.EXERCISES.map((e) => [e.id, e]));
})();
