// Automated checks of storage (js/db.js) and GitHub sync (js/sync.js) — no browser needed.
// Each simulated device runs the real db.js + sync.js in its own sandbox with a fake IndexedDB
// and its own (adjustable) clock; "GitHub" is an in-memory file with the real sha conflict rule.
// Run: node tools/test-sync.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const SRC = ['js/exercises.js', 'js/db.js', 'js/sync.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'));

let n = 0, failed = 0;
function check(name, cond, extra) {
  n++;
  if (cond) console.log('  ok   ' + name);
  else { failed++; console.log('  FAIL ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}

// ---------- fake IndexedDB (enough for db.js) ----------
function fakeIDB(dev) {
  const stores = { records: new Map(), kv: new Map() };
  const keyOf = { records: 'id', kv: 'k' };
  return {
    open() {
      const req = {};
      setTimeout(() => {
        req.result = {
          objectStoreNames: { contains: () => true },
          createObjectStore() {},
          transaction(name, mode) {
            const pending = [];
            const t = {
              objectStore: () => ({
                put: (v) => pending.push(() => stores[name].set(v[keyOf[name]], JSON.parse(JSON.stringify(v)))),
                clear: () => pending.push(() => stores[name].clear()),
                getAll() {
                  const r = {};
                  setTimeout(() => { r.result = [...stores[name].values()].map((v) => JSON.parse(JSON.stringify(v))); r.onsuccess && r.onsuccess(); });
                  return r;
                }
              })
            };
            setTimeout(() => {
              if (mode === 'readwrite' && dev.failWrites) { t.error = new Error('QuotaExceededError'); t.onabort && t.onabort(); return; }
              pending.forEach((f) => f());
              t.oncomplete && t.oncomplete();
            });
            return t;
          }
        };
        req.onsuccess && req.onsuccess();
      });
      return req;
    },
    stores
  };
}

// ---------- fake GitHub contents API ----------
const gh = { content: null, sha: null, puts: 0, putDelay: 0, onPut: null };
async function ghFetch(url, opts = {}) {
  const res = (status, body, headers = {}) => ({
    status, ok: status >= 200 && status < 300,
    headers: { get: (h) => headers[h.toLowerCase()] || null },
    json: async () => body, text: async () => JSON.stringify(body), clone() { return this; }
  });
  if (!/\/contents\//.test(url)) return res(200, { name: 'edzes-data' }); // repo check
  if ((opts.method || 'GET') === 'GET') return gh.content == null ? res(404, { message: 'Not Found' }) : res(200, { sha: gh.sha, content: gh.content });
  const body = JSON.parse(opts.body);
  if (gh.putDelay) await new Promise((r) => setTimeout(r, gh.putDelay));
  if (gh.onPut) { const f = gh.onPut; gh.onPut = null; await f(); }
  if ((body.sha || null) !== gh.sha) return res(409, { message: 'sha does not match' });
  gh.content = body.content; gh.sha = crypto.randomBytes(8).toString('hex'); gh.puts++;
  return res(200, { content: { sha: gh.sha } });
}
const remote = () => JSON.parse(Buffer.from(gh.content, 'base64').toString('utf8'));

// ---------- a simulated device ----------
async function device(name, clockOffsetMs = 0) {
  const dev = { failWrites: false, offset: clockOffsetMs };
  const RealDate = Date;
  class DevDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + dev.offset); }
    static now() { return RealDate.now() + dev.offset; }
  }
  const win = { validatePlan: (p) => p };
  const ctx = {
    window: win, console, Date: DevDate, Math, JSON, Object, Array, Number, String, Map, Set, Promise, Error, TypeError, RegExp,
    Uint8Array, TextEncoder, TextDecoder, setTimeout, clearTimeout,
    crypto: { getRandomValues: (a) => crypto.randomFillSync(a) },
    indexedDB: fakeIDB(dev),
    navigator: { onLine: true, storage: null },
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    fetch: ghFetch
  };
  vm.createContext(ctx);
  ctx.window.window = ctx.window;
  // db.js / sync.js refer to bare DB and assign window.DB / window.Sync
  vm.runInContext('var window = this.window;', ctx);
  SRC.forEach((code) => vm.runInContext(code, ctx));
  vm.runInContext('var DB = window.DB, Sync = window.Sync;', ctx);
  const DB = ctx.window.DB, Sync = ctx.window.Sync;
  await DB.init();
  await DB.kvSet('sync', { owner: 'me', repo: 'edzes-data', token: 'test-token', api: 'http://127.0.0.1:1/mockgh' });
  return { name, dev, DB, Sync, idb: ctx.indexedDB };
}
const setRec = (sid, reps, extra) => Object.assign({ type: 'set', sessionId: sid, ex: 'db-row', kg: 20, reps, n: 1, order: 0, kind: 'normal', at: Date.now() }, extra || {});

(async () => {
  console.log('Storage writes');
  {
    const a = await device('phone');
    const s = await a.DB.put({ type: 'session', workoutId: 'A', workoutName: 'A', mode: 'normal', startedAt: Date.now(), endedAt: null });
    a.dev.failWrites = true;
    let threw = false;
    try { await a.DB.put(setRec(s.id, 10)); } catch (e) { threw = true; }
    check('failed IndexedDB write → error is raised', threw);
    check('…and the set is NOT in memory (screen never shows unsaved data)', a.DB.all('set').length === 0, a.DB.all('set'));
    a.dev.failWrites = false;
    const ok = await a.DB.put(setRec(s.id, 10));
    a.dev.failWrites = true;
    try { await a.DB.put(Object.assign(a.DB.get(ok.id), { reps: 99 })); } catch (e) { /* expected */ }
    check('failed edit keeps the previous saved value', a.DB.get(ok.id).reps === 10, a.DB.get(ok.id));
    a.dev.failWrites = false;
    const copy = a.DB.get(ok.id); copy.reps = 55;
    check('reads are copies (changing one does not change stored data)', a.DB.get(ok.id).reps === 10);
    check('saved data is in IndexedDB', a.idb.stores.records.get(ok.id).reps === 10);
  }

  console.log('Import validation (stored XSS)');
  {
    const a = await device('phone');
    const evil = '<img src=x onerror=alert(1)>';
    const r = await a.DB.importSnapshot({
      format: 'edzes-backup', records: [
        { id: 'c1', type: 'cardio', kind: evil, km: evil, min: 30, date: 1, updatedAt: 5 },
        { id: 's1', type: 'session', workoutId: 'A', workoutName: 'A', mode: evil, startedAt: 1, endedAt: 2, updatedAt: 5 },
        { id: 'x1', type: 'set', sessionId: 's1', ex: 'db-row', kg: 20, reps: evil, updatedAt: 5 },
        { id: 'x2', type: 'set', sessionId: 's1', ex: 'db-row', kg: 20, reps: 10, kind: evil, updatedAt: 5 },
        { id: '<b>', type: 'set', sessionId: 's1', ex: 'db-row', kg: 20, reps: 10, updatedAt: 5 },
        { id: 'z1', type: 'weird', updatedAt: 5 }
      ]
    });
    const c = a.DB.get('c1'), s = a.DB.get('s1'), x2 = a.DB.get('x2');
    check('cardio type not in the known list → "other"; text km dropped', c && c.kind === 'other' && c.km === '', c);
    check('unknown session mode → "normal"', s && s.mode === 'normal', s);
    check('set with non-numeric reps is rejected', !a.DB.get('x1'));
    check('unknown set type → "normal"', x2 && x2.kind === 'normal', x2);
    check('bad id and unknown record type rejected', !a.DB.get('<b>') && !a.DB.get('z1') && r.rejected === 3, r);
    check('no stored string contains "<"', !JSON.stringify(a.DB.allRaw()).includes('<'));
  }

  console.log('Sync between two devices');
  {
    gh.content = null; gh.sha = null; gh.puts = 0;
    const phone = await device('phone');
    const pc = await device('pc');
    const s = await phone.DB.put({ type: 'session', workoutId: 'A', workoutName: 'A', mode: 'normal', startedAt: Date.now(), endedAt: Date.now() });
    const set1 = await phone.DB.put(setRec(s.id, 10));
    await phone.Sync.syncNow();
    await pc.Sync.syncNow();
    check('PC receives the phone\'s workout', pc.DB.get(set1.id) && pc.DB.get(set1.id).reps === 10);

    // same set edited on both before syncing, with the SAME timestamp (tie)
    const pa = phone.DB.get(set1.id), pb = pc.DB.get(set1.id);
    await phone.DB.put(Object.assign(pa, { reps: 12 }));
    await pc.DB.put(Object.assign(pb, { reps: 10.5 }));
    const tie = Math.max(phone.DB.get(set1.id).updatedAt, pc.DB.get(set1.id).updatedAt) + 10;
    // worst case: both edits carry the identical timestamp
    // direct injection of tied versions
    const vPhone = Object.assign(phone.DB.get(set1.id), { reps: 12, updatedAt: tie });
    const vPc = Object.assign(pc.DB.get(set1.id), { reps: 11, updatedAt: tie });
    await phone.DB.merge([vPc]); await pc.DB.merge([vPhone]);
    await phone.Sync.syncNow(); await pc.Sync.syncNow(); await phone.Sync.syncNow();
    const r1 = phone.DB.get(set1.id).reps, r2 = pc.DB.get(set1.id).reps;
    check('same-time edits on both devices → both end with the SAME value (no silent divergence)', r1 === r2, { phone: r1, pc: r2 });
    check('…and the other version is kept in the conflict log', (phone.DB.kvGet('conflictLog', []).length + pc.DB.kvGet('conflictLog', []).length) > 0);
  }

  console.log('Clock skew');
  {
    gh.content = null; gh.sha = null;
    const phone = await device('phone', 45 * 60000); // phone clock 45 min fast
    const pc = await device('pc', 0);
    const s = await phone.DB.put({ type: 'session', workoutId: 'A', workoutName: 'A', mode: 'normal', startedAt: Date.now(), endedAt: Date.now() });
    const x = await phone.DB.put(setRec(s.id, 8));
    await phone.Sync.syncNow();
    await pc.Sync.syncNow();
    // later, the user corrects the set on the PC (whose clock is 45 min "behind" the phone's stamp)
    await pc.DB.put(Object.assign(pc.DB.get(x.id), { reps: 9 }));
    await pc.Sync.syncNow();
    await phone.Sync.syncNow();
    check('edit made on the PC after seeing the phone\'s data wins, despite the phone clock being 45 min fast', phone.DB.get(x.id).reps === 9 && pc.DB.get(x.id).reps === 9, { phone: phone.DB.get(x.id).reps, pc: pc.DB.get(x.id).reps });
    await pc.DB.remove(x.id);
    await pc.Sync.syncNow(); await phone.Sync.syncNow();
    check('delete after seeing the data also wins (no resurrection)', !phone.DB.all('set').some((r) => r.id === x.id));
  }

  console.log('Change during a running sync');
  {
    gh.content = null; gh.sha = null;
    const phone = await device('phone');
    const s = await phone.DB.put({ type: 'session', workoutId: 'A', workoutName: 'A', mode: 'normal', startedAt: Date.now(), endedAt: Date.now() });
    await phone.DB.put(setRec(s.id, 10));
    let late;
    gh.onPut = async () => { late = await phone.DB.put(setRec(s.id, 7)); phone.Sync.syncNow(); }; // logged while the upload is in flight
    await phone.Sync.syncNow();
    check('a set logged during the upload is uploaded too (second pass)', remote().records.some((r) => r.id === late.id), remote().records.length);
    const pc = await device('pc');
    await pc.Sync.syncNow();
    check('…and reaches the other device', !!pc.DB.get(late.id));
  }

  console.log('Concurrent uploads');
  {
    gh.content = null; gh.sha = null;
    const phone = await device('phone'), pc = await device('pc');
    const s1 = await phone.DB.put({ type: 'session', workoutId: 'A', workoutName: 'A', mode: 'normal', startedAt: Date.now(), endedAt: Date.now() });
    const s2 = await pc.DB.put({ type: 'session', workoutId: 'B', workoutName: 'B', mode: 'normal', startedAt: Date.now(), endedAt: Date.now() });
    gh.putDelay = 20;
    await Promise.all([phone.Sync.syncNow(), pc.Sync.syncNow()]);
    gh.putDelay = 0;
    await phone.Sync.syncNow(); await pc.Sync.syncNow();
    const ids = remote().records.map((r) => r.id);
    check('both devices upload at the same moment → nothing lost', ids.includes(s1.id) && ids.includes(s2.id), ids);
    check('…no duplicates', new Set(ids).size === ids.length);
    check('content fingerprint notices a changed value with the same id', phone.Sync.fingerprint({ records: [{ id: 'a', reps: 1, updatedAt: 1 }] }) !== phone.Sync.fingerprint({ records: [{ id: 'a', reps: 2, updatedAt: 1 }] }));
  }

  console.log('Token safety');
  {
    const a = await device('phone');
    check('token is never in the backup / synced file', !JSON.stringify(a.DB.snapshot()).includes('test-token'));
    await a.DB.kvSet('sync', { owner: 'me', repo: 'r', token: 'test-token', api: 'https://evil.example.com' });
    let msg = '';
    try { await a.Sync.syncNow(); } catch (e) { msg = e.message; }
    check('token is refused for any API address other than api.github.com', /api\.github\.com/.test(msg), msg);
  }

  console.log(`\n${n - failed}/${n} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
