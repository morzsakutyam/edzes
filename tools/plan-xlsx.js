// Plan <-> Excel.
//   node tools/plan-xlsx.js export [plan.json] [out.xlsx]   → Excel table (default: starter plan)
//   node tools/plan-xlsx.js import in.xlsx [out.json]        → plan JSON to import in the app
// Only the "Plan" sheet is read back. The other sheets are reference.
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const ExcelJS = require('exceljs');

const ROOT = path.join(__dirname, '..');
const ctx = { window: {}, console };
vm.createContext(ctx);
for (const f of ['js/exercises.js', 'js/starter-plan.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx);
const { EXERCISES, EXERCISE_BY_ID, MUSCLES, STARTER_PLAN } = ctx.window;

// Where each starter-plan choice comes from (shown in the "Source" column).
const SOURCES = {
  'A:bulgarian-split-squat': 'Longevity doc §8 session A (4 sets); rankings: home quads/glutes',
  'A:pull-up': 'Longevity §8 A (4 sets); rankings: lats #1',
  'A:single-leg-rdl': 'Longevity §8 A hip hinge (4 sets); rankings: home hamstrings',
  'A:db-row': 'Longevity §8 A (3 sets); rankings: lats/mid-back #2',
  'A:single-leg-calf-raise': 'Longevity §8 A (4 sets); rankings: home calves, 2 s bottom pause',
  'A:incline-db-curl': 'Summary: add 2–3 arm sets; rankings: biceps #1',
  'B:dip': 'Longevity §8 B (4 sets); rankings: chest #4',
  'B:hanging-leg-raise': 'Longevity §8 B (3 sets); rankings: abs',
  'B:db-ohp': 'Longevity §8 B (3 sets); rankings: front delts',
  'B:db-shrug': 'Longevity §8 B (3 sets); rankings home: 15–30 reps',
  'B:deficit-push-up': 'Longevity §8 B (3 sets); rankings: home chest',
  'B:db-lateral-raise': 'Longevity §8 B (4 sets); rankings: side delts #1',
  'B:db-overhead-triceps': 'Summary: add 2–3 arm sets; rankings: triceps #1 (Maeo 2023)',
  'C:goblet-squat': 'Longevity §8 C (3 sets); muscle-gain doc 8–15 reps',
  'C:pull-up': 'Longevity §8 C (3 sets)',
  'C:db-floor-press': 'Longevity §8 C floor/bench press (3 sets)',
  'C:nordic-curl': 'Longevity §8 C Nordic or hip thrust (3 sets); muscle-gain doc 4–8',
  'C:step-up': 'Longevity §8 C (3 sets)',
  'C:db-lateral-raise': 'Longevity §8 C (3 sets)',
  'C:db-shrug': 'Longevity §8 C (3 sets)'
};

const LOAD_NAMES = { db: 'Dumbbell (kg per hand)', bw: 'Bodyweight (+kg added)', machine: 'Machine', cable: 'Cable', band: 'Band', bb: 'Barbell' };
const musclesText = (ex, w) => Object.entries(ex.muscles || {}).filter(([, v]) => v === w).map(([k]) => MUSCLES[k]).join(', ');

async function exportXlsx(plan, out) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Edzés';
  const head = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4866' } }, alignment: { vertical: 'middle', wrapText: true } };
  const editFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7D6' } };

  // ---- How to use
  const how = wb.addWorksheet('Read me');
  how.columns = [{ width: 110 }];
  [
    'Edzés plan table — ' + plan.name,
    '',
    'Yellow cells on the "Plan" sheet are the ones meant to be changed. Everything else is filled in from the research.',
    'Change sets, rep ranges, rest, superset letters, or swap an exercise by typing another Exercise ID from the "Exercise library" sheet.',
    'Add a row to add an exercise; delete a row to remove one. Rows are done in the order of the "Order" column within a workout.',
    'Same superset letter on neighbouring rows = done as a superset (2) or tri-set (3), alternating, rest after the last one.',
    'Rest (s) = seconds of rest after that exercise. Keep it short (about 30 s) for the first exercise of a superset.',
    'Auto progression = yes: when every set reaches the top of the rep range, the app adds one load step (2.5 kg). no: it repeats last time.',
    'Start kg is optional. Leave empty and simply enter your weight the first time; after that the app calculates.',
    'kg step is optional: the weight added when you top out (default 2.5 kg). Use e.g. 1 for small isolation moves if your dumbbells allow it.',
    '',
    'When done: save the file and give it back to Claude (or run: node tools/plan-xlsx.js import your-file.xlsx) → a plan file you import in the app (Settings → Import plan file).',
    '',
    'Rules from the research the app applies: weekly sets per muscle as in the longevity doc table (most big muscles ~10); sets end 0–2 reps short of failure; double progression;',
    'every 6th week a deload (half the sets, 3+ reps in reserve); after a night shift or short sleep a "Light day" (half the sets, 2 in reserve).',
    'Weekly set counts per muscle are on the "Weekly sets" sheet (direct sets count 1, indirect 0.5, as in the longevity doc).'
  ].forEach((t, i) => { const r = how.addRow([t]); if (i === 0) r.font = { bold: true, size: 14 }; r.alignment = { wrapText: true }; });

  // ---- Plan
  const ws = wb.addWorksheet('Plan', { views: [{ state: 'frozen', ySplit: 1, xSplit: 4 }] });
  ws.columns = [
    { header: 'Workout', key: 'workout', width: 26 },
    { header: 'Order', key: 'order', width: 7 },
    { header: 'Superset', key: 'group', width: 9 },
    { header: 'Exercise', key: 'name', width: 34 },
    { header: 'Exercise ID', key: 'ex', width: 24 },
    { header: 'Sets', key: 'sets', width: 6 },
    { header: 'Reps min', key: 'rmin', width: 9 },
    { header: 'Reps max', key: 'rmax', width: 9 },
    { header: 'Rest (s)', key: 'rest', width: 9 },
    { header: 'Auto progression', key: 'prog', width: 11 },
    { header: 'Start kg (optional)', key: 'startKg', width: 11 },
    { header: 'kg step (optional)', key: 'step', width: 10 },
    { header: 'Load', key: 'load', width: 20 },
    { header: 'Muscles (direct)', key: 'm1', width: 24 },
    { header: 'Muscles (indirect, ½)', key: 'm2', width: 24 },
    { header: 'Demo', key: 'demo', width: 16 },
    { header: 'Note / cue', key: 'note', width: 50 },
    { header: 'Source', key: 'src', width: 55 }
  ];
  ws.getRow(1).eachCell((c) => Object.assign(c, head));
  ws.getRow(1).height = 32;
  for (const w of plan.workouts) {
    w.items.forEach((it, i) => {
      const ex = EXERCISE_BY_ID[it.ex] || { name: it.ex, muscles: {} };
      const row = ws.addRow({
        workout: w.name, order: i + 1, group: it.group ? it.group.toUpperCase() : '', name: ex.name, ex: it.ex,
        sets: it.sets, rmin: it.reps[0], rmax: it.reps[1], rest: it.rest, prog: it.progression === false ? 'no' : 'yes',
        startKg: it.startKg == null ? '' : it.startKg, step: it.step == null ? '' : it.step, load: LOAD_NAMES[ex.load] || ex.load, m1: musclesText(ex, 1), m2: musclesText(ex, 0.5),
        demo: ex.demo ? { text: 'Demo ▶', hyperlink: ex.demo } : '', note: it.note || '', src: SOURCES[w.id + ':' + it.ex] || ''
      });
      ['group', 'ex', 'sets', 'rmin', 'rmax', 'rest', 'prog', 'startKg', 'step', 'note'].forEach((k) => { row.getCell(k).fill = editFill; });
      row.getCell('demo').font = { color: { argb: 'FF1565C0' }, underline: true };
      row.alignment = { vertical: 'top', wrapText: true };
    });
  }
  ws.autoFilter = { from: 'A1', to: 'R1' };
  ws.getColumn('prog').eachCell((c, n) => { if (n > 1) c.dataValidation = { type: 'list', allowBlank: false, formulae: ['"yes,no"'] }; });
  ws.getColumn('ex').eachCell((c, n) => { if (n > 1) c.dataValidation = { type: 'list', allowBlank: false, formulae: [`'Exercise library'!$A$2:$A$${EXERCISES.length + 1}`], showErrorMessage: true, errorTitle: 'Unknown exercise', error: 'Pick an ID from the Exercise library sheet.' }; });

  // ---- Weekly sets
  const wk = wb.addWorksheet('Weekly sets');
  wk.columns = [{ header: 'Muscle', width: 22 }, { header: 'Direct sets', width: 12 }, { header: 'Indirect (½ each)', width: 16 }, { header: 'Total', width: 10 }, { header: 'Target', width: 10 }];
  wk.getRow(1).eachCell((c) => Object.assign(c, head));
  const tot = {};
  for (const w of plan.workouts) for (const it of w.items) {
    const ex = EXERCISE_BY_ID[it.ex]; if (!ex) continue;
    for (const [m, v] of Object.entries(ex.muscles)) { tot[m] = tot[m] || { d: 0, i: 0 }; if (v === 1) tot[m].d += it.sets; else tot[m].i += it.sets; }
  }
  for (const [k, name] of Object.entries(MUSCLES)) {
    const t = tot[k] || { d: 0, i: 0 };
    const mt = plan.settings && plan.settings.muscleTargets;
    const target = mt ? (mt[k] || '') : ((plan.settings && plan.settings.weeklySetTarget) || 10);
    const r = wk.addRow([name, t.d, t.i, t.d + t.i / 2, target]);
    if (target && t.d + t.i / 2 < target * 0.8) r.getCell(4).font = { color: { argb: 'FFC62828' }, bold: true };
  }
  wk.addRow([]);
  wk.addRow(['Per week = one round of all workouts. Calculated from this starter plan when the file was made; it does not update when you edit the Plan sheet.']);

  // ---- Library
  const lib = wb.addWorksheet('Exercise library', { views: [{ state: 'frozen', ySplit: 1 }] });
  lib.columns = [{ header: 'Exercise ID', width: 26 }, { header: 'Name', width: 36 }, { header: 'Where', width: 8 }, { header: 'Load', width: 22 }, { header: 'Per side', width: 9 }, { header: 'Muscles (direct)', width: 26 }, { header: 'Muscles (indirect)', width: 26 }, { header: 'Harder version', width: 26 }, { header: 'Demo', width: 14 }];
  lib.getRow(1).eachCell((c) => Object.assign(c, head));
  for (const ex of EXERCISES) {
    const r = lib.addRow([ex.id, ex.name, ex.place, LOAD_NAMES[ex.load] || ex.load, ex.perSide ? 'yes' : '', musclesText(ex, 1), musclesText(ex, 0.5), (ex.harder || []).join(', '), ex.demo ? { text: 'Demo ▶', hyperlink: ex.demo } : '']);
    r.getCell(9).font = { color: { argb: 'FF1565C0' }, underline: true };
  }
  lib.autoFilter = { from: 'A1', to: 'I1' };

  await wb.xlsx.writeFile(out);
  console.log('wrote', out);
}

async function importXlsx(file, out) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet('Plan');
  if (!ws) throw new Error('No "Plan" sheet');
  const hdr = {};
  ws.getRow(1).eachCell((c, n) => { hdr[String(c.value).trim()] = n; });
  const val = (row, h) => { const c = row.getCell(hdr[h]); const v = c.value; return v && typeof v === 'object' && 'result' in v ? v.result : v && typeof v === 'object' && 'text' in v ? v.text : v; };
  const workouts = [];
  const errors = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const wname = val(row, 'Workout'); const exId = val(row, 'Exercise ID');
    if (!wname || !exId) return;
    if (!EXERCISE_BY_ID[String(exId).trim()]) errors.push(`Row ${n}: unknown Exercise ID "${exId}"`);
    let w = workouts.find((x) => x.name === String(wname).trim());
    if (!w) { w = { id: String.fromCharCode(65 + workouts.length), name: String(wname).trim(), items: [], _o: [] }; workouts.push(w); }
    const sk = val(row, 'Start kg (optional)');
    const st = hdr['kg step (optional)'] ? val(row, 'kg step (optional)') : '';
    w.items.push({
      ex: String(exId).trim(), group: val(row, 'Superset') ? String(val(row, 'Superset')).trim().toLowerCase() : undefined,
      sets: Number(val(row, 'Sets')) || 3, reps: [Number(val(row, 'Reps min')) || 8, Number(val(row, 'Reps max')) || 12],
      rest: Number(val(row, 'Rest (s)')) || 90, progression: String(val(row, 'Auto progression') || 'yes').toLowerCase().startsWith('y'),
      startKg: sk === '' || sk == null ? undefined : Number(sk),
      step: st === '' || st == null || !(Number(st) > 0) ? undefined : Number(st), note: val(row, 'Note / cue') ? String(val(row, 'Note / cue')) : ''
    });
    w._o.push(Number(val(row, 'Order')) || w._o.length + 1);
  });
  if (errors.length) throw new Error(errors.join('\n'));
  for (const w of workouts) { const idx = w.items.map((_, i) => i).sort((a, b) => w._o[a] - w._o[b]); w.items = idx.map((i) => w.items[i]); delete w._o; }
  const plan = { format: 'edzes-plan', version: 1, id: 'plan-' + new Date().toISOString().slice(0, 10), name: 'My plan (' + new Date().toISOString().slice(0, 10) + ')', starter: false, settings: STARTER_PLAN.settings, warmup: STARTER_PLAN.warmup, workouts };
  fs.writeFileSync(out, JSON.stringify(plan, null, 2));
  console.log('wrote', out, '-', workouts.length, 'workouts,', workouts.reduce((a, w) => a + w.items.length, 0), 'exercises');
}

(async () => {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'export') {
    const plan = a ? JSON.parse(fs.readFileSync(a, 'utf8')) : STARTER_PLAN;
    await exportXlsx(plan, b || path.join(ROOT, 'plan', 'starter-plan.xlsx'));
  } else if (cmd === 'import') {
    await importXlsx(a, b || path.join(ROOT, 'plan', 'my-plan.json'));
  } else {
    console.log('usage: node tools/plan-xlsx.js export [plan.json] [out.xlsx] | import in.xlsx [out.json]');
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
