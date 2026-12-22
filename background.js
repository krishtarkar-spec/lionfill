importScripts('drive.js');

// Background: routes panel actions to the page, remembers which job board each
// application came from, and keeps the applications list.

// ---------- Talking to every frame of a tab ----------
const SCRIPTS = ['util.js', 'filler.js', 'bank.js', 'workday.js', 'host.js'];
const LOAD_ID = Math.random().toString(36).slice(2); // new on every update, so pages load the new code
async function injectInto(tabId) {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: (id) => { globalThis.__jaLoad = id; }, args: [LOAD_ID] });
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: SCRIPTS });
  } catch {}
}

async function framesOf(tabId) {
  let frames = [];
  try { frames = await chrome.webNavigation.getAllFrames({ tabId }); } catch {}
  if (!frames || !frames.length) frames = [{ frameId: 0, url: '' }];
  return frames.filter((f) => f.frameId === 0 || !/^(chrome-extension:|about:|data:|javascript:)/.test(f.url));
}

// Lionfill's code into some frames of a tab (forms in frames that loaded late, or an old copy after an update)
async function injectFrames(tabId, frameIds) {
  try {
    const target = frameIds ? { tabId, frameIds } : { tabId, allFrames: true };
    await chrome.scripting.executeScript({ target, func: (id) => { globalThis.__jaLoad = id; }, args: [LOAD_ID] });
    await chrome.scripting.executeScript({ target, files: SCRIPTS });
  } catch {}
}

// Ask every frame. A frame that doesn't answer gets Lionfill put into it and is asked again,
// and a form that is still loading in a frame is waited for once.
async function askAll(tabId, msg) {
  const askSome = (fs) => Promise.all(fs.map((f) => chrome.tabs.sendMessage(tabId, msg, { frameId: f.frameId }).catch(() => undefined)));
  let frames = await framesOf(tabId);
  let res = await askSome(frames);
  const silent = frames.filter((f, i) => res[i] === undefined);
  if (silent.length) {
    if (silent.some((f) => f.frameId === 0) && res.every((r) => r === undefined || r === null)) await injectInto(tabId);
    else await injectFrames(tabId, silent.map((f) => f.frameId));
    const again = await askSome(silent);
    silent.forEach((f, k) => { res[frames.indexOf(f)] = again[k]; });
  }
  // Nothing to fill anywhere yet: a frame may still be loading its form
  if (msg.type === 'ja-fill' && !res.some((r) => r && ((r.checklist || []).length || r.filled))) {
    await new Promise((r) => setTimeout(r, 1500));
    const now = await framesOf(tabId);
    const fresh = now.filter((f) => !frames.some((x) => x.frameId === f.frameId));
    if (fresh.length) {
      await injectFrames(tabId, fresh.map((f) => f.frameId));
      res = res.concat(await askSome(fresh));
      frames = frames.concat(fresh);
    }
  }
  return res;
}

function merge(results) {
  const out = { filled: 0, notes: [], checklist: [], required: { total: 0, done: 0, missing: [] }, answered: results.filter((r) => r != null).length };
  for (const r of results.filter(Boolean)) {
    out.filled += r.filled || 0;
    out.notes.push(...(r.notes || []));
    if (r.corrections) (out.corrections ||= []).push(...r.corrections); // only a fill reports corrections; a re-check keeps the panel's list
    out.checklist.push(...(r.checklist || []));
    if (r.required) {
      out.required.total += r.required.total;
      out.required.done += r.required.done;
      out.required.missing.push(...r.required.missing);
    }
  }
  out.notes = [...new Set(out.notes)];
  return out;
}

async function fillTab(tabId, resume, only) {
  const { profile = {}, custom = [], settings = {} } = await chrome.storage.local.get(['profile', 'custom', 'settings']);
  const ctx = await getCtx(tabId);
  await setCtx(tabId, { filledAt: Date.now() });
  const payload = { resume, profile, custom, overwrite: !!settings.overwrite, replaceDesc: settings.replaceDesc !== false, source: ctx.source || '', only: only || null };
  return merge(await askAll(tabId, { type: 'ja-fill', payload }));
}

// ---------- Which job board did this come from? ----------
const BOARDS = [
  [/(^|\.)linkedin\.com$/, 'LinkedIn'], [/(^|\.)indeed\.com$/, 'Indeed'], [/(^|\.)glassdoor\./, 'Glassdoor'],
  [/joinhandshake\.com$/, 'Handshake'], [/jobright\.ai$/, 'Jobright'], [/ziprecruiter\.com$/, 'ZipRecruiter'],
  [/(^|\.)dice\.com$/, 'Dice'], [/wellfound\.com$/, 'Wellfound'], [/builtin\w*\.com$/, 'Built In'], [/simplify\.jobs$/, 'Simplify'],
  [/(^|\.)monster\.com$/, 'Monster'], [/careerbuilder\.com$/, 'CareerBuilder'], [/otta\.com$|welcometothejungle\.com$/, 'Welcome to the Jungle'],
  [/hiring\.cafe$/, 'HiringCafe'], [/(^|\.)google\.com$/, 'Google Jobs'],
];
const boardOfHost = (host) => (BOARDS.find(([re]) => re.test(host)) || [])[1] || '';
function boardFromUrl(url) {
  try {
    const u = new URL(url);
    for (const k of ['utm_source', 'source', 'src', 'gh_src', 'ref', 'referrer', 'jobboard', 'board', 'iis', 'iisn']) {
      const v = (u.searchParams.get(k) || '').toLowerCase();
      if (!v) continue;
      const hit = BOARDS.find(([, name]) => v.includes(name.toLowerCase().replace(/\s+/g, '')));
      if (hit) return hit[1];
      if (v.includes('linkedin')) return 'LinkedIn';
      if (v.includes('indeed')) return 'Indeed';
    }
  } catch {}
  return '';
}

// Per-tab context: { source, title, company, at }. Kept in session storage so it survives the worker sleeping.
const ctxKey = (tabId) => 'ctx_' + tabId;
async function getCtx(tabId) { return (await chrome.storage.session.get(ctxKey(tabId)))[ctxKey(tabId)] || {}; }
async function setCtx(tabId, patch) {
  const cur = await getCtx(tabId);
  const next = { ...cur, ...patch, at: Date.now() };
  await chrome.storage.session.set({ [ctxKey(tabId)]: next });
  return next;
}

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (!info.url) return;
  let host = '';
  try { host = new URL(info.url).hostname; } catch { return; }
  { const cur = await getCtx(tabId); if (cur.host && cur.host !== host && cur.appSeen) await setCtx(tabId, { appSeen: false }); await setCtx(tabId, { host }); }
  const board = boardOfHost(host);
  if (board) { await setCtx(tabId, { source: board, onBoard: true }); return; }
  const fromUrl = boardFromUrl(info.url);
  const cur = await getCtx(tabId);
  if (fromUrl) await setCtx(tabId, { source: fromUrl, onBoard: false });
  else if (cur.onBoard) await setCtx(tabId, { onBoard: false }); // left the board in the same tab: keep its name as the source
});

// Apply opened in a new tab: it inherits where you came from
chrome.webNavigation.onCreatedNavigationTarget.addListener(async ({ sourceTabId, tabId, url }) => {
  const src = await getCtx(sourceTabId);
  const fromUrl = boardFromUrl(url || '');
  if (src.source || fromUrl) await setCtx(tabId, { source: fromUrl || src.source, title: src.title, company: src.company, inherited: true, onBoard: false });
  if (src.applyAt && Date.now() - src.applyAt < 2 * 3600000) await setCtx(tabId, { applyAt: src.applyAt });
});

chrome.tabs.onRemoved.addListener((tabId) => { chrome.storage.session.remove([ctxKey(tabId), 'active_' + tabId, 'pt_' + tabId, 'pv_' + tabId, 'pend_' + tabId, 'saved_' + tabId]).catch(() => {}); });

// ---------- Resume files: each kept once, by its contents ----------
async function resumeId(dataUrl) {
  const b64 = String(dataUrl || '').split(',')[1] || '';
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(h)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function keepResume(r, kind) {
  if (!r || !r.dataUrl) return null;
  const id = await resumeId(r.dataUrl);
  const { resumes = {} } = await chrome.storage.local.get('resumes');
  if (!resumes[id]) resumes[id] = { name: r.name, dataUrl: r.dataUrl, type: r.type || '', kind, added: Date.now() };
  else if (kind === 'base' && resumes[id].kind !== 'base') resumes[id].kind = 'base';
  await chrome.storage.local.set({ resumes });
  return id;
}
// Every Base Resume you set is kept, with the dates it was your Base
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (area !== 'local' || !ch.baseResume) return;
  const nb = ch.baseResume.newValue;
  if (!nb || !nb.dataUrl) return;
  const id = await keepResume(nb, 'base');
  const { baseHistory = [] } = await chrome.storage.local.get('baseHistory');
  const cur = baseHistory.find((b) => !b.until);
  if (cur && cur.id === id) return;
  if (cur) cur.until = Date.now();
  baseHistory.push({ id, name: nb.name, from: Date.now() });
  await chrome.storage.local.set({ baseHistory });
});

// ---------- Applications list ----------
const BOARD_NAMES = /^(linked ?in|indeed|glassdoor|handshake|jobright|ziprecruiter|dice|wellfound|built ?in|simplify|monster|careerbuilder|hiring ?cafe|google( jobs)?|welcome to the jungle|otta)$/i;
// Tidy names taken from pages: drop notification counts like "(110)" and tags stuck to the end like "Inc.US"
function tidy(s) {
  return String(s || '').replace(/^\(\d+\)\s*/, '').replace(/^\d{1,4}\s+(?=[A-Za-z])/, '').replace(/([a-z.)])(US|UK|IN|CA|USA)$/, '$1').replace(/\s+/g, ' ').trim().slice(0, 160);
}

// Work out what to save when Submit is clicked
async function draftApplication(tabId, info) {
  const ctx = await getCtx(tabId);
  // Ignore Submit buttons on things that aren't job applications (contact forms, newsletters…)
  if (!(info.kind === 'application' || info.frameApp || info.quickApply || ctx.appSeen)) return null;
  // Submit inside an embedded form (Greenhouse, Lever…): get the role and company from the main page
  if (!info.title || !info.company) {
    const top = await chrome.tabs.sendMessage(tabId, { type: 'ja-pageinfo' }, { frameId: 0 }).catch(() => null);
    if (top) info = info.quickApply ? { ...top, ...info, title: info.title || top.title, company: info.company || top.company, url: info.url || top.url } : { ...top, url: top.url || info.url };
    if (!info.title) { const tab = await chrome.tabs.get(tabId).catch(() => null); info.title = (tab?.title || '').split(/\s[|–-]\s/)[0]; }
  }
  const okCo = (c) => c && !BOARD_NAMES.test(String(c).trim());
  // Titles like "Job Application for Data Analyst at Acme" or "Apply - Data Analyst"
  // Easy Apply / Indeed Apply: the job on screen right now is the one you applied to
  let title = info.quickApply ? (info.title || ctx.title || '') : (ctx.title && !BOARD_NAMES.test(ctx.title) ? ctx.title : '') || info.title || '';
  let company = info.quickApply ? (okCo(info.company) ? info.company : okCo(ctx.company) ? ctx.company : '') : okCo(ctx.company) ? ctx.company : okCo(info.company) ? info.company : '';
  const m = String(title).match(/^(?:job application for|application for|apply for|apply to)\s+(.+?)\s+at\s+(.+)$/i);
  if (m) { title = m[1]; if (!company || /^(job-boards|boards|jobs)\b/i.test(company)) company = m[2]; }
  title = String(title).replace(/^(apply|application|job application)\s*[-–:|]\s*/i, '');
  const active = (await chrome.storage.session.get('active_' + tabId))['active_' + tabId];
  const { baseResume } = await chrome.storage.local.get('baseResume');
  const used = active || baseResume || null;
  const kind = active && !active.isBase ? 'tailored' : 'base';
  return {
    title: tidy(title),
    company: tidy(company),
    source: info.quickApply || ctx.source || 'Company site',
    resume: used ? used.name : '',
    resumeKind: kind,
    resumeFile: used && used.dataUrl ? { name: used.name, dataUrl: used.dataUrl, type: used.type } : null,
    url: info.url || '',
  };
}

async function saveApplication(d) {
  const { applications = [] } = await chrome.storage.local.get('applications');
  // One entry per application: ignore repeat clicks within 10 minutes
  const dup = applications.find((a) => a.url && d.url && a.url.split('?')[0] === d.url.split('?')[0] && Date.now() - Date.parse(a.date) < 600000);
  if (dup) return dup;
  const resumeIdV = d.resumeFile ? await keepResume(d.resumeFile, d.resumeKind) : null;
  const entry = {
    id: crypto.randomUUID(), date: new Date().toISOString(), title: d.title, company: d.company, source: d.source,
    status: 'Applied', resume: d.resume, resumeKind: d.resumeKind, resumeId: resumeIdV, url: d.url,
  };
  applications.unshift(entry);
  await chrome.storage.local.set({ applications });
  return entry;
}

// Submit clicked: save now, or ask "Did you apply?" first (Settings decides)
async function onSubmitClicked(tabId, info) {
  const d = await draftApplication(tabId, info);
  if (!d) return null;
  const { settings = {} } = await chrome.storage.local.get('settings');
  if (settings.saveMode === 'auto') return { saved: await saveApplication(d) };
  const { resumeFile, ...shown } = d;
  let host = ''; try { host = new URL(d.url).hostname; } catch {}
  await chrome.storage.session.set({ ['pend_' + tabId]: { d, at: Date.now(), host } });
  chrome.tabs.sendMessage(tabId, { type: 'ja-ask', draft: shown }, { frameId: 0 }).catch(() => {});
  return { ask: shown };
}
async function pendingFor(tabId, url) {
  const p = (await chrome.storage.session.get('pend_' + tabId))['pend_' + tabId];
  if (!p || Date.now() - p.at > 30 * 60000) return null; // forget after 30 minutes
  // Only ask again on the same site (its "Thank you" page), not on the next job you open
  let host = ''; try { host = new URL(url || '').hostname; } catch {}
  if (p.host && host && p.host !== host) return null;
  const { resumeFile, ...shown } = p.d;
  return shown;
}
async function answerApply(tabId, yes, title, company) {
  const p = (await chrome.storage.session.get('pend_' + tabId))['pend_' + tabId];
  await chrome.storage.session.remove('pend_' + tabId);
  if (!yes || !p) { if (!yes) await setCtx(tabId, { declinedAt: Date.now() }); return null; }
  const e = await saveApplication({ ...p.d, title: tidy(title) || p.d.title, company: tidy(company) || p.d.company });
  await markSaved(tabId, e);
  return e;
}

// After saving, this tab's panel shows only the resume used and "Application submitted"
async function markSaved(tabId, e) {
  if (!e || tabId == null) return;
  const { baseResume } = await chrome.storage.local.get('baseResume');
  const saved = { id: e.id, title: e.title, company: e.company, date: e.date, resume: e.resume || baseResume?.name || '', resumeKind: e.resumeKind, url: e.url || '' };
  // Shown once as a 5-second "Application submitted" notice; nothing is kept that could bring it back later
  await setCtx(tabId, { savedAt: Date.now(), applyAt: 0 });
  chrome.tabs.sendMessage(tabId, { type: 'ja-saved', saved }, { frameId: 0 }).catch(() => {});
}

// The page says "Thank you for applying" (or similar) after Lionfill filled it: ask "Did you apply?" (or save, if set to automatic)
async function onConfirmSeen(tabId, info) {
  if (tabId == null) return null;
  const ctx = await getCtx(tabId);
  const recent = (t) => t && Date.now() - t < 3 * 3600000;
  if (!recent(ctx.filledAt) && !ctx.appSeen && !info.quickApply) return null;
  if (recent(ctx.savedAt) && ctx.savedAt > (ctx.filledAt || 0)) return null;     // already saved this one
  if (recent(ctx.declinedAt) && ctx.declinedAt > (ctx.filledAt || 0)) return null; // they said No
  const pend = (await chrome.storage.session.get('pend_' + tabId))['pend_' + tabId];
  if (pend && Date.now() - pend.at < 30 * 60000) { const { resumeFile, ...shown } = pend.d; chrome.tabs.sendMessage(tabId, { type: 'ja-ask', draft: shown }, { frameId: 0 }).catch(() => {}); return { ask: shown }; }
  const r = await onSubmitClicked(tabId, { ...info, frameApp: true });
  if (r && r.saved) await markSaved(tabId, r.saved);
  return r;
}

// ---------- Recommended answers (international student defaults) ----------
// Answers everyone starts with (they can change any of them in Saved answers)
const PRESETS = [
  ['ever worked for', 'No'], ['ever been employed by', 'No'], ['previously worked', 'No'], ['previously employed', 'No'],
  ['former employee', 'No'], ['previously interviewed', 'No'], ['previously applied', 'No'],
  ['relatives', 'No'], ['related to anyone', 'No'], ['relationship with', 'No'],
  ['non-compete', 'No'], ['non-solicitation', 'No'], ['government official', 'No'],
  ['security clearance', 'No'],
  ['certify', 'Yes'], ['privacy policy', 'Yes'], ['acknowledge', 'Yes'],
  ['whatsapp', 'Yes'], ['text message', 'Yes'], ['sms', 'Yes'],
];
// Answers set by "What's your work status in the US?" (order matters: the first match wins)
const BENEFITS = [['food stamps', 'No'], ['snap', 'No'], ['supplemental nutrition', 'No'], ['tanf', 'No'],
  ['temporary assistance for needy families', 'No'], ['supplemental security income', 'No'], ['public assistance', 'No'],
  ['vocational rehabilitation', 'No'], ['empowerment zone', 'No'], ['rural renewal', 'No']];
const STATUS_PRESETS = {
  citizen: [['us citizen', 'Yes'], ['u s citizen', 'Yes'], ['permanent resident', 'No'], ['green card', 'No']],
  gc: [['permanent resident', 'Yes'], ['green card', 'Yes'], ['us citizen', 'No'], ['u s citizen', 'No']],
  visa: [['us citizen', 'No'], ['u s citizen', 'No'], ['permanent resident', 'No'], ['green card', 'No'], ...BENEFITS],
};
const STATUS_QS = new Set(Object.values(STATUS_PRESETS).flat().map(([q]) => q));
let seeding = null;
function seedPresets() { return (seeding ||= doSeedPresets()); }
async function doSeedPresets() {
  const { custom = [], presetsV1 } = await chrome.storage.local.get(['custom', 'presetsV1']);
  if (presetsV1) return;
  const have = new Set(custom.map((c) => c.q.toLowerCase().trim()));
  const add = PRESETS.filter(([q]) => !have.has(q)).map(([q, a]) => ({ q, a, preset: true }));
  await chrome.storage.local.set({ custom: [...custom, ...add], presetsV1: true });
}
// Set the citizenship / permanent residence / sponsorship answers from the work status
async function setWorkStatus(ws) {
  if (!STATUS_PRESETS[ws]) return false;
  const { custom = [], profile = {} } = await chrome.storage.local.get(['custom', 'profile']);
  // Replace earlier ready-made status answers; keep anything the person wrote themselves
  const kept = custom.filter((c) => !(c.preset && STATUS_QS.has(c.q.toLowerCase().trim())));
  const have = new Set(kept.map((c) => c.q.toLowerCase().trim()));
  const add = STATUS_PRESETS[ws].filter(([q]) => !have.has(q)).map(([q, a]) => ({ q, a, preset: true }));
  const p = { ...profile, workStatus: ws, workAuthorized: profile.workAuthorized || 'Yes' };
  if (ws !== 'visa') p.needsSponsorship = 'No';
  else if (profile.workStatus !== 'visa' || !profile.needsSponsorship) p.needsSponsorship = 'Yes';
  // Status answers go first so "citizen or permanent resident?" gets the right one
  await chrome.storage.local.set({ custom: [...add, ...kept], profile: p });
  return true;
}

async function saveAnswer(question, answer) {
  const { custom = [] } = await chrome.storage.local.get('custom');
  const key = question.toLowerCase().trim();
  const rest = custom.filter((c) => c.q.toLowerCase().trim() !== key);
  rest.push({ q: question, a: answer, learned: true });
  await chrome.storage.local.set({ custom: rest });
}

async function learnTab(tabId, activeParsed) {
  const { profile = {}, custom = [], baseResume } = await chrome.storage.local.get(['profile', 'custom', 'baseResume']);
  const payload = { profile, custom, parsed: activeParsed || baseResume?.parsed || {} };
  const res = await askAll(tabId, { type: 'ja-learn', payload });
  const seen = new Set();
  return res.flat().filter((x) => x && !seen.has(x.q.toLowerCase()) && seen.add(x.q.toLowerCase()));
}

// ---------- Panel lock ----------
// The page's own Lionfill script registers a secret; the panel must show it before it can do anything.
const SENSITIVE = /social security|\bssn\b|social insurance|\bsin\b number|date of birth|\bdob\b|birth ?date|bank|routing|account number|credit card|card number|\bcvv\b|passport|driver.?s? licen[cs]e|\bitin\b|tax id|taxpayer|\btin\b|national id|password|passcode|\bpin\b|security question|maiden name/i;
const isPanel = (sender) => {
  try { const u = new URL(sender.url || ''); return u.protocol === 'chrome-extension:' && u.pathname === '/panel.html' && sender.id === chrome.runtime.id; } catch { return false; }
};
async function panelOk(sender) {
  const key = 'pv_' + sender.tab?.id;
  const v = (await chrome.storage.session.get(key))[key];
  return v === sender.frameId;
}
const PANEL_ACTIONS = new Set(['startApply', 'refreshLionfill', 'fillAll', 'checkAll', 'fixField', 'nextPage', 'learnAll', 'saveAnswer', 'jobContext', 'openInfo', 'seedPresets', 'answerApply', 'pendingApply', 'savedState', 'clearSaved']);

// ---------- Google backup ----------
// Only Lionfill's own pages (Settings, setup) can start Google actions, never a web page or the panel inside one
const fromOwnPage = (sender) => {
  try { const u = new URL(sender.url || ''); return sender.id === chrome.runtime.id && u.protocol === 'chrome-extension:' && /^\/(options|popup)\.html$/.test(u.pathname); } catch { return false; }
};
const G_ACTIONS = { gSignIn: () => LFDrive.signIn(), gSignOut: () => LFDrive.signOut(), gBackup: () => LFDrive.backup(), gDeleteBackup: () => LFDrive.deleteBackup() };
// Back up a few seconds after anything changes
let backupTimer = null;
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local') return;
  if (!Object.keys(ch).some((k) => k === 'resumes' || LFDrive.DATA_KEYS.includes(k))) return;
  clearTimeout(backupTimer);
  backupTimer = setTimeout(() => { LFDrive.backup().catch(() => {}); }, 4000);
});

// ---------- Messages from the panel and pages ----------
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const tabId = sender.tab?.id;
  const run = (p) => { p.then(reply, (e) => reply({ error: e.message })); return true; };
  if (G_ACTIONS[msg.type]) {
    if (!fromOwnPage(sender)) { reply({ error: 'Not allowed' }); return; }
    G_ACTIONS[msg.type]().then(reply, (e) => reply({ error: e.message }));
    return true;
  }
  if (msg.type === 'panelToken') {
    // Sent by Lionfill's script in the page's top frame (never by a website)
    if (sender.frameId !== 0 || isPanel(sender) || tabId == null) { reply(false); return; }
    return run(chrome.storage.session.set({ ['pt_' + tabId]: msg.token }).then(() => true));
  }
  if (msg.type === 'panelVerify') {
    if (!isPanel(sender) || tabId == null) { reply({ ok: false }); return; }
    return run((async () => {
      const t = (await chrome.storage.session.get('pt_' + tabId))['pt_' + tabId];
      const ok = !!t && typeof msg.token === 'string' && msg.token === t;
      if (ok) await chrome.storage.session.set({ ['pv_' + tabId]: sender.frameId });
      return { ok };
    })());
  }
  if (isPanel(sender) && sender.tab && PANEL_ACTIONS.has(msg.type)) {
    // A panel inside a web page: only the verified one may act
    return run(panelOk(sender).then((ok) => (ok ? handle(msg, sender, tabId) : { error: 'Panel not verified' })));
  }
  return handle(msg, sender, tabId, reply);
});

function handle(msg, sender, tabId, reply) {
  // Returns a promise when called for a verified panel; otherwise answers through reply
  const asPromise = !reply;
  let out;
  const run = (p) => { if (asPromise) { out = p; return; } p.then(reply, (e) => reply({ error: e.message })); return true; };
  const r = route(msg, sender, tabId, run, (v) => { if (asPromise) out = Promise.resolve(v); else reply(v); });
  return asPromise ? (out || Promise.resolve(null)) : r;
}

function route(msg, sender, tabId, run, reply) {
  switch (msg.type) {
    case 'tabId': reply(tabId ?? null); return;
    case 'seedPresets': return run(seedPresets().then(() => true));
    case 'fillAll': if (tabId == null) { reply({ error: 'No tab' }); return; } return run(fillTab(tabId, msg.resume, msg.only));
    case 'checkAll': return run(askAll(tabId, { type: 'ja-check' }).then(merge));
    case 'fixField': return run((async () => {
      const res = await askAll(tabId, { type: 'ja-fix', fid: msg.fid, value: msg.value });
      const ok = res.some((r) => r === true);
      if (ok && msg.save && msg.question && !SENSITIVE.test(msg.question)) await saveAnswer(msg.question, msg.value);
      return { ok };
    })());
    // Press the site's own Apply button on a job posting (never on LinkedIn or Indeed)
    case 'startApply': return run(setCtx(tabId, { applyAt: Date.now() }).then(() => askAll(tabId, { type: 'ja-start' })).then((res) => res.find((r) => r?.clicked) || res.find((r) => r?.skipped) || { none: true }));
    // Refresh Lionfill: put a fresh copy of Lionfill into every frame of the page (the page itself is not reloaded)
    case 'refreshLionfill': return run((async () => {
      // Only the frames that stopped answering get a fresh copy, so a working panel stays as it is
      const frames = await framesOf(tabId);
      const res = await Promise.all(frames.map((f) => chrome.tabs.sendMessage(tabId, { type: 'ja-check' }, { frameId: f.frameId }).catch(() => undefined)));
      const silent = frames.filter((f, i) => res[i] === undefined);
      if (silent.some((f) => f.frameId === 0)) await injectInto(tabId);
      else if (silent.length) await injectFrames(tabId, silent.map((f) => f.frameId));
      const again = await askAll(tabId, { type: 'ja-check' });
      return { ok: again.some((r) => r != null) };
    })());
    case 'nextPage': return run(askAll(tabId, { type: 'ja-next' }).then((res) => res.find((r) => r?.clicked) || res.find((r) => r?.final) || { none: true }));
    case 'learnAll': return run(learnTab(tabId, msg.parsed));
    case 'saveAnswer': return run(SENSITIVE.test(msg.question || '') ? Promise.resolve(false) : saveAnswer(msg.question, msg.answer).then(() => true));
    case 'jobContext': return run(getCtx(tabId));
    case 'pageSeen': return run((async () => {
      const i = msg.info || {};
      const patch = {};
      // Remember the role and company from the posting so the application pages can show them
      if (i.kind === 'posting' && i.title) { patch.title = i.title; patch.company = i.company; }
      else if (i.kind === 'application') { patch.appSeen = true; const c = await getCtx(tabId); if (!c.title && i.title) patch.title = i.title; if (!c.company && i.company) patch.company = i.company; }
      // This tab is in the middle of applying: a sign-in page that follows is part of the application
      if (i.kind === 'posting' || i.kind === 'application' || i.kind === 'signin') patch.applyAt = Date.now();
      return Object.keys(patch).length ? setCtx(tabId, patch) : getCtx(tabId);
    })());
    case 'logApplication': return run(onSubmitClicked(tabId, msg.info || {}).then(async (r) => { if (r && r.saved) await markSaved(tabId, r.saved); return r; }));
    case 'confirmSeen': return run(onConfirmSeen(tabId, msg.info || {}));
    case 'savedState': reply(null); return;
    case 'clearSaved': return run(chrome.storage.session.remove('saved_' + tabId).then(() => setCtx(tabId, { savedAt: 0, filledAt: 0 })).then(() => true));
    case 'migrate': return run(migrate().then(() => true));
    case 'setWorkStatus': return run(setWorkStatus(msg.status));
    case 'pendingApply': return run(pendingFor(tabId, sender.tab?.url));
    case 'answerApply': return run(answerApply(tabId, !!msg.yes, msg.title, msg.company));
    case 'openInfo': chrome.tabs.create({ url: chrome.runtime.getURL('options.html') + (msg.section ? '#' + msg.section : '') }); reply(true); return;
    case 'setHide': return run(setHide(msg.mode, msg.site));
    case 'hideState': return run(hideState(msg.site));
  }
}

async function sendTop(tabId, message) {
  try { await chrome.tabs.sendMessage(tabId, message, { frameId: 0 }); }
  catch { await injectInto(tabId); try { await chrome.tabs.sendMessage(tabId, message, { frameId: 0 }); } catch {} }
}

// ---------- Hiding from the × on the logo ----------
// site: always on that site (undo in Settings) · restart: until Chrome restarts · icon: until the extension icon is clicked
async function setHide(mode, site) {
  if (mode === 'site') {
    const { hiddenSites = [] } = await chrome.storage.local.get('hiddenSites');
    if (site && !hiddenSites.includes(site)) await chrome.storage.local.set({ hiddenSites: [...hiddenSites, site] });
  } else if (mode === 'restart') await chrome.storage.session.set({ hideAll: true });
  else if (mode === 'icon') await chrome.storage.local.set({ hideUntilIcon: true });
  return true;
}
async function hideState(site) {
  const { hiddenSites = [], hideUntilIcon } = await chrome.storage.local.get(['hiddenSites', 'hideUntilIcon']);
  const { hideAll } = await chrome.storage.session.get('hideAll');
  return { hidden: !!(hideUntilIcon || hideAll || hiddenSites.includes(site)) };
}

chrome.action.onClicked.addListener(async (tab) => {
  // Clicking the extension brings it back everywhere (sites hidden "always" stay hidden, but it opens on this page now)
  await chrome.storage.local.remove('hideUntilIcon');
  await chrome.storage.session.remove('hideAll');
  // Pages Chrome doesn't let extensions open on (new tab, chrome:// pages, the Web Store): show Lionfill's own page
  if (!/^https?:/i.test(tab.url || '') || /^https:\/\/chromewebstore\.google\.com|^https:\/\/chrome\.google\.com\/webstore/i.test(tab.url || '')) {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
    return;
  }
  sendTop(tab.id, { type: 'ja-toggle' });
});

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== 'fill-page') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) sendTop(tab.id, { type: 'ja-shortcut' });
});

// Bring older saved data up to date (status, ids, Base Resume history)
async function migrate() {
  const { applications = [], baseResume, baseHistory } = await chrome.storage.local.get(['applications', 'baseResume', 'baseHistory']);
  let baseId = null;
  if (baseResume && baseResume.dataUrl) {
    baseId = await keepResume(baseResume, 'base');
    if (!baseHistory) await chrome.storage.local.set({ baseHistory: [{ id: baseId, name: baseResume.name, from: baseResume.addedAt || Date.now() }] });
  }
  const { profile, presetsV1 } = await chrome.storage.local.get(['profile', 'presetsV1']);
  if (presetsV1 && profile && !profile.workStatus) await chrome.storage.local.set({ profile: { ...profile, workStatus: 'visa' } });
  let changed = false;
  for (const a of applications) {
    if (!a.id) { a.id = crypto.randomUUID(); changed = true; }
    if (!a.status) { a.status = 'Applied'; changed = true; }
    if (!a.resumeKind) {
      a.resumeKind = baseResume && a.resume === baseResume.name ? 'base' : 'tailored';
      if (a.resumeKind === 'base' && baseId) a.resumeId = baseId;
      changed = true;
    }
    if (a.source === 'Direct / company site') { a.source = 'Company site'; changed = true; }
  }
  if (changed) await chrome.storage.local.set({ applications });
}

// Also run on every start of the background worker (cheap; only changes data that needs it)
migrate().catch(() => {});

// ---------- Who uses Lionfill (first name, last name, email if given) ----------
// Sent to the developer's private Google Sheet once, and again only if the user changes them.
const REG_URL = 'https://script.google.com/macros/s/AKfycbxfWWzHVoPBSN0h-P5OjyayTjXS7A4T4VMUbFQbWjPMZvrCRS_okrGCPmHyerqhfe8l/exec';
async function syncAccount() {
  const { account: a } = await chrome.storage.local.get('account');
  if (!a || !a.agreedAt || !a.first || !REG_URL) return;
  const h = JSON.stringify([a.first, a.last, a.email || '']);
  if (a.sentHash === h) return;
  try {
    const r = await fetch(REG_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ id: a.id, first: a.first, last: a.last, email: a.email || '', v: chrome.runtime.getManifest().version, ...(a.replaces ? { replaces: a.replaces } : {}) }) });
    if (!r.ok) return;
    const { account: now } = await chrome.storage.local.get('account');
    if (now && JSON.stringify([now.first, now.last, now.email || '']) === h) { const { replaces, ...rest } = now; await chrome.storage.local.set({ account: { ...rest, sentHash: h, sentAt: Date.now() } }); }
  } catch (e) { /* offline: try again next time */ }
}
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.account) syncAccount(); });
syncAccount();

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await seedPresets();
  await migrate().catch(() => {});
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('options.html#welcome') });
  else if (reason === 'update') {
    const { account } = await chrome.storage.local.get('account');
    if (!account || !account.agreedAt) chrome.tabs.create({ url: chrome.runtime.getURL('options.html#welcome') });
  }
  // After an install or update, reconnect to pages that were already open
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] }).catch(() => []);
  for (const t of tabs) injectInto(t.id);
});
