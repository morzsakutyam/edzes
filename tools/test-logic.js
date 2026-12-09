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
check('not all at top → same kg, +1 rep per set (capped at max)', t.kg === 20 && t.reps.join() === '12,12,10', t);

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
check('bodyweight at top → +2.5 kg added, suggests archer variation', t.kg === 2.5 && /Archer/.test(t.hint), t);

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
check('a light session is shown as "last" but does not lower the target', t.kg === 20 && t.reps.join() === '12,12,11' && /light/.test(t.lastText), t);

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

console.log('Exports');
reset();
session(1, 'A', [['db-row', 20, 10], ['pull-up', 0, 8], ['pull-up', 5, 6]]);
recs.set('c1', { id: 'c1', type: 'cardio', kind: 'easy', km: 8.2, min: 50, date: Date.now() - DAY, updatedAt: 1 });
const csv = L.toCSV();
check('CSV has a header + 3 sets + 1 cardio row', csv.trim().split('\r\n').length === 5, csv.split('\r\n').length);
const txt = L.claudeSummary(28);
check('Claude summary lists sets, bodyweight and cardio', /20×10/.test(txt) && /BW×8/.test(txt) && /\+5×6/.test(txt) && /Easy run 8.2 km/.test(txt), txt);

console.log(`\n${n - failed}/${n} checks passed`);
process.exit(failed ? 1 : 0);
