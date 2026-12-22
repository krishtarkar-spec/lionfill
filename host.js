// Runs in every frame: answers fill / check / fix / next requests.
// In the top frame it also docks the side panel and watches for job postings, new pages and Submit.
(() => {
  const LOAD = globalThis.__jaLoad || 'static';
  if (globalThis.__jaHost === LOAD) return;
  globalThis.__jaHost = LOAD;
  const TOP = window.top === window;
  // After Lionfill is updated or reloaded, the copy still running in tabs that were already open is cut off.
  // It then stops quietly instead of logging "Extension context invalidated".
  let dead = false;
  const alive = () => { if (dead) return false; try { if (chrome.runtime && chrome.runtime.id) return true; } catch {} dead = true; return false; };
  const send = (m) => { if (!alive()) return Promise.resolve(null); try { return chrome.runtime.sendMessage(m).catch(() => null); } catch { dead = true; return Promise.resolve(null); } };
  // A panel left behind by the previous version of the extension no longer works: remove it
  if (TOP) document.querySelectorAll('#ja-autofill-host').forEach((e) => e.remove());

  // ---------- Banking, government, health and payment accounts: never filled ----------
  const ATS_HOSTS = /myworkdayjobs\.com$|myworkdaysite\.com$|greenhouse\.io$|lever\.co$|ashbyhq\.com$|smartrecruiters\.com$|icims\.com$|taleo\.net$|successfactors\.(com|eu)$|sapsf\.(com|eu|cn)$|jobvite\.com$|workable\.com$|bamboohr\.com$|breezy\.hr$|recruitee\.com$|applytojob\.com$|rippling\.com$|dover\.com$|paylocity\.com$|ultipro\.com$|ukg\.net$|adp\.com$|oraclecloud\.com$|teamtailor\.com$|pinpointhq\.com$|gem\.com$/;
  const PRIVATE_HOSTS = /(^|\.)(chase|wellsfargo|bankofamerica|citi|citibank|capitalone|usbank|pnc|tdbank|ally|schwab|fidelity|vanguard|robinhood|paypal|venmo|americanexpress|discover|sofi|chime|coinbase|zelle|irs|ssa|login\.gov|id\.me|mychart|healthcare|anthem|aetna|cigna|kaiserpermanente|unitedhealthcare|etrade|merrilledge|navyfederal|synchronybank|marcus)\.(com|gov|org|me)$|\.gov$|\.mil$|bank|banking|creditunion|\bfcu\b|mychart/i;
  function isPrivateHost(h) {
    h = String(h || '').toLowerCase();
    if (!h) return false;
    // Job sites stay allowed, even a bank's own careers site (jobs.chase.com, bankofamerica.wd1.myworkdayjobs.com, usajobs.gov)
    if (ATS_HOSTS.test(h) || /(^|\.)(careers?|jobs|recruiting|talent|apply|hiring)[.-]/.test(h) || /(^|\.)usajobs\.gov$/.test(h)) return false;
    return PRIVATE_HOSTS.test(h);
  }
  const topHost = () => { try { if (window.top === window) return location.hostname; const a = location.ancestorOrigins; return a && a.length ? new URL(a[a.length - 1]).hostname : ''; } catch { return ''; } };
  // A careers section on the bank's own site (bank.com/careers/...) is a job site too, and so is an
  // application form from a job site embedded in it (Greenhouse, Workday…)
  const careersPath = () => /\/(careers?|jobs?|job-search|apply|join-us|opportunities)(\/|$|\?)/i.test(location.pathname);
  const PRIVATE = () => {
    if (window.top === window) return isPrivateHost(location.hostname) && !careersPath();
    if (isPrivateHost(location.hostname)) return true;
    return !ATS_HOSTS.test(location.hostname) && isPrivateHost(topHost());
  };

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    const F = globalThis.JAFill;
    if (PRIVATE() && /^ja-(fill|fix|next|start|learn)$/.test(msg.type)) { reply(msg.type === 'ja-fill' ? { frame: location.hostname, filled: 0, blocked: true, notes: [] } : null); return; }
    if (msg.type === 'ja-fill') {
      F.run(msg.payload).then(reply, (e) => reply({ frame: location.hostname, filled: 0, notes: ['Error: ' + e.message] }));
      return true;
    }
    if (msg.type === 'ja-check') { try { reply(F.check()); } catch { reply(null); } return; }
    if (msg.type === 'ja-fix') { F.fixField(msg.fid, msg.value).then(reply, () => reply(null)); return true; }
    if (msg.type === 'ja-next') {
      const r = F.nextPage();
      reply(r.none ? null : r); // frames without a Next button stay quiet
      return;
    }
    if (msg.type === 'ja-start') { reply(startApply()); return; }
    if (msg.type === 'ja-learn') {
      try { reply(F.learn(msg.payload.profile, msg.payload.parsed, msg.payload.custom)); } catch { reply([]); }
      return;
    }
    if (!TOP) return;
    if (msg.type === 'ja-toggle') { togglePanel(); reply(true); }
    if (msg.type === 'ja-shortcut') { openPanel(); setTimeout(() => post({ ja: 'autofill' }), 600); reply(true); }
    if (msg.type === 'ja-pageinfo') { reply(pageInfo()); }
    if (msg.type === 'ja-ask') { showAsk(msg.draft); reply(true); }
    if (msg.type === 'ja-saved') { try { sessionStorage.removeItem('ja-app'); } catch {} applying = false; if (!frame && !userMinimized()) openPanel(); if (frame) post({ ja: 'saved', saved: msg.saved }); reply(true); }
  });

  // LinkedIn Easy Apply and Indeed Apply: Lionfill doesn't fill these, it only saves them to your list
  const QUICK = /(^|\.)linkedin\.com$/.test(location.hostname) ? 'LinkedIn' : /(^|\.)indeed\.com$/.test(location.hostname) ? 'Indeed' : '';
  const quickInfo = () => {
    const info = TOP ? pageInfo() : { url: location.href };
    info.quickApply = QUICK;
    if (QUICK === 'LinkedIn') {
      const dlg = document.querySelector('.jobs-easy-apply-modal,[data-test-modal][role=dialog],.artdeco-modal[role=dialog]');
      const t = dlg ? dlg.innerText : '';
      const co = (t.match(/(?:sent to|apply to)\s+([^\n!]{2,80})/i) || [])[1];
      if (co && !info.company) info.company = co.trim();
      const id = new URL(location.href).searchParams.get('currentJobId') || (location.pathname.match(/\/jobs\/view\/(\d+)/) || [])[1];
      if (id) info.url = `https://www.linkedin.com/jobs/view/${id}/`;
    }
    return info;
  };

  // ---------- Log the application when you click Submit yourself ----------
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('button,input[type=submit],[role="button"]');
    if (!b || b.closest('#ja-autofill-host')) return;
    const t = (b.innerText || b.value || b.getAttribute('aria-label') || '').trim().toLowerCase();
    if (/^(submit|submit application|submit my application|send application|complete application|finish and submit|submit your application)$/.test(t)) {
      if (QUICK) {
        // Easy Apply's Submit sits in LinkedIn's pop-up; Indeed Apply has its own page
        if (QUICK === 'LinkedIn' && !b.closest('[role=dialog],.artdeco-modal,.jobs-easy-apply-modal')) return;
        send({ type: 'logApplication', info: quickInfo() }).catch(() => {});
        return;
      }
      // Only job applications count: a page we know is an application, or an embedded form with real questions
      const formLike = () => [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]),select,textarea')].filter((el) => el.offsetParent !== null).length >= 3 || !!document.querySelector('input[type=file]');
      const info = TOP ? pageInfo() : { url: location.href, frameApp: formLike() };
      send({ type: 'logApplication', info }).catch(() => {});
    }
  }, true);

  // ---------- "Thank you for applying" on the page (any frame) ----------
  // After Lionfill filled a form, these messages mean the application went through: ask "Did you apply?"
  const DONE_RE = /thank(s| you)[^.!\n]{0,40} for (applying|your application|submitting your application)|application (has been |was |is )?(successfully )?(submitted|received)|we('ve| have) (successfully )?received your application|your application (has been|was) (successfully )?(submitted|received|sent)|your application was sent to|^application sent$/im;
  let doneSent = '';
  function checkDone() {
    if (!document.body) return;
    if (QUICK) {
      // LinkedIn shows "Your application was sent to …" in a pop-up; Indeed shows "Your application has been submitted"
      const box = QUICK === 'LinkedIn' ? [...document.querySelectorAll('[role=dialog],.artdeco-modal')].map((d) => d.innerText).join('\n') : (document.body.innerText || '').slice(0, 6000);
      const mq = box.match(DONE_RE);
      const kq = location.href.split('#')[0] + '|' + (mq ? mq[0] : '');
      if (!mq || doneSent === kq) return;
      doneSent = kq;
      send({ type: 'confirmSeen', info: quickInfo() }).catch(() => {});
      return;
    }
    const formish = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea')].filter((el) => el.offsetParent !== null && !el.closest('#ja-autofill-host')).length;
    if (formish > 3) return; // still a form, not a confirmation page
    // A step of a multi-step form (Eightfold and others) still has Next / Continue / Submit: not finished yet
    const stepBtn = [...document.querySelectorAll('button,input[type=submit],a[role="button"],[role="button"]')].some((b) => b.offsetParent !== null && !b.closest('#ja-autofill-host') && /^(next|continue|save and continue|submit|submit application|review and submit)$/i.test((b.innerText || b.value || '').trim()));
    if (stepBtn) return;
    const text = (document.body.innerText || '').slice(0, 6000);
    const m = text.match(DONE_RE);
    const key = location.href.split('#')[0];
    if (!m || doneSent === key) return;
    doneSent = key;
    try { window.top.sessionStorage.removeItem('ja-app'); } catch {} try { sessionStorage.removeItem('ja-app'); } catch {}
    send({ type: 'confirmSeen', info: { url: location.href, title: document.title, phrase: m[0] } }).catch(() => {});
  }
  let doneTimer = null;
  const doneSchedule = () => { if (!alive()) return; if (!doneTimer) doneTimer = setTimeout(() => { doneTimer = null; checkDone(); }, 1200); };
  new MutationObserver(doneSchedule).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  doneSchedule();

  if (!TOP) return;

  // ---------- Docked panel ----------
  const EXT_ORIGIN = new URL(chrome.runtime.getURL('')).origin;
  const W = 380;
  let host = null, frame = null, tab = null, root = null, docked = false, panelReady = false;
  // Secret for this tab's panel: only a panel holding it can act. Websites can't read it (it lives in this script's own world).
  const TOKEN = (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''));
  const registered = send({ type: 'panelToken', token: TOKEN }).catch(() => {});

  function build() {
    host = document.createElement('div');
    host.id = 'ja-autofill-host';
    host.style.cssText = 'all:initial;position:fixed;top:0;right:0;height:100vh;z-index:2147483646;';
    root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        iframe{width:${W}px;height:100vh;border:0;border-left:1px solid #d6d3d1;background:#fff;display:block;box-shadow:-6px 0 24px rgba(0,0,0,.08)}
        iframe.in{animation:slide .3s ease-out}@keyframes slide{from{transform:translateX(100%)}to{transform:none}}
        .tab{display:none;position:fixed;right:12px;top:140px;font:13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;color:#111827}
        .logo{width:48px;height:48px;border-radius:50%;border:0;background:#fff;box-shadow:0 4px 16px rgba(0,0,0,.25);cursor:pointer;display:grid;place-items:center;padding:0}
        .logo:hover{box-shadow:0 0 0 3px #F34E01,0 4px 16px rgba(0,0,0,.25)}
        .logo img{width:34px;height:34px}
        .x{position:absolute;top:-6px;left:-6px;width:20px;height:20px;border-radius:50%;border:0;background:#374151;color:#fff;font:700 12px/20px system-ui,sans-serif;cursor:pointer;padding:0;opacity:0;transition:opacity .15s}
        .tab:hover .x,.x:focus-visible,.tab.menu-open .x{opacity:1}
        .x:hover{background:#DC2626}
        .menu{display:none;position:absolute;right:58px;top:-4px;width:240px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:8px}
        .tab.menu-open .menu{display:block}
        .menu b{display:block;padding:4px 8px 6px;font-size:13px}
        .menu button{display:block;width:100%;text-align:left;border:0;background:none;padding:8px;border-radius:8px;font:inherit;color:inherit;cursor:pointer}
        .menu button:hover{background:#fff1ea;color:#d94400}
        .ask{display:none;position:absolute;right:58px;top:-4px;width:300px;background:#fff;border:1px solid #fbc4a8;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:14px;font:13.5px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#111827}
        .tab.asking .ask{display:block}
        .ask h4{margin:0 0 8px;font-size:15px}
        .ask label{display:block;font-size:12px;color:#6b7280;margin-top:8px}
        .ask input{box-sizing:border-box;width:100%;padding:7px 9px;border:1px solid #d1d5db;border-radius:8px;font:inherit;color:inherit;background:#fff}
        .ask .meta{font-size:12px;color:#6b7280;margin-top:8px}
        .ask .tg{font-size:11px;font-weight:700;border-radius:99px;padding:1px 7px;margin-left:4px;background:#fff1ea;color:#d94400}
        .ask .tg.t{background:#ede9fe;color:#5b21b6}
        .ask .row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
        .ask .yes{border:0;border-radius:10px;background:#F34E01;color:#fff;font-weight:700;padding:9px;cursor:pointer;font:inherit;font-weight:700}
        .ask .no{border:1px solid #fbc4a8;border-radius:10px;background:#fff;color:#d94400;padding:9px;cursor:pointer;font:inherit;font-weight:600}
        .ask .done{color:#065f46}
        .menu .cancel{color:#6b7280;border-top:1px solid #f3f4f6;margin-top:4px;border-radius:0 0 8px 8px}
        @media (prefers-reduced-motion: reduce){iframe.in{animation:none}}
      </style>
      <iframe title="Lionfill"></iframe>
      <div class="tab">
        <button class="logo" title="Open Lionfill" aria-label="Open Lionfill"><img src="${chrome.runtime.getURL('icons/icon48.png')}" alt=""></button>
        <button class="x" title="Hide" aria-label="Hide Lionfill">×</button>
        <div class="menu" role="menu">
          <b>Hide Lionfill</b>
          <button data-hide="tab">On this tab until I refresh</button>
          <button data-hide="site">On this site, always</button>
          <button data-hide="restart">Everywhere until Chrome restarts</button>
          <button data-hide="icon">Everywhere until I click the extension</button>
          <button class="cancel" data-hide="">Cancel</button>
        </div>
        <div class="ask" role="dialog" aria-label="Did you apply?"></div>
      </div>`;
    frame = root.querySelector('iframe');
    tab = root.querySelector('.tab');
    registered.then(() => { frame.src = chrome.runtime.getURL('panel.html') + '#t=' + TOKEN; });
    root.querySelector('.logo').onclick = () => setMin(false);
    root.querySelector('.x').onclick = (e) => { e.stopPropagation(); tab.classList.toggle('menu-open'); };
    root.querySelectorAll('[data-hide]').forEach((b) => { b.onclick = () => { tab.classList.remove('menu-open'); if (b.dataset.hide) hideFor(b.dataset.hide); }; });
    document.documentElement.appendChild(host);
  }

  // Push the page over so the panel covers nothing
  function dock(on) {
    const h = document.documentElement;
    if (on && !docked) {
      h.dataset.jaMr = h.style.marginRight || '';
      h.style.transition = 'margin-right .3s ease-out';
      h.style.marginRight = W + 'px';
      docked = true;
    } else if (!on && docked) {
      h.style.marginRight = h.dataset.jaMr || '';
      docked = false;
    }
  }

  function setMin(min) {
    if (!host) return;
    frame.style.display = min ? 'none' : 'block';
    tab.style.display = min ? 'block' : 'none';
    if (!min) tab.classList.remove('menu-open');
    dock(!min);
    if (!min) { frame.classList.remove('in'); void frame.offsetWidth; frame.classList.add('in'); }
    try { sessionStorage.setItem('ja-min', min ? '1' : ''); } catch {}
  }

  // Some sites (React/Remix pages like the new Greenhouse boards) wipe out elements they didn't create.
  // Put the panel back if that happened.
  function attach() {
    if (host && !host.isConnected) { panelReady = false; document.documentElement.appendChild(host); }
    if (docked && document.documentElement.style.marginRight !== W + 'px') document.documentElement.style.marginRight = W + 'px';
  }

  // ---------- "Did you apply to this role?" ----------
  function showAsk(d) {
    if (!d) return;
    if (!host) build();
    attach();
    host.style.display = 'block';
    const panelOpen = frame.style.display === 'block' && panelReady;
    if (panelOpen) { post({ ja: 'ask', draft: d }); return; }
    // The panel was open during the application (not closed by the person): keep it open here and ask inside it
    if (!userMinimized()) { setMin(false); post({ ja: 'ask', draft: d }); return; }
    // Panel closed: show the question next to the logo
    setMin(true);
    const box = root.querySelector('.ask');
    const tag = d.resumeKind === 'tailored' ? '<span class="tg t">Tailored</span>' : '<span class="tg">Base</span>';
    box.innerHTML = `<h4>Did you apply to this role?</h4>
      <label>Role</label><input class="r">
      <label>Company</label><input class="c">
      <div class="meta">Found on: <b></b> · Resume: <span class="rn"></span> ${tag}</div>
      <div class="row"><button class="yes">Yes, save it</button><button class="no">No</button></div>`;
    box.querySelector('.r').value = d.title || '';
    box.querySelector('.c').value = d.company || '';
    box.querySelector('.meta b').textContent = d.source || 'Company site';
    box.querySelector('.rn').textContent = d.resume || '';
    tab.classList.add('asking');
    const answer = async (yes) => {
      const e = await send({ type: 'answerApply', yes, title: box.querySelector('.r').value, company: box.querySelector('.c').value }).catch(() => null);
      if (!yes) { tab.classList.remove('asking'); return; }
      box.innerHTML = '<div class="done"></div>';
      box.querySelector('.done').textContent = `✅ Saved to your applications: ${e?.title || ''}${e?.company ? ' at ' + e.company : ''}.`;
      setTimeout(() => tab.classList.remove('asking'), 3500);
    };
    box.querySelector('.yes').onclick = () => answer(true);
    box.querySelector('.no').onclick = () => answer(false);
  }

  // ---------- Hiding (the × on the logo) ----------
  let hiddenTab = false;
  async function hideFor(mode) {
    if (mode === 'tab') hiddenTab = true;
    else await send({ type: 'setHide', mode, site: location.hostname }).catch(() => {});
    if (host) host.style.display = 'none';
    dock(false);
  }
  async function isHidden() {
    if (hiddenTab) return true;
    const r = await send({ type: 'hideState', site: location.hostname }).catch(() => null);
    return !!(r && r.hidden);
  }

  const userMinimized = () => { try { return !!sessionStorage.getItem('ja-min'); } catch { return false; } };
  function openPanel() {
    hiddenTab = false;
    if (!host) build();
    attach();
    host.style.display = 'block';
    setMin(false);
  }

  function togglePanel() {
    attach();
    if (!host || host.style.display === 'none') return openPanel();
    if (frame.style.display === 'none') return setMin(false);
    setMin(true);
  }

  // Only talk to the panel once it has loaded (before that the frame is still a blank page on the site's origin)
  const queued = [];
  function post(m) {
    if (!panelReady) { if (m.ja !== 'page') queued.push(m); return; }
    try { frame?.contentWindow?.postMessage({ ...m, t: TOKEN }, EXT_ORIGIN); } catch {}
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== EXT_ORIGIN || !frame || e.source !== frame.contentWindow) return;
    const d = e.data || {};
    if (d.ja === 'minimize') setMin(true);
    if (d.ja === 'ready') { panelReady = true; post({ ja: 'page', info: pageInfo() }); queued.splice(0).forEach(post); }
    if (d.ja === 'scrollTo') {
      const el = document.querySelector(`[data-ja-id="${CSS.escape(String(d.fid))}"]`);
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); try { el.focus({ preventScroll: true }); } catch {} }
    }
  });

  // ---------- Start application: the site's own Apply button ----------
  function startApply() {
    // LinkedIn and Indeed apply buttons are skipped: their own Easy Apply is not a company application
    if (/(^|\.)(linkedin|indeed)\.com$/.test(location.hostname)) return { skipped: 'board' };
    const re = /^(apply|apply now|apply for this job|apply for this position|apply for this role|apply to this job|apply on company site|apply on company website|start application|start your application|i'?m interested)$/i;
    const btn = [...document.querySelectorAll('a,button,[role="button"],input[type=submit],input[type=button]')]
      .filter((b) => vis(b) && !b.closest('#ja-autofill-host') && !/linkedin|indeed|easy apply|quick apply|with linkedin|with indeed/i.test((b.innerText || b.value || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.href || '')))
      .find((b) => re.test((b.innerText || b.value || b.getAttribute('aria-label') || '').trim()));
    if (!btn) return null;
    const label = (btn.innerText || btn.value || 'Apply').trim();
    btn.click();
    return { clicked: label };
  }

  // ---------- What kind of page is this? ----------
  const ATS = ATS_HOSTS;
  const BOARDS = /(^|\.)linkedin\.com$|(^|\.)indeed\.com$|(^|\.)glassdoor\.(com|co\.\w+)$|joinhandshake\.com$|jobright\.ai$|ziprecruiter\.com$|dice\.com$|wellfound\.com$|builtin\w*\.com$|simplify\.jobs$|monster\.com$|careerbuilder\.com$|otta\.com$|welcometothejungle\.com$|hiring\.cafe$/;
  const vis = (el) => el && (el.offsetParent !== null || el.getClientRects().length);

  function jobPosting() {
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(s.textContent);
        const list = [].concat(data['@graph'] || data);
        const jp = list.find((x) => x && (x['@type'] === 'JobPosting' || (Array.isArray(x['@type']) && x['@type'].includes('JobPosting'))));
        if (jp) return { title: jp.title || '', company: (jp.hiringOrganization && (jp.hiringOrganization.name || jp.hiringOrganization)) || '' };
      } catch {}
    }
    return null;
  }

  function looksLikePosting() {
    if (jobPosting()) return true;
    const apply = [...document.querySelectorAll('a,button,[role="button"]')].some((b) => vis(b) &&
      /^(apply|apply now|easy apply|apply for this job|apply for this position|apply on company site|apply on company website|i'?m interested|start application)$/i.test((b.innerText || b.getAttribute('aria-label') || '').trim()));
    if (!apply) return false;
    const text = (document.body?.innerText || '').slice(0, 20000);
    return text.length > 800 && /responsibilit|qualification|requirements|what you('|’)ll do|about the (role|job)|job description|what you('|’)ll bring|who you are/i.test(text);
  }

  // Visible fields inside open shadow roots (web-component forms such as SmartRecruiters' One Click)
  function shadowFields() {
    const out = [];
    const walk = (root) => { for (const e of root.querySelectorAll('*')) if (e.shadowRoot) { out.push(...e.shadowRoot.querySelectorAll('input:not([type=hidden]),select,textarea')); walk(e.shadowRoot); } };
    try { walk(document); } catch {}
    return out.filter(vis);
  }

  function looksLikeApplication() {
    const sh = shadowFields();
    if (sh.length >= 3 && sh.some((e) => e.type === 'email' || e.type === 'file' || /mail/i.test((e.name || '') + (e.id || '') + (e.getAttribute('autocomplete') || '')))) return true;
    const fileInput = !!document.querySelector('input[type=file]');
    const email = [...document.querySelectorAll('input[type=email],input[name*=email i],input[id*=email i],input[autocomplete=email]')].some(vis);
    const textCount = [...document.querySelectorAll('input[type=text],input:not([type]),input[type=email],input[type=tel],select,textarea,button[aria-haspopup="listbox"]')].filter(vis).length;
    const atsApply = ATS.test(location.hostname) && /apply|application|candidate|oneclick/i.test(location.href);
    // SuccessFactors: the application and the Candidate Profile it asks you to complete ("Career Opportunities: My Profile")
    const sfProfile = /successfactors\.(com|eu)$|sapsf\.(com|eu|cn)$/.test(location.hostname) && (/my profile|candidate profile|apply|application/i.test(document.title) || (/career_ns=(profile|job_application|candidate)|candidate/i.test(location.href) && (email || fileInput))) && textCount >= 2;
    const workday = !!document.querySelector('[data-automation-id="applyFlowPage"],[data-automation-id="progressBar"],[id^="workExperience-"]');
    const embedded = !!document.querySelector('iframe#grnhse_iframe,iframe[src*="greenhouse.io"],iframe[src*="lever.co"],iframe[src*="ashbyhq.com"],iframe[src*="smartrecruiters.com"],iframe[src*="icims.com"],iframe[src*="workable.com"]');
    return workday || embedded || sfProfile || (atsApply && textCount >= 2) || (fileInput && email && textCount >= 3) || (textCount >= 4 && /apply|application/i.test(location.href + document.title));
  }

  // Fields a person would fill (no search boxes, newsletters, passwords or buttons)
  function fillable() {
    return [...document.querySelectorAll('input,select,textarea')].filter((el) => {
      const t = (el.type || '').toLowerCase();
      if (/^(hidden|submit|button|image|reset|password|search|file)$/.test(t) || el.closest('#ja-autofill-host')) return false;
      if (el.getAttribute('role') === 'searchbox' || /search|query|^q$|newsletter|subscribe|coupon|promo/i.test((el.name || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.placeholder || ''))) return false;
      return vis(el);
    });
  }
  const passwordShown = () => [...document.querySelectorAll('input[type=password]')].some(vis);
  const stepButtons = () => [...document.querySelectorAll('button,input[type=submit],a[role="button"],[role="button"]')].some((b) => vis(b) && !b.closest('#ja-autofill-host') && /^(next|continue|save and continue|review|review and submit|submit|submit application)$/i.test((b.innerText || b.value || '').trim()));
  let applying = false;   // this tab came here from a job posting or application (told by Lionfill's background)

  // What kind of page this is. Lionfill opens by itself only on job postings, applications and the sign-in
  // pages that are part of applying; everywhere else it waits for a click on its icon.
  // Once a tab is in an application, every later step counts until it is submitted.
  function pageKind() {
    if (PRIVATE()) return 'private';
    let inApp = false;
    try { inApp = sessionStorage.getItem('ja-app') === location.hostname; } catch {}
    const nFill = fillable().length;
    // A sign-in or create-account page: part of applying only on a job site or right after Apply
    if (passwordShown() && nFill < 4) return (ATS.test(location.hostname) || applying || inApp) ? 'signin' : 'other';
    if (looksLikeApplication()) { try { sessionStorage.setItem('ja-app', location.hostname); } catch {} return 'application'; }
    if (looksLikePosting()) return 'posting';
    // Workday and others ask for the email first, password on the next screen
    const signTitle = /\b(sign ?in|log ?in|create (an |your )?account|sign ?up)\b/i.test(document.title + ' ' + [...document.querySelectorAll('h1,h2')].map((h) => h.textContent).join(' '));
    if (signTitle && nFill > 0 && nFill < 3 && (ATS.test(location.hostname) || applying)) return 'signin';
    if (inApp && (nFill > 0 || [...document.querySelectorAll('button[aria-haspopup="listbox"]')].some(vis) || stepButtons())) return 'application';
    return 'other';
  }

  // Which form fields are on screen now: lets the panel tell a new page from the same page growing
  function fieldKeys() {
    const out = [];
    for (const el of document.querySelectorAll('input,select,textarea,button[aria-haspopup="listbox"]')) {
      if (el.closest('#ja-autofill-host') || !vis(el) || /^(hidden|submit|button|image|reset)$/i.test(el.type || '')) continue;
      const k = el.id || el.name || el.getAttribute('aria-label') || el.getAttribute('data-automation-id') || '';
      if (k) out.push(k.slice(0, 80));
      if (out.length >= 150) break;
    }
    return out;
  }

  function pageInfo() {
    const jp = jobPosting();
    const base = globalThis.JobUtil.jobInfo(location.href, document);
    const header = document.querySelector('[data-automation-id="pageHeaderText"],[data-automation-id="jobPostingHeader"]');
    // Job boards show the role and company in their own header (LinkedIn, Indeed, Glassdoor, Handshake)
    const pick = (sel) => { const e = document.querySelector(sel); const t = e && vis(e) ? e.innerText.trim().split('\n')[0] : ''; return t.length > 1 && t.length < 140 ? t : ''; };
    const boardTitle = pick('.job-details-jobs-unified-top-card__job-title,.jobs-unified-top-card__job-title,.top-card-layout__title,[data-testid="jobsearch-JobInfoHeader-title"],[data-testid="vj-job-title"],h1.jobsearch-JobInfoHeader-title,[data-test="job-title"],[data-hook="job-title"]');
    const boardCo = pick('.job-details-jobs-unified-top-card__company-name,.jobs-unified-top-card__company-name,.topcard__org-name-link,[data-testid="inlineHeader-companyName"],[data-company-name="true"],[data-testid="company-info-metadata"],[data-test="employer-name"],[data-hook="employer-name"]');
    // LinkedIn's new jobs page has no fixed labels, but its tab title is "Role | Company | LinkedIn"
    let liTitle = '', liCo = '';
    if (/(^|\.)linkedin\.com$/.test(location.hostname)) {
      const parts = document.title.replace(/^\(\d+\)\s*/, '').split(' | ');
      if (parts.length >= 3 && /linkedin/i.test(parts[parts.length - 1])) { liTitle = parts[0].trim(); liCo = parts[1].trim(); }
    }
    return {
      kind: pageKind(),
      title: (jp && jp.title) || liTitle || boardTitle || base.title || '',
      company: (jp && jp.company) || liCo || boardCo || base.company || '',
      step: header ? header.innerText.trim() : '',
      fields: fieldKeys(),
      url: location.href,
      board: BOARDS.test(location.hostname),
      nFields: fillable().length,
    };
  }

  // ---------- Open automatically, and notice new pages ----------
  let shown = false, lastSig = '';
  function signature() {
    const step = document.querySelector('[data-automation-id="pageHeaderText"],[data-automation-id="progressBar"] [aria-current="step"],h1,h2');
    const n = [...document.querySelectorAll('input,select,textarea,button[aria-haspopup="listbox"]')].filter(vis).length;
    return location.pathname + location.search + '|' + (step ? step.innerText.trim().slice(0, 60) : '') + '|' + Math.round(n / 3);
  }

  let ctxAt = 0;
  async function check() {
    attach();
    // Ask (at most every few seconds) whether this tab is in the middle of applying
    if (Date.now() - ctxAt > 4000) {
      ctxAt = Date.now();
      const c = await send({ type: 'jobContext' }).catch(() => null);
      applying = !!(c && c.applyAt && Date.now() - c.applyAt < 2 * 3600000);
    }
    const kind = pageKind();
    if ((kind === 'application' || kind === 'posting' || kind === 'signin') && !shown) {
      const hidden = await isHidden();
      const { settings = {} } = await chrome.storage.local.get('settings');
      if (hidden) shown = true;
      let minimized = false;
      try { minimized = !!sessionStorage.getItem('ja-min'); } catch {}
      if (!shown && settings.autoOpen !== false) {
        shown = true;
        if (!host) build();
        host.style.display = 'block';
        setMin(minimized);
      }
    }
    const sig = signature();
    if (sig !== lastSig) {
      lastSig = sig;
      send({ type: 'pageSeen', info: pageInfo() }).catch(() => {});
      post({ ja: 'page', info: pageInfo() });
    }
  }

  let timer = null, lastUrl = location.href;
  const schedule = () => { if (!alive()) return; if (!timer) timer = setTimeout(() => { timer = null; check(); }, 900); };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => { if (location.href !== lastUrl) { lastUrl = location.href; schedule(); } }, 800);
  check();
  // Came here right after clicking Submit (e.g. a "Thank you" page)? Ask then.
  setTimeout(async () => { const d = await send({ type: 'pendingApply' }).catch(() => null); if (d) showAsk(d); }, 1200);

})();
