// Optional automatic sync through ONE file in a PRIVATE GitHub repository you own.
//
// How it stays safe:
//   1. Download the file, MERGE it into the local data (union by record id,
//      newer edit wins — see db.js). Nothing local is ever replaced by an older copy.
//   2. Upload the merged result with GitHub's "sha" check. If another device
//      uploaded in between, GitHub refuses (409/422); we simply start again at 1.
// So two devices can both log offline and both sync later: no duplicates, no lost sets.
//
// The token lives only on this device (IndexedDB 'sync' key), never in the backup file
// and never in the synced file.
(function () {
  const DEFAULT_API = 'https://api.github.com';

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

  function url(c) {
    const api = (c.api || DEFAULT_API).replace(/\/$/, '');
    const path = (c.path || 'edzes-data.json').split('/').map(encodeURIComponent).join('/');
    return `${api}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${path}`;
  }

  function headers(c, extra) {
    return Object.assign({
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + c.token,
      'X-GitHub-Api-Version': '2022-11-28'
    }, extra || {});
  }

  async function download(c) {
    const r = await fetch(url(c) + '?ref=' + encodeURIComponent(c.branch || 'main'), { headers: headers(c), cache: 'no-store' });
    if (r.status === 404) return { sha: null, data: null };
    if (r.status === 401 || r.status === 403) throw new Error('GitHub refused the token (check it has Contents: read and write on this repo, and has not expired).');
    if (!r.ok) throw new Error('GitHub download failed: HTTP ' + r.status);
    const j = await r.json();
    let text;
    if (j.content) text = dec(j.content);
    else { // files over 1 MB come without inline content
      const raw = await fetch(url(c) + '?ref=' + encodeURIComponent(c.branch || 'main'), { headers: headers(c, { Accept: 'application/vnd.github.raw+json' }), cache: 'no-store' });
      if (!raw.ok) throw new Error('GitHub download failed: HTTP ' + raw.status);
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
    if (r.status === 409 || r.status === 422) return { conflict: true };
    if (r.status === 401 || r.status === 403) throw new Error('GitHub refused the upload (token needs Contents: read and write).');
    if (!r.ok) throw new Error('GitHub upload failed: HTTP ' + r.status);
    const j = await r.json();
    return { sha: j.content && j.content.sha };
  }

  // Stable fingerprint of the synced content (ignores exportedAt).
  function fingerprint(snap) {
    if (!snap) return '';
    const recs = (snap.records || []).map((r) => r.id + ':' + (r.updatedAt || 0)).sort().join('|');
    return recs + '#' + ((snap.plan && snap.plan.updatedAt) || 0) + '#' + ((snap.settings && snap.settings.updatedAt) || 0);
  }

  let running = null;

  async function syncNow() {
    if (running) return running;
    running = (async () => {
      const c = cfg();
      if (!c || !c.owner || !c.repo || !c.token) return { skipped: 'not set up' };
      if (!navigator.onLine) return { skipped: 'offline' };
      let lastErr = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const remote = await download(c);
        let merged = { added: 0, updated: 0, planChanged: false };
        if (remote.data) merged = await DB.importSnapshot(remote.data);
        const snap = DB.snapshot();
        if (remote.data && fingerprint(remote.data) === fingerprint(snap)) {
          await DB.kvSet('dirty', false);
          await DB.kvSet('lastSync', Date.now());
          return { ok: true, ...merged, uploaded: false };
        }
        const up = await upload(c, snap, remote.sha);
        if (up.conflict) { lastErr = new Error('Another device synced at the same moment; retrying.'); continue; }
        await DB.kvSet('dirty', false);
        await DB.kvSet('lastSync', Date.now());
        return { ok: true, ...merged, uploaded: true };
      }
      throw lastErr || new Error('Sync failed after retries.');
    })();
    try { return await running; } finally { running = null; }
  }

  window.Sync = { syncNow, cfg, isSetUp: () => { const c = cfg(); return !!(c && c.owner && c.repo && c.token); }, fingerprint };
})();
