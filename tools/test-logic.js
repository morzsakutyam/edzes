// Automated checks of the training rules in js/logic.js (no browser needed).
// Run: node tools/test-logic.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let recs = new Map();
const kv = new Map();
const DB = {
  all: (type) => [...recs.values()].filter((r) => (!type || r.type === type) && !r.deleted),
  get: (id) => recs.get(id),
  allRaw: () => [...recs.values()],
  kvGet: (k, d) => (kv.has(k) ? kv.get(k) : d)
};
const ctx = { window: {}, DB, console, Date, Math, JSON, Object, Array, Number, String, Map, Set };
ctx.window.DB = DB;
vm.createContext(ctx);
for (const f of ['js/exercises.js', 'js/starter-plan.js', 'js/logic.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx);
const L = ctx.window.Logic;
const plan = JSON.parse(JSON.stringify(ctx.window.STARTER_PLAN));
kv.set('plan', plan);

let n = 0, failed = 0;
function check(name, cond, extra) {
  n++;
  if (cond) console.log('  ok   ' + name);
  else { failed++; console.log('  FAIL ' + name + (extra ? '  → ' + JSON.stringify(extra) : '')); }
}

const DAY = 864e5;
let idc = 0;
function session(daysAgo, workoutId, sets, mode = 'normal') {
  const t = Date.now() - daysAgo * DAY;
  const s = { id: 's' + (++idc), type: 'session', workoutId, workoutName: workoutId, mode, startedAt: t, endedAt: t + 45 * 60000, updatedAt: t };
  recs.set(s.id, s);
  sets.forEach(([ex, kg, reps, kind], i) => {
    const r = { id: 'x' + (++idc), type: 'set', sessionId: s.id, ex, order: 0, n: i + 1, kg, reps, kind: kind || 'normal', at: t + i, updatedAt: t };
    recs.set(r.id, r);
  });
  return s;
}
const reset = () => { recs = new Map(); };
const item = (ex, sets, rmin, rmax, extra) => Object.assign({ ex, sets, reps: [rmin, rmax], rest: 90, progression: true }, extra || {});

console.log('Double progression');
reset();
session(3, 'A', [['db-row', 20, 12], ['db-row', 20, 12], ['db-row', 20, 12]]);
let t = L.targetFor(item('db-row', 3, 8, 12), plan, 'normal');
check('all sets at top → +2.5 kg, back to bottom of range', t.kg === 22.5 && t.reps.every((r) => r === 8), t);

reset();
session(3, 'A', [['db-row', 20, 12], ['db-row', 20, 11], ['db-row', 20, 9]]);
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'normal');
check('not all at top → same kg, boxes show last time, goal +1 rep per set (capped at max)', t.kg === 20 && t.reps.join() === '12,11,9' && t.goal.join() === '12,12,10', t);

reset();
session(3, 'A', [['db-row', 20, 12], ['db-row', 20, 12]]);
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'normal');
check('only 2 of 3 planned sets done → no weight increase yet', t.kg === 20, t);

reset();
session(10, 'A', [['db-row', 22.5, 7], ['db-row', 22.5, 6], ['db-row', 22.5, 6]]);
session(3, 'A', [['db-row', 22.5, 7], ['db-row', 22.5, 7], ['db-row', 22.5, 6]]);
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'normal');
check('below range twice in a row → one step lighter', t.kg === 20 && t.reps[0] === 8, t);

reset();
session(3, 'A', [['pull-up', 0, 12], ['pull-up', 0, 12], ['pull-up', 0, 12], ['pull-up', 0, 12]]);
t = L.targetFor(item('pull-up', 4, 6, 12), plan, 'normal');
check('bodyweight at top → +1 kg added (under 15 kg), suggests the harder version', t.kg === 1 && /L-sit pull-up/.test(t.hint), t);

reset();
session(3, 'A', [['db-row', 20, 10], ['db-row', 20, 9], ['db-row', 20, 8]]);
t = L.targetFor(item('db-row', 3, 8, 12, { progression: false }), plan, 'normal');
check('progression off → repeat last time exactly', t.kg === 20 && t.reps.join() === '10,9,8', t);

t = L.targetFor(item('db-row', 4, 8, 12), plan, 'light');
check('light day → half the sets (4 → 2), same kg', t.sets === 2 && t.kg === 20, t);
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'deload');
check('deload → half the sets rounded up (3 → 2), same kg', t.sets === 2 && t.kg === 20 && /Deload/.test(t.hint), t);

reset();
session(8, 'A', [['db-row', 20, 12], ['db-row', 20, 11], ['db-row', 20, 10]]);
session(2, 'A', [['db-row', 20, 8], ['db-row', 20, 8]], 'light');
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'normal');
check('a light session is shown as "last" but does not lower the target', t.kg === 20 && t.goal.join() === '12,12,11' && /light/.test(t.lastText), t);

reset();
t = L.targetFor(item('db-row', 3, 8, 12, { startKg: 15 }), plan, 'normal');
check('first time uses the plan start kg', t.kg === 15 && t.reps[0] === 8, t);
t = L.targetFor(item('pull-up', 3, 6, 12), plan, 'normal');
check('first time bodyweight starts at +0 kg', t.kg === 0 && /bodyweight/.test(t.hint), t);

reset();
session(3, 'C', [['plank', 0, 60], ['plank', 0, 60]]);
t = L.targetFor(item('plank', 2, 30, 60), plan, 'normal');
check('timed exercise at top → suggests weight/harder version, keeps seconds', t.reps[0] === 60 && /harder/.test(t.hint), t);

console.log('Comparison and warnings');
check('heavier = better', L.compare([{ kg: 22.5, reps: 8 }], [{ kg: 20, reps: 12 }]).status === 'up');
check('same kg more reps = better', L.compare([{ kg: 20, reps: 10 }, { kg: 20, reps: 10 }], [{ kg: 20, reps: 10 }, { kg: 20, reps: 9 }]).status === 'up');
const big = L.compare([{ kg: 20, reps: 7 }, { kg: 20, reps: 6 }], [{ kg: 20, reps: 10 }, { kg: 20, reps: 9 }]);
check('≥20% fewer reps at same kg = big drop', big.status === 'down' && big.bigDrop === true, big);

reset();
session(21, 'A', [['db-row', 20, 10], ['db-row', 20, 10]]);
session(14, 'A', [['db-row', 20, 10], ['db-row', 20, 10]]);
session(7, 'A', [['db-row', 20, 10], ['db-row', 20, 10]]);
const last = session(0, 'A', [['db-row', 20, 10], ['db-row', 20, 10]]);
let fb = L.sessionFeedback(last, plan);
const row = fb.items.find((x) => x.ex.id === 'db-row');
check('no progress in 3 sessions → stall warning', row && row.flags.some((f) => /No progress in 3 sessions/.test(f)), row && row.flags);

reset();
session(9, 'A', [['db-row', 20, 10], ['bulgarian-split-squat', 20, 10]]);
session(5, 'B', [['db-row', 20, 7], ['bulgarian-split-squat', 20, 7]]);
const s3 = session(1, 'C', [['db-row', 20, 5], ['bulgarian-split-squat', 20, 5]]);
fb = L.sessionFeedback(s3, plan);
check('two sessions in a row below last time → early deload advice', fb.sessionFlags.some((f) => /deload/.test(f)), fb.sessionFlags);

console.log('Audit fixes (v1.1)');
reset();
session(10, 'A', [['pull-up', 20, 5], ['pull-up', 20, 5], ['pull-up', 20, 4]]);
session(3, 'A', [['pull-up', 20, 5], ['pull-up', 20, 4], ['pull-up', 20, 4]]);
t = L.targetFor(item('pull-up', 3, 6, 12), plan, 'normal');
check('weighted pull-up below range twice → added kg one step lower (+17.5)', t.kg === 17.5 && t.reps[0] === 6, t);
reset();
session(10, 'A', [['pull-up', 1, 4], ['pull-up', 1, 4]]);
session(3, 'A', [['pull-up', 1, 4], ['pull-up', 1, 3]]);
t = L.targetFor(item('pull-up', 2, 6, 12), plan, 'normal');
check('…never below bodyweight (+1 → bodyweight)', t.kg === 0, t);
reset();
session(10, 'A', [['pull-up', 0, 4], ['pull-up', 0, 4]]);
session(3, 'A', [['pull-up', 0, 4], ['pull-up', 0, 3]]);
t = L.targetFor(item('pull-up', 2, 6, 12), plan, 'normal');
check('unweighted and below range twice → suggests an easier version', t.kg === 0 && /easier/.test(t.hint), t);

const up = L.compare([{ kg: 22.5, reps: 8 }, { kg: 22.5, reps: 8 }, { kg: 22.5, reps: 8 }], [{ kg: 20, reps: 10 }, { kg: 20, reps: 10 }, { kg: 20, reps: 10 }]);
check('20×10 → 22.5×8 is "heavier" and NOT a big drop (planned rep reset)', up.status === 'up' && !up.bigDrop, up);
const crash = L.compare([{ kg: 22.5, reps: 1 }], [{ kg: 20, reps: 10 }]);
check('heavier but far weaker (22.5×1 vs 20×10) → big drop flagged', crash.bigDrop === true, crash);
const lighter = L.compare([{ kg: 15, reps: 6 }], [{ kg: 20, reps: 10 }]);
check('lighter and far weaker → big drop flagged', lighter.status === 'down' && lighter.bigDrop === true, lighter);
const fewer = L.compare([{ kg: 20, reps: 11 }, { kg: 20, reps: 11 }], [{ kg: 20, reps: 10 }, { kg: 20, reps: 10 }, { kg: 20, reps: 10 }]);
check('fewer sets is never reported as "better"', fewer.status === 'same' && /Fewer sets/.test(fewer.text), fewer);
const backoff = L.compare([{ kg: 25, reps: 8 }, { kg: 20, reps: 10 }], [{ kg: 25, reps: 8 }, { kg: 25, reps: 8 }]);
check('back-off set at a lighter weight does not count as a main set', backoff.status === 'same' && /1 main set/.test(backoff.text), backoff);

reset();
session(3, 'A', [['db-row', 20, 10], ['db-row', 20, 10], ['db-row', 20, 10]]);
t = L.targetFor(item('db-row', 4, 8, 12, { progression: false }), plan, 'light');
check('light day with progression off → half the sets, 2 reps fewer', t.sets === 2 && t.reps.join() === '8,8' && /Light day/.test(t.hint), t);
reset();
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'light');
check('first-ever session on a light day → light-day effort in the hint', /2\+ reps before failure/.test(t.hint), t);
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'deload');
check('first-ever session on a deload day → deload effort in the hint', /3\+ reps before failure/.test(t.hint), t);

reset();
const swapped = session(0, 'A', [['archer-pull-up', 0, 6], ['archer-pull-up', 0, 6]]);
swapped.cfg = [{ ex: 'archer-pull-up', sets: 2, reps: [5, 10], progression: true }];
fb = L.sessionFeedback(swapped, plan);
const sw = fb.items.find((x) => x.ex.id === 'archer-pull-up');
check('swapped variation still gets a next target (from the saved workout settings)', sw && sw.next && sw.next.goal.join() === '7,7', sw && sw.next);

reset();
session(0, 'A', [['bulgarian-split-squat', 20, 10]], 'deload');
session(0, 'A', [['bulgarian-split-squat', 20, 10]], 'light');
check('deload sets are not counted as weekly working sets; light ones are', L.weeklySets().quads === 1, L.weeklySets());

reset();
session(14, 'A', [['db-row', 20, 12], ['db-row', 20, 12]]);
session(7, 'A', [['db-row', 20, 11], ['db-row', 20, 11]]);
const d2 = session(0, 'A', [['db-row', 20, 10], ['db-row', 20, 10]]);
fb = L.sessionFeedback(d2, plan);
check('one exercise lower two sessions in a row → warning on that exercise', fb.items[0].flags.some((f) => /two sessions in a row/.test(f)), fb.items[0].flags);

console.log('Kg steps, extra workouts (v1.2)');
reset();
session(3, 'A', [['db-lateral-raise', 8, 20], ['db-lateral-raise', 8, 20], ['db-lateral-raise', 8, 20]]);
t = L.targetFor(item('db-lateral-raise', 3, 12, 20), plan, 'normal');
check('under 15 kg → +1 kg (8 → 9)', t.kg === 9, t);
reset();
session(3, 'A', [['db-row', 14, 12], ['db-row', 14, 12], ['db-row', 14, 12]]);
check('14 kg → 15 kg', L.targetFor(item('db-row', 3, 8, 12), plan, 'normal').kg === 15);
reset();
session(3, 'A', [['db-row', 15, 12], ['db-row', 15, 12], ['db-row', 15, 12]]);
check('from 15 kg → +2.5 (15 → 17.5)', L.targetFor(item('db-row', 3, 8, 12), plan, 'normal').kg === 17.5);
check('a fixed step on the exercise wins (15 → 17)', L.targetFor(item('db-row', 3, 8, 12, { step: 2 }), plan, 'normal').kg === 17);
reset();
session(10, 'A', [['db-row', 15, 6], ['db-row', 15, 6]]);
session(3, 'A', [['db-row', 15, 6], ['db-row', 15, 7]]);
check('going down from 15 kg uses the small step (15 → 14)', L.targetFor(item('db-row', 2, 8, 12), plan, 'normal').kg === 14);
reset();
session(9, 'A', [['bulgarian-split-squat', 20, 10], ['bulgarian-split-squat', 20, 10]]);
const xs = session(2, 'X', [['bulgarian-split-squat', 0, 12], ['bulgarian-split-squat', 0, 12]]);
xs.cfg = [{ ex: 'bulgarian-split-squat', sets: 3, reps: [8, 12], progression: false }];
t = L.targetFor(item('bulgarian-split-squat', 2, 8, 12), plan, 'normal', null, 'A');
check('a bodyweight set in the X circuit (progression off) does not lower A\'s 20 kg target', t.kg === 20, t);
t = L.targetFor(item('bulgarian-split-squat', 3, 8, 12, { progression: false }), plan, 'normal', null, 'X');
check('X (progression off) repeats X\'s own last session', t.kg === 0 && t.reps.join() === '12,12,12', t);
reset();
session(3, 'A', [['db-row', 20, 10]]);
session(1, 'ATG', [['tibialis-raise', 0, 20]]);
check('extra workout (ATG) does not move the A → B → C turn', L.nextWorkout(plan).id === 'B', L.nextWorkout(plan).id);

console.log('Weekly sets, deload timing, rotation');
reset();
const today = new Date(); const dow = (today.getDay() + 6) % 7; // days since Monday
session(0, 'A', [['bulgarian-split-squat', 20, 10], ['bulgarian-split-squat', 20, 10], ['db-row', 20, 10], ['db-row', 20, 10, 'warmup']]);
const ws = L.weeklySets();
check('direct sets count 1, indirect 0.5, warm-ups not counted', ws.quads === 2 && ws.glutes === 2 && ws.adductors === 1 && ws.midback === 1 && ws.biceps === 0.5, ws);
if (dow > 0) { session(dow + 1, 'A', [['bulgarian-split-squat', 20, 10]]); check('last week sets are not counted this week', L.weeklySets().quads === 2); }

reset();
for (let w = 1; w <= 5; w++) session(w * 7, 'A', [['db-row', 20, 10]]);
let dl = L.deloadStatus(plan);
check('5 training weeks done → week 6 is a deload', dl.weekNo === 6 && dl.due === true, dl);
session(0, 'A', [['db-row', 20, 5]], 'deload');
dl = L.deloadStatus(plan);
check('after a deload session this week → not due any more', dl.due === false, dl);

reset();
check('no history → first workout (A)', L.nextWorkout(plan).id === 'A');
session(2, 'A', [['db-row', 20, 10]]);
check('after A → B', L.nextWorkout(plan).id === 'B');
session(1, 'C', [['db-row', 20, 10]]);
check('after C → wraps to A', L.nextWorkout(plan).id === 'A');
check('5-day turn (A B C E D): after C comes E', L.nextWorkout(plan, '5 days').id === 'E');
check('2-day turn (F G): nothing of it done yet → F', L.nextWorkout(plan, '2 days').id === 'F', L.nextWorkout(plan, '2 days').id);
check('unknown turn name → default (3 days)', L.nextWorkout(plan, 'nope').id === 'A' && L.activeRotation(plan, 'nope').name === '3 days');
session(0.5, 'E', [['db-lateral-raise', 7, 15]]);
check('5-day turn: after E comes D', L.nextWorkout(plan, '5 days').id === 'D');
check('4-day turn: after E wraps to A', L.nextWorkout(plan, '4 days').id === 'A');
check('3-day turn ignores E (not in it): after C → A', L.nextWorkout(plan, '3 days').id === 'A');
check('4-day turn lists A B C E', L.rotationWorkouts(plan, '4 days').map((w) => w.id).join('') === 'ABCE');
session(0.4, 'D', [['leg-press', 100, 12]]);
check('5-day turn: after D wraps to A', L.nextWorkout(plan, '5 days').id === 'A');
session(0.3, 'F', [['pull-up', 0, 8]]);
check('2-day turn: after F → G', L.nextWorkout(plan, '2 days').id === 'G');

console.log('Exercise snacks, current kg (v1.4)');
reset();
session(3, 'A', [['db-shrug', 20, 15], ['db-shrug', 20, 14]]);
const snackS = session(0.1, 'snack', [['push-up', 0, 20], ['db-shrug', 10, 30]]);
recs.get(snackS.id).snack = true;
check('a snack day does not move the turn', L.nextWorkout(plan).id === 'B', L.nextWorkout(plan).id);
check('a snack day is not "last time" for the targets', L.targetFor({ ex: 'db-shrug', sets: 2, reps: [12, 20], progression: true }, plan, 'normal').kg === 20);
check('snack sets count toward the weekly sets', (L.weeklySets().chest || 0) >= 1, L.weeklySets());
check('current kg = last normal session (snack ignored)', L.currentKg('db-shrug') === 20, L.currentKg('db-shrug'));
const xSess = session(0.05, 'X', [['db-shrug', 4, 25]]);
recs.get(xSess.id).cfg = [{ ex: 'db-shrug', sets: 1, reps: [8, 12], progression: false }];
check('current kg ignores progression-off workouts (X)', L.currentKg('db-shrug') === 20, L.currentKg('db-shrug'));
session(0.02, 'C', [['db-shrug', 22.5, 12]]);
check('same exercise in another workout (C) sets the shared kg', L.currentKg('db-shrug') === 22.5 && L.targetFor({ ex: 'db-shrug', sets: 2, reps: [12, 20], progression: true }, plan, 'normal').kg === 22.5);
check('deload weeks: snack days are not training weeks', L.deloadStatus(plan).weekNo >= 1);

console.log('Audit v1.4 fixes');
reset();
session(2, 'A', [['db-row', 20, 8], ['db-row', 20, 8]], 'light');
t = L.targetFor(item('db-row', 3, 8, 12, { startKg: 15 }), plan, 'normal');
check('only a light session so far → not a progression base: its kg, bottom of the range', t.kg === 20 && t.reps.every((r) => r === 8) && !t.goal && /light/.test(t.lastText), t);
reset();
session(2, 'A', [['db-row', 20, 8]], 'deload');
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'normal');
check('only a deload session so far → same: kg kept, no +reps progression', t.kg === 20 && t.reps[0] === 8 && !t.goal, t);
reset();
session(3, 'A', [['db-row', 20, 10], ['db-row', 20, 10], ['db-row', 20, 10]]);
const open = session(0.01, 'A', [['db-row', 20, 12], ['db-row', 20, 12], ['db-row', 20, 12]]);
recs.get(open.id).endedAt = null; // in progress on the other device, synced half-way
t = L.targetFor(item('db-row', 3, 8, 12), plan, 'normal');
check('an unfinished synced workout does not change the target', t.kg === 20 && t.reps.join() === '10,10,10', t);

console.log('Exports');
reset();
session(1, 'A', [['db-row', 20, 10], ['pull-up', 0, 8], ['pull-up', 5, 6]]);
recs.set('c1', { id: 'c1', type: 'cardio', kind: 'easy', km: 8.2, min: 50, date: Date.now() - DAY, updatedAt: 1 });
const csv = L.toCSV();
check('CSV has a header + 3 sets + 1 cardio row', csv.trim().split('\r\n').length === 5, csv.split('\r\n').length);
const txt = L.claudeSummary(28);
check('Claude summary lists sets, bodyweight and cardio', /20×10/.test(txt) && /BW×8/.test(txt) && /\+5×6/.test(txt) && /Easy run 8.2 km/.test(txt), txt);

console.log('Main muscles and plan v2.3');
const mm = (items) => L.mainMuscles({ items }).map((x) => x.join(' ')).join();
const mix = mm([item('db-row', 2, 8, 12), item('db-lateral-raise', 4, 8, 12), item('pull-up', 3, 6, 12)]);
check('direct 1 + indirect 0.5, 3+ sets only, most first', mix.startsWith('lats 5,sidedelts 4,') && !mix.includes('forearms'), mix);
check('a tiny workout still shows something', mm([item('db-lateral-raise', 1, 8, 12)]).startsWith('sidedelts 1'));
const wA = plan.workouts.find((w) => w.id === 'A');
check('v2.3: neck 1 set each in A and F, side raise 4 in A', plan.workouts.filter((w) => w.id === 'A' || w.id === 'F').every((w) => w.items.filter((x) => /neck/.test(x.ex)).every((x) => x.sets === 1)) && wA.items.find((x) => x.ex === 'db-lateral-raise').sets === 4);
check('v2.3: neck target 3, no tibialis target', plan.settings.muscleTargets.neck === 3 && !('tibialis' in plan.settings.muscleTargets));

console.log('Swap groups (plan v2.4)');
const sg = (id) => L.swapGroup(id).slice().sort().join();
check('Rotary calf swaps with the straight-knee calf raises, not the seated one', sg('rotary-calf') === 'leg-press-calf-raise,single-leg-calf-raise,standing-calf-raise', sg('rotary-calf'));
check('groups are symmetric (standing → Rotary too); no group → nothing', L.swapGroup('standing-calf-raise').includes('rotary-calf') && L.swapGroup('seated-calf-raise').length === 0 && L.swapGroup('back-extension').length === 0);
const groups = {};
for (const e of ctx.window.EXERCISES) if (e.swap && !e.hidden) (groups[e.swap] = groups[e.swap] || []).push(e);
const direct = (e) => Object.keys(e.muscles).filter((k) => e.muscles[k] === 1).sort().join();
const badGroups = Object.entries(groups).filter(([, es]) => es.length < 2 || es.some((e) => direct(e) !== direct(es[0]))).map(([g]) => g);
check('every swap group has 2+ exercises with the same direct muscles (strict rule)', Object.keys(groups).length === 10 && !badGroups.length, badGroups);
const wD = plan.workouts.find((w) => w.id === 'D'), wB = plan.workouts.find((w) => w.id === 'B');
check('v2.4: D has the Rotary calf (one calf exercise), B back extension → lower back machine', wD.items.filter((x) => /calf/.test(x.ex)).map((x) => x.ex).join() === 'rotary-calf' && wB.items.find((x) => x.ex === 'back-extension').alt === 'lower-back-machine');
check('every plan exercise and alternative exists in the library', plan.workouts.every((w) => w.items.every((x) => ctx.window.EXERCISE_BY_ID[x.ex] && (!x.alt || ctx.window.EXERCISE_BY_ID[x.alt]))));

console.log(`\n${n - failed}/${n} checks passed`);
process.exit(failed ? 1 : 0);
