// Workday "My Experience" page: Work Experience, Education, Skills, Websites.
// Adds as many entries as the resume has and fills each one.
(() => {
  if (globalThis.JAWorkday && globalThis.JAWorkday.__load === (globalThis.__jaLoad || 'static')) return;
  const { norm } = globalThis.JobUtil;
  const F = () => globalThis.JAFill;

  const SECTION_NAMES = /^(work experience|education|skills|websites|languages|certifications|resume ?cv|social network urls|my experience)$/;

  function applies(doc) {
    return /myworkdayjobs\.com$|myworkdaysite\.com$|\.workday\.com$/.test(location.hostname) ||
      !!doc.querySelector('[id^="workExperience-"],[data-automation-id="workExperienceSection"],[data-automation-id="applyFlowPage"]');
  }

  function findSection(doc, re) {
    const heads = [...doc.querySelectorAll('h2,h3,h4,h5,legend,[role="heading"]')].filter((h) => re.test(norm(F().ownText(h))));
    for (const h of heads) {
      if (h.id) {
        const g = doc.querySelector(`[role="group"][aria-labelledby="${CSS.escape(h.id)}"]`);
        if (g) return g;
      }
      // Walk up until the next level would swallow another section
      let n = h, best = null;
      while (n.parentElement && n.parentElement !== doc.body) {
        const p = n.parentElement;
        const others = [...p.querySelectorAll('h2,h3,h4,h5,legend,[role="heading"]')]
          .filter((x) => x !== h && SECTION_NAMES.test(norm(F().ownText(x))));
        if (others.length) break;
        best = p; n = p;
      }
      if (best) return best;
    }
    return null;
  }

  function lca(nodes) {
    if (!nodes.length) return null;
    let a = nodes[0];
    while (a && !nodes.every((n) => a.contains(n))) a = a.parentElement;
    return a;
  }

  function entries(section, prefix, subRe) {
    const doc = section.ownerDocument;
    const re = new RegExp('^(' + prefix + '-\\d+)--');
    const prefixes = [...new Set([...section.querySelectorAll('[id]')].map((e) => (e.id.match(re) || [])[1]).filter(Boolean))];
    if (prefixes.length) {
      return prefixes.map((p) => ({ prefix: p, container: lca([...section.querySelectorAll(`[id^="${p}--"]`)]) || section }));
    }
    const heads = [...section.querySelectorAll('h3,h4,h5,h6,legend,[role="heading"]')].filter((h) => subRe.test(norm(F().ownText(h))));
    return heads.map((h) => {
      if (h.id) {
        const g = doc.querySelector(`[role="group"][aria-labelledby="${CSS.escape(h.id)}"]`);
        if (g) return { container: g };
      }
      let n = h;
      while (n.parentElement && n.parentElement !== section) {
        const p = n.parentElement;
        if ([...p.querySelectorAll('h3,h4,h5,h6,legend,[role="heading"]')].some((x) => x !== h && subRe.test(norm(F().ownText(x))))) break;
        n = p;
      }
      return { container: n };
    });
  }

  function addButton(section) {
    return [...section.querySelectorAll('button,[role="button"]')].find((b) => {
      const t = norm(b.innerText || b.textContent || b.getAttribute('aria-label') || '');
      return /^add( another)?\b/.test(t) || b.getAttribute('data-automation-id') === 'Add' || b.getAttribute('data-automation-id') === 'add-button';
    });
  }

  async function ensureCount(getSection, prefix, subRe, n) {
    for (let tries = 0; tries < n + 2; tries++) {
      const sec = getSection();
      if (!sec) return [];
      const list = entries(sec, prefix, subRe);
      if (list.length >= n) return list.slice(0, n);
      const btn = addButton(sec);
      if (!btn) return list;
      F().clickLikeUser(btn);
      for (let i = 0; i < 30; i++) {
        await F().sleep(100);
        const s2 = getSection();
        if (s2 && entries(s2, prefix, subRe).length > list.length) break;
      }
    }
    const sec = getSection();
    return sec ? entries(sec, prefix, subRe).slice(0, n) : [];
  }

  const CONTROL = 'input:not([type=hidden]),textarea,button[aria-haspopup="listbox"]';

  function field(entry, idName, aid, labelRe) {
    const doc = entry.container.ownerDocument;
    let el = null;
    if (entry.prefix) el = doc.getElementById(`${entry.prefix}--${idName}`);
    if (!el) el = entry.container.querySelector(`[data-automation-id="${aid}"]`);
    if (!el && labelRe) el = [...entry.container.querySelectorAll(CONTROL)].find((e) => labelRe.test(norm(F().questionOf(e))));
    if (el && !el.matches(CONTROL)) el = el.querySelector(CONTROL) || el;
    return el;
  }

  function hasValue(el) {
    if (!el) return false;
    if (el.tagName === 'BUTTON') return F().comboHasValue(el);
    if (el.type === 'checkbox') return el.checked;
    if (el.getAttribute('data-automation-id') === 'searchBox' || el.getAttribute('role') === 'combobox') return F().comboHasValue(el);
    return !!(el.value && el.value.trim());
  }

  async function typeInto(el, text) {
    F().setVal(el, text);
    if (el.value === text) return;
    // Fall back to typing character by character
    const W = el.ownerDocument.defaultView;
    const setter = Object.getOwnPropertyDescriptor(W.HTMLInputElement.prototype, 'value').set;
    el.focus();
    setter.call(el, '');
    for (const ch of text) {
      el.dispatchEvent(new W.KeyboardEvent('keydown', { key: ch, bubbles: true }));
      setter.call(el, el.value + ch);
      el.dispatchEvent(new W.InputEvent('input', { bubbles: true, data: ch, inputType: 'insertText' }));
      el.dispatchEvent(new W.KeyboardEvent('keyup', { key: ch, bubbles: true }));
    }
    el.dispatchEvent(new W.Event('change', { bubbles: true }));
    el.dispatchEvent(new W.Event('blur', { bubbles: true }));
  }

  function dateInputs(entry, which, nth) {
    const doc = entry.container.ownerDocument;
    if (entry.prefix) {
      const m = doc.getElementById(`${entry.prefix}--${which}-dateSectionMonth-input`);
      const y = doc.getElementById(`${entry.prefix}--${which}-dateSectionYear-input`);
      if (m || y) return { m, y };
    }
    const wrap = entry.container.querySelector(`[data-automation-id="formField-${which}"]`);
    if (wrap) return {
      m: wrap.querySelector('[data-automation-id="dateSectionMonth-input"],input[id$="dateSectionMonth-input"]'),
      y: wrap.querySelector('[data-automation-id="dateSectionYear-input"],input[id$="dateSectionYear-input"]'),
    };
    const ms = [...entry.container.querySelectorAll('[data-automation-id="dateSectionMonth-input"],input[id$="dateSectionMonth-input"]')];
    const ys = [...entry.container.querySelectorAll('[data-automation-id="dateSectionYear-input"],input[id$="dateSectionYear-input"]')];
    return { m: ms[nth], y: ys[nth] };
  }

  async function fillDate(entry, which, nth, d, overwrite) {
    if (!d || d.present || !d.year) return false;
    const { m, y } = dateInputs(entry, which, nth);
    let ok = false;
    if (m && d.month && (overwrite || !m.value)) { await typeInto(m, String(d.month).padStart(2, '0')); ok = true; }
    if (y && (overwrite || !y.value)) { await typeInto(y, String(d.year)); ok = true; }
    return ok;
  }

  // Workday search prompts (Field of Study, School, Skills)
  function looseIndex(texts, want) {
    const w = new Set(norm(want).split(' ').filter((x) => x.length > 2 && x !== 'and'));
    let best = -1, bestScore = 0;
    texts.forEach((t, i) => {
      const tw = new Set(norm(t).split(' ').filter((x) => x.length > 2 && x !== 'and'));
      if (!tw.size || !w.size) return;
      const inter = [...w].filter((x) => tw.has(x)).length;
      const score = inter / Math.min(w.size, tw.size);
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return bestScore >= 0.99 ? best : -1;
  }

  // Type, press Enter, find the matching option, select it. With verify(), it checks the
  // pick really landed and, if not, tries the option's checkbox, then the keyboard.
  async function searchPrompt(input, query, want, { strict, verify } = {}) {
    const doc = input.ownerDocument;
    const pick = (texts) => {
      if (strict) {
        const w = norm(want);
        let i = texts.findIndex((t) => norm(t) === w);
        if (i < 0) i = texts.findIndex((t) => norm(t).startsWith(w + ' '));
        return i;
      }
      const i = F().pickIndex(texts, want);
      return i >= 0 ? i : looseIndex(texts, want);
    };
    const search = async () => {
      F().setVal(input, query);
      F().key(input, 'Enter', 13);
      const t0 = Date.now();
      let prev = null;
      while (Date.now() - t0 < 2500) {
        await F().sleep(120);
        const opts = [...doc.querySelectorAll('[data-automation-id="promptOption"],[role="option"]')].filter(F().visible);
        const texts = opts.map((o) => F().optText(o) || o.getAttribute('aria-label') || '');
        const i = pick(texts);
        if (i >= 0) return { opt: opts[i], index: i };
        const sig = texts.join('|');
        if (Date.now() - t0 > 900 && sig === prev) break;
        prev = sig;
      }
      return null;
    };
    const attempts = [
      async (o) => F().clickLikeUser(o.opt),
      async (o) => {
        const c = o.opt.querySelector('input[type=checkbox],[role="checkbox"],[data-automation-id="checkboxPanel"],[data-automation-id="promptLeafNode"],label');
        F().clickLikeUser(c || o.opt);
      },
      async (o) => {
        input.focus();
        for (let k = 0; k <= o.index; k++) { F().key(input, 'ArrowDown', 40); await F().sleep(60); }
        F().key(input, 'Enter', 13);
      },
    ];
    for (let a = 0; a < (verify ? attempts.length : 1); a++) {
      const found = await search();
      if (!found) return false;
      found.opt.scrollIntoView?.({ block: 'nearest' });
      await attempts[a](found);
      await F().sleep(450);
      if (!verify || verify()) return true;
    }
    return false;
  }

  async function closePrompt(input) {
    F().setVal(input, '');
    F().key(input, 'Escape', 27);
    await F().sleep(150);
  }

  async function fillPrompt(el, value, opts = {}) {
    const input = el.matches('input') ? el : el.querySelector('input');
    if (!input) return false;
    const wants = (Array.isArray(value) ? value : [value]).filter(Boolean);
    for (const want of wants) {
      if (await searchPrompt(input, want, want, opts)) { await closePrompt(input); return true; }
    }
    // Try the main words one at a time (e.g. "Business Intelligence and Analytics")
    if (!opts.strict && wants[0]) {
      for (const word of norm(wants[0]).split(' ').filter((x) => x.length > 3 && x !== 'and').slice(0, 3)) {
        if (await searchPrompt(input, word, wants[0])) { await closePrompt(input); return true; }
      }
    }
    await closePrompt(input);
    return false;
  }

  async function fillAny(el, value, overwrite) {
    if (!el || !value || (Array.isArray(value) && !value.length)) return false;
    if (hasValue(el) && !overwrite) return false;
    if (el.tagName === 'BUTTON') return (await F().fillCombo(el, value)) === 'filled';
    if (el.getAttribute('data-automation-id') === 'searchBox' || el.closest('[data-automation-id="multiSelectContainer"]')) return fillPrompt(el, value);
    if (el.getAttribute('role') === 'combobox') return (await F().fillCombo(el, value)) === 'filled';
    await typeInto(el, Array.isArray(value) ? value[0] : value);
    return true;
  }

  // ---------- Sections ----------
  async function workExperience(doc, jobs, overwrite, notes, replaceDesc) {
    const get = () => findSection(doc, /^work experience$/);
    if (!get() || !jobs.length) return 0;
    get().setAttribute('data-ja-section', 'work');
    const companyOf = (e) => { const c = field(e, 'companyName', 'company', /company/); return c && c.value ? c.value : ''; };
    let list = await ensureCount(get, 'workExperience', /^work experience \d+$/, jobs.length);
    let assign = F().matchJobs(list.map(companyOf), jobs);
    const missing = jobs.length - assign.filter((x) => x >= 0).length;
    if (missing > 0) {
      // Old jobs already on the page that aren't on this resume: add room for the rest
      list = await ensureCount(get, 'workExperience', /^work experience \d+$/, list.length + missing);
      assign = F().matchJobs(list.map(companyOf), jobs);
    }
    let filled = 0, done = 0;
    for (let i = 0; i < list.length; i++) {
      if (assign[i] < 0) continue;
      const e = list[i], j = jobs[assign[i]];
      if (await fillAny(field(e, 'jobTitle', 'jobTitle', /job title/), j.title, overwrite)) filled++;
      if (await fillAny(field(e, 'companyName', 'company', /company/), j.company, overwrite)) filled++;
      if (await fillAny(field(e, 'location', 'location', /^location/), j.location, overwrite)) filled++;
      const cur = field(e, 'currentlyWorkHere', 'currentlyWorkHere', /currently work here/);
      if (cur && cur.type === 'checkbox' && !!j.current !== cur.checked) { F().clickLikeUser(cur); await F().sleep(250); }
      if (await fillDate(e, 'startDate', 0, j.start, overwrite)) filled++;
      if (!j.current && await fillDate(e, 'endDate', 1, j.end, overwrite)) filled++;
      const desc = field(e, 'roleDescription', 'description', /role description|description|responsibilities/);
      if (desc && j.bullets.length && await fillAny(desc, F().formatBullets(j.bullets, desc), overwrite || replaceDesc)) filled++;
      F().mark(e.container, true);
      done++;
    }
    notes.push(`Work Experience: ${done} of ${jobs.length} jobs filled` + (replaceDesc ? ', descriptions from this resume' : ''));
    return filled;
  }

  async function education(doc, schools, overwrite, notes) {
    const get = () => findSection(doc, /^education$/);
    if (!get() || !schools.length) return 0;
    get().setAttribute('data-ja-section', 'education');
    const list = await ensureCount(get, 'education', /^education \d+$/, schools.length);
    let filled = 0;
    const misses = [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i], s = schools[i];
      if (await fillAny(field(e, 'schoolName', 'school', /school|university/), s.school, overwrite)) filled++;
      const degEl = field(e, 'degree', 'degree', /^degree/);
      if (degEl) {
        if (await fillAny(degEl, [s.degree, s.level].filter(Boolean), overwrite)) filled++;
        else if (!hasValue(degEl)) misses.push(`Degree for ${s.school}`);
      }
      const fos = field(e, 'fieldOfStudy', 'field-of-study', /field of study|major/);
      if (fos && s.field) {
        if (await fillAny(fos, s.field, overwrite)) filled++;
        else if (!hasValue(fos)) misses.push(`Field of Study "${s.field}"`);
      }
      if (await fillAny(field(e, 'gradeAverage', 'gpa', /gpa|overall result|grade/), s.gpa, overwrite)) filled++;
      if (await fillDate(e, 'firstYearAttended', 0, s.start && { year: s.start.year }, overwrite)) filled++;
      if (await fillDate(e, 'lastYearAttended', 1, s.end && { year: s.end.year }, overwrite)) filled++;
      F().mark(e.container, true);
    }
    notes.push(`Education: ${list.length} of ${schools.length} schools filled`);
    if (misses.length) notes.push('Pick manually: ' + misses.join(', '));
    return filled;
  }

  async function skills(doc, list, notes) {
    const sec = findSection(doc, /^skills$/);
    if (!sec || !list.length) return 0;
    sec.setAttribute('data-ja-section', 'skills');
    const input = sec.querySelector('[data-automation-id="searchBox"],input[role="combobox"],input[type="text"],input:not([type])');
    if (!input) return 0;
    const box = input.closest('[data-automation-id="multiSelectContainer"]') || sec;
    const chosen = () => ' ' + norm(F().ownText(box)) + ' ';
    let added = 0;
    const missing = [];
    for (const s of list.slice(0, 40)) {
      if (chosen().includes(' ' + norm(s) + ' ')) continue; // already picked
      const ok = await searchPrompt(input, s, s, { strict: true, verify: () => chosen().includes(' ' + norm(s) + ' ') });
      if (ok) added++; else missing.push(s);
    }
    await closePrompt(input);
    notes.push(`Skills: ${added} added` + (missing.length ? `, ${missing.length} not found in Workday's list (${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '…' : ''})` : ''));
    return added;
  }

  async function websites(doc, urls, overwrite, notes) {
    const get = () => findSection(doc, /^websites$/);
    if (!get() || !urls.length) return 0;
    get().setAttribute('data-ja-section', 'websites');
    const existing = [...get().querySelectorAll('input')].map((i) => norm(i.value)).filter(Boolean);
    const todo = urls.filter((u) => !existing.includes(norm(u)));
    const current = entries(get(), 'webAddress', /^websites? \d+$/);
    const empty = current.filter((e) => !hasValue(field(e, 'url', 'website', /url|website/)));
    const list = await ensureCount(get, 'webAddress', /^websites? \d+$/, current.length - empty.length + todo.length);
    const targets = list.filter((e) => !hasValue(field(e, 'url', 'website', /url|website/)));
    let filled = 0;
    for (let i = 0; i < targets.length && i < todo.length; i++) {
      if (await fillAny(field(targets[i], 'url', 'website', /url|website/), todo[i], overwrite)) filled++;
    }
    if (filled) notes.push(`Websites: ${filled} added`);
    return filled;
  }

  async function run(doc, parsed, P, { overwrite, replaceDesc }) {
    const notes = [];
    let filled = 0;
    filled += await workExperience(doc, parsed.experience || [], overwrite, notes, replaceDesc);
    filled += await education(doc, parsed.education || [], overwrite, notes);
    filled += await skills(doc, parsed.skills || [], notes);
    filled += await websites(doc, [P.linkedin, P.github, P.portfolio].filter(Boolean), overwrite, notes);
    return { filled, notes };
  }

  globalThis.JAWorkday = { __load: globalThis.__jaLoad || 'static', applies, run, findSection, entries, fillPrompt, typeInto };
})();
