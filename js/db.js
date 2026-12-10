// Storage: IndexedDB on the device, plus an in-memory copy for fast reads.
//
// Every logged thing is a "record" with a unique id:
//   session  one workout            set  one logged set            cardio  one cardio entry
// Deleting sets deleted:true (a "tombstone"), so a delete also syncs.
//
// Safety rules (v1.1, after the external audit):
//  * Write-first: a change reaches the in-memory copy only after IndexedDB has committed it.
//    Reads return copies, so a failed write can never leave the screen showing unsaved data.
//  * Edit stamps are a "hybrid logical clock": stamp = max(device clock, newest stamp ever seen + 1).
//    An edit made after seeing another device's data therefore always wins over that data,
//    even if the two devices' clocks disagree.
//  * Two edits of the same record that did not see each other: higher stamp wins, then the
//    device id breaks a tie, so every device picks the same winner. The losing version is
//    kept in a conflict log (Settings shows it) — nothing disappears silently.
//  * Imported/synced records are validated field by field before they are stored.
(function () {
  const DB_NAME = 'edzes';
  const DB_VERSION = 1;
  let idb = null;
  const mem = { records: new Map(), kv: new Map() };
  let clock = 0;   // newest stamp seen
  let gen = 0;     // local change counter (used by sync to notice changes made during a sync)

  const copy = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

  function uid() {
    const r = crypto.getRandomValues(new Uint8Array(8));
    return Date.now().toString(36) + '-' + Array.from(r, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function stamp() {
    clock = Math.max(Date.now(), clock + 1);
    return clock;
  }
  function see(t) { if (Number.isFinite(t) && t > clock) clock = t; }

  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // Resolves only after the transaction has committed.
  function tx(store, fn) {
    return new Promise((resolve, reject) => {
      const t = idb.transaction(store, 'readwrite');
      fn(t.objectStore(store));
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error || new Error('Saving failed'));
      t.onabort = () => reject(t.error || new Error('Saving was aborted (storage full?)'));
    });
  }

  function getAll(store) {
    return new Promise((resolve, reject) => {
      const req = idb.transaction(store, 'readonly').objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // ---------------- validation of records coming from files / sync ----------------
  const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;
  const num = (v) => (v === '' || v == null ? '' : (Number.isFinite(Number(v)) ? Number(v) : null));
  const str = (v, max = 500) => (v == null ? '' : String(v).slice(0, max));
  const time = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);

  function clean(r) {
    if (!r || typeof r !== 'object' || !ID_RE.test(String(r.id || ''))) return null;
    const base = { id: String(r.id), type: r.type, updatedAt: time(r.updatedAt) || 0, dev: str(r.dev, 40) };
    if (r.deleted) base.deleted = true;
    if (r.type === 'set') {
      const kg = num(r.kg), reps = num(r.reps), n = num(r.n), order = num(r.order), rir = num(r.rir);
      if (kg === null || reps === null || !ID_RE.test(String(r.sessionId || '')) || !/^[a-z0-9-]{1,60}$/.test(String(r.ex || ''))) return null;
      return Object.assign(base, {
        sessionId: String(r.sessionId), ex: String(r.ex), kg: kg === '' ? 0 : kg, reps: reps === '' ? 0 : reps,
        n: n || 0, order: order || 0, kind: ['normal', 'warmup', 'drop'].includes(r.kind) ? r.kind : 'normal',
        rir: rir === '' || rir === null ? null : rir, at: time(r.at) || 0
      });
    }
    if (r.type === 'session') {
      const cfg = Array.isArray(r.cfg) ? r.cfg.filter((c) => c && /^[a-z0-9-]{1,60}$/.test(String(c.ex || ''))).map((c) => ({
        ex: String(c.ex), sets: num(c.sets) || 3,
        reps: Array.isArray(c.reps) ? [num(c.reps[0]) || 8, num(c.reps[1]) || 12] : [8, 12],
        progression: c.progression !== false, step: num(c.step) || undefined
      })) : undefined;
      const exNotes = {};
      if (r.exNotes && typeof r.exNotes === 'object') for (const [k, v] of Object.entries(r.exNotes)) if (/^[a-z0-9-]{1,60}$/.test(k)) exNotes[k] = str(v);
      return Object.assign(base, {
        workoutId: str(r.workoutId, 60), workoutName: str(r.workoutName, 120), planId: str(r.planId, 80),
        mode: ['normal', 'light', 'deload'].includes(r.mode) ? r.mode : 'normal',
        startedAt: time(r.startedAt) || 0, endedAt: time(r.endedAt), note: str(r.note, 2000), exNotes, cfg,
        snack: r.snack ? true : undefined // "exercise snacks" day log: counts toward weekly sets, never sets targets
      });
    }
    if (r.type === 'cardio') {
      const km = num(r.km), min = num(r.min);
      return Object.assign(base, {
        kind: ['4x4', 'easy', 'long', 'other'].includes(r.kind) ? r.kind : 'other',
        km: km === null ? '' : km, min: min === null ? '' : min, date: time(r.date) || 0, note: str(r.note, 500)
      });
    }
    return null;
  }

  // Does `a` win over `b`? Higher stamp, then device id as a fixed tie-breaker.
  function wins(a, b) {
    if ((a.updatedAt || 0) !== (b.updatedAt || 0)) return (a.updatedAt || 0) > (b.updatedAt || 0);
    return String(a.dev || '') > String(b.dev || '');
  }

  // Canonical text of a record (sorted keys) — used to see whether two copies really differ.
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }

  const DB = {
    uid, stamp, canon, clean,
    gen: () => gen,

    async init() {
      idb = await open();
      (await getAll('records')).forEach((r) => { mem.records.set(r.id, r); see(r.updatedAt); });
      (await getAll('kv')).forEach((e) => mem.kv.set(e.k, e.v));
      ['plan', 'settings'].forEach((k) => { const v = mem.kv.get(k); if (v) see(v.updatedAt); });
      try {
        if (navigator.storage && navigator.storage.persist) {
          const persisted = await navigator.storage.persisted();
          if (!persisted) await navigator.storage.persist();
        }
      } catch (e) { /* not supported: fine */ }
      if (!mem.kv.get('deviceId')) await DB.kvSet('deviceId', uid());
    },

    // ---- records (reads return copies) ----
    get(id) { return copy(mem.records.get(id)); },

    all(type, includeDeleted = false) {
      const out = [];
      for (const r of mem.records.values()) {
        if (type && r.type !== type) continue;
        if (!includeDeleted && r.deleted) continue;
        out.push(Object.assign({}, r));
      }
      return out;
    },

    allRaw() { return Array.from(mem.records.values(), (r) => copy(r)); },

    async put(rec) {
      return (await DB.putMany([rec]))[0];
    },

    async putMany(recs) {
      const dev = mem.kv.get('deviceId') || '';
      const out = recs.map((r) => Object.assign(copy(r), { id: r.id || uid(), updatedAt: stamp(), dev }));
      await tx('records', (s) => out.forEach((r) => s.put(r)));
      out.forEach((r) => mem.records.set(r.id, r));
      gen++;
      mem.kv.set('dirty', true);
      return out.map(copy);
    },

    async remove(id) { // soft delete
      const r = mem.records.get(id);
      if (!r) return;
      await DB.put(Object.assign(copy(r), { deleted: true }));
    },

    // Merge records from elsewhere. Returns counts; losing versions of real conflicts are logged.
    async merge(incoming) {
      let added = 0, updated = 0, rejected = 0;
      const toWrite = [];
      const conflicts = [];
      for (const raw of incoming || []) {
        const r = clean(raw);
        if (!r) { rejected++; continue; }
        see(r.updatedAt);
        const local = mem.records.get(r.id);
        if (!local) { added++; toWrite.push(r); continue; }
        if (canon(Object.assign({}, local, { updatedAt: 0, dev: '' })) === canon(Object.assign({}, r, { updatedAt: 0, dev: '' }))) {
          if (wins(r, local)) toWrite.push(r); // same content, just align stamps
          continue;
        }
        if (wins(r, local)) {
          updated++; toWrite.push(r);
          if (local.dev && r.dev && local.dev !== r.dev) conflicts.push({ at: Date.now(), kept: r, replaced: copy(local) });
        } else if (local.dev && r.dev && local.dev !== r.dev) {
          conflicts.push({ at: Date.now(), kept: copy(local), replaced: r });
        }
      }
      if (toWrite.length) {
        await tx('records', (s) => toWrite.forEach((r) => s.put(r)));
        toWrite.forEach((r) => mem.records.set(r.id, r));
      }
      if (conflicts.length) {
        const log = (mem.kv.get('conflictLog') || []).concat(conflicts).slice(-100);
        await DB.kvSet('conflictLog', log);
      }
      return { added, updated, rejected, conflicts: conflicts.length };
    },

    // ---- key/value (plan, settings, active workout, sync config) ----
    kvGet(k, dflt) { return mem.kv.has(k) ? copy(mem.kv.get(k)) : dflt; },
    async kvSet(k, v) {
      const val = copy(v);
      await tx('kv', (s) => s.put({ k, v: val }));
      mem.kv.set(k, val);
      if (k === 'plan' || k === 'settings') gen++;
    },

    async wipeAll() {
      await tx('records', (s) => s.clear());
      await tx('kv', (s) => s.clear());
      mem.records.clear(); mem.kv.clear();
    },

    // Full snapshot used for backup files and for GitHub sync (never contains the sync token).
    snapshot() {
      return {
        format: 'edzes-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        plan: DB.kvGet('plan', null),
        settings: DB.kvGet('settings', null),
        records: DB.allRaw().sort((a, b) => (a.id < b.id ? -1 : 1))
      };
    },

    // Import a snapshot (backup file or synced file). Returns counts.
    async importSnapshot(snap) {
      if (!snap || snap.format !== 'edzes-backup' || !Array.isArray(snap.records)) {
        throw new Error('This is not an Edzés backup file.');
      }
      const res = await DB.merge(snap.records);
      let planChanged = false;
      const localPlan = DB.kvGet('plan', null);
      if (snap.plan && typeof snap.plan === 'object') {
        see(snap.plan.updatedAt);
        if (!localPlan || (Number(snap.plan.updatedAt) || 0) > (localPlan.updatedAt || 0)) {
          const plan = window.validatePlan ? window.validatePlan(copy(snap.plan)) : copy(snap.plan); // throws on a bad plan
          plan.updatedAt = Number(snap.plan.updatedAt) || 0;
          await DB.kvSet('plan', plan);
          planChanged = true;
        }
      }
      const localSet = DB.kvGet('settings', null);
      if (snap.settings && typeof snap.settings === 'object') {
        see(snap.settings.updatedAt);
        if (!localSet || (Number(snap.settings.updatedAt) || 0) > (localSet.updatedAt || 0)) {
          const allowed = ['perExerciseFeedback', 'askRir', 'timerSound', 'wakeLock', 'autoTimer', 'restEachExercise'];
          const s = { updatedAt: Number(snap.settings.updatedAt) || 0 };
          allowed.forEach((k) => { if (k in snap.settings) s[k] = !!snap.settings[k]; });
          const bc = Number(snap.settings.beepCount);
          if (Number.isFinite(bc) && bc >= 1 && bc <= 20) s.beepCount = Math.round(bc);
          if (typeof snap.settings.rotation === 'string') s.rotation = snap.settings.rotation.slice(0, 40);
          await DB.kvSet('settings', s);
        }
      }
      return Object.assign({}, res, { planChanged });
    }
  };

  window.DB = DB;
})();
