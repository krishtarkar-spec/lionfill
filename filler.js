// Generic form filler, runs in every frame. Workday's repeating sections are in workday.js.
(() => {
  if (globalThis.JAFill && globalThis.JAFill.__load === (globalThis.__jaLoad || 'static')) return;
  const { norm } = globalThis.JobUtil;

  // [key, question must match, question must NOT match] — first match wins
  const RULES = [
    // Work authorization and sponsorship first: their questions often mention a "location", "state" or "country"
    // "Authorized to work … without the need for sponsorship?" asks both at once: Yes only when authorized and no sponsorship needed
    ['authNoSponsor', /(authori[sz]ed|eligible|able) to (lawfully |legally )?work.{0,80}without (the )?(need|requir|requiring)|without (the )?(need for |requiring )?(visa )?sponsorship.{0,60}(authori[sz]ed|eligible) to work/],
    ['needsSponsorship', /sponsor|require (the )?support of .{1,40} to maintain (that |your )?authori[sz]ation|petition .{0,60}(status|visa)|employment.based (visa|status)/],
    ['authBasis', /work authori[sz]ation (status|type)|(current )?(visa|immigration) (status|type)|type of (work )?authori[sz]ation|basis of (your )?(work )?authori[sz]ation|source of (your )?right to work/],
    ['workAuthorized', /authori[sz]ed to (lawfully |legally )?work|lawfully work|eligib(le|ility) to work|right to work|work authori[sz]ation|legally (able|permitted|eligible|allowed) to work|legal (work )?authori[sz]ation/],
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
    ['location', /\blocation\b|where are you (currently )?(located|based)|current (city|location)|city and state|where do you (currently )?live/, /preferred|relocat|work location|office|job|school|authori|sponsor|visa|commut|selected|stated|role|position|applying/],
    ['street2', /address line 2|\baddress 2\b|\bapt\b|apartment|suite|\bunit\b/, /e ?mail/],
    ['street', /address line 1|street|^address$|\baddress 1\b|mailing address|home address/, /e ?mail|line 2|address 2|\bip\b|\bcity\b|\btown\b|\bstate\b|province|\bzip\b|postal|country|county|\bcep\b/],
    ['city', /\bcity\b|\btown\b/, /preferred|relocat/],
    ['state', /\bstate\b|province|\bregion\b/, /united states|statement|stated|please state|state (the|their|your|his|her|why|whether|if|any|its|what|how)\b|out of (the )?state|move|relocat/],
    ['zip', /\bzip\b|postal/],
    ['county', /\bcounty\b/],
    ['country', /\bcountry\b/, /code|citizen|phone|authori[sz]|eligib|legally|permitted|sponsor|right to work|work in/],
    ['beenHere', /(applied|worked|been employed|interviewed)( for a job| for a position)? (with|for|at|by) (us|this company|our company|the company)( before| previously)?|ever (applied|worked) (here|with us|for us)|(have|had|were) you (ever |previously |formerly )?(been )?(employed|worked|consulted|contracted)( [a-z ]{0,30})? (by|for|at) (?!a |an |any |the following)|(previously|ever|formerly) (been )?(employed|worked) (by|for|at) (?!a |an |any )|former employee/, /currently employed\??$|if (yes|so)/],
    ['over18', /18 years|at least 18|over 18|of legal age|over the age of 18|age of 18|18 or older/],
    ['relocate', /relocat/],
    ['salary', /salary|compensation|pay expectation|desired pay|expected pay|expected ctc|\bctc\b|cost to company/, /current|present|last|previous|existing/],
    ['startDate', /start date|available to start|earliest (start|availability)|notice period|when can you start|how soon|availability to (start|begin|join)|available to (begin|join)|when (are you|would you be|could you be) (available|able) to (start|begin|join)|^date available$|^availability date$|^available (from|date)$/, /month|year|employ|school|education|graduat/],
    ['hearAbout', /how (did )?your? (first )?(hear|heard|find|found|learn|learned)|where (did )?you (first )?(hear|heard|find|found|learn|learned|see|saw)|how did you come across|how you came across/],
    // "Current company" only when a job on the resume says Present; "current or most recent" takes the latest job
    ['recentCompany', /current or (previous|most recent|last|past) (company|employer)|(most recent|latest|last|previous) (company|employer)|current or previous employer/, /former|ever (worked|been employed)/],
    ['recentTitle', /current or (previous|most recent|last|past) (job )?title|(most recent|latest|last|previous) (job )?title/],
    ['currentCompany', /current (company|employer)|^company( name)?$|^employer$/, /former|ever (worked|been employed)/],
    ['currentTitle', /current (job )?title|current (role|position)|^(job )?title$/],
    ['gpa', /\bgpa\b|grade point|overall result/],
    ['school', /\bschool\b|university|college|institution/, /high school|years? out of|since (you )?(left|graduat)/],
    ['degree', /\bdegree\b|highest (level of )?education|education (level|completed)|level of education/, /discipline|major|field/],
    ['major', /\bmajor\b|discipline|field of study|area of study|concentration/],
    ['gradYear', /graduat(ion|e|ed).*(year|date)|year of graduation|expected graduation/],
    ['pronouns', /pronoun/],
    ['hispanic', /hispanic|latino|latinx/],
    ['gender', /\bgender\b|\bsex\b/, /transgender|orientation/],
    ['race', /\brace\b|ethnic/],
    ['veteran', /veteran|military|armed forces/, /spouse|partner/],
    ['disability', /disabilit/],
    ['essential', /essential (job )?functions|(essential|core) (duties|functions) of (the|this) (job|role|position)/],
    // Today's date, for the signature "Date" box and "Today's date" questions (only ever into an empty box)
    ['today', /^date$|^today'?s date\b|^date (of application|signed|of signature)\b|^signature date$|^current date$|^date signed$/, /birth|start|end|graduat|available|expir|issue/],
  ];

  const ALIASES = {
    'united states': ['united states of america', 'usa', 'us', 'u s', 'u s a', 'united states us', 'america'],
    'new jersey': ['nj'], 'new york': ['ny'],
    "master's degree": ['masters degree', "master's", 'masters', 'master', 'ms', 'm s', 'msc', 'master of science'],
    male: ['man', 'men', 'cisgender man', 'male man'], female: ['woman', 'women', 'cisgender woman'],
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
  // Site menus are never questions: Workday's gear (Settings) button, account menus, top bars
  const isChrome = (el) => /settingsSelectorButton|utilityMenuButton|accountSettingsButton|languagePicker/i.test((el.id || '') + ' ' + (el.getAttribute('data-automation-id') || '')) || !!el.closest('header,nav,[role="banner"],[role="navigation"],[data-automation-id="utilityMenu"]');
  const isHelper = (el) => isChrome(el) || (el.getAttribute('aria-hidden') === 'true' && el.tabIndex < 0) || /requiredInput|dummy-input|dropdown-list-autofill/i.test(String(el.className)) || (el.tagName === 'INPUT' && !!el.parentElement?.closest('div[role="combobox"],span[role="combobox"]'));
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

  const optText = (o) => { const t = (o.innerText || o.textContent || '').replace(/\s+/g, ' ').trim(); if (t) return t; const h = o.getRootNode && o.getRootNode().host; return h ? (h.innerText || h.textContent || h.getAttribute('label') || '').replace(/\s+/g, ' ').trim() : ''; };

  // ---------- Fields inside open shadow roots (web-component forms such as SmartRecruiters) ----------
  const QSA = Document.prototype.querySelectorAll, QS = Document.prototype.querySelector, EQSA = Element.prototype.querySelectorAll, FQSA = DocumentFragment.prototype.querySelectorAll;
  const FIELD_SEL = 'input:not([type=hidden]),select,textarea,[role="combobox"],[role="radio"],[role="checkbox"]';
  let rootCache = { at: 0, doc: null, roots: [] };
  function shadowRoots(doc) {
    if (rootCache.doc === doc && Date.now() - rootCache.at < 800) return rootCache.roots;
    const roots = [];
    const walk = (root) => { for (const e of (root === doc ? QSA.call(doc, '*') : FQSA.call(root, '*'))) if (e.shadowRoot) { roots.push(e.shadowRoot); walk(e.shadowRoot); } };
    try { walk(doc); } catch {}
    rootCache = { at: Date.now(), doc, roots };
    return roots;
  }
  // When a page keeps its form fields in shadow roots, the page's own searches are widened to look inside them too
  function deepen(doc) {
    if (doc.__jaDeep) return;
    const roots = shadowRoots(doc);
    if (roots.reduce((n, r) => n + FQSA.call(r, FIELD_SEL).length, 0) < 3) return;
    doc.__jaDeep = true;
    doc.querySelectorAll = function (sel) {
      const out = [...QSA.call(this, sel)];
      for (const r of shadowRoots(this)) try { out.push(...FQSA.call(r, sel)); } catch {}
      return out;
    };
    doc.querySelector = function (sel) { return QS.call(this, sel) || this.querySelectorAll(sel)[0] || null; };
  }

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
      const rt = el.getRootNode && el.getRootNode();
      if (rt && rt !== doc && rt.querySelector) try { const l = rt.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) parts.push(ownText(l)); } catch {}
    }
    { const h = el.getRootNode && el.getRootNode().host; if (h) parts.push(h.getAttribute('label') || h.getAttribute('aria-label') || ''); }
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
    // Workday's "Select One" buttons and similar carry no question of their own: the question is the group's title
    if (/^(select one|select|choose( one)?|please select|required|select one required|select an option)$/.test(norm(cleanQ(q)))) q = '';
    const tooShort = (t) => t.length < 2 && !/[\u3040-\u9fff\uac00-\ud7af]/.test(t);
    if (tooShort(q)) {
      const lg = el.closest('fieldset')?.querySelector('legend');
      if (lg) q = ownText(lg);
    }
    if (tooShort(q)) {
      const ff = el.closest('[data-automation-id^="formField-"]');
      const lab = ff && [...ff.querySelectorAll('label,legend,[data-automation-id="richText"]')].find((l) => !l.contains(el) && ownText(l).length > 2);
      if (lab) q = ownText(lab);
    }
    if (tooShort(q)) {
      // A label sitting just before the field in the same box (sites that don't link labels to fields)
      let n = el.parentElement;
      for (let i = 0; i < 7 && n && tooShort(q); i++, n = n.parentElement) {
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
    if (tooShort(q)) {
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

  const isRequired = (el, q) => { const t = q || questionOf(el); const h = el.getRootNode && el.getRootNode().host; return !!(el.required || el.getAttribute('aria-required') === 'true' || (h && (h.hasAttribute('required') || h.getAttribute('aria-required') === 'true')) || /\*|✱|\(\s*required\s*\)/i.test(t)) && !/\(\s*optional\s*\)/i.test(t); };

  // One way of writing a phone number everywhere: (551) 208-8069 for US numbers, otherwise as given
  function tidyPhone(ph) {
    const raw = String(ph || '').trim();
    const d = raw.replace(/\D/g, '');
    if (d.length === 10 && !/^\+(?!1)/.test(raw)) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
    if (d.length === 11 && d[0] === '1' && !/^\+(?!1)/.test(raw)) return `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
    return raw.replace(/\)\s*-\s*/, ') ');
  }

  // ---------- Dates written the way the box asks (MM/DD/YYYY, DD/MM/YYYY, YYYY-MM-DD, MM/DD/YY) ----------
  function dateFormatOf(el, q) {
    if (el && el.type === 'date') return 'YYYY-MM-DD';
    const t = String((q || '') + ' ' + (el?.placeholder || '') + ' ' + (el?.getAttribute?.('aria-label') || '')).toUpperCase();
    const m = t.match(/(MM|DD|YYYY|YY)([\/.\-])(MM|DD)\2(YYYY|YY)|YYYY([\/.\-])MM\5DD/);
    return m ? m[0] : 'MM/DD/YYYY';
  }
  function writeDate(d, fmt) {
    const p2 = (n) => String(n).padStart(2, '0');
    return fmt.replace('YYYY', d.getFullYear()).replace('YY', String(d.getFullYear()).slice(2)).replace('MM', p2(d.getMonth() + 1)).replace('DD', p2(d.getDate()));
  }
  // "Two weeks", "Immediately", "1 month", "30 days" or a written date -> the date that means
  function startDateFrom(text) {
    const t = norm(text);
    if (!t) return null;
    const now = new Date();
    if (/immediate|asap|right away|now/.test(t)) return now;
    const words = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10 };
    const m = t.match(/(\d+|one|a|an|two|three|four|five|six|eight|ten) (day|week|month)s?/);
    if (m) { const n = Number(m[1]) || words[m[1]] || 1; const d = new Date(now); if (m[2] === 'day') d.setDate(d.getDate() + n); else if (m[2] === 'week') d.setDate(d.getDate() + 7 * n); else d.setMonth(d.getMonth() + n); return d; }
    const d = new Date(text);
    return isNaN(d) ? null : d;
  }

  // ---------- Profile = saved details + what the resume says ----------
  function buildProfile(saved = {}, parsed = {}, source = '') {
    const c = parsed.contact || {};
    const job = (parsed.experience || [])[0] || {};
    const edus = parsed.education || [];
    const edu = edus[0] || {};
    const isNow = (j) => !!(j && (j.current || j.end?.present));
    const nowJob = (parsed.experience || []).find(isNow) || {};
    const lvl = (e) => norm([e.level, e.degree].filter(Boolean).join(' '));
    const ug = edus.find((e) => /bachelor|undergrad|\bb ?(a|s|sc|ba|com|tech|e)\b|bba/.test(lvl(e))) || {};
    const grad = edus.find((e) => /master|mba|doctor|ph ?d|\bm ?(s|a|sc|tech|eng)\b/.test(lvl(e))) || {};
    const fromResume = {
      firstName: c.firstName, lastName: c.lastName, email: c.email, phone: c.phone,
      linkedin: c.linkedin, github: c.github, location: c.location,
      city: (c.location || '').split(',')[0]?.trim(), state: (c.location || '').split(',')[1]?.trim(),
      currentCompany: nowJob.company, currentTitle: nowJob.title,
      recentCompany: job.company, recentTitle: job.title,
      school: edu.school, degree: [edu.level, edu.degree].filter(Boolean), major: edu.field, gpa: edu.gpa,
      gpaUndergrad: ug.gpa, gpaGrad: grad.gpa,
      gradYear: edu.end?.year ? String(edu.end.year) : '',
      gradMonth: edu.end?.month ? String(edu.end.month) : '',
      ugSchool: ug.school, ugMajor: ug.field, ugYear: ug.end?.year ? String(ug.end.year) : '', ugMonth: ug.end?.month ? String(ug.end.month) : '',
      gradSchool: grad.school, gradMajor: grad.field,
    };
    const P = { ...fromResume };
    for (const [k, v] of Object.entries(saved)) if (v) P[k] = v;
    P.fullName = [P.firstName, P.lastName].filter(Boolean).join(' ');
    P.phone = tidyPhone(P.phone);
    P.preferredName = P.preferredName || P.firstName;
    P.beenHere = P.beenHere || 'No';
    P.essential = 'Yes';
    P.today = 'today'; // written as the date itself, in the box's format
    P.languages = Array.isArray(saved.languages) ? saved.languages : [];
    P.authNoSponsor = /^yes/i.test(P.workAuthorized || '') && /^no/i.test(P.needsSponsorship || '') ? 'Yes' : /^yes/i.test(P.needsSponsorship || '') || /^no/i.test(P.workAuthorized || '') ? 'No' : '';
    P.lastSchoolYear = Math.max(0, ...edus.map((e) => e.end?.year || 0)) || null;
    P.skills = (parsed.skills || []).filter(Boolean);
    if (!P.location) P.location = [P.city, P.state].filter(Boolean).join(', ');
    // Ways a search-as-you-type Location box may list your city ("Jersey City, New Jersey, United States")
    const stName = US[String(P.state || '').toUpperCase()] || P.state || '';
    const ctry = P.country || (US[String(P.state || '').toUpperCase()] ? 'United States' : '');
    P.locationChoices = [...new Set([[P.city, stName, ctry], [P.city, stName], [P.city, P.state], [P.city, stName, 'USA'], [P.city, stName, 'US']].map((a) => a.filter(Boolean).join(', ')).filter((x) => x && x.includes(',')))];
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
  // ---------- Where you live: metro areas, countries and time zones ----------
  const METROS = [
    { re: /\bnyc\b|new york( city| metro| area|,? ny| hq| office)?|tri.?state|manhattan/, cities: ['new york', 'manhattan', 'brooklyn', 'queens', 'bronx', 'staten island', 'jersey city', 'hoboken', 'newark', 'weehawken', 'union city', 'bayonne', 'west new york', 'secaucus', 'north bergen', 'harrison', 'kearny', 'fort lee', 'edgewater', 'yonkers', 'long island city', 'astoria', 'white plains', 'new rochelle', 'stamford', 'elizabeth', 'east orange', 'montclair', 'hackensack', 'paramus'], states: ['NY', 'NJ', 'CT'] },
    { re: /bay area|san francisco|\bsf\b|silicon valley|san jose|palo alto|oakland/, cities: ['san francisco', 'oakland', 'berkeley', 'san jose', 'palo alto', 'mountain view', 'sunnyvale', 'menlo park', 'redwood city', 'fremont', 'santa clara', 'cupertino', 'san mateo', 'emeryville', 'south san francisco', 'daly city', 'hayward', 'milpitas', 'walnut creek', 'burlingame', 'san bruno', 'alameda'], states: ['CA'] },
    { re: /los angeles|\bla\b(?! ?(\/|area code))|santa monica|culver city/, cities: ['los angeles', 'santa monica', 'culver city', 'pasadena', 'burbank', 'long beach', 'glendale', 'west hollywood', 'beverly hills', 'el segundo', 'torrance', 'inglewood', 'venice', 'marina del rey', 'playa vista'], states: ['CA'] },
    { re: /seattle|bellevue|redmond/, cities: ['seattle', 'bellevue', 'redmond', 'kirkland', 'tacoma', 'bothell', 'renton', 'everett', 'issaquah'], states: ['WA'] },
    { re: /boston|cambridge,? ma/, cities: ['boston', 'cambridge', 'somerville', 'quincy', 'newton', 'brookline', 'waltham', 'medford', 'malden', 'woburn', 'burlington'], states: ['MA'] },
    { re: /chicago/, cities: ['chicago', 'evanston', 'oak park', 'schaumburg', 'naperville', 'skokie', 'oak brook', 'des plaines'], states: ['IL'] },
    { re: /austin/, cities: ['austin', 'round rock', 'cedar park', 'pflugerville', 'georgetown'], states: ['TX'] },
    { re: /dallas|fort worth|\bdfw\b/, cities: ['dallas', 'fort worth', 'plano', 'irving', 'arlington', 'frisco', 'richardson', 'addison', 'garland'], states: ['TX'] },
    { re: /houston/, cities: ['houston', 'sugar land', 'the woodlands', 'katy', 'pearland', 'pasadena'], states: ['TX'] },
    { re: /washington,? d\.?c\.?|\bdc\b|dmv area/, cities: ['washington', 'arlington', 'alexandria', 'bethesda', 'silver spring', 'rockville', 'mclean', 'reston', 'tysons', 'fairfax', 'herndon'], states: ['DC', 'VA', 'MD'] },
    { re: /atlanta/, cities: ['atlanta', 'alpharetta', 'marietta', 'sandy springs', 'decatur'], states: ['GA'] },
    { re: /denver|boulder/, cities: ['denver', 'boulder', 'aurora', 'lakewood', 'englewood', 'broomfield'], states: ['CO'] },
    { re: /philadelphia|philly/, cities: ['philadelphia', 'camden', 'cherry hill', 'king of prussia', 'conshohocken', 'wilmington'], states: ['PA', 'NJ', 'DE'] },
    { re: /miami/, cities: ['miami', 'miami beach', 'fort lauderdale', 'coral gables', 'doral', 'hialeah'], states: ['FL'] },
    { re: /phoenix|scottsdale|tempe/, cities: ['phoenix', 'scottsdale', 'tempe', 'mesa', 'chandler', 'gilbert'], states: ['AZ'] },
    { re: /san diego/, cities: ['san diego', 'la jolla', 'carlsbad', 'chula vista'], states: ['CA'] },
    { re: /salt lake|lehi|utah county/, cities: ['salt lake city', 'lehi', 'draper', 'provo', 'sandy', 'south jordan'], states: ['UT'] },
    { re: /minneapolis|twin cities|st\.? paul/, cities: ['minneapolis', 'st paul', 'saint paul', 'bloomington', 'eden prairie'], states: ['MN'] },
    { re: /portland/, cities: ['portland', 'beaverton', 'hillsboro', 'lake oswego'], states: ['OR'] },
    { re: /nashville/, cities: ['nashville', 'franklin', 'brentwood'], states: ['TN'] },
    { re: /charlotte/, cities: ['charlotte'], states: ['NC'] },
    { re: /raleigh|durham|research triangle/, cities: ['raleigh', 'durham', 'chapel hill', 'cary', 'morrisville'], states: ['NC'] },
  ];
  const TZ = { eastern: 'CT DE DC FL GA ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV IN KY', central: 'AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI', mountain: 'AZ CO ID MT NM UT WY', pacific: 'CA NV OR WA' };
  const myState = (P) => { const st = String(P.state || '').trim(); if (/^[a-z]{2}$/i.test(st)) return st.toUpperCase(); const hit = Object.entries(US).find(([, n]) => nrm(n) === nrm(st)); return hit ? hit[0] : ''; };
  // Questions about where you live or could commute from ("Are you based in the NYC metro area?", "Are you located in the US?")
  const WHERE_Q = /\b(based|located|live|living|reside|residing|situated) (in|within|near|around|out of)\b|commut(e|ing) (to|into|and work|in to)|commute .{0,40}\b(office|hq|headquarters)\b|within (commuting|commutable) distance|time ?zones?\b|where (this|the) (role|position|job) is (based|located)/;
  function whereAnswer(nq, P, doc) {
    if (!YN_Q.test(nq) && !/^(this|the|our|we|[a-z]+ is seeking|[a-z]+ requires)/.test(nq) && !/\?/.test(nq + '?')) return null;
    const city = nrm(P.city || ''), st = myState(P);
    // Time zones
    const zones = Object.keys(TZ).filter((z) => new RegExp('\\b' + z + '\\b').test(nq));
    if (/time ?zones?/.test(nq) && zones.length && st) return zones.some((z) => TZ[z].split(' ').includes(st)) ? 'Yes' : 'No';
    // A named metro area
    const m = METROS.find((x) => x.re.test(nq));
    if (m && city) {
      if (m.cities.includes(city)) return 'Yes';
      if (st && !m.states.includes(st)) return 'No';
      return null;
    }
    // A named US state
    for (const [code, name] of Object.entries(US)) if (new RegExp('\\b(in|within|to) ' + nrm(name) + '\\b').test(nq) && st) return st === code ? 'Yes' : 'No';
    // A named country ("Are you currently located in the US?", "Are you located in the UK?")
    const mine = sameAs(P.country || 'United States');
    for (const g of COUNTRIES) {
      const words = g.map(nrm).filter((w) => w.length > 1);
      if (words.some((w) => new RegExp('\\b(in|within|the) (the )?' + w + '\\b').test(nq))) return words.some((w) => mine.has(w)) ? 'Yes' : 'No';
    }
    // "the city where this role is based": the job's own location
    if (/where (this|the) (role|position|job) is (based|located)/.test(nq) && doc && city) {
      const loc = nrm([...doc.querySelectorAll('[class*="location" i],[data-qa*="location" i],.posting-categories,[class*="job__location"]')].slice(0, 4).map((e) => ownText(e)).join(' '));
      const jm = METROS.find((x) => x.re.test(loc));
      if (jm) return jm.cities.includes(city) ? 'Yes' : (st && !jm.states.includes(st) ? 'No' : null);
    }
    return null;
  }

  // ---------- Languages (saved under Skills): Basic < Intermediate < Advanced < Fluent < Native ----------
  const LEVELS = ['basic', 'intermediate', 'advanced', 'fluent', 'native'];
  const LEVEL_WORDS = [
    ['basic', 'beginner', 'elementary', 'novice', 'limited', 'elementary proficiency', 'a1 a2', 'a1', 'a2', '1'],
    ['intermediate', 'conversational', 'limited working', 'limited working proficiency', 'fair', 'moderate', 'b1', '2'],
    ['advanced', 'proficient', 'professional working', 'professional working proficiency', 'very good', 'good', 'b1 b2', 'b2', '3'],
    ['fluent', 'full professional', 'full professional proficiency', 'excellent', 'expert', 'c1 c2', 'c1', '4'],
    ['native', 'native or bilingual', 'native or bilingual proficiency', 'bilingual', 'mother tongue', 'first language', 'native speaker', 'c2', '5'],
  ];
  const LANG_NAMES = ['english', 'spanish', 'french', 'german', 'hindi', 'marathi', 'gujarati', 'tamil', 'telugu', 'kannada', 'malayalam', 'bengali', 'punjabi', 'urdu', 'mandarin', 'chinese', 'cantonese', 'japanese', 'korean', 'arabic', 'portuguese', 'italian', 'russian', 'dutch', 'polish', 'turkish', 'vietnamese', 'thai', 'indonesian', 'tagalog', 'filipino', 'hebrew', 'greek', 'swedish', 'norwegian', 'danish', 'finnish', 'czech', 'romanian', 'hungarian', 'ukrainian', 'persian', 'farsi', 'swahili', 'malay'];
  const SKILL_OF = (nq) => /read/.test(nq) ? 'reading' : /writ|written/.test(nq) ? 'writing' : /speak|spoken|oral|verbal|conversation/.test(nq) ? 'speaking' : /understand|comprehen|listen/.test(nq) ? 'understanding' : null;
  const levelOf = (l, skill) => {
    const vals = skill ? [l[skill]] : ['reading', 'writing', 'speaking', 'understanding'].map((k) => l[k]);
    const idx = vals.map((v) => LEVELS.indexOf(norm(v || ''))).filter((i) => i >= 0);
    return idx.length ? (skill ? idx[0] : Math.min(...idx)) : -1;
  };
  // Option words for a level, best first, never higher than the person's level
  const levelChoices = (i) => { const out = []; for (let k = i; k >= 0; k--) out.push(...LEVEL_WORDS[k]); return out; };
  function languageAnswer(nq, P, isChoice) {
    const langs = (P.languages || []).filter((l) => l && l.name);
    if (!langs.length) return null;
    // "Which languages do you speak?" (a list): every language you saved
    if (/which languages|what languages|languages (do you|you) (speak|know)|languages spoken|list (the )?languages/.test(nq)) return langs.map((l) => l.name);
    const named = LANG_NAMES.find((n) => new RegExp('\\b' + n + '\\b').test(nq));
    if (!named) return null;
    const mine = langs.find((l) => norm(l.name) === named || (named === 'chinese' && /mandarin|chinese/.test(norm(l.name))) || (named === 'mandarin' && /chinese/.test(norm(l.name))));
    const skill = SKILL_OF(nq);
    // Native speaker of it?
    if (/native (speaker|language)|mother tongue|first language/.test(nq) && YN_Q.test(nq)) return mine ? (levelOf(mine) >= 4 ? 'Yes' : 'No') : 'No';
    // "Are you able to communicate fluently in Spanish?", "Are you fluent in written and spoken English?"
    if (YN_Q.test(nq) && /fluent|fluently|proficien|speak|communicate|read and write|bilingual/.test(nq)) {
      if (!mine) return 'No';
      const need = /fluent|fluently|bilingual/.test(nq) ? 3 : /proficien/.test(nq) ? 2 : 1;
      return levelOf(mine, skill) >= need ? 'Yes' : 'No';
    }
    // "What is your level of German?" / "German proficiency" / a Reading, Writing or Speaking dropdown
    if (isChoice && /level|proficien|fluency|how well|ability|skill|knowledge|rate|reading|writing|speaking|spoken|written|comprehension|understanding/.test(nq)) {
      if (!mine) return ['no ' + named, 'none', 'no knowledge', 'not at all', 'no proficiency'];
      const i = levelOf(mine, skill);
      return i >= 0 ? levelChoices(i) : null;
    }
    return null;
  }

  // Anti-bot trap boxes: sites hide them and drop applications that fill them in
  const TRAP_Q = /leave (this|it|the) ?(field|box|input)? ?(blank|empty)|(do not|don.?t) (fill|enter|complete|type)( (in|out|anything))?( (this|here|in this))?( (field|box))?$|if you are (a )?human|honey ?pot|anti.?spam|spam (trap|check)/;
  function isTrap(el, q) {
    if (TRAP_Q.test(norm(q || questionOf(el)))) return true;
    if (/honey ?pot|\bhp[_-]|[_-]hp\b|bot.?field|^website_url$|fax_only/i.test((el.name || '') + ' ' + (el.id || ''))) return true;
    if (el.closest?.('[aria-hidden="true"]') && el.tabIndex < 0) return true;
    // Placed far off the page (left:-9999px), measured on the page, not the scrolled window
    const r = el.getBoundingClientRect?.();
    const W = win(el);
    if (r && (r.right + (W?.scrollX || 0) < -100 || r.bottom + (W?.scrollY || 0) < -100 || r.left + (W?.scrollX || 0) > 20000 || (r.width <= 1 && r.height <= 1 && el.type !== 'file'))) return true;
    return false;
  }
  // Questions that only apply after another answer ("If yes, …"): left for the person, except a plain "If No, enter N/A"
  const FOLLOW_Q = /^(if (yes|no|so|not|other|applicable|selected|you (answered|selected|chose|said|do|are|have|were|did|would|will|need|require|heard)|you['’ ]?(re|ve|d)|the answer|any|there)\b|(please )?(explain|specify|describe|elaborate|list)( (below|here))? if\b)|\b(if yes|if so|if no|if applicable|if other)\b/;
  const NA_Q = /if (no|not)\b.{0,40}\b(n ?a|none|not applicable)\b/;
  // Yes / No questions never get a name, a place, a school or a link typed into them
  const YN_Q = /^(are|do|does|did|will|would|have|has|had|can|could|is|were|was|may|should)\b/;
  const VALUE_KEYS = new Set(['location', 'street', 'street2', 'city', 'state', 'zip', 'county', 'country', 'fullName', 'firstName', 'lastName', 'middleName', 'preferredName', 'email', 'phone', 'school', 'major', 'currentCompany', 'currentTitle', 'recentCompany', 'recentTitle', 'linkedin', 'github', 'portfolio', 'gpa']);
  const STATEMENT_Q = /^(i|we) (understand|acknowledge|certify|agree|attest|confirm|consent|affirm|declare|have read)\b/;
  const FAMILY_Q = /(family|relative|related to|spouse|partner|household).{0,60}(work|employ|board|government|official)|(work|employ).{0,60}(family|relative|related to)/;
  const OTHER_COUNTRY = (nq, P) => {
    const mine = sameAs(P.country || 'United States');
    for (const g of COUNTRIES) {
      const name = g[0];
      if (new RegExp('\\b' + nrm(name) + '\\b').test(nq) && !mine.has(nrm(name))) return true;
    }
    return false;
  };
  // The country a job is in, from the posting's own location line (empty when unclear)
  function jobCountry(doc) {
    if (!doc) return '';
    const els = [...doc.querySelectorAll('[class*="location" i],[data-qa*="location" i],[data-automation-id="locations"],.posting-categories,[class*="job__location"],h1')].slice(0, 6);
    const t = ' ' + nrm(els.map((e) => ownText(e)).join(' ') + ' ' + (doc.title || '')) + ' ';
    if (!t.trim()) return '';
    // Region names in the job's title or location ("Account Executive, DACH") mean a job outside the US
    if (/ (dach|emea|apac|latam|anz|nordics|benelux|uki|europe|asia pacific) /.test(t)) return 'Elsewhere';
    for (const g of COUNTRIES) for (const w of g) { const k = nrm(w); if (k.length > 2 && t.includes(' ' + k + ' ')) return g[0]; }
    const raw = els.map((e) => ownText(e)).join(' ') + ' ' + (doc.title || '');
    if (/\b(UK|U\.K\.)\b/.test(raw)) return 'United Kingdom';
    if (/,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/.test(raw)) return 'United States';
    for (const name of Object.values(US)) if (t.includes(' ' + nrm(name) + ' ')) return 'United States';
    return '';
  }
  // The answer already showing in the question just above a box (for "If No, enter N/A")
  function prevAnswer(el) {
    const doc = el.ownerDocument;
    const all = [...doc.querySelectorAll('select,input[type=radio],input[role="combobox"],button[aria-haspopup="listbox"],input[type=text],textarea')].filter((x) => visible(x) && !x.closest('#ja-autofill-host'));
    for (let i = all.indexOf(el) - 1; i >= 0; i--) {
      const x = all[i];
      if (x.type === 'radio') { const on = [...doc.querySelectorAll(`input[type=radio][name="${CSS.escape(x.name)}"]`)].find((r) => r.checked); if (on) return optionLabel(on); continue; }
      if (x.tagName === 'SELECT') return x.selectedIndex > 0 ? x.options[x.selectedIndex].text : '';
      if (x.getAttribute('role') === 'combobox' || x.tagName === 'BUTTON') { let n = x.parentElement; for (let k = 0; k < 5 && n; k++, n = n.parentElement) { const sv = n.querySelector('[class*="singleValue"],[class*="single-value"]'); if (sv) return ownText(sv); } return x.tagName === 'BUTTON' ? ownText(x) : ''; }
      return '';
    }
    return '';
  }
  function baseAnswerFor(q, attrs, P, custom = [], el = null) {
    const nq = norm(q);
    if (LEAVE_BLANK.test(nq) || TRAP_Q.test(nq)) return null;
    if (FAMILY_Q.test(nq)) return null; // always the person's own answer
    if (STATEMENT_Q.test(nq)) return null; // "I understand / I acknowledge / I certify…" statements are the person's to agree to
    // "If you're less than 3 years out of school, what is your undergraduate GPA?": answered when it applies to you
    const gpaIf = nq.match(/(?:less than|within( the last)?|under) (\d+) years? (?:out of|since|from|of) (?:school|graduat|college|university)/);
    if (/\bgpa\b|grade point/.test(nq) && gpaIf) {
      if (!P.lastSchoolYear || new Date().getFullYear() - P.lastSchoolYear >= Number(gpaIf[2])) return null;
    } else if (FOLLOW_Q.test(nq)) {
      if (el && NA_Q.test(nq) && /^no\b/i.test(norm(prevAnswer(el)))) return { key: 'na', value: 'N/A' };
      return null;
    }
    for (const c of custom) {
      if (c.a && customMatches(nq, c.q)) return { key: 'custom', value: c.a };
    }
    // Languages and where you live are worked out from your info, not a fixed answer
    const isChoice = !!el && (el.tagName === 'SELECT' || el.type === 'radio' || el.type === 'checkbox' || el.matches?.(COMBO_SEL) || el.tagName === 'BUTTON');
    if (/language|fluent|fluently|bilingual|proficien|native speaker|mother tongue|\b(english|spanish|french|german|hindi|mandarin|chinese|japanese|korean|arabic|portuguese|italian)\b/.test(nq)) {
      const la = languageAnswer(nq, P, isChoice);
      if (la) return { key: 'languages', value: la };
    }
    // "Which state do you reside in?" asks for a place, not Yes/No: the usual state / city / country answers handle it
    if (WHERE_Q.test(nq) && !/authori[sz]|sponsor|\bvisa\b|eligib|legally|permit|right to work/.test(nq) && !/^(which|what|where|in (which|what)|please (select|enter|list|provide|share|tell)|select|enter|list)\b/.test(nq)) {
      const wa = whereAnswer(nq, P, el?.ownerDocument);
      // "Based in or willing to relocate to …": not there now, so your relocation answer decides
      if (wa === 'No' && /relocat/.test(nq)) return P.relocate ? { key: 'relocate', value: P.relocate } : null;
      if (wa) return { key: 'where', value: wa };
      if (!/relocat/.test(nq)) return null; // a place question Lionfill can't be sure about is left for you
    }
    for (const text of [nq, norm(attrs)]) {
      if (!text) continue;
      for (const [key, re, not] of RULES) {
        if (re.test(text) && !(not && not.test(text))) {
          // The page's hidden names can carry the section's name (e.g. "disabilityData--employeeId"): never answer these from them
          if (text !== nq && EEO_KEYS.has(key)) return null;
          if (text === nq && YN_Q.test(nq) && VALUE_KEYS.has(key)) return null;
          // Work authorization is saved for your own country only
          if ((key === 'workAuthorized' || key === 'needsSponsorship' || key === 'authBasis' || key === 'authNoSponsor') && text === nq) {
            if (OTHER_COUNTRY(nq, P)) return null;
            // A job in another country: these answers are the person's to give
            const jc = jobCountry(el?.ownerDocument);
            if (jc && !sameAs(jc).has(nrm(P.country || 'United States'))) return null;
          }
          let value = P[key] || '';
          if (key === 'gpa') value = /undergrad|bachelor/.test(nq) ? (P.gpaUndergrad || '') : /graduate|master|\bmba\b/.test(nq) ? (P.gpaGrad || P.gpa || '') : value;
          if (key === 'github' && !value && /website|portfolio|blog|other/.test(nq)) value = P.portfolio || '';
          return { key, value };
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
    if (yn0) {
      const re = new RegExp('^' + yn0[1] + '\\b');
      const hits = T.map((t, x) => (re.test(t) ? x : -1)).filter((x) => x >= 0);
      // Several "No, …" options that mean different things ("No, but within commuting distance" / "No, and I won't relocate"): the person chooses
      if (hits.length === 1) return hits[0];
      if (hits.length > 1) { const plain = hits.filter((x) => T[x] === yn0[1]); return plain.length === 1 ? plain[0] : -1; }
      // No Yes/No wording at all ("I have never worked at X" / "I previously worked at X"): a No answer takes the one
      // option that says no; if several say no, or none does, the person chooses
      if (!hits.length && yn0[1] === 'no' && a === 'no' && !T.some((t) => /^(yes|no)\b/.test(t)) && !T.some((t) => /agree|acknowledg|consent|accept|understand|certif/.test(t))) {
        const neg = T.map((t, x) => (!DECLINE.test(t) && /\b(never|not|don'?t|doesn'?t|haven'?t|won'?t|am not|do not|have not|will not)\b/.test(t) ? x : -1)).filter((x) => x >= 0);
        if (neg.length === 1) return neg[0];
        return -1;
      }
    }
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
    // The answer as whole words inside an option ("Asian" in "Asian (Not Hispanic or Latino)", never in "Caucasian").
    // When several options fit and none is exactly it ("East Asian", "South Asian"), the person chooses.
    const wordRe = new RegExp('(^| )' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( |$)');
    const fits = T.map((t, x) => (wordRe.test(t) ? x : -1)).filter((x) => x >= 0);
    // One option holds it: only when the option starts with it ("Job Board…"), never with a word in front that changes
    // what it means ("Diversity Job Board" is a different source)
    if (fits.length === 1) { const pre = T[fits[0]].slice(0, T[fits[0]].search(wordRe)).trim(); return !pre || /^(the|a|an|[a-z]{2,3})$/.test(pre) ? fits[0] : -1; }
    if (fits.length > 1) { const st = fits.filter((x) => T[x].startsWith(a + ' ') || T[x] === a); return st.length === 1 && fits.length <= 1 ? st[0] : -1; }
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
  function basePickIndex(texts, answer) {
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

  // The answer bank (bank.js) adds meaning-based answers on top of the rules above, when it is loaded
  function answerFor(q, attrs, P, custom = [], el = null) {
    const B = globalThis.JABank;
    return B ? B.wrap(baseAnswerFor, basePickIndex).answerFor(q, attrs, P, custom, el) : baseAnswerFor(q, attrs, P, custom, el);
  }
  function pickIndex(texts, answer) {
    const B = globalThis.JABank;
    return B ? B.wrap(baseAnswerFor, basePickIndex).pickIndex(texts, answer) : basePickIndex(texts, answer);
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
  // react-select menus (Greenhouse's older forms) whose options carry no role
  const RS_OPT = '[id^="react-select-"][id*="-option-"],[class*="select__option"]:not([class*="select__options"])';
  const visibleOptions = (doc) => [...doc.querySelectorAll('[role="option"],[data-automation-id="promptOption"],' + RS_OPT + ',' + GRID_OPT)].filter((o) => visible(o) && !o.closest('#ja-autofill-host') && optText(o).length < 300);

  // Custom dropdowns: react-select inputs, Workday buttons and search prompts
  const OPT_SEL = '[role="option"],[role="listitem"],[data-automation-id="promptOption"],' + RS_OPT + ',[role="grid"] [role="gridcell"]:not([aria-disabled="true"])';
  // Open a dropdown just to read its choices (for questions whose answer depends on them), then close it
  async function peekOptions(el) {
    const doc = el.ownerDocument;
    try {
      el.focus?.();
      if (el.tagName === 'INPUT') { key(el, 'ArrowDown', 40); } else { await sleep(40); clickLikeUser(el); }
      await sleep(350);
      let opts = visibleOptions(doc);
      if (!opts.length && el.tagName === 'INPUT') { clickLikeUser(el.closest('[class*="select__control"]') || el); await sleep(350); opts = visibleOptions(doc); }
      const texts = opts.map((o) => optText(o) || o.getAttribute('aria-label') || '').filter(Boolean).slice(0, 300);
      key(el, 'Escape', 27); await sleep(120);
      el.blur?.();
      return texts;
    } catch (e) { return []; }
  }

  async function fillCombo(el, value, how = {}) {
    const doc = el.ownerDocument;
    const search = el.hasAttribute('data-ja-select');
    if (search) return fillSearchSelect(el, value);
    let typed = first(value);
    // A list of place names: type just the city and let the site suggest
    const placeList = Array.isArray(value) && value.length > 1 && value.every((v) => /,/.test(v));
    if (placeList) typed = value[0].split(',')[0].trim();
    el.focus?.();
    if (el.tagName === 'INPUT') { setVal(el, typed); }
    else { await sleep(60); clickLikeUser(el); }
    await sleep(600);
    // Suggestions that come from the internet take a moment
    for (let t = 0; placeList && t < 5 && el.tagName === 'INPUT' && !visibleOptions(doc).length; t++) await sleep(300);
    // Div dropdowns that open with the keyboard instead (Alt + Down)
    if (!visibleOptions(doc).length && el.tagName !== 'INPUT') {
      el.focus?.();
      el.dispatchEvent(new (win(el).KeyboardEvent)('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, altKey: true, bubbles: true, cancelable: true }));
      await sleep(400);
    }
    let opts = visibleOptions(doc);
    if (!opts.length && el.tagName === 'INPUT') { key(el, 'ArrowDown', 40); await sleep(400); opts = visibleOptions(doc); }
    let i = pickIndex(opts.map((o) => optText(o) || o.getAttribute('aria-label') || ''), value);
    // Lists that search as you type answer from the internet: give the results a moment to arrive
    for (let t = 0; i < 0 && el.tagName === 'INPUT' && typed && t < 8; t++) {
      await sleep(350);
      opts = visibleOptions(doc);
      i = pickIndex(opts.map((o) => optText(o) || o.getAttribute('aria-label') || ''), value);
    }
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
    // A school that isn't in the list: pick the list's own "Other" (only when no choice even mentions the school, so three campuses of it are left for you)
    if (how.otherOk && el.tagName === 'INPUT' && typeof first(value) === 'string') {
      const words = String(first(value)).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !/^(university|college|institute|technology|school|state|the|and)$/.test(w));
      const need = Math.min(2, words.length);
      const mentions = (list) => list.some((o) => { const t = (optText(o) || '').toLowerCase(); return words.filter((w) => t.includes(w)).length >= need; });
      let listed = mentions(opts);
      // The full name may not match the list's wording ("Rutgers University" vs "Rutgers, the State University of New Jersey"): search the school's own word too
      if (!listed && words.length) {
        setVal(el, words[0]);
        for (let t = 0; t < 6 && !listed; t++) { await sleep(350); listed = mentions(visibleOptions(doc)); }
      }
      if (words.length && !listed) {
        setVal(el, 'Other');
        for (let t = 0; t < 8; t++) {
          await sleep(350);
          const o2 = visibleOptions(doc);
          const k = o2.findIndex((o) => /^other\b/i.test((optText(o) || '').trim()));
          if (k >= 0) { o2[k].scrollIntoView?.({ block: 'nearest' }); clickLikeUser(o2[k]); await sleep(350); return 'filled'; }
        }
      }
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
    const fresh = () => [...doc.querySelectorAll(OPT_SEL)].filter((o) => visible(o) && !o.closest('#ja-autofill-host') && (o.getAttribute('role') === 'option' || o.matches(RS_OPT) || !before.has(o)) && optText(o).length < 300);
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
    if (el.value && el.value.trim() && !overwrite && !isGuess(el)) return 'kept';
    if (el.type === 'number' && isNaN(Number(value))) return 'skip';
    setVal(el, value);
    return 'filled';
  }

  function fillSelect(el, value, overwrite) {
    if (el.selectedIndex > 0 && el.value && !overwrite && !isGuess(el)) return 'kept';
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

  // ---------- Site guesses: what the site filled in by itself (from the resume, or a preset choice) ----------
  // Boxes the person typed in or picked themselves are never treated as guesses
  if (!globalThis.__jaTouchWatch) {
    globalThis.__jaTouchWatch = true;
    const touch = (e) => { if (e.isTrusted && e.target?.dataset) e.target.dataset.jaTouched = '1'; };
    document.addEventListener('input', touch, true);
    document.addEventListener('change', touch, true);
  }
  const shownValue = (el) => el.tagName === 'SELECT' ? (el.selectedIndex >= 0 && el.value ? el.options[el.selectedIndex].text.trim() : '')
    : el.matches?.(COMBO_SEL) ? (comboHasValue(el) ? (ownText(el.closest('[class*="select__control"],[class*="-control"]')?.querySelector('[class*="single-value"],[class*="singleValue"]') || el) || el.value || '').trim() : '')
    : (el.value || '').trim();
  const guessable = (doc) => [...doc.querySelectorAll('input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=url],textarea,select,' + COMBO_SEL)]
    .filter((el) => visible(el) && !el.disabled && !el.closest('#ja-autofill-host') && !isHelper(el) && !isTrap(el));
  const isGuess = (el) => el?.dataset?.jaGuess === '1' && el.dataset.jaTouched !== '1';
  // A preset choice in a dropdown nobody touched (e.g. Country already showing "United Kingdom")
  function markPresets(doc) {
    for (const el of guessable(doc)) {
      if (el.tagName !== 'SELECT' || el.dataset.jaTouched === '1' || el.dataset.jaGuess) continue;
      const o = el.options[el.selectedIndex];
      if (o && o.value && o.defaultSelected && el.selectedIndex > 0) { el.dataset.jaGuess = '1'; el.dataset.jaGuessWas = o.text.trim(); }
    }
  }

  // ---------- Required-field count ----------
  function requiredStats(doc, markMissing) {
    markSelects(doc);
    let total = 0, done = 0;
    const missing = [];
    const seenRadio = new Set();
    const els = [...doc.querySelectorAll('input,textarea,select,button[aria-haspopup="listbox"],div[role="combobox"],span[role="combobox"]')].filter((el) => {
      if (el.tagName === 'BUTTON') { if (el.getAttribute('aria-haspopup') !== 'listbox') return false; }
      else if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button' || el.type === 'file') return false;
      if (isHelper(el)) return false;
      return visible(el) && !isTrap(el);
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
    // Required tick-box groups (not consent boxes: those stay the person's choice and aren't counted)
    for (const g of checkboxGroups(doc)) {
      if (!(/\*|✱|required/i.test(g.q) || g.cbs.some((c) => c.required || c.getAttribute('aria-required') === 'true'))) continue;
      total++;
      if (g.cbs.some((c) => c.checked)) done++; else { missing.push(g.q); if (markMissing) mark(g.box, false); }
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
      // Workday's dropdowns are <button aria-haspopup="listbox">: their type is "button", but they are questions
      const listBtn = el.tagName === 'BUTTON' && el.getAttribute('aria-haspopup') === 'listbox';
      if (!listBtn && ['hidden', 'submit', 'button', 'checkbox', 'image', 'reset', 'password'].includes(el.type)) return false;
      if (el.closest('#ja-autofill-host') || isHelper(el)) return false;
      if (el.type === 'file') return true;
      return visible(el) && !el.disabled && !isTrap(el);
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
    for (const g of checkboxGroups(doc)) {
      const req = /\*|✱|required/i.test(g.q) || g.cbs.some((c) => c.required || c.getAttribute('aria-required') === 'true') || g.box.getAttribute('aria-required') === 'true';
      push('cb:' + fidOf(g.cbs[0]), g.cbs[0], cleanLabel(g.q), g.cbs.some((c) => c.checked), req, 'checks', g.labels, fullQ(g.q));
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
    if (el.type === 'checkbox') {
      const g = checkboxGroups(document).find((x) => x.cbs.includes(el));
      if (!g) return false;
      const i = pickIndex(g.labels, value);
      if (i < 0) return false;
      tick(g.cbs[i]); mark(g.box, true); return true;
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
    // Arrow-only buttons (Taleo and others): an arrow or no text, named Next / Continue by their label, title or class
    const arrow = (b) => {
      const t = (b.innerText || b.value || '').trim();
      if (t && !/^[>›»→⟶➔➜▶▸]+$/.test(t)) return false;
      const name = norm([b.getAttribute('aria-label'), b.title, b.id, b.getAttribute('name'), String(b.className)].filter(Boolean).join(' '));
      return /\b(next|continue|forward|proceed)\b/.test(name) && !/prev|back|submit|carousel|slide|month|year|calendar|pag(e|ination) ?\d/.test(name);
    };
    return {
      next: bs.find((b) => NEXT_RE.test(txt(b)) || b.getAttribute('data-automation-id') === 'bottom-navigation-next-button' && !SUBMIT_RE.test(txt(b))) || bs.find(arrow),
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
      if (FAMILY_Q.test(norm(q)) || TRAP_Q.test(norm(q))) return; // family questions stay the person's own answer each time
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
      if (!visible(el) || el.disabled || skip(el) || isHelper(el) || isTrap(el) || el.getAttribute('data-automation-id') === 'searchBox') continue;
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
    ['edu', /education|school|academic|educational qualification|degree/],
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
    const sameLevel = (a, b) => a.tagName === b.tagName && (/^H\d$/.test(a.tagName) || (a.className || '') === (b.className || ''));
    const newPart = (h) => /question|additional|general|other info|skills|voluntary|self.?identif|disclosure|demographic|equal|apply|application|personal|contact|your (info|details)|about you|profile/i.test(ownText(h));
    // A heading in the job description above the form ("Preferred Qualifications") never makes the form's fields part of it
    if (kindHead && el.closest?.('form') && !kindHead.closest('form') && kindHead !== near) kindHead = null;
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
      if (/^(first|last|middle|legal|preferred|full)? ?name$|first name|last name|e ?mail|phone|linked ?in|resume|cover letter/.test(q) && !/school|college|university|company|employer/.test(q)) continue;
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
    const re = kind === 'work' ? /^\+?\s*add (another |more |a |new )?(work|employment|job|experience|position|employer|previous)/ : /^\+?\s*add (another |more |a |new )?(education|school|degree|college)/;
    const btns = [...doc.querySelectorAll('button,a,[role="button"]')].filter((b) => visible(b) && !b.closest('#ja-autofill-host'));
    const named = btns.find((b) => re.test(norm(ownText(b) || b.getAttribute('aria-label') || '')));
    if (named) return named;
    // A plain "Add another" / "+ Add" / "Add new row" inside that part of the form
    const heads = headsOf(doc);
    return btns.find((b) => /^\+?\s*add( another| more| new( row)?)?$/.test(norm(ownText(b) || b.getAttribute('aria-label') || b.title || '')) && sectionInfo(b, heads).kind === kind);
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
      if (comboHasValue(el) && !overwrite && !isGuess(el)) return false;
      return (await fillCombo(el, value, { otherOk: /\b(school|university|college|institution)\b/i.test(questionOf(el)) })) === 'filled';
    }
    if (el.value && el.value.trim() && !overwrite && !isGuess(el)) return false;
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

  // Dates in a site's own dropdowns (Greenhouse month lists) are picked like any other choice
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  async function fillDateAny(el, d, part, q) {
    if (!d || d.present || !d.year) return false;
    if (el.matches(COMBO_SEL)) {
      if (comboHasValue(el)) return false;
      const isMonth = part === 'month' || /month/.test(q || '');
      const isYear = part === 'year' || /year/.test(q || '');
      if (isMonth && !d.month) return false;
      const v = isMonth ? [MONTH_NAMES[d.month - 1], String(d.month).padStart(2, '0'), String(d.month)] : isYear ? String(d.year) : null;
      return !!v && (await fillCombo(el, v)) === 'filled';
    }
    return fillDateControl(el, d, part);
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
          if (el.value && !overwrite && !el.matches(COMBO_SEL)) continue;
          const tag = b.q.get(el) + ' ' + norm(attrsOf(el));
          const part = /\bmonth\b|\bmm\b/.test(tag) && !/year|yyyy|\byy\b/.test(tag) ? 'month' : /\byear\b|yyyy/.test(tag) && !/month|\bmm\b/.test(tag) ? 'year' : null;
          if (await fillDateAny(el, d, part, tag)) { mark(el, true); filled++; }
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
  // Schools on forms without an Education heading Lionfill knows: a School box and the boxes right after it
  function eduSimple(doc) {
    const ctrls = [...doc.querySelectorAll('input:not([type]),input[type=text],input[type=number],input[type=month],input[type=date],select,' + COMBO_SEL)]
      .filter((el) => visible(el) && !el.disabled && !el.closest('#ja-autofill-host,[data-ja-section="job"]') && !isHelper(el));
    const blocks = [];
    let cur = null;
    for (const el of ctrls) {
      const q = norm(cleanQ(questionOf(el)));
      if (/^(school|school name|university|college|institution)( name)?$/.test(q)) { cur = { ctrls: [el], q: new Map([[el, q]]) }; blocks.push(cur); continue; }
      if (cur && /degree|discipline|major|field of study|\bgpa\b|start|\bend\b|month|year|graduat/.test(q) && !/years? of|how many/.test(q)) { cur.ctrls.push(el); cur.q.set(el, q); continue; }
      cur = null;
    }
    return blocks;
  }

  async function runEduSections(doc, edus, overwrite, notes) {
    if (!edus.length) return 0;
    let blocks = await ensureBlocks(doc, 'edu', E_ANCHOR, edus.length);
    let simple = false;
    if (!blocks.length) {
      blocks = eduSimple(doc);
      simple = true;
      for (let n = 0; blocks.length && blocks.length < Math.min(edus.length, 6) && n < 6; n++) {
        const last = blocks[blocks.length - 1];
        const add = addAfter(doc, last.ctrls[last.ctrls.length - 1]);
        if (!add) break;
        clickLikeUser(add);
        await sleep(600);
        const nb = eduSimple(doc);
        if (nb.length <= blocks.length) break;
        blocks = nb;
      }
    }
    if (!blocks.length) return 0;
    const schoolEl = (b) => b.ctrls.find((c) => E_ANCHOR.test(b.q.get(c)) && !NOT_NAME.test(b.q.get(c)));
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
      const now = (!simple && sectionBlocks(doc, 'edu', E_ANCHOR).find((x) => x.ctrls.includes(schoolEl(b) || b.ctrls[0]))) || b;
      now.ctrls.forEach((c) => c.setAttribute('data-ja-section', 'edu'));
      await put(now.ctrls.find((c) => /\bdegree\b/.test(now.q.get(c)) && !/area|field|major/.test(now.q.get(c))), [e.level, e.degree, 'Other'].filter(Boolean));
      await put(now.ctrls.find((c) => /\bgpa\b|grade point/.test(now.q.get(c))), e.gpa);
      filled += await fillPlace(now, e.location, overwrite, roleOf, fresh);
      for (const [re, d] of [[/\bstart\b|\bfrom\b|began|year (started|began)/, e.start], [/graduat.*(date|year)|completion|\bend\b|\bto\b|year (completed|ended)/, e.end]]) {
        for (const el of now.ctrls.filter((c) => re.test(now.q.get(c)) && c.type !== 'checkbox')) {
          if (el.value && !overwrite && !el.matches(COMBO_SEL)) continue;
          const tq = now.q.get(el);
          const part = /\bmonth\b/.test(tq) && !/year/.test(tq) ? 'month' : /\byear\b|yyyy/.test(tq) && !/month/.test(tq) ? 'year' : null;
          if (await fillDateAny(el, d, part, tq)) { mark(el, true); filled++; }
        }
      }
      done++;
    }
    if (done) notes.push(`Education: ${done} of ${edus.length} filled`);
    return filled;
  }

  // The site's plain "Add another" / "+ Add" button right after a block (Greenhouse and others)
  function addAfter(doc, lastCtrl) {
    const all = [...doc.querySelectorAll('input:not([type=hidden]),select,textarea,button,a,[role="button"]')].filter((x) => visible(x) && !x.closest('#ja-autofill-host'));
    const k = all.indexOf(lastCtrl);
    if (k < 0) return null;
    for (let i = k + 1, fields = 0; i < all.length && fields < 3; i++) {
      const x = all[i];
      if (x.matches('input,select,textarea') && !isHelper(x)) { fields++; continue; }
      const t = norm(ownText(x) || x.getAttribute('aria-label') || '');
      if (/^\+?\s*add( another| more| new)?( (job|position|employer|experience|employment|work))?$/.test(t)) return x;
    }
    return null;
  }

  async function runJobBlocks(doc, jobs, overwrite, replaceDesc, notes) {
    if (jobs.length) { const r = await runWorkSections(doc, jobs, overwrite, replaceDesc, notes); if (r !== null) return r; }
    let blocks = jobBlocks(doc);
    // One block per job on the resume (at most 6): press the site's own Add button under the last one
    for (let n = 0; blocks.length && blocks.length < Math.min(jobs.length, 6) && n < 6; n++) {
      const last = blocks[blocks.length - 1];
      const add = addAfter(doc, last.ctrls[last.ctrls.length - 1]);
      if (!add) break;
      clickLikeUser(add);
      await sleep(600);
      const nb = jobBlocks(doc);
      if (nb.length <= blocks.length) break;
      blocks = nb;
    }
    if (!blocks.length || !jobs.length) return 0;
    const companyEl = (b) => b.ctrls.find((c) => c.tagName !== 'SELECT' && JB_COMPANY.test(b.q.get(c)));
    const assign = matchJobs(blocks.map((b) => companyEl(b)?.value || ''), jobs);
    let filled = 0, done = 0;
    const put = (el, v, force) => {
      if (!el || !v) return;
      if (el.value && el.value.trim() && !(overwrite || force)) return;
      setVal(el, v); mark(el, true); filled++;
    };
    for (const [i, b] of blocks.entries()) {
      if (assign[i] < 0) continue;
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
          if (el.value && !overwrite && !el.matches(COMBO_SEL)) continue;
          const tag = b.q.get(el) + ' ' + norm(attrsOf(el));
          const part = /\bmonth\b|\bmm\b/.test(tag) && !/year|yyyy|\byy\b/.test(tag) ? 'month' : /\byear\b|yyyy/.test(tag) && !/month|\bmm\b/.test(tag) ? 'year' : null;
          if (await fillDateAny(el, d, part, tag)) { mark(el, true); filled++; }
        }
      }
      const cur = [...b.el.querySelectorAll('input[type=checkbox]')].find((c) => /current|present|still/.test(norm(questionOf(c))));
      if (cur && !!j.current !== cur.checked) cur.click();
      done++;
    }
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

  const isPlaceSearch = (el) => !!(el.getAttribute('aria-autocomplete') || el.getAttribute('role') === 'combobox' || el.getAttribute('list') || /autocomplete|location|places/i.test(el.className + ' ' + (el.parentElement?.className || '')));
  const SUGG = '[role="option"],.pac-item,.dropdown-results > *,[class*="suggestion"] li,[class*="suggestion"] > div,[class*="result"] li';
  function suggestionsNear(el) {
    const near = el.closest('form,div[class*="location"],li,section') || el.ownerDocument;
    return [...near.querySelectorAll(SUGG)].filter((o) => visible(o) && optText(o).length > 1);
  }
  async function pickSuggestion(el) {
    if (!isPlaceSearch(el)) return false;
    await sleep(900);
    const sug = suggestionsNear(el);
    if (!sug.length) return false;
    clickLikeUser(sug[0]);
    await sleep(300);
    return true;
  }
  // Place boxes that empty themselves unless a suggestion is chosen (Lever's "Current location"):
  // type the city only, wait for the list, and choose the suggestion that is your city and state
  async function searchPlace(el, P, overwrite) {
    if (el.value && el.value.trim() && !overwrite && !isGuess(el)) return 'kept';
    const W = win(el);
    const setter = Object.getOwnPropertyDescriptor(W.HTMLInputElement.prototype, 'value')?.set;
    el.focus?.();
    setter ? setter.call(el, P.city) : (el.value = P.city);
    const k = P.city.slice(-1), kc = k.toUpperCase().charCodeAt(0);
    el.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, keyCode: kc, which: kc, bubbles: true }));
    el.dispatchEvent(new W.InputEvent('input', { bubbles: true, inputType: 'insertText', data: k }));
    el.dispatchEvent(new W.KeyboardEvent('keyup', { key: k, keyCode: kc, which: kc, bubbles: true }));
    let sug = [];
    for (let t = 0; t < 15 && !sug.length; t++) { await sleep(200); sug = suggestionsNear(el); }
    if (!sug.length) return 'nomatch';
    const texts = sug.map(optText);
    let i = -1;
    for (const c of P.locationChoices || []) { i = pickIndex(texts, c); if (i >= 0) break; }
    if (i < 0) { const st = sameAs(P.state || ''); i = texts.findIndex((t) => nrm(t).startsWith(nrm(P.city)) && t.split(/,\s*/).some((part) => st.has(nrm(part)))); }
    if (i < 0) return 'nomatch';
    clickLikeUser(sug[i]);
    await sleep(300);
    return el.value ? 'filled' : 'nomatch';
  }

  // ---------- Pick-one / pick-many checkbox groups (a title above a list of tick boxes) ----------
  // Consent, terms, privacy and marketing boxes are never ticked: those are the person's own choice
  const CONSENT = /agree|consent|certif|acknowledg|attest|terms|privacy|policy|opt.?in|marketing|subscribe|newsletter|text messages|\bsms\b|whatsapp|contact me|email me|future (job|opportunit)|read and understand|i understand|accurate|true and complete|authori[sz]e (the|us|company)/;
  function checkboxGroups(doc) {
    const out = [], seen = new Set();
    const all = [...doc.querySelectorAll('input[type=checkbox]')].filter((c) => !c.disabled && (visible(c) || visible(c.closest('label') || c.parentElement)) && !c.closest('#ja-autofill-host,[data-ja-section]'));
    for (const c of all) {
      // The group: the nearest box around this tick box that holds 2+ tick boxes
      let box = c.closest('fieldset,[role="group"],[role="radiogroup"]');
      if (!box || box.querySelectorAll('input[type=checkbox]').length < 2) {
        box = null;
        for (let n = c.parentElement, i = 0; n && i < 6; n = n.parentElement, i++) if (n.querySelectorAll('input[type=checkbox]').length >= 2) { box = n; break; }
      }
      if (!box || seen.has(box)) continue;
      // Workday nests a group inside its question's fieldset: use the outer one for the question
      const outer = box.parentElement?.closest('fieldset,[data-automation-id^="formField-"]');
      const cbs = [...box.querySelectorAll('input[type=checkbox]')].filter((x) => all.includes(x));
      if (cbs.length < 2 || cbs.length > 60) continue;
      seen.add(box);
      let q = groupQuestion(cbs);
      if ((!q || /check (one|all)|select (one|all)|choose (one|all)|of the boxes|that apply/i.test(q)) && outer) {
        const t = ownText(outer.querySelector('legend,label')) || '';
        const ff = (outer.getAttribute('data-automation-id') || '').replace(/^formField-/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
        q = [t, ff].filter(Boolean).join(' ').trim() || q;
      }
      const labels = cbs.map(optionLabel);
      if (!q || q.length < 3) continue;
      // A list of consent boxes (or a group whose question is consent) is left alone
      if (CONSENT.test(norm(q)) || labels.every((l) => CONSENT.test(norm(l)))) continue;
      out.push({ box, cbs, labels, q: q.slice(0, 300), many: /all that apply|select all|check all|mark all|one or more|multiple/i.test(q) });
    }
    return out;
  }
  const tick = (c) => { if (c.checked) return; (c.closest('label') || c).click(); if (!c.checked) { c.checked = true; c.dispatchEvent(new (win(c).Event)('change', { bubbles: true })); } };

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
      if (isTrap(el, q)) continue;
      const ans = answerFor(q, attrsOf(el), P, custom, el);
      if (!ans || !nonEmpty(ans.value)) continue;
      if (EEO_KEYS.has(ans.key) && el.tagName !== 'SELECT' && ans.key !== 'pronouns') continue; // never typed into a free-text box
      if (ans.key === 'today') { if (el.tagName === 'SELECT' || (el.value && el.value.trim())) continue; ans.value = writeDate(new Date(), dateFormatOf(el, q)); }
      // A start date box that wants a date gets one ("Two weeks" from today)
      if (ans.key === 'startDate' && (el.type === 'date' || /mm|dd|yyyy|\bdate\b/i.test(q + ' ' + (el.placeholder || '')))) {
        const d = startDateFrom(first(ans.value));
        if (!d) continue;
        ans.value = writeDate(d, dateFormatOf(el, q));
      }
      if (['location', 'city'].includes(ans.key) && el.tagName === 'INPUT' && P.city && el.parentElement?.querySelector('input[type=hidden]') && isPlaceSearch(el)) {
        if ((await searchPlace(el, P, overwrite)) === 'filled') { filled++; mark(el, true); }
        continue;
      }
      const before = ans.key === 'street' && el.tagName === 'INPUT' ? snapshot(doc) : null;
      const st = el.tagName === 'SELECT' ? fillSelect(el, ans.value, overwrite) : fillText(el, first(ans.value), overwrite);
      if (st === 'filled') {
        filled++; mark(el, true);
        if (['location', 'city'].includes(ans.key) && el.tagName === 'INPUT') await pickSuggestion(el);
        // Street boxes that search addresses: choose the matching suggestion so the site fills city, state and zip itself
        if (before) await pickAddress(el, before, [P.street, P.street2, P.city, P.state, P.zip].filter(Boolean).join(' '));
      }
    }

    // Month / Day / Year boxes for one date (Workday): signature date = today, start date from your saved answer
    for (const m of [...doc.querySelectorAll('input[id$="dateSectionMonth-input"],input[data-automation-id="dateSectionMonth-input"]')]) {
      if (!visible(m) || skip(m) || m.value) continue;
      const box = m.closest('fieldset,[data-automation-id^="formField-"]') || m.parentElement?.parentElement;
      const day = box?.querySelector('input[id$="dateSectionDay-input"],input[data-automation-id="dateSectionDay-input"]');
      const yr = box?.querySelector('input[id$="dateSectionYear-input"],input[data-automation-id="dateSectionYear-input"]');
      if (!yr || yr.value) continue;
      const q = norm(cleanQ(ownText(box.querySelector('legend,label')) || questionOf(m)));
      let d = null;
      if (/^date$|date signed|today|signature/.test(q) && !/birth/.test(q)) d = new Date();
      else if (/start date|available to start|availability|when can you start/.test(q)) d = startDateFrom(first(P.startDate));
      if (!d) continue;
      const put = async (el, v) => { if (!el) return; setVal(el, v); if (el.value !== v && globalThis.JAWorkday?.typeInto) await globalThis.JAWorkday.typeInto(el, v); };
      await put(m, String(d.getMonth() + 1).padStart(2, '0'));
      await put(day, String(d.getDate()).padStart(2, '0'));
      await put(yr, String(d.getFullYear()));
      filled++; mark(box, true);
    }

    // Yes/No answered with buttons instead of radio buttons (Ashby and others)
    for (const g of yesNoGroups(doc)) {
      if (skip(g.btns[0]) || (g.btns.some(pressed) && !overwrite)) continue;
      if (!g.btns[0].__lfOpts) g.btns[0].__lfOpts = g.btns.map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim()).filter(Boolean);
      const ans = answerFor(g.q, '', P, custom, g.btns[0]);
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
      // Let the answer see the choices, as it does for dropdowns ("Eastern / Central / Pacific")
      if (!radios[0].__lfOpts) radios[0].__lfOpts = radios.map(optionLabel).filter(Boolean);
      const ans = answerFor(q, '', P, custom, radios[0]);
      if (!ans || !nonEmpty(ans.value)) continue;
      const i = pickIndex(radios.map(optionLabel), ans.value);
      if (i < 0) continue;
      const r = radios[i];
      (r.closest('label') || r).click();
      if (!r.checked) { r.checked = true; r.dispatchEvent(new (win(r).Event)('change', { bubbles: true })); }
      filled++;
      mark(r.closest('fieldset,[role="radiogroup"]') || r.parentElement, true);
    }

    // Tick-box groups: the one box that matches the saved answer (never consent boxes)
    for (const g of checkboxGroups(doc)) {
      if (g.cbs.some((c) => c.checked) && !overwrite) continue;
      if (GATE && !g.cbs.some((c) => GATE.has(c))) continue;
      if (!g.cbs[0].__lfOpts) g.cbs[0].__lfOpts = g.labels.slice();
      const ans = answerFor(g.q, '', P, custom, g.cbs[0]);
      if (!ans || !nonEmpty(ans.value)) continue;
      const vals = Array.isArray(ans.value) && ans.key === 'languages' ? ans.value : [ans.value];
      let hit = 0;
      for (const v of vals) {
        const i = pickIndex(g.labels, v);
        if (i < 0 || CONSENT.test(norm(g.labels[i]))) continue;
        tick(g.cbs[i]); hit++;
        if (!g.many) break;
      }
      if (hit) { filled++; mark(g.box, true); }
    }

    let peeks = 0;
    for (const el of [...doc.querySelectorAll(COMBO_SEL)]) {
      if (!visible(el) || el.disabled || el.getAttribute('aria-disabled') === 'true' || skip(el) || isHelper(el)) continue;
      if (comboHasValue(el) && !overwrite && !isGuess(el)) continue;
      const q = questionOf(el);
      if (isTrap(el, q)) continue;
      let ans = answerFor(q, attrsOf(el), P, custom, el);
      if ((!ans || !nonEmpty(ans.value)) && !el.__lfOpts && peeks < 30 && !el.hasAttribute('data-ja-select') && !/^(what is |where is )?(your |current |recent |last |previous |most recent )*(location|city|address|school|university|college|employer|company)( name)?\b/i.test(q)) {
        peeks++;
        const o = await peekOptions(el);
        if (o.length >= 2) { el.__lfOpts = o; ans = answerFor(q, attrsOf(el), P, custom, el); }
      }
      if (!ans || !nonEmpty(ans.value)) continue;
      // Search-as-you-type place boxes: type the city, then pick the suggestion that is your city and state
      const v = (ans.key === 'location' || ans.key === 'city') && P.locationChoices?.length ? P.locationChoices : ans.value;
      if ((await fillCombo(el, v, { otherOk: ans.key === 'school' })) === 'filled') { filled++; mark(el, true); continue; }
      // The saved answer's wording isn't in this list ("Two weeks" vs "2 weeks"): read the choices, decide again with them, try once more
      if (!el.__lfOpts && peeks < 30 && !el.hasAttribute('data-ja-select') && !((ans.key === 'location' || ans.key === 'city') && !/based|reside|live|country/i.test(q))) {
        peeks++;
        const o = await peekOptions(el);
        if (o.length >= 2) {
          el.__lfOpts = o;
          const a2 = answerFor(q, attrsOf(el), P, custom, el);
          if (a2 && nonEmpty(a2.value) && JSON.stringify(a2.value) !== JSON.stringify(ans.value) && (await fillCombo(el, a2.value)) === 'filled') { filled++; mark(el, true); }
        }
      }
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
    deepen(document);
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

  // Collapsed parts of a form (SuccessFactors "Expand all sections", accordion headings): opened so their boxes can be filled
  async function expandAll(doc) {
    let n = 0;
    const btns = () => [...doc.querySelectorAll('button,a,[role="button"]')].filter((b) => visible(b) && !b.closest('#ja-autofill-host'));
    const all = btns().find((b) => /^expand all( sections)?$/.test(norm(ownText(b) || b.getAttribute('aria-label') || '')));
    if (all) { clickLikeUser(all); n++; await sleep(700); }
    for (const b of btns()) {
      if (b.getAttribute('aria-expanded') !== 'false' || b.getAttribute('aria-haspopup') || b.getAttribute('role') === 'combobox' || b.matches(COMBO_SEL)) continue;
      if (!b.closest('h1,h2,h3,h4,h5,[class*="section-header" i],[class*="sectionHeader" i],[class*="accordion" i],[class*="collapsible" i]')) continue;
      if (/menu|nav|filter|sort|share|language|account|profile picture/i.test(ownText(b) + ' ' + (b.getAttribute('aria-label') || ''))) continue;
      clickLikeUser(b); n++;
      if (n > 15) break;
    }
    if (n) await sleep(500);
    return n;
  }

  async function runAll({ resume, profile, custom, overwrite, replaceDesc = true, source = '' }) {
    const doc = document;
    await expandAll(doc);
    const P = buildProfile(profile, resume?.parsed, source);
    const out = { frame: location.hostname, filled: 0, notes: [] };

    if (globalThis.JAWorkday && globalThis.JAWorkday.applies(doc)) {
      const wd = await globalThis.JAWorkday.run(doc, resume?.parsed || {}, P, { overwrite, replaceDesc });
      out.filled += wd.filled;
      out.notes.push(...wd.notes);
    }

    markSelects(doc);
    // The resume goes in first: many sites read it and fill boxes themselves. Whatever they filled is a guess,
    // checked against your info and corrected (even with Overwrite off). Boxes you typed in yourself are never touched.
    const before = new Map(guessable(doc).map((el) => [el, shownValue(el)]));
    const att = attachResume(doc, resume, overwrite);
    if (att && att.status === 'filled') {
      await sleep(2500);
      markSelects(doc);
      for (const el of guessable(doc)) {
        const was = before.has(el) ? before.get(el) : '';
        const now = shownValue(el);
        if (!was && now && el.dataset.jaTouched !== '1') { el.dataset.jaGuess = '1'; el.dataset.jaGuessWas = now; }
      }
    }
    markPresets(doc);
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

    // Site guesses that now say something else (your info wins)
    out.corrections = [];
    for (const el of doc.querySelectorAll('[data-ja-guess="1"]')) {
      const now = shownValue(el), was = el.dataset.jaGuessWas || '';
      if (now && was && norm(now) !== norm(was)) out.corrections.push({ label: cleanLabel(questionOf(el)), from: was, to: now });
    }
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
    run, check: () => { deepen(document); return { required: requiredStats(document, false), checklist: checklist(document) }; }, fixField, nextPage, siteButtons,
    buildProfile, answerFor, pickIndex, questionOf, ownText, setVal, fillCombo, comboHasValue, clickLikeUser,
    key, mark, sleep, visible, isRequired, shadowRoots, deepen, requiredStats, attrsOf, optText, checklist, learn, formatBullets, matchJobs, sameCompany,
  };
})();
