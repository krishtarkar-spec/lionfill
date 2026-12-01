// Shared helpers used by the popup, the tracker page and the in-page filler.
(() => {
  if (globalThis.JobUtil && globalThis.JobUtil.__load === (globalThis.__jaLoad || 'static')) return;

  const norm = (s) =>
    String(s || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([a-zA-Z])(\d)/g, '$1 $2')
      .replace(/[_\-\[\]\.\/:()*?,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  // Works out a stable ID for a job so the same posting is recognised again,
  // even when the form sits in a Greenhouse iframe on a company site.
  function jobInfo(href, doc) {
    let u;
    try { u = new URL(href); } catch { return { key: String(href), jobId: '', company: '', title: '' }; }
    const host = u.hostname.replace(/^www\./, '');
    const p = u.searchParams;
    const seg = u.pathname.split('/').filter(Boolean);
    let jobId = '', company = '', key = '';

    if (p.get('gh_jid') || /greenhouse\.io$/.test(host)) {
      jobId = p.get('gh_jid') || p.get('token') || (u.pathname.match(/jobs\/(\d+)/) || [])[1] || '';
      if (/greenhouse\.io$/.test(host)) company = p.get('for') || (seg[0] !== 'embed' ? seg[0] : '') || '';
      if (jobId) key = 'gh|' + jobId;
    } else if (/lever\.co$/.test(host)) {
      company = seg[0] || ''; jobId = seg[1] || '';
      if (jobId) key = 'lever|' + jobId;
    } else if (/ashbyhq\.com$/.test(host)) {
      company = seg[0] || ''; jobId = seg[1] || '';
      if (jobId) key = 'ashby|' + jobId;
    } else if (/myworkdayjobs\.com$|myworkdaysite\.com$/.test(host)) {
      company = host.split('.')[0];
      jobId = (u.pathname.match(/_([A-Za-z]{0,6}-?\d[\w-]*)(?:\/|$)/) || [])[1] || '';
      if (jobId) key = 'wd|' + company + '|' + jobId;
    } else if (/smartrecruiters\.com$/.test(host)) {
      company = seg[0] || ''; jobId = (seg[1] || '').split('-')[0];
      if (jobId) key = 'sr|' + jobId;
    }
    if (!key) key = host + u.pathname.replace(/\/(apply|application)\/?$/i, '').replace(/\/$/, '');

    let title = '';
    if (doc) {
      const meta = (n) => doc.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content || '';
      company = company || meta('og:site_name');
      if (!company) company = ((doc.title || '').match(/application for .+? at (.+?)\s*$/i) || [])[1] || '';
      const h1 = doc.querySelector('h1')?.innerText?.trim() || '';
      title = (h1.length > 2 && h1.length < 140 ? h1 : '') || meta('og:title') || doc.title || '';
    }
    if (!company) company = host.split('.').slice(-2, -1)[0] || host;
    company = company.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return { key: key.toLowerCase(), jobId, company, title: title.trim().slice(0, 160), url: href };
  }

  function toCSV(rows) {
    const cols = ['date', 'company', 'title', 'jobId', 'resume', 'status', 'url'];
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  }

  globalThis.JobUtil = { __load: globalThis.__jaLoad || 'static', norm, jobInfo, toCSV };
})();
