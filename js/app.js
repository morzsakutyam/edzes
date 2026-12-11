// Edzés — UI. Plain JavaScript, no build step. Screens: home, workout, summary,
// history, settings, plan editor. All data goes through DB (db.js).
(function () {
  const APP_VERSION = '1.5.0';
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = window.Logic;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fmtDate = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtDateY = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtTime = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  const DEFAULT_SETTINGS = { perExerciseFeedback: false, askRir: false, timerSound: true, wakeLock: true, autoTimer: true, restEachExercise: false, beepCount: 10, updatedAt: 1 };
  const SNACK_ID = 'snack';
  const SHORT_MUSCLES = { lats: 'Lats', abs: 'Abs', traps: 'Traps' }; // for the one-line lists on Home

  const S = {
    view: 'home', param: null, plan: null, settings: null, active: null,
    homeMode: null, histTab: 'workouts', draft: null, timer: null, syncMsg: '', updateReady: false
  };

  // ---------------------------------------------------------------- boot
  async function boot() {
    try {
      await DB.init();
    } catch (e) {
      document.getElementById('app').innerHTML = `<div class="wrap"><div class="card alert"><b>Storage is not available.</b><br>${esc(e.message)}<br>Private browsing blocks storage on some browsers.</div></div>`;
      return;
    }
    S.plan = DB.kvGet('plan', null);
    if (S.plan) { try { S.plan = validatePlan(S.plan); } catch (e) { console.error(e); S.plan = null; } }
    // Never-edited starter plan (updatedAt 1) → always use the newest starter version.
    if (S.plan && S.plan.starter && S.plan.updatedAt <= 1) {
      const strip = (p) => JSON.stringify(Object.assign({}, p, { updatedAt: 0 }));
      if (strip(S.plan) !== strip(validatePlan(clone(window.STARTER_PLAN)))) S.plan = null;
    }
    if (!S.plan) {
      S.plan = clone(window.STARTER_PLAN);
      S.plan.updatedAt = 1;
      await DB.kvSet('plan', S.plan);
    }
    // A newer starter plan (from the Excel) while this device has an edited copy of an older one: offer it on Home.
    if (/^starter-/.test(S.plan.id) && S.plan.id !== window.STARTER_PLAN.id && DB.kvGet('starterOffer') !== window.STARTER_PLAN.id) S.starterOffer = true;
    // v1.1 renamed workout ids A/B/C to w1/w2/w3: relink sessions to the plan's workout with the same name.
    try {
      const byName = new Map(S.plan.workouts.map((w) => [w.name, w.id]));
      const ids = new Set(S.plan.workouts.map((w) => w.id));
      const fix = DB.all('session').filter((x) => !ids.has(x.workoutId) && byName.has(x.workoutName)).map((x) => Object.assign(x, { workoutId: byName.get(x.workoutName) }));
      if (fix.length) await DB.putMany(fix);
    } catch (e) { console.error(e); }
    S.settings = Object.assign({}, DEFAULT_SETTINGS, DB.kvGet('settings', {}));
    S.active = DB.kvGet('active', null);
    registerCustomExercises();
    if (S.active && DB.get(S.active.sessionId) && !DB.get(S.active.sessionId).deleted) S.view = 'workout';
    else S.active = null;
    const t = sessionStorage.getItem('timer');
    if (t) { try { S.timer = JSON.parse(t); runTimer(); } catch (e) { /* ignore */ } }
    render();
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { requestWakeLock(); autoSync(); if (S.timer) updateTimerEl(); checkAudio(); }
    });
    window.addEventListener('online', autoSync);
    autoSync();
    registerSW();
  }

  const BUILTIN_IDS = new Set(window.EXERCISES.map((e) => e.id));

  // Custom exercises from a plan file (already cleaned by validatePlan). Built-ins can't be replaced.
  function registerCustomExercises() {
    for (const e of (S.plan && S.plan.customExercises) || []) {
      if (!e || !e.id || BUILTIN_IDS.has(e.id)) continue;
      if (!window.EXERCISE_BY_ID[e.id]) window.EXERCISES.push(e);
      else Object.assign(window.EXERCISE_BY_ID[e.id], e);
      window.EXERCISE_BY_ID[e.id] = window.EXERCISES.find((x) => x.id === e.id);
    }
  }

  // ---------------------------------------------------------------- helpers
  function toast(msg, ms = 2200) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  function go(view, param) {
    S.view = view; S.param = param == null ? null : param;
    render();
    window.scrollTo(0, 0);
  }

  async function saveSettings(patch) {
    const next = Object.assign({}, S.settings, patch, { updatedAt: DB.stamp() });
    await DB.kvSet('settings', next);
    S.settings = next;
    autoSync();
  }

  async function savePlan(plan) {
    plan.updatedAt = DB.stamp();
    await DB.kvSet('plan', plan);
    S.plan = plan;
    registerCustomExercises();
    autoSync();
  }

  function workoutById(id) { return (S.plan.workouts || []).find((w) => w.id === id); }

  function groupTags(items) {
    // Returns e.g. ['A1','A2','B1','B2','C'] — letters per group/solo item, numbers inside supersets.
    const tags = [];
    let letter = 0;
    for (let i = 0; i < items.length; i++) {
      const g = items[i].group;
      if (g && i > 0 && items[i - 1].group === g) {
        const prevTag = tags[i - 1];
        const base = prevTag.replace(/\d+$/, '');
        const num = (parseInt(prevTag.slice(base.length), 10) || 1) + 1;
        tags.push(base + num);
      } else {
        const L1 = String.fromCharCode(65 + letter++);
        const isGroup = g && items[i + 1] && items[i + 1].group === g;
        tags.push(isGroup ? L1 + '1' : L1);
      }
    }
    return tags;
  }

  function lastBackupAge() {
    const t = Math.max(DB.kvGet('lastBackup', 0) || 0, DB.kvGet('lastSync', 0) || 0);
    return t ? (Date.now() - t) / 864e5 : Infinity;
  }

  function download(name, text, mime) {
    const blob = new Blob([text], { type: mime });
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
      return navigator.share({ files: [file], title: name }).then(() => true).catch(() => false);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return Promise.resolve(true);
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { /* ignore */ }
      ta.remove(); return ok;
    }
  }

  function pickFile(accept) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept;
      inp.onchange = () => {
        const f = inp.files && inp.files[0];
        if (!f) return resolve(null);
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.readAsText(f);
      };
      inp.click();
    });
  }

  function stamp() { return new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1-$2'); }

  // ---------------------------------------------------------------- sync
  let syncTimer = null;
  function autoSync() {
    if (!window.Sync.isSetUp()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      try {
        const r = await window.Sync.syncNow();
        if (r && r.ok) {
          S.syncMsg = 'Synced ' + fmtTime(Date.now()) + (r.added ? ` · ${r.added} new from other device` : '');
          if (r.planChanged) { S.plan = DB.kvGet('plan'); registerCustomExercises(); if (S.plan && S.plan.id === window.STARTER_PLAN.id) S.starterOffer = false; }
          // settings changed on the other device (turn, beeps, rest mode): use them right away
          const st = Object.assign({}, DEFAULT_SETTINGS, DB.kvGet('settings', {}));
          const stChanged = JSON.stringify(st) !== JSON.stringify(S.settings);
          if (stChanged) S.settings = st;
          if (r.added || r.updated || r.planChanged || stChanged) { if (S.view !== 'workout') render(); }
          else updateSyncLine();
        } else if (r && r.skipped === 'offline') { S.syncMsg = 'Offline — will sync later'; updateSyncLine(); }
      } catch (e) {
        S.syncMsg = e instanceof TypeError ? 'No connection — will sync later' : 'Sync problem: ' + e.message;
        updateSyncLine();
      }
    }, 400);
  }
  function updateSyncLine() { const el = $('#syncline'); if (el) el.textContent = S.syncMsg; }

  // ---------------------------------------------------------------- render
  function render() {
    const app = document.getElementById('app');
    let html = '';
    if (S.view === 'home') html = viewHome();
    else if (S.view === 'workout') html = viewWorkout();
    else if (S.view === 'summary') html = viewSummary(S.param);
    else if (S.view === 'history') html = viewHistory();
    else if (S.view === 'exercise') html = viewExercise(S.param);
    else if (S.view === 'session') html = viewSession(S.param);
    else if (S.view === 'settings') html = viewSettings();
    else if (S.view === 'plan') html = viewPlanEditor();
    app.innerHTML = html + nav() + timerHtml();
    if (S.view === 'workout') requestWakeLock(); else releaseWakeLock();
  }

  function nav() {
    const on = (v) => (S.view === v || (v === 'history' && ['exercise', 'session'].includes(S.view)) || (v === 'settings' && S.view === 'plan') || (v === 'home' && ['workout', 'summary'].includes(S.view)) ? 'on' : '');
    return `<nav class="tabs">
      <button class="${on('home')}" data-act="nav" data-v="${S.active ? 'workout' : 'home'}"><span class="ico">🏋️</span>${S.active ? 'Workout' : 'Today'}</button>
      <button class="${on('history')}" data-act="nav" data-v="history"><span class="ico">📈</span>History</button>
      <button class="${on('settings')}" data-act="nav" data-v="settings"><span class="ico">⚙️</span>Settings</button>
    </nav>`;
  }

  // ---------------------------------------------------------------- HOME
  function viewHome() {
    const plan = S.plan;
    const dl = L.deloadStatus(plan);
    const next = L.nextWorkout(plan, S.settings.rotation);
    const turn = L.rotationWorkouts(plan, S.settings.rotation);
    const activeRot = L.activeRotation(plan, S.settings.rotation);
    if (!S.homeMode) S.homeMode = dl.due ? 'deload' : 'normal';
    const mode = S.homeMode;
    const weekSessions = L.finishedSessions().filter((s) => L.weekKey(s.startedAt) === L.weekKey(Date.now()));
    const snackIds = new Set(DB.all('session').filter((s) => s.snack && L.weekKey(s.startedAt) === L.weekKey(Date.now())).map((s) => s.id));
    const snackSets = snackIds.size ? DB.all('set').filter((x) => snackIds.has(x.sessionId) && L.isWorking(x)).length : 0;
    const weekCardio = DB.all('cardio').filter((c) => L.weekKey(c.date) === L.weekKey(Date.now()));
    const km = weekCardio.reduce((a, c) => a + (Number(c.km) || 0), 0);
    // main muscles of a workout, most sets first (order only, no numbers); a span, as it sits inside buttons
    const muscles = (w) => { const m = L.mainMuscles(w); return m.length ? `<span class="muscles">${esc(m.map(([k]) => SHORT_MUSCLES[k] || window.MUSCLES[k] || k).join(' · '))}</span>` : ''; };
    let h = `<div class="wrap">
      <div class="row"><h1>Edzés</h1><span class="spacer"></span><span class="pill ${dl.due ? 'warn' : 'acc'}" title="Training weeks since the last deload">Training week ${Math.min(dl.weekNo, dl.every)}/${dl.every}</span></div>`;
    if (S.updateReady) h += `<div class="card alert info row"><span>New version ready.</span><span class="spacer"></span><button class="small primary" data-act="reload">Update</button></div>`;
    if (S.starterOffer && !S.active) h += `<div class="card alert info"><b>New plan ready: ${esc(window.STARTER_PLAN.name)}</b><div class="small" style="margin-top:4px">From your Excel. It replaces the current plan; your history and weights stay.</div><div class="row" style="margin-top:10px"><button class="ghost small" data-act="starter-keep">Keep current plan</button><span class="spacer"></span><button class="primary" data-act="starter-use">Use new plan</button></div></div>`;
    if (S.active) {
      const w = workoutById(S.active.workoutId);
      h += `<div class="card alert info"><b>Workout in progress:</b> ${esc(w ? w.name : S.active.workoutName)}<div style="margin-top:10px"><button class="primary block" data-act="nav" data-v="workout">Resume</button></div></div>`;
    }
    if (dl.due) h += `<div class="card alert"><b>Deload week.</b> Every ${dl.every}th week: half the sets, same weights, 3+ reps in reserve. "Deload" is pre-selected below.</div>`;
    const sessionsCount = DB.all('session').filter((s) => s.endedAt).length;
    if (sessionsCount > 0 && lastBackupAge() > 7) {
      h += `<div class="card alert"><b>No backup for over a week.</b> ${window.Sync.isSetUp() ? 'Sync has not succeeded recently.' : 'Save a backup file (or set up GitHub sync in Settings).'}<div style="margin-top:10px"><button class="block" data-act="backup">Save backup now</button></div></div>`;
    }
    if (next && !S.active) {
      h += `<div class="card hero">
        ${(plan.rotations || []).length > 1 ? `<div class="seg rotseg" style="margin-bottom:10px">${plan.rotations.map((r) => `<button class="${activeRot && r.name === activeRot.name ? 'on' : ''}" data-act="rot" data-v="${esc(r.name)}">${esc(r.name)}</button>`).join('')}</div>` : ''}
        <div class="muted small">Next in the turn${turn.length > 1 ? ' · ' + turn.map((w) => esc(w.name.split('·')[0].trim())).join(' → ') : ''}</div>
        <div class="big">${esc(next.name)}</div>
        ${muscles(next)}
        <div class="seg" style="margin-bottom:10px">
          <button class="${mode === 'normal' ? 'on' : ''}" data-act="mode" data-v="normal">Normal</button>
          <button class="${mode === 'light' ? 'on' : ''}" data-act="mode" data-v="light">Light day</button>
          <button class="${mode === 'deload' ? 'on' : ''}" data-act="mode" data-v="deload">Deload</button>
        </div>
        <div class="muted small" style="margin-bottom:10px">${mode === 'light' ? 'After a night shift or short sleep: half the sets, 2 reps in reserve.' : mode === 'deload' ? 'Half the sets, same weights, 3+ reps in reserve.' : 'Full sets, 0–2 reps in reserve.'}</div>
        <button class="primary block" data-act="start" data-v="${esc(next.id)}">Start ${esc(next.name.split('·')[0].trim())}</button>
        ${plan.starter ? `<div class="starter">Plan from your Excel. Pick 2–5 days above. Change it in Settings → Edit plan.</div>` : ''}
      </div>`;
      const inTurn = new Set(turn.map((w) => w.id));
      const others = turn.filter((w) => w.id !== next.id);
      const extras = plan.workouts.filter((w) => w.id !== next.id && !inTurn.has(w.id));
      if (others.length) {
        h += `<div class="muted small" style="margin-top:6px">Or pick another workout</div><div class="otherw" style="margin-top:6px">` +
          others.map((w) => `<button data-act="start" data-v="${esc(w.id)}">${esc(w.name)}${muscles(w)}</button>`).join('') + `</div>`;
      }
      if (extras.length) {
        h += `<div class="muted small" style="margin-top:10px">Extra workouts (don't change the turn)</div><div class="otherw" style="margin-top:6px">` +
          extras.map((w) => `<button data-act="start" data-v="${esc(w.id)}">${esc(w.name)}${muscles(w)}</button>`).join('') + `</div>`;
      }
    }
    h += `<div class="card"><div class="row"><b>This week</b><span class="spacer"></span><button class="small" data-act="snack-new">+ Snack</button><button class="small" data-act="cardio-new">+ Cardio</button></div>
      <div class="muted" style="margin-top:6px">${weekSessions.length} strength session${weekSessions.length === 1 ? '' : 's'} · ${weekCardio.length} cardio${km ? ` (${Math.round(km * 10) / 10} km)` : ''}${snackSets ? ` · ${snackSets} snack set${snackSets === 1 ? '' : 's'}` : ''}</div>
      <div class="small muted" style="margin-top:2px">Snack = a single exercise during the day (extra push-ups, pull-ups…). It counts toward the sets per muscle.</div>
      ${weekCardio.length ? '<div class="small muted" style="margin-top:4px">' + weekCardio.map((c) => esc(L.CARDIO_NAMES[c.kind] + (c.km ? ' ' + c.km + ' km' : ''))).join(' · ') + '</div>' : ''}
      <details style="margin-top:8px"><summary class="muted small">Working sets per muscle this week</summary>${muscleBars()}</details>
    </div>`;
    h += `<div class="small muted" id="syncline">${esc(S.syncMsg)}</div>`;
    h += `</div>`;
    return h;
  }

  function muscleBars(counts, title) {
    const ws = counts || L.weeklySets();
    if (counts) { // one workout: plain bars, no weekly targets
      const ent = Object.entries(window.MUSCLES).filter(([k]) => ws[k]);
      if (!ent.length) return '';
      const mx = Math.max(...ent.map(([k]) => ws[k]));
      return `<div class="bars" style="margin-top:8px">` + ent.map(([k, name]) => `<div class="b"><span>${esc(name)}</span><span class="track"><span class="fill" style="width:${(ws[k] / mx) * 100}%"></span></span><span>${Math.round(ws[k] * 10) / 10}</span></div>`).join('') + `<div class="small muted">${esc(title || '')}</div></div>`;
    }
    const st = S.plan.settings || {};
    const flat = Number(st.weeklySetTarget || 10);
    const mt = st.muscleTargets; // per-muscle targets from the plan (research table); else one number for all
    const tgt = (k) => (mt ? (mt[k] || 0) : flat);
    const max = Math.max(flat * 1.4, ...Object.values(ws), ...Object.keys(window.MUSCLES).map((k) => tgt(k) * 1.2));
    return `<div class="bars" style="margin-top:8px">` + Object.entries(window.MUSCLES).map(([k, name]) => {
      const v = Math.round((ws[k] || 0) * 10) / 10;
      const t = tgt(k);
      return `<div class="b"><span class="${t ? '' : 'muted'}">${esc(name)}</span><span class="track"><span class="fill ${t && v >= t ? 'ok' : ''}" style="width:${Math.min(100, (v / max) * 100)}%;${t ? '' : 'opacity:.45'}"></span>${t ? `<span class="mark" style="left:${(t / max) * 100}%"></span>` : ''}</span><span>${v}${t ? '<span class="muted">/' + t + '</span>' : ''}</span></div>`;
    }).join('') + `<div class="small muted">Estimate: direct sets count 1, indirect 0.5; warm-up, drop and deload sets not counted. Line = weekly target${mt ? ' from the research plan' : ''}; grey = no target set.</div></div>`;
  }

  // ---------------------------------------------------------------- START / ACTIVE WORKOUT
  async function startWorkout(workoutId) {
    if (S.active) { go('workout'); return; }
    const w = workoutById(workoutId);
    if (!w) return;
    const mode = S.homeMode || 'normal';
    const sess = await DB.put({ type: 'session', workoutId: w.id, workoutName: w.name, planId: S.plan.id, mode, startedAt: Date.now(), endedAt: null, note: '' });
    const items = buildItems(w, mode, sess.id);
    S.active = { sessionId: sess.id, workoutId: w.id, workoutName: w.name, mode, startedAt: sess.startedAt, items };
    await DB.kvSet('active', S.active);
    S.homeMode = null;
    go('workout');
  }

  // Today's list for a plan workout: targets from the history, boxes filled with last time's kg and reps.
  function buildItems(w, mode, sessionId) {
    const tags = groupTags(w.items);
    return w.items.map((it, idx) => {
      const t = L.targetFor(it, S.plan, mode, sessionId, w.id);
      const rows = Array.from({ length: t.sets }, (_, i) => ({ n: i + 1, kg: t.kg, reps: t.reps[i], kind: 'normal', setId: null, rir: null }));
      return { idx, ex: it.ex, alt: it.alt || null, group: it.group || null, tag: tags[idx], rest: Number(it.rest) || 90, rmin: it.reps[0], rmax: it.reps[1], plannedSets: Number(it.sets) || 3, progression: it.progression !== false, step: it.step, note: it.note || '', hint: t.hint, lastText: t.lastText, rows, exNote: '' };
    });
  }

  // First and last index of the superset block an item belongs to (a single exercise: itself).
  function blockRange(i) {
    const items = S.active.items, g = items[i] && items[i].group;
    let s = i, e = i;
    if (g) { while (s > 0 && items[s - 1].group === g) s--; while (e < items.length - 1 && items[e + 1].group === g) e++; }
    return [s, e];
  }

  // Rest after a ticked set. Superset: only once the round is complete (every exercise of the block has
  // this many sets ticked, or has no set left for this round), with the rest of the block's last exercise.
  // Setting "rest after every exercise": the old way, each exercise's own rest.
  function restAfterTick(it) {
    const [s, e] = blockRange(it.idx);
    if (s === e || S.settings.restEachExercise) return Number(it.rest) || 90;
    // An exercise swapped mid-way (lat pulldown → pull-up) is two cards but one slot in the round.
    const slot = (x) => x.origEx || x.ex;
    const block = S.active.items.slice(s, e + 1);
    const slots = new Map();
    for (const x of block) {
      const v = slots.get(slot(x)) || { done: 0, total: 0 };
      v.done += x.rows.filter((r) => r.setId && r.kind === 'normal').length;
      v.total += x.rows.filter((r) => r.kind === 'normal').length;
      slots.set(slot(x), v);
    }
    const round = slots.get(slot(it)).done;
    // complete = every exercise has done this round, or all of its sets if it has fewer (4 pull-ups + 2 neck)
    const complete = round > 0 && [...slots.values()].every((v) => v.done >= Math.min(round, v.total));
    return complete ? (Number(block[block.length - 1].rest) || 90) : 0;
  }

  async function saveActive() { await DB.kvSet('active', S.active); }

  // Re-number items after adding/removing; keeps ticked sets' order in step.
  async function reindexActive() {
    const a = S.active;
    const tags = groupTags(a.items);
    const moved = [];
    a.items.forEach((it, k) => {
      if (it.idx !== k) it.rows.forEach((r) => { if (r.setId) { const rec = DB.get(r.setId); if (rec) { rec.order = k; moved.push(rec); } } });
      it.idx = k; it.tag = tags[k];
    });
    if (moved.length) await DB.putMany(moved);
  }

  // Settings for an exercise added during a workout: copied from the plan if it is used there.
  function planItemFor(exId) {
    for (const w of S.plan.workouts) { const it = w.items.find((x) => x.ex === exId); if (it) return it; }
    const ex = L.exInfo(exId);
    return { ex: exId, sets: 3, reps: ex.mode === 'time' ? [20, 40] : [8, 12], rest: 60, progression: true, note: '' };
  }

  // Last working sets per exercise (for the picker), one pass over the log.
  function lastByExercise() {
    const sess = new Map(L.finishedSessions().map((x) => [x.id, x]));
    const best = new Map();
    for (const st of DB.all('set')) {
      if (!L.isWorking(st) || !sess.has(st.sessionId)) continue;
      const t = sess.get(st.sessionId).startedAt;
      const cur = best.get(st.ex);
      if (!cur || t > cur.t) best.set(st.ex, { t, sid: st.sessionId, sets: [st] });
      else if (cur.sid === st.sessionId) cur.sets.push(st);
    }
    return best;
  }

  // Exercise list with search. During a workout: add (on its own or into the superset, max 4).
  // forSnack: pick one exercise to log as an exercise snack from Home.
  function exPicker(afterIdx, forSnack) {
    const a = S.active, base = !forSnack && a ? a.items[afterIdx] : null; // afterIdx -1: add at the end
    // exercises, not cards: a card split by a swap (lat pulldown → pull-up) is still one exercise
    const blockLen = base && base.group ? (() => { const [s, e] = blockRange(afterIdx); return new Set(a.items.slice(s, e + 1).map((x) => x.origEx || x.ex)).size; })() : 1;
    const canSuper = !!base && blockLen < 4;
    if (S.pickMode !== 'super' || !canSuper) S.pickMode = 'own';
    const last = lastByExercise();
    const inPlan = new Set(S.plan.workouts.flatMap((w) => w.items.map((x) => x.ex)));
    const groups = {};
    for (const e of window.EXERCISES) {
      if (e.hidden) continue;
      const primary = Object.entries(e.muscles || {}).find(([, w]) => w === 1);
      const g = primary ? window.MUSCLES[primary[0]] : 'Other';
      (groups[g] = groups[g] || []).push(e);
    }
    const row = (e) => {
      const l = last.get(e.id);
      const sub = l ? 'Last: ' + l.sets.sort((x, y) => x.n - y.n).map((x) => L.fmtSet(x, e)).join(', ') : (inPlan.has(e.id) ? 'In your plan' : '');
      return `<button class="pick" data-act="${forSnack ? 'snack-pick' : 'ex-pick'}" data-i="${afterIdx}" data-v="${esc(e.id)}" data-name="${esc((e.name + ' ' + e.id).toLowerCase())}"><b>${esc(e.name)}</b>${e.place === 'gym' ? ' <span class="muted small">gym</span>' : ''}${sub ? `<div class="small muted">${esc(sub)}</div>` : ''}</button>`;
    };
    openSheet(`<h2 style="margin-top:0">${forSnack ? 'Exercise snack' : 'Add exercise'}</h2>
      ${forSnack ? '<div class="small muted" style="margin-bottom:8px">Pick the exercise you just did.</div>' : `<div class="seg" style="margin-bottom:8px">
        <button class="${S.pickMode === 'own' ? 'on' : ''}" data-act="pick-mode" data-i="${afterIdx}" data-v="own">On its own</button>
        ${base ? `<button class="${S.pickMode === 'super' ? 'on' : ''}" data-act="pick-mode" data-i="${afterIdx}" data-v="super" ${canSuper ? '' : 'disabled'}>${canSuper ? 'Into the superset' : 'Superset full (4)'}</button>` : ''}
      </div>`}
      <input id="pick-q" placeholder="Search…" autocomplete="off" style="width:100%;margin-bottom:8px">
      <div class="picklist">${Object.entries(groups).map(([g, list]) => `<div class="pickgroup"><div class="ghead">${esc(g)}</div>${list.map(row).join('')}</div>`).join('')}</div>
      <div class="row" style="margin-top:10px"><span class="small muted">${forSnack ? 'Not part of a workout.' : 'Today only — at Finish you can keep it in the plan.'}</span><span class="spacer"></span><button data-act="sheet-close">Cancel</button></div>`);
    const q = $('#pick-q');
    q.addEventListener('input', () => {
      const v = q.value.trim().toLowerCase();
      document.querySelectorAll('#modal .pick').forEach((b) => { b.style.display = !v || b.dataset.name.includes(v) ? '' : 'none'; });
      document.querySelectorAll('#modal .pickgroup').forEach((g) => { g.style.display = [...g.querySelectorAll('.pick')].some((b) => b.style.display !== 'none') ? '' : 'none'; });
    });
  }

  async function addExercise(afterIdx, exId, superset) {
    const a = S.active, base = a.items[afterIdx];
    const pi = planItemFor(exId);
    const nu = { ex: exId, alt: pi.alt || null, group: null, rest: Number(pi.rest) || 60, rmin: pi.reps[0], rmax: pi.reps[1], plannedSets: Number(pi.sets) || 3, progression: pi.progression !== false, step: pi.step, note: pi.note || '', exNote: '', added: true };
    let at = base ? afterIdx + 1 : a.items.length;
    if (superset && base) {
      if (!base.group) { const used = new Set(a.items.map((x) => x.group)); base.group = 'abcdefgh'.split('').find((l) => !used.has(l)) || 'h'; }
      nu.group = base.group;
      const next = a.items[afterIdx + 1];
      if (!next || next.group !== base.group) { nu.rest = base.rest; base.rest = 20; } // new one is now last of the superset
      else nu.rest = 20;
    } else if (base && base.group) {
      while (at < a.items.length && a.items[at].group === base.group) at++; // don't split a superset
    }
    const t = L.targetFor({ ex: exId, sets: nu.plannedSets, reps: [nu.rmin, nu.rmax], progression: nu.progression, step: nu.step, startKg: pi.startKg }, S.plan, a.mode, a.sessionId, a.workoutId);
    nu.hint = t.hint; nu.lastText = t.lastText;
    nu.rows = Array.from({ length: t.sets }, (_, k) => ({ n: k + 1, kg: t.kg, reps: t.reps[k], kind: 'normal', setId: null, rir: null }));
    a.items.splice(at, 0, nu);
    a.changed = true;
    await reindexActive(); await saveActive();
    render();
    const el = document.getElementById('ex-' + at); if (el) el.scrollIntoView({ block: 'center' });
  }

  async function removeExercise(i) {
    const a = S.active, it = a.items[i];
    const ticked = it.rows.filter((r) => r.setId);
    if (!confirm(`Remove ${L.exInfo(it.ex).name} from today's workout?${ticked.length ? ` Its ${ticked.length} ticked set${ticked.length > 1 ? 's' : ''} will be deleted.` : ''}`)) return;
    if (ticked.length) await DB.putMany(ticked.map((r) => Object.assign(DB.get(r.setId), { deleted: true })));
    const prev = a.items[i - 1], next = a.items[i + 1];
    if (it.group && prev && prev.group === it.group && !(next && next.group === it.group)) prev.rest = it.rest; // it was last of a superset
    a.items.splice(i, 1);
    a.changed = true;
    await reindexActive(); await saveActive();
    render();
  }

  // At Finish: the changed exercise list can replace the workout in the plan.
  async function saveChangesToPlan() {
    const a = S.active;
    const plan = clone(S.plan);
    const w = plan.workouts.find((x) => x.id === a.workoutId);
    if (!w) return;
    const old = new Map(w.items.map((x) => [x.ex, x]));
    w.items = a.items.filter((it) => !it.splitOf && !it.carried).map((it) => {
      const o = old.get(it.origEx || it.ex) || {};
      const item = { ex: it.origEx || it.ex, sets: it.planSets || it.plannedSets, reps: [it.rmin, it.rmax], rest: it.rest, progression: it.progression !== false, note: it.note || '' };
      if (it.group) item.group = it.group;
      if (it.step) item.step = it.step;
      if (o.startKg != null) item.startKg = o.startKg;
      if (o.source) item.source = o.source;
      if (o.alt || it.alt) item.alt = o.alt || it.alt;
      return item;
    });
    const p = validatePlan(plan);
    p.starter = false;
    await savePlan(p);
  }

  function viewWorkout() {
    const a = S.active;
    if (!a) { S.view = 'home'; return viewHome(); }
    const mins = Math.floor((Date.now() - a.startedAt) / 60000);
    let h = `<div class="topbar"><div class="wrap row">
      <div><div style="font-weight:700">${esc(a.workoutName)}</div><div class="small muted">${a.mode !== 'normal' ? `<span class="pill warn">${a.mode === 'light' ? 'Light day' : 'Deload'}</span> ` : ''}started ${fmtTime(a.startedAt)} · ${mins} min</div></div>
      <span class="spacer"></span><button class="good" data-act="finish">Finish</button></div></div><div class="wrap">`;
    if (S.plan.warmup) h += `<details class="card tight"><summary class="muted small">Warm-up</summary><div class="small" style="margin-top:6px">${esc(S.plan.warmup)}</div></details>`;
    // group consecutive items with the same group letter
    let i = 0;
    while (i < a.items.length) {
      const g = a.items[i].group;
      const block = [a.items[i]];
      let j = i + 1;
      while (g && j < a.items.length && a.items[j].group === g) { block.push(a.items[j]); j++; }
      const label = block.length > 1 ? (['', '', 'Superset', 'Tri-set', 'Giant set'][block.length] || 'Superset') + (S.settings.restEachExercise ? ' · alternate, rest after each exercise' : ' · one set of each, then rest') : 'Single exercise';
      h += `<div class="group"><div class="ghead">${label}</div>${block.map((it) => exCard(it)).join('')}</div>`;
      i = j;
    }
    h += `<button class="block" data-act="ex-add" data-i="-1" style="margin-top:12px">+ Add exercise at the end</button>`;
    h += `<div class="row" style="margin:16px 0 4px"><button class="danger small" data-act="discard">Discard</button><button class="small" data-act="switch-w">⇄ Switch workout</button><span class="spacer"></span><button class="good" data-act="finish">Finish workout</button></div>`;
    h += `</div>`;
    return h;
  }

  function exCard(it) {
    const ex = L.exInfo(it.ex);
    const u = ex.mode === 'time' ? 'sec' : 'reps';
    const kgLabel = ex.load === 'bw' ? '+kg' : (ex.load === 'db' ? 'kg / hand' : 'kg');
    const [bs, be] = blockRange(it.idx);
    const inBlock = be > bs, lastInBlock = it.idx === be;
    if (it.movedLater && !it.rows.length) {
      return `<div class="excard moved" id="ex-${it.idx}"><div class="exhead"><span class="tag">${esc(it.tag)}</span><div style="flex:1"><div class="exname">${esc(ex.name)}</div><div class="small muted">Moved to the end ↓</div></div></div></div>`;
    }
    const restTxt = !inBlock || S.settings.restEachExercise ? 'rest ' + fmtRest(it.rest) : lastInBlock ? 'then rest ' + fmtRest(it.rest) : 'then next exercise';
    let h = `<div class="excard" id="ex-${it.idx}">
      <div class="exhead"><span class="tag">${esc(it.tag)}</span><div style="flex:1"><div class="exname">${esc(ex.name)}</div>
      <div class="small muted">${it.rows.filter((r) => r.kind === 'normal').length} × ${it.rmin}–${it.rmax} ${u}${ex.perSide ? ' per side' : ''} · ${restTxt}</div></div>
      <a class="btn demo" href="${esc(ex.demo)}" target="_blank" rel="noopener">▶ Demo</a></div>`;
    if (it.origEx && it.origEx !== it.ex) h += `<div class="hint">Instead of ${esc(L.exInfo(it.origEx).name)} today.</div>`;
    if ((ex.muscles || {}).neck === 1) h += `<div class="hint warnhint">Neck: very light, slow reps, stop 2+ reps before failure for the first 4 weeks. Stop at any pain.</div>`;
    if (it.movedLater) h += `<div class="hint">The other sets are at the end of the workout.</div>`;
    if (it.lastText) h += `<div class="hint">${esc(it.lastText)}</div>`;
    if (it.hint) h += `<div class="hint"><b>${esc(it.hint)}</b></div>`;
    if (it.note) h += `<div class="hint">${esc(it.note)}</div>`;
    if (ex.tip) h += `<details class="hint"><summary>🎯 Move on when / tips</summary>${esc(ex.tip)}</details>`;
    h += `<div class="lbls"><span>set</span><span>${kgLabel}</span><span>${u}</span><span></span></div>`;
    it.rows.forEach((r, ri) => {
      const done = !!r.setId;
      const noLbl = r.kind === 'warmup' ? 'WU' : r.kind === 'drop' ? 'DROP' : r.n;
      h += `<div class="setrow ${done ? 'done' : ''}" data-i="${it.idx}" data-r="${ri}">
        <button class="no ${esc(r.kind)}" data-act="kind" title="Tap to mark as warm-up or drop set">${noLbl}</button>
        <div class="stepper"><button data-act="kg-" aria-label="less weight">−</button><input inputmode="decimal" data-f="kg" value="${r.kg == null ? '' : L.fmtKg(r.kg)}" placeholder="kg"><button data-act="kg+" aria-label="more weight">+</button></div>
        <div class="stepper"><button data-act="reps-" aria-label="fewer">−</button><input inputmode="numeric" data-f="reps" value="${r.reps == null ? '' : r.reps}"><button data-act="reps+" aria-label="more">+</button></div>
        <button class="tick" data-act="tick" aria-label="done">${done ? '✓' : '○'}</button>
      </div>`;
      if (S.settings.askRir && done && r.kind === 'normal') {
        h += `<div class="row small muted" style="margin:-2px 0 6px 40px" data-i="${it.idx}" data-r="${ri}">Reps in reserve: ${[0, 1, 2, 3, 4].map((v) => `<button class="small ${r.rir === v ? 'primary' : ''}" data-act="rir" data-v="${v}">${v}${v === 4 ? '+' : ''}</button>`).join('')}</div>`;
      }
    });
    h += `<div class="exactions" data-i="${it.idx}">
      <button class="small" data-act="addset">+ Set</button>
      <button class="small" data-act="adddrop">+ Drop set</button>
      <button class="small" data-act="exnote">${it.exNote ? '📝 Note ✓' : '📝 Note'}</button>
      ${swapOptions(it).length > 1 ? `<button class="small" data-act="swap">${it.alt && it.ex !== it.alt ? '⇄ ' + esc(shortName(it.alt)) : '⇄ Swap'}</button>` : ''}
      ${inBlock ? `<button class="small" data-act="order">⇅ Order</button>` : ''}
      ${it.rows.some((r) => !r.setId) && it.idx < S.active.items.length - 1 ? `<button class="small" data-act="later" aria-label="Move the sets not done yet to the end of the workout">⏭ Later</button>` : ''}
      <button class="small" data-act="ex-add">+ Exercise</button>
      <button class="small ghost" data-act="ex-remove" aria-label="Remove this exercise from today's workout">✕ Remove</button>
    </div>`;
    if (it.exNote) h += `<div class="hint">Note: ${esc(it.exNote)}</div>`;
    if (S.settings.perExerciseFeedback) {
      const doneRows = it.rows.filter((r) => r.setId && r.kind === 'normal');
      if (doneRows.length && doneRows.length >= it.rows.filter((r) => r.kind === 'normal').length) {
        const hist = L.historyOf(it.ex, S.active.sessionId);
        const cmp = L.compare(doneRows.map((r) => ({ kg: r.kg, reps: r.reps })), hist[0] && hist[0].sets);
        h += `<div class="exfb ${cmp.status}">${cmp.status === 'up' ? '↑' : cmp.status === 'down' ? '↓' : cmp.status === 'same' ? '=' : '★'} ${esc(cmp.text)}</div>`;
      }
    }
    h += `</div>`;
    return h;
  }

  function shortName(id) { return L.exInfo(id).name.split(' (')[0]; }

  // Exercises this one can be swapped to today: the planned one, its plan alternative, harder versions.
  function swapOptions(it) {
    const base = it.origEx || it.ex;
    const opts = [base];
    const add = (id) => { if (id && window.EXERCISE_BY_ID[id] && !opts.includes(id)) opts.push(id); };
    add(it.alt);
    L.swapGroup(base).forEach(add);
    if (it.alt) L.swapGroup(it.alt).forEach(add);
    (L.exInfo(base).harder || []).forEach(add);
    (L.exInfo(it.ex).harder || []).forEach(add);
    add(it.ex);
    return opts;
  }

  // Swap an exercise for today. Sets already ticked stay under the exercise actually done; the sets
  // still to do move to the new exercise (a new card right after, same superset).
  async function swapExercise(i, to) {
    const a = S.active, it = a.items[i];
    if (!window.EXERCISE_BY_ID[to] || to === it.ex) return;
    const ticked = it.rows.filter((r) => r.setId), left = it.rows.filter((r) => !r.setId);
    const tgt = (ex) => L.targetFor({ ex, sets: it.plannedSets || it.rows.length, reps: [it.rmin, it.rmax], progression: it.progression !== false, step: it.step, startKg: (planItemFor(ex) || {}).startKg }, S.plan, a.mode, a.sessionId, a.workoutId);
    if (!ticked.length) {
      if (!it.origEx) it.origEx = it.ex;
      it.ex = to;
      if (it.origEx === to) delete it.origEx;
      const t = tgt(to);
      it.hint = t.hint; it.lastText = t.lastText;
      it.rows.forEach((r, k) => { r.kg = t.kg; r.reps = t.reps[k] != null ? t.reps[k] : t.reps[t.reps.length - 1]; });
      await saveActive(); render();
      return;
    }
    if (!left.length) { alert('Every set of this exercise is already ticked.'); return; }
    const t = tgt(to);
    const nu = Object.assign(clone(it), { ex: to, origEx: it.origEx || it.ex, splitOf: true, exNote: '', hint: t.hint, lastText: t.lastText });
    if (nu.origEx === to) delete nu.origEx;
    nu.rows = left.map((r, k) => Object.assign({}, r, { kg: t.kg, reps: t.reps[k] != null ? t.reps[k] : t.reps[t.reps.length - 1] }));
    renumber(nu);
    nu.plannedSets = nu.rows.filter((r) => r.kind === 'normal').length;
    it.planSets = it.planSets || it.plannedSets;
    it.rows = ticked;
    it.plannedSets = ticked.filter((r) => r.kind === 'normal').length || 1;
    nu.rest = it.rest; // it keeps its place in the round; the rest follows the last card
    a.items.splice(i + 1, 0, nu);
    await reindexActive(); await saveActive(); render();
    const el = document.getElementById('ex-' + (i + 1)); if (el) el.scrollIntoView({ block: 'center' });
  }

  // Machine taken: the sets not ticked yet move to a new card at the end of the workout. Ticked sets
  // stay here; with none ticked this card stays as a "moved to the end" line, so the superset round and
  // the plan order (if the list is kept at Finish) are unchanged.
  async function laterExercise(i) {
    const a = S.active, it = a.items[i];
    const ticked = it.rows.filter((r) => r.setId), left = it.rows.filter((r) => !r.setId);
    if (!left.length || i === a.items.length - 1) return;
    const [s, e] = blockRange(i);
    const nu = Object.assign(clone(it), { group: null, splitOf: true, exNote: '', rows: left.map((r) => Object.assign({}, r)) });
    delete nu.movedLater; delete nu.planSets;
    nu.rest = e > s ? (Number(a.items[e].rest) || 90) : it.rest; // on its own now: the full rest
    nu.plannedSets = left.filter((r) => r.kind === 'normal').length;
    it.planSets = it.planSets || it.plannedSets;
    it.rows = ticked;
    it.plannedSets = ticked.filter((r) => r.kind === 'normal').length;
    it.movedLater = true;
    a.items.push(nu);
    await reindexActive(); await saveActive(); render();
    const el = document.getElementById('ex-' + (a.items.length - 1)); if (el) el.scrollIntoView({ block: 'center' });
  }

  // Reorder inside a superset (A1 ↔ A2). The rest stays with the position: the last one rests.
  function orderSheet(i) {
    const [s, e] = blockRange(i);
    const items = S.active.items;
    openSheet(`<h2 style="margin-top:0">Order in this ${['', '', 'superset', 'tri-set', 'giant set'][e - s + 1] || 'superset'}</h2>
      <div class="col">${items.slice(s, e + 1).map((x, k) => `<div class="row orderrow"><span class="tag">${esc(x.tag)}</span><span style="flex:1">${esc(L.exInfo(x.ex).name)}</span>
        <button class="small" data-act="mv" data-i="${s + k}" data-v="up" ${k === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="small" data-act="mv" data-i="${s + k}" data-v="down" ${s + k === e ? 'disabled' : ''} aria-label="Move down">↓</button></div>`).join('')}</div>
      <div class="row" style="margin-top:10px"><span class="small muted">Ticked sets stay with their exercise.</span><span class="spacer"></span><button class="primary" data-act="sheet-close">Done</button></div>`);
  }

  async function moveInBlock(i, dir) {
    const items = S.active.items, [s, e] = blockRange(i), j = dir === 'up' ? i - 1 : i + 1;
    if (j < s || j > e) return;
    [items[i], items[j]] = [items[j], items[i]];
    [items[i].rest, items[j].rest] = [items[j].rest, items[i].rest];
    await reindexActive(); await saveActive(); render(); orderSheet(j);
  }

  // Switch to another workout of the plan mid-way: the ticked sets stay in this session. An exercise
  // that is in the new workout too continues where it was; other started exercises stay at the top.
  async function switchWorkout(id) {
    const a = S.active, w = workoutById(id);
    if (!w || w.id === a.workoutId) return;
    if (a.changed && workoutById(a.workoutId) && confirm(`You added or removed exercises in "${a.workoutName}". Keep that exercise list in the plan?\n\nOK = change the plan · Cancel = today only`)) {
      try { await saveChangesToPlan(); toast('Plan updated'); } catch (e) { alert(e.message); }
    }
    const fresh = buildItems(w, a.mode, a.sessionId);
    const keep = [], changed = [];
    for (const d of a.items) {
      const ticked = d.rows.filter((r) => r.setId);
      if (!ticked.length) continue;
      const f = fresh.find((x) => x.ex === d.ex && !x.got);
      if (f) {
        const nDone = ticked.filter((r) => r.kind === 'normal').length;
        f.rows = ticked.concat(f.rows.filter((r) => r.kind === 'normal').slice(nDone));
        f.got = true;
        f.exNote = d.exNote || '';
        renumber(f);
        ticked.forEach((r) => changed.push(r));
      } else {
        keep.push(Object.assign(d, { group: null, carried: true }));
      }
    }
    fresh.forEach((x) => { delete x.got; });
    a.items = keep.concat(fresh);
    a.workoutId = w.id; a.workoutName = w.name; a.changed = false;
    const sess = DB.get(a.sessionId);
    if (sess) { sess.workoutId = w.id; sess.workoutName = w.name; await DB.put(sess); }
    await reindexActive();
    const recs = changed.map((r) => { const rec = DB.get(r.setId); if (rec) rec.n = r.n; return rec; }).filter(Boolean);
    if (recs.length) await DB.putMany(recs);
    await saveActive();
    toast('Now: ' + w.name.split('·')[0].trim() + ' — ticked sets kept');
    render(); window.scrollTo(0, 0);
  }

  function fmtRest(s) { s = Number(s) || 0; return s >= 60 ? (Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')) : s + ' s'; }

  async function rowAction(act, i, r, val) {
    if (act === 'tick') unlockAudio(); // must run before any await (iPhone audio needs the live tap)
    const it = S.active.items[i];
    const row = it.rows[r];
    const ex = L.exInfo(it.ex);
    const repStep = ex.mode === 'time' ? 5 : 1;
    if (act === 'kg+' || act === 'kg-') {
      const cur = Number(row.kg) || 0;
      let v = act === 'kg+' ? cur + L.stepUp(cur, it, S.plan) : cur - L.stepDown(cur, it, S.plan);
      if (v < 0) v = 0;
      setKg(it, r, Math.round(v * 100) / 100);
    } else if (act === 'reps+' || act === 'reps-') {
      let v = (Number(row.reps) || 0) + (act === 'reps+' ? repStep : -repStep);
      if (v < 0) v = 0;
      await setReps(it, r, v);
    } else if (act === 'kind') {
      row.kind = ['normal', 'warmup', 'drop'].includes(val) ? val : 'normal';
      renumber(it);
      await syncRowRecord(it, row);
    } else if (act === 'tick') {
      if (row.setId) {
        await DB.remove(row.setId);
        row.setId = null;
        if (S.timer && roundMode(it)) stopTimer(); // the round is not complete any more
      } else {
        if (row.kg == null || row.kg === '') row.kg = 0;
        if (row.reps == null || row.reps === '') row.reps = 0;
        const rec = await DB.put({ type: 'set', sessionId: S.active.sessionId, ex: it.ex, order: it.idx, n: row.n, kg: Number(row.kg), reps: Number(row.reps), kind: row.kind, rir: row.rir, at: Date.now() });
        row.setId = rec.id;
        if (S.settings.autoTimer && row.kind !== 'warmup' && !(row.kind === 'drop' && roundMode(it))) { // in a round a drop set changes nothing
          const sec = restAfterTick(it);
          if (sec) startTimer(sec);
          else if (S.timer) stopTimer(); // mid-round in a superset: the next exercise starts now
        }
      }
    } else if (act === 'rir') {
      return;
    }
    await saveActive();
    rerenderCard(i);
  }


  function renumber(it) {
    let n = 0;
    it.rows.forEach((r) => { if (r.kind === 'normal') r.n = ++n; else r.n = r.n || 0; });
  }

  function setKg(it, r, v) {
    const row = it.rows[r];
    row.kg = v;
    // carry the new weight to the following not-yet-done normal sets
    for (let k = r + 1; k < it.rows.length; k++) {
      const o = it.rows[k];
      if (!o.setId && o.kind === row.kind) o.kg = v;
    }
    return syncRowRecord(it, row);
  }

  // Same for reps: the following sets not done yet get the new number (earlier sets never change).
  function setReps(it, r, v) {
    const row = it.rows[r];
    row.reps = v;
    for (let k = r + 1; k < it.rows.length; k++) {
      const o = it.rows[k];
      if (!o.setId && o.kind === row.kind) o.reps = v;
    }
    return syncRowRecord(it, row);
  }

  async function syncRowRecord(it, row) {
    if (!row.setId) return;
    const rec = DB.get(row.setId);
    if (!rec) return;
    rec.kg = Number(row.kg) || 0; rec.reps = Number(row.reps) || 0; rec.kind = row.kind; rec.n = row.n; rec.rir = row.rir;
    await DB.put(rec);
  }

  function rerenderCard(i) {
    const el = document.getElementById('ex-' + i);
    if (!el) { render(); return; }
    const tmp = document.createElement('div');
    tmp.innerHTML = exCard(S.active.items[i]);
    el.replaceWith(tmp.firstElementChild);
  }

  async function finishWorkout() {
    const a = S.active;
    const doneCount = a.items.reduce((s, it) => s + it.rows.filter((r) => r.setId).length, 0);
    const planned = a.items.reduce((s, it) => s + it.rows.filter((r) => r.kind === 'normal').length, 0);
    const notDone = a.items.reduce((s, it) => s + it.rows.filter((r) => !r.setId && r.kind === 'normal').length, 0);
    if (doneCount === 0) {
      if (!confirm('No sets ticked yet. Discard this workout instead?')) return;
      return discardWorkout(true);
    }
    if (notDone > 0 && !confirm(`${notDone} of ${planned} planned sets are not ticked. Finish anyway?`)) return;
    const sess = DB.get(a.sessionId);
    sess.endedAt = Date.now();
    const notes = {};
    a.items.forEach((it) => { if (it.exNote) notes[it.ex] = (notes[it.ex] ? notes[it.ex] + '; ' : '') + it.exNote; });
    sess.exNotes = notes;
    if (a.changed && workoutById(a.workoutId) && confirm(`You added or removed exercises. Keep this exercise list in the plan for "${a.workoutName}"?\n\nOK = change the plan · Cancel = today only`)) {
      try { await saveChangesToPlan(); toast('Plan updated'); } catch (e) { alert(e.message); }
    }
    // one entry per exercise; a card split by ⏭ Later adds its sets to the first one
    sess.cfg = [];
    for (const it of a.items) {
      const sets = it.plannedSets || it.rows.filter((r) => r.kind === 'normal').length;
      const same = sess.cfg.find((c) => c.ex === it.ex);
      if (same) { same.sets += sets; continue; }
      sess.cfg.push({ ex: it.ex, sets, reps: [it.rmin, it.rmax], progression: it.progression !== false, step: it.step });
    }
    await DB.put(sess);
    S.active = null;
    await DB.kvSet('active', null);
    stopTimer();
    autoSync();
    go('summary', sess.id);
  }

  // The weight last used on every exercise comes from the log itself (Logic.currentKg), never saved
  // into the plan: so a finished workout can't overwrite a plan edited on the other device (audit 1.1).
  // It is shown in the plan editor and written into an exported plan file ("Start kg"), in every workout
  // with progression on; X / ATG (progression off) keep their own numbers.
  function planWithCurrentKg(plan) {
    const p = clone(plan);
    for (const w of p.workouts) for (const it of w.items) {
      if (it.progression === false) continue;
      const kg = L.currentKg(it.ex);
      if (kg == null || (L.exInfo(it.ex).load === 'bw' && !kg && it.startKg == null)) continue;
      it.startKg = kg;
    }
    return p;
  }

  // In a superset with the round-based timer on?
  function roundMode(it) { const [s, e] = blockRange(it.idx); return e > s && !S.settings.restEachExercise; }

  async function discardWorkout(skipConfirm) {
    if (!skipConfirm && !confirm('Discard this workout? Its sets will be deleted.')) return;
    const a = S.active;
    const sets = DB.all('set').filter((s) => s.sessionId === a.sessionId);
    for (const s of sets) { s.deleted = true; }
    if (sets.length) await DB.putMany(sets);
    await DB.remove(a.sessionId);
    S.active = null;
    await DB.kvSet('active', null);
    stopTimer();
    go('home');
  }

  // ---------------------------------------------------------------- TIMER
  let timerInt = null, audioCtx = null, wakeLock = null;

  // iPhone: sound can only be switched on inside a tap. After a call, Siri or the app being in the
  // background, the audio context can get stuck ("interrupted"/"suspended"); then it is rebuilt at
  // the next tap (Start, ✓) instead of staying silent until the app is reopened.
  function unlockAudio() {
    try {
      if (audioCtx && (audioCtx.state === 'closed' || audioCtx.state === 'interrupted' || audioCtx._stuck)) {
        try { audioCtx.close(); } catch (e) { /* ignore */ }
        audioCtx = null;
      }
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const ctx = audioCtx;
      if (ctx.state !== 'running') {
        const p = ctx.resume(); if (p && p.catch) p.catch(() => {});
        setTimeout(() => { if (ctx.state !== 'running') ctx._stuck = true; }, 600);
      }
      // A silent 1-sample buffer: iOS only really unlocks audio once something is played in a tap.
      const b = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource();
      src.buffer = b; src.connect(ctx.destination); src.start(0);
    } catch (e) { audioCtx = null; }
  }
  function checkAudio() {
    if (!audioCtx) return;
    if (audioCtx.state !== 'running') {
      const ctx = audioCtx, p = ctx.resume(); if (p && p.catch) p.catch(() => {});
      setTimeout(() => { if (ctx.state !== 'running') ctx._stuck = true; }, 600);
    }
  }

  // Returns false while the sound can't play yet (e.g. "interrupted" after a call): the timer tries again.
  function beep() {
    if (!S.settings.timerSound || !audioCtx) return true;
    try {
      if (audioCtx.state !== 'running') { const p = audioCtx.resume(); if (p && p.catch) p.catch(() => {}); return false; }
      const t0 = audioCtx.currentTime;
      const n = Math.max(1, Math.min(20, Number(S.settings.beepCount) || 10));
      Array.from({ length: n }, (_, k) => k * 0.3).forEach((d) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = 880; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t0 + d);
        g.gain.exponentialRampToValueAtTime(0.4, t0 + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0 + d); o.stop(t0 + d + 0.2);
      });
    } catch (e) { /* ignore */ }
    return true;
  }

  function startTimer(sec) {
    S.timer = { endAt: Date.now() + sec * 1000, total: sec, beeped: false };
    sessionStorage.setItem('timer', JSON.stringify(S.timer));
    runTimer();
    const old = $('.timer');
    const tmp = document.createElement('div');
    tmp.innerHTML = timerHtml();
    if (old) old.replaceWith(tmp.firstElementChild); else document.getElementById('app').appendChild(tmp.firstElementChild);
  }

  function runTimer() {
    clearInterval(timerInt);
    timerInt = setInterval(updateTimerEl, 250);
  }

  function stopTimer() {
    clearInterval(timerInt); timerInt = null; S.timer = null;
    sessionStorage.removeItem('timer');
    const el = $('.timer'); if (el) el.remove();
  }

  function timerHtml() {
    if (!S.timer) return '';
    return `<div class="timer"><span class="t" id="timer-t">${timerText()}</span><span class="small muted" id="timer-l">rest</span><span class="spacer"></span>
      <button data-act="t-15">−15</button><button data-act="t+15">+15</button><button data-act="t-stop">✕</button></div>`;
  }

  function timerText() {
    const left = Math.round((S.timer.endAt - Date.now()) / 1000);
    const a = Math.abs(left);
    return (left < 0 ? '+' : '') + Math.floor(a / 60) + ':' + String(a % 60).padStart(2, '0');
  }

  function updateTimerEl() {
    if (!S.timer) return;
    const left = S.timer.endAt - Date.now();
    const el = $('#timer-t'), box = $('.timer'), lbl = $('#timer-l');
    if (el) el.textContent = timerText();
    if (left <= 0) {
      if (box) box.classList.add('over');
      if (lbl) lbl.textContent = 'go!';
      if (!S.timer.beeped && document.visibilityState === 'visible') {
        if (!S.timer.buzzed) { S.timer.buzzed = true; if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 200]); }
        if (beep()) { S.timer.beeped = true; sessionStorage.setItem('timer', JSON.stringify(S.timer)); }
      }
      if (left < -60000) stopTimer();
    }
  }

  async function requestWakeLock() {
    if (!S.settings || !S.settings.wakeLock || S.view !== 'workout' || !('wakeLock' in navigator)) return;
    try { if (!wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { /* not allowed */ }
  }
  function releaseWakeLock() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }

  // ---------------------------------------------------------------- SUMMARY
  function viewSummary(sessionId) {
    const sess = DB.get(sessionId);
    if (!sess) return viewHome();
    const fb = L.sessionFeedback(sess, S.plan);
    const dur = sess.endedAt ? Math.round((sess.endedAt - sess.startedAt) / 60000) : 0;
    const dl = L.deloadStatus(S.plan);
    let h = `<div class="wrap"><h1>Done: ${esc(sess.workoutName)}</h1>
      <div class="muted">${fmtDate(sess.startedAt)} · ${dur} min · ${fb.setsDone}${fb.planned ? ' / ' + fb.planned : ''} sets${sess.mode !== 'normal' ? ' · ' + esc(sess.mode) : ''}</div>
      <div class="row wrapitems" style="margin-top:8px"><span class="pill good">↑ ${fb.ups} better</span><span class="pill bad">↓ ${fb.downs} lower</span><span class="pill">${fb.items.length} exercises</span></div>`;
    if (fb.sessionFlags.length) h += fb.sessionFlags.map((f) => `<div class="card alert">${esc(f)}</div>`).join('');
    if (dl.due) h += `<div class="card alert">Next week is a deload week (every ${dl.every}th week).</div>`;
    h += `<div class="card"><b>Exercise by exercise</b>` + fb.items.map((x) => `<div class="fbitem">
        <div class="row"><b style="flex:1">${esc(x.ex.name)}</b><span class="${x.cmp.status}">${x.cmp.status === 'up' ? '↑' : x.cmp.status === 'down' ? '↓' : x.cmp.status === 'same' ? '=' : '★'}</span></div>
        <div class="small ${x.cmp.status}">${esc(x.cmp.text)}${x.cmp.note ? ' · ' + esc(x.cmp.note) : ''}</div>
        <div class="small muted">Today: ${esc(x.working.map((s) => L.fmtSet(s, x.ex)).join(', '))}${x.drops ? ` + ${x.drops} drop set${x.drops > 1 ? 's' : ''}` : ''}</div>
        ${x.next ? `<div class="next">Next time: <b>${esc(L.fmtTarget(x.next.kg, (x.next.goal || x.next.reps).join('/'), x.ex))}</b> — ${esc(x.next.hint)}</div>` : ''}
        ${x.flags.map((f) => `<div class="flag">⚠ ${esc(f)}</div>`).join('')}
      </div>`).join('') + `</div>`;
    h += `<div class="card"><b>Working sets per muscle this week</b>${muscleBars()}</div>`;
    h += `<div class="card"><label class="field"><span>Note for this workout (sleep, pain, how it felt)</span><textarea data-f="sessnote" data-id="${esc(sess.id)}">${esc(sess.note || '')}</textarea></label></div>`;
    h += `<div class="row" style="margin:10px 0"><button data-act="claude">Copy for Claude</button><span class="spacer"></span><button class="primary" data-act="nav" data-v="home">Done</button></div>`;
    h += `<div class="small muted" id="syncline">${esc(S.syncMsg)}</div></div>`;
    return h;
  }

  // ---------------------------------------------------------------- HISTORY
  function viewHistory() {
    const tab = S.histTab;
    let h = `<div class="wrap"><h1>History</h1>
      <div class="seg" style="margin:12px 0">
        <button class="${tab === 'workouts' ? 'on' : ''}" data-act="htab" data-v="workouts">Workouts</button>
        <button class="${tab === 'exercises' ? 'on' : ''}" data-act="htab" data-v="exercises">Exercises</button>
        <button class="${tab === 'cardio' ? 'on' : ''}" data-act="htab" data-v="cardio">Cardio</button>
      </div>`;
    if (tab === 'workouts') {
      const ss = L.finishedSessions(true);
      if (!ss.length) h += `<div class="card muted">No workouts yet. Finished workouts show up here.</div>`;
      else h += `<div class="card list">` + ss.map((s) => {
        const n = DB.all('set').filter((x) => x.sessionId === s.id && L.isWorking(x)).length;
        return `<div class="li" data-act="open-session" data-v="${esc(s.id)}"><div style="flex:1"><b>${esc(s.workoutName)}</b><div class="small muted">${fmtDateY(s.startedAt)} · ${n} sets${s.snack ? '' : ' · ' + Math.round((s.endedAt - s.startedAt) / 60000) + ' min'}${s.mode !== 'normal' ? ' · ' + esc(s.mode) : ''}</div></div><span class="muted">›</span></div>`;
      }).join('') + `</div>`;
    } else if (tab === 'exercises') {
      const counts = new Map();
      for (const s of DB.all('set')) {
        if (!L.isWorking(s)) continue;
        const sess = DB.get(s.sessionId);
        if (!sess || sess.deleted || !sess.endedAt) continue;
        const c = counts.get(s.ex) || { sessions: new Set(), last: 0 };
        c.sessions.add(s.sessionId); c.last = Math.max(c.last, sess.startedAt);
        counts.set(s.ex, c);
      }
      const list = Array.from(counts.entries()).sort((a, b) => b[1].last - a[1].last);
      if (!list.length) h += `<div class="card muted">No exercises logged yet.</div>`;
      else h += `<div class="card list">` + list.map(([id, c]) => `<div class="li" data-act="open-ex" data-v="${esc(id)}"><div style="flex:1"><b>${esc(L.exInfo(id).name)}</b><div class="small muted">${c.sessions.size} session${c.sessions.size > 1 ? 's' : ''} · last ${fmtDate(c.last)}</div></div><span class="muted">›</span></div>`).join('') + `</div>`;
    } else {
      const cs = DB.all('cardio').sort((a, b) => b.date - a.date);
      h += `<button class="block" data-act="cardio-new">+ Add cardio</button>`;
      if (!cs.length) h += `<div class="card muted">No cardio logged yet.</div>`;
      else h += `<div class="card list">` + cs.map((c) => `<div class="li" data-act="edit-cardio" data-v="${esc(c.id)}"><div style="flex:1"><b>${esc(L.CARDIO_NAMES[c.kind] || c.kind)}</b>${esc((c.km ? ' · ' + c.km + ' km' : '') + (c.min ? ' · ' + c.min + ' min' : ''))}<div class="small muted">${fmtDateY(c.date)}${c.note ? ' · ' + esc(c.note) : ''}</div></div><span class="muted">›</span></div>`).join('') + `</div>`;
    }
    h += `</div>`;
    return h;
  }

  function viewSession(id) {
    const s = DB.get(id);
    if (!s || s.deleted) return viewHistory();
    const sets = L.setsOfSession(id);
    let h = `<div class="wrap"><button class="small ghost" data-act="nav" data-v="history">‹ History</button>
      <h1>${esc(s.workoutName)}</h1><div class="muted">${fmtDateY(s.startedAt)} ${fmtTime(s.startedAt)} · ${s.endedAt ? Math.round((s.endedAt - s.startedAt) / 60000) + ' min' : 'not finished'}${s.mode !== 'normal' ? ' · ' + esc(s.mode) : ''}</div>`;
    if (s.note) h += `<div class="card small">${esc(s.note)}</div>`;
    h += `<div class="card"><table class="t"><tr><th>Exercise</th><th>Set</th><th>kg</th><th>Reps</th></tr>` +
      sets.map((x) => `<tr data-act="edit-set" data-v="${esc(x.id)}"><td>${esc(L.exInfo(x.ex).name)}</td><td>${esc(x.kind === 'normal' ? x.n : x.kind === 'warmup' ? 'WU' : 'drop')}</td><td>${esc(L.fmtKg(x.kg))}</td><td>${esc(x.reps)}${L.exInfo(x.ex).mode === 'time' ? ' s' : ''}</td></tr>`).join('') +
      `</table><div class="small muted" style="margin-top:6px">Tap a set to correct it.</div></div>`;
    const mc = {};
    sets.filter(L.isWorking).forEach((x) => Object.entries(L.exInfo(x.ex).muscles || {}).forEach(([m, w]) => { mc[m] = (mc[m] || 0) + w; }));
    const mb = muscleBars(mc, 'Working sets in this workout (direct 1, indirect 0.5).');
    if (mb) h += `<details class="card"><summary><b>Sets per muscle</b></summary>${mb}</details>`;
    if (s.exNotes && Object.keys(s.exNotes).length) h += `<div class="card small">` + Object.entries(s.exNotes).map(([k, v]) => `<div><b>${esc(L.exInfo(k).name)}:</b> ${esc(v)}</div>`).join('') + `</div>`;
    if (s.snack) h += `<div class="small muted" style="margin-bottom:8px">Exercise snacks count toward the weekly sets per muscle, not toward workout targets.</div>`;
    h += `<div class="row">${s.snack ? '' : `<button data-act="open-summary" data-v="${esc(id)}">Feedback</button>`}<span class="spacer"></span><button class="danger small" data-act="del-session" data-v="${esc(id)}">Delete${s.snack ? '' : ' workout'}</button></div></div>`;
    return h;
  }

  function viewExercise(exId) {
    const ex = L.exInfo(exId);
    const hist = L.historyOf(exId).filter((x) => x.session.endedAt).reverse(); // oldest first
    let h = `<div class="wrap"><button class="small ghost" data-act="nav" data-v="history">‹ History</button>
      <div class="row"><h1 style="flex:1">${esc(ex.name)}</h1><a class="btn demo" href="${esc(ex.demo)}" target="_blank" rel="noopener">▶ Demo</a></div>`;
    if (hist.length >= 2) h += `<div class="card">${chart(hist, ex)}</div>`;
    let best = null;
    hist.forEach((x) => x.sets.forEach((s) => { const sc = score(s, ex); if (!best || sc > best.sc) best = { sc, s, d: x.date }; }));
    if (best) h += `<div class="card small">Best set: <b>${esc(L.fmtSet(best.s, ex))}</b> on ${fmtDateY(best.d)}</div>`;
    // exercise snacks: listed too (not in the chart or the targets)
    const snacks = DB.all('session').filter((x) => x.snack && !x.deleted).map((x) => ({ session: x, date: x.startedAt, sets: DB.all('set').filter((st) => st.sessionId === x.id && st.ex === exId && L.isWorking(st)) })).filter((x) => x.sets.length);
    const rows = hist.concat(snacks).sort((p, q) => q.date - p.date);
    h += `<div class="card"><table class="t"><tr><th>Date</th><th>Sets (kg×reps)</th></tr>` +
      rows.map((x) => `<tr><td>${fmtDate(x.date)}${x.session.snack ? '<br><span class="small muted">snack</span>' : x.session.mode !== 'normal' ? '<br><span class="small muted">' + esc(x.session.mode) + '</span>' : ''}</td><td>${esc(x.sets.map((s) => L.fmtSet(s, ex)).join(', '))}</td></tr>`).join('') + `</table></div></div>`;
    return h;
  }

  // Estimated 1-rep max (Epley) for loaded lifts; total reps for pure bodyweight / timed work.
  function score(s, ex) {
    const kg = Number(s.kg) || 0, reps = Number(s.reps) || 0;
    if (ex.mode === 'time') return reps;
    if (ex.load === 'bw') return reps * 1000 + kg; // bodyweight: reps first, added kg breaks ties
    return kg * (1 + reps / 30);
  }

  function chart(hist, ex) {
    // Bodyweight exercises always chart total reps (one unit throughout; added kg is shown in the table).
    const bwOnly = ex.mode === 'time' || ex.load === 'bw';
    const pts = hist.map((x) => ({ d: x.date, v: bwOnly ? x.sets.reduce((a, s) => a + (Number(s.reps) || 0), 0) : Math.max(...x.sets.map((s) => score(s, ex))) }));
    const W = 340, H = 160, P = 30;
    const vs = pts.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs);
    const span = hi - lo || 1;
    const x = (i) => P + (i * (W - P - 10)) / Math.max(1, pts.length - 1);
    const y = (v) => H - 20 - ((v - lo) / span) * (H - 40);
    const line = pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
    const label = bwOnly ? (ex.mode === 'time' ? 'Total seconds per session' : 'Total reps per session (added kg: see table)') : 'Best set, estimated 1-rep max (kg)';
    return `<div class="small muted">${label}</div><svg class="chart" viewBox="0 0 ${W} ${H}">
      <line x1="${P}" y1="${H - 20}" x2="${W - 10}" y2="${H - 20}" stroke="#2b303b"/>
      <text x="0" y="${y(hi) + 4}" fill="#9aa3b2" font-size="11">${Math.round(hi)}</text>
      <text x="0" y="${y(lo) + 4}" fill="#9aa3b2" font-size="11">${Math.round(lo)}</text>
      <polyline points="${line}" fill="none" stroke="#4fb3ff" stroke-width="2.5"/>
      ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="3.5" fill="#4fb3ff"/>`).join('')}
      <text x="${P}" y="${H - 4}" fill="#9aa3b2" font-size="11">${fmtDate(pts[0].d)}</text>
      <text x="${W - 10}" y="${H - 4}" fill="#9aa3b2" font-size="11" text-anchor="end">${fmtDate(pts[pts.length - 1].d)}</text>
    </svg>`;
  }

  // ---------------------------------------------------------------- SETTINGS
  function viewSettings() {
    const c = window.Sync.cfg() || {};
    const st = S.settings;
    const sw = (k, label, sub) => `<label class="switch"><span>${label}${sub ? `<div class="small muted">${sub}</div>` : ''}</span><input type="checkbox" data-f="setting" data-k="${k}" ${st[k] ? 'checked' : ''}></label>`;
    const lb = DB.kvGet('lastBackup', 0), ls = DB.kvGet('lastSync', 0);
    return `<div class="wrap"><h1>Settings</h1>
      <h2>Training plan</h2>
      <div class="card"><b>${esc(S.plan.name)}</b>${S.plan.starter ? ' <span class="pill warn">starter</span>' : ''}
        <div class="small muted">${S.plan.workouts.length} workouts · ${new Set(S.plan.workouts.flatMap((w) => w.items.map((x) => x.ex))).size} different exercises (${S.plan.workouts.reduce((a, w) => a + w.items.length, 0)} entries) · last change ${S.plan.updatedAt > 1 ? fmtDateY(S.plan.updatedAt) : 'never'}</div>
        <div class="row wrapitems" style="margin-top:10px">
          <button data-act="plan-edit">Edit plan</button>
          <button data-act="plan-import">Import plan file</button>
          <button data-act="plan-export">Export plan file</button>
          <button class="ghost small" data-act="plan-reset">Reset to starter</button>
        </div></div>

      <h2>During the workout</h2>
      <div class="card tight">
        ${sw('autoTimer', 'Start rest timer when a set is ticked')}
        ${sw('restEachExercise', 'Supersets: rest after every exercise', 'Off: one set of each exercise, then the rest timer (after the round).')}
        ${sw('timerSound', 'Beep when rest is over', 'Only while the screen is on (iPhone limit).')}
        <div class="row" style="padding:8px 0"><span style="flex:1">Beeps at the end of rest</span><div class="seg" style="width:auto">${[3, 5, 10].map((n) => `<button class="${Number(st.beepCount || 10) === n ? 'on' : ''}" data-act="beeps" data-v="${n}">${n}</button>`).join('')}</div></div>
        ${sw('wakeLock', 'Keep screen awake during a workout', 'Needs iOS 18.4 or newer for home-screen apps.')}
        ${sw('perExerciseFeedback', 'Feedback after each exercise', 'Off: feedback only at the end of the workout.')}
        ${sw('askRir', 'Ask reps in reserve (RIR)', 'Optional 0–4 buttons after each set.')}
      </div>

      <h2>Backup and export</h2>
      <div class="card">
        <div class="small muted">Last backup file: ${lb ? fmtDateY(lb) + ' ' + fmtTime(lb) : 'never'} · Last sync: ${ls ? fmtDateY(ls) + ' ' + fmtTime(ls) : 'never'}</div>
        <div class="row wrapitems" style="margin-top:10px">
          <button class="primary" data-act="backup">Save backup (JSON)</button>
          <button data-act="csv">Export CSV</button>
          <button data-act="claude">Copy for Claude (4 weeks)</button>
          <button data-act="claude-all">Copy for Claude (all)</button>
          <button data-act="import">Import backup</button>
        </div>
        <div class="small muted" style="margin-top:8px">Import merges: sets already here are kept, new ones are added, nothing is duplicated.</div>
      </div>

      <h2>Automatic sync (GitHub, optional)</h2>
      <div class="card">
        <div class="small muted">Keeps phone and PC in step through one file in a <b>private</b> GitHub repository. The token stays on this device only. Setup steps: README → "Sync setup".</div>
        <div class="grid2"><label class="field"><span>GitHub user</span><input data-f="sync" data-k="owner" value="${esc(c.owner || '')}" autocapitalize="off" autocomplete="off"></label>
        <label class="field"><span>Private repo</span><input data-f="sync" data-k="repo" value="${esc(c.repo || 'edzes-data')}" autocapitalize="off" autocomplete="off"></label></div>
        <label class="field"><span>Token (fine-grained, Contents read & write on that repo only)</span><input data-f="sync" data-k="token" type="password" value="${esc(c.token || '')}" autocapitalize="off" autocomplete="off" placeholder="github_pat_…"></label>
        <details><summary class="small muted">Advanced</summary>
          <div class="grid2"><label class="field"><span>Branch</span><input data-f="sync" data-k="branch" value="${esc(c.branch || 'main')}"></label>
          <label class="field"><span>File</span><input data-f="sync" data-k="path" value="${esc(c.path || 'edzes-data.json')}"></label></div>
          <label class="field"><span>API address (only https://api.github.com is accepted)</span><input data-f="sync" data-k="api" value="${esc(c.api || 'https://api.github.com')}"></label>
        </details>
        <div class="row" style="margin-top:8px"><button class="primary" data-act="sync-now">Sync now</button><button class="ghost small" data-act="sync-off">Turn off</button></div>
        <div class="small muted" id="syncline" style="margin-top:6px">${esc(S.syncMsg)}</div>
        ${conflictsHtml()}
      </div>

      <h2>This device</h2>
      <div class="card">
        <div class="small muted">Version ${APP_VERSION}. Data is stored in this browser only (plus your backups/sync).</div>
        <div class="row wrapitems" style="margin-top:10px"><button data-act="check-update">Check for update</button><button class="danger" data-act="wipe">Delete all data on this device</button></div>
      </div>
    </div>`;
  }

  // Same record edited on two devices before they synced: the app keeps one version everywhere
  // (the later edit) and lists the other here so nothing disappears silently.
  function conflictsHtml() {
    const log = DB.kvGet('conflictLog', []);
    if (!log.length) return '';
    const desc = (r) => r.type === 'set' ? `${L.exInfo(r.ex).name} ${L.fmtSet(r, L.exInfo(r.ex))}${r.deleted ? ' (deleted)' : ''}` : r.type === 'cardio' ? `${L.CARDIO_NAMES[r.kind] || r.kind} ${r.km || ''} km${r.deleted ? ' (deleted)' : ''}` : `${r.workoutName || 'Workout'}${r.deleted ? ' (deleted)' : ''}`;
    return `<details style="margin-top:8px"><summary class="small">${log.length} sync conflict${log.length > 1 ? 's' : ''} (same item edited on two devices)</summary>
      ${log.slice().reverse().slice(0, 20).map((c) => `<div class="small muted" style="margin:6px 0">${fmtDateY(c.at)}: kept <b>${esc(desc(c.kept))}</b>, replaced ${esc(desc(c.replaced))}</div>`).join('')}
      <button class="small ghost" data-act="conflicts-clear">Clear list</button></details>`;
  }

  // ---------------------------------------------------------------- PLAN EDITOR
  function exOptions(selected) {
    const groups = {};
    for (const e of window.EXERCISES) {
      if (e.hidden && e.id !== selected) continue;
      const primary = Object.entries(e.muscles || {}).find(([, w]) => w === 1);
      const g = primary ? window.MUSCLES[primary[0]] : 'Other';
      (groups[g] = groups[g] || []).push(e);
    }
    return Object.entries(groups).map(([g, list]) => `<optgroup label="${esc(g)}">` + list.map((e) => `<option value="${esc(e.id)}" ${e.id === selected ? 'selected' : ''}>${esc(e.name)}${e.place === 'gym' ? ' (gym)' : e.place === 'home' ? ' (home)' : ''}</option>`).join('') + `</optgroup>`).join('');
  }

  function viewPlanEditor() {
    const d = S.draft;
    let h = `<div class="wrap"><div class="row"><button class="small ghost" data-act="plan-cancel">‹ Cancel</button><span class="spacer"></span><button class="primary" data-act="plan-save">Save plan</button></div>
      <label class="field"><span>Plan name</span><input data-f="pl" data-k="name" value="${esc(d.name)}"></label>
      <div class="grid3">
        <label class="field"><span>Step (kg)</span><input inputmode="decimal" data-f="pls" data-k="loadStepKg" value="${esc(d.settings.loadStepKg)}"></label>
        <label class="field"><span>Small step (kg)</span><input inputmode="decimal" data-f="pls" data-k="smallLoadStepKg" value="${esc(d.settings.smallLoadStepKg || '')}"></label>
        <label class="field"><span>…below (kg)</span><input inputmode="decimal" data-f="pls" data-k="smallStepBelowKg" value="${esc(d.settings.smallStepBelowKg || '')}"></label>
        <label class="field"><span>Deload every (weeks)</span><input inputmode="numeric" data-f="pls" data-k="deloadEveryWeeks" value="${esc(d.settings.deloadEveryWeeks)}"></label>
        <label class="field"><span>Sets/muscle/week</span><input inputmode="numeric" data-f="pls" data-k="weeklySetTarget" value="${esc(d.settings.weeklySetTarget)}"></label>
      </div>
      <label class="field"><span>Warm-up</span><input data-f="pl" data-k="warmup" value="${esc(d.warmup || '')}"></label>
      <div class="card"><b>Turns (rotation setups)</b>
        <div class="small muted" style="margin:4px 0 8px">Pick one on the home screen. Order = workout codes, e.g. <b>A B C D</b>. Workouts not in the chosen turn show as extra workouts. Codes: ${d.workouts.map((w) => esc(w.id)).join(', ')}.</div>
        ${(d.rotations || []).map((r, ri) => `<div class="row rotrow"><input data-f="rotn" data-r="${ri}" value="${esc(r.name)}" aria-label="Turn name"><input data-f="roto" data-r="${ri}" value="${esc(r.order.join(' '))}" aria-label="Workout order"><label class="small"><input type="radio" name="rotdef" data-f="rotd" data-r="${ri}" ${d.defaultRotation === r.name || (!d.rotations.some((x) => x.name === d.defaultRotation) && ri === 0) ? 'checked' : ''}> default</label><button class="small danger" data-act="rot-del" data-r="${ri}" aria-label="Delete turn">✕</button></div>`).join('')}
        <button class="small" data-act="rot-add">+ Turn</button>
        ${(d.rotations || []).length ? '' : '<div class="small muted" style="margin-top:6px">No turns: every workout with "In the turn" switched on is used, in plan order.</div>'}
      </div>
      <div class="small muted">Same superset letter on neighbouring exercises = superset (2), tri-set (3) or giant set (4). In a superset the rest timer runs after the round, with the last exercise's rest. kg = the weight last used (the app updates it after each workout; empty = choose it the first time).</div>`;
    d.workouts.forEach((w, wi) => {
      h += `<div class="card"><div class="row"><input data-f="w" data-w="${wi}" data-k="name" value="${esc(w.name)}" style="font-weight:700"><button class="small danger" data-act="w-del" data-w="${wi}">Delete</button></div>
        <div class="small muted">Code: <b>${esc(w.id)}</b></div>
        ${(d.rotations || []).length ? '' : `<label class="switch"><span class="small">In the turn<div class="small muted">Off = extra workout you pick yourself (like X or ATG)</div></span><input type="checkbox" data-f="wrot" data-w="${wi}" ${w.rotation !== false ? 'checked' : ''}></label>`}`;
      w.items.forEach((it, ii) => {
        h += `<div class="edititem">
          <div class="row"><select data-f="it" data-w="${wi}" data-i="${ii}" data-k="ex">${exOptions(it.ex)}</select></div>
          <div class="grid3" style="margin-top:6px">
            <label class="field"><span>Sets</span><input inputmode="numeric" data-f="it" data-w="${wi}" data-i="${ii}" data-k="sets" value="${esc(it.sets)}"></label>
            <label class="field"><span>Reps min</span><input inputmode="numeric" data-f="it" data-w="${wi}" data-i="${ii}" data-k="rmin" value="${esc(it.reps[0])}"></label>
            <label class="field"><span>Reps max</span><input inputmode="numeric" data-f="it" data-w="${wi}" data-i="${ii}" data-k="rmax" value="${esc(it.reps[1])}"></label>
            <label class="field"><span>Rest (s)</span><input inputmode="numeric" data-f="it" data-w="${wi}" data-i="${ii}" data-k="rest" value="${esc(it.rest)}"></label>
            <label class="field"><span>Superset</span><select data-f="it" data-w="${wi}" data-i="${ii}" data-k="group"><option value="">none</option>${'abcdefgh'.split('').map((g) => `<option value="${g}" ${it.group === g ? 'selected' : ''}>${g.toUpperCase()}</option>`).join('')}</select></label>
            <label class="field"><span>Start kg${(() => { const k = it.progression !== false ? L.currentKg(it.ex) : null; return k != null ? ` · <b>now ${esc(L.fmtKg(k))}</b>` : ''; })()}</span><input inputmode="decimal" data-f="it" data-w="${wi}" data-i="${ii}" data-k="startKg" value="${esc(it.startKg == null ? '' : it.startKg)}"></label>
            <label class="field"><span>kg step</span><input inputmode="decimal" data-f="it" data-w="${wi}" data-i="${ii}" data-k="step" value="${esc(it.step == null ? '' : it.step)}" placeholder="${esc(d.settings.loadStepKg)}"></label>
          </div>
          <label class="field"><span>Alternative (⇄ in the workout, e.g. when the machine is busy)</span><select data-f="it" data-w="${wi}" data-i="${ii}" data-k="alt"><option value="">none</option>${exOptions(it.alt || '')}</select></label>
          <label class="switch"><span class="small">Auto progression (double progression)</span><input type="checkbox" data-f="it" data-w="${wi}" data-i="${ii}" data-k="progression" ${it.progression !== false ? 'checked' : ''}></label>
          <label class="field"><span>Note</span><input data-f="it" data-w="${wi}" data-i="${ii}" data-k="note" value="${esc(it.note || '')}"></label>
          <div class="row"><button class="small" data-act="it-up" data-w="${wi}" data-i="${ii}">↑</button><button class="small" data-act="it-down" data-w="${wi}" data-i="${ii}">↓</button><span class="spacer"></span><button class="small danger" data-act="it-del" data-w="${wi}" data-i="${ii}">Remove</button></div>
        </div>`;
      });
      h += `<button class="block" data-act="it-add" data-w="${wi}">+ Add exercise</button></div>`;
    });
    h += `<button class="block" data-act="w-add">+ Add workout</button>
      <div class="row" style="margin:14px 0"><button class="ghost" data-act="plan-cancel">Cancel</button><span class="spacer"></span><button class="primary" data-act="plan-save">Save plan</button></div></div>`;
    return h;
  }

  // Checks a plan (from a file, sync or the editor) and rebuilds it from known fields only.
  function validatePlan(p) {
    if (!p || p.format !== 'edzes-plan' || !Array.isArray(p.workouts)) throw new Error('Not an Edzés plan file (format "edzes-plan").');
    const ID = /^[a-z0-9-]{1,60}$/;
    const txt = (v, max = 300) => (v == null ? '' : String(v).slice(0, max));
    const n = (v, d, lo, hi) => { const x = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(x) && x >= lo && x <= hi ? x : d; };
    const customs = [];
    for (const c of Array.isArray(p.customExercises) ? p.customExercises : []) {
      if (!c || !ID.test(String(c.id || '')) || BUILTIN_IDS.has(c.id)) continue;
      const muscles = {};
      for (const [m, w] of Object.entries(c.muscles || {})) if (window.MUSCLES[m] && (w === 1 || w === 0.5)) muscles[m] = w;
      const name = txt(c.name, 80) || c.id;
      customs.push({
        id: c.id, name, muscles,
        load: ['db', 'bw', 'machine', 'cable', 'band', 'bb'].includes(c.load) ? c.load : 'db',
        perSide: !!c.perSide, mode: c.mode === 'time' ? 'time' : undefined,
        place: ['home', 'gym', 'both'].includes(c.place) ? c.place : 'both',
        harder: Array.isArray(c.harder) ? c.harder.filter((h) => ID.test(String(h))) : [],
        tip: c.tip ? txt(c.tip, 500) : undefined,
        swap: c.swap ? txt(c.swap, 40) : undefined,
        demo: /^https?:\/\//i.test(String(c.demo || '')) ? String(c.demo).slice(0, 400) : 'https://www.youtube.com/results?search_query=' + encodeURIComponent(name + ' exercise form')
      });
    }
    const known = (id) => window.EXERCISE_BY_ID[id] || customs.some((c) => c.id === id);
    const st = p.settings || {};
    const out = {
      format: 'edzes-plan', version: 1,
      id: txt(p.id, 80) || 'plan-' + Date.now().toString(36),
      name: txt(p.name, 80) || 'My plan',
      starter: !!p.starter,
      updatedAt: n(p.updatedAt, 0, 0, 1e15),
      warmup: txt(p.warmup, 500),
      settings: {
        loadStepKg: n(st.loadStepKg, 2.5, 0.25, 20),
        smallLoadStepKg: st.smallLoadStepKg ? n(st.smallLoadStepKg, 1, 0.25, 20) : undefined,
        smallStepBelowKg: st.smallStepBelowKg ? n(st.smallStepBelowKg, 15, 0, 500) : undefined,
        deloadEveryWeeks: Math.round(n(st.deloadEveryWeeks, 6, 2, 20)),
        rirTarget: txt(st.rirTarget, 20) || '0–2',
        weeklySetTarget: Math.round(n(st.weeklySetTarget, 10, 1, 40)),
        muscleTargets: (() => {
          if (!st.muscleTargets || typeof st.muscleTargets !== 'object') return undefined;
          const o = {};
          for (const [m, v] of Object.entries(st.muscleTargets)) if (window.MUSCLES[m] && Number(v) > 0 && Number(v) <= 40) o[m] = Number(v);
          return Object.keys(o).length ? o : undefined;
        })()
      },
      customExercises: customs,
      workouts: []
    };
    if (!p.workouts.length) throw new Error('The plan has no workouts.');
    p.workouts.forEach((w, wi) => {
      if (!w || !Array.isArray(w.items)) throw new Error(`Workout ${wi + 1} has no exercises.`);
      const name = txt(w.name, 80) || 'Workout ' + (wi + 1);
      out.workouts.push({
        id: /^[A-Za-z0-9_-]{1,40}$/.test(String(w.id || '')) ? w.id : 'w' + (wi + 1), name,
        rotation: w.rotation === false ? false : undefined,
        items: w.items.map((it) => {
          if (!it || !known(it.ex)) throw new Error(`Unknown exercise id "${txt(it && it.ex, 60)}" in "${name}". Add it under customExercises.`);
          const rmin = Math.round(n(Array.isArray(it.reps) ? it.reps[0] : null, 8, 1, 300));
          const rmax = Math.max(rmin, Math.round(n(Array.isArray(it.reps) ? it.reps[1] : null, Math.max(rmin, 12), 1, 300)));
          const item = {
            ex: it.ex, group: /^[a-h]$/.test(String(it.group || '')) ? it.group : null,
            sets: Math.round(n(it.sets, 3, 1, 10)), reps: [rmin, rmax], rest: Math.round(n(it.rest, 90, 0, 600)),
            progression: it.progression !== false, note: txt(it.note, 300)
          };
          if (it.source) item.source = txt(it.source, 300);
          if (it.startKg !== '' && it.startKg != null && Number.isFinite(Number(String(it.startKg).replace(',', '.')))) item.startKg = n(it.startKg, 0, 0, 500);
          if (it.step !== '' && it.step != null && Number.isFinite(Number(String(it.step).replace(',', '.')))) item.step = n(it.step, undefined, 0.25, 20);
          if (item.step === undefined) delete item.step;
          if (it.alt && it.alt !== it.ex && known(it.alt)) item.alt = it.alt;
          return item;
        })
      });
    });
    // Turns: known workout codes only, no repeats inside a turn, unique names.
    if (Array.isArray(p.rotations)) {
      const wids = new Set(out.workouts.map((w) => w.id));
      const names = new Set();
      const rs = [];
      for (const r of p.rotations.slice(0, 12)) {
        if (!r || !Array.isArray(r.order)) continue;
        const order = [...new Set(r.order.map(String))].filter((id) => wids.has(id)).slice(0, 12);
        if (!order.length) continue;
        let name = txt(r.name, 30) || order.length + ' days';
        while (names.has(name)) name += '*';
        names.add(name);
        rs.push({ name, order });
      }
      if (rs.length) {
        out.rotations = rs;
        out.defaultRotation = names.has(String(p.defaultRotation)) ? String(p.defaultRotation) : rs[0].name;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- CARDIO SHEET
  function cardioSheet(rec) {
    const c = rec || { kind: 'easy', km: '', min: '', note: '', date: Date.now() };
    const d = new Date(c.date);
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    openSheet(`<h2 style="margin-top:0">${rec ? 'Edit' : 'Add'} cardio</h2>
      <div class="seg" id="ck">${Object.entries(L.CARDIO_NAMES).map(([k, n]) => `<button class="${c.kind === k ? 'on' : ''}" data-act="ck" data-v="${k}">${esc(n.replace('Norwegian ', ''))}</button>`).join('')}</div>
      <div class="grid3" style="margin-top:10px">
        <label class="field"><span>km</span><input id="c-km" inputmode="decimal" value="${esc(c.km)}"></label>
        <label class="field"><span>minutes</span><input id="c-min" inputmode="numeric" value="${esc(c.min)}"></label>
        <label class="field"><span>date</span><input id="c-date" type="date" value="${local}"></label>
      </div>
      <label class="field"><span>Note (optional)</span><input id="c-note" value="${esc(c.note || '')}"></label>
      <div class="row" style="margin-top:10px">${rec ? `<button class="danger small" data-act="cardio-del" data-v="${esc(rec.id)}">Delete</button>` : ''}<span class="spacer"></span><button data-act="sheet-close">Cancel</button><button class="primary" data-act="cardio-save" data-v="${rec ? esc(rec.id) : ''}">Save</button></div>`);
    S.cardioKind = c.kind;
  }

  function setSheet(id) {
    const s = DB.get(id);
    const ex = L.exInfo(s.ex);
    const same = DB.all('set').filter((x) => x.sessionId === s.sessionId && x.ex === s.ex).length;
    openSheet(`<h2 style="margin-top:0">${esc(ex.name)}</h2>
      <div class="grid3"><label class="field"><span>kg</span><input id="s-kg" inputmode="decimal" value="${esc(s.kg)}"></label>
      <label class="field"><span>${ex.mode === 'time' ? 'seconds' : 'reps'}</span><input id="s-reps" inputmode="numeric" value="${esc(s.reps)}"></label>
      <label class="field"><span>type</span><select id="s-kind">${['normal', 'warmup', 'drop'].map((k) => `<option ${s.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
      <label class="field"><span>Exercise (logged under the wrong one? change it)</span><select id="s-ex">${exOptions(s.ex)}</select></label>
      ${same > 1 ? `<label class="switch"><span>All ${same} sets of ${esc(ex.name)} in this workout</span><input type="checkbox" id="s-ex-all" checked></label>` : ''}
      <div class="row" style="margin-top:10px"><button class="danger small" data-act="set-del" data-v="${esc(id)}">Delete set</button><span class="spacer"></span><button data-act="sheet-close">Cancel</button><button class="primary" data-act="set-save" data-v="${esc(id)}">Save</button></div>`);
  }

  // A set logged under the wrong exercise (e.g. Rotary calf logged as seated calf raise): move it, or
  // all sets of that exercise in the workout, to the right one. Moving them all also moves the
  // workout's settings and note for that exercise, so progression and feedback follow.
  async function changeSetExercise(s, from, to, all) {
    s.ex = to;
    const others = all ? DB.all('set').filter((x) => x.sessionId === s.sessionId && x.ex === from && x.id !== s.id) : [];
    if (others.length) await DB.putMany(others.map((x) => Object.assign(x, { ex: to })));
    const sess = DB.get(s.sessionId);
    if (sess && (all || !DB.all('set').some((x) => x.sessionId === s.sessionId && x.ex === from && x.id !== s.id))) {
      if (Array.isArray(sess.cfg)) sess.cfg.forEach((c) => { if (c.ex === from && !sess.cfg.some((d) => d.ex === to)) c.ex = to; });
      if (sess.exNotes && sess.exNotes[from] && !sess.exNotes[to]) { sess.exNotes[to] = sess.exNotes[from]; delete sess.exNotes[from]; }
      await DB.put(sess);
    }
  }

  // Exercise snack: one exercise logged on its own during the day (extra push-ups, pull-ups…).
  // All snacks of a day go into one "Exercise snacks" entry.
  function snackSheet(exId) {
    const ex = L.exInfo(exId);
    const last = lastByExercise().get(exId);
    const ls = last ? last.sets.slice().sort((x, y) => x.n - y.n) : [];
    const kg = ls.length ? ls[ls.length - 1].kg : (ex.load === 'bw' ? 0 : '');
    const reps = ls.length ? ls[ls.length - 1].reps : (planItemFor(exId).reps || [8])[0];
    openSheet(`<h2 style="margin-top:0">Snack: ${esc(ex.name)}</h2>
      <div class="grid3">
        <label class="field"><span>${ex.load === 'bw' ? '+kg (0 = bodyweight)' : ex.load === 'db' ? 'kg / hand' : 'kg'}</span><input id="sn-kg" inputmode="decimal" value="${esc(kg)}"></label>
        <label class="field"><span>${ex.mode === 'time' ? 'seconds' : 'reps'}${ex.perSide ? ' / side' : ''}</span><input id="sn-reps" inputmode="numeric" value="${esc(reps)}"></label>
        <label class="field"><span>sets</span><input id="sn-sets" inputmode="numeric" value="1"></label>
      </div>
      ${ls.length ? `<div class="small muted">Last: ${esc(ls.map((x) => L.fmtSet(x, ex)).join(', '))}</div>` : ''}
      <div class="small muted" style="margin-top:4px">Counts toward this week's sets per muscle. Your workout targets don't change.</div>
      <div class="row" style="margin-top:10px"><span class="spacer"></span><button data-act="sheet-close">Cancel</button><button class="primary" data-act="snack-save" data-v="${esc(exId)}">Save</button></div>`);
  }

  async function saveSnack(exId) {
    const kg = Number(String($('#sn-kg').value).replace(',', '.')) || 0;
    const reps = Math.round(Number($('#sn-reps').value) || 0);
    const n = Math.max(1, Math.min(20, Math.round(Number($('#sn-sets').value) || 1)));
    if (reps <= 0) { toast('Enter the ' + (L.exInfo(exId).mode === 'time' ? 'seconds' : 'reps')); return; }
    const today = new Date().toDateString();
    let sess = DB.all('session').find((x) => x.snack && !x.deleted && new Date(x.startedAt).toDateString() === today);
    const now = Date.now();
    // One id per local date: snacks logged offline on phone and PC the same day end up in one entry after sync.
    const d = new Date(now), dayId = `snack-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!sess) sess = await DB.put({ id: dayId, type: 'session', workoutId: SNACK_ID, workoutName: 'Exercise snacks', planId: S.plan.id, mode: 'normal', snack: true, startedAt: now, endedAt: now, note: '' });
    const mine = DB.all('set').filter((x) => x.sessionId === sess.id);
    const exOrder = [...new Set(mine.sort((x, y) => x.order - y.order).map((x) => x.ex))];
    const order = exOrder.includes(exId) ? exOrder.indexOf(exId) : exOrder.length;
    const n0 = mine.filter((x) => x.ex === exId).length;
    await DB.putMany(Array.from({ length: n }, (_, k) => ({ type: 'set', sessionId: sess.id, ex: exId, order, n: n0 + k + 1, kg, reps, kind: 'normal', rir: null, at: now + k })));
    sess.endedAt = now; await DB.put(sess);
    closeSheet(); autoSync();
    toast(`Snack saved: ${n} × ${L.fmtSet({ kg, reps }, L.exInfo(exId))}`);
    render();
  }

  function openSheet(inner) {
    closeSheet();
    const m = document.createElement('div');
    m.className = 'modal'; m.id = 'modal';
    m.innerHTML = `<div class="sheet">${inner}</div>`;
    m.addEventListener('click', (e) => { if (e.target === m) closeSheet(); });
    document.body.appendChild(m);
  }
  function closeSheet() { const m = $('#modal'); if (m) m.remove(); }

  // ---------------------------------------------------------------- EVENTS
  async function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act, v = b.dataset.v;
    const rowEl = b.closest('.setrow') || b.closest('[data-r]');
    try {
      switch (act) {
        case 'nav': if (v === 'history') S.histTab = S.histTab || 'workouts'; go(v); break;
        case 'mode': S.homeMode = v; render(); break;
        case 'rot': await saveSettings({ rotation: v }); render(); break;
        case 'rot-add': S.draft.rotations = S.draft.rotations || []; S.draft.rotations.push({ name: 'Turn ' + (S.draft.rotations.length + 1), order: S.draft.workouts.slice(0, 3).map((w) => w.id) }); render(); break;
        case 'rot-del': S.draft.rotations.splice(Number(b.dataset.r), 1); if (!S.draft.rotations.length) delete S.draft.rotations; render(); break;
        case 'start': unlockAudio(); await startWorkout(v); break;
        case 'reload': location.reload(); break;
        case 'kind': {
          const i = Number(rowEl.dataset.i), r = Number(rowEl.dataset.r), row = S.active.items[i].rows[r];
          openSheet(`<h2 style="margin-top:0">Set type</h2><div class="col">${[['normal', 'Normal (working set)'], ['warmup', 'Warm-up (not counted)'], ['drop', 'Drop set (not counted for progression)']].map(([k, n]) => `<button class="block ${row.kind === k ? 'primary' : ''}" data-act="kind-set" data-i="${i}" data-r="${r}" data-v="${k}">${n}</button>`).join('')}</div><div class="row" style="margin-top:10px"><span class="spacer"></span><button data-act="sheet-close">Cancel</button></div>`);
          break;
        }
        case 'kind-set': {
          closeSheet();
          await rowAction('kind', Number(b.dataset.i), Number(b.dataset.r), v);
          break;
        }
        case 'kg+': case 'kg-': case 'reps+': case 'reps-': case 'tick':
          if (rowEl) await rowAction(act, Number(rowEl.dataset.i), Number(rowEl.dataset.r));
          break;
        case 'rir': {
          const it = S.active.items[Number(rowEl.dataset.i)], row = it.rows[Number(rowEl.dataset.r)];
          row.rir = Number(v); await syncRowRecord(it, row); await saveActive(); rerenderCard(it.idx); break;
        }
        case 'addset': case 'adddrop': {
          const it = S.active.items[Number(b.closest('[data-i]').dataset.i)];
          const last = it.rows[it.rows.length - 1] || { kg: 0, reps: it.rmin };
          const dropKg = (Number(last.kg) || 0) * 0.75, step = L.stepDown(dropKg, it, S.plan);
          if (act === 'addset') it.rows.push({ n: 0, kg: last.kg, reps: last.reps, kind: 'normal', setId: null, rir: null });
          else it.rows.push({ n: 0, kg: Math.max(0, Math.round(Math.round(dropKg / step) * step * 100) / 100), reps: last.reps, kind: 'drop', setId: null, rir: null });
          renumber(it); await saveActive(); rerenderCard(it.idx); break;
        }
        case 'exnote': {
          const it = S.active.items[Number(b.closest('[data-i]').dataset.i)];
          openSheet(`<h2 style="margin-top:0">Note: ${esc(L.exInfo(it.ex).name)}</h2><label class="field"><span>e.g. knee 3/10, slow eccentrics, grip gave out</span><textarea id="n-text">${esc(it.exNote || '')}</textarea></label><div class="row" style="margin-top:10px"><span class="spacer"></span><button data-act="sheet-close">Cancel</button><button class="primary" data-act="exnote-save" data-i="${it.idx}">Save</button></div>`);
          const ta = $('#n-text'); if (ta) ta.focus();
          break;
        }
        case 'exnote-save': {
          const it = S.active.items[Number(b.dataset.i)];
          it.exNote = $('#n-text').value.trim().slice(0, 500); closeSheet(); await saveActive(); rerenderCard(it.idx); break;
        }
        case 'swap': {
          const it = S.active.items[Number(b.closest('[data-i]').dataset.i)];
          const base = it.origEx || it.ex;
          const nTicked = it.rows.filter((r) => r.setId).length;
          openSheet(`<h2 style="margin-top:0">Swap for today</h2><div class="col">${swapOptions(it).map((o) => `<button class="block ${o === it.ex ? 'primary' : ''}" data-act="swap-to" data-i="${it.idx}" data-v="${esc(o)}">${esc(L.exInfo(o).name)}${o === base ? ' (planned)' : o === it.alt ? ' (alternative)' : L.swapGroup(base).includes(o) || (it.alt && L.swapGroup(it.alt).includes(o)) ? ' (same group)' : ' (harder)'}</button>`).join('')}</div>
            <div class="small muted" style="margin-top:8px">Logged under the exercise you actually do, with its own history and next target.${nTicked ? ` The ${nTicked} ticked set${nTicked > 1 ? 's stay' : ' stays'} under ${esc(L.exInfo(it.ex).name)}; the rest move to the new one.` : ''}</div><div class="row" style="margin-top:10px"><span class="spacer"></span><button data-act="sheet-close">Cancel</button></div>`);
          break;
        }
        case 'swap-to': closeSheet(); await swapExercise(Number(b.dataset.i), v); break;
        case 'later': await laterExercise(Number(b.closest('[data-i]').dataset.i)); break;
        case 'order': orderSheet(Number(b.closest('[data-i]').dataset.i)); break;
        case 'mv': await moveInBlock(Number(b.dataset.i), v); break;
        case 'switch-w': {
          const ws = S.plan.workouts.filter((w) => w.id !== S.active.workoutId);
          openSheet(`<h2 style="margin-top:0">Switch workout</h2><div class="small muted" style="margin-bottom:8px">Your ticked sets are kept. Exercises that are also in the new workout continue where you are.</div><div class="col">${ws.map((w) => `<button class="block" data-act="switch-to" data-v="${esc(w.id)}">${esc(w.name)}</button>`).join('')}</div><div class="row" style="margin-top:10px"><span class="spacer"></span><button data-act="sheet-close">Cancel</button></div>`);
          break;
        }
        case 'switch-to': closeSheet(); await switchWorkout(v); break;
        case 'snack-new': exPicker(-1, true); break;
        case 'snack-pick': snackSheet(v); break;
        case 'snack-save': await saveSnack(v); break;
        case 'starter-use': {
          if (!confirm(`Use "${window.STARTER_PLAN.name}" as your plan? The current plan is replaced; history and weights stay.`)) break;
          await DB.kvSet('starterOffer', window.STARTER_PLAN.id); S.starterOffer = false;
          await savePlan(validatePlan(clone(window.STARTER_PLAN)));
          toast('New plan in use'); render(); break;
        }
        case 'starter-keep': await DB.kvSet('starterOffer', window.STARTER_PLAN.id); S.starterOffer = false; render(); break;
        case 'finish': await finishWorkout(); break;
        case 'discard': await discardWorkout(false); break;
        case 't-15': if (S.timer) { S.timer.endAt -= 15000; S.timer.beeped = false; S.timer.buzzed = false; updateTimerEl(); } break;
        case 't+15': if (S.timer) { S.timer.endAt += 15000; S.timer.beeped = false; S.timer.buzzed = false; const bx = $('.timer'); if (bx) bx.classList.remove('over'); updateTimerEl(); } break;
        case 't-stop': stopTimer(); break;
        case 'htab': S.histTab = v; render(); break;
        case 'open-session': go('session', v); break;
        case 'open-summary': go('summary', v); break;
        case 'open-ex': go('exercise', v); break;
        case 'del-session': {
          if (!confirm('Delete this workout and its sets? (It is removed on synced devices too.)')) break;
          const sets = DB.all('set').filter((s) => s.sessionId === v);
          sets.forEach((s) => { s.deleted = true; });
          if (sets.length) await DB.putMany(sets);
          await DB.remove(v); autoSync(); go('history'); break;
        }
        case 'edit-set': setSheet(v); break;
        case 'set-save': {
          const s = DB.get(v);
          s.kg = Number(String($('#s-kg').value).replace(',', '.')) || 0;
          s.reps = Number($('#s-reps').value) || 0;
          s.kind = $('#s-kind').value;
          const to = $('#s-ex').value, from = s.ex;
          if (to !== from && window.EXERCISE_BY_ID[to]) await changeSetExercise(s, from, to, !!($('#s-ex-all') && $('#s-ex-all').checked));
          await DB.put(s); closeSheet(); autoSync(); render(); break;
        }
        case 'set-del': await DB.remove(v); closeSheet(); autoSync(); render(); break;
        case 'cardio-new': cardioSheet(null); break;
        case 'edit-cardio': cardioSheet(DB.get(v)); break;
        case 'ck': S.cardioKind = v; document.querySelectorAll('#ck button').forEach((x) => x.classList.toggle('on', x.dataset.v === v)); break;
        case 'cardio-save': {
          const rec = v ? DB.get(v) : { type: 'cardio' };
          rec.kind = S.cardioKind || 'easy';
          const kmN = Number(String($('#c-km').value).replace(',', '.')), minN = Number(String($('#c-min').value).replace(',', '.'));
          rec.km = $('#c-km').value && Number.isFinite(kmN) && kmN >= 0 ? kmN : '';
          rec.min = $('#c-min').value && Number.isFinite(minN) && minN >= 0 ? minN : '';
          const dv = $('#c-date').value;
          const keepTime = rec.date ? new Date(rec.date) : new Date();
          if (dv) { const [y, mo, da] = dv.split('-').map(Number); rec.date = new Date(y, mo - 1, da, keepTime.getHours(), keepTime.getMinutes()).getTime(); } else rec.date = Date.now();
          rec.note = $('#c-note').value.trim();
          await DB.put(rec); closeSheet(); autoSync(); toast('Cardio saved'); render(); break;
        }
        case 'cardio-del': if (confirm('Delete this cardio entry?')) { await DB.remove(v); closeSheet(); autoSync(); render(); } break;
        case 'sheet-close': closeSheet(); break;
        case 'ex-add': exPicker(Number(b.closest('[data-i]').dataset.i)); break; // the end button carries data-i="-1" itself
        case 'pick-mode': S.pickMode = v; exPicker(Number(b.dataset.i)); break;
        case 'ex-pick': closeSheet(); await addExercise(Number(b.dataset.i), v, S.pickMode === 'super'); break;
        case 'ex-remove': await removeExercise(Number(b.closest('[data-i]').dataset.i)); break;
        case 'beeps': await saveSettings({ beepCount: Number(v) }); render(); break;
        case 'conflicts-clear': await DB.kvSet('conflictLog', []); render(); break;
        case 'backup': {
          const ok = await download(`edzes-backup-${stamp()}.json`, JSON.stringify(DB.snapshot(), null, 1), 'application/json');
          if (ok) { await DB.kvSet('lastBackup', Date.now()); toast('Backup saved'); if (S.view !== 'workout') render(); }
          break;
        }
        case 'csv': await download(`edzes-log-${stamp()}.csv`, L.toCSV(), 'text/csv'); break;
        case 'claude': case 'claude-all': {
          const ok = await copyText(L.claudeSummary(act === 'claude-all' ? 36500 : 28));
          toast(ok ? 'Copied — paste it into Claude' : 'Copy failed'); break;
        }
        case 'import': {
          const txt = await pickFile('.json,application/json');
          if (!txt) break;
          const r = await DB.importSnapshot(JSON.parse(txt));
          if (r.planChanged) { S.plan = DB.kvGet('plan'); registerCustomExercises(); if (S.plan && S.plan.id === window.STARTER_PLAN.id) S.starterOffer = false; }
          S.settings = Object.assign({}, DEFAULT_SETTINGS, DB.kvGet('settings', {}));
          toast(`Imported: ${r.added} new, ${r.updated} updated${r.planChanged ? ', plan updated' : ''}`, 3500);
          autoSync(); render(); break;
        }
        case 'plan-edit': S.draft = clone(S.plan); go('plan'); break;
        case 'plan-cancel': S.draft = null; go('settings'); break;
        case 'plan-save': {
          const p = validatePlan(clone(S.draft));
          p.starter = false;
          await savePlan(p); S.draft = null; toast('Plan saved'); go('settings'); break;
        }
        case 'plan-import': {
          const txt = await pickFile('.json,application/json');
          if (!txt) break;
          const p = validatePlan(JSON.parse(txt));
          if (!confirm(`Replace the current plan with "${p.name}" (${p.workouts.length} workouts)? Your logged history stays.`)) break;
          await savePlan(p); toast('Plan imported'); render(); break;
        }
        case 'plan-export': {
          const p = planWithCurrentKg(S.plan); delete p.updatedAt; // "Start kg" = the weight last used
          await download(`edzes-plan-${stamp()}.json`, JSON.stringify(p, null, 2), 'application/json'); break;
        }
        case 'plan-reset': if (confirm('Replace your plan with the plan from the Excel (starter)? History stays.')) { await savePlan(validatePlan(clone(window.STARTER_PLAN))); toast('Starter plan restored'); render(); } break;
        case 'w-add': {
          const used = new Set(S.draft.workouts.map((w) => w.id));
          const id = 'ABCDEFGHIJKLMNOPQRSTUVWYZ'.split('').find((c) => !used.has(c)) || 'w' + Date.now().toString(36);
          S.draft.workouts.push({ id, name: id + ' · New workout', items: [] }); render(); break;
        }
        case 'w-del': if (confirm('Delete this workout from the plan?')) { S.draft.workouts.splice(Number(b.dataset.w), 1); render(); } break;
        case 'it-add': S.draft.workouts[Number(b.dataset.w)].items.push({ ex: 'push-up', sets: 3, reps: [8, 12], rest: 90, progression: true, note: '' }); render(); break;
        case 'it-del': S.draft.workouts[Number(b.dataset.w)].items.splice(Number(b.dataset.i), 1); render(); break;
        case 'it-up': case 'it-down': {
          const items = S.draft.workouts[Number(b.dataset.w)].items, i = Number(b.dataset.i), j = act === 'it-up' ? i - 1 : i + 1;
          if (j >= 0 && j < items.length) { [items[i], items[j]] = [items[j], items[i]]; render(); }
          break;
        }
        case 'sync-now': {
          if (!window.Sync.isSetUp()) { toast('Fill in user, repo and token first'); break; }
          S.syncMsg = 'Syncing…'; updateSyncLine();
          try {
            const r = await window.Sync.syncNow();
            S.syncMsg = r.ok ? `Synced ${fmtTime(Date.now())}: ${r.added} new, ${r.updated} updated${r.uploaded ? ', uploaded' : ''}` : 'Skipped: ' + r.skipped;
            if (r.planChanged) { S.plan = DB.kvGet('plan'); registerCustomExercises(); if (S.plan && S.plan.id === window.STARTER_PLAN.id) S.starterOffer = false; }
            render();
          } catch (err) { S.syncMsg = err instanceof TypeError ? 'No connection to GitHub right now.' : 'Sync problem: ' + err.message; updateSyncLine(); }
          break;
        }
        case 'sync-off': if (confirm('Turn off sync on this device? (Removes the token from this device; data stays.)')) { await DB.kvSet('sync', null); S.syncMsg = ''; render(); } break;
        case 'check-update': {
          const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
          if (!reg) { toast('No offline worker (open via https)'); break; }
          toast('Checking…');
          try { await reg.update(); } catch (e2) { toast('No connection — try again later'); break; }
          // Safari can answer before the new version is downloaded: wait for it (up to 20 s).
          const nw = reg.installing;
          if (nw) await new Promise((res) => { const t = setTimeout(res, 20000); nw.addEventListener('statechange', () => { if (nw.state === 'installed' || nw.state === 'redundant') { clearTimeout(t); res(); } }); });
          if (reg.waiting) { toast('Update found — reloading'); S.updateRequested = true; reg.waiting.postMessage('skip'); }
          else toast(nw ? 'Update could not be installed — try again on Wi-Fi' : 'You have the latest version (' + APP_VERSION + ')');
          break;
        }
        case 'wipe': {
          if (!confirm('Delete ALL workouts, sets, cardio, plan and settings on THIS device?')) break;
          if (prompt('This cannot be undone here. Type DELETE to confirm.') !== 'DELETE') break;
          await DB.wipeAll(); location.reload(); break;
        }
      }
    } catch (err) {
      console.error(err);
      alert(err.message || String(err));
    }
  }

  async function onChange(e) {
    const el = e.target;
    const f = el.dataset && el.dataset.f;
    if (!f) return;
    try {
      if (f === 'kg' || f === 'reps') {
        const rowEl = el.closest('.setrow');
        const i = Number(rowEl.dataset.i), r = Number(rowEl.dataset.r);
        const it = S.active.items[i];
        const val = el.value === '' ? null : Number(String(el.value).replace(',', '.'));
        if (val != null && isNaN(val)) { rerenderCard(i); return; }
        if (f === 'kg') await setKg(it, r, val); else await setReps(it, r, val);
        await saveActive(); rerenderCard(i);
      } else if (f === 'setting') {
        await saveSettings({ [el.dataset.k]: el.checked });
      } else if (f === 'sync') {
        const c = Object.assign({}, window.Sync.cfg() || { branch: 'main', path: 'edzes-data.json', repo: 'edzes-data' });
        c[el.dataset.k] = el.value.trim();
        await DB.kvSet('sync', c);
      } else if (f === 'sessnote') {
        const s = DB.get(el.dataset.id);
        s.note = el.value; await DB.put(s); autoSync();
      } else if (f === 'pl') {
        S.draft[el.dataset.k] = el.value;
      } else if (f === 'pls') {
        S.draft.settings[el.dataset.k] = Number(String(el.value).replace(',', '.')) || S.draft.settings[el.dataset.k];
      } else if (f === 'rotn') {
        const r = S.draft.rotations[Number(el.dataset.r)];
        if (S.draft.defaultRotation === r.name) S.draft.defaultRotation = el.value.trim();
        r.name = el.value.trim();
      } else if (f === 'roto') {
        S.draft.rotations[Number(el.dataset.r)].order = el.value.split(/\s*(?:→|->|,|;|\s)\s*/).filter(Boolean);
      } else if (f === 'rotd') {
        if (el.checked) S.draft.defaultRotation = S.draft.rotations[Number(el.dataset.r)].name;
      } else if (f === 'wrot') {
        const w = S.draft.workouts[Number(el.dataset.w)];
        if (el.checked) delete w.rotation; else w.rotation = false;
      } else if (f === 'w') {
        S.draft.workouts[Number(el.dataset.w)][el.dataset.k] = el.value;
      } else if (f === 'it') {
        const it = S.draft.workouts[Number(el.dataset.w)].items[Number(el.dataset.i)];
        const k = el.dataset.k;
        if (k === 'rmin') it.reps[0] = Number(el.value) || it.reps[0];
        else if (k === 'rmax') it.reps[1] = Number(el.value) || it.reps[1];
        else if (k === 'sets' || k === 'rest') it[k] = Number(el.value) || it[k];
        else if (k === 'startKg') it.startKg = el.value === '' ? null : Number(String(el.value).replace(',', '.'));
        else if (k === 'step') { const x = Number(String(el.value).replace(',', '.')); if (el.value === '' || !(x > 0)) delete it.step; else it.step = x; }
        else if (k === 'progression') it.progression = el.checked;
        else if (k === 'group') it.group = el.value || null;
        else if (k === 'alt') { if (el.value) it.alt = el.value; else delete it.alt; }
        else it[k] = el.value;
      }
    } catch (err) { console.error(err); alert(err.message || String(err)); }
  }

  // ---------------------------------------------------------------- SERVICE WORKER
  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    // updateViaCache 'none': never use the browser's HTTP cache (GitHub Pages: 10 min) when looking for a new version
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      // iOS keeps a home-screen app alive for days: look for a new version whenever it comes to the front.
      const check = () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', check);
      setInterval(check, 30 * 60 * 1000);
      const onWaiting = () => { S.updateReady = true; if (S.view === 'home') render(); };
      if (reg.waiting && navigator.serviceWorker.controller) onWaiting();
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) onWaiting(); });
      });
    }).catch(() => {});
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && S.updateRequested) { reloading = true; location.reload(); } });
  }

  // "Update" button: activate the waiting worker, then reload.
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act="reload"]');
    if (!b) return;
    e.stopImmediatePropagation();
    S.updateRequested = true;
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg && reg.waiting) reg.waiting.postMessage('skip'); else location.reload();
  }, true);

  window.addEventListener('DOMContentLoaded', boot);
  window.__edzes = { S, render };
  window.validatePlan = validatePlan;
})();
