// Google sign-in and backup to a hidden Lionfill folder in the person's own Google Drive.
// Lionfill can only see that folder (drive.appdata), never the rest of Drive.
//
// What's in the folder:
//   lionfill-data.json   everything except resume files (format version 1, can grow)
//   resume-<id>          one file per resume, named by a fingerprint of its contents, so each file is stored once
// Nothing in the folder is ever deleted, except by "Delete my backup".

const LFDrive = (() => {
  const API = 'https://www.googleapis.com/drive/v3/files';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  const DATA_NAME = 'lionfill-data.json';
  const DATA_KEYS = ['profile', 'custom', 'settings', 'baseResume', 'applications', 'baseHistory', 'hiddenSites', 'presetsV1', 'account'];

  // ---------- Sign-in ----------
  function getToken(interactive) {
    return new Promise((resolve, reject) => {
      chrome.identity.getAuthToken({ interactive }, (t) => {
        const err = chrome.runtime.lastError;
        if (err || !t) return reject(new Error(err ? err.message : 'Not signed in'));
        resolve(typeof t === 'string' ? t : t.token);
      });
    });
  }
  const dropToken = (t) => new Promise((r) => chrome.identity.removeCachedAuthToken({ token: t }, r));

  // Calls Google with the token; if Google says the token expired, get a fresh one once
  async function call(url, opts = {}, interactive = false) {
    let token = await getToken(interactive);
    for (let i = 0; i < 2; i++) {
      const res = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + token } });
      if (res.status === 401 && i === 0) { await dropToken(token); token = await getToken(interactive); continue; }
      if (!res.ok) throw new Error('Google said ' + res.status + ': ' + (await res.text()).slice(0, 200));
      return res;
    }
  }

  async function state() { return (await chrome.storage.local.get('google')).google || {}; }
  async function setState(patch) {
    const g = { ...(await state()), ...patch };
    await chrome.storage.local.set({ google: g });
    return g;
  }

  // ---------- Files in the hidden folder ----------
  async function listFiles() {
    const out = [];
    let pageToken = '';
    do {
      const q = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', fields: 'nextPageToken,files(id,name,appProperties,modifiedTime)' });
      if (pageToken) q.set('pageToken', pageToken);
      const j = await (await call(API + '?' + q)).json();
      out.push(...(j.files || []));
      pageToken = j.nextPageToken || '';
    } while (pageToken);
    return out;
  }
  async function createFile(name, appProperties, body, mime) {
    const boundary = 'lionfill' + Math.random().toString(36).slice(2);
    const meta = JSON.stringify({ name, parents: ['appDataFolder'], appProperties });
    const blob = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`, body, `\r\n--${boundary}--`]);
    return (await call(UPLOAD + '?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: blob })).json();
  }
  async function updateFile(id, body, mime) {
    return call(UPLOAD + '/' + id + '?uploadType=media', { method: 'PATCH', headers: { 'Content-Type': mime }, body });
  }
  const download = async (id) => call(API + '/' + id + '?alt=media');

  const dataUrlToBytes = (u) => Uint8Array.from(atob(String(u).split(',')[1] || ''), (c) => c.charCodeAt(0));
  async function bytesToDataUrl(buf, mime) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return `data:${mime};base64,${btoa(bin)}`;
  }

  // ---------- Back up ----------
  let running = null;
  function backup() { return (running ||= doBackup().finally(() => { running = null; })); }
  async function doBackup() {
    const g = await state();
    if (!g.signedIn) return { skipped: true };
    try {
      const st = await chrome.storage.local.get([...DATA_KEYS, 'resumes']);
      const resumes = st.resumes || {};
      const files = await listFiles();
      const have = new Set(files.filter((f) => f.appProperties && f.appProperties.lfid).map((f) => f.appProperties.lfid));
      // Which resume files to keep in Drive: every Base ever set, or every resume ("All resumes")
      const mode = (st.settings && st.settings.backupResumes) === 'all' ? 'all' : 'base';
      const baseIds = new Set((st.baseHistory || []).map((b) => b.id));
      for (const [id, r] of Object.entries(resumes)) {
        if (have.has(id) || !r.dataUrl) continue; // already backed up: never upload twice
        if (mode === 'base' && !(baseIds.has(id) || r.kind === 'base')) continue;
        const mime = (String(r.dataUrl).match(/^data:([^;]+)/) || [])[1] || r.type || 'application/pdf';
        await createFile('resume-' + id, { lfid: id, lfname: String(r.name || '').slice(0, 100), lfkind: r.kind || '' }, dataUrlToBytes(r.dataUrl), mime);
      }
      // Everything else, without the files themselves
      const data = { lionfill: 1, savedAt: new Date().toISOString() };
      for (const k of DATA_KEYS) if (k in st) data[k] = st[k];
      if (data.baseResume) { const { dataUrl, ...rest } = data.baseResume; data.baseResume = rest; }
      data.resumeIndex = Object.fromEntries(Object.entries(resumes).map(([id, r]) => [id, { name: r.name, kind: r.kind, added: r.added, type: r.type }]));
      const body = JSON.stringify(data);
      const existing = files.find((f) => f.name === DATA_NAME);
      if (existing) await updateFile(existing.id, body, 'application/json');
      else await createFile(DATA_NAME, { lfdata: '1' }, body, 'application/json');
      await setState({ lastBackup: Date.now(), error: '' });
      return { ok: true };
    } catch (e) {
      await setState({ error: e.message });
      return { error: e.message };
    }
  }

  // ---------- Bring a backup into this browser (merge, never lose local data) ----------
  async function restoreMerge() {
    const files = await listFiles();
    const dataFile = files.find((f) => f.name === DATA_NAME);
    if (!dataFile) return { found: false };
    const remote = await (await download(dataFile.id)).json();
    const local = await chrome.storage.local.get([...DATA_KEYS, 'resumes']);
    const out = {};
    // Merged box by box: a box filled in this browser wins, an empty one keeps the backup's value (never blanks anything)
    const filled = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
    const mergeObj = (r, l) => { const o = { ...(r || {}) }; for (const [k, v] of Object.entries(l || {})) if (filled(v)) o[k] = v; return o; };
    if (remote.profile || local.profile) out.profile = mergeObj(remote.profile, local.profile);
    if (remote.presetsV1 || local.presetsV1) out.presetsV1 = mergeObj(remote.presetsV1, local.presetsV1);
    // Saved answers: both lists, one per question (this browser's answer wins)
    if (remote.custom || local.custom) {
      const byQ = new Map();
      for (const c of [...(remote.custom || []), ...(local.custom || [])]) if (c && c.q) byQ.set(String(c.q).trim().toLowerCase(), c);
      out.custom = [...byQ.values()];
    }
    if (!filled(local.hiddenSites) && filled(remote.hiddenSites)) out.hiddenSites = remote.hiddenSites; // a site shown again here stays shown
    if (remote.settings) out.settings = { ...remote.settings, ...(local.settings || {}) };
    // Same person on a new laptop: keep their original Lionfill id so they aren't counted twice
    if (remote.account && remote.account.id) {
      const la = local.account || {};
      out.account = { ...mergeObj(remote.account, la), id: remote.account.id, sentHash: la.id === remote.account.id ? la.sentHash : null };
      // This browser had already signed up under a new number: that extra sign-up row gets removed from the sheet
      if (la.id && la.id !== remote.account.id && la.sentHash) out.account.replaces = la.id;
    }
    // Applications and Base history: join both lists (same application = same id)
    const apps = new Map((remote.applications || []).map((a) => [a.id || a.url + a.date, a]));
    for (const a of local.applications || []) apps.set(a.id || a.url + a.date, a);
    out.applications = [...apps.values()].sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
    const hist = new Map((remote.baseHistory || []).map((b) => [b.id + ':' + b.from, b]));
    for (const b of local.baseHistory || []) hist.set(b.id + ':' + b.from, b);
    out.baseHistory = [...hist.values()].sort((x, y) => x.from - y.from);
    // Resume files: download the ones this browser doesn't have
    const resumes = { ...(local.resumes || {}) };
    for (const f of files) {
      const id = f.appProperties && f.appProperties.lfid;
      if (!id || (resumes[id] && resumes[id].dataUrl)) continue;
      const res = await download(f.id);
      const mime = res.headers.get('content-type') || 'application/pdf';
      const info = (remote.resumeIndex || {})[id] || {};
      resumes[id] = { name: info.name || f.appProperties.lfname || 'Resume', kind: info.kind || f.appProperties.lfkind || '', added: info.added || Date.now(), type: mime, dataUrl: await bytesToDataUrl(await res.arrayBuffer(), mime) };
    }
    out.resumes = resumes;
    // Base Resume: keep this browser's; otherwise rebuild it from the backup and its file
    if (!local.baseResume && remote.baseResume) {
      const cur = (out.baseHistory || []).find((b) => !b.until);
      const file = cur && resumes[cur.id];
      if (file) out.baseResume = { ...remote.baseResume, dataUrl: file.dataUrl, type: file.type };
    }
    await chrome.storage.local.set(out);
    return { found: true, savedAt: remote.savedAt, applications: out.applications.length };
  }

  // ---------- Buttons in Settings ----------
  async function signIn() {
    const token = await getToken(true);
    // Which account the backup is on, read from Drive itself (no separate email permission needed)
    const about = await (await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + token } })).json().catch(() => ({}));
    const who = { email: (about.user && about.user.emailAddress) || '' };
    await setState({ signedIn: true, email: who.email, error: '' });
    let restored = null;
    try { restored = await restoreMerge(); } catch (e) { await setState({ error: e.message }); }
    await backup();
    return { email: who.email || '', restored };
  }
  async function signOut() {
    try { const t = await getToken(false); await dropToken(t); await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST' }).catch(() => {}); } catch {}
    await chrome.storage.local.set({ google: { signedIn: false } });
    return true;
  }
  async function deleteBackup() {
    const files = await listFiles();
    for (const f of files) await call(API + '/' + f.id, { method: 'DELETE' });
    await setState({ lastBackup: 0 });
    return { deleted: files.length };
  }

  return { signIn, signOut, backup, restoreMerge, deleteBackup, state, DATA_KEYS };
})();
