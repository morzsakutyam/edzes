// Rebuilds js/exercises.js from the "Exercise library" sheet of a plan Excel file.
//   node tools/library-from-xlsx.js in.xlsx
// Exercises that exist in the app but are missing from the sheet are kept as hidden
// (so logged history keeps its names) — they just don't show in the pickers.
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const ExcelJS = require('exceljs');
const ROOT = path.join(__dirname, '..');

const MUSCLES = {
  chest: 'Chest', lats: 'Lats / upper back', midback: 'Mid-back', traps: 'Upper traps',
  frontdelts: 'Front delts', sidedelts: 'Side delts', reardelts: 'Rear delts',
  triceps: 'Triceps', biceps: 'Biceps', forearms: 'Forearms',
  quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', adductors: 'Adductors',
  calves: 'Calves', tibialis: 'Tibialis', abs: 'Abs / trunk', lowerback: 'Lower back', neck: 'Neck'
};
const BY_NAME = Object.fromEntries(Object.entries(MUSCLES).map(([k, v]) => [v.toLowerCase(), k]));
const LOAD = { 'dumbbell (kg per hand)': 'db', 'bodyweight (+kg added)': 'bw', machine: 'machine', cable: 'cable', band: 'band', barbell: 'bb' };
const ID = /^[a-z0-9-]{1,60}$/;

(async () => {
  const file = process.argv[2];
  if (!file) { console.log('usage: node tools/library-from-xlsx.js in.xlsx'); process.exit(1); }
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/exercises.js'), 'utf8'), ctx);
  const old = ctx.window.EXERCISES;

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet('Exercise library');
  if (!ws) throw new Error('No "Exercise library" sheet');
  const hdr = {};
  ws.getRow(1).eachCell((c, n) => { hdr[String(c.value).trim().toLowerCase()] = n; });
  const cell = (row, h) => { const n = hdr[h]; if (!n) return ''; const v = row.getCell(n).value; if (v && typeof v === 'object') return v.hyperlink || v.text || v.result || ''; return v == null ? '' : String(v).trim(); };
  const link = (row) => { const v = row.getCell(hdr['demo']).value; return v && typeof v === 'object' && v.hyperlink ? v.hyperlink : (typeof v === 'string' && /^https?:/.test(v) ? v : ''); };
  const errors = [], out = [];
  const muscles = (txt, w, into, n) => String(txt || '').split(',').map((s) => s.trim()).filter(Boolean).forEach((name) => {
    const k = BY_NAME[name.toLowerCase()];
    if (!k) errors.push(`Row ${n}: unknown muscle "${name}"`); else if (!(k in into)) into[k] = w;
  });
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const id = cell(row, 'exercise id');
    if (!id) return;
    if (!ID.test(id)) { errors.push(`Row ${n}: bad id "${id}" (lowercase letters, digits and - only)`); return; }
    const m = {};
    muscles(cell(row, 'muscles (direct)'), 1, m, n);
    muscles(cell(row, 'muscles (indirect)'), 0.5, m, n);
    const load = LOAD[cell(row, 'load').toLowerCase()];
    if (!load) errors.push(`Row ${n}: unknown load "${cell(row, 'load')}"`);
    const e = { id, name: cell(row, 'name') || id, muscles: m, load: load || 'db' };
    if (/^y/i.test(cell(row, 'per side'))) e.perSide = true;
    if (/^sec/i.test(cell(row, 'counted in'))) e.mode = 'time';
    e.place = ['home', 'gym', 'both'].includes(cell(row, 'where')) ? cell(row, 'where') : 'both';
    const harder = cell(row, 'harder version').split(',').map((s) => s.trim()).filter(Boolean);
    if (harder.length) e.harder = harder;
    e.demo = link(row) || 'https://www.youtube.com/results?search_query=' + encodeURIComponent(e.name + ' exercise form');
    const tip = cell(row, 'move on when / notes');
    if (tip) e.tip = tip;
    const swap = cell(row, 'swap group');
    if (swap) e.swap = String(swap).slice(0, 40);
    out.push(e);
  });
  const ids = new Set(out.map((e) => e.id));
  if (ids.size !== out.length) errors.push('Duplicate exercise ids');
  out.forEach((e) => (e.harder || []).forEach((h) => { if (!ids.has(h)) errors.push(`${e.id}: harder version "${h}" is not in the library`); }));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  const hidden = old.filter((e) => !ids.has(e.id)).map((e) => Object.assign({}, e, { hidden: true }));

  const js = `// Exercise library — GENERATED from the plan Excel's "Exercise library" sheet
// by tools/library-from-xlsx.js (${new Date().toISOString().slice(0, 10)}). Edit the Excel, then re-run the tool.
//
// Fields:
//   id        stable id (never change it once logged: history uses it)
//   name      display name
//   muscles   { muscle: weight } — 1 = direct (hard set counts fully), 0.5 = indirect
//   load      'db' dumbbell (kg per hand) | 'bw' bodyweight (+kg added) | 'machine' | 'cable' | 'band' | 'bb' barbell
//   perSide   true = reps are counted per arm/leg
//   mode      'time' = counted in seconds (holds); otherwise reps
//   place     'home' | 'gym' | 'both'
//   harder    ids of the next harder step(s)
//   demo      demo link (video at the right second where available)
//   tip       "move on when" pass mark / notes, shown under the exercise
//   swap      swap group: same muscle and movement, interchangeable on the day (⇄ in the workout)
//   hidden    kept only so old history keeps its name; not offered in pickers
(function () {
  window.MUSCLES = ${JSON.stringify(MUSCLES, null, 4).replace(/\n}/, '\n  }')};

  window.EXERCISES = [
${out.concat(hidden).map((e) => '    ' + JSON.stringify(e)).join(',\n')}
  ];

  window.EXERCISE_BY_ID = Object.fromEntries(window.EXERCISES.map((e) => [e.id, e]));
})();
`;
  fs.writeFileSync(path.join(ROOT, 'js/exercises.js'), js);
  console.log(`wrote js/exercises.js: ${out.length} exercises + ${hidden.length} hidden (${hidden.map((e) => e.id).join(', ')})`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
