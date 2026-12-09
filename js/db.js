// Storage: IndexedDB on the device, plus an in-memory copy for fast reads.
//
// Every logged thing is a "record" with a unique id and an updatedAt time:
//   session  one workout            set  one logged set            cardio  one cardio entry
// Records are never overwritten by an older copy and never physically removed:
// deleting sets deleted:true (a "tombstone"), so a delete also syncs.
// Merging two copies (import, GitHub sync) = union by id, newer updatedAt wins.
// That is why merging can never create duplicates or lose a set.
(function () {
  const DB_NAME = 'edzes';
  const DB_VERSION = 1;
  let idb = null;
  const mem = { records: new Map(), kv: new Map() };

  function uid() {
    const r = crypto.getRandomValues(new Uint8Array(8));
    return Date.now().toString(36) + '-' + Array.from(r, (b) => b.toString(16).padStart(2, '0')).join('');
  }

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

  function tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
      const t = idb.transaction(store, mode);
      const s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  function getAll(store) {
    return new Promise((resolve, reject) => {
      const req = idb.transaction(store, 'readonly').objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  const DB = {
    uid,

    async init() {
      idb = await open();
      (await getAll('records')).forEach((r) => mem.records.set(r.id, r));
      (await getAll('kv')).forEach((e) => mem.kv.set(e.k, e.v));
      // Ask the browser to keep our data even when storage is tight.
      try {
        if (navigator.storage && navigator.storage.persist) {
          const persisted = await navigator.storage.persisted();
          if (!persisted) await navigator.storage.persist();
        }
      } catch (e) { /* not supported: fine */ }
      if (!mem.kv.get('deviceId')) await DB.kvSet('deviceId', uid());
    },

    // ---- records ----
    get(id) { return mem.records.get(id); },

    all(type, includeDeleted = false) {
      const out = [];
      for (const r of mem.records.values()) {
        if (type && r.type !== type) continue;
        if (!includeDeleted && r.deleted) continue;
        out.push(r);
      }
      return out;
    },

    allRaw() { return Array.from(mem.records.values()); },

    async put(rec) {
      if (!rec.id) rec.id = uid();
      rec.updatedAt = Math.max(Date.now(), (rec.updatedAt || 0) + 1);
      mem.records.set(rec.id, rec);
      await tx('records', 'readwrite', (s) => s.put(rec));
      DB.markDirty();
      return rec;
    },

    async putMany(recs) {
      const now = Date.now();
      for (const rec of recs) {
        if (!rec.id) rec.id = uid();
        rec.updatedAt = Math.max(now, (rec.updatedAt || 0) + 1);
        mem.records.set(rec.id, rec);
      }
      await tx('records', 'readwrite', (s) => recs.forEach((r) => s.put(r)));
      DB.markDirty();
    },

    async remove(id) { // soft delete
      const r = mem.records.get(id);
      if (!r) return;
      r.deleted = true;
      await DB.put(r);
    },

    // Merge records from elsewhere. Newer updatedAt wins; ties keep the local copy.
    async merge(incoming) {
      let added = 0, updated = 0;
      const toWrite = [];
      for (const r of incoming || []) {
        if (!r || !r.id || !r.type) continue;
        const local = mem.records.get(r.id);
        if (!local) { added++; toWrite.push(r); }
        else if ((r.updatedAt || 0) > (local.updatedAt || 0)) { updated++; toWrite.push(r); }
      }
      if (toWrite.length) {
        toWrite.forEach((r) => mem.records.set(r.id, r));
        await tx('records', 'readwrite', (s) => toWrite.forEach((r) => s.put(r)));
      }
      return { added, updated };
    },

    // ---- key/value (plan, settings, active workout, sync config) ----
    kvGet(k, dflt) { return mem.kv.has(k) ? mem.kv.get(k) : dflt; },
    async kvSet(k, v) {
      mem.kv.set(k, v);
      await tx('kv', 'readwrite', (s) => s.put({ k, v }));
    },

    markDirty() { mem.kv.set('dirty', true); },

    async wipeAll() {
      mem.records.clear(); mem.kv.clear();
      await tx('records', 'readwrite', (s) => s.clear());
      await tx('kv', 'readwrite', (s) => s.clear());
    },

    // Full snapshot used for backup files and for GitHub sync.
    snapshot() {
      return {
        format: 'edzes-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        plan: DB.kvGet('plan', null),
        settings: DB.kvGet('settings', null),
        records: DB.allRaw().slice().sort((a, b) => (a.id < b.id ? -1 : 1))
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
      if (snap.plan && (!localPlan || (snap.plan.updatedAt || 0) > (localPlan.updatedAt || 0))) {
        await DB.kvSet('plan', snap.plan);
        planChanged = true;
      }
      const localSet = DB.kvGet('settings', null);
      if (snap.settings && (!localSet || (snap.settings.updatedAt || 0) > (localSet.updatedAt || 0))) {
        await DB.kvSet('settings', snap.settings);
      }
      return { ...res, planChanged };
    }
  };

  window.DB = DB;
})();
