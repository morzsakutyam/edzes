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

  // Finished workouts, newest first. Exercise-snack days are left out unless asked for: they count
  // toward the weekly sets per muscle but never move the turn, the deload count or the targets.
  function finishedSessions(withSnacks) {
    return DB.all('session').filter((s) => s.endedAt && (withSnacks || !s.snack)).sort((a, b) => b.startedAt - a.startedAt);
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
      // unfinished workouts (e.g. one in progress on the other device, synced half-way) never count
      if (!sess || sess.deleted || sess.snack || !sess.endedAt) continue;
      sets.sort((a, b) => (a.n - b.n) || (a.at - b.at));
      out.push({ session: sess, sets, date: sess.startedAt });
    }
    return out.sort((a, b) => b.date - a.date);
  }

  // ---------- comparing two performances of one exercise ----------
  // The "main sets" are the working sets at the heaviest weight; lighter normal sets are back-off work.
  // Status: heavier main weight = up, lighter = down; same weight → more reps = up.
  // Fewer sets than last time is never called "better"; it is reported as fewer sets.
  // Big-drop warning (independent of the status):
  //   same main weight  → total reps on the main sets down by 20% or more;
  //   weight changed    → estimated strength of the best main set (Epley) down by 10% or more.
  //   (So 20×10 → 22.5×8 is NOT a drop: fewer reps after a weight increase is the plan.)
  function perfSummary(sets) {
    const kgs = sets.map((s) => Number(s.kg) || 0);
    const topKg = kgs.length ? Math.max(...kgs) : 0;
    const atTop = sets.filter((s) => (Number(s.kg) || 0) === topKg);
    const best = Math.max(0, ...atTop.map((s) => e1rm(s)));
    return { topKg, atTop, reps: atTop.map((s) => Number(s.reps) || 0), repsAtTop: sum(atTop.map((s) => s.reps)), total: sum(sets.map((s) => s.reps)), n: sets.length, nTop: atTop.length, best };
  }
  function e1rm(s) { const kg = Number(s.kg) || 0, r = Number(s.reps) || 0; return kg ? kg * (1 + r / 30) : r; }

  function compare(todaySets, lastSets) {
    if (!lastSets || !lastSets.length) return { status: 'first', text: 'First time logged' };
    const t = perfSummary(todaySets), l = perfSummary(lastSets);
    const fewer = t.nTop < l.nTop;
    const fewerTxt = fewer ? ` · ${t.nTop} main set${t.nTop === 1 ? '' : 's'} (was ${l.nTop})` : '';
    let bigDrop = false;
    if (t.topKg === l.topKg) {
      bigDrop = l.repsAtTop > 0 && (l.repsAtTop - t.repsAtTop) / l.repsAtTop >= 0.2;
    } else {
      bigDrop = l.best > 0 && (l.best - t.best) / l.best >= 0.1;
    }
    if (t.topKg > l.topKg) return { status: 'up', text: `Heavier: ${fmtKg(t.topKg)} kg (was ${fmtKg(l.topKg)})${fewerTxt}`, bigDrop };
    if (t.topKg < l.topKg) return { status: 'down', text: `Lighter: ${fmtKg(t.topKg)} kg (was ${fmtKg(l.topKg)})${fewerTxt}`, lighter: true, bigDrop };
    const n = Math.min(t.nTop, l.nTop);
    const perSetDiff = sum(t.reps.slice(0, n)) - sum(l.reps.slice(0, n)); // same sets compared
    if (fewer) {
      if (perSetDiff < 0) return { status: 'down', text: `${perSetDiff} reps on the sets done${fewerTxt}`, bigDrop };
      return { status: 'same', text: `Fewer sets than last time${fewerTxt}${perSetDiff > 0 ? `, +${perSetDiff} reps on those` : ''}`, bigDrop, fewer: true };
    }
    const diff = t.repsAtTop - l.repsAtTop;
    if (diff > 0) return { status: 'up', text: `+${diff} reps at ${fmtKg(t.topKg)} kg`, bigDrop };
    if (diff === 0) return { status: 'same', text: `Same as last time (${t.repsAtTop} reps)`, bigDrop };
    return { status: 'down', text: `${diff} reps vs last time`, bigDrop };
  }

  // ---------- targets: double progression ----------
  // Rule (muscle-gain doc, "double progression"): keep the weight until every
  // working set reaches the top of the rep range, then add one load step and
  // start again at the bottom of the range.
  // ---------- load steps ----------
  // Automatic: small step (1 kg) while the weight is under the threshold (15 kg), big step (2.5 kg) from there.
  // A fixed "step" on the plan item overrides both.
  function stepUp(kg, item, plan) {
    if (item && Number(item.step) > 0) return Number(item.step);
    const st = (plan && plan.settings) || {};
    const big = Number(st.loadStepKg) || 2.5, small = Number(st.smallLoadStepKg) || 0, below = Number(st.smallStepBelowKg) || 0;
    return small && (Number(kg) || 0) < below ? small : big;
  }
  function stepDown(kg, item, plan) {
    if (item && Number(item.step) > 0) return Number(item.step);
    const st = (plan && plan.settings) || {};
    const big = Number(st.loadStepKg) || 2.5, small = Number(st.smallLoadStepKg) || 0, below = Number(st.smallStepBelowKg) || 0;
    return small && (Number(kg) || 0) <= below ? small : big;
  }
  const r2 = (x) => Math.round(x * 100) / 100;

  // workoutId (optional): the workout the target is for. With progression off, that workout's own
  // last session is repeated. Sessions where the exercise had progression off (e.g. the X circuit)
  // never set the base for a progression-on target.
  function targetFor(item, plan, mode, excludeSessionId, workoutId) {
    const ex = exInfo(item.ex);
    const [rmin, rmax] = item.reps || [8, 12];
    let sets = Number(item.sets) || 3;
    if (mode === 'light' || mode === 'deload') sets = Math.max(1, Math.ceil(sets / 2));

    const histAll = historyOf(item.ex, excludeSessionId);
    const progOff = (h) => (h.session.cfg || []).some((c) => c.ex === item.ex && c.progression === false);
    let pool;
    if (item.progression === false) {
      const same = workoutId ? histAll.filter((h) => h.session.workoutId === workoutId) : [];
      pool = same.length ? same : histAll;
    } else {
      pool = histAll.filter((h) => !progOff(h));
    }
    // Light and deload sessions are shown as "last time" but never set the progression base.
    const hist = pool.filter((h) => (h.session.mode || 'normal') === 'normal');
    const shown = pool[0] || histAll[0];
    const last = hist[0]; // only a normal session is a progression base (audit 1.2)
    const res = { sets, kg: null, reps: [], hint: '', last: shown, lastText: '', ex, step: 0, rmin, rmax };

    const u = unitOf(ex);
    const easy = mode === 'light' ? 2 : mode === 'deload' ? 3 : 0; // reps in reserve for light / deload days
    if (!last) {
      const easyOnly = shown && pool.includes(shown); // only light/deload sessions so far
      if (shown) res.lastText = (easyOnly ? `Last (${shown.session.mode}): ` : 'Last (other workout): ') + shown.sets.map((s) => fmtSet(s, ex)).join(', ');
      res.kg = item.startKg != null && item.startKg !== '' ? Number(item.startKg) : (ex.load === 'bw' ? 0 : null);
      if (easyOnly) res.kg = perfSummary(shown.sets).topKg; // the weight is known; the reps of an easy day are not a base
      res.reps = Array(sets).fill(rmin);
      const rir = easy ? `stop ${easy}+ reps before failure (${mode === 'light' ? 'light day' : 'deload'})` : 'stop 0–2 reps before failure';
      if (easyOnly && !easy) { res.hint = `First normal session: same weight as the ${shown.session.mode} day, aim for ${rmin}–${rmax} ${u}, ${rir}.`; return res; }
      res.hint = ex.load === 'bw'
        ? `First time: bodyweight; add kg only if more than ${rmax} ${u} is easy. ${rir[0].toUpperCase() + rir.slice(1)}.`
        : `First time: choose a weight you can do for ${rmin}–${rmax} ${u}; ${rir}.`;
      return res;
    }

    const p = perfSummary(last.sets);
    res.lastText = 'Last: ' + shown.sets.map((s) => fmtSet(s, ex)).join(', ') + (shown !== last ? ` (${shown.session.mode})` : '');
    const lastKg = p.topKg;
    const atTop = p.atTop;
    const repsAt = (i) => Number((atTop[i] || atTop[atTop.length - 1]).reps) || rmin;

    if (mode === 'deload') {
      res.kg = lastKg;
      res.reps = Array(sets).fill(rmin);
      res.hint = 'Deload: same weight, half the sets, stop 3+ reps before failure.';
      return res;
    }
    if (mode === 'light') {
      res.kg = lastKg;
      res.reps = Array(sets).fill(Math.max(rmin, Math.min(rmax, repsAt(0) - 2)));
      res.hint = 'Light day: same weight, half the sets, stop 2 reps before failure. No records today.';
      return res;
    }

    if (item.progression === false) {
      res.kg = lastKg;
      res.reps = Array.from({ length: sets }, (_, i) => repsAt(i));
      res.hint = 'Progression off: repeat last time, adjust with − / +.';
      return res;
    }

    const plannedSets = Number(item.sets) || atTop.length;
    // Every planned working set done at the top weight, each at or above the top of the range.
    // (Lighter "back-off" sets don't count here — log those as drop sets.)
    const allTop = atTop.length >= plannedSets && atTop.slice(0, plannedSets).every((s) => Number(s.reps) >= rmax);
    const anyBelow = atTop.some((s) => Number(s.reps) < rmin);

    if (allTop) {
      if (ex.mode === 'time') {
        res.kg = lastKg;
        res.reps = Array(sets).fill(rmax);
        res.hint = `All sets at ${rmax} s: add weight or move to a harder version.`;
      } else {
        const step = stepUp(lastKg, item, plan);
        res.step = step;
        res.kg = r2(lastKg + step);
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

    // Two sessions in a row below the range at the same weight → one step lighter.
    // Bodyweight exercises: take the step off the ADDED kg (never below bodyweight).
    const prev = hist[1];
    const prevBelow = prev && perfSummary(prev.sets).topKg === lastKg && perfSummary(prev.sets).atTop.some((s) => Number(s.reps) < rmin);
    if (anyBelow && prevBelow && lastKg > 0) {
      const lower = Math.max(0, r2(lastKg - stepDown(lastKg, item, plan)));
      if (lower < lastKg && (ex.load === 'bw' || lower > 0)) {
        res.kg = lower;
        res.reps = Array(sets).fill(rmin);
        res.hint = ex.load === 'bw'
          ? `Below ${rmin} ${u} twice in a row → ${lower ? '+' + fmtKg(lower) + ' kg' : 'bodyweight only'} and build back up.`
          : `Below ${rmin} ${u} twice in a row → drop to ${fmtKg(lower)} kg and build back up.`;
        return res;
      }
    }

    // Same weight: the boxes show what was done last time (set by set); the hint gives the goal.
    res.kg = lastKg;
    const inc = ex.mode === 'time' ? 5 : 1;
    res.reps = Array.from({ length: sets }, (_, i) => repsAt(i));
    res.goal = Array.from({ length: sets }, (_, i) => Math.min(rmax, Math.max(rmin, repsAt(i) + inc)));
    let hint = anyBelow
      ? `Below ${rmin} ${u} last time: same weight, aim for at least ${rmin}.`
      : `Same weight, beat last time: +${inc} ${u === 's' ? 's' : 'rep'} per set (goal ${res.goal.join('/')}; top ${rmax} on every set).`;
    if (anyBelow && prevBelow && ex.load === 'bw' && lastKg === 0) hint = `Below ${rmin} ${u} twice in a row: use an easier version for a while (e.g. band-assisted or negatives), or a lower rep range.`;
    res.hint = hint;
    return res;
  }

  // ---------- weekly working sets per muscle (estimate) ----------
  // Normal working sets of normal and light sessions; warm-ups, drop sets and deload sessions excluded.
  function weeklySets(refDate = Date.now()) {
    const wk = weekKey(refDate);
    const counts = {};
    for (const s of DB.all('set')) {
      if (!isWorking(s)) continue;
      const sess = DB.get(s.sessionId);
      if (!sess || sess.deleted || sess.mode === 'deload') continue;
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

  // Exercises in the same swap group (Excel "Swap group": same muscle, same movement), for ⇄ when
  // the machine is taken. The exercise itself and hidden ones are left out.
  function swapGroup(exId) {
    const g = exInfo(exId).swap;
    if (!g) return [];
    return Object.values(EX()).filter((e) => e.swap === g && e.id !== exId && !e.hidden).map((e) => e.id);
  }

  // Muscles a workout works hard (for the Home screen: "what not to train when something is sore"):
  // [muscle, sets] with direct sets counted 1 and indirect 0.5, 3 sets or more, most first.
  // A tiny workout shows its top two.
  function mainMuscles(workout) {
    const total = {};
    for (const it of workout.items || []) {
      for (const [m, w] of Object.entries(exInfo(it.ex).muscles || {})) total[m] = (total[m] || 0) + (Number(it.sets) || 0) * w;
    }
    const sorted = Object.entries(total).sort((a, b) => b[1] - a[1]);
    const big = sorted.filter(([, v]) => v >= 3);
    return big.length ? big : sorted.slice(0, 2);
  }

  // ---------- rotation ----------
  // A plan can carry named turns (plan.rotations: [{ name, order: [workout ids] }]); the chosen one
  // (or plan.defaultRotation) sets the order. Without them: every workout except rotation:false.
  function activeRotation(plan, pick) {
    const rs = plan.rotations || [];
    if (!rs.length) return null;
    return rs.find((r) => r.name === pick) || rs.find((r) => r.name === plan.defaultRotation) || rs[0];
  }
  function rotationWorkouts(plan, pick) {
    const all = plan.workouts || [];
    const r = activeRotation(plan, pick);
    if (!r) return all.filter((w) => w.rotation !== false);
    return r.order.map((id) => all.find((w) => w.id === id)).filter(Boolean);
  }
  // Next workout in the turn: the one after the latest finished workout of this turn.
  // Workouts outside the turn (X, ATG, …) don't move it; switching turns continues from the last one done.
  function nextWorkout(plan, pick) {
    const all = plan.workouts || [];
    const ws = rotationWorkouts(plan, pick);
    if (!ws.length) return all[0] || null;
    const ids = new Set(ws.map((w) => w.id));
    const last = finishedSessions().find((s) => ids.has(s.workoutId));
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
    let downs = 0, ups = 0, downTwiceCount = 0;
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
      // The workout's own settings (saved with the session, also for a swapped variation), else the plan's.
      const item = (session.cfg || []).find((it) => it.ex === exId) || (workout && workout.items.find((it) => it.ex === exId)) || null;
      const rmax = item ? item.reps[1] : null;
      const lastNormal = hist.filter((h) => (h.session.mode || 'normal') === 'normal');
      const downTwice = session.mode === 'normal' && cmp.status === 'down' && lastNormal.length >= 2 && compare(lastNormal[0].sets, lastNormal[1].sets).status === 'down';
      if (downTwice) { flags.push('Lower two sessions in a row on this exercise. If others drop too, take a deload week early.'); downTwiceCount++; }
      else if (cmp.bigDrop && session.mode === 'normal') flags.push('Clearly below last time. Short sleep, a shift, or fatigue? If it happens again next session, take an easier week.');
      // stall: 3 most recent sessions (incl. today) without improvement
      const seq = [working, ...(hist.slice(0, 3).map((h) => h.sets))];
      if (seq.length >= 4 && session.mode === 'normal') {
        let improved = false;
        for (let i = 0; i < 3; i++) if (compare(seq[i], seq[i + 1]).status === 'up') improved = true;
        if (!improved) flags.push('No progress in 3 sessions: try the next harder variation, change the rep range, or check sleep/recovery.');
      }
      if (rmax && working[0] && Number(working[0].reps) >= rmax + 5 && ex.load !== 'bw') flags.push(`First set was ${working[0].reps} reps, well over ${rmax}: go up more than one step next time.`);
      // Next target (computed with today included)
      const next = item ? targetFor(item, plan, 'normal', null, session.workoutId) : null;
      items.push({ ex, cmp, flags, next, working, drops: all.filter((s) => s.kind === 'drop').length });
    }

    const sessionFlags = [];
    if (session.mode === 'normal') {
      const prevSession = finishedSessions().filter((s) => s.id !== session.id && s.startedAt < session.startedAt && s.mode === 'normal')[0];
      const rule = 'The research rule: take a deload week early (half the sets, 3+ reps in reserve).';
      if (prevSession && downs >= 2 && sessionFeedbackShallow(prevSession, plan).downs >= 2) sessionFlags.push('Two workouts in a row with 2+ exercises below last time. ' + rule);
      else if (downTwiceCount >= 2) sessionFlags.push(`${downTwiceCount} exercises lower two sessions in a row. ` + rule);
    }
    const planned = session.cfg ? sum(session.cfg.map((it) => it.sets)) : (workout ? sum(workout.items.map((it) => it.sets)) : null);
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

  // The weight last used on an exercise in a normal session with progression on (the X circuit and
  // other progression-off workouts never count). null = never logged that way.
  function currentKg(exId) {
    const h = historyOf(exId).find((x) => x.session.endedAt && (x.session.mode || 'normal') === 'normal' && !(x.session.cfg || []).some((c) => c.ex === exId && c.progression === false));
    return h ? perfSummary(h.sets).topKg : null;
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
    const sessions = finishedSessions(true).filter((s) => s.startedAt >= since).reverse();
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
    lines.push('Estimated working sets per muscle this week (direct = 1, indirect = 0.5; deload excluded): ' + Object.entries(window.MUSCLES).map(([k, n]) => `${n} ${Math.round((ws[k] || 0) * 10) / 10}`).join(', '));
    return lines.join('\n');
  }

  window.Logic = {
    fmtKg, fmtSet, fmtTarget, exInfo, unitOf, weekKey, weekStart, historyOf, finishedSessions, setsOfSession,
    compare, targetFor, stepUp, stepDown, weeklySets, currentKg, deloadStatus, nextWorkout, activeRotation, rotationWorkouts, mainMuscles, swapGroup, sessionFeedback,
    toCSV, claudeSummary, CARDIO_NAMES, isWorking
  };
})();
