// Training logic: targets (double progression), feedback rules, weekly sets, deload timing.
// All rules are plain, offline and explained in README ("How the app decides").
(function () {
  const EX = () => window.EXERCISE_BY_ID;

  // ---------- helpers ----------
  const fmtKg = (kg) => (kg == null || kg === '' ? '–' : (Math.round(kg * 100) / 100).toString());
  const sum = (a) => a.reduce((s, x) => s + (Number(x) || 0), 0);

  function exInfo(id) {
    return EX()[id] || { id, name: id, muscles: {}, load: 'db' };
  }

  function unitOf(ex) { return ex.mode === 'time' ? 's' : 'reps'; }

  // "20×10", bodyweight "BW×8" / "+5×8", timed "30s"
  function fmtSet(s, ex) {
    const kg = Number(s.kg) || 0;
    const reps = s.reps + (ex.mode === 'time' ? 's' : '');
    if (ex.load === 'bw') return (kg ? '+' + fmtKg(kg) : 'BW') + '×' + reps;
    return fmtKg(kg) + '×' + reps;
  }
  function fmtTarget(kg, reps, ex) {
    const r = reps + (ex.mode === 'time' ? ' s' : ' reps');
    if (kg == null) return r;
    if (ex.load === 'bw') return (Number(kg) ? '+' + fmtKg(kg) + ' kg' : 'bodyweight') + ' × ' + r;
    return fmtKg(kg) + ' kg × ' + r;
  }

  // Monday 00:00 local of the week containing d
  function weekStart(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    const day = (x.getDay() + 6) % 7; // Mon=0
    x.setDate(x.getDate() - day);
    return x;
  }
  const weekKey = (d) => weekStart(d).toISOString().slice(0, 10);

  function finishedSessions() {
    return DB.all('session').filter((s) => s.endedAt).sort((a, b) => b.startedAt - a.startedAt);
  }

  function setsOfSession(sessionId) {
    return DB.all('set').filter((s) => s.sessionId === sessionId).sort((a, b) => (a.order - b.order) || (a.n - b.n) || (a.at - b.at));
  }

  const isWorking = (s) => (s.kind || 'normal') === 'normal';

  // Sessions (newest first) where this exercise has working sets.
  function historyOf(exId, excludeSessionId) {
    const bySession = new Map();
    for (const s of DB.all('set')) {
      if (s.ex !== exId || !isWorking(s) || s.sessionId === excludeSessionId) continue;
      if (!bySession.has(s.sessionId)) bySession.set(s.sessionId, []);
      bySession.get(s.sessionId).push(s);
    }
    const out = [];
    for (const [sid, sets] of bySession) {
      const sess = DB.get(sid);
      if (!sess || sess.deleted) continue;
      sets.sort((a, b) => (a.n - b.n) || (a.at - b.at));
      out.push({ session: sess, sets, date: sess.startedAt });
    }
    return out.sort((a, b) => b.date - a.date);
  }

  // ---------- comparing two performances of one exercise ----------
  // Higher weight beats more reps; at the same weight, more total reps wins.
  function perfSummary(sets) {
    const kgs = sets.map((s) => Number(s.kg) || 0);
    const topKg = kgs.length ? Math.max(...kgs) : 0;
    const atTop = sets.filter((s) => (Number(s.kg) || 0) === topKg);
    return { topKg, reps: sets.map((s) => Number(s.reps) || 0), repsAtTop: sum(atTop.map((s) => s.reps)), total: sum(sets.map((s) => s.reps)), n: sets.length };
  }

  function compare(todaySets, lastSets) {
    if (!lastSets || !lastSets.length) return { status: 'first', text: 'First time logged' };
    const t = perfSummary(todaySets), l = perfSummary(lastSets);
    if (t.topKg > l.topKg) return { status: 'up', text: `Heavier: ${fmtKg(t.topKg)} kg (was ${fmtKg(l.topKg)})` };
    if (t.topKg < l.topKg) return { status: 'down', text: `Lighter: ${fmtKg(t.topKg)} kg (was ${fmtKg(l.topKg)})`, lighter: true };
    const diff = t.total - l.total;
    const n = Math.min(t.n, l.n);
    const sameSetsDiff = sum(t.reps.slice(0, n)) - sum(l.reps.slice(0, n));
    if (diff > 0 || sameSetsDiff > 0) return { status: 'up', text: `+${Math.max(diff, sameSetsDiff)} reps at ${fmtKg(t.topKg)} kg` };
    if (diff === 0) return { status: 'same', text: `Same as last time (${t.total} reps)` };
    const pct = l.total ? (-diff / l.total) : 0;
    return { status: 'down', text: `${diff} reps vs last time`, bigDrop: pct >= 0.2 && t.n >= l.n };
  }

  // ---------- targets: double progression ----------
  // Rule (muscle-gain doc, "double progression"): keep the weight until every
  // working set reaches the top of the rep range, then add one load step and
  // start again at the bottom of the range.
  function targetFor(item, plan, mode, excludeSessionId) {
    const ex = exInfo(item.ex);
    const step = Number(item.step || (plan.settings && plan.settings.loadStepKg) || 2.5);
    const [rmin, rmax] = item.reps || [8, 12];
    let sets = Number(item.sets) || 3;
    if (mode === 'light' || mode === 'deload') sets = Math.max(1, Math.ceil(sets / 2));

    const histAll = historyOf(item.ex, excludeSessionId);
    // Light and deload sessions are shown as "last time" but never set the progression base.
    const hist = histAll.filter((h) => (h.session.mode || 'normal') === 'normal');
    const shown = histAll[0];
    const last = hist[0] || histAll[0];
    const res = { sets, kg: null, reps: [], hint: '', last: shown, lastText: '', ex, step, rmin, rmax };

    const u = unitOf(ex);
    if (!last) {
      res.kg = item.startKg != null && item.startKg !== '' ? Number(item.startKg) : (ex.load === 'bw' ? 0 : null);
      res.reps = Array(sets).fill(rmin);
      res.hint = ex.load === 'bw'
        ? `First time: bodyweight; add kg only if more than ${rmax} ${u} is easy. Stop 0–2 reps before failure.`
        : `First time: choose a weight you can do for ${rmin}–${rmax} ${u}, 0–2 reps in reserve.`;
      return res;
    }

    const p = perfSummary(last.sets);
    res.lastText = 'Last: ' + shown.sets.map((s) => fmtSet(s, ex)).join(', ') + (shown !== last ? ` (${shown.session.mode})` : '');
    const lastKg = p.topKg;
    const atTop = last.sets.filter((s) => (Number(s.kg) || 0) === lastKg);

    if (mode === 'deload') {
      res.kg = lastKg;
      res.reps = Array(sets).fill(rmin);
      res.hint = 'Deload: same weight, half the sets, stop 3+ reps before failure.';
      return res;
    }

    if (item.progression === false) {
      res.kg = lastKg;
      res.reps = Array.from({ length: sets }, (_, i) => (atTop[i] ? atTop[i].reps : atTop[atTop.length - 1].reps));
      res.hint = 'Progression off: repeat last time, adjust with − / +.';
      if (mode === 'light') res.hint = 'Light day: half the sets, stop 2 reps before failure.';
      return res;
    }

    const plannedSets = Number(item.sets) || atTop.length;
    // Every planned working set done at the top weight, each at or above the top of the range.
    const allTop = atTop.length >= plannedSets && atTop.slice(0, plannedSets).every((s) => Number(s.reps) >= rmax);
    const anyBelow = atTop.some((s) => Number(s.reps) < rmin);

    if (mode === 'light') {
      res.kg = lastKg;
      res.reps = Array(sets).fill(Math.max(rmin, Math.min(rmax, atTop[0] ? atTop[0].reps - 2 : rmin)));
      res.hint = 'Light day: same weight, half the sets, stop 2 reps before failure. No records today.';
      return res;
    }

    if (allTop) {
      if (ex.mode === 'time') {
        res.kg = lastKg;
        res.reps = Array(sets).fill(rmax);
        res.hint = `All sets at ${rmax} s: add weight or move to a harder version.`;
      } else {
        res.kg = lastKg + step;
        res.reps = Array(sets).fill(rmin);
        const harder = (ex.harder || []).map((h) => exInfo(h).name);
        if (ex.load === 'bw') {
          res.hint = `Top of range on every set → add +${fmtKg(step)} kg` + (harder.length ? `, or switch to ${harder.join(' / ')}.` : '.');
        } else {
          res.hint = `Top of range on every set → +${fmtKg(step)} kg, start again at ${rmin} reps.`;
        }
      }
      return res;
    }

    // Two sessions in a row below the range at the same weight → go one step lighter.
    const prev = hist[1];
    const prevBelow = prev && perfSummary(prev.sets).topKg === lastKg && prev.sets.some((s) => Number(s.reps) < rmin);
    if (anyBelow && prevBelow && ex.load !== 'bw' && lastKg - step > 0) {
      res.kg = lastKg - step;
      res.reps = Array(sets).fill(rmin);
      res.hint = `Below ${rmin} reps twice in a row → drop to ${fmtKg(lastKg - step)} kg and build back up.`;
      return res;
    }

    res.kg = lastKg;
    const inc = ex.mode === 'time' ? 5 : 1;
    res.reps = Array.from({ length: sets }, (_, i) => {
      const prevReps = atTop[i] ? Number(atTop[i].reps) : Number(atTop[atTop.length - 1].reps);
      return Math.min(rmax, Math.max(rmin, prevReps + inc));
    });
    res.hint = anyBelow
      ? `Below ${rmin} ${u} last time: same weight, aim for at least ${rmin}.`
      : `Same weight, try +${inc} ${u === 's' ? 's' : 'rep'} per set (goal: ${rmax} on every set).`;
    return res;
  }

  // ---------- weekly hard sets per muscle ----------
  function weeklySets(refDate = Date.now()) {
    const wk = weekKey(refDate);
    const counts = {};
    for (const s of DB.all('set')) {
      if (!isWorking(s)) continue;
      const sess = DB.get(s.sessionId);
      if (!sess || sess.deleted) continue;
      if (weekKey(sess.startedAt) !== wk) continue;
      const ex = exInfo(s.ex);
      for (const [m, w] of Object.entries(ex.muscles || {})) counts[m] = (counts[m] || 0) + w;
    }
    return counts;
  }

  // ---------- deload timing ----------
  // Counts training weeks since the last deload week. Every Nth week (default 6) is a deload.
  function deloadStatus(plan) {
    const every = Number((plan && plan.settings && plan.settings.deloadEveryWeeks) || 6);
    const sessions = finishedSessions().slice().reverse(); // oldest first
    if (!sessions.length) return { weekNo: 1, every, due: false };
    let lastDeloadWeek = null;
    const weeks = [];
    for (const s of sessions) {
      const k = weekKey(s.startedAt);
      if (s.mode === 'deload') lastDeloadWeek = k;
      if (!weeks.includes(k)) weeks.push(k);
    }
    const thisWeek = weekKey(Date.now());
    const after = weeks.filter((k) => !lastDeloadWeek || k > lastDeloadWeek);
    // Number of training weeks since the last deload, counting this week if trained in it.
    const trainedWeeks = after.filter((k) => k !== thisWeek).length;
    const weekNo = trainedWeeks + 1;
    const deloadThisWeek = lastDeloadWeek === thisWeek;
    return { weekNo, every, due: !deloadThisWeek && weekNo >= every, deloadThisWeek };
  }

  // ---------- rotation ----------
  function nextWorkout(plan) {
    const ws = plan.workouts || [];
    if (!ws.length) return null;
    const last = finishedSessions()[0];
    if (!last) return ws[0];
    const i = ws.findIndex((w) => w.id === last.workoutId);
    return ws[(i + 1) % ws.length] || ws[0];
  }

  // ---------- session feedback ----------
  function sessionFeedback(session, plan) {
    const sets = setsOfSession(session.id);
    const byEx = new Map();
    for (const s of sets) {
      if (!byEx.has(s.ex)) byEx.set(s.ex, []);
      byEx.get(s.ex).push(s);
    }
    const workout = (plan.workouts || []).find((w) => w.id === session.workoutId);
    const items = [];
    let downs = 0, ups = 0;
    for (const [exId, all] of byEx) {
      const ex = exInfo(exId);
      const working = all.filter(isWorking);
      if (!working.length) continue;
      const hist = historyOf(exId, session.id).filter((h) => h.date < session.startedAt);
      const last = hist[0];
      const cmp = compare(working, last && last.sets);
      if (session.mode === 'light' || session.mode === 'deload') cmp.note = 'Lighter session: not counted as a drop.';
      else if (cmp.status === 'down') downs++;
      if (cmp.status === 'up') ups++;
      const flags = [];
      const item = workout && workout.items.find((it) => it.ex === exId);
      const rmax = item ? item.reps[1] : null;
      if (cmp.bigDrop && session.mode === 'normal') flags.push('Clearly below last time. Short sleep, a shift, or fatigue? If it happens again next session, take an easier week.');
      // stall: 3 most recent sessions (incl. today) without improvement
      const seq = [working, ...(hist.slice(0, 3).map((h) => h.sets))];
      if (seq.length >= 4 && session.mode === 'normal') {
        let improved = false;
        for (let i = 0; i < 3; i++) if (compare(seq[i], seq[i + 1]).status === 'up') improved = true;
        if (!improved) flags.push('No progress in 3 sessions: try the next harder variation, change the rep range, or check sleep/recovery.');
      }
      if (rmax && working[0] && Number(working[0].reps) >= rmax + 5 && ex.load !== 'bw') flags.push(`First set was ${working[0].reps} reps, well over ${rmax}: go up more than one step next time.`);
      // Next target (computed with today included)
      const next = item ? targetFor(item, plan, 'normal', null) : null;
      items.push({ ex, cmp, flags, next, working, drops: all.filter((s) => s.kind === 'drop').length });
    }

    const sessionFlags = [];
    if (session.mode === 'normal') {
      const prevSession = finishedSessions().filter((s) => s.id !== session.id && s.startedAt < session.startedAt && s.mode === 'normal')[0];
      if (prevSession && downs >= 2) {
        const prevFb = sessionFeedbackShallow(prevSession, plan);
        if (prevFb.downs >= 2) sessionFlags.push('Two sessions in a row below last time. The research rule: take a deload week early (half the sets, 3+ reps in reserve).');
      }
    }
    const planned = workout ? sum(workout.items.map((it) => it.sets)) : null;
    return { items, ups, downs, sessionFlags, setsDone: sets.filter(isWorking).length, planned };
  }

  function sessionFeedbackShallow(session, plan) {
    const sets = setsOfSession(session.id).filter(isWorking);
    const byEx = new Map();
    sets.forEach((s) => { if (!byEx.has(s.ex)) byEx.set(s.ex, []); byEx.get(s.ex).push(s); });
    let downs = 0;
    for (const [exId, w] of byEx) {
      const last = historyOf(exId, session.id).filter((h) => h.date < session.startedAt)[0];
      if (compare(w, last && last.sets).status === 'down') downs++;
    }
    return { downs };
  }

  // ---------- exports ----------
  function csvEscape(v) {
    const s = v == null ? '' : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV() {
    const rows = [['record', 'date', 'time', 'workout', 'mode', 'exercise_id', 'exercise', 'set', 'kind', 'kg', 'reps_or_seconds', 'unit', 'per_side', 'rir', 'note', 'cardio_type', 'km', 'minutes', 'session_id', 'id']];
    const sessions = DB.all('session');
    const sById = Object.fromEntries(sessions.map((s) => [s.id, s]));
    const sets = DB.all('set').filter((s) => sById[s.sessionId]).sort((a, b) => (sById[a.sessionId].startedAt - sById[b.sessionId].startedAt) || (a.order - b.order) || (a.n - b.n));
    for (const s of sets) {
      const sess = sById[s.sessionId];
      const d = new Date(sess.startedAt);
      const ex = exInfo(s.ex);
      rows.push(['set', d.toISOString().slice(0, 10), d.toTimeString().slice(0, 5), sess.workoutName, sess.mode, s.ex, ex.name, s.n, s.kind || 'normal', s.kg, s.reps, unitOf(ex), ex.perSide ? 'yes' : '', s.rir ?? '', s.note || '', '', '', '', s.sessionId, s.id]);
    }
    for (const c of DB.all('cardio').sort((a, b) => a.date - b.date)) {
      const d = new Date(c.date);
      rows.push(['cardio', d.toISOString().slice(0, 10), d.toTimeString().slice(0, 5), '', '', '', '', '', '', '', '', '', '', '', c.note || '', c.kind, c.km ?? '', c.min ?? '', '', c.id]);
    }
    return '﻿' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
  }

  const CARDIO_NAMES = { '4x4': 'Norwegian 4×4', easy: 'Easy run', long: 'Long run', other: 'Other cardio' };

  function claudeSummary(days = 28) {
    const plan = DB.kvGet('plan');
    const since = Date.now() - days * 864e5;
    const lines = [];
    lines.push(`Edzés training log — last ${days} days (exported ${new Date().toISOString().slice(0, 10)})`);
    lines.push(`Plan: ${plan ? plan.name : '–'}. Units: kg (dumbbells = kg per hand; bodyweight exercises = added kg). "/side" = reps per arm/leg. Format: kg×reps.`);
    const st = deloadStatus(plan);
    lines.push(`Training week ${st.weekNo} of ${st.every} (deload every ${st.every}th week).`);
    lines.push('');
    const sessions = finishedSessions().filter((s) => s.startedAt >= since).reverse();
    for (const s of sessions) {
      const d = new Date(s.startedAt);
      const dur = s.endedAt ? Math.round((s.endedAt - s.startedAt) / 60000) : null;
      lines.push(`${d.toISOString().slice(0, 10)} ${s.workoutName}${s.mode !== 'normal' ? ' [' + s.mode + ']' : ''}${dur ? ' · ' + dur + ' min' : ''}${s.note ? ' · note: ' + s.note : ''}`);
      const sets = setsOfSession(s.id);
      const byEx = new Map();
      sets.forEach((x) => { if (!byEx.has(x.ex)) byEx.set(x.ex, []); byEx.get(x.ex).push(x); });
      for (const [exId, xs] of byEx) {
        const ex = exInfo(exId);
        const parts = xs.map((x) => {
          const val = fmtSet(x, ex);
          return x.kind === 'warmup' ? `(wu ${val})` : x.kind === 'drop' ? `drop ${val}` : val + (x.rir != null && x.rir !== '' ? ` @RIR${x.rir}` : '');
        });
        const exNote = s.exNotes && s.exNotes[exId];
        lines.push(`  - ${ex.name}${ex.perSide ? ' /side' : ''}: ${parts.join(', ')}${exNote ? ' — note: ' + exNote : ''}`);
      }
    }
    const cardio = DB.all('cardio').filter((c) => c.date >= since).sort((a, b) => a.date - b.date);
    if (cardio.length) {
      lines.push('');
      lines.push('Cardio:');
      cardio.forEach((c) => lines.push(`  - ${new Date(c.date).toISOString().slice(0, 10)} ${CARDIO_NAMES[c.kind] || c.kind}${c.km ? ' ' + c.km + ' km' : ''}${c.min ? ' ' + c.min + ' min' : ''}${c.note ? ' — ' + c.note : ''}`));
    }
    const ws = weeklySets();
    lines.push('');
    lines.push('Hard sets per muscle this week (direct = 1, indirect = 0.5): ' + Object.entries(window.MUSCLES).map(([k, n]) => `${n} ${Math.round((ws[k] || 0) * 10) / 10}`).join(', '));
    return lines.join('\n');
  }

  window.Logic = {
    fmtKg, fmtSet, fmtTarget, exInfo, unitOf, weekKey, weekStart, historyOf, finishedSessions, setsOfSession,
    compare, targetFor, weeklySets, deloadStatus, nextWorkout, sessionFeedback,
    toCSV, claudeSummary, CARDIO_NAMES, isWorking
  };
})();
