// Edzés — UI. Plain JavaScript, no build step. Screens: home, workout, summary,
// history, settings, plan editor. All data goes through DB (db.js).
(function () {
  const APP_VERSION = '1.0.0';
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = window.Logic;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fmtDate = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtDateY = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtTime = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  const DEFAULT_SETTINGS = { perExerciseFeedback: false, askRir: false, timerSound: true, wakeLock: true, autoTimer: true, updatedAt: 1 };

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
    if (!S.plan) {
      S.plan = clone(window.STARTER_PLAN);
      S.plan.updatedAt = 1;
      await DB.kvSet('plan', S.plan);
    }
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
      if (document.visibilityState === 'visible') { requestWakeLock(); autoSync(); if (S.timer) updateTimerEl(); }
    });
    window.addEventListener('online', autoSync);
    autoSync();
    registerSW();
  }

  function registerCustomExercises() {
    for (const ce of (S.plan && S.plan.customExercises) || []) {
      if (!ce || !ce.id) continue;
      const e = Object.assign({ muscles: {}, load: 'db', place: 'both' }, ce);
      if (!/^https?:\/\//i.test(String(e.demo || ''))) e.demo = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(e.name + ' exercise form');
      if (!window.EXERCISE_BY_ID[e.id]) window.EXERCISES.push(e);
      window.EXERCISE_BY_ID[e.id] = e;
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
    Object.assign(S.settings, patch, { updatedAt: Date.now() });
    await DB.kvSet('settings', S.settings);
  }

  async function savePlan(plan) {
    plan.updatedAt = Date.now();
    S.plan = plan;
    await DB.kvSet('plan', plan);
    DB.markDirty();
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
      ta.value = text; document.body.appendChild(ta); ta.select();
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
          if (r.planChanged) { S.plan = DB.kvGet('plan'); registerCustomExercises(); }
          if (r.added || r.updated || r.planChanged) { if (S.view !== 'workout') render(); }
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
    const next = L.nextWorkout(plan);
    if (!S.homeMode) S.homeMode = dl.due ? 'deload' : 'normal';
    const mode = S.homeMode;
    const weekSessions = L.finishedSessions().filter((s) => L.weekKey(s.startedAt) === L.weekKey(Date.now()));
    const weekCardio = DB.all('cardio').filter((c) => L.weekKey(c.date) === L.weekKey(Date.now()));
    const km = weekCardio.reduce((a, c) => a + (Number(c.km) || 0), 0);
    let h = `<div class="wrap">
      <div class="row"><h1>Edzés</h1><span class="spacer"></span><span class="pill ${dl.due ? 'warn' : 'acc'}">Week ${Math.min(dl.weekNo, dl.every)} / ${dl.every}</span></div>`;
    if (S.updateReady) h += `<div class="card alert info row"><span>New version ready.</span><span class="spacer"></span><button class="small primary" data-act="reload">Update</button></div>`;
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
        <div class="muted small">Next in rotation</div>
        <div class="big">${esc(next.name)}</div>
        <div class="seg" style="margin-bottom:10px">
          <button class="${mode === 'normal' ? 'on' : ''}" data-act="mode" data-v="normal">Normal</button>
          <button class="${mode === 'light' ? 'on' : ''}" data-act="mode" data-v="light">Light day</button>
          <button class="${mode === 'deload' ? 'on' : ''}" data-act="mode" data-v="deload">Deload</button>
        </div>
        <div class="muted small" style="margin-bottom:10px">${mode === 'light' ? 'After a night shift or short sleep: half the sets, 2 reps in reserve.' : mode === 'deload' ? 'Half the sets, same weights, 3+ reps in reserve.' : 'Full sets, 0–2 reps in reserve.'}</div>
        <button class="primary block" data-act="start" data-v="${esc(next.id)}">Start ${esc(next.name.split('·')[0].trim())}</button>
        ${plan.starter ? `<div class="starter">Starter plan from the research (A/B/C). Edit it any time in Settings → Plan.</div>` : ''}
      </div>`;
      const others = plan.workouts.filter((w) => w.id !== next.id);
      if (others.length) {
        h += `<div class="muted small" style="margin-top:6px">Or pick another workout</div><div class="otherw" style="margin-top:6px">` +
          others.map((w) => `<button data-act="start" data-v="${esc(w.id)}">${esc(w.name)}</button>`).join('') + `</div>`;
      }
    }
    h += `<div class="card"><div class="row"><b>This week</b><span class="spacer"></span><button class="small" data-act="cardio-new">+ Cardio</button></div>
      <div class="muted" style="margin-top:6px">${weekSessions.length} strength session${weekSessions.length === 1 ? '' : 's'} · ${weekCardio.length} cardio${km ? ` (${Math.round(km * 10) / 10} km)` : ''}</div>
      ${weekCardio.length ? '<div class="small muted" style="margin-top:4px">' + weekCardio.map((c) => esc(L.CARDIO_NAMES[c.kind] + (c.km ? ' ' + c.km + ' km' : ''))).join(' · ') + '</div>' : ''}
      <details style="margin-top:8px"><summary class="muted small">Hard sets per muscle this week</summary>${muscleBars()}</details>
    </div>`;
    h += `<div class="small muted" id="syncline">${esc(S.syncMsg)}</div>`;
    h += `</div>`;
    return h;
  }

  function muscleBars() {
    const ws = L.weeklySets();
    const target = Number((S.plan.settings && S.plan.settings.weeklySetTarget) || 10);
    const max = Math.max(target * 1.4, ...Object.values(ws));
    return `<div class="bars" style="margin-top:8px">` + Object.entries(window.MUSCLES).map(([k, name]) => {
      const v = Math.round((ws[k] || 0) * 10) / 10;
      return `<div class="b"><span>${esc(name)}</span><span class="track"><span class="fill ${v >= target ? 'ok' : ''}" style="width:${Math.min(100, (v / max) * 100)}%"></span><span class="mark" style="left:${(target / max) * 100}%"></span></span><span>${v}</span></div>`;
    }).join('') + `<div class="small muted">Line = target ${target} sets. Direct sets count 1, indirect 0.5.</div></div>`;
  }

  // ---------------------------------------------------------------- START / ACTIVE WORKOUT
  async function startWorkout(workoutId) {
    if (S.active) { go('workout'); return; }
    const w = workoutById(workoutId);
    if (!w) return;
    const mode = S.homeMode || 'normal';
    const sess = await DB.put({ type: 'session', workoutId: w.id, workoutName: w.name, planId: S.plan.id, mode, startedAt: Date.now(), endedAt: null, note: '' });
    const tags = groupTags(w.items);
    const items = w.items.map((it, idx) => {
      const t = L.targetFor(it, S.plan, mode, sess.id);
      const rows = Array.from({ length: t.sets }, (_, i) => ({ n: i + 1, kg: t.kg, reps: t.reps[i], kind: 'normal', setId: null, rir: null }));
      return { idx, ex: it.ex, group: it.group || null, tag: tags[idx], rest: Number(it.rest) || 90, rmin: it.reps[0], rmax: it.reps[1], note: it.note || '', hint: t.hint, lastText: t.lastText, rows, exNote: '' };
    });
    S.active = { sessionId: sess.id, workoutId: w.id, workoutName: w.name, mode, startedAt: sess.startedAt, items };
    await DB.kvSet('active', S.active);
    S.homeMode = null;
    unlockAudio();
    go('workout');
  }

  async function saveActive() { await DB.kvSet('active', S.active); }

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
      const label = block.length > 1 ? (block.length === 2 ? 'Superset' : 'Tri-set') + ' · alternate, rest after the last one' : 'Single exercise';
      h += `<div class="group"><div class="ghead">${label}</div>${block.map((it) => exCard(it)).join('')}</div>`;
      i = j;
    }
    h += `<div class="row" style="margin:16px 0 4px"><button class="danger small" data-act="discard">Discard workout</button><span class="spacer"></span><button class="good" data-act="finish">Finish workout</button></div>`;
    h += `</div>`;
    return h;
  }

  function exCard(it) {
    const ex = L.exInfo(it.ex);
    const u = ex.mode === 'time' ? 'sec' : 'reps';
    const kgLabel = ex.load === 'bw' ? '+kg' : (ex.load === 'db' ? 'kg / hand' : 'kg');
    let h = `<div class="excard" id="ex-${it.idx}">
      <div class="exhead"><span class="tag">${esc(it.tag)}</span><div style="flex:1"><div class="exname">${esc(ex.name)}</div>
      <div class="small muted">${it.rows.filter((r) => r.kind === 'normal').length} × ${it.rmin}–${it.rmax} ${u}${ex.perSide ? ' per side' : ''} · rest ${fmtRest(it.rest)}</div></div>
      <a class="btn demo" href="${esc(ex.demo)}" target="_blank" rel="noopener">▶ Demo</a></div>`;
    if (it.lastText) h += `<div class="hint">${esc(it.lastText)}</div>`;
    if (it.hint) h += `<div class="hint"><b>${esc(it.hint)}</b></div>`;
    if (it.note) h += `<div class="hint">${esc(it.note)}</div>`;
    h += `<div class="lbls"><span>set</span><span>${kgLabel}</span><span>${u}</span><span></span></div>`;
    it.rows.forEach((r, ri) => {
      const done = !!r.setId;
      const noLbl = r.kind === 'warmup' ? 'WU' : r.kind === 'drop' ? 'DROP' : r.n;
      h += `<div class="setrow ${done ? 'done' : ''}" data-i="${it.idx}" data-r="${ri}">
        <button class="no ${r.kind}" data-act="kind" title="Tap: normal / warm-up / drop">${noLbl}</button>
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
      ${ex.harder && ex.harder.length ? `<button class="small" data-act="swap">⇄ Variation</button>` : ''}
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

  function fmtRest(s) { s = Number(s) || 0; return s >= 60 ? (Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')) : s + ' s'; }

  async function rowAction(act, i, r) {
    const it = S.active.items[i];
    const row = it.rows[r];
    const ex = L.exInfo(it.ex);
    const step = Number((S.plan.settings && S.plan.settings.loadStepKg) || 2.5);
    const repStep = ex.mode === 'time' ? 5 : 1;
    if (act === 'kg+' || act === 'kg-') {
      const cur = Number(row.kg) || 0;
      let v = act === 'kg+' ? cur + step : cur - step;
      if (v < 0) v = 0;
      setKg(it, r, Math.round(v * 100) / 100);
    } else if (act === 'reps+' || act === 'reps-') {
      let v = (Number(row.reps) || 0) + (act === 'reps+' ? repStep : -repStep);
      if (v < 0) v = 0;
      row.reps = v;
      await syncRowRecord(it, row);
    } else if (act === 'kind') {
      row.kind = row.kind === 'normal' ? 'warmup' : row.kind === 'warmup' ? 'drop' : 'normal';
      renumber(it);
      await syncRowRecord(it, row);
    } else if (act === 'tick') {
      if (row.setId) {
        await DB.remove(row.setId);
        row.setId = null;
      } else {
        if (row.kg == null || row.kg === '') row.kg = 0;
        if (row.reps == null || row.reps === '') row.reps = 0;
        const rec = await DB.put({ type: 'set', sessionId: S.active.sessionId, ex: it.ex, order: it.idx, n: row.n, kg: Number(row.kg), reps: Number(row.reps), kind: row.kind, rir: row.rir, at: Date.now() });
        row.setId = rec.id;
        unlockAudio();
        if (S.settings.autoTimer && row.kind !== 'warmup') startTimer(restAfter(it));
      }
    } else if (act === 'rir') {
      return;
    }
    await saveActive();
    rerenderCard(i);
  }

  function restAfter(it) {
    return Number(it.rest) || 90;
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
    await DB.put(sess);
    S.active = null;
    await DB.kvSet('active', null);
    stopTimer();
    autoSync();
    go('summary', sess.id);
  }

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

  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { /* ignore */ }
  }

  function beep() {
    if (!S.settings.timerSound || !audioCtx) return;
    try {
      const t0 = audioCtx.currentTime;
      [0, 0.25, 0.5].forEach((d) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = 880; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t0 + d);
        g.gain.exponentialRampToValueAtTime(0.4, t0 + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0 + d); o.stop(t0 + d + 0.2);
      });
    } catch (e) { /* ignore */ }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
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
      if (!S.timer.beeped) { S.timer.beeped = true; sessionStorage.setItem('timer', JSON.stringify(S.timer)); if (document.visibilityState === 'visible') beep(); }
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
      <div class="muted">${fmtDate(sess.startedAt)} · ${dur} min · ${fb.setsDone}${fb.planned ? ' / ' + fb.planned : ''} sets${sess.mode !== 'normal' ? ' · ' + sess.mode : ''}</div>
      <div class="row wrapitems" style="margin-top:8px"><span class="pill good">↑ ${fb.ups} better</span><span class="pill bad">↓ ${fb.downs} lower</span><span class="pill">${fb.items.length} exercises</span></div>`;
    if (fb.sessionFlags.length) h += fb.sessionFlags.map((f) => `<div class="card alert">${esc(f)}</div>`).join('');
    if (dl.due) h += `<div class="card alert">Next week is a deload week (every ${dl.every}th week).</div>`;
    h += `<div class="card"><b>Exercise by exercise</b>` + fb.items.map((x) => `<div class="fbitem">
        <div class="row"><b style="flex:1">${esc(x.ex.name)}</b><span class="${x.cmp.status}">${x.cmp.status === 'up' ? '↑' : x.cmp.status === 'down' ? '↓' : x.cmp.status === 'same' ? '=' : '★'}</span></div>
        <div class="small ${x.cmp.status}">${esc(x.cmp.text)}${x.cmp.note ? ' · ' + esc(x.cmp.note) : ''}</div>
        <div class="small muted">Today: ${x.working.map((s) => L.fmtSet(s, x.ex)).join(', ')}${x.drops ? ` + ${x.drops} drop set${x.drops > 1 ? 's' : ''}` : ''}</div>
        ${x.next ? `<div class="next">Next time: <b>${esc(L.fmtTarget(x.next.kg, x.next.reps.join('/'), x.ex))}</b> — ${esc(x.next.hint)}</div>` : ''}
        ${x.flags.map((f) => `<div class="flag">⚠ ${esc(f)}</div>`).join('')}
      </div>`).join('') + `</div>`;
    h += `<div class="card"><b>Hard sets per muscle this week</b>${muscleBars()}</div>`;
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
      const ss = L.finishedSessions();
      if (!ss.length) h += `<div class="card muted">No workouts yet. Finished workouts show up here.</div>`;
      else h += `<div class="card list">` + ss.map((s) => {
        const n = DB.all('set').filter((x) => x.sessionId === s.id && L.isWorking(x)).length;
        return `<div class="li" data-act="open-session" data-v="${esc(s.id)}"><div style="flex:1"><b>${esc(s.workoutName)}</b><div class="small muted">${fmtDateY(s.startedAt)} · ${n} sets · ${Math.round((s.endedAt - s.startedAt) / 60000)} min${s.mode !== 'normal' ? ' · ' + s.mode : ''}</div></div><span class="muted">›</span></div>`;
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
      else h += `<div class="card list">` + cs.map((c) => `<div class="li" data-act="edit-cardio" data-v="${esc(c.id)}"><div style="flex:1"><b>${esc(L.CARDIO_NAMES[c.kind] || c.kind)}</b>${c.km ? ' · ' + c.km + ' km' : ''}${c.min ? ' · ' + c.min + ' min' : ''}<div class="small muted">${fmtDateY(c.date)}${c.note ? ' · ' + esc(c.note) : ''}</div></div><span class="muted">›</span></div>`).join('') + `</div>`;
    }
    h += `</div>`;
    return h;
  }

  function viewSession(id) {
    const s = DB.get(id);
    if (!s || s.deleted) return viewHistory();
    const sets = L.setsOfSession(id);
    let h = `<div class="wrap"><button class="small ghost" data-act="nav" data-v="history">‹ History</button>
      <h1>${esc(s.workoutName)}</h1><div class="muted">${fmtDateY(s.startedAt)} ${fmtTime(s.startedAt)} · ${s.endedAt ? Math.round((s.endedAt - s.startedAt) / 60000) + ' min' : 'not finished'}${s.mode !== 'normal' ? ' · ' + s.mode : ''}</div>`;
    if (s.note) h += `<div class="card small">${esc(s.note)}</div>`;
    h += `<div class="card"><table class="t"><tr><th>Exercise</th><th>Set</th><th>kg</th><th>Reps</th></tr>` +
      sets.map((x) => `<tr data-act="edit-set" data-v="${esc(x.id)}"><td>${esc(L.exInfo(x.ex).name)}</td><td>${x.kind === 'normal' ? x.n : x.kind === 'warmup' ? 'WU' : 'drop'}</td><td>${L.fmtKg(x.kg)}</td><td>${x.reps}${L.exInfo(x.ex).mode === 'time' ? ' s' : ''}</td></tr>`).join('') +
      `</table><div class="small muted" style="margin-top:6px">Tap a set to correct it.</div></div>`;
    if (s.exNotes && Object.keys(s.exNotes).length) h += `<div class="card small">` + Object.entries(s.exNotes).map(([k, v]) => `<div><b>${esc(L.exInfo(k).name)}:</b> ${esc(v)}</div>`).join('') + `</div>`;
    h += `<div class="row"><button data-act="open-summary" data-v="${esc(id)}">Feedback</button><span class="spacer"></span><button class="danger small" data-act="del-session" data-v="${esc(id)}">Delete workout</button></div></div>`;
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
    if (best) h += `<div class="card small">Best set: <b>${L.fmtKg(best.s.kg)} kg × ${best.s.reps}</b> on ${fmtDateY(best.d)}</div>`;
    h += `<div class="card"><table class="t"><tr><th>Date</th><th>Sets (kg×reps)</th></tr>` +
      hist.slice().reverse().map((x) => `<tr><td>${fmtDate(x.date)}${x.session.mode !== 'normal' ? '<br><span class="small muted">' + x.session.mode + '</span>' : ''}</td><td>${x.sets.map((s) => L.fmtSet(s, ex)).join(', ')}</td></tr>`).join('') + `</table></div></div>`;
    return h;
  }

  // Estimated 1-rep max (Epley) for loaded lifts; total reps for pure bodyweight / timed work.
  function score(s, ex) {
    const kg = Number(s.kg) || 0, reps = Number(s.reps) || 0;
    if (ex.mode === 'time') return reps;
    if (ex.load === 'bw' && kg === 0) return reps;
    return kg * (1 + reps / 30);
  }

  function chart(hist, ex) {
    const bwOnly = ex.mode === 'time' || (ex.load === 'bw' && hist.every((x) => x.sets.every((s) => !Number(s.kg))));
    const pts = hist.map((x) => ({ d: x.date, v: bwOnly ? x.sets.reduce((a, s) => a + (Number(s.reps) || 0), 0) : Math.max(...x.sets.map((s) => score(s, ex))) }));
    const W = 340, H = 160, P = 30;
    const vs = pts.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs);
    const span = hi - lo || 1;
    const x = (i) => P + (i * (W - P - 10)) / Math.max(1, pts.length - 1);
    const y = (v) => H - 20 - ((v - lo) / span) * (H - 40);
    const line = pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
    const label = bwOnly ? (ex.mode === 'time' ? 'Total seconds per session' : 'Total reps per session') : 'Best set, estimated 1-rep max (kg)';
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
        <div class="small muted">${S.plan.workouts.length} workouts · ${S.plan.workouts.reduce((a, w) => a + w.items.length, 0)} exercises · last change ${S.plan.updatedAt > 1 ? fmtDateY(S.plan.updatedAt) : 'never'}</div>
        <div class="row wrapitems" style="margin-top:10px">
          <button data-act="plan-edit">Edit plan</button>
          <button data-act="plan-import">Import plan file</button>
          <button data-act="plan-export">Export plan file</button>
          <button class="ghost small" data-act="plan-reset">Reset to starter</button>
        </div></div>

      <h2>During the workout</h2>
      <div class="card tight">
        ${sw('autoTimer', 'Start rest timer when a set is ticked')}
        ${sw('timerSound', 'Beep when rest is over', 'Only while the screen is on (iPhone limit).')}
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
          <label class="field"><span>API address</span><input data-f="sync" data-k="api" value="${esc(c.api || 'https://api.github.com')}"></label>
        </details>
        <div class="row" style="margin-top:8px"><button class="primary" data-act="sync-now">Sync now</button><button class="ghost small" data-act="sync-off">Turn off</button></div>
        <div class="small muted" id="syncline" style="margin-top:6px">${esc(S.syncMsg)}</div>
      </div>

      <h2>This device</h2>
      <div class="card">
        <div class="small muted">Version ${APP_VERSION}. Data is stored in this browser only (plus your backups/sync).</div>
        <div class="row wrapitems" style="margin-top:10px"><button data-act="check-update">Check for update</button><button class="danger" data-act="wipe">Delete all data on this device</button></div>
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------- PLAN EDITOR
  function exOptions(selected) {
    const groups = {};
    for (const e of window.EXERCISES) {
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
        <label class="field"><span>Load step (kg)</span><input inputmode="decimal" data-f="pls" data-k="loadStepKg" value="${esc(d.settings.loadStepKg)}"></label>
        <label class="field"><span>Deload every (weeks)</span><input inputmode="numeric" data-f="pls" data-k="deloadEveryWeeks" value="${esc(d.settings.deloadEveryWeeks)}"></label>
        <label class="field"><span>Sets/muscle/week</span><input inputmode="numeric" data-f="pls" data-k="weeklySetTarget" value="${esc(d.settings.weeklySetTarget)}"></label>
      </div>
      <label class="field"><span>Warm-up</span><input data-f="pl" data-k="warmup" value="${esc(d.warmup || '')}"></label>
      <div class="small muted">Same superset letter on neighbouring exercises = superset (2) or tri-set (3). Rest = seconds after that exercise (keep it short for the first one of a superset).</div>`;
    d.workouts.forEach((w, wi) => {
      h += `<div class="card"><div class="row"><input data-f="w" data-w="${wi}" data-k="name" value="${esc(w.name)}" style="font-weight:700"><button class="small danger" data-act="w-del" data-w="${wi}">Delete</button></div>`;
      w.items.forEach((it, ii) => {
        h += `<div class="edititem">
          <div class="row"><select data-f="it" data-w="${wi}" data-i="${ii}" data-k="ex">${exOptions(it.ex)}</select></div>
          <div class="grid3" style="margin-top:6px">
            <label class="field"><span>Sets</span><input inputmode="numeric" data-f="it" data-w="${wi}" data-i="${ii}" data-k="sets" value="${esc(it.sets)}"></label>
            <label class="field"><span>Reps min</span><input inputmode="numeric" data-f="it" data-w="${wi}" data-i="${ii}" data-k="rmin" value="${esc(it.reps[0])}"></label>
            <label class="field"><span>Reps max</span><input inputmode="numeric" data-f="it" data-w="${wi}" data-i="${ii}" data-k="rmax" value="${esc(it.reps[1])}"></label>
            <label class="field"><span>Rest (s)</span><input inputmode="numeric" data-f="it" data-w="${wi}" data-i="${ii}" data-k="rest" value="${esc(it.rest)}"></label>
            <label class="field"><span>Superset</span><select data-f="it" data-w="${wi}" data-i="${ii}" data-k="group"><option value="">none</option>${'abcdefgh'.split('').map((g) => `<option value="${g}" ${it.group === g ? 'selected' : ''}>${g.toUpperCase()}</option>`).join('')}</select></label>
            <label class="field"><span>Start kg</span><input inputmode="decimal" data-f="it" data-w="${wi}" data-i="${ii}" data-k="startKg" value="${esc(it.startKg == null ? '' : it.startKg)}"></label>
          </div>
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

  function validatePlan(p) {
    if (!p || p.format !== 'edzes-plan' || !Array.isArray(p.workouts)) throw new Error('Not an Edzés plan file (format "edzes-plan").');
    const custom = new Set((p.customExercises || []).map((c) => c.id));
    p.settings = Object.assign({ loadStepKg: 2.5, deloadEveryWeeks: 6, rirTarget: '0–2', weeklySetTarget: 10 }, p.settings || {});
    p.workouts.forEach((w, wi) => {
      if (!w.id) w.id = 'w' + (wi + 1);
      if (!w.name) w.name = 'Workout ' + (wi + 1);
      if (!Array.isArray(w.items)) throw new Error(`Workout "${w.name}" has no items.`);
      w.items.forEach((it) => {
        if (!window.EXERCISE_BY_ID[it.ex] && !custom.has(it.ex)) throw new Error(`Unknown exercise id "${it.ex}" in "${w.name}". Add it under customExercises.`);
        it.sets = Number(it.sets) || 3;
        if (!Array.isArray(it.reps) || it.reps.length !== 2) it.reps = [8, 12];
        it.reps = it.reps.map(Number);
        it.rest = Number(it.rest) || 90;
      });
    });
    return p;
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
    openSheet(`<h2 style="margin-top:0">${esc(ex.name)}</h2>
      <div class="grid3"><label class="field"><span>kg</span><input id="s-kg" inputmode="decimal" value="${esc(s.kg)}"></label>
      <label class="field"><span>${ex.mode === 'time' ? 'seconds' : 'reps'}</span><input id="s-reps" inputmode="numeric" value="${esc(s.reps)}"></label>
      <label class="field"><span>type</span><select id="s-kind">${['normal', 'warmup', 'drop'].map((k) => `<option ${s.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
      <div class="row" style="margin-top:10px"><button class="danger small" data-act="set-del" data-v="${esc(id)}">Delete set</button><span class="spacer"></span><button data-act="sheet-close">Cancel</button><button class="primary" data-act="set-save" data-v="${esc(id)}">Save</button></div>`);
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
        case 'start': await startWorkout(v); break;
        case 'reload': location.reload(); break;
        case 'kg+': case 'kg-': case 'reps+': case 'reps-': case 'kind': case 'tick':
          if (rowEl) await rowAction(act, Number(rowEl.dataset.i), Number(rowEl.dataset.r));
          break;
        case 'rir': {
          const it = S.active.items[Number(rowEl.dataset.i)], row = it.rows[Number(rowEl.dataset.r)];
          row.rir = Number(v); await syncRowRecord(it, row); await saveActive(); rerenderCard(it.idx); break;
        }
        case 'addset': case 'adddrop': {
          const it = S.active.items[Number(b.closest('[data-i]').dataset.i)];
          const last = it.rows[it.rows.length - 1] || { kg: 0, reps: it.rmin };
          const step = Number(S.plan.settings.loadStepKg) || 2.5;
          if (act === 'addset') it.rows.push({ n: 0, kg: last.kg, reps: last.reps, kind: 'normal', setId: null, rir: null });
          else it.rows.push({ n: 0, kg: Math.max(0, Math.round(((Number(last.kg) || 0) * 0.75) / step) * step), reps: last.reps, kind: 'drop', setId: null, rir: null });
          renumber(it); await saveActive(); rerenderCard(it.idx); break;
        }
        case 'exnote': {
          const it = S.active.items[Number(b.closest('[data-i]').dataset.i)];
          const t = prompt('Note for ' + L.exInfo(it.ex).name + ' (e.g. knee 3/10, slow eccentrics, partials at the end):', it.exNote || '');
          if (t !== null) { it.exNote = t.trim(); await saveActive(); rerenderCard(it.idx); }
          break;
        }
        case 'swap': {
          const it = S.active.items[Number(b.closest('[data-i]').dataset.i)];
          const ex = L.exInfo(it.ex);
          const opts = [ex.id, ...(ex.harder || [])];
          const choice = prompt('Switch this exercise for today:\n' + opts.map((o, k) => `${k + 1}. ${L.exInfo(o).name}`).join('\n') + '\n\nType a number:', '2');
          const k = Number(choice) - 1;
          if (opts[k] && opts[k] !== it.ex) {
            if (it.rows.some((r) => r.setId)) { alert('Untick the sets of this exercise first.'); break; }
            it.ex = opts[k];
            const t = L.targetFor({ ex: it.ex, sets: it.rows.length, reps: [it.rmin, it.rmax], progression: true }, S.plan, S.active.mode, S.active.sessionId);
            it.hint = t.hint; it.lastText = t.lastText;
            it.rows.forEach((r, i2) => { r.kg = t.kg; r.reps = t.reps[i2] || t.reps[0]; });
            await saveActive(); rerenderCard(it.idx);
          }
          break;
        }
        case 'finish': await finishWorkout(); break;
        case 'discard': await discardWorkout(false); break;
        case 't-15': if (S.timer) { S.timer.endAt -= 15000; S.timer.beeped = false; updateTimerEl(); } break;
        case 't+15': if (S.timer) { S.timer.endAt += 15000; S.timer.beeped = false; const bx = $('.timer'); if (bx) bx.classList.remove('over'); updateTimerEl(); } break;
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
          await DB.put(s); closeSheet(); autoSync(); render(); break;
        }
        case 'set-del': await DB.remove(v); closeSheet(); autoSync(); render(); break;
        case 'cardio-new': cardioSheet(null); break;
        case 'edit-cardio': cardioSheet(DB.get(v)); break;
        case 'ck': S.cardioKind = v; document.querySelectorAll('#ck button').forEach((x) => x.classList.toggle('on', x.dataset.v === v)); break;
        case 'cardio-save': {
          const rec = v ? DB.get(v) : { type: 'cardio' };
          rec.kind = S.cardioKind || 'easy';
          rec.km = $('#c-km').value ? Number(String($('#c-km').value).replace(',', '.')) : '';
          rec.min = $('#c-min').value ? Number($('#c-min').value) : '';
          const dv = $('#c-date').value;
          const keepTime = rec.date ? new Date(rec.date) : new Date();
          if (dv) { const [y, mo, da] = dv.split('-').map(Number); rec.date = new Date(y, mo - 1, da, keepTime.getHours(), keepTime.getMinutes()).getTime(); } else rec.date = Date.now();
          rec.note = $('#c-note').value.trim();
          await DB.put(rec); closeSheet(); autoSync(); toast('Cardio saved'); render(); break;
        }
        case 'cardio-del': if (confirm('Delete this cardio entry?')) { await DB.remove(v); closeSheet(); autoSync(); render(); } break;
        case 'sheet-close': closeSheet(); break;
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
          if (r.planChanged) { S.plan = DB.kvGet('plan'); registerCustomExercises(); }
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
          const p = clone(S.plan); delete p.updatedAt;
          await download(`edzes-plan-${stamp()}.json`, JSON.stringify(p, null, 2), 'application/json'); break;
        }
        case 'plan-reset': if (confirm('Replace your plan with the starter plan? History stays.')) { await savePlan(clone(window.STARTER_PLAN)); toast('Starter plan restored'); render(); } break;
        case 'w-add': S.draft.workouts.push({ id: 'w' + Date.now().toString(36), name: 'New workout', items: [] }); render(); break;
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
            if (r.planChanged) { S.plan = DB.kvGet('plan'); registerCustomExercises(); }
            render();
          } catch (err) { S.syncMsg = err instanceof TypeError ? 'No connection to GitHub right now.' : 'Sync problem: ' + err.message; updateSyncLine(); }
          break;
        }
        case 'sync-off': if (confirm('Turn off sync on this device? (Removes the token from this device; data stays.)')) { await DB.kvSet('sync', null); S.syncMsg = ''; render(); } break;
        case 'check-update': {
          const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
          if (reg) { await reg.update(); toast(reg.waiting || reg.installing ? 'Update found — reloading' : 'You have the latest version'); if (reg.waiting) { S.updateRequested = true; reg.waiting.postMessage('skip'); } }
          else toast('No offline worker (open via https)');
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
        if (f === 'kg') await setKg(it, r, val); else { it.rows[r].reps = val; await syncRowRecord(it, it.rows[r]); }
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
      } else if (f === 'w') {
        S.draft.workouts[Number(el.dataset.w)][el.dataset.k] = el.value;
      } else if (f === 'it') {
        const it = S.draft.workouts[Number(el.dataset.w)].items[Number(el.dataset.i)];
        const k = el.dataset.k;
        if (k === 'rmin') it.reps[0] = Number(el.value) || it.reps[0];
        else if (k === 'rmax') it.reps[1] = Number(el.value) || it.reps[1];
        else if (k === 'sets' || k === 'rest') it[k] = Number(el.value) || it[k];
        else if (k === 'startKg') it.startKg = el.value === '' ? null : Number(String(el.value).replace(',', '.'));
        else if (k === 'progression') it.progression = el.checked;
        else if (k === 'group') it.group = el.value || null;
        else it[k] = el.value;
      }
    } catch (err) { console.error(err); alert(err.message || String(err)); }
  }

  // ---------------------------------------------------------------- SERVICE WORKER
  function registerSW() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').then((reg) => {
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
})();
