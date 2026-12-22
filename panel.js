import { loadResume } from './parser.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Questions whose answers are never saved (IDs, bank details, passwords, date of birth)
const SENSITIVE = /social security|\bssn\b|social insurance|\bsin\b number|date of birth|\bdob\b|birth ?date|bank|routing|account number|credit card|card number|\bcvv\b|passport|driver.?s? licen[cs]e|\bitin\b|tax id|taxpayer|\btin\b|national id|password|passcode|\bpin\b|security question|maiden name/i;
const send = (m) => chrome.runtime.sendMessage(m).catch((e) => ({ error: e.message }));

let base = null;      // the one Base Resume
let active = null;    // resume used for this job (Base unless one was dropped for this job)
let sessionKey = null;
let page = null;      // what the site page told us: {kind,title,company,step,url,board}
let ctx = {};         // what background knows about this tab: {source,title,company}
let settings = {};
let pageKey = '', filledFields = [], pageTurn = 0;     // url + step, to tell a real new page from fields appearing
let filledKey = '';   // the page we last autofilled
let busy = false;
let lost = false;     // Lionfill couldn't reach the page twice: offer Refresh Lionfill
let anyway = '';      // "Fill this page anyway": the page it was asked on
let signedKey = '';   // the sign-in page we already filled
const REFRESH_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>';

// ---------- Start ----------
const TOKEN = new URLSearchParams(location.hash.slice(1)).get('t') || '';
let verified = false;
async function init() {
  // Only work when Lionfill itself opened this panel (a website could try to load it secretly)
  const v = await send({ type: 'panelVerify', token: TOKEN });
  if (!v || !v.ok) {
    document.body.innerHTML = '<p style="padding:16px;font:14px system-ui;color:#6b7280">This panel only works when Lionfill opens it.</p>';
    return;
  }
  verified = true;
  history.replaceState(null, '', location.pathname);
  const { account } = await chrome.storage.local.get('account');
  if (!account || !account.agreedAt) {
    document.body.innerHTML = `<div style="padding:22px 18px;font:14px/1.5 system-ui,sans-serif;color:#1d2433"><b style="font-size:16px"><span style="color:#F34E01">Lion</span>fill</b>
      <p style="margin:12px 0">Finish setting up Lionfill to start filling applications. It takes a few seconds.</p>
      <button id="finish" style="width:100%;padding:11px;border:0;border-radius:10px;background:#F34E01;color:#fff;font:600 14px system-ui;cursor:pointer">Finish setup</button></div>`;
    document.getElementById('finish').onclick = () => send({ type: 'openInfo', section: 'welcome' });
    return;
  }
  const tabId = await send({ type: 'tabId' });
  sessionKey = 'active_' + (tabId ?? 'x');
  const st = await chrome.storage.local.get(['baseResume', 'settings']);
  base = st.baseResume || null;
  settings = st.settings || {};
  $('auto').checked = !!settings.autoFillPages;
  const sess = (await chrome.storage.session.get(sessionKey).catch(() => ({})))[sessionKey];
  active = sess || (base ? { ...base, isBase: true } : null);
  renderResume();
  ctx = (await send({ type: 'jobContext' })) || {};
  renderJob();
  renderRecent();
  parent.postMessage({ ja: 'ready' }, '*');
  const pend = await send({ type: 'pendingApply' });
  if (pend && !pend.error) showAsk(pend);
}

// ---------- Job card ----------
function renderJob() {
  const title = ctx.title || page?.title || '';
  const company = ctx.company || page?.company || '';
  $('jtitle').textContent = title || (!page ? 'Looking at this page…' : page.kind === 'application' ? 'Job application' : page.kind === 'signin' ? 'Sign in to apply' : 'This page');
  $('jco').textContent = company;
  $('jlogo').textContent = (company || title || '?').trim()[0] || '?';
  const src = ctx.source || page?.board || '';
  $('jsrc').innerHTML = `Found on: <b>${esc(src || 'Company site')}</b>`;
  $('jsrc').className = 's src';
  renderState();
}

// Which panel to show: idle (not an application), private (banking/personal sign-in), posting, signin, application
function mode() {
  if (!page) return 'loading';
  const k = page.kind || 'other';
  if (k === 'private') return 'private';
  if (k === 'posting' || k === 'signin' || k === 'application') return k;
  if (anyway && anyway === (page?.url || '').split('#')[0]) return 'application';
  return 'idle';
}
function renderMode() {
  const m = mode();
  $('privView').hidden = m !== 'private';
  $('idleView').hidden = m !== 'idle';
  $('anyway').hidden = !(m === 'idle' && (page?.nFields || 0) >= 1);
  $('recentView').hidden = m !== 'idle';
  $('resWrap').hidden = m === 'private';
  $('jobBox').hidden = m === 'idle' || m === 'private';
  $('appView').hidden = m === 'idle' || m === 'private' || m === 'loading';
  const app = m === 'application';
  $('fillnext').parentElement.hidden = !app;
  $('auto').parentElement.hidden = !app;
  $('learn').hidden = !app;
  $('learned').hidden = !app;
  if (m === 'posting' || m === 'signin') { if (m === 'posting') $('result').innerHTML = ''; }
}

function renderState() {
  renderMode();
  const st = $('state');
  const posting = page?.kind === 'posting';
  const signin = page?.kind === 'signin';
  const noResume = !active;
  $('fill').disabled = busy || (noResume && !posting);
  $('fillnext').disabled = busy || posting || noResume;
  $('next').disabled = busy || posting;
  if (!busy) {
    if (posting) $('fill').textContent = 'Start application';
    else if (lost) $('fill').innerHTML = 'Refresh Lionfill ' + REFRESH_SVG;
    else $('fill').textContent = filledKey && filledKey === pageKey ? 'Autofill again' : 'Autofill this page';
  }
  if (lost && !posting) {
    st.hidden = false;
    st.innerHTML = '<b>Let Lionfill be as fresh as you.</b><br>Anything you typed stays as it is.';
  } else if (posting) {
    st.hidden = false;
    st.className = 'state';
    st.textContent = 'Job posting. Start application presses this site\'s own Apply button and stops at any sign-in page.';
  } else if (signin) {
    st.hidden = false;
    const done = signedKey && signedKey === pageKey;
    st.className = 'state' + (done ? ' okmsg' : '');
    st.textContent = done ? 'Filled your details. Type your password to continue.' : 'Sign-in for this application. Lionfill fills your email and name; you type your password.';
  } else if (noResume) {
    st.hidden = false;
    st.className = 'state';
    st.textContent = 'Drop your Base Resume above to start.';
  } else if (page?.kind === 'application' && filledKey && filledKey !== pageKey) {
    st.hidden = false;
    st.className = 'state';
    st.textContent = 'New page: not filled yet.';
  } else st.hidden = true;
}

// ---------- Recent applications (pages that aren't applications) ----------
async function renderRecent() {
  const { applications = [] } = await chrome.storage.local.get('applications');
  const box = $('recent');
  if (!applications.length) { box.innerHTML = '<div class="none">Applications you submit show up here.</div>'; return; }
  box.innerHTML = applications.slice(0, 3).map((a) => {
    const d = a.date ? new Date(a.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
    return `<div class="ap"><b>${esc(a.title || 'Application')}</b>${a.company ? ' · ' + esc(a.company) : ''}<small>${[d, a.source].filter(Boolean).map(esc).join(' · ')}</small></div>`;
  }).join('');
}
$('addApp').onclick = () => send({ type: 'openInfo', section: 'add-app' });
$('allApps').onclick = () => send({ type: 'openInfo', section: 'apps' });
$('anyway').onclick = () => { anyway = (page?.url || '').split('#')[0]; $('result').innerHTML = '<div class="empty">Click Autofill to fill this page. A checklist of every field will show here.</div>'; renderState(); };

// ---------- Resume card ----------
function summary(p) {
  if (!p) return '';
  const n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`;
  return [n(p.experience.length, 'job'), n(p.education.length, 'school'), n(p.skills.length, 'skill')].join(' · ');
}

function renderResume() {
  const b = $('rbadge');
  if (!active) {
    $('rname').textContent = 'No resume yet';
    $('rsum').textContent = 'Drop your Base Resume below to get started.';
    b.hidden = true;
    $('rlinks').innerHTML = '';
    renderState();
    return;
  }
  $('rname').textContent = active.name;
  b.hidden = false;
  b.textContent = active.isBase ? 'Base' : 'This job only';
  b.className = 'badge' + (active.isBase ? '' : ' new');
  $('rsum').textContent = summary(active.parsed) + ((active.parsed.warnings || []).length ? ' · ' + active.parsed.warnings.join(' · ') : '');
  const links = [];
  if (!active.isBase && base) links.push('<a id="useBase">Use Base instead</a>');
  if (!active.isBase) links.push('<a id="makeBase">Make this my Base</a>');
  $('rlinks').innerHTML = links.join('');
  if ($('useBase')) $('useBase').onclick = async () => { active = { ...base, isBase: true }; await chrome.storage.session.remove(sessionKey); renderResume(); };
  if ($('makeBase')) $('makeBase').onclick = async () => {
    const { isBase, ...r } = active;
    base = r;
    await chrome.storage.local.set({ baseResume: r });
    active = { ...r, isBase: true };
    await chrome.storage.session.remove(sessionKey);
    renderResume();
  };
  renderState();
}

async function takeFile(file) {
  $('err').textContent = '';
  if (!file) return;
  $('rsum').textContent = 'Reading ' + file.name + '…';
  try {
    const r = await loadResume(file);
    if (!base) {
      base = r;
      await chrome.storage.local.set({ baseResume: r });
      active = { ...r, isBase: true };
    } else {
      // A dropped resume is for this job only; the Base stays as it is
      active = { ...r, isBase: false };
      await chrome.storage.session.set({ [sessionKey]: active }).catch(() => {});
    }
  } catch (e) {
    $('err').textContent = "Couldn't read that file: " + e.message;
  }
  renderResume();
}

['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) $('drop').classList.remove('over'); }));
document.addEventListener('drop', (e) => takeFile(e.dataTransfer?.files?.[0]));
$('drop').onclick = () => $('file').click();
$('file').onchange = (e) => takeFile(e.target.files[0]);

// ---------- Autofill, checklist, inline fixes ----------
const updatedMsg = (err) => /context invalidated|receiving end/i.test(err || '') ? 'The extension was just updated. Refresh this page (F5) and try again.' : (err || 'Something went wrong');

function setBusy(on, label) {
  busy = on;
  $('fill').textContent = on ? (label || 'Filling…') : (filledKey && filledKey === pageKey ? 'Autofill again' : 'Autofill this page');
  renderState();
}

async function autofill() {
  if (!active || busy) return null;
  openSec = ''; openBlk = '';
  setBusy(true);
  $('result').innerHTML = '<div class="empty">Working through the page. Workday skills take a second each.</div>';
  const { isBase, ...resume } = active;
  // Lionfill gets a second try on its own; if the page still doesn't answer, the panel offers Refresh Lionfill
  const noAnswer = (x) => !x || (x.error && /context invalidated|receiving end|no tab/i.test(x.error)) || x.answered === 0;
  if (lost) await send({ type: 'refreshLionfill' });
  let r = await send({ type: 'fillAll', resume });
  if (noAnswer(r)) { await send({ type: 'refreshLionfill' }); r = await send({ type: 'fillAll', resume }); }
  filledKey = pageKey; filledFields = [...(page?.fields || [])];
  if (page?.kind === 'signin') signedKey = pageKey;
  lost = noAnswer(r);
  setBusy(false);
  if (lost) { $('result').innerHTML = ''; return null; }
  if (!r || r.error) { $('result').innerHTML = `<div class="err">${esc(updatedMsg(r?.error))}</div>`; return null; }
  renderResult(r);
  // Some sites finish updating a moment later (tags, dropdowns): check again
  setTimeout(() => { if (!busy) refresh(); }, 1500);
  return r;
}

let lastNotes = [];
let openSec = '', openBlk = '';
let lastFixes = [], fixOpen = false;
function renderResult(r) {
  if (r.notes) lastNotes = r.notes;
  if (r.corrections) lastFixes = r.corrections;
  const list = r.checklist || [];
  const req = r.required || { total: 0, done: 0 };
  const done = list.filter((c) => c.ok).length;
  const pct = list.length ? Math.round((done / list.length) * 100) : 100;
  // Fixed sections, in the order this form uses: a section goes where most of its fields are, and its
  // fields follow the page. Sections the form doesn't have stay hidden. One open at a time.
  const ORDER = ['Personal Info', 'Work History', 'Education', 'Skills', 'Application Questions', 'Voluntary Disclosures'];
  const groups = new Map();
  list.forEach((c) => { const g = ORDER.includes(c.group) ? c.group : 'Application Questions'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); });
  const mid = (its) => { const ys = its.map((c) => c.y || 0).sort((a, b) => a - b); return ys[Math.floor(ys.length / 2)]; };
  const hasY = list.some((c) => c.y);
  const names = [...groups.keys()].sort((a, b) => (hasY ? mid(groups.get(a)) - mid(groups.get(b)) : 0) || ORDER.indexOf(a) - ORDER.indexOf(b));
  const need = (c) => !c.ok && c.required;
  const status = (items) => { const n = items.filter(need).length; return n ? `<span class="st w">${n} need${n === 1 ? 's' : ''} you</span>` : `<span class="st">Done</span>`; };
  // What's open: keep what the person opened; otherwise the first part (and job) that needs them
  if (!openSec || !groups.has(openSec)) { openSec = names.find((n) => groups.get(n).some(need)) || ''; openBlk = ''; }
  const html = names.map((name) => {
    const items = groups.get(name);
    const blocks = new Map();
    const loose = [];
    for (const c of items) { if (c.sub) { if (!blocks.has(c.sub)) blocks.set(c.sub, []); blocks.get(c.sub).push(c); } else loose.push(c); }
    if (name === openSec && (!openBlk || !blocks.has(openBlk))) openBlk = [...blocks.keys()].find((k) => blocks.get(k).some(need)) || '';
    const blkHtml = [...blocks].map(([sub, its]) => {
      const [t, ...rest] = sub.split(' · ');
      return `<div class="blk${name === openSec && sub === openBlk ? ' open' : ''}" data-blk="${esc(sub)}"><div class="bh"><div class="tt"><b>${esc(t)}</b>${rest.length ? `<span>${esc(rest.join(' · '))}</span>` : ''}</div>${status(its)}<span class="ch">▸</span></div>
        <ul class="items bd">${its.map((c) => itemHtml(c)).join('')}</ul></div>`;
    }).join('');
    return `<div class="cg${name === openSec ? ' open' : ''}" data-sec="${esc(name)}"><div class="sh"><i class="dot ${items.some(need) ? 'warn' : 'good'}"></i><b>${esc(name)}</b>${status(items)}<span class="ch">▸</span></div>
      <div class="bd"><div class="list">${loose.length ? `<ul class="items">${loose.map((c) => itemHtml(c)).join('')}</ul>` : ''}${blkHtml}</div><button class="again" data-again="${esc(name)}">Fill again</button></div></div>`;
  }).join('');
  const needAll = list.filter(need).length;
  $('result').innerHTML = `
    <div class="sum"><span>${done}/${list.length} fields filled</span><small>${needAll ? `<em>${needAll} need${needAll === 1 ? 's' : ''} you</em>` : 'All required fields done'}</small></div>
    <div class="prog"><i style="width:${pct}%"></i></div>
    ${lastFixes.length ? `<div class="fixed"><button class="fh" id="fixT" aria-expanded="${fixOpen}">↻ Corrected ${lastFixes.length} site guess${lastFixes.length === 1 ? '' : 'es'}<span class="ch">${fixOpen ? '▾' : '▸'}</span></button>${fixOpen ? `<ul>${lastFixes.map((f) => `<li>${esc(f.label)}: ${esc(f.from)} → ${esc(f.to)}</li>`).join('')}</ul>` : ''}</div>` : ''}
    ${html || '<div class="empty">No form fields found on this page.</div>'}
    ${lastNotes.length ? `<div class="lab">NOTES</div><ul class="notes">${lastNotes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <div class="empty">Check the page, then click Next or Submit yourself.</div>`;
  wireFixes(list);
  if ($('fixT')) $('fixT').onclick = () => { fixOpen = !fixOpen; renderResult({ checklist: list, required: req }); };
  $('result').querySelectorAll('[data-again]').forEach((b) => { b.onclick = () => fillSection(b.dataset.again, b); });
  $('result').querySelectorAll('.sh').forEach((h) => { h.onclick = () => {
    const box = h.parentElement, was = box.classList.contains('open');
    $('result').querySelectorAll('.cg').forEach((x) => x.classList.remove('open'));
    if (!was) box.classList.add('open');
    openSec = was ? '' : box.dataset.sec; openBlk = '';
    box.querySelectorAll('.blk').forEach((x) => x.classList.remove('open'));
  }; });
  $('result').querySelectorAll('.bh').forEach((h) => { h.onclick = () => {
    const box = h.parentElement, was = box.classList.contains('open');
    box.parentElement.querySelectorAll(':scope > .blk').forEach((x) => x.classList.remove('open'));
    if (!was) box.classList.add('open');
    openBlk = was ? '' : box.dataset.blk;
  }; });
}

function itemHtml(c) {
  const mk = c.ok ? '<i class="mk ok">✓</i>' : c.required ? '<i class="mk need"></i>' : '<i class="mk opt"></i>';
  const tag = !c.ok && !c.required ? '<span class="rq">optional</span>' : '';
  const head = `<div class="line">${mk}<span data-go="${esc(c.fid)}" title="Show on page">${esc(c.label)}</span>${tag}${!c.ok && !c.required && c.kind !== 'file' ? '<button class="addit" data-open>Add</button>' : ''}</div>`;
  if (c.ok) return `<li class="ok">${head}</li>`;
  let ctl;
  if (c.kind === 'file') return `<li class="no">${head}<div class="fix"><div class="hint">Attach this file on the page yourself.</div></div></li>`;
  if (c.kind === 'tags') return `<li class="no${c.required ? '' : ' optional'}" data-fid="${esc(c.fid)}">${head}<div class="fix"${c.required ? '' : ' hidden'}><div class="hint">Type them, separated by commas:</div><input type="text" data-v>
    <div class="bt"><button data-apply>Fill</button></div><div class="msg" data-msg></div></div></li>`;
  if (c.options && c.options.length) {
    ctl = `<div class="hint">Pick from this site's options:</div><select data-v><option value="">Select one</option>${c.options.map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;
  } else if (c.kind === 'textarea') {
    ctl = '<div class="hint">Type your answer:</div><textarea data-v rows="3"></textarea>';
  } else {
    ctl = `<div class="hint">${c.kind === 'date' ? 'Type the date (MM/YYYY):' : c.kind === 'search' ? 'Type what to search for:' : 'Type your answer:'}</div><input type="text" data-v>`;
  }
  const canSave = c.kind !== 'date' && c.kind !== 'file' && !SENSITIVE.test((c.question || '') + ' ' + c.label);
  return `<li class="no${c.required ? '' : ' optional'}" data-fid="${esc(c.fid)}">${head}<div class="fix"${c.required ? '' : ' hidden'}>${ctl}
    <div class="bt">${canSave ? '<label class="bt"><input type="checkbox" data-save checked> Save for next time</label>' : ''}<button data-apply>Fill</button></div>
    <div class="msg" data-msg></div></div></li>`;
}

function wireFixes(list) {
  const byId = new Map(list.map((c) => [c.fid, c]));
  $('result').querySelectorAll('li[data-fid]').forEach((li) => {
    const c = byId.get(li.dataset.fid);
    li.querySelector('[data-apply]').onclick = async (e) => {
      const btn = e.currentTarget;
      const value = li.querySelector('[data-v]').value.trim();
      if (!value) return;
      btn.disabled = true; btn.textContent = '…';
      const save = !!li.querySelector('[data-save]')?.checked;
      const r = await send({ type: 'fixField', fid: c.fid, value, save, question: c.question || c.label });
      if (!r?.ok) { btn.disabled = false; btn.textContent = 'Fill'; li.querySelector('[data-msg]').textContent = "Couldn't fill it. Try a different answer or fill it on the page."; return; }
      refresh();
    };
  });
  $('result').querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => { const f = b.closest('li').querySelector('.fix'); f.hidden = !f.hidden; b.textContent = f.hidden ? 'Add' : 'Close'; if (!f.hidden) f.querySelector('[data-v]')?.focus(); }; });
  $('result').querySelectorAll('[data-go]').forEach((s) => { s.onclick = () => parent.postMessage({ ja: 'scrollTo', fid: s.dataset.go }, '*'); });
}

// "Fill again" on one section: fills its empty fields and corrects wrong ones, nothing else on the page
async function fillSection(name, btn) {
  if (!active || busy) return;
  busy = true; renderState();
  btn.disabled = true; btn.textContent = 'Filling…';
  const { isBase, ...resume } = active;
  const r = await send({ type: 'fillAll', resume, only: name });
  busy = false; renderState();
  if (!r || r.error) { btn.disabled = false; btn.textContent = 'Fill again'; toast(updatedMsg(r?.error)); return; }
  openSec = name;
  renderResult(r);
  setTimeout(() => { if (!busy) refresh(); }, 1500);
}

async function refresh() {
  if (subTimer) return;
  const r = await send({ type: 'checkAll' });
  if (r && !r.error) renderResult(r);
}

// ---------- Next page ----------
async function nextPage() {
  const r = await send({ type: 'nextPage' });
  if (r?.final) toast('This is the last page. Review everything and click Submit yourself.');
  else if (r?.none || r?.error) toast("I couldn't find a Next button on this page.");
  return r;
}

async function fillAndNext() {
  const r = await autofill();
  if (!r) return;
  const missing = (r.checklist || []).filter((c) => !c.ok && c.required).length;
  if (missing) { toast(`${missing} required field${missing === 1 ? '' : 's'} still need you. Fix ${missing === 1 ? 'it' : 'them'} below, then click Next page.`); return; }
  await nextPage();
}

let toastTimer = null;
function toast(text, ms = 7000) {
  const t = $('toast');
  t.textContent = text;
  t.classList.remove('fade');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.add('fade'); toastTimer = setTimeout(() => { t.hidden = true; t.classList.remove('fade'); }, 300); }, ms);
}

// Start application (job postings): the site's own Apply button
async function startApplication() {
  setBusy(true, 'Opening the application…');
  const r = await send({ type: 'startApply' });
  setBusy(false);
  if (r?.clicked) toast('Opened the application. If the site asks you to sign in, do that, then click Autofill.');
  else if (r?.skipped) toast('On LinkedIn and Indeed, open the job on the company\'s own site to apply.');
  else toast('No Apply button found here. Click Apply on the site yourself.');
}

// Refresh Lionfill (the button beside ☰, and the big button when the page stopped answering): the job page is not reloaded
async function refreshLionfill(btn) {
  btn?.classList.add('spin');
  const r = await send({ type: 'refreshLionfill' });
  setTimeout(() => btn?.classList.remove('spin'), 700);
  if (r?.ok) { lost = false; renderState(); toast('Lionfill refreshed. Your answers on the page are untouched.', 2000); }
  else { lost = true; renderState(); }
}

$('fill').onclick = () => (page?.kind === 'posting' ? startApplication() : autofill());
$('refresh').onclick = () => refreshLionfill($('refresh'));
$('fillnext').onclick = fillAndNext;
$('next').onclick = nextPage;
$('auto').onchange = async () => {
  const { settings: s = {} } = await chrome.storage.local.get('settings');
  settings = { ...s, autoFillPages: $('auto').checked };
  await chrome.storage.local.set({ settings });
};

// ---------- Save answers the person typed themselves ----------
async function learnPage() {
  const btn = $('learn');
  btn.disabled = true;
  btn.textContent = 'Looking for new answers…';
  const found = await send({ type: 'learnAll', parsed: active?.parsed || null });
  if (Array.isArray(found)) for (let i = found.length - 1; i >= 0; i--) if (SENSITIVE.test(found[i].q)) found.splice(i, 1);
  btn.disabled = false;
  btn.textContent = 'Save answers I typed on this page';
  const box = $('learned');
  if (!Array.isArray(found) || !found.length) {
    box.innerHTML = '<div class="empty">No new answers here. Answer the questions it missed on the page first, then press this again.</div>';
    return;
  }
  box.innerHTML = `<div class="lab">${found.length} NEW ANSWER${found.length === 1 ? '' : 'S'}: TICK WHAT TO KEEP</div>` +
    found.map((f, i) => `<div class="qa-new"><input type="checkbox" checked data-i="${i}"><div class="q">${esc(f.q)}</div><input type="text" data-a="${i}" value="${esc(f.a)}"></div>`).join('') +
    '<button class="save-new" id="saveNew">Save for next time</button>';
  box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  $('saveNew').onclick = async () => {
    const { custom = [] } = await chrome.storage.local.get('custom');
    const byQ = new Map(custom.map((c) => [c.q.toLowerCase().trim(), c]));
    let n = 0;
    found.forEach((f, i) => {
      if (!box.querySelector(`[data-i="${i}"]`).checked) return;
      const a = box.querySelector(`[data-a="${i}"]`).value.trim();
      if (!a) return;
      byQ.set(f.q.toLowerCase().trim(), { q: f.q, a, learned: true });
      n++;
    });
    await chrome.storage.local.set({ custom: [...byQ.values()] });
    box.innerHTML = `<div class="empty">✅ Saved ${n} answer${n === 1 ? '' : 's'}. You can edit them in Autofill information.</div>`;
  };
}
$('learn').onclick = learnPage;

// ---------- "Did you apply to this role?" ----------
let justSaved = false;   // this panel saved it (no extra toast)
function showAsk(dr) {
  if (!dr) return;
  const box = $('ask');
  box.className = 'askc';
  box.hidden = false;
  box.innerHTML = `<h4>Did you apply to this role?</h4>
    <label for="askR">Role</label><input id="askR">
    <label for="askC">Company</label><input id="askC">
    <div class="meta">Found on: <b>${esc(dr.source || 'Company site')}</b> · Resume: ${esc(dr.resume || '')}<span class="tg${dr.resumeKind === 'tailored' ? ' t' : ''}">${dr.resumeKind === 'tailored' ? 'Tailored' : 'Base'}</span></div>
    <div class="row"><button class="yes" id="askYes">Yes, save it</button><button class="no" id="askNo">No</button></div>`;
  $('askR').value = dr.title || '';
  $('askC').value = dr.company || '';
  box.scrollIntoView({ block: 'nearest' });
  $('askYes').onclick = async () => {
    justSaved = true;
    const e = await send({ type: 'answerApply', yes: true, title: $('askR').value, company: $('askC').value });
    box.hidden = true;
    if (e && !e.error) showSaved({ title: e.title, company: e.company, date: e.date, resume: e.resume, resumeKind: e.resumeKind });
  };
  $('askNo').onclick = async () => { await send({ type: 'answerApply', yes: false }); box.hidden = true; };
}

// ---------- After saving: "Application submitted" for 5 seconds, then the normal panel ----------
// Nothing is kept: a refresh or the next application never shows it again.
let subTimer = null;
function showSaved(sv) {
  if (!sv || subTimer) return;   // already showing (the panel and the page can both report the same save)
  clearInterval(subTimer);
  $('ask').hidden = true;
  const d = sv.date ? new Date(sv.date) : new Date();
  const when = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const what = [sv.title, sv.company].filter(Boolean).map(esc).join(' · ');
  const tailored = sv.resumeKind === 'tailored';
  let left = 5;
  $('savedView').innerHTML = `<div class="sub"><i class="ok">✓</i><b>Application submitted</b><div class="s">${what || 'Saved to your applications'}</div>
    <div class="s" style="color:var(--mute);font-size:13px">Resume: ${esc(sv.resume || base?.name || 'Your resume')} (${tailored ? 'Tailored' : 'Base'}) · ${esc(when)}</div>
    <a id="viewApps">View in Applications</a><div class="cd" id="cd">Back to Lionfill in ${left}s</div></div>`;
  $('savedView').hidden = false;
  document.querySelector('main').classList.add('saved');
  $('viewApps').onclick = () => send({ type: 'openInfo', section: 'apps' });
  subTimer = setInterval(() => {
    left -= 1;
    if (left > 0) { const c = $('cd'); if (c) c.textContent = `Back to Lionfill in ${left}s`; return; }
    endSaved();
  }, 1000);
}
function endSaved() {
  clearInterval(subTimer); subTimer = null;
  $('savedView').hidden = true;
  $('savedView').innerHTML = '';
  document.querySelector('main').classList.remove('saved');
  // The application is over: the next one starts fresh
  filledKey = ''; filledFields = []; signedKey = ''; anyway = ''; lastNotes = []; lastFixes = [];
  $('result').innerHTML = '<div class="empty">Click Autofill to fill this page. A checklist of every field will show here.</div>';
  renderRecent();
  renderJob();
}

// ---------- Header / footer ----------
$('min').onclick = () => parent.postMessage({ ja: 'minimize' }, '*');
const openInfo = () => send({ type: 'openInfo' });
$('info').onclick = openInfo;
$('info2').onclick = openInfo;

// ---------- Messages from the page ----------
window.addEventListener('message', async (e) => {
  if (e.source !== parent || !verified) return;
  const d = e.data || {};
  if (d.t !== TOKEN) return;
  if (d.ja === 'autofill') autofill();
  if (d.ja === 'ask') { if (!subTimer) showAsk(d.draft); }
  if (d.ja === 'saved') showSaved(d.saved);
  if (d.ja === 'page') {
    page = d.info || {};
    ctx = (await send({ type: 'jobContext' })) || {};
    // Same address, but the fields we filled are mostly gone: the site moved to its next page
    const now = new Set(page.fields || []);
    const gone = filledFields.length >= 3 && filledFields.filter((k) => now.has(k)).length < filledFields.length / 2;
    if (gone) pageTurn++;
    const key = (page.url || '').split('#')[0] + '|' + (page.step || '') + '|' + pageTurn;
    const isNew = key !== pageKey;
    if (isNew) filledFields = [];
    pageKey = key;
    if (anyway && anyway !== (page.url || '').split('#')[0]) anyway = '';
    renderJob();
    // Sign-in page while applying: fill email and name right away; the password is left for the person
    if (page.kind === 'signin' && active && !busy && !subTimer && signedKey !== pageKey) { signedKey = pageKey; autofill(); }
    if (isNew && page.kind === 'application' && filledKey) {
      $('fill').textContent = 'Autofill this page';
      if (settings.autoFillPages) autofill();
      else $('result').innerHTML = '<div class="empty">New page. Click Autofill to fill it.</div>';
    }
  }
});

chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local') return;
  if (ch.baseResume) {
    base = ch.baseResume.newValue || null;
    if (!active || active.isBase) active = base ? { ...base, isBase: true } : null;
    renderResume();
  }
  if (ch.settings) { settings = ch.settings.newValue || {}; $('auto').checked = !!settings.autoFillPages; }
  if (ch.applications) {
    const n = ch.applications.newValue || [], o = ch.applications.oldValue || [];
    renderRecent();
    if (n.length > o.length && !justSaved && !subTimer) toast(`✅ Saved to your applications: ${n[0].title || 'this job'}${n[0].company ? ' at ' + n[0].company : ''}.`);
  }
});

init();
