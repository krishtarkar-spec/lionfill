// Generic form filler, runs in every frame. Workday's repeating sections are in workday.js.
(() => {
  if (globalThis.JAFill && globalThis.JAFill.__load === (globalThis.__jaLoad || 'static')) return;
  const { norm } = globalThis.JobUtil;

  // [key, question must match, question must NOT match] — first match wins
  const RULES = [
    ['email', /\be ?mail\b/, /confirm|referr|manager|reference/],
    ['preferredName', /preferred (first )?name|nick ?name/],
    ['middleName', /middle ?name|^(name )?middle( initial)?$/],
    ['firstName', /first ?name|given name|\bfname\b|legal first|^(name )?(first|given)$/, /preferred|emergency|referr|manager|reference/],
    ['lastName', /last ?name|surname|family name|\blname\b|legal last|^(name )?(last|family)$/, /emergency|referr|manager|reference/],
    ['fullName', /\b(full |legal |your )?name\b/, /company|employer|school|university|college|referr|manager|emergency|reference|user ?name|file|middle|first|last|preferred|job|position|recruiter|hiring|signature|field|degree|pronunc|pronounce/],
    ['phoneType', /phone (device )?type|device type|type of phone/],
    ['phone', /phone|mobile|\bcell\b|telephone/, /extension|\bext\b|type|device|country code/],
    ['linkedin', /linked ?in/],
    ['github', /git ?hub/],
    ['portfolio', /portfolio|personal (web ?)?site|\bwebsite\b|\bblog\b/, /linked ?in|git ?hub|company/],
    ['location', /\blocation\b|where are you (currently )?(located|based)|current (city|location)|city and state/, /preferred|relocat|work location|office|job|school/],
    ['street2', /address line 2|\baddress 2\b|\bapt\b|apartment|suite|\bunit\b/, /e ?mail/],
    ['street', /address line 1|street|^address$|\baddress 1\b|mailing address|home address/, /e ?mail|line 2|address 2|\bip\b/],
    ['city', /\bcity\b|\btown\b/, /preferred|relocat/],
    ['state', /\bstate\b|province|\bregion\b/, /united states|statement/],
    ['zip', /\bzip\b|postal/],
    ['county', /\bcounty\b/],
    ['country', /\bcountry\b/, /code|citizen|phone|authori[sz]|eligib|legally|permitted|sponsor|right to work|work in/],
    ['beenHere', /(applied|worked|been employed|interviewed)( for a job| for a position)? (with|for|at|by) (us|this company|our company|the company)( before| previously)?|ever (applied|worked) (here|with us|for us)/],
    ['over18', /18 years|at least 18|over 18|of legal age/],
    ['needsSponsorship', /sponsor/],
    ['authBasis', /work authori[sz]ation (status|type)|(current )?(visa|immigration) (status|type)|type of (work )?authori[sz]ation|basis of (your )?(work )?authori[sz]ation/],
    ['workAuthorized', /authori[sz]ed to work|eligib(le|ility) to work|right to work|work authori[sz]ation|legally (able|permitted) to work/],
    ['relocate', /relocat/],
    ['salary', /salary|compensation|pay expectation|desired pay|expected pay/],
    ['startDate', /start date|available to start|earliest (start|availability)|notice period|when can you start/],
    ['hearAbout', /how (did )?you (hear|heard|find|found|learn|learned)|where (did )?you (hear|heard|find|found|learn|learned|see|saw)|how did you come across|how you came across/],
    ['currentCompany', /current (company|employer)|current or (previous|most recent) (company|employer)|most recent (company|employer)|^company( name)?$|^employer$/, /former|ever (worked|been employed)/],
    ['currentTitle', /current (job )?title|current or (previous|most recent) (job )?title|most recent (job )?title|current (role|position)|^(job )?title$/],
    ['school', /\bschool\b|university|college|institution/, /high school/],
    ['degree', /\bdegree\b/, /discipline|major|field/],
    ['major', /\bmajor\b|discipline|field of study|area of study|concentration/],
    ['gradYear', /graduat(ion|e|ed).*(year|date)|year of graduation|expected graduation/],
    ['gpa', /\bgpa\b|grade point|overall result/],
    ['pronouns', /pronoun/],
    ['hispanic', /hispanic|latino|latinx/],
    ['gender', /\bgender\b|\bsex\b/, /transgender|orientation/],
    ['race', /\brace\b|ethnic/],
    ['veteran', /veteran|military|armed forces/],
    ['disability', /disabilit/],
  ];

  const ALIASES = {
    'united states': ['united states of america', 'usa', 'us', 'u s', 'u s a', 'united states us', 'america'],
    'new jersey': ['nj'], 'new york': ['ny'],
    "master's degree": ['masters degree', "master's", 'masters', 'master', 'ms', 'm s', 'msc', 'master of science'],
    "bachelor's degree": ['bachelors degree', "bachelor's", 'bachelors', 'bachelor', 'bs', 'ba', 'bba', 'bachelor of science', 'bachelor of business administration'],
  };
  // ---------- What things are called: states, provinces, countries (so NJ = New Jersey, US = United States) ----------
  const US = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
  const CA_PROV = { AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', NT: 'Northwest Territories', NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon' };
  const IN_STATES = { AP: 'Andhra Pradesh', AR: 'Arunachal Pradesh', AS: 'Assam', BR: 'Bihar', CG: 'Chhattisgarh', GA: 'Goa', GJ: 'Gujarat', HR: 'Haryana', HP: 'Himachal Pradesh', JH: 'Jharkhand', KA: 'Karnataka', KL: 'Kerala', MP: 'Madhya Pradesh', MH: 'Maharashtra', MN: 'Manipur', ML: 'Meghalaya', MZ: 'Mizoram', NL: 'Nagaland', OD: 'Odisha', PB: 'Punjab', RJ: 'Rajasthan', SK: 'Sikkim', TN: 'Tamil Nadu', TS: 'Telangana', TR: 'Tripura', UP: 'Uttar Pradesh', UK: 'Uttarakhand', WB: 'West Bengal', DL: 'Delhi', JK: 'Jammu and Kashmir', CH: 'Chandigarh', PY: 'Puducherry' };
  const IN_CITY = { pune: 'Maharashtra', mumbai: 'Maharashtra', bombay: 'Maharashtra', nagpur: 'Maharashtra', nashik: 'Maharashtra', thane: 'Maharashtra', 'navi mumbai': 'Maharashtra', aurangabad: 'Maharashtra', bengaluru: 'Karnataka', bangalore: 'Karnataka', mysuru: 'Karnataka', mysore: 'Karnataka', mangalore: 'Karnataka', hyderabad: 'Telangana', secunderabad: 'Telangana', chennai: 'Tamil Nadu', madras: 'Tamil Nadu', coimbatore: 'Tamil Nadu', madurai: 'Tamil Nadu', kolkata: 'West Bengal', calcutta: 'West Bengal', delhi: 'Delhi', 'new delhi': 'Delhi', gurgaon: 'Haryana', gurugram: 'Haryana', faridabad: 'Haryana', noida: 'Uttar Pradesh', 'greater noida': 'Uttar Pradesh', lucknow: 'Uttar Pradesh', kanpur: 'Uttar Pradesh', ghaziabad: 'Uttar Pradesh', ahmedabad: 'Gujarat', surat: 'Gujarat', vadodara: 'Gujarat', baroda: 'Gujarat', jaipur: 'Rajasthan', udaipur: 'Rajasthan', kochi: 'Kerala', cochin: 'Kerala', thiruvananthapuram: 'Kerala', trivandrum: 'Kerala', chandigarh: 'Chandigarh', indore: 'Madhya Pradesh', bhopal: 'Madhya Pradesh', visakhapatnam: 'Andhra Pradesh', vizag: 'Andhra Pradesh', vijayawada: 'Andhra Pradesh', bhubaneswar: 'Odisha', patna: 'Bihar', goa: 'Goa', panaji: 'Goa', ludhiana: 'Punjab', amritsar: 'Punjab', dehradun: 'Uttarakhand', ranchi: 'Jharkhand', guwahati: 'Assam', raipur: 'Chhattisgarh' };
  const COUNTRIES = [
    ['United States', 'United States of America', 'USA', 'US', 'U.S.', 'U.S.A.', 'America'], ['India', 'IND', 'Bharat'], ['United Kingdom', 'UK', 'U.K.', 'GB', 'Great Britain', 'England', 'Britain'],
    ['Canada', 'CAN'], ['Mexico', 'MX', 'MEX'], ['China', 'CN', "People's Republic of China", 'PRC'], ['Germany', 'Deutschland'], ['France', 'FR'], ['Australia', 'AU', 'AUS'],
    ['United Arab Emirates', 'UAE', 'AE', 'U.A.E.'], ['Singapore', 'SG'], ['Japan', 'JP'], ['South Korea', 'Korea, Republic of', 'Republic of Korea', 'Korea', 'KR'], ['Pakistan'], ['Bangladesh', 'BD'],
    ['Nepal', 'NP'], ['Sri Lanka', 'LK'], ['Philippines', 'PH'], ['Brazil', 'BR'], ['Ireland', 'IE'], ['Netherlands', 'Holland', 'The Netherlands'], ['Spain', 'ES'], ['Italy', 'IT'], ['Nigeria', 'NG'],
    ['Saudi Arabia', 'SA', 'KSA'], ['Qatar', 'QA'], ['Israel'], ['Russia', 'Russian Federation', 'RU'], ['Vietnam', 'Viet Nam', 'VN'], ['Taiwan', 'TW'], ['Hong Kong', 'HK'], ['New Zealand', 'NZ'], ['South Africa', 'ZA'],
  ];
  // Groups of words that mean the same thing (all lower case, punctuation removed when compared)
  const EQUIV = [];
  for (const [code, name] of Object.entries(US)) EQUIV.push([name, code]);
  for (const [code, name] of Object.entries(CA_PROV)) EQUIV.push([name, code]);
  // Indian state codes clash with US ones (GA, TN, UP…), so only names here
  for (const name of Object.values(IN_STATES)) EQUIV.push([name, ...(name === 'Odisha' ? ['Orissa'] : []), ...(name === 'Delhi' ? ['New Delhi', 'NCT of Delhi'] : [])]);
  for (const g of COUNTRIES) EQUIV.push(g);
  const EQ_INDEX = new Map();
  const nrm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  EQUIV.forEach((g, i) => g.forEach((w) => { const k = nrm(w); if (!EQ_INDEX.has(k)) EQ_INDEX.set(k, []); EQ_INDEX.get(k).push(i); }));
  // Everything a value could be written as (NJ -> nj, new jersey)
  const sameAs = (v) => { const k = nrm(v); const out = new Set([k]); for (const i of EQ_INDEX.get(k) || []) EQUIV[i].forEach((w) => out.add(nrm(w))); return out; };

  const DECLINE = /decline|prefer not|not wish|don.?t wish|choose not|not to (answer|disclose|self identify)|i don.?t want/;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => !!(el && (el.offsetParent !== null || el.getClientRects().length));
  // Hidden helper boxes sites put next to their dropdowns (not real questions)
  const SENSITIVE = /social security|\bssn\b|social insurance|\bsin\b number|date of birth|\bdob\b|birth ?date|bank|routing|account number|credit card|card number|\bcvv\b|passport|driver.?s? licen[cs]e|\bitin\b|tax id|taxpayer|\btin\b|national id|password|passcode|\bpin\b|security question|maiden name/i;
  const isHelper = (el) => (el.getAttribute('aria-hidden') === 'true' && el.tabIndex < 0) || /requiredInput|dummy-input|dropdown-list-autofill/i.test(String(el.className)) || (el.tagName === 'INPUT' && !!el.parentElement?.closest('div[role="combobox"],span[role="combobox"]'));
  const win = (el) => el.ownerDocument.defaultView;

  // Help text and error messages printed under a field are not part of its name
  const HELP_SEL = '.type-footnote,[class*="footnote"],.help-block,[class*="helper-text"],[class*="helperText"],[class*="hint-text"],.invalid-feedback,[class*="error-message"],[class*="errorMessage"],[class*="validation-message"],[class*="field-error"],[role="alert"]';
  // A field's name without "(required)", "(optional)", stars or leftover brackets
  const cleanQ = (q) => String(q || '').replace(/\(\s*(required|optional)\s*\)/gi, ' ').replace(/\(\s*\)/g, ' ').replace(/[*✱]/g, ' ')
    .replace(/\s+-\s+required\b.*$/i, '').replace(/\b(required|optional)\s*$/i, '').replace(/\s+/g, ' ').trim();
  function ownText(node) {
    if (!node) return '';
    const doc = node.ownerDocument || document;
    const walker = doc.createTreeWalker(node, 4 /* text */, {
      acceptNode: (t) =>
        t.parentElement && t.parentElement.closest('select,option,script,style,[role="listbox"],[role="option"],textarea,noscript,' + HELP_SEL)
          ? 2 : 1,
    });
    let out = '', n;
    while ((n = walker.nextNode()) && out.length < 600) out += ' ' + n.nodeValue;
    return out.replace(/\s+/g, ' ').trim();
  }

  const optText = (o) => (o.innerText || o.textContent || '').replace(/\s+/g, ' ').trim();

  function byIds(el, attr) {
    const ids = el.getAttribute(attr);
    if (!ids) return '';
    return ids.split(/\s+/).map((id) => ownText(el.ownerDocument.getElementById(id))).join(' ');
  }

  function questionOf(el) {
    const doc = el.ownerDocument;
    const parts = [byIds(el, 'aria-labelledby')];
    if (el.id) {
      try { const l = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) parts.push(ownText(l)); } catch {}
    }
    const wrap = el.closest('label');
    if (wrap) {
      // Skip the part of the label that holds the field itself (placeholder, chosen value, buttons)
      let holder = el;
      while (holder.parentElement && holder.parentElement !== wrap) holder = holder.parentElement;
      const t = holder === el ? ownText(wrap) : [...wrap.childNodes].filter((c) => c !== holder).map((c) => c.nodeType === 3 ? c.nodeValue : ownText(c)).join(' ');
      parts.push(t);
    }
    parts.push(el.getAttribute('aria-label') || '');
    const uniq = [];
    for (const p of parts.map((x) => (x || '').replace(/\s+/g, ' ').trim()).filter(Boolean)) {
      if (!uniq.some((u) => u.includes(p))) { for (let i = uniq.length - 1; i >= 0; i--) if (p.includes(uniq[i])) uniq.splice(i, 1); uniq.push(p); }
    }
    let q = uniq.join(' ').trim();
    if (q.length < 2) {
      const lg = el.closest('fieldset')?.querySelector('legend');
      if (lg) q = ownText(lg);
    }
    if (q.length < 2) {
      // A label sitting just before the field in the same box (sites that don't link labels to fields)
      let n = el.parentElement;
      for (let i = 0; i < 7 && n && q.length < 2; i++, n = n.parentElement) {
        const labs = [...n.querySelectorAll('label,legend')].filter((l) => !l.contains(el) && !l.querySelector('input,select,textarea,[role="combobox"]') && (l.compareDocumentPosition(el) & 4));
        const l = labs.pop();
        if (l) {
          // Another field between that label and this box means the label belongs to that field
          const between = [...n.querySelectorAll('input:not([type=hidden]),select,textarea,[role="combobox"]:not(input)')].some((f) => f !== el && !f.contains(el) && !el.contains(f) && !isHelper(f) && visible(f) && (l.compareDocumentPosition(f) & 4) && (f.compareDocumentPosition(el) & 4));
          if (between) break;
          const t = ownText(l); if (t.length >= 2) q = t;
        }
        if (n.querySelectorAll('input:not([type=hidden]),select,textarea,[role="combobox"]:not(input)').length > 3) break;
      }
    }
    if (q.length < 2) {
      let n = el.parentElement;
      for (let i = 0; i < 4 && n; i++, n = n.parentElement) {
        const t = ownText(n);
        if (t.length >= 2 && t.length < 250) { q = t; break; }
        if (t.length >= 250) break;
      }
    }
    return q.slice(0, 300);
  }

  const attrsOf = (el) =>
    [el.name, el.id, el.placeholder, el.getAttribute('data-automation-id'), el.getAttribute('autocomplete')].filter(Boolean).join(' ');

  const isRequired = (el, q) => { const t = q || questionOf(el); return !!(el.required || el.getAttribute('aria-required') === 'true' || /\*|✱|\(\s*required\s*\)/i.test(t)) && !/\(\s*optional\s*\)/i.test(t); };

  // ---------- Profile = saved details + what the resume says ----------
  function buildProfile(saved = {}, parsed = {}, source = '') {
    const c = parsed.contact || {};
    const job = (parsed.experience || [])[0] || {};
    const edu = (parsed.education || [])[0] || {};
    const fromResume = {
      firstName: c.firstName, lastName: c.lastName, email: c.email, phone: c.phone,
      linkedin: c.linkedin, github: c.github, location: c.location,
      city: (c.location || '').split(',')[0]?.trim(), state: (c.location || '').split(',')[1]?.trim(),
      currentCompany: job.company, currentTitle: job.title,
      school: edu.school, degree: [edu.degree, edu.level].filter(Boolean), major: edu.field, gpa: edu.gpa,
      gradYear: edu.end?.year ? String(edu.end.year) : '',
    };
    const P = { ...fromResume };
    for (const [k, v] of Object.entries(saved)) if (v) P[k] = v;
    P.fullName = [P.firstName, P.lastName].filter(Boolean).join(' ');
    P.preferredName = P.preferredName || P.firstName;
    P.beenHere = P.beenHere || 'No';
    P.skills = (parsed.skills || []).filter(Boolean);
    if (!P.location) P.location = [P.city, P.state].filter(Boolean).join(', ');
    // The job board you came from answers "How did you hear about us?" (closest option if it's not listed)
    if (source && !/^direct/i.test(source)) P.hearAbout = [source, source + ' job posting', 'Job board', 'Job Board / Website', 'Online job board', 'Internet', 'Online', 'Website', P.hearAbout, 'Other'].filter(Boolean);
    return P;
  }

  // A saved answer matches when its words appear in the question, or, for a
  // whole saved question, when the wording is close (e.g. same question, other company)
  function similarity(a, b) {
    const A = new Set(a.split(' ')), B = new Set(b.split(' '));
    const inter = [...A].filter((w) => B.has(w)).length;
    return inter / new Set([...A, ...B]).size;
  }
  function customMatches(nq, savedQ) {
    const k = norm(savedQ);
    if (!k || !nq) return false;
    if ((' ' + nq + ' ').includes(' ' + k + ' ')) return true;
    const ks = k.replace(/ /g, '');
    if (ks.length >= 5 && !k.includes(' ') && nq.replace(/ /g, '').includes(ks)) return true; // WhatsApp vs whatsapp
    return k.split(' ').length >= 5 && similarity(nq, k) >= 0.7;
  }

  // Boxes Lionfill leaves alone: they ask for a number only an employer or a referrer has
  const LEAVE_BLANK = /employee (id|number|no)|\bemp(loyee)? ?id\b|worker id|badge|requisition|referral (code|id|number)|reference (code|number)|associate id/;
  // Self-identification answers (gender, race, veteran, disability) are only ever chosen from the form's own options
  const EEO_KEYS = new Set(['gender', 'race', 'hispanic', 'veteran', 'disability', 'pronouns']);
  function answerFor(q, attrs, P, custom = []) {
    const nq = norm(q);
    if (LEAVE_BLANK.test(nq)) return null;
    for (const c of custom) {
      if (c.a && customMatches(nq, c.q)) return { key: 'custom', value: c.a };
    }
    for (const text of [nq, norm(attrs)]) {
      if (!text) continue;
      for (const [key, re, not] of RULES) {
        if (re.test(text) && !(not && not.test(text))) {
          // The page's hidden names can carry the section's name (e.g. "disabilityData--employeeId"): never answer these from them
          if (text !== nq && EEO_KEYS.has(key)) return null;
          return { key, value: P[key] || '' };
        }
      }
    }
    return null;
  }

  const first = (v) => (Array.isArray(v) ? v[0] || '' : v || '');
  const nonEmpty = (v) => (Array.isArray(v) ? v.length > 0 : !!v);

  function pickOne(texts, answer) {
    const a = norm(answer);
    if (!a) return -1;
    const T = texts.map(norm);
    let i = T.findIndex((t) => t === a);
    if (i >= 0) return i;
    // Yes / No answers match options like "No, I do not have a disability" (checked before places: NO is also Norway)
    const yn0 = a.match(/^(yes|no)\b/);
    if (yn0) { i = T.findIndex((t) => new RegExp('^' + yn0[1] + '\\b').test(t)); if (i >= 0) return i; }
    // Same thing written another way: NJ / New Jersey, US / United States of America, IN / India
    const forms = sameAs(answer);
    if (forms.size > 1) {
      i = T.findIndex((t) => forms.has(nrm(t)));
      if (i >= 0) return i;
      // "New Jersey (NJ)", "NJ - New Jersey", "USA - United States"
      i = T.findIndex((t) => { const parts = t.split(/ (?=\S)/).length > 1 ? nrm(t).split(/\s*(?:\(|\)|-)\s*/) : [nrm(t)]; return parts.some((p) => forms.has(p.trim())); });
      if (i >= 0) return i;
      if (a.length <= 3) return -1; // a short code never matches by its first letters (IN is not Indiana)
    }
    if (a.length <= 2) return -1;
    const yn = a.match(/^(yes|no)\b/);
    if (yn) { i = T.findIndex((t) => new RegExp('^' + yn[1] + '\\b').test(t)); if (i >= 0) return i; }
    if (DECLINE.test(a)) { i = T.findIndex((t) => DECLINE.test(t)); if (i >= 0) return i; }
    const al = ALIASES[a];
    if (al) { i = T.findIndex((t) => al.includes(t)); if (i >= 0) return i; }
    for (const [canon, list] of Object.entries(ALIASES)) {
      if (list.includes(a)) { i = T.findIndex((t) => t === norm(canon) || list.includes(t)); if (i >= 0) return i; }
    }
    i = T.findIndex((t) => t.startsWith(a));
    if (i >= 0) return i;
    if (a.length >= 3) { i = T.findIndex((t) => t.includes(a)); if (i >= 0) return i; }
    const aw = new Set(a.split(' '));
    let best = -1, bestScore = 0;
    T.forEach((t, idx) => {
      const tw = new Set(t.split(' '));
      const inter = [...aw].filter((w) => tw.has(w)).length;
      const score = inter / new Set([...aw, ...tw]).size;
      if (score > bestScore) { bestScore = score; best = idx; }
    });
    return bestScore >= 0.6 ? best : -1;
  }

  // answer may be a list of acceptable values, tried in order
  function pickIndex(texts, answer) {
    const list = Array.isArray(answer) ? answer : [answer];
    for (const a of list) {
      const i = pickOne(texts, a);
      if (i >= 0) return i;
    }
    // "Yes" to a one-choice acknowledgement ("I acknowledge that I have read…")
    if (/^yes$/i.test(String(list[0] || '').trim())) {
      const real = texts.map((t, i) => [norm(t), i]).filter(([t]) => t && !/^(select|please select|choose|select one|none|no)\b/.test(t));
      if (real.length === 1 && /acknowledge|agree|understand|consent|certify|confirm|accept|i have read/.test(real[0][0])) return real[0][1];
    }
    return -1;
  }

  // ---------- Writing values so React / Workday register them ----------
  function setVal(el, value) {
    const W = win(el);
    const proto = el instanceof W.HTMLTextAreaElement ? W.HTMLTextAreaElement.prototype
      : el instanceof W.HTMLSelectElement ? W.HTMLSelectElement.prototype : W.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    el.focus?.();
    if (setter) setter.call(el, value); else el.value = value;
    el.dispatchEvent(new W.Event('input', { bubbles: true }));
    el.dispatchEvent(new W.Event('change', { bubbles: true }));
    el.dispatchEvent(new W.Event('blur', { bubbles: true }));
  }

  function key(el, k, code) {
    const W = win(el);
    el.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, code: k, keyCode: code, which: code, bubbles: true }));
    el.dispatchEvent(new W.KeyboardEvent('keyup', { key: k, code: k, keyCode: code, which: code, bubbles: true }));
  }

  function clickLikeUser(n) {
    const W = win(n);
    const P = W.PointerEvent || W.MouseEvent;
    n.dispatchEvent(new P('pointerdown', { bubbles: true, cancelable: true }));
    n.dispatchEvent(new W.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    n.dispatchEvent(new P('pointerup', { bubbles: true, cancelable: true }));
    n.dispatchEvent(new W.MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    n.click();
  }

  function mark(el, ok) {
    if (!el?.style) return;
    if (ok) {
      el.style.outline = '2px solid #134E4A';
      el.style.boxShadow = '0 0 0 4px #ccebe7';
      if (el.dataset.jaBad) { el.style.backgroundColor = el.dataset.jaBg || ''; delete el.dataset.jaBad; }
    } else {
      el.style.outline = '2px dashed #DC2626';
      el.style.boxShadow = 'none';
      if (!el.dataset.jaBad) { el.dataset.jaBg = el.style.backgroundColor || ''; el.dataset.jaBad = '1'; }
      el.style.backgroundColor = '#FEF2F2';
    }
    el.style.outlineOffset = '1px';
  }

  // Oracle's application forms list their choices as grid cells instead of options
  const GRID_OPT = '[role="grid"] [role="gridcell"]:not([aria-disabled="true"])';
  const visibleOptions = (doc) => [...doc.querySelectorAll('[role="option"],[data-automation-id="promptOption"],' + GRID_OPT)].filter((o) => visible(o) && !o.closest('#ja-autofill-host') && optText(o).length < 80);

  // Custom dropdowns: react-select inputs, Workday buttons and search prompts
  const OPT_SEL = '[role="option"],[role="listitem"],[data-automation-id="promptOption"],[role="grid"] [role="gridcell"]:not([aria-disabled="true"])';
  async function fillCombo(el, value) {
    const doc = el.ownerDocument;
    const search = el.hasAttribute('data-ja-select');
    if (search) return fillSearchSelect(el, value);
    const typed = first(value);
    el.focus?.();
    if (el.tagName === 'INPUT') { setVal(el, typed); key(el, 'Enter', 13); }
    else { await sleep(60); clickLikeUser(el); }
    await sleep(600);
    // Div dropdowns that open with the keyboard instead (Alt + Down)
    if (!visibleOptions(doc).length && el.tagName !== 'INPUT') {
      el.focus?.();
      el.dispatchEvent(new (win(el).KeyboardEvent)('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, altKey: true, bubbles: true, cancelable: true }));
      await sleep(400);
    }
    let opts = visibleOptions(doc);
    if (!opts.length && el.tagName === 'INPUT') { key(el, 'ArrowDown', 40); await sleep(400); opts = visibleOptions(doc); }
    let i = pickIndex(opts.map((o) => optText(o) || o.getAttribute('aria-label') || ''), value);
    if (i < 0 && el.tagName === 'INPUT') {
      // The site's wording differs from the saved answer: clear the search and look at the whole list
      setVal(el, '');
      key(el, 'ArrowDown', 40);
      await sleep(500);
      opts = visibleOptions(doc);
      i = pickIndex(opts.map((o) => optText(o) || o.getAttribute('aria-label') || ''), value);
    }
    if (i >= 0) {
      opts[i].scrollIntoView?.({ block: 'nearest' });
      clickLikeUser(opts[i]);
      await sleep(350);
      return 'filled';
    }
    if (el.tagName === 'INPUT') setVal(el, '');
    key(el, 'Escape', 27);
    await sleep(150);
    return 'nomatch';
  }

  const EMPTY_PICK = /^(--+|-+ ?select ?-+|select( one| an option| a \w+)?|choose( one)?|please select|none selected|\.\.\.)?$/;
  // Type to narrow the list, click the option that means the same thing, then make sure the site kept it
  async function fillSearchSelect(el, value) {
    const doc = el.ownerDocument;
    const before = new Set([...doc.querySelectorAll(OPT_SEL)].filter(visible));
    const fresh = () => [...doc.querySelectorAll(OPT_SEL)].filter((o) => visible(o) && !o.closest('#ja-autofill-host') && (o.getAttribute('role') === 'option' || !before.has(o)) && optText(o).length < 80);
    const values = (Array.isArray(value) ? value : [value]).filter(Boolean);
    // What to type: each answer and the other ways of writing it (full names first)
    const tries = [];
    for (const v of values) [String(v), ...[...sameAs(v)].sort((a, b) => b.length - a.length)].forEach((t) => { if (t && !tries.some((x) => nrm(x) === nrm(t))) tries.push(t); });
    const pick = async (opts) => {
      const i = pickIndex(opts.map((o) => optText(o)), values);
      if (i < 0) return false;
      opts[i].scrollIntoView?.({ block: 'nearest' });
      clickLikeUser(opts[i]);
      await sleep(350);
      return true;
    };
    el.focus?.(); clickLikeUser(el); await sleep(300);
    for (const t of [...tries.slice(0, 4), '']) {
      setVal(el, t);
      el.focus?.();
      await sleep(450);
      let opts = fresh();
      if (!opts.length) { key(el, 'ArrowDown', 40); await sleep(350); opts = fresh(); }
      if (opts.length && await pick(opts)) break;
    }
    await sleep(200);
    if (comboHasValue(el)) { if (el.value) setVal(el, ''); return 'filled'; }
    // Not accepted: don't leave half-typed text behind
    setVal(el, '');
    key(el, 'Escape', 27);
    el.blur?.();
    await sleep(150);
    return 'nomatch';
  }

  function comboHasValue(el) {
    if (el.tagName !== 'INPUT' && el.tagName !== 'BUTTON') {
      // div-style dropdowns (react-widgets and others): the chosen value is shown inside
      const t = norm(ownText(el.querySelector('.rw-input,[class*="value"],[class*="selected"]') || el));
      return !!t && !EMPTY_PICK.test(t);
    }
    if (el.tagName === 'BUTTON') {
      const t = norm(ownText(el));
      return !!t && !/^(select one|select|choose|please select|none selected)\b/.test(t);
    }
    // A combobox that shows the chosen value right in its box (Oracle and others)
    if (el.getAttribute('role') === 'combobox' && el.getAttribute('aria-expanded') !== 'true' && el.value && !EMPTY_PICK.test(norm(el.value))) return true;
    const SV = '[class*="singleValue"],[class*="single-value"],[class*="multiValue"],[class*="multi-value"],[data-automation-id="selectedItem"]';
    for (const box of [el.closest('[class*="select__control"],[class*="-control"]'), el.closest('[class*="container"]:not([class*="input-container"])'), el.closest('[data-automation-id="multiSelectContainer"]')]) {
      const sv = box?.querySelector(SV);
      if (sv && ownText(sv)) return true;
    }
    // Up a few levels, but not past the field's own box
    let n = el.parentElement;
    for (let i = 0; i < 5 && n; i++, n = n.parentElement) {
      const sv = n.querySelector(SV);
      if (sv && ownText(sv)) return true;
      if (n.matches('label,.form-group,[class*="form-group"],[class*="field"]') || n.querySelectorAll('input:not([type=hidden])').length > 1) break;
    }
    return false;
  }

  function fillText(el, value, overwrite) {
    if (el.value && el.value.trim() && !overwrite) return 'kept';
    if (el.type === 'number' && isNaN(Number(value))) return 'skip';
    setVal(el, value);
    return 'filled';
  }

  function fillSelect(el, value, overwrite) {
    if (el.selectedIndex > 0 && el.value && !overwrite) return 'kept';
    const opts = [...el.options];
    const i = pickIndex(opts.map((o) => o.text), value);
    if (i < 0) return 'nomatch';
    setVal(el, opts[i].value);
    return 'filled';
  }

  function optionLabel(r) {
    const doc = r.ownerDocument;
    if (r.id) { try { const l = doc.querySelector(`label[for="${CSS.escape(r.id)}"]`); if (l) return ownText(l); } catch {} }
    return ownText(r.closest('label')) || r.getAttribute('aria-label') || ownText(r.parentElement) || r.value;
  }

  function groupQuestion(radios) {
    const f = radios[0];
    const lg = f.closest('fieldset')?.querySelector('legend');
    if (lg && ownText(lg)) return ownText(lg);
    const rg = f.closest('[role="radiogroup"]');
    if (rg) { const t = byIds(rg, 'aria-labelledby') || rg.getAttribute('aria-label'); if (t) return t; }
    let n = f.parentElement;
    while (n && !radios.every((r) => n.contains(r))) n = n.parentElement;
    const labels = radios.map(optionLabel);
    for (let i = 0; n && i < 3; i++, n = n.parentElement) {
      let t = ownText(n);
      labels.forEach((l) => { if (l) t = t.replace(l, ' '); });
      t = t.replace(/\s+/g, ' ').trim();
      if (t.length >= 3) return t.slice(0, 300);
    }
    return '';
  }

  function b64ToFile(dataUrl, name, W) {
    const [head, b64] = dataUrl.split(',');
    const type = (head.match(/data:([^;]+)/) || [])[1] || 'application/pdf';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new W.File([bytes], name, { type });
  }

  function attachResume(doc, resume, overwrite) {
    const inputs = [...doc.querySelectorAll('input[type=file]')].filter((el) => !el.disabled);
    if (!resume || !inputs.length) return null;
    const scored = inputs.map((el) => {
      let ctx = questionOf(el) + ' ' + attrsOf(el);
      let n = el.parentElement;
      for (let i = 0; i < 5 && n && ctx.length < 400; i++, n = n.parentElement) ctx += ' ' + ownText(n).slice(0, 200);
      const q = norm(ctx);
      const own = norm(questionOf(el) + ' ' + attrsOf(el) + ' ' + ownText(el.parentElement).slice(0, 200));
      return { el, isResume: /resume|\bcv\b|curriculum/.test(q) && !/cover letter/.test(norm(questionOf(el) + attrsOf(el))), isCover: /cover/.test(norm(questionOf(el) + ' ' + attrsOf(el))), isParser: /autofill|auto fill|parse|import from resume|apply with (my )?resume|quick apply|easy apply/.test(own) || /force|parse|autofill|quick/i.test(el.id + ' ' + (el.name || '')) };
    });
    let target = scored.find((s) => s.isResume && !s.isParser) || scored.find((s) => s.isResume);
    if (!target) { const nonCover = scored.filter((s) => !s.isCover); if (nonCover.length === 1) target = nonCover[0]; }
    if (!target) return null;
    const el = target.el;
    if (el.files && el.files.length && !overwrite) return { el, status: 'kept' };
    try {
      const W = win(el);
      const dt = new W.DataTransfer();
      dt.items.add(b64ToFile(resume.dataUrl, resume.name, W));
      el.files = dt.files;
      el.dispatchEvent(new W.Event('input', { bubbles: true }));
      el.dispatchEvent(new W.Event('change', { bubbles: true }));
      return { el, status: 'filled' };
    } catch (e) {
      return { el, status: 'error' };
    }
  }

  // ---------- Required-field count ----------
  function requiredStats(doc, markMissing) {
    markSelects(doc);
    let total = 0, done = 0;
    const missing = [];
    const seenRadio = new Set();
    const els = [...doc.querySelectorAll('input,textarea,select,button[aria-haspopup="listbox"],div[role="combobox"],span[role="combobox"]')].filter((el) => {
      if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button' || el.type === 'file') return false;
      if (el.tagName === 'BUTTON' && el.getAttribute('aria-haspopup') !== 'listbox') return false;
      if (isHelper(el)) return false;
      return visible(el);
    });
    for (const el of els) {
      if (el.type === 'radio') {
        const k = el.name || el.closest('fieldset,[role="radiogroup"]')?.id;
        if (!k || seenRadio.has(k)) continue;
        seenRadio.add(k);
        const group = [...doc.querySelectorAll('input[type=radio]')].filter((r) => (r.name || r.closest('fieldset,[role="radiogroup"]')?.id) === k);
        const q = groupQuestion(group);
        if (!(group.some((r) => isRequired(r, q)) || /\*/.test(q))) continue;
        total++;
        if (group.some((r) => r.checked)) done++; else { missing.push(q); if (markMissing) mark(group[0].closest('fieldset,[role="radiogroup"]') || group[0].parentElement, false); }
        continue;
      }
      if (el.type === 'checkbox') continue;
      const q = questionOf(el);
      if (!isRequired(el, q)) continue;
      total++;
      let filled;
      if (tagBox(el)) filled = tagCount(tagBox(el)) > 0;
      else if (el.hasAttribute('data-ja-select')) filled = comboHasValue(el);
      else if (el.tagName === 'SELECT') filled = el.selectedIndex > 0 || (el.selectedIndex === 0 && el.options[0]?.value);
      else if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'combobox') filled = comboHasValue(el) || !!el.value;
      else filled = !!el.value.trim();
      if (filled) done++; else { missing.push(q); if (markMissing) mark(el, false); }
    }
    return { total, done, missing: [...new Set(missing.map((q) => q.replace(/\s*\*\s*/g, ' ').trim().slice(0, 80)))].filter(Boolean) };
  }

  // ---------- Field-by-field checklist ----------
  const DATE_NAMES = { startDate: 'From', endDate: 'To', firstYearAttended: 'From (year)', lastYearAttended: 'To (year)' };

  function entryPrefix(el) {
    let g = el.closest('[role="group"][aria-labelledby]');
    while (g) {
      const t = byIds(g, 'aria-labelledby');
      if (/\d+$/.test(t.trim())) return t.trim() + ' · ';
      g = g.parentElement?.closest('[role="group"][aria-labelledby]');
    }
    return '';
  }

  const cleanLabel = (q) => cleanQ(q).slice(0, 70);

  // Section a field belongs to: the nearest heading above it (Contact, Work Experience, Questions…)
  function sectionOf(el, heads) {
    let best = '';
    for (const h of heads) {
      if (h.compareDocumentPosition(el) & 4) best = h; else break;
    }
    return best ? cleanLabel(ownText(best)).slice(0, 40) : 'This page';
  }

  // Where a field sits on the page (top to bottom), so the panel can follow the form's order
  function posOf(el) {
    let n = el;
    for (let i = 0; n && i < 4; i++, n = n.parentElement) {
      const r = n.getBoundingClientRect();
      if (r.width || r.height) return Math.round(r.top + (el.ownerDocument.defaultView?.scrollY || 0));
    }
    return 0;
  }

  let fidSeq = 0;
  const fidOf = (el) => el.dataset.jaId || (el.dataset.jaId = 'f' + (++fidSeq) + Math.random().toString(36).slice(2, 5));

  // Which group of the checklist a field belongs to
  const ADDR_RE = /address|street|\bcity\b|\btown\b|county|\bstate\b|province|\bzip\b|postal|\bcountry\b/;
  const PERS_RE = /^(first|last|middle|given|family)$|name|e ?mail|phone|mobile|linked ?in|git ?hub|website|portfolio|pronoun|resume|\bcv\b|cover letter/;
  const EEO_RE = /gender|\bsex\b|\brace\b|ethnic|hispanic|latino|veteran|disabilit/;
  function groupMaps(doc) {
    const byEl = new Map();
    const label = (b, kind, i) => {
      const val = (re) => { const el = b.ctrls.find((c) => re.test(b.q.get(c)) && !NOT_NAME.test(b.q.get(c))); return el && (el.value || '').trim(); };
      const name = kind === 'work' ? [val(W_TITLE), val(W_ANCHOR)].filter(Boolean).join(' · ') : val(E_ANCHOR);
      return (kind === 'work' ? 'Job ' : 'School ') + (i + 1) + (name ? ' · ' + name.slice(0, 50) : '');
    };
    for (const [kind, re] of [['work', W_ANCHOR], ['edu', E_ANCHOR]]) {
      sectionBlocks(doc, kind, re).forEach((b, i) => { const sub = label(b, kind, i); b.ctrls.forEach((c) => byEl.set(c, { group: kind === 'work' ? 'Work History' : 'Education', sub })); });
    }
    return byEl;
  }
  function groupOf(el, label, kind, heads, maps) {
    const m = maps.get(el);
    if (m) return m;
    const n = norm(label);
    // Skills: tag boxes, Workday's skills search, or a field that asks for skills
    if (kind === 'tags' || el.closest('[data-ja-section="skills"]') || /^(skills?|technical skills|key skills|core skills|skills and (tools|technologies))$/.test(n)) return { group: 'Skills', sub: '' };
    const si = sectionInfo(el, heads);
    if (si.kind === 'work') return { group: 'Work History', sub: '' };
    if (si.kind === 'edu') return { group: 'Education', sub: '' };
    if (si.kind === 'refs') return { group: 'Application Questions', sub: 'References' };
    if (si.kind === 'eeo' || EEO_RE.test(n)) return { group: 'Voluntary Disclosures', sub: '' };
    if (kind === 'file' || PERS_RE.test(n)) return { group: 'Personal Info', sub: '' };
    if (ADDR_RE.test(n) && !/e ?mail/.test(n)) return { group: 'Personal Info', sub: '' };
    return { group: 'Application Questions', sub: '' };
  }

  function checklist(doc) {
    markSelects(doc);
    const items = [];
    const seen = new Set();
    const maps = groupMaps(doc);
    const sheads = headsOf(doc);
    const heads = [...doc.querySelectorAll('h1,h2,h3,legend,[role="heading"][aria-level="2"],[role="heading"][aria-level="3"],[data-automation-id="pageHeaderText"]')]
      .filter((h) => visible(h) && !h.closest('#ja-autofill-host') && ownText(h).length > 1 && ownText(h).length < 60);
    const fullQ = (q) => cleanQ(q).slice(0, 300);
    const push = (key, el, label, ok, required, kind, options, question) => {
      if (!label || seen.has(key)) return;
      seen.add(key);
      const g = groupOf(el, label, kind, sheads, maps);
      items.push({ fid: fidOf(el), section: sectionOf(el, heads), group: g.group, sub: g.sub, label, ok: !!ok, required: !!required, kind, options: options || null, question: question || label, y: posOf(el) });
    };
    const fileIns = [...doc.querySelectorAll('input[type=file]')].filter((el) => !/force|parse|autofill|quick/i.test(el.id + ' ' + (el.name || '')));
    const resumeIns = fileIns.filter((el) => /resume|\bcv\b/i.test(questionOf(el) + ' ' + attrsOf(el) + ' ' + ownText(el.parentElement?.parentElement)) && !/cover/i.test(questionOf(el) + ' ' + attrsOf(el)));
    const resumeShown = resumeIns.find((el) => el.files && el.files.length) || resumeIns.find((el) => visible(el)) || resumeIns[0];
    const ctrls = [...doc.querySelectorAll('input,textarea,select,button[aria-haspopup="listbox"],div[role="combobox"],span[role="combobox"]')].filter((el) => {
      if (el.type === 'file' && resumeIns.includes(el) && el !== resumeShown) return false;
      if (el.type === 'file' && /force|parse|autofill|quick/i.test(el.id + ' ' + (el.name || ''))) return false;
      if (['hidden', 'submit', 'button', 'checkbox', 'image', 'reset', 'password'].includes(el.type)) return false;
      if (el.closest('#ja-autofill-host') || isHelper(el)) return false;
      if (el.type === 'file') return true;
      return visible(el) && !el.disabled;
    });
    for (const el of ctrls) {
      const id = el.id || '';
      const ds = id.match(/^(.*?)-dateSection(Month|Day|Year)-input$/);
      if (ds) {
        const base = ds[1];
        const parts = [...doc.querySelectorAll(`input[id^="${CSS.escape(base)}-dateSection"]`)];
        const name = DATE_NAMES[base.split('--').pop()] || cleanLabel(questionOf(el));
        push(base, el, entryPrefix(el) + name, parts.every((p) => p.value), true, 'date');
        continue;
      }
      if (el.type === 'radio') {
        const k = 'r:' + (el.name || el.closest('fieldset,[role="radiogroup"]')?.id);
        if (seen.has(k)) continue;
        const group = [...doc.querySelectorAll('input[type=radio]')].filter((r) => r.name === el.name);
        const q = groupQuestion(group);
        push(k, el, cleanLabel(q), group.some((r) => r.checked), isRequired(el, q) || /\*/.test(q), 'radio', group.map(optionLabel), fullQ(q));
        continue;
      }
      if (el.getAttribute('data-automation-id') === 'searchBox' && el.closest('[data-ja-section="skills"]')) {
        push('skills', el, 'Skills', comboHasValue(el) || !!ownText(el.closest('[data-automation-id="multiSelectContainer"]') || el.parentElement), false, 'search');
        continue;
      }
      if (tagBox(el)) {
        const box = tagBox(el), tq = questionOf(el);
        push('tags:' + (el.id || fidOf(el)), el, cleanLabel(tq) || 'Skills', tagCount(box) > 0, isRequired(el, tq) || /required/i.test(box.parentElement?.className || ''), 'tags');
        continue;
      }
      const q = questionOf(el);
      let label = cleanLabel(q);
      let ok, kind = 'text', options = null;
      if (el.type === 'file') {
        if (!/resume|\bcv\b|cover/i.test(q + ' ' + attrsOf(el) + ' ' + ownText(el.parentElement?.parentElement))) continue;
        if (/autofill|auto fill|parse|import from resume/i.test(q + ' ' + ownText(el.parentElement))) continue; // the site's own resume reader, not the Resume field
        label = label || 'Resume';
        if (/select files|drop|upload|attach/i.test(label)) label = 'Resume';
        ok = el.files && el.files.length;
        kind = 'file';
      } else if (el.tagName === 'SELECT') {
        ok = el.selectedIndex > 0 || (el.selectedIndex === 0 && el.options[0]?.value);
        kind = 'select';
        options = [...el.options].map((o) => o.text.trim()).filter((t, i) => t && !(i === 0 && /^(select|please select|choose|--|- select)/i.test(t)));
      } else if (el.hasAttribute('data-ja-select')) {
        ok = comboHasValue(el);
        kind = 'search';
      } else if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'combobox' || el.getAttribute('data-automation-id') === 'searchBox') {
        ok = comboHasValue(el) || (el.tagName === 'INPUT' && !!el.value);
        kind = el.tagName === 'INPUT' ? 'search' : 'dropdown';
      } else {
        ok = !!el.value.trim();
        kind = el.tagName === 'TEXTAREA' ? 'textarea' : 'text';
      }
      push('e:' + (id || items.length + label), el, entryPrefix(el) + label, ok, isRequired(el, q), kind, options, fullQ(q) || label);
    }
    for (const g of yesNoGroups(doc)) {
      g.btns[0].dataset.jaYesno = '1';
      push('yn:' + fidOf(g.btns[0]), g.btns[0], cleanLabel(g.q), g.btns.some(pressed), /\*|✱/.test(g.q), 'radio', g.btns.map((b) => ownText(b)), fullQ(g.q));
    }
    return items;
  }

  // Fill one field the person answered in the panel
  async function fixField(fid, value) {
    const el = document.querySelector(`[data-ja-id="${CSS.escape(fid)}"]`);
    if (!el) return null;
    let ok = false;
    if (el.dataset.jaYesno) {
      const btns = [...el.parentElement.querySelectorAll('button,[role="button"]')].filter((x) => /^(yes|no)$/i.test(ownText(x)));
      const i = pickIndex(btns.map((b) => ownText(b)), value);
      if (i >= 0) { if (!pressed(btns[i])) clickLikeUser(btns[i]); mark(el.parentElement, true); return true; }
      return false;
    }
    if (el.type === 'radio') {
      const group = [...document.querySelectorAll('input[type=radio]')].filter((r) => r.name === el.name);
      const i = pickIndex(group.map(optionLabel), value);
      if (i >= 0) { (group[i].closest('label') || group[i]).click(); if (!group[i].checked) { group[i].checked = true; group[i].dispatchEvent(new Event('change', { bubbles: true })); } ok = true; mark(group[i].closest('fieldset,[role="radiogroup"]') || group[i].parentElement, true); }
    } else if (tagBox(el)) {
      ok = (await fillTags(el, value.split(/\s*[,;]\s*/).filter(Boolean))) > 0;
      if (ok) { mark(tagBox(el), true); return true; }
    } else if (el.tagName === 'SELECT') {
      ok = fillSelect(el, value, true) === 'filled';
    } else if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'combobox') {
      ok = (await fillCombo(el, value)) === 'filled';
    } else if (el.getAttribute('data-automation-id') === 'searchBox' && globalThis.JAWorkday?.fillPrompt) {
      ok = await globalThis.JAWorkday.fillPrompt(el, value);
    } else {
      setVal(el, value); ok = true;
    }
    if (ok && el.type !== 'radio') mark(el, true);
    return ok;
  }

  // The site's own Next / Save and Continue button. Never Submit.
  const NEXT_RE = /^(next|next step|continue|save and continue|save & continue|save and next|proceed|next page)$/;
  const SUBMIT_RE = /submit|send application|finish|complete application|review and submit/;
  function siteButtons() {
    const bs = [...document.querySelectorAll('button,input[type=submit],input[type=button],a[role="button"],[role="button"]')]
      .filter((b) => visible(b) && !b.disabled && !b.closest('#ja-autofill-host'));
    const txt = (b) => norm(b.innerText || b.value || b.getAttribute('aria-label') || '');
    return {
      next: bs.find((b) => NEXT_RE.test(txt(b)) || b.getAttribute('data-automation-id') === 'bottom-navigation-next-button' && !SUBMIT_RE.test(txt(b))),
      submit: bs.find((b) => SUBMIT_RE.test(txt(b))),
    };
  }
  function nextPage() {
    const { next, submit } = siteButtons();
    if (next) { clickLikeUser(next); return { clicked: (next.innerText || next.value || 'Next').trim() }; }
    if (submit) return { final: true };
    return { none: true };
  }

  // ---------- Learning: answers you typed yourself ----------
  function learn(profile, parsed, custom) {
    const doc = document;
    const P = buildProfile(profile, parsed);
    const out = [];
    const seen = new Set();
    const skip = (el) => el.closest('[data-ja-section],#ja-autofill-host');
    const consider = (q, value, attrs, isChoice) => {
      q = cleanLabel(q);
      value = String(value || '').trim();
      if (q.length < 4 || !value || value.length > 300) return;
      if (SENSITIVE.test(q + ' ' + (attrs || ''))) return; // never save IDs, bank details, passwords, date of birth
      if (/^(select|select one|please select|choose)\b/i.test(value)) return;
      const k = norm(q);
      if (seen.has(k)) return;
      const ans = answerFor(q, attrs || '', P, custom);
      if (ans && ['email', 'phone', 'firstName', 'lastName', 'fullName', 'preferredName'].includes(ans.key)) return;
      // Skip what it would already fill the same way; offer anything new or changed
      if (ans && nonEmpty(ans.value) && (isChoice ? pickIndex([value], ans.value) === 0 : norm(first(ans.value)) === norm(value))) return;
      seen.add(k);
      out.push({ q, a: value });
    };
    const sel = 'input:not([type]),input[type=text],input[type=number],input[type=url],textarea,select,button[aria-haspopup="listbox"],input[role=combobox]';
    for (const el of doc.querySelectorAll(sel)) {
      if (!visible(el) || el.disabled || skip(el) || el.getAttribute('data-automation-id') === 'searchBox') continue;
      if (/dateSection/.test(el.id || '') || /dateSection/.test(el.getAttribute('data-automation-id') || '')) continue;
      let v = '';
      if (el.tagName === 'SELECT') v = el.selectedIndex > 0 ? el.options[el.selectedIndex].text : '';
      else if (el.tagName === 'BUTTON') v = comboHasValue(el) ? optText(el) : '';
      else if (el.getAttribute('role') === 'combobox') {
        const box = el.closest('[class*="container"],[class*="select__control"]') || el.parentElement?.parentElement;
        const sv = box?.querySelector('[class*="singleValue"],[class*="single-value"]');
        v = sv ? optText(sv) : '';
      } else {
        if (el.tagName === 'TEXTAREA' && el.value.length > 300) continue;
        v = el.value;
      }
      consider(questionOf(el), v, attrsOf(el), el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' || el.getAttribute('role') === 'combobox');
    }
    const groups = new Map();
    doc.querySelectorAll('input[type=radio]').forEach((r) => {
      if (skip(r)) return;
      const k = r.name || r.closest('fieldset,[role="radiogroup"]')?.id;
      if (!k) return;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    });
    for (const radios of groups.values()) {
      const r = radios.find((x) => x.checked);
      if (r) consider(groupQuestion(radios), optionLabel(r), '', true);
    }
    return out;
  }

  // ---------- Job descriptions ----------
  // "• bullet" per line; respects a character limit by stopping at a whole bullet
  function formatBullets(bullets, el) {
    const multi = !el || el.tagName === 'TEXTAREA' || el.isContentEditable;
    const sep = multi ? '\n' : ' ';
    const max = el && el.maxLength > 0 ? el.maxLength : Infinity;
    let out = '';
    for (const b of bullets) {
      const next = (out ? out + sep : '') + '• ' + b;
      if (next.length > max) break;
      out = next;
    }
    if (!out && bullets.length && max < Infinity) out = ('• ' + bullets[0]).slice(0, max);
    return out;
  }

  const sameCompany = (a, b) => {
    a = norm(a); b = norm(b);
    if (!a || !b) return false;
    if (a.includes(b) || b.includes(a)) return true;
    const A = new Set(a.split(' ').filter((w) => w.length > 2 && !/^(inc|llc|ltd|the|and|corp|company|pvt|private|limited)$/.test(w)));
    const B = new Set(b.split(' ').filter((w) => w.length > 2 && !/^(inc|llc|ltd|the|and|corp|company|pvt|private|limited)$/.test(w)));
    return [...A].some((w) => B.has(w));
  };

  // companies: what each entry on the page already says (or ''); returns job index per entry, or -1
  function matchJobs(companies, jobs) {
    const used = new Set();
    const res = companies.map(() => -1);
    companies.forEach((c, i) => {
      if (!c) return;
      const j = jobs.findIndex((job, k) => !used.has(k) && sameCompany(c, job.company));
      if (j >= 0) { res[i] = j; used.add(j); }
    });
    companies.forEach((c, i) => {
      if (res[i] >= 0 || c) return; // entries for a company not on this resume are left alone
      const j = jobs.findIndex((_, k) => !used.has(k));
      if (j >= 0) { res[i] = j; used.add(j); }
    });
    return res;
  }

  // ---------- Job blocks on any site (iCIMS, Taleo, SuccessFactors, career pages) ----------
  const JB_TITLE = /\b(job|position|role) ?title\b|^(job )?title$|^position$|^designation$/;
  const JB_COMPANY = /company|employer|organi[sz]ation|business name/;
  const JB_DESC = /description|responsibilit|duties|achievements|accomplishments|what did you do|summary of (your )?(role|work|duties)|role details|job summary/;
  const JB_EDU = /school|university|college|degree|major|gpa|field of study/;
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  // ---------- Sections: which part of the form a field is in ----------
  const HEAD_SEL = 'h1,h2,h3,h4,h5,h6,legend,[role="heading"],[class*="section-heading"],[class*="sectionHeading"],[class*="section-title"],[class*="sectionTitle"],[class*="section-header"],[class*="sectionHeader"],[class*="group-title"]';
  const SEC_KINDS = [
    ['work', /work (history|experience)|employment|experience|previous (employer|job|position)s?|job history|career history|professional (history|background)/],
    ['edu', /education|school|academic|qualification|degree/],
    ['refs', /reference/],
    ['eeo', /equal (employment|opportunity)|voluntary|self.?identif|\beeo\b|diversity|demographic/],
  ];
  function headsOf(doc) {
    if (doc.__jaHeads && doc.__jaHeadsAt > Date.now() - 300) return doc.__jaHeads;
    const hs = [...doc.querySelectorAll(HEAD_SEL)].filter((h) => {
      if (!visible(h) || h.closest('#ja-autofill-host,label') || h.querySelector('input,select,textarea,[role="combobox"]')) return false;
      const t = ownText(h);
      return t.length > 1 && t.length < 70;
    });
    doc.__jaHeads = hs; doc.__jaHeadsAt = Date.now();
    return hs;
  }
  const kindOfText = (t) => { if (/\?/.test(t) || t.length > 45) return ''; const n = norm(t); for (const [k, re] of SEC_KINDS) if (re.test(n)) return k; return ''; };
  // Section of a field: the nearest heading above it, and the nearest one that says what part of the form this is
  function sectionInfo(el, heads) {
    let near = null, kindHead = null;
    for (const h of heads) {
      if (h.compareDocumentPosition(el) & 4) { near = h; if (kindOfText(ownText(h))) kindHead = h; } else break;
    }
    // A heading that isn't a known section (e.g. "Address") inside a known one keeps the known one,
    // but a heading at the same level as it (e.g. "Questions" after "Education") starts a new part of the form
    const sameLevel = (a, b) => a.tagName === b.tagName && (a.className || '') === (b.className || '');
    const newPart = (h) => /question|additional|general|other info|skills|voluntary|self.?identif|disclosure|demographic|equal/i.test(ownText(h));
    const inherit = kindHead && near !== kindHead && !sameLevel(near, kindHead) && !newPart(near);
    const kind = near ? (kindOfText(ownText(near)) || (inherit ? kindOfText(ownText(kindHead)) : '')) : '';
    const title = near ? cleanQ(ownText(near)).slice(0, 50) : '';
    const num = near && (ownText(near).match(/(\d+)\s*$/) || [])[1];
    return { kind, title, head: near, block: num ? Number(num) : null };
  }

  // Blocks of a kind (one per job / school): grouped by their numbered heading, or split at each company / school field
  function sectionBlocks(doc, kind, anchorRe) {
    const heads = headsOf(doc);
    const ctrls = [...doc.querySelectorAll('input:not([type]),input[type=text],input[type=month],input[type=date],input[type=tel],input[type=number],input[type=checkbox],textarea,select,' + COMBO_SEL)]
      .filter((el) => visible(el) && !el.disabled && !el.closest('#ja-autofill-host') && !isHelper(el));
    const blocks = [];
    let cur = null;
    for (const el of ctrls) {
      const si = sectionInfo(el, heads);
      if (si.kind !== kind) { cur = null; continue; }
      const q = norm(cleanQ(questionOf(el)));
      const isAnchor = anchorRe.test(q) && !/phone|address|city|state|zip|country|email|web|url|supervisor|manager|contact/.test(q) && el.type !== 'checkbox';
      if (!cur || (si.block && cur.head !== si.head) || (isAnchor && cur.ctrls.some((c) => cur.q.get(c) && anchorRe.test(cur.q.get(c)) && !/phone|address|city|state|zip|country|email|web|url|supervisor|manager|contact/.test(cur.q.get(c))))) {
        cur = { head: si.head, ctrls: [], q: new Map() };
        blocks.push(cur);
      }
      cur.ctrls.push(el); cur.q.set(el, q);
    }
    return blocks.filter((b) => b.ctrls.some((c) => anchorRe.test(b.q.get(c))));
  }

  // The site's "+ Add work history" / "+ Add education" button for that section
  function addButton(doc, kind) {
    const re = kind === 'work' ? /^\+?\s*add (another |more |a )?(work|employment|job|experience|position|employer|previous)/ : /^\+?\s*add (another |more |a )?(education|school|degree|college)/;
    return [...doc.querySelectorAll('button,a,[role="button"]')].find((b) => visible(b) && !b.closest('#ja-autofill-host') && re.test(norm(ownText(b) || b.getAttribute('aria-label') || '')));
  }

  // Location "City, ST" or "City, Country" -> parts
  const US_STATES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
  function splitLocation(loc) {
    const parts = String(loc || '').split(',').map((x) => x.trim()).filter(Boolean);
    if (!parts.length) return {};
    const last = parts[parts.length - 1];
    if (parts.length >= 2 && US_STATES.includes(last.toUpperCase())) return { city: parts[0], state: last.toUpperCase(), country: 'United States' };
    if (/^(remote|hybrid)$/i.test(parts[0])) return {};
    const country = parts.length >= 2 ? last : '';
    let state = parts.length > 2 ? parts[1] : '';
    if (!state && /^(india|ind)$/i.test(country)) state = IN_CITY[nrm(parts[0])] || '';
    return { city: parts[0], state, country };
  }

  // Fill one field of a block: text, dropdown, react-select or div dropdown
  async function putField(el, value, overwrite) {
    if (!el || !nonEmpty(value)) return false;
    if (el.tagName === 'SELECT') return fillSelect(el, value, overwrite) === 'filled';
    if (el.matches(COMBO_SEL)) {
      if (comboHasValue(el) && !overwrite) return false;
      return (await fillCombo(el, value)) === 'filled';
    }
    if (el.value && el.value.trim() && !overwrite) return false;
    setVal(el, first(value));
    return true;
  }

  // Location fields inside a job or school block take that job's / school's place, never your home address
  async function fillPlace(b, loc, overwrite, roleOf, fresh) {
    const L = splitLocation(loc);
    let n = 0;
    for (const el of b.ctrls) {
      const q = b.q.get(el);
      let v = null;
      if (/\bcountry\b/.test(q)) v = L.country;
      else if (/\bstate\b|province|region/.test(q)) v = L.state;
      else if (/\bcity\b|\btown\b/.test(q)) v = L.city;
      else if (/\blocation\b/.test(q) && !/phone/.test(q)) v = loc;
      else continue;
      roleOf.set(el, 'place');
      // In a block Lionfill just started, a preset country that's wrong for this place gets replaced
      const preset = fresh && /\bcountry\b/.test(q) && v && !sameAs(v).has(nrm(el.tagName === 'SELECT' ? el.options[el.selectedIndex]?.text : ownText(el.querySelector?.('.rw-input,[class*="single-value"]') || el) || el.value));
      if (v && await putField(el, v, overwrite || preset)) { mark(el, true); n++; }
    }
    return n;
  }

  function jobBlocks(doc) {
    const ctrls = [...doc.querySelectorAll('input:not([type]),input[type=text],input[type=month],input[type=date],textarea,select')]
      .filter((el) => visible(el) && !el.disabled && !el.closest('[data-ja-section]'));
    const q = new Map(ctrls.map((el) => [el, norm(questionOf(el))]));
    const titles = ctrls.filter((el) => el.tagName !== 'SELECT' && JB_TITLE.test(q.get(el)) && !/current|most recent|desired|preferred/.test(q.get(el)));
    const blocks = [];
    for (const t of titles) {
      let n = t.parentElement, best = null;
      for (let depth = 0; n && n !== doc.body && depth < 10; depth++, n = n.parentElement) {
        if (titles.some((x) => x !== t && n.contains(x))) break;
        const inner = ctrls.filter((c) => c !== t && n.contains(c));
        if (inner.some((c) => JB_EDU.test(q.get(c)))) break;
        if (inner.some((c) => JB_COMPANY.test(q.get(c)) || JB_DESC.test(q.get(c)))) best = n;
      }
      if (!best) continue;
      const own = ctrls.filter((c) => best.contains(c));
      // Fields laid out just below the title row (description, dates) belong to the same job
      const last = own[own.length - 1];
      let k = ctrls.indexOf(last) + 1;
      for (let n = 0; k < ctrls.length && n < 6; k++, n++) {
        const c = ctrls[k], cq = q.get(c);
        if (titles.includes(c) || JB_EDU.test(cq) || JB_COMPANY.test(cq)) break;
        if (JB_DESC.test(cq) || /start|from|\bend\b|\bto\b|until|current|present|location|city/.test(cq)) own.push(c);
        else break;
      }
      blocks.push({ el: best, title: t, ctrls: own, q });
    }
    return blocks;
  }

  function fillDateControl(el, d, part) {
    if (!d || d.present || !d.year) return false;
    const mm = String(d.month || 1).padStart(2, '0');
    if (el.tagName === 'SELECT') {
      const texts = [...el.options].map((o) => norm(o.text));
      const isMonth = part === 'month' || texts.some((t) => /^(jan|feb|mar)/.test(t));
      let i;
      if (isMonth) i = texts.findIndex((t) => t.startsWith(MONTHS[(d.month || 1) - 1]) || t === String(d.month) || t === mm);
      else i = texts.findIndex((t) => t === String(d.year));
      if (i < 0) return false;
      setVal(el, el.options[i].value);
      return true;
    }
    if (el.type === 'month') setVal(el, `${d.year}-${mm}`);
    else if (el.type === 'date') setVal(el, `${d.year}-${mm}-01`);
    else if (part === 'month') setVal(el, mm);
    else if (part === 'year') setVal(el, String(d.year));
    else setVal(el, d.month ? `${mm}/${d.year}` : String(d.year));
    return true;
  }

  const W_ANCHOR = /company|employer|organi[sz]ation|business name/;
  const E_ANCHOR = /school|university|college|institution/;
  const W_TITLE = /\b(job|position|role) ?title\b|^(job )?title\b|^position\b|^role\b|^designation\b|^occupation\b/;
  const NOT_NAME = /phone|address|city|state|zip|country|email|web|url|supervisor|manager|contact/;

  // Make sure the page has a block per resume entry (click its Add button), then return the blocks
  async function ensureBlocks(doc, kind, anchor, want) {
    let blocks = sectionBlocks(doc, kind, anchor);
    for (let i = 0; blocks.length && blocks.length < Math.min(want, 6) && i < 6; i++) {
      const add = addButton(doc, kind);
      if (!add) break;
      clickLikeUser(add);
      await sleep(500);
      doc.__jaHeadsAt = 0;
      markSelects(doc);
      const nb = sectionBlocks(doc, kind, anchor);
      if (nb.length <= blocks.length) break;
      blocks = nb;
    }
    return blocks;
  }

  // Work history grouped under the form's own headings (Paylocity, ADP, UKG, BambooHR and most career pages)
  async function runWorkSections(doc, jobs, overwrite, replaceDesc, notes) {
    const blocks = await ensureBlocks(doc, 'work', W_ANCHOR, jobs.length);
    if (!blocks.length) return null;
    const companyEl = (b) => b.ctrls.find((c) => c.tagName !== 'SELECT' && W_ANCHOR.test(b.q.get(c)) && !NOT_NAME.test(b.q.get(c)));
    const assign = matchJobs(blocks.map((b) => companyEl(b)?.value || ''), jobs);
    let filled = 0, done = 0;
    for (const [i, b] of blocks.entries()) {
      b.ctrls.forEach((c) => c.setAttribute('data-ja-section', 'job'));
      if (assign[i] < 0) continue;
      const j = jobs[assign[i]];
      const fresh = !(companyEl(b)?.value || '').trim(); // a new, empty block: the site's preset country can be replaced
      const roleOf = new Map();
      const put = async (el, v, force) => { if (el && v && await putField(el, v, overwrite || force)) { mark(el, true); filled++; } if (el) roleOf.set(el, 1); };
      await put(companyEl(b), j.company);
      await put(b.ctrls.find((c) => c.tagName !== 'SELECT' && W_TITLE.test(b.q.get(c))), j.title);
      const desc = b.ctrls.find((c) => JB_DESC.test(b.q.get(c)) && !/reason/.test(b.q.get(c)));
      if (desc && j.bullets.length) await put(desc, formatBullets(j.bullets, desc), replaceDesc);
      filled += await fillPlace(b, j.location, overwrite, roleOf, fresh);
      for (const [re, d] of [[/start|from|began|begin|date hired|hire date/, j.start], [/\bend\b|\bto\b|until|finish|left|date of leaving/, j.current ? null : j.end]]) {
        for (const el of b.ctrls.filter((c) => re.test(b.q.get(c)) && c.type !== 'checkbox' && !JB_DESC.test(b.q.get(c)) && !/reason/.test(b.q.get(c)))) {
          if (el.value && !overwrite) continue;
          const tag = b.q.get(el) + ' ' + norm(attrsOf(el));
          const part = /\bmonth\b|\bmm\b/.test(tag) && !/year|yyyy|\byy\b/.test(tag) ? 'month' : /\byear\b|yyyy/.test(tag) && !/month|\bmm\b/.test(tag) ? 'year' : null;
          if (fillDateControl(el, d, part)) { mark(el, true); filled++; }
        }
      }
      const cur = b.ctrls.find((c) => c.type === 'checkbox' && /current|present|still/.test(b.q.get(c)));
      if (cur && !!j.current !== cur.checked) cur.click();
      done++;
    }
    notes.push(`Work history: ${done} of ${jobs.length} job${jobs.length === 1 ? '' : 's'} filled, in your resume's order` + (blocks.length < jobs.length ? ` (the page only has room for ${blocks.length})` : ''));
    return filled;
  }

  // Education grouped under the form's own headings
  async function runEduSections(doc, edus, overwrite, notes) {
    if (!edus.length) return 0;
    const blocks = await ensureBlocks(doc, 'edu', E_ANCHOR, edus.length);
    if (!blocks.length) return 0;
    const schoolEl = (b) => b.ctrls.find((c) => c.tagName !== 'SELECT' && !c.matches(COMBO_SEL) && E_ANCHOR.test(b.q.get(c)) && !NOT_NAME.test(b.q.get(c)));
    const used = new Set();
    let filled = 0, done = 0;
    for (const b of blocks) {
      b.ctrls.forEach((c) => c.setAttribute('data-ja-section', 'edu'));
      const have = schoolEl(b)?.value || '';
      let k = have ? edus.findIndex((e, x) => !used.has(x) && sameCompany(have, e.school)) : edus.findIndex((_, x) => !used.has(x));
      if (k < 0) continue;
      used.add(k);
      const e = edus[k];
      const fresh = !have.trim();
      const roleOf = new Map();
      const put = async (el, v) => { if (el && nonEmpty(v) && await putField(el, v, overwrite)) { mark(el, true); filled++; } };
      await put(schoolEl(b), e.school);
      await put(b.ctrls.find((c) => /area of study|\bmajor\b|field of study|discipline|concentration|\bprogram\b|course of study|specializ/.test(b.q.get(c))), e.field);
      // "Did you graduate?" first: some sites only show the degree box after a Yes
      const finished = !!(e.end && e.end.year && (e.end.year < new Date().getFullYear() || (e.end.year === new Date().getFullYear() && (e.end.month || 12) <= new Date().getMonth() + 1)));
      const gradQ = b.ctrls.find((c) => /graduat/.test(b.q.get(c)) && !/date|year|when/.test(b.q.get(c)));
      if (gradQ) { await put(gradQ, finished ? 'Yes' : 'No'); await sleep(300); }
      const now = sectionBlocks(doc, 'edu', E_ANCHOR).find((x) => x.ctrls.includes(schoolEl(b) || b.ctrls[0])) || b;
      now.ctrls.forEach((c) => c.setAttribute('data-ja-section', 'edu'));
      await put(now.ctrls.find((c) => /\bdegree\b/.test(now.q.get(c)) && !/area|field|major/.test(now.q.get(c))), [e.level, e.degree, 'Other'].filter(Boolean));
      await put(now.ctrls.find((c) => /\bgpa\b|grade point/.test(now.q.get(c))), e.gpa);
      filled += await fillPlace(now, e.location, overwrite, roleOf, fresh);
      for (const el of now.ctrls.filter((c) => /graduat.*(date|year)|completion|\bend\b|\bto\b|year (completed|ended)/.test(now.q.get(c)) && c.type !== 'checkbox')) {
        if (el.value && !overwrite) continue;
        if (fillDateControl(el, e.end, /\byear\b|yyyy/.test(now.q.get(el)) && !/month/.test(now.q.get(el)) ? 'year' : null)) { mark(el, true); filled++; }
      }
      done++;
    }
    if (done) notes.push(`Education: ${done} of ${edus.length} filled`);
    return filled;
  }

  async function runJobBlocks(doc, jobs, overwrite, replaceDesc, notes) {
    if (jobs.length) { const r = await runWorkSections(doc, jobs, overwrite, replaceDesc, notes); if (r !== null) return r; }
    const blocks = jobBlocks(doc);
    if (!blocks.length || !jobs.length) return 0;
    const companyEl = (b) => b.ctrls.find((c) => c.tagName !== 'SELECT' && JB_COMPANY.test(b.q.get(c)));
    const assign = matchJobs(blocks.map((b) => companyEl(b)?.value || ''), jobs);
    let filled = 0, done = 0;
    const put = (el, v, force) => {
      if (!el || !v) return;
      if (el.value && el.value.trim() && !(overwrite || force)) return;
      setVal(el, v); mark(el, true); filled++;
    };
    blocks.forEach((b, i) => {
      if (assign[i] < 0) return;
      const j = jobs[assign[i]];
      b.el.setAttribute('data-ja-section', 'job');
      put(b.title, j.title);
      put(companyEl(b), j.company);
      put(b.ctrls.find((c) => c.tagName !== 'SELECT' && /\blocation\b|\bcity\b/.test(b.q.get(c))), j.location);
      const desc = b.ctrls.find((c) => c.tagName !== 'SELECT' && JB_DESC.test(b.q.get(c)));
      if (desc && j.bullets.length) put(desc, formatBullets(j.bullets, desc), replaceDesc);
      // Dates: start / end, as one box, a month box + year box, or two dropdowns
      for (const [re, d] of [[/start|from|began|begin/, j.start], [/\bend\b|\bto\b|until|finish|left/, j.current ? null : j.end]]) {
        const els = b.ctrls.filter((c) => re.test(b.q.get(c)) && !JB_DESC.test(b.q.get(c)) && (c.type === 'month' || c.type === 'date' || c.tagName === 'SELECT' || /date|month|year|mm|yyyy/.test(b.q.get(c) + ' ' + norm(attrsOf(c)))));
        for (const el of els) {
          if (el.value && !overwrite) continue;
          const tag = b.q.get(el) + ' ' + norm(attrsOf(el));
          const part = /\bmonth\b|\bmm\b/.test(tag) && !/year|yyyy|\byy\b/.test(tag) ? 'month' : /\byear\b|yyyy/.test(tag) && !/month|\bmm\b/.test(tag) ? 'year' : null;
          if (fillDateControl(el, d, part)) { mark(el, true); filled++; }
        }
      }
      const cur = [...b.el.querySelectorAll('input[type=checkbox]')].find((c) => /current|present|still/.test(norm(questionOf(c))));
      if (cur && !!j.current !== cur.checked) cur.click();
      done++;
    });
    if (done) notes.push(`Jobs on this page: ${done} of ${jobs.length} filled` + (replaceDesc ? ', descriptions from this resume' : '') + (blocks.length < jobs.length ? ` (the page has room for ${blocks.length}; add the rest with its Add button, then Autofill again)` : ''));
    return filled;
  }

  // A location box that shows suggestions: choose the first one so the site accepts it
  // Things that appeared on the page after typing (suggestion lists), compared with a snapshot taken before
  const SUG_SEL = '[role="option"],[role="listitem"],.pac-item,li,div,span,a,p';
  const snapshot = (doc) => new Set([...doc.querySelectorAll(SUG_SEL)].filter(visible));
  // Addresses written any way: 227A Manhattan Avenue, Apt 3 = 227a Manhattan Ave # 3
  const ADDR_WORDS = { avenue: 'ave', av: 'ave', street: 'st', str: 'st', road: 'rd', drive: 'dr', boulevard: 'blvd', lane: 'ln', court: 'ct', place: 'pl', terrace: 'ter', parkway: 'pkwy', highway: 'hwy', circle: 'cir', square: 'sq', north: 'n', south: 's', east: 'e', west: 'w', apartment: '', apt: '', unit: '', suite: '', ste: '', no: '' };
  const addrWords = (t) => nrm(String(t || '').replace(/#/g, ' ')).replace(/\b(\d+) ([a-z])\b(?! (st|ave|rd|dr|ln|ct))/g, '$1$2').split(' ').map((w) => (w in ADDR_WORDS ? ADDR_WORDS[w] : w)).filter(Boolean);
  async function pickAddress(el, before, full) {
    const doc = el.ownerDocument;
    await sleep(900);
    const wantW = addrWords(full);
    const num = wantW[0] && /^\d/.test(wantW[0]) ? wantW[0] : null;
    const want = new Set(wantW);
    const find = () => [...doc.querySelectorAll(SUG_SEL)].filter((o) => visible(o) && !before.has(o) && !o.closest('#ja-autofill-host') && o !== el && !o.contains(el))
      .filter((o) => { const t = optText(o); return t.length > 4 && t.length < 140 && /\d/.test(t); })
      .filter((o, i, arr) => !arr.some((x) => x !== o && o.contains(x) && optText(x) === optText(o))); // the innermost box with the text
    let cands = find();
    if (!cands.length) {
      // The list closed when typing finished: bring it back
      el.focus?.();
      const W = win(el);
      el.dispatchEvent(new W.Event('input', { bubbles: true }));
      el.dispatchEvent(new W.KeyboardEvent('keyup', { key: 'End', bubbles: true }));
      await sleep(800);
      cands = find();
    }
    if (!cands.length) return false;
    let best = null, score = 0;
    for (const o of cands) {
      const words = addrWords(optText(o));
      if (num && !words.includes(num)) continue; // a different house number is never picked
      const hit = words.filter((w) => want.has(w)).length / Math.max(want.size, 1);
      // Extra words you didn't give (an apartment, another town) make it a worse match
      const sc = hit - 0.04 * words.filter((w) => !want.has(w) && !/^(usa|us|united|states|america)$/.test(w)).length;
      if (sc > score) { score = sc; best = o; }
    }
    if (!best || score < 0.5) { key(el, 'Escape', 27); return false; }
    best.scrollIntoView?.({ block: 'nearest' });
    clickLikeUser(best);
    await sleep(700);
    return true;
  }

  async function pickSuggestion(el) {
    const doc = el.ownerDocument;
    if (!(el.getAttribute('aria-autocomplete') || el.getAttribute('role') === 'combobox' || el.getAttribute('list') || /autocomplete|location|places/i.test(el.className + ' ' + (el.parentElement?.className || '')))) return false;
    await sleep(900);
    const near = el.closest('form,div[class*="location"],li,section') || doc;
    const sug = [...near.querySelectorAll('[role="option"],.pac-item,.dropdown-results > *,[class*="suggestion"] li,[class*="suggestion"] > div,[class*="result"] li')]
      .filter((o) => visible(o) && optText(o).length > 1);
    if (!sug.length) return false;
    clickLikeUser(sug[0]);
    await sleep(300);
    return true;
  }

  const pressed = (b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true' || /selected|active|checked/.test(String(b.className)) && !/unselected|inactive/.test(String(b.className));
  // Groups of Yes / No buttons and the question above them
  function yesNoGroups(doc) {
    const seen = new Set(), out = [];
    for (const b of doc.querySelectorAll('button,[role="button"]')) {
      if (!visible(b) || b.closest('#ja-autofill-host') || !/^(yes|no)$/i.test(ownText(b))) continue;
      const box = b.parentElement;
      if (!box || seen.has(box)) continue;
      const btns = [...box.querySelectorAll('button,[role="button"]')].filter((x) => visible(x) && /^(yes|no)$/i.test(ownText(x)));
      if (btns.length !== 2) continue;
      seen.add(box);
      let n = box.parentElement, q = '';
      for (let i = 0; i < 4 && n; i++, n = n.parentElement) {
        const t = ownText(n).replace(/\bYes\b\s*\bNo\b\s*$/i, '').trim();
        if (t.length >= 4) { q = t.slice(0, 300); break; }
      }
      if (q) out.push({ box, btns, q });
    }
    return out;
  }

  const COMBO_SEL = 'input[role="combobox"],button[aria-haspopup="listbox"],div[role="combobox"],span[role="combobox"],input[aria-autocomplete="list"][data-ja-select],input[aria-autocomplete="both"][data-ja-select]';
  // A box you type in to search a list (it shows the picked value next to the typing area)
  function isSearchSelect(el) {
    if (el.tagName !== 'INPUT' || el.getAttribute('role') === 'combobox') return false;
    const ac = el.getAttribute('aria-autocomplete');
    if (ac !== 'list' && ac !== 'both') return false;
    let n = el.parentElement;
    for (let i = 0; i < 5 && n; i++, n = n.parentElement) {
      if (/select|dropdown|picker|combo/i.test(String(n.className)) || n.querySelector('[class*="single-value"],[class*="singleValue"],[class*="placeholder"]')) { el.setAttribute('data-ja-select', '1'); return true; }
    }
    return false;
  }
  const markSelects = (doc) => doc.querySelectorAll('input[aria-autocomplete]').forEach(isSearchSelect);

  // Tag boxes: type a skill and press Enter
  const TAGBOX_SEL = '.react-tagsinput,[class*="tagsinput"],[class*="tags-input"],[class*="tag-input"],[class*="TagInput"],[class*="chips"]';
  const tagBox = (el) => el.tagName === 'INPUT' && (el.parentElement?.closest(TAGBOX_SEL) || /press enter|add (a )?(skill|tag)/i.test(el.placeholder || ''))
    ? (el.parentElement?.closest(TAGBOX_SEL) || el.parentElement) : null;
  const tagCount = (box) => [...box.querySelectorAll('span,div,li,a')].filter((t) => {
    const c = String(t.className).replace(/tags-?input/gi, '');
    return /tag|chip|token|pill/i.test(c) && !/input|remove|delete|close|container|wrapper|list/i.test(c) && ownText(t).replace(/[x×]$/i, '').trim();
  }).length;
  async function fillTags(el, values) {
    let n = 0;
    for (const v of values.slice(0, 25)) {
      el.focus();
      setVal(el, v);
      const W = win(el);
      el.dispatchEvent(new W.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      el.dispatchEvent(new W.KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      await sleep(40);
      n++;
    }
    return n;
  }

  // ---------- Generic run ----------
  async function runGeneric(doc, P, custom, overwrite) {
    let filled = 0;
    const skip = (el) => el.closest('[data-ja-section]') || (GATE && !GATE.has(el));

    markSelects(doc);
    const textSel = 'input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=url],input[type=number],textarea,select';
    for (const el of [...doc.querySelectorAll(textSel)]) {
      if (!visible(el) || el.disabled || el.readOnly || skip(el) || el.getAttribute('role') === 'combobox' || el.hasAttribute('data-ja-select')) continue;
      if (el.getAttribute('data-automation-id') === 'searchBox') continue;
      if (tagBox(el)) {
        const box = tagBox(el);
        if (tagCount(box) && !overwrite) continue;
        if (!/skill|technolog|tool|competenc|expertise/i.test(cleanQ(questionOf(el)) + ' ' + el.placeholder)) continue;
        if (P.skills && P.skills.length && await fillTags(el, P.skills)) { filled++; mark(box, true); }
        continue;
      }
      const q = questionOf(el);
      const ans = answerFor(q, attrsOf(el), P, custom);
      if (!ans || !nonEmpty(ans.value)) continue;
      if (EEO_KEYS.has(ans.key) && el.tagName !== 'SELECT' && ans.key !== 'pronouns') continue; // never typed into a free-text box
      const before = ans.key === 'street' && el.tagName === 'INPUT' ? snapshot(doc) : null;
      const st = el.tagName === 'SELECT' ? fillSelect(el, ans.value, overwrite) : fillText(el, first(ans.value), overwrite);
      if (st === 'filled') {
        filled++; mark(el, true);
        if (['location', 'city'].includes(ans.key) && el.tagName === 'INPUT') await pickSuggestion(el);
        // Street boxes that search addresses: choose the matching suggestion so the site fills city, state and zip itself
        if (before) await pickAddress(el, before, [P.street, P.street2, P.city, P.state, P.zip].filter(Boolean).join(' '));
      }
    }

    // Yes/No answered with buttons instead of radio buttons (Ashby and others)
    for (const g of yesNoGroups(doc)) {
      if (skip(g.btns[0]) || (g.btns.some(pressed) && !overwrite)) continue;
      const ans = answerFor(g.q, '', P, custom);
      if (!ans || !nonEmpty(ans.value)) continue;
      const i = pickIndex(g.btns.map((b) => ownText(b)), ans.value);
      if (i < 0) continue;
      if (!pressed(g.btns[i])) clickLikeUser(g.btns[i]);
      filled++;
      mark(g.box, true);
    }

    const groups = new Map();
    [...doc.querySelectorAll('input[type=radio]')].filter((r) => !r.disabled && !skip(r)).forEach((r) => {
      const k = r.name || r.closest('[role="radiogroup"],fieldset')?.id || Math.random();
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    });
    for (const radios of groups.values()) {
      if (radios.some((r) => r.checked) && !overwrite) continue;
      const q = groupQuestion(radios);
      const ans = answerFor(q, '', P, custom);
      if (!ans || !nonEmpty(ans.value)) continue;
      const i = pickIndex(radios.map(optionLabel), ans.value);
      if (i < 0) continue;
      const r = radios[i];
      (r.closest('label') || r).click();
      if (!r.checked) { r.checked = true; r.dispatchEvent(new (win(r).Event)('change', { bubbles: true })); }
      filled++;
      mark(r.closest('fieldset,[role="radiogroup"]') || r.parentElement, true);
    }

    for (const el of [...doc.querySelectorAll(COMBO_SEL)]) {
      if (!visible(el) || el.disabled || el.getAttribute('aria-disabled') === 'true' || skip(el)) continue;
      if (comboHasValue(el) && !overwrite) continue;
      const q = questionOf(el);
      const ans = answerFor(q, attrsOf(el), P, custom);
      if (!ans || !nonEmpty(ans.value)) continue;
      if ((await fillCombo(el, ans.value)) === 'filled') { filled++; mark(el, true); }
    }
    return filled;
  }

  // "Fill again" on one section: only that section's fields are touched (empty ones filled, wrong ones corrected)
  let GATE = null;
  function gateFor(doc, only) {
    const set = new Set();
    for (const c of checklist(doc)) {
      if (c.group !== only) continue;
      const el = doc.querySelector(`[data-ja-id="${CSS.escape(c.fid)}"]`);
      if (!el) continue;
      set.add(el);
      if (el.type === 'radio') doc.querySelectorAll('input[type=radio]').forEach((r) => { if (r.name && r.name === el.name) set.add(r); });
    }
    return set;
  }

  async function run(opts) {
    if (opts && opts.only) {
      const doc = document;
      const only = opts.only;
      const o = { ...opts, overwrite: true, only: null };
      const P = buildProfile(o.profile, o.resume?.parsed, o.source);
      const out = { frame: location.hostname, filled: 0, notes: [] };
      markSelects(doc);
      try {
        if (globalThis.JAWorkday && globalThis.JAWorkday.applies(doc) && ['Work History', 'Education', 'Skills'].includes(only)) {
          const wd = await globalThis.JAWorkday.run(doc, o.resume?.parsed || {}, P, { overwrite: true, replaceDesc: o.replaceDesc });
          out.filled += wd.filled;
        } else if (only === 'Work History') out.filled += await runJobBlocks(doc, o.resume?.parsed?.experience || [], true, o.replaceDesc !== false, out.notes);
        else if (only === 'Education') out.filled += await runEduSections(doc, o.resume?.parsed?.education || [], true, out.notes);
        else {
          GATE = gateFor(doc, only);
          if (GATE.size) out.filled += await runGeneric(doc, P, o.custom || [], true);
          if (only === 'Personal Info') {
            const att = attachResume(doc, o.resume, false);
            if (att && att.status === 'filled') { out.filled++; mark(visible(att.el) ? att.el : att.el.parentElement, true); }
          }
        }
      } finally { GATE = null; }
      out.required = requiredStats(doc, true);
      out.checklist = checklist(doc);
      return out;
    }
    return runAll(opts);
  }

  async function runAll({ resume, profile, custom, overwrite, replaceDesc = true, source = '' }) {
    const doc = document;
    const P = buildProfile(profile, resume?.parsed, source);
    const out = { frame: location.hostname, filled: 0, notes: [] };

    if (globalThis.JAWorkday && globalThis.JAWorkday.applies(doc)) {
      const wd = await globalThis.JAWorkday.run(doc, resume?.parsed || {}, P, { overwrite, replaceDesc });
      out.filled += wd.filled;
      out.notes.push(...wd.notes);
    }

    markSelects(doc);
    // The site's own "fill out the application with my resume" option would overwrite Lionfill's work: turn it off
    for (const cb of doc.querySelectorAll('input[type=checkbox]')) {
      if (cb.checked && visible(cb) && /fill (out )?(the |this |my )?application (with|using|from) (my |the )?(attached )?resume|use (my )?(attached )?resume to (fill|complete)|auto ?(fill|populate).{0,30}resume/i.test(cleanQ(questionOf(cb)))) {
        (cb.closest('label') || cb).click();
        if (cb.checked) { cb.checked = false; cb.dispatchEvent(new (win(cb).Event)('change', { bubbles: true })); }
        out.notes.push("Turned off the site's own resume reader, so Lionfill fills in your resume's order");
      }
    }
    out.filled += await runJobBlocks(doc, resume?.parsed?.experience || [], overwrite, replaceDesc, out.notes);
    out.filled += await runEduSections(doc, resume?.parsed?.education || [], overwrite, out.notes);
    out.filled += await runGeneric(doc, P, custom || [], overwrite);
    // Some answers make new fields appear (pick a Country and the address fields show up): fill those too
    for (let pass = 0; pass < 2; pass++) {
      await sleep(900);
      markSelects(doc);
      const more = await runGeneric(doc, P, custom || [], false);
      if (!more) break;
      out.filled += more;
    }

    const att = attachResume(doc, resume, overwrite);
    if (att) {
      if (att.status === 'filled') { out.filled++; out.notes.push('Resume attached: ' + resume.name); }
      if (att.status === 'error') out.notes.push("Couldn't attach the resume here, drop it in manually");
      mark(visible(att.el) ? att.el : att.el.parentElement, att.status !== 'error');
    }

    out.required = requiredStats(doc, true);
    out.checklist = checklist(doc);
    return out;
  }

  globalThis.JAFill = { __load: globalThis.__jaLoad || 'static',
    run, check: () => ({ required: requiredStats(document, false), checklist: checklist(document) }), fixField, nextPage, siteButtons,
    buildProfile, answerFor, pickIndex, questionOf, ownText, setVal, fillCombo, comboHasValue, clickLikeUser,
    key, mark, sleep, visible, isRequired, requiredStats, attrsOf, optText, checklist, learn, formatBullets, matchJobs, sameCompany,
  };
})();
