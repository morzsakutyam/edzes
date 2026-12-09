// Optional automatic sync through ONE file in a PRIVATE GitHub repository you own.
//
// One sync pass:
//   1. Download the file and MERGE it into the local data (db.js: validated, union by id,
//      deterministic winner for same-record edits, losers kept in the conflict log).
//   2. If the merged local data differs in CONTENT from the file, upload it with GitHub's
//      "sha" check. If another device uploaded in between, GitHub refuses; start again at 1.
//   3. If anything was logged on this device while the pass was running, run another pass.
//      Only when a pass finishes with no new local changes is the device "synced".
//
// The token lives only on this device (IndexedDB 'sync' key), never in the backup file
// or the synced file, and is only ever sent to api.github.com.
(function () {
  const DEFAULT_API = 'https://api.github.com';
  // Token may only go to GitHub (or to this PC for the local test server).
  const API_OK = /^(https:\/\/api\.github\.com|http:\/\/(localhost|127\.0\.0\.1):\d+\/mockgh)$/;

  function cfg() { return DB.kvGet('sync', null); }

  function enc(str) { // UTF-8 → base64
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function dec(b64) { // base64 → UTF-8
    const bin = atob(b64.replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function apiBase(c) {
    const api = (c.api || DEFAULT_API).replace(/\/$/, '');
    if (!API_OK.test(api)) throw new Error('The API address must be https://api.github.com.');
    return api;
  }

  function url(c) {
    const path = (c.path || 'edzes-data.json').split('/').map(encodeURIComponent).join('/');
    return `${apiBase(c)}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${path}`;
  }

  function headers(c, extra) {
    return Object.assign({
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + c.token,
      'X-GitHub-Api-Version': '2022-11-28'
    }, extra || {});
  }

  async function explain(r, what) {
    let msg = '';
    try { msg = (await r.clone().json()).message || ''; } catch (e) { /* ignore */ }
    if (r.status === 401) return new Error('GitHub refused the token (wrong or expired). Make a new one: README → Sync setup.');
    if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') return new Error('GitHub rate limit reached — sync will work again in a while.');
    if (r.status === 403) return new Error('The token has no access to this repository (needs Contents: read and write on it).');
    if (r.status === 404) return new Error('Repository not found — check the user and repo name, and that the token includes this repo.');
    return new Error(`GitHub ${what} failed (HTTP ${r.status}${msg ? ': ' + msg : ''}).`);
  }

  async function download(c) {
    const r = await fetch(url(c) + '?ref=' + encodeURIComponent(c.branch || 'main'), { headers: headers(c), cache: 'no-store' });
    if (r.status === 404) {
      // 404 = no data file yet (first sync) OR wrong repo. Tell them apart by asking for the repo.
      const repo = await fetch(`${apiBase(c)}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`, { headers: headers(c), cache: 'no-store' });
      if (!repo.ok) throw await explain(repo, 'repository check');
      return { sha: null, data: null };
    }
    if (!r.ok) throw await explain(r, 'download');
    const j = await r.json();
    let text;
    if (j.content) text = dec(j.content);
    else { // files over 1 MB come without inline content
      const raw = await fetch(url(c) + '?ref=' + encodeURIComponent(c.branch || 'main'), { headers: headers(c, { Accept: 'application/vnd.github.raw+json' }), cache: 'no-store' });
      if (!raw.ok) throw await explain(raw, 'download');
      text = await raw.text();
    }
    return { sha: j.sha, data: JSON.parse(text) };
  }

  async function upload(c, snap, sha) {
    const body = {
      message: 'Edzés sync ' + new Date().toISOString(),
      content: enc(JSON.stringify(snap, null, 1)),
      branch: c.branch || 'main'
    };
    if (sha) body.sha = sha;
    const r = await fetch(url(c), { method: 'PUT', headers: headers(c, { 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
    if (r.status === 409) return { conflict: true };
    if (r.status === 422) {
      let msg = '';
      try { msg = (await r.clone().json()).message || ''; } catch (e) { /* ignore */ }
      if (/sha/i.test(msg)) return { conflict: true }; // file appeared/changed since our download
      throw await explain(r, 'upload');
    }
    if (!r.ok) throw await explain(r, 'upload');
    const j = await r.json();
    return { sha: j.content && j.content.sha };
  }

  // Content fingerprint: every record's full content (incl. deleted), plus plan and settings.
  function fingerprint(snap) {
    if (!snap) return '';
    const recs = (snap.records || []).slice().sort((a, b) => (a.id < b.id ? -1 : 1));
    return DB.canon({ r: recs, p: snap.plan || null, s: snap.settings || null });
  }

  let running = null;
  let again = false;

  async function onePass(c) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const remote = await download(c);
      let merged = { added: 0, updated: 0, conflicts: 0, planChanged: false };
      if (remote.data) merged = await DB.importSnapshot(remote.data);
      const genAtSnapshot = DB.gen();
      const snap = DB.snapshot();
      if (remote.data && fingerprint(remote.data) === fingerprint(snap)) return { ...merged, uploaded: false, genAtSnapshot };
      const up = await upload(c, snap, remote.sha);
      if (up.conflict) continue; // someone else uploaded: download, merge, try again
      return { ...merged, uploaded: true, genAtSnapshot };
    }
    throw new Error('Another device kept syncing at the same time; try again in a moment.');
  }

  async function syncNow() {
    if (running) { again = true; return running; }
    running = (async () => {
      const c = cfg();
      if (!c || !c.owner || !c.repo || !c.token) return { skipped: 'not set up' };
      if (!navigator.onLine) return { skipped: 'offline' };
      const total = { ok: true, added: 0, updated: 0, conflicts: 0, planChanged: false, uploaded: false };
      for (let pass = 0; pass < 5; pass++) {
        again = false;
        const r = await onePass(c);
        total.added += r.added; total.updated += r.updated; total.conflicts += r.conflicts || 0;
        total.planChanged = total.planChanged || r.planChanged; total.uploaded = total.uploaded || r.uploaded;
        if (!again && DB.gen() === r.genAtSnapshot) {
          await DB.kvSet('lastSync', Date.now());
          return total;
        }
      }
      return total; // still changing after 5 passes: the next trigger will pick it up
    })();
    try { return await running; } finally { running = null; }
  }

  window.Sync = { syncNow, cfg, isSetUp: () => { const c = cfg(); return !!(c && c.owner && c.repo && c.token); }, fingerprint };
})();
