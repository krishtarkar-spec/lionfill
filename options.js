import { loadResume, fmtDate } from './parser.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TABS = [
  ['resume', 'Resume'], ['personal', 'Personal'], ['work', 'Work Experience'], ['edu', 'Education'], ['skills', 'Skills'],
  ['eeo', 'Equal Employment'], ['prefs', 'Preferences'], ['answers', 'Saved answers'], ['apps', 'Applications'], ['settings', 'Settings'],
];
const YN = ['', 'Yes', 'No'];
const DECLINE = 'I do not wish to answer';
const PERSONAL = [
  ['Name', [['firstName', 'First name'], ['middleName', 'Middle name'], ['lastName', 'Last name'], ['preferredName', 'Preferred name'], ['pronouns', 'Pronouns', ['', 'He/him', 'She/her', 'They/them', DECLINE]]]],
  ['Contact', [['email', 'Email'], ['phone', 'Phone'], ['phoneType', 'Phone type', ['', 'Mobile', 'Home', 'Work']]]],
  ['Address', [['street', 'Address line 1'], ['street2', 'Address line 2'], ['city', 'City'], ['county', 'County'], ['state', 'State'], ['zip', 'ZIP code'], ['country', 'Country']]],
  ['Links', [['linkedin', 'LinkedIn URL'], ['github', 'GitHub URL'], ['portfolio', 'Portfolio / website']]],
];
const EEO = [
  ['', [
    ['gender', 'Gender', ['', 'Male', 'Female', 'Non-binary', DECLINE]],
    ['hispanic', 'Hispanic or Latino?', ['', 'Yes', 'No', DECLINE]],
    ['race', 'Race / ethnicity', ['', 'American Indian or Alaska Native', 'Asian', 'Black or African American', 'Native Hawaiian or Other Pacific Islander', 'White', 'Two or More Races', DECLINE]],
    ['veteran', 'Veteran status', ['', 'I am not a protected veteran', 'I identify as one or more of the classifications of protected veteran', DECLINE]],
    ['disability', 'Disability status', ['', 'No, I do not have a disability', 'Yes, I have a disability', DECLINE]],
  ]],
];
const PREFS = [
  ['Work authorization', [
    ['workAuthorized', 'Authorized to work in the US?', YN],
    ['needsSponsorship', 'Will you need visa sponsorship?', YN],
    ['authBasis', 'Work authorization status (e.g. F-1 OPT)'],
    ['over18', 'Are you 18 or older?', YN],
  ]],
  ['Job preferences', [
    ['relocate', 'Willing to relocate?', YN],
    ['salary', 'Salary expectation'], ['startDate', 'Start date / notice period'],
    ['hearAbout', 'How did you hear about us? (when not from a job board)'],
  ]],
];
const DEFAULTS = { country: 'United States', over18: 'Yes', phoneType: 'Mobile', hearAbout: 'Job board' };

let profile = {}, base = null, custom = [], settings = {}, apps = [];
let dirty = false;
const markDirty = () => { dirty = true; $('saved').textContent = 'Unsaved changes'; $('saved').style.color = '#b45309'; };

// ---------- Tabs ----------
function showTab(id) {
  document.querySelectorAll('.wnav button').forEach((b) => b.classList.toggle('on', b.dataset.t === id));
  document.querySelectorAll('.wpane>div').forEach((d) => d.classList.toggle('on', d.dataset.pane === id));
  try { history.replaceState(null, '', id === 'home' ? location.pathname : '#' + id); } catch {}
}
$('wnav').innerHTML = TABS.map(([id, t]) => (id === 'settings' ? '<hr>' : '') + `<button data-t="${id}">${esc(t)}</button>`).join('');
$('wnav').onclick = (e) => { const b = e.target.closest('button'); if (b) showTab(b.dataset.t); };

// ---------- Simple field grids ----------
// Tell Chrome what each box is, so picking a saved Google address/contact fills it
const AC = { firstName: 'given-name', middleName: 'additional-name', lastName: 'family-name', preferredName: 'nickname', email: 'email', phone: 'tel',
  street: 'address-line1', street2: 'address-line2', city: 'address-level2', state: 'address-level1', zip: 'postal-code', country: 'country-name', portfolio: 'url' };
const AC_TYPE = { email: 'email', phone: 'tel' };
function grid(el, schema) {
  el.innerHTML = schema.map(([title, fields]) => (title ? `<h4>${esc(title)}</h4>` : '') + fields.map(([k, label, opts]) => {
    const v = profile[k] || '';
    const list = opts && v && !opts.includes(v) ? [...opts, v] : opts;
    const ctl = list
      ? `<select id="pf-${k}" name="${k}" autocomplete="${AC[k] || 'off'}" data-k="${k}">${list.map((o) => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>${esc(o || '—')}</option>`).join('')}</select>`
      : `<input type="${AC_TYPE[k] || 'text'}" id="pf-${k}" name="${k}" autocomplete="${AC[k] || 'off'}" data-k="${k}" value="${esc(v)}">`;
    return `<div><label class="l" for="pf-${k}">${esc(label)}</label>${ctl}</div>`;
  }).join('')).join('');
}
function renderGrids() { grid($('g-personal'), PERSONAL); grid($('g-eeo'), EEO); grid($('g-prefs'), PREFS); }

// ---------- Resume ----------
function renderParsed() {
  if (!base) { $('parsed').innerHTML = '<span class="muted">No Base Resume saved yet.</span>'; return; }
  const p = base.parsed, c = p.contact || {};
  $('parsed').innerHTML = `
    <div><b>${esc(base.name)}</b> <span class="muted">· set ${esc(new Date(base.addedAt).toLocaleDateString())}</span></div>
    ${(p.warnings || []).length ? `<div class="warn">${esc(p.warnings.join(' · '))}</div>` : ''}
    <div class="muted">${esc([c.name, c.email, c.phone, c.location].filter(Boolean).join(' · '))}</div>
    <div class="muted">${p.experience.length} jobs · ${p.education.length} schools · ${p.skills.length} skills. See the Work Experience, Education and Skills tabs.</div>`;
}

const dateText = (d) => (!d ? '' : d.present ? 'Present' : (d.month ? String(d.month).padStart(2, '0') + '/' : '') + d.year);
function parseDateText(s) {
  s = (s || '').trim();
  if (!s) return null;
  if (/^present|current|now$/i.test(s)) return { present: true };
  let m = s.match(/^(\d{1,2})\s*[/-]\s*(\d{4})$/);
  if (m) return { month: +m[1], year: +m[2] };
  m = s.match(/(\d{4})/);
  return m ? { year: +m[1] } : null;
}

function renderWork() {
  const xp = base?.parsed?.experience || [];
  $('work').innerHTML = xp.length ? xp.map((j, i) => `
    <div class="xp" data-i="${i}">
      <div class="top"><span>Job ${i + 1}</span><button class="rm" data-rmjob="${i}">Remove job</button></div>
      <div class="g2">
        <div><label class="l">Job title</label><input type="text" data-f="title" value="${esc(j.title)}"></div>
        <div><label class="l">Company</label><input type="text" data-f="company" value="${esc(j.company)}"></div>
        <div><label class="l">Location</label><input type="text" data-f="location" value="${esc(j.location)}"></div>
        <div><label class="l">From (MM/YYYY)</label><input type="text" data-f="start" value="${esc(dateText(j.start))}"></div>
        <div><label class="l">To (MM/YYYY or Present)</label><input type="text" data-f="end" value="${esc(j.current ? 'Present' : dateText(j.end))}"></div>
      </div>
      <div class="lab2">Bullets</div>
      ${j.bullets.map((b, k) => `<div class="bul"><span>•</span><textarea data-b="${k}">${esc(b)}</textarea><button data-rmb="${k}" title="Remove bullet">✕</button></div>`).join('')}
      <button class="addb" data-addb style="margin-top:6px">+ Add bullet</button>
    </div>`).join('') : '<p class="hint">No jobs yet. Set a Base Resume or add one.</p>';
}

function readWork() {
  if (!base) return;
  base.parsed.experience = [...$('work').querySelectorAll('.xp')].map((d) => {
    const f = (k) => d.querySelector(`[data-f="${k}"]`).value.trim();
    const end = parseDateText(f('end'));
    return {
      title: f('title'), company: f('company'), location: f('location'),
      start: parseDateText(f('start')), end: end?.present ? null : end, current: !!end?.present,
      bullets: [...d.querySelectorAll('[data-b]')].map((t) => t.value.trim()).filter(Boolean),
    };
  });
}

$('work').addEventListener('click', (e) => {
  const t = e.target;
  if (t.dataset.rmjob != null) { readWork(); base.parsed.experience.splice(+t.dataset.rmjob, 1); renderWork(); markDirty(); }
  else if (t.dataset.rmb != null) { t.closest('.bul').remove(); markDirty(); }
  else if (t.hasAttribute('data-addb')) {
    t.insertAdjacentHTML('beforebegin', '<div class="bul"><span>•</span><textarea data-b></textarea><button data-rmb title="Remove bullet">✕</button></div>');
    t.previousElementSibling.querySelector('textarea').focus();
    markDirty();
  }
});
$('addJob').onclick = () => {
  ensureBase(); readWork();
  base.parsed.experience.push({ title: '', company: '', location: '', start: null, end: null, current: false, bullets: [] });
  renderWork(); markDirty();
};

function renderEdu() {
  const ed = base?.parsed?.education || [];
  $('edu').innerHTML = ed.length ? ed.map((e, i) => `
    <div class="xp" data-i="${i}">
      <div class="top"><span>School ${i + 1}</span><button class="rm" data-rmedu="${i}">Remove</button></div>
      <div class="g2">
        <div><label class="l">School</label><input type="text" data-f="school" value="${esc(e.school)}"></div>
        <div><label class="l">Degree</label><input type="text" data-f="degree" value="${esc(e.degree)}"></div>
        <div><label class="l">Field of study</label><input type="text" data-f="field" value="${esc(e.field)}"></div>
        <div><label class="l">GPA</label><input type="text" data-f="gpa" value="${esc(e.gpa)}"></div>
        <div><label class="l">Location</label><input type="text" data-f="location" value="${esc(e.location)}"></div>
        <div><label class="l">From (MM/YYYY)</label><input type="text" data-f="start" value="${esc(dateText(e.start))}"></div>
        <div><label class="l">To (MM/YYYY)</label><input type="text" data-f="end" value="${esc(dateText(e.end))}"></div>
      </div>
    </div>`).join('') : '<p class="hint">No schools yet. Set a Base Resume or add one.</p>';
}
function readEdu() {
  if (!base) return;
  base.parsed.education = [...$('edu').querySelectorAll('.xp')].map((d, i) => {
    const f = (k) => d.querySelector(`[data-f="${k}"]`).value.trim();
    const old = base.parsed.education[+d.dataset.i] || {};
    return { ...old, school: f('school'), degree: f('degree'), field: f('field'), gpa: f('gpa'), location: f('location'), start: parseDateText(f('start')), end: parseDateText(f('end')) };
  });
}
$('edu').addEventListener('click', (e) => {
  if (e.target.dataset.rmedu != null) { readEdu(); base.parsed.education.splice(+e.target.dataset.rmedu, 1); renderEdu(); markDirty(); }
});
$('addEdu').onclick = () => { ensureBase(); readEdu(); base.parsed.education.push({ school: '', degree: '', field: '', gpa: '', location: '', start: null, end: null }); renderEdu(); markDirty(); };

function renderSkills() {
  const s = base?.parsed?.skills || [];
  $('skills').innerHTML = s.length ? s.map((k, i) => `<button data-sk="${i}" title="Remove">${esc(k)}</button>`).join('') : '<span class="hint">No skills yet.</span>';
}
$('skills').onclick = (e) => { const i = e.target.dataset.sk; if (i == null) return; base.parsed.skills.splice(+i, 1); renderSkills(); markDirty(); };
const addSkill = () => {
  const v = $('newSkill').value.trim();
  if (!v) return;
  ensureBase();
  if (!base.parsed.skills.some((s) => s.toLowerCase() === v.toLowerCase())) base.parsed.skills.push(v);
  $('newSkill').value = '';
  renderSkills(); markDirty();
};
$('addSkill').onclick = addSkill;

// ---------- Languages (under Skills) ----------
const LANG_LEVELS = ['Basic', 'Intermediate', 'Advanced', 'Fluent', 'Native'];
const LANG_SKILLS = [['reading', 'Reading'], ['writing', 'Writing'], ['speaking', 'Speaking'], ['understanding', 'Understanding']];
function renderLangs() {
  const L = Array.isArray(profile.languages) ? profile.languages : [];
  $('langs').innerHTML = L.map((l, i) => `<div class="lrow" data-li="${i}"><div class="lh"><input type="text" data-ln value="${esc(l.name || '')}" placeholder="Language" aria-label="Language"><button class="addb" data-rml="${i}">Remove</button></div>
    <div class="lg">${LANG_SKILLS.map(([k, t]) => `<div><label class="l">${t}</label><select data-lk="${k}">${['', ...LANG_LEVELS].map((v) => `<option${(l[k] || '') === v ? ' selected' : ''}>${v}</option>`).join('')}</select></div>`).join('')}</div></div>`).join('');
}
function readLangs() {
  profile.languages = [...document.querySelectorAll('#langs .lrow')].map((r) => {
    const o = { name: r.querySelector('[data-ln]').value.trim() };
    r.querySelectorAll('[data-lk]').forEach((s) => { o[s.dataset.lk] = s.value; });
    return o;
  }).filter((l) => l.name);
}
$('addLang').onclick = () => { readLangs(); profile.languages.push({ name: '', reading: '', writing: '', speaking: '', understanding: '' }); renderLangs(); markDirty(); $('langs').querySelector('.lrow:last-child [data-ln]')?.focus(); };
$('langs').addEventListener('click', (e) => { const i = e.target.dataset.rml; if (i == null) return; readLangs(); profile.languages.splice(+i, 1); renderLangs(); markDirty(); });
$('langs').addEventListener('change', markDirty);
$('newSkill').onkeydown = (e) => { if (e.key === 'Enter') addSkill(); };

function ensureBase() {
  if (!base) base = { name: 'Entered by hand', type: '', dataUrl: '', addedAt: Date.now(), parsed: { contact: {}, experience: [], education: [], skills: [], warnings: [] } };
}

async function takeFile(file) {
  if (!file) return;
  $('parsed').textContent = 'Reading ' + file.name + '…';
  try {
    const r = await loadResume(file);
    readWork(); readEdu();
    if (base && !$('sync').checked) {
      // Keep the Work Experience, Education and Skills you edited here
      r.parsed.experience = base.parsed.experience;
      r.parsed.education = base.parsed.education;
      r.parsed.skills = base.parsed.skills;
    }
    base = r;
    // Copy contact details from the resume into empty boxes
    const c = r.parsed.contact || {}, loc = (c.location || '').split(',');
    const fill = { firstName: c.firstName, lastName: c.lastName, email: c.email, phone: c.phone, linkedin: c.linkedin, github: c.github, city: loc[0]?.trim(), state: loc[1]?.trim() };
    readGrids();
    for (const [k, v] of Object.entries(fill)) if (v && !profile[k]) profile[k] = v;
    renderAll();
    markDirty();
    $('saved').textContent = 'Resume read. Check the tabs, then click Save.';
  } catch (e) {
    $('parsed').innerHTML = `<span class="warn">Couldn't read that file: ${esc(e.message)}</span>`;
  }
}
$('drop').onclick = () => $('file').click();
$('file').onchange = (e) => takeFile(e.target.files[0]);
$('drop').ondragover = (e) => { e.preventDefault(); $('drop').classList.add('over'); };
$('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = (e) => { e.preventDefault(); $('drop').classList.remove('over'); takeFile(e.dataTransfer.files[0]); };

// ---------- Saved answers ----------
function qaRow(q = '', a = '', extra = {}) {
  const d = document.createElement('div');
  d.className = 'qa';
  d.dataset.extra = JSON.stringify(extra);
  d.innerHTML = `<input type="text" placeholder="Question contains… e.g. clearance" value="${esc(q)}"><input type="text" placeholder="Answer" value="${esc(a)}"><button class="rm" title="Remove">✕</button>`;
  d.querySelector('button').onclick = () => { d.remove(); markDirty(); };
  $('qas').appendChild(d);
}
$('addqa').onclick = () => { qaRow(); markDirty(); };

// ---------- Applications ----------
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const STATUSES = ['Applied', 'Assessment', 'Interview', 'Rejected', 'Offer letter'];
const SCOLOR = { Applied: '#9ca3af', Assessment: '#f59e0b', Interview: '#0ea5e9', Rejected: '#ef4444', 'Offer letter': '#22c55e' };
const scls = (st) => 's-' + (st === 'Offer letter' ? 'Offer' : st);
let resumes = {}, baseHistory = [];
let aSort = { key: 'date', dir: -1 }, fStatus = '', fBoard = '', fRes = '', aq = '';
const resKey = (a) => a.resumeId || 'name:' + (a.resume || '');
const statusOf = (a) => a.status || 'Applied';

async function saveApps() { await chrome.storage.local.set({ applications: apps }); }

function resumeCell(a) {
  if (!a.resume) return '<span class="muted">—</span>';
  const tag = a.resumeKind === 'tailored' ? '<span class="rtag tail">Tailored</span>' : '<span class="rtag base">Base</span>';
  const r = a.resumeId && resumes[a.resumeId];
  if (r && r.dataUrl) return `<div class="rc">${tag}<button class="linkish" data-open="${esc(a.resumeId)}" title="Open ${esc(a.resume)}">${esc(a.resume)}</button></div>`;
  return `<div class="rc">${tag}<span class="linkish off" title="${esc(a.resume)}: this file wasn't kept (saved before Lionfill stored resume files)">${esc(a.resume)}</span></div>`;
}

function renderApps() {
  const total = apps.length;
  const c = Object.fromEntries(STATUSES.map((st) => [st, apps.filter((a) => statusOf(a) === st).length]));
  $('chips').innerHTML = `<button class="chip${!fStatus ? ' on' : ''}" data-s=""><b>${total}</b> All</button>` +
    STATUSES.map((st) => `<button class="chip${fStatus === st ? ' on' : ''}" data-s="${st}"><i class="dot" style="background:${SCOLOR[st]}"></i><b>${c[st]}</b> ${st}</button>`).join('');
  const boards = [...new Set(apps.map((a) => a.source).filter(Boolean))].sort();
  $('fBoard').innerHTML = '<option value="">All job boards</option>' + boards.map((b) => `<option${fBoard === b ? ' selected' : ''}>${esc(b)}</option>`).join('');
  $('fStatus').innerHTML = '<option value="">All statuses</option>' + STATUSES.map((st) => `<option${fStatus === st ? ' selected' : ''}>${st}</option>`).join('');
  const resList = [...new Map(apps.filter((a) => a.resume).map((a) => [resKey(a), a.resume])).entries()];
  $('fRes').innerHTML = '<option value="">All resumes</option>' + resList.map(([k, n]) => `<option value="${esc(k)}"${fRes === k ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const COLS = [['date', 'Date'], ['title', 'Role'], ['company', 'Company'], ['source', 'Job board'], ['status', 'Status'], ['resume', 'Resume used']];
  $('appHead').innerHTML = '<th>#</th>' + COLS.map(([k, t]) => `<th><button data-k="${k}">${t} ${aSort.key === k ? `<span class="ar">${aSort.dir > 0 ? '▲' : '▼'}</span>` : ''}</button></th>`).join('') + '<th></th>';
  const q = aq.trim().toLowerCase();
  const val = (a, k) => (k === 'status' ? statusOf(a) : k === 'title' ? a.title || hostOf(a.url) : k === 'company' ? a.company || hostOf(a.url) : a[k] || '');
  const list = apps.filter((a) => (!fStatus || statusOf(a) === fStatus) && (!fBoard || a.source === fBoard) && (!fRes || resKey(a) === fRes) && (!q || (val(a, 'title') + ' ' + val(a, 'company')).toLowerCase().includes(q)))
    .sort((a, b) => String(val(a, aSort.key)).localeCompare(String(val(b, aSort.key))) * aSort.dir || (Date.parse(b.date) - Date.parse(a.date)));
  $('appCount').textContent = !total ? 'No applications saved yet.' : list.length === total ? `${total} application${total === 1 ? '' : 's'}` : `Showing ${list.length} of ${total} applications`;
  $('apps').querySelector('tbody').innerHTML = list.map((a, i) => `<tr>
    <td class="num">${i + 1}</td>
    <td style="white-space:nowrap">${esc(new Date(a.date).toLocaleDateString())}</td>
    <td><div class="ed" contenteditable="plaintext-only" role="textbox" aria-label="Role" data-id="${esc(a.id)}" data-f="title">${esc(val(a, 'title'))}</div>${a.external ? '<span class="xtag" title="You added this one yourself">External</span>' : ''}</td>
    <td><div class="ed" contenteditable="plaintext-only" role="textbox" aria-label="Company" data-id="${esc(a.id)}" data-f="company">${esc(val(a, 'company'))}</div></td>
    <td>${esc(a.source || '')}</td>
    <td><select class="st ${scls(statusOf(a))}" data-id="${esc(a.id)}" aria-label="Status">${STATUSES.map((st) => `<option${st === statusOf(a) ? ' selected' : ''}>${st}</option>`).join('')}</select></td>
    <td>${resumeCell(a)}</td>
    <td style="white-space:nowrap">${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">Link</a> ` : ''}<button class="rm" data-del="${esc(a.id)}" title="Delete">✕</button></td></tr>`).join('');
}
const byId = (id) => apps.find((a) => a.id === id);

// ---------- Add an application yourself (marked External) ----------
const BOARD_LIST = ['LinkedIn', 'Indeed', 'Handshake', 'Glassdoor', 'ZipRecruiter', 'Company site', 'Referral', 'Other'];
let draft = null; // { file: {name, dataUrl, type} } while the new row is being typed
async function hashId(dataUrl) {
  const b64 = String(dataUrl || '').split(',')[1] || '';
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(h)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}
function addDraftRow() {
  if (document.querySelector('#apps tr.draft')) { document.querySelector('#apps tr.draft [data-d=title]').focus(); return; }
  draft = { file: null };
  const today = new Date(); const iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const tr = document.createElement('tr');
  tr.className = 'draft';
  tr.innerHTML = `<td class="num">+</td>
    <td><input type="date" data-d="date" value="${iso}" aria-label="Date"></td>
    <td><input data-d="title" placeholder="Role" aria-label="Role"><span class="xtag">External</span></td>
    <td><input data-d="company" placeholder="Company" aria-label="Company"></td>
    <td><input data-d="source" list="boardList" placeholder="Job board" aria-label="Job board"><datalist id="boardList">${BOARD_LIST.map((b) => `<option value="${b}">`).join('')}</datalist></td>
    <td><select data-d="status" aria-label="Status">${STATUSES.map((st) => `<option>${st}</option>`).join('')}</select></td>
    <td><select data-d="res" aria-label="Resume used"><option value="base">Base resume</option><option value="add">Add resume</option></select>
      <div data-slot></div><div class="dhint">Saves once role and company are in</div></td>
    <td><button class="rm" data-cancel title="Discard">✕</button></td>`;
  const tb = $('apps').querySelector('tbody');
  tb.insertBefore(tr, tb.firstChild);
  tr.querySelector('[data-d=title]').focus();
  const slot = tr.querySelector('[data-slot]');
  const fileIn = Object.assign(document.createElement('input'), { type: 'file', accept: '.pdf,.docx,.doc', hidden: true });
  tr.appendChild(fileIn);
  const takeFile = (f) => {
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { draft.file = { name: f.name, dataUrl: rd.result, type: f.type }; showSlot(); trySave(); };
    rd.readAsDataURL(f);
  };
  const showSlot = () => {
    if (tr.querySelector('[data-d=res]').value !== 'add') { slot.innerHTML = ''; return; }
    slot.innerHTML = `<div class="dz${draft.file ? ' on' : ''}" title="${esc(draft.file ? draft.file.name : '')}">${draft.file ? esc(draft.file.name) : 'Drop or choose a file'}</div>`;
    const dz = slot.firstChild;
    dz.onclick = () => fileIn.click();
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('on'); };
    dz.ondragleave = () => { if (!draft.file) dz.classList.remove('on'); };
    dz.ondrop = (e) => { e.preventDefault(); takeFile(e.dataTransfer.files[0]); };
  };
  fileIn.onchange = () => takeFile(fileIn.files[0]);
  tr.querySelector('[data-d=res]').onchange = () => { showSlot(); trySave(); };
  tr.querySelector('[data-cancel]').onclick = () => { draft = null; tr.remove(); };
  tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); trySave(true); } });
  tr.addEventListener('focusout', (e) => { if (!tr.contains(e.relatedTarget)) trySave(); });
  let saving = false;
  async function trySave(force) {
    if (saving || !draft) return;
    const v = (k) => (tr.querySelector(`[data-d=${k}]`)?.value || '').replace(/\s+/g, ' ').trim();
    const title = v('title'), company = v('company');
    const hint = tr.querySelector('.dhint');
    if (!title || !company) { if (force) hint.textContent = 'Add the role and company first'; return; }
    const pick = v('res');
    if (pick === 'add' && !draft.file) { if (force) hint.textContent = 'Drop the resume, or pick Base resume'; return; }
    saving = true;
    let resume = '', resumeId = null, resumeKind = 'base';
    if (pick === 'add') {
      resumeId = await hashId(draft.file.dataUrl);
      if (!resumes[resumeId]) resumes[resumeId] = { name: draft.file.name, dataUrl: draft.file.dataUrl, type: draft.file.type || '', kind: 'tailored', added: Date.now() };
      await chrome.storage.local.set({ resumes });
      resume = draft.file.name; resumeKind = resumes[resumeId].kind === 'base' ? 'base' : 'tailored';
    } else if (base && base.dataUrl) {
      resumeId = await hashId(base.dataUrl);
      if (!resumes[resumeId]) { resumes[resumeId] = { name: base.name, dataUrl: base.dataUrl, type: base.type || '', kind: 'base', added: Date.now() }; await chrome.storage.local.set({ resumes }); }
      resume = base.name;
    }
    const d = v('date');
    const now = new Date();
    const todayIso = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const date = d && d !== todayIso ? new Date(d + 'T12:00:00').toISOString() : now.toISOString();
    apps.unshift({ id: crypto.randomUUID(), date, title, company, source: v('source') || 'Other', status: v('status') || 'Applied', resume, resumeKind, resumeId, url: '', external: true });
    draft = null;
    await saveApps();
    renderApps();
  }
}
$('addApp').onclick = addDraftRow;
$('chips').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { fStatus = b.dataset.s; renderApps(); } };
$('fStatus').onchange = (e) => { fStatus = e.target.value; renderApps(); };
$('fBoard').onchange = (e) => { fBoard = e.target.value; renderApps(); };
$('fRes').onchange = (e) => { fRes = e.target.value; renderApps(); };
$('aq').oninput = (e) => { aq = e.target.value; renderApps(); };
$('appHead').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; aSort = aSort.key === k ? { key: k, dir: -aSort.dir } : { key: k, dir: k === 'date' ? -1 : 1 }; renderApps(); };
$('apps').addEventListener('change', async (e) => {
  const sel = e.target.closest('select.st'); if (!sel) return;
  const a = byId(sel.dataset.id); if (!a) return;
  a.status = sel.value; await saveApps();
});
$('apps').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.f) { e.preventDefault(); e.target.blur(); } });
$('apps').addEventListener('focusout', async (e) => {
  const d = e.target.closest('.ed'); if (!d) return;
  const a = byId(d.dataset.id); if (!a) return;
  const v = d.textContent.replace(/\s+/g, ' ').trim();
  if (v && v !== a[d.dataset.f]) { a[d.dataset.f] = v; await saveApps(); }
});
$('apps').addEventListener('click', async (e) => {
  const del = e.target.closest('[data-del]');
  if (del) { if (!confirm('Delete this application from your list?')) return; apps = apps.filter((a) => a.id !== del.dataset.del); await saveApps(); renderApps(); return; }
  const op = e.target.closest('[data-open]');
  if (op) openResume(op.dataset.open);
});
// Open the exact resume file in a new tab
function openResume(id) {
  const r = resumes[id];
  if (!r || !r.dataUrl) return;
  const [head, b64] = r.dataUrl.split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || r.type || 'application/pdf';
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  if (/pdf/.test(mime)) window.open(url, '_blank');
  else { const a = document.createElement('a'); a.href = url; a.download = r.name; a.click(); }
}
$('csv').onclick = () => {
  const W = (vals, min, max) => Math.max(min, Math.min(max, Math.max(...vals.map((v) => String(v ?? '').length)) + 2));
  const data = apps.map((a, i) => [i + 1, a.date ? new Date(a.date) : '', a.title || hostOf(a.url), a.company || hostOf(a.url), a.source || '', statusOf(a), a.resume || '', a.resumeKind === 'tailored' ? 'Tailored' : 'Base', a.url || '', a.external ? 'You (External)' : 'Lionfill']);
  const heads = ['#', 'Date', 'Role', 'Company', 'Job board', 'Status', 'Resume used', 'Resume type', 'Link', 'Added by'];
  const types = ['number', 'date', 'text', 'text', 'text', 'text', 'text', 'text', 'link', 'text'];
  const max = [6, 14, 50, 35, 18, 16, 45, 14, 60, 16];
  const cols = heads.map((h, c) => ({ head: h, type: types[c], width: c === 1 ? 14 : W([h, ...data.map((r) => r[c])], h.length + 4, max[c]) }));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(globalThis.LFXlsx.build(cols, data));
  a.download = 'lionfill-applications.xlsx';
  a.click();
};

// ---------- Previous Base Resumes ----------
function renderPrevBase() {
  // Older Bases, newest first, each file once, not the one in use now
  const cur = baseHistory.find((b) => !b.until);
  const seen = new Set(cur ? [cur.id] : []);
  const prev = baseHistory.filter((b) => b.until).slice().reverse().filter((b) => !seen.has(b.id) && seen.add(b.id));
  const d = (t) => new Date(t).toLocaleDateString();
  $('prevBase').innerHTML = prev.length ? prev.map((b) => `<li><span>${resumes[b.id] ? `<button class="linkish" data-open="${esc(b.id)}">${esc(b.name)}</button>` : esc(b.name)} <span class="muted">· Base ${d(b.from)} – ${d(b.until)}</span></span>${resumes[b.id] ? `<button class="addb" data-makebase="${esc(b.id)}">Make Base again</button>` : ''}</li>`).join('')
    : '<li class="none">None yet. When you set a new Base Resume, the old one is kept here.</li>';
}
$('prevBase').onclick = async (e) => {
  const op = e.target.closest('[data-open]'); if (op) { openResume(op.dataset.open); return; }
  const mk = e.target.closest('[data-makebase]'); if (!mk) return;
  const r = resumes[mk.dataset.makebase]; if (!r) return;
  const [head, b64] = r.dataUrl.split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || r.type;
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  await takeFile(new File([bytes], r.name, { type: mime }));
};

// ---------- Sites hidden with the × on the logo ----------
async function renderHidden() {
  const { hiddenSites = [] } = await chrome.storage.local.get('hiddenSites');
  $('hiddenSites').innerHTML = hiddenSites.length
    ? hiddenSites.map((h, i) => `<div class="qa" style="grid-template-columns:1fr auto"><span>${esc(h)}</span><button class="rm" data-unhide="${i}" title="Show it again on this site">✕</button></div>`).join('')
    : 'None. Use the × on the logo to hide the panel on a site.';
}
$('hiddenSites').onclick = async (e) => {
  const i = e.target.dataset.unhide;
  if (i == null) return;
  const { hiddenSites = [] } = await chrome.storage.local.get('hiddenSites');
  hiddenSites.splice(+i, 1);
  await chrome.storage.local.set({ hiddenSites });
  renderHidden();
};

// ---------- Export / Import ----------
const DATA_KEYS = ['profile', 'custom', 'settings', 'baseResume', 'applications', 'resumes', 'baseHistory', 'hiddenSites', 'presetsV1', 'account'];
$('exportAll').onclick = async () => {
  const data = await chrome.storage.local.get(DATA_KEYS);
  const blob = new Blob([JSON.stringify({ lionfill: 1, exported: new Date().toISOString(), data })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'lionfill-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  $('ioMsg').textContent = 'Saved to your Downloads folder.';
};
$('importAll').onclick = () => $('importFile').click();
$('importFile').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    const data = j && j.data ? j.data : j; // also accepts a plain copy of the storage
    const picked = Object.fromEntries(DATA_KEYS.filter((k) => k in data).map((k) => [k, data[k]]));
    if (!Object.keys(picked).length) throw new Error('This file has no Lionfill data in it.');
    const n = (picked.applications || []).length;
    if (!confirm(`Import this file? It replaces your current Lionfill info${n ? ` and brings in ${n} application${n === 1 ? '' : 's'}` : ''}.`)) return;
    await chrome.storage.local.set(picked);
    await chrome.runtime.sendMessage({ type: 'migrate' }).catch(() => {});
    dirty = false;
    location.reload();
  } catch (err) {
    $('ioMsg').textContent = "Couldn't import that file: " + err.message;
  }
};

// ---------- Work status ----------
async function changeWorkStatus(ws) {
  if (dirty) await saveAll();
  await chrome.runtime.sendMessage({ type: 'setWorkStatus', status: ws });
  const st = await chrome.storage.local.get(['profile', 'custom']);
  profile = st.profile || {};
  custom = st.custom || [];
  $('qas').innerHTML = '';
  custom.forEach(({ q, a, ...extra }) => qaRow(q, a, extra));
  renderGrids();
}
$('workStatus').onchange = (e) => { if (e.target.value) changeWorkStatus(e.target.value); };

// ---------- Google backup ----------
const ago = (t) => { if (!t) return 'not yet'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : new Date(t).toLocaleString(); };
async function renderGoogle() {
  const { google: g = {}, settings: s0 = {} } = await chrome.storage.local.get(['google', 'settings']);
  const mode = s0.backupResumes === 'all' ? 'all' : 'base';
  if (!g.signedIn) {
    $('gBox').innerHTML = `<p class="hint" style="margin:0 0 10px">Keep your info and applications on any laptop. Saved in a hidden Lionfill folder in your own Google Drive. Lionfill can't see your other files.</p>
      <button class="gbtn" id="gIn"><i>G</i> Sign in with Google</button><div class="errline" id="gErr">${esc(g.error || '')}</div>`;
    $('gIn').onclick = async () => {
      $('gIn').disabled = true; $('gIn').innerHTML = '<i>G</i> Signing in…';
      if (dirty) await saveAll();
      const r = await chrome.runtime.sendMessage({ type: 'gSignIn' }).catch((e) => ({ error: e.message }));
      if (r && r.error) {
        // The box may have been redrawn while signing in, so save the message and redraw instead of writing into an old box
        const { google: cur = {} } = await chrome.storage.local.get('google');
        await chrome.storage.local.set({ google: { ...cur, error: "Couldn't sign in: " + r.error } });
        renderGoogle();
        return;
      }
      if (r && r.restored && r.restored.found) { dirty = false; location.hash = '#settings'; location.reload(); return; }
      renderGoogle();
    };
    return;
  }
  $('gBox').innerHTML = `<div class="okline">✓ Signed in as ${esc(g.email || 'your Google account')} · Last backup: ${esc(ago(g.lastBackup))}</div>
    ${g.error ? `<div class="errline">Last backup failed: ${esc(g.error)}</div>` : ''}
    <p class="hint" style="margin:10px 0 0">Your applications, info and answers are backed up automatically, a few seconds after every change.</p>
    <p class="hint" style="margin:12px 0 4px">Also back up these resume files:</p>
    <label class="opt${mode === 'base' ? ' on' : ''}"><input type="radio" name="bk" value="base"${mode === 'base' ? ' checked' : ''}><span><b>Base Resumes only</b> (default)<small>Every Base you set is kept. Tailored resumes stay on this computer.</small></span></label>
    <label class="opt${mode === 'all' ? ' on' : ''}"><input type="radio" name="bk" value="all"${mode === 'all' ? ' checked' : ''}><span><b>All resumes</b><small>Base and tailored. Each file is stored once, no duplicates.</small></span></label>
    <p class="hint">Backed-up files are never deleted automatically.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="addb" id="gNow">Back up now</button><button class="addb" id="gOut">Sign out</button><button class="danger" id="gDel">Delete my backup</button></div>
    <div class="hint" id="gMsg" style="margin-top:6px"></div>`;
  document.querySelectorAll('input[name=bk]').forEach((r) => r.onchange = async () => {
    const { settings: cur = {} } = await chrome.storage.local.get('settings');
    settings = { ...settings, backupResumes: r.value };
    await chrome.storage.local.set({ settings: { ...cur, backupResumes: r.value } });
    renderGoogle();
  });
  $('gNow').onclick = async () => { $('gMsg').textContent = 'Backing up…'; const r = await chrome.runtime.sendMessage({ type: 'gBackup' }); $('gMsg').textContent = r && r.error ? 'Backup failed: ' + r.error : 'Backed up ✓'; };
  $('gOut').onclick = async () => { await chrome.runtime.sendMessage({ type: 'gSignOut' }); renderGoogle(); };
  $('gDel').onclick = async () => {
    if (!confirm('Delete your Lionfill backup from Google Drive? What\'s on this computer stays.')) return;
    $('gMsg').textContent = 'Deleting…';
    const r = await chrome.runtime.sendMessage({ type: 'gDeleteBackup' });
    $('gMsg').textContent = r && r.error ? 'Couldn\'t delete: ' + r.error : 'Backup deleted.';
  };
}

// ---------- Your Lionfill details ----------
function renderAccount() {
  const a = account || {};
  if (!$('accBox')) return;
  $('accBox').innerHTML = `<div class="g2"><div><label class="l" for="accFirst">First name</label><input id="accFirst" value="${esc(a.first || '')}"></div>
    <div><label class="l" for="accLast">Last name</label><input id="accLast" value="${esc(a.last || '')}"></div></div>
    <label class="l" for="accEmail" style="margin-top:8px;display:block">Email</label><input id="accEmail" type="email" value="${esc(a.email || '')}" placeholder="Not added">
    <div style="display:flex;gap:8px;align-items:center;margin-top:10px"><button class="addb" id="accSave">Save details</button><span class="hint" id="accMsg"></span></div>
    <p class="hint" style="margin-top:6px">Shared with Lionfill's developer only to know who uses Lionfill. See the <a href="terms.html" target="_blank">Terms</a>.</p>`;
  $('accSave').onclick = async () => {
    const first = $('accFirst').value.trim(), last = $('accLast').value.trim(), email = $('accEmail').value.trim();
    if (!first || !last) { $('accMsg').textContent = 'First and last name are required.'; return; }
    if (email && !EMAIL_RE.test(email)) { $('accMsg').textContent = 'That email doesn\'t look right.'; return; }
    account = { ...a, id: a.id || crypto.randomUUID(), first, last, email, agreedAt: a.agreedAt || Date.now() };
    await chrome.storage.local.set({ account });
    $('accMsg').textContent = 'Saved ✓';
  };
}

// ---------- Tour: walks through each page right after setup ----------
const TOUR = [
  { tab: 'resume', spot: ['#drop', '#parsed'], t: 'This is your Base Resume', p: 'Lionfill fills every application from it. Got a tailored version for one job? Drop it in the panel on that application.' },
  { tab: 'personal', t: 'Just the boring bits', p: "Applications ask for these all the time. Add them once and you'll never type your zip code again.", fill: ['street', 'street2', 'zip', 'county'] },
  { tab: 'eeo', spot: ['#g-eeo'], t: 'Questions employers ask', p: 'Set your answers once and Lionfill fills them in for you.', fill: 'all' },
  { tab: 'prefs', t: 'The questions every application sneaks in', p: 'Relocation, salary, start date. Set them once and change them anytime.', fill: ['relocate', 'salary', 'startDate', 'hearAbout'] },
  { tab: 'work', spot: ['#work > *:first-child'], t: 'Your jobs, schools and skills', p: "All read from your resume. Fix anything here and it's fixed everywhere. Education and Skills work the same way." },
  { tab: 'answers', spot: ['#qas'], t: 'Lionfill learns as you apply', p: 'Answer a new question on any application, tick "Save for next time", and it lands here.' },
  { tab: 'apps', spot: ['#chips', '.tablewrap'], t: 'No more application spreadsheets', p: 'Every application you submit is saved: role, company, date and the exact resume you sent. Update the status as you hear back. Interview? Open the resume you applied with in one click.' },
  { tab: 'settings', spot: ['#gBox'], t: "You're all set", p: 'Back up to your own Google Drive, export your data, or replay this tour anytime. Now open any job application and Lionfill takes it from there.' },
];
// The tour: the page goes dark, a spotlight sits on what each step is about, and a card pops in beside it
let tourAt = -1;
let tourEls = null;
function tourLayer() {
  if (tourEls) return tourEls;
  const dim = document.createElement('div'); dim.className = 'tourdim';
  const spot = document.createElement('div'); spot.className = 'tourspot';
  const card = document.createElement('div'); card.className = 'tourc'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
  document.body.append(dim, spot, card);
  requestAnimationFrame(() => dim.classList.add('on'));
  window.addEventListener('resize', placeTour);
  window.addEventListener('scroll', placeTour, { passive: true });
  tourEls = { dim, spot, card };
  return tourEls;
}
function startTour() { tourAt = 0; location.hash = ''; showTour(); }
function endTour() {
  tourAt = -1;
  if (tourEls) {
    const { dim, spot, card } = tourEls;
    dim.classList.remove('on'); spot.style.opacity = 0; card.classList.add('out');
    window.removeEventListener('resize', placeTour); window.removeEventListener('scroll', placeTour);
    setTimeout(() => { dim.remove(); spot.remove(); card.remove(); }, 260);
    tourEls = null;
  }
  document.querySelectorAll('.tour-hl').forEach((x) => x.classList.remove('tour-hl'));
  chrome.storage.local.set({ tourDone: Date.now() });
  showTab('home');
}
function tourTargets(st) {
  if (st.fill && st.fill !== 'all') return st.fill.map((k) => document.querySelector(`[data-k="${k}"]`)?.closest('div')).filter(Boolean);
  const pane = document.querySelector(`.wpane>[data-pane="${st.tab}"]`);
  const els = (st.spot || []).map((q) => pane.querySelector(q) || document.querySelector(q)).filter((e) => e && e.offsetParent !== null);
  return els.length ? els : [pane];
}
function placeTour() {
  if (tourAt < 0 || !tourEls) return;
  const { spot, card } = tourEls;
  const els = tourTargets(TOUR[tourAt]);
  const rs = els.map((e) => e.getBoundingClientRect());
  const pad = 10, vh = innerHeight, vw = innerWidth;
  let l = Math.min(...rs.map((r) => r.left)) - pad, t = Math.min(...rs.map((r) => r.top)) - pad;
  let r = Math.max(...rs.map((x) => x.right)) + pad, b = Math.max(...rs.map((x) => x.bottom)) + pad;
  t = Math.max(t, 8); b = Math.min(b, vh - 8, t + Math.round(vh * 0.42)); // a long list only gets its top lit, so the card fits below
  Object.assign(spot.style, { left: l + 'px', top: t + 'px', width: Math.max(0, r - l) + 'px', height: Math.max(0, b - t) + 'px', opacity: 1 });
  // Card: below the spotlight if it fits, else above, else beside it on the right
  const cw = card.offsetWidth || 380, ch = card.offsetHeight || 200, gap = 16;
  let cx = Math.min(Math.max(16, l), vw - cw - 16), cy;
  if (b + gap + ch < vh - 8) cy = b + gap;
  else if (t - gap - ch > 8) cy = t - gap - ch;
  else { cy = Math.min(Math.max(16, t), vh - ch - 16); cx = r + gap + cw < vw ? r + gap : Math.max(16, l - gap - cw); }
  Object.assign(card.style, { left: cx + 'px', top: cy + 'px' });
}
function showTour() {
  document.querySelectorAll('.tour-hl').forEach((x) => x.classList.remove('tour-hl'));
  const st = TOUR[tourAt];
  showTab(st.tab);
  const pane = document.querySelector(`.wpane>[data-pane="${st.tab}"]`);
  const last = tourAt === TOUR.length - 1;
  const { card } = tourLayer();
  card.classList.remove('pop', 'out');
  card.innerHTML = `<div class="th"><img src="icons/icon48.png" alt=""><span><b class="lion">Lion</b>fill tour</span><span class="tc">${tourAt + 1} of ${TOUR.length}</span></div>
    <div class="tt"><span class="tn">${tourAt + 1}</span>${esc(st.t)}</div><p>${esc(st.p)}</p>
    <div class="tdots">${TOUR.map((_, k) => `<i class="${k === tourAt ? 'on' : k < tourAt ? 'done' : ''}"></i>`).join('')}</div>
    <div class="tf">${tourAt ? '<button class="tbk">Back</button>' : ''}<button class="tnx">${last ? 'Finish' : st.fill ? 'Done, next' : 'Next'}</button>${last ? '' : '<button class="tsk">Skip tour</button>'}</div>`;
  if (st.fill === 'all') pane.querySelectorAll('[data-k]').forEach((el) => el.closest('div')?.classList.add('tour-hl'));
  else (st.fill || []).forEach((k) => document.querySelector(`[data-k="${k}"]`)?.closest('div')?.classList.add('tour-hl'));
  card.querySelector('.tnx').onclick = async () => { if (st.fill && dirty) await saveAll(); if (last) endTour(); else { tourAt++; showTour(); } };
  card.querySelector('.tbk')?.addEventListener('click', () => { tourAt--; showTour(); });
  card.querySelector('.tsk')?.addEventListener('click', endTour);
  // Bring the step's area into view, then light it up and pop the card in
  const first = tourTargets(st)[0];
  window.scrollTo(0, 0);
  if (first && first.getBoundingClientRect().top > innerHeight - 300) first.scrollIntoView({ block: 'start' });
  requestAnimationFrame(() => { placeTour(); void card.offsetWidth; card.classList.add('pop'); placeTour(); card.querySelector('.tnx').focus({ preventScroll: true }); });
}
$('replayTour')?.addEventListener('click', (e) => { e.preventDefault(); startTour(); });

// ---------- Delete all my data ----------
$('deleteAll').onclick = async () => {
  if (!confirm('Delete all your Lionfill data from this browser? Your resumes, answers, applications and settings will be removed. This can\'t be undone.\n\nIf you use Google backup, that backup stays in your Drive (use "Delete my backup" to remove it).')) return;
  const { google: g = {} } = await chrome.storage.local.get('google');
  if (g.signedIn) await chrome.runtime.sendMessage({ type: 'gSignOut' }).catch(() => {});
  await chrome.storage.local.clear();
  await chrome.storage.session.clear().catch(() => {});
  dirty = false;
  location.hash = '#welcome';
  location.reload();
};

// ---------- First setup ----------
let wStep = 1, wStatus = '', account = null;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function renderWelcome() {
  const w = $('welcome');
  const bar = `<div class="steps"><i class="on"></i><i class="${wStep >= 1 ? 'on' : ''}"></i><i class="${wStep >= 2 ? 'on' : ''}"></i></div>`;
  if (wStep === 0) {
    const a = account || {};
    w.innerHTML = `${bar}<img src="icons/icon48.png" width="40" height="40" alt=""><h2>Welcome to <span class="brand">Lion</span>fill</h2>
      <p class="hint">First, tell us who you are.</p>
      <div class="g2" style="margin-top:12px">
        <div><label class="l" for="aFirst">First name *</label><input id="aFirst" autocomplete="given-name" value="${esc(a.first || '')}"></div>
        <div><label class="l" for="aLast">Last name *</label><input id="aLast" autocomplete="family-name" value="${esc(a.last || '')}"></div>
      </div>
      <label class="l" for="aEmail" style="margin-top:10px;display:block">Email</label>
      <input id="aEmail" type="email" autocomplete="email" value="${esc(a.email || '')}">
      <label class="agree"><input type="checkbox" id="aAgree"${a.agreedAt ? ' checked' : ''}><span>I agree to the <a href="terms.html" target="_blank">Terms</a> and <a href="privacy.html" target="_blank">Privacy Policy</a>, including sharing my name and email with Lionfill's developer.</span></label>
      <div class="errline" id="aErr"></div>
      <div class="wfoot"><button class="addb" id="aSkip">Skip email for now</button><button class="primary" id="aNext">Continue</button></div>`;
    const go = async (withEmail) => {
      const first = $('aFirst').value.trim(), last = $('aLast').value.trim(), email = withEmail ? $('aEmail').value.trim() : '';
      if (!first || !last) { $('aErr').textContent = 'Enter your first and last name.'; return; }
      if (withEmail && email && !EMAIL_RE.test(email)) { $('aErr').textContent = 'That email doesn\'t look right. Fix it or skip it for now.'; return; }
      if (!$('aAgree').checked) { $('aErr').textContent = 'Tick the box to agree before continuing.'; return; }
      const { account: cur = {} } = await chrome.storage.local.get('account');
      account = { ...cur, id: cur.id || crypto.randomUUID(), first, last, email, agreedAt: cur.agreedAt || Date.now() };
      await chrome.storage.local.set({ account });
      if (!profile.firstName && !profile.lastName) { profile.firstName = first; profile.lastName = last; if (email && !profile.email) profile.email = email; await chrome.storage.local.set({ profile }); renderGrids(); }
      renderAccount();
      if (base) { location.hash = ''; location.reload(); return; }
      wStep = 1; renderWelcome();
    };
    $('aNext').onclick = () => go(true);
    $('aSkip').onclick = () => go(false);
    ['aFirst', 'aLast', 'aEmail'].forEach((id) => $(id).addEventListener('input', () => { $('aErr').textContent = ''; }));
    $('aAgree').onchange = () => { $('aErr').textContent = ''; };
  } else if (wStep === 1) {
    w.innerHTML = `${bar}<img src="icons/icon48.png" width="40" height="40" alt=""><h2>Welcome to <span class="brand">Lion</span>fill</h2>
      <p class="hint">Drop your Base Resume to start. Everything stays in your browser.</p>
      <div class="drop" id="wDrop"><b>Drop your Base Resume here</b> or click to choose (PDF or .docx)<input type="file" id="wFile" accept=".pdf,.docx" hidden></div>
      <div class="hint" id="wRes" style="margin-top:8px">${base ? '✓ ' + esc(base.name) : ''}</div>
      <div class="wfoot"><button class="addb" id="wBack0">Back</button><button class="primary" id="wNext1"${base ? '' : ' disabled'}>Continue</button></div>`;
    $('wBack0').onclick = () => { wStep = 0; renderWelcome(); };
    const go = async (f) => { if (!f) return; $('wRes').textContent = 'Reading ' + f.name + '…'; await takeFile(f); if (base) { await saveAll(); renderWelcome(); } };
    $('wDrop').onclick = () => $('wFile').click();
    $('wFile').onchange = (e) => go(e.target.files[0]);
    $('wDrop').ondragover = (e) => { e.preventDefault(); $('wDrop').classList.add('over'); };
    $('wDrop').ondragleave = () => $('wDrop').classList.remove('over');
    $('wDrop').ondrop = (e) => { e.preventDefault(); go(e.dataTransfer.files[0]); };
    $('wNext1').onclick = () => { wStep = 2; renderWelcome(); };
  } else if (wStep === 2) {
    const opts = [['citizen', 'US citizen', 'Yes to citizen, no sponsorship needed'], ['gc', 'Green card holder', 'Yes to permanent resident, no sponsorship needed'], ['visa', 'On a visa', 'F-1, OPT, H-1B and so on: No to citizen and permanent resident; sponsorship set to Yes (you can change it)']];
    w.innerHTML = `${bar}<h2>What's your work status in the US?</h2><p class="hint">Sets your answers to citizenship, permanent residence and sponsorship questions. You can change them later in Preferences and Saved answers.</p>
      ${opts.map(([v, t, d]) => `<label class="choice${wStatus === v ? ' on' : ''}"><input type="radio" name="ws" value="${v}"${wStatus === v ? ' checked' : ''}><span><b>${t}</b><small>${d}</small></span></label>`).join('')}
      <div class="wfoot"><button class="addb" id="wBack">Back</button><button class="primary" id="wNext2"${wStatus ? '' : ' disabled'}>Continue</button></div>`;
    document.querySelectorAll('input[name=ws]').forEach((r) => r.onchange = () => { wStatus = r.value; renderWelcome(); });
    $('wBack').onclick = () => { wStep = 1; renderWelcome(); };
    $('wNext2').onclick = async () => { await changeWorkStatus(wStatus); $('workStatus').value = wStatus; await saveAll(); startTour(); };
  } else {
    w.innerHTML = `${bar}<h2>Back up with Google? <span class="hint" style="font-weight:400">(optional)</span></h2>
      <p class="hint">Keep your info and applications on any laptop. Saved in a hidden Lionfill folder in your own Google Drive. Lionfill can't see your other files.</p>
      <button class="gbtn" id="wG"><i>G</i> Sign in with Google</button><div class="errline" id="wGErr"></div>
      <div class="wfoot"><button class="addb" id="wBack">Back</button><button class="primary" id="wDone">Skip for now</button></div>`;
    $('wBack').onclick = () => { wStep = 2; renderWelcome(); };
    $('wG').onclick = async () => {
      $('wG').disabled = true;
      const r = await chrome.runtime.sendMessage({ type: 'gSignIn' }).catch((e) => ({ error: e.message }));
      if (r && r.error) { $('wGErr').textContent = "Couldn't sign in: " + r.error + '. You can try again later in Settings.'; $('wG').disabled = false; return; }
      $('wDone').textContent = 'Done';
      $('wG').outerHTML = `<div class="okline">✓ Signed in as ${esc(r.email || 'your Google account')}</div>`;
    };
    $('wDone').onclick = () => { location.hash = ''; location.reload(); };
  }
}

// ---------- Save ----------
function readGrids() {
  document.querySelectorAll('[data-k]').forEach((el) => { profile[el.dataset.k] = el.value.trim(); });
}
document.addEventListener('input', (e) => { if (e.target.closest('.wpane') && !e.target.closest('#newSkill,[data-pane="apps"],[data-pane="welcome"],#gBox,#workStatus')) markDirty(); });

async function saveAll() {
  readGrids(); readWork(); readEdu(); readLangs();
  custom = [...document.querySelectorAll('.qa')]
    .map((r) => { const [q, a] = r.querySelectorAll('input'); return { ...JSON.parse(r.dataset.extra || '{}'), q: q.value.trim(), a: a.value.trim() }; })
    .filter((x) => x.q && x.a);
  settings = {
    ...settings,
    autoOpen: $('autoOpen').checked, autoFillPages: $('autoFillPages').checked,
    overwrite: $('overwrite').checked, replaceDesc: $('replaceDesc').checked, syncFromResume: $('sync').checked,
    saveMode: document.querySelector('input[name=saveMode]:checked')?.value || 'ask',
  };
  const data = { profile, custom, settings };
  if (base) data.baseResume = base;
  await chrome.storage.local.set(data);
  dirty = false;
  $('saved').style.color = '#047857';
  $('saved').textContent = 'Saved ✓';
  setTimeout(() => { if (!dirty) $('saved').textContent = ''; }, 2500);
}
$('save').onclick = saveAll;
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

function renderAll() { renderGrids(); renderParsed(); renderWork(); renderEdu(); renderSkills(); renderLangs(); }

(async () => {
  await chrome.runtime.sendMessage({ type: 'seedPresets' }).catch(() => {});
  const st = await chrome.storage.local.get(['profile', 'custom', 'settings', 'baseResume', 'applications', 'resumes', 'baseHistory']);
  resumes = st.resumes || {};
  baseHistory = st.baseHistory || [];
  profile = st.profile || { ...DEFAULTS };
  base = st.baseResume || null;
  custom = st.custom || [];
  settings = st.settings || {};
  apps = st.applications || [];
  renderAll();
  custom.forEach(({ q, a, ...extra }) => qaRow(q, a, extra));
  if (!custom.length) qaRow();
  renderApps();
  renderPrevBase();
  renderHidden();
  const sm = settings.saveMode === 'auto' ? 'auto' : 'ask';
  document.querySelectorAll('input[name=saveMode]').forEach((r) => {
    r.checked = r.value === sm;
    r.closest('.opt').classList.toggle('on', r.checked);
    r.addEventListener('change', () => { document.querySelectorAll('input[name=saveMode]').forEach((x) => x.closest('.opt').classList.toggle('on', x.checked)); markDirty(); });
  });
  $('autoOpen').checked = settings.autoOpen !== false;
  $('autoFillPages').checked = !!settings.autoFillPages;
  $('overwrite').checked = !!settings.overwrite;
  $('replaceDesc').checked = settings.replaceDesc !== false;
  $('sync').checked = settings.syncFromResume !== false;
  ['autoOpen', 'autoFillPages', 'overwrite', 'replaceDesc', 'sync'].forEach((id) => $(id).addEventListener('change', markDirty));
  $('workStatus').value = profile.workStatus || '';
  renderGoogle();
  account = (await chrome.storage.local.get('account')).account || null;
  renderAccount();
  const want = location.hash.slice(1);
  if (!account || !account.agreedAt) { wStep = 0; renderWelcome(); showTab('welcome'); }
  else if (want === 'welcome') { renderWelcome(); showTab('welcome'); }
  else if (want === 'add-app') { showTab('apps'); addDraftRow(); }
  else showTab(TABS.some(([id]) => id === want) ? want : 'home');
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch.applications) { apps = ch.applications.newValue || []; if (!document.activeElement?.closest?.('#apps')) renderApps(); }
    if (area === 'local' && (ch.resumes || ch.baseHistory)) {
      if (ch.resumes) resumes = ch.resumes.newValue || {};
      if (ch.baseHistory) baseHistory = ch.baseHistory.newValue || [];
      renderPrevBase(); renderApps();
    }
    if (area === 'local' && ch.hiddenSites) renderHidden();
    if (area === 'local' && ch.google) renderGoogle();
  });
})();
