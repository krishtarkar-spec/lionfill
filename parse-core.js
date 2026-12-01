// Rule-based resume reader. Turns resume lines into contact, experience,
// education and skills. Tuned to the "Title | Company | Location ... Dates" layout.
// Each line: { text, segs: [string], x: number|null, bullet: boolean }

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ONE_DATE = `(?:${MON}\\s*,?\\s*\\d{4}|\\d{1,2}\\s*\\/\\s*\\d{4}|\\d{4})`;
const END_DATE = `(?:${ONE_DATE}|present|current|now|ongoing)`;
const RANGE_RE = new RegExp(`(${ONE_DATE})\\s*(?:-|–|—|to|until)\\s*(${END_DATE})`, 'i');
const SINGLE_RE = new RegExp(`(?:expected|anticipated|graduat\\w*)?\\s*(${MON}\\s*,?\\s*\\d{4}|\\d{1,2}\\s*\\/\\s*\\d{4})`, 'i');

const BULLET_RE = /^[•●▪■◦‣⁃∙➢►❖·*\-–]\s*/;

const SECTIONS = [
  ['experience', /^(professional |work |relevant |employment |career )?(experience|employment( history)?|work history|career history)$/],
  ['education', /^(education|academic background|education and certifications?|academics)$/],
  ['skills', /^(technical |core |key )?(skills|competencies|skills (and|&) tools|tools (and|&) technologies|technical proficiencies)$/],
  ['projects', /^(academic |personal |selected |key )?projects$/],
  ['summary', /^(professional )?(summary|profile|objective|about me)$/],
  ['other', /^(certifications?|leadership|volunteer(ing| experience)?|activities|awards|honors|publications|languages|interests|achievements|additional information)$/],
];

const ROLE_RE = /\b(analyst|engineer|manager|assistant|intern|associate|strategist|consultant|developer|specialist|lead|director|coordinator|representative|scientist|officer|executive|founder|co-founder|volunteer|administrator|architect|designer|researcher|fellow|trainee|advisor|marketing|sales|operations|head|president|vp|owner|tutor|teaching|research|student|ambassador|partner|programmer|technician|accountant|auditor|planner|buyer|recruiter)\b/i;
const SCHOOL_RE = /\b(university|college|institute|school|academy|polytechnic|iit|nit)\b/i;
const DEGREE_RE = /\b(master|bachelor|doctor|associate'?s?|diploma|high school|mba|bba|ph\.?\s?d|b\.?\s?tech|m\.?\s?tech|b\.?\s?com|m\.?\s?sc|b\.?\s?sc)\b|(?:^|[\s(])(m\.?\s?s|b\.?\s?s|b\.?\s?a|m\.?\s?a|b\.?\s?e)\.?(?=[\s,]|$)/i;
const LOC_RE = /^(remote|hybrid|on-?site|[A-Z][A-Za-z.' -]+,\s*(?:[A-Z]{2}|[A-Z][A-Za-z ]+)(?:\s*\((?:remote|hybrid)\))?)$/;
const GPA_RE = /\b(?:c?g\.?\s?p\.?\s?a|grade point average)\b\.?\s*[:\-]?\s*([0-4](?:\.\d{1,3})?)(?:\s*\/\s*[0-9.]+)?/i;

export function parseDate(s) {
  if (!s) return null;
  const t = s.trim().toLowerCase();
  if (/^(present|current|now|ongoing)$/.test(t)) return { present: true };
  let m = t.match(new RegExp(`^(${MON})\\s*,?\\s*(\\d{4})$`, 'i'));
  if (m) return { month: MONTHS[m[1].replace('.', '').slice(0, m[1].startsWith('sept') ? 4 : 3)] || MONTHS[m[1].slice(0, 3)], year: +m[2] };
  m = t.match(/^(\d{1,2})\s*\/\s*(\d{4})$/);
  if (m) return { month: +m[1], year: +m[2] };
  m = t.match(/^(\d{4})$/);
  if (m) return { year: +m[1] };
  return null;
}

function findDates(text) {
  const r = text.match(RANGE_RE);
  if (r) return { start: parseDate(r[1]), end: parseDate(r[2]), raw: r[0] };
  const s = text.match(SINGLE_RE);
  if (s) return { start: null, end: parseDate(s[1]), raw: s[0] };
  return null;
}

const clean = (s) => s.replace(/\s+/g, ' ').replace(/^[\s|,;:–—-]+|[\s|,;:–—-]+$/g, '').trim();

// Split header text into pieces on | • and spaced dashes
function pieces(segs) {
  return segs
    .flatMap((s) => s.split(/\s+[|•·]\s+|\s*\|\s*|\s+[–—]\s+|\s+-\s+/))
    .map(clean)
    .filter(Boolean);
}

function headingOf(line) {
  if (line.bullet) return null;
  const t = line.text.trim().replace(/[:\s]+$/, '').toLowerCase().replace(/\s+/g, ' ').replace(/&/g, 'and');
  if (t.length > 45) return null;
  for (const [name, re] of SECTIONS) if (re.test(t.replace(/\band\b/g, '&')) || re.test(t)) return name;
  return null;
}

function splitSections(lines) {
  const out = { header: [] };
  let cur = 'header';
  for (const l of lines) {
    const h = headingOf(l);
    if (h) { cur = h; out[cur] = out[cur] || []; continue; }
    (out[cur] = out[cur] || []).push(l);
  }
  return out;
}

function leftMargin(lines) {
  const xs = lines.map((l) => l.x).filter((x) => typeof x === 'number');
  return xs.length ? Math.min(...xs) : null;
}

// Group a section into entries: header lines followed by bullets.
function groupEntries(lines) {
  const margin = leftMargin(lines);
  const entries = [];
  let cur = null, inBullets = false;
  for (const l of lines) {
    if (l.bullet) {
      if (!cur) { cur = { head: [], bullets: [] }; entries.push(cur); }
      cur.bullets.push(l.text.replace(BULLET_RE, '').replace(/\s+/g, ' ').trim());
      inBullets = true;
      continue;
    }
    const indented = margin !== null && typeof l.x === 'number' && l.x > margin + 4;
    if (inBullets && cur && cur.bullets.length && indented && !RANGE_RE.test(l.text)) {
      cur.bullets[cur.bullets.length - 1] = joinWrap(cur.bullets[cur.bullets.length - 1], l.text);
      continue;
    }
    if (!cur || inBullets) { cur = { head: [], bullets: [] }; entries.push(cur); inBullets = false; }
    cur.head.push(l);
  }
  return entries;
}

function joinWrap(a, b) {
  b = b.trim();
  if (/-$/.test(a) && /^[a-z]/.test(b)) return a + b; // "suspected-" + "fraud"
  return a + ' ' + b;
}

function parseExperience(lines) {
  return groupEntries(lines)
    .map((e) => {
      const segs = e.head.flatMap((l) => l.segs);
      let dates = null;
      const rest = segs.map((s) => {
        const d = !dates && findDates(s);
        if (d && d.start) { dates = d; return s.replace(d.raw, ' '); }
        return s;
      });
      const parts = pieces(rest);
      let location = '';
      const left = [];
      for (const p of parts) {
        if (!location && LOC_RE.test(p) && !ROLE_RE.test(p)) location = p;
        else left.push(p);
      }
      let title = '', company = '';
      const ti = left.findIndex((p) => ROLE_RE.test(p));
      if (ti >= 0) {
        title = left[ti];
        company = left.find((p, i) => i !== ti) || '';
      } else {
        company = left[0] || '';
        title = left[1] || '';
      }
      return {
        title, company, location,
        start: dates?.start || null,
        end: dates?.end || null,
        current: !!dates?.end?.present,
        bullets: e.bullets.filter(Boolean),
      };
    })
    .filter((e) => e.title || e.company);
}

const DEGREE_LEVELS = [
  [/master|\bm\.?\s?s\b|\bm\.?\s?sc|\bmba\b|\bm\.?\s?a\b|m\.?\s?tech|m\.?\s?eng/i, "Master's Degree"],
  [/bachelor|\bb\.?\s?s\b|\bb\.?\s?sc|\bbba\b|\bb\.?\s?a\b|b\.?\s?tech|\bb\.?\s?e\b|b\.?\s?com/i, "Bachelor's Degree"],
  [/doctor|ph\.?\s?d/i, 'Doctorate'],
  [/associate/i, "Associate's Degree"],
  [/diploma|high school/i, 'High School Diploma'],
];

function splitDegree(text) {
  // "Master of Science in Business Analytics", "M.S. Business Intelligence and Analytics", "B.S., Economics"
  let t = clean(text);
  let m = t.match(/^(.*?\b(?:master|bachelor|doctor|associate)(?:'s)?(?:\s+of\s+[A-Z][\w.]*(?:\s+[A-Z][\w.]*)*)?)(?:\s+(?:in|,)\s*|\s*,\s*)(.+)$/i);
  if (m) return { degree: clean(m[1]), field: clean(m[2]) };
  if (/^(master|bachelor|doctor)/i.test(t)) return { degree: t, field: '' };
  m = t.match(/^((?:[A-Za-z]{1,4}\.){1,3}|MBA|BBA|BTech|MTech|BCom|MSc|BSc|PhD)\s*(?:in\s+|,\s*)?(.*)$/i);
  if (m) return { degree: clean(m[1]), field: clean(m[2]) };
  return { degree: t, field: '' };
}

function parseEducation(lines) {
  const entries = [];
  let cur = null;
  for (const l of lines) {
    if (/^(relevant )?coursework\b|^courses?\b|^honors?\b|^thesis\b/i.test(l.text.replace(BULLET_RE, ''))) { if (cur) cur.skip = true; continue; }
    if (cur && cur.skip && !SCHOOL_RE.test(l.text) && !DEGREE_RE.test(l.text)) continue; // wrapped coursework line
    const segs = l.segs;
    let dates = null;
    const rest = segs.map((s) => {
      const d = !dates && findDates(s);
      if (d) { dates = d; return s.replace(d.raw, ' '); }
      return s;
    });
    const parts = pieces(rest);
    const hasSchool = parts.some((p) => SCHOOL_RE.test(p) && !DEGREE_RE.test(p));
    if (hasSchool && (!cur || cur.school)) { cur = { school: '', degree: '', field: '', gpa: '', location: '', start: null, end: null }; entries.push(cur); }
    if (!cur) { cur = { school: '', degree: '', field: '', gpa: '', location: '', start: null, end: null }; entries.push(cur); }
    cur.skip = false;
    if (dates) { cur.start = cur.start || dates.start; cur.end = cur.end || dates.end; }
    for (let p of parts) {
      const g = p.match(GPA_RE);
      if (g) { cur.gpa = cur.gpa || g[1]; p = clean(p.replace(g[0], '')); if (!p) continue; }
      if (!cur.school && SCHOOL_RE.test(p) && !DEGREE_RE.test(p)) cur.school = p;
      else if (!cur.location && LOC_RE.test(p)) cur.location = p;
      else if (!cur.degree && DEGREE_RE.test(p)) { const d = splitDegree(p); cur.degree = d.degree; cur.field = d.field; }
      else if (cur.degree && !cur.field && !LOC_RE.test(p)) cur.field = p;
    }
  }
  return entries
    .filter((e) => e.school || e.degree)
    .map(({ skip, ...e }) => ({ ...e, level: (DEGREE_LEVELS.find(([re]) => re.test(e.degree)) || [])[1] || '' }));
}

function splitTop(s) {
  const out = []; let depth = 0, buf = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && /[,;|•·]/.test(ch)) { out.push(buf); buf = ''; } else buf += ch;
  }
  out.push(buf);
  return out.map((x) => x.trim()).filter(Boolean);
}

function parseSkills(lines) {
  // Join wrapped lines back onto their bullet / category line
  const margin = leftMargin(lines);
  const rows = [];
  for (const l of lines) {
    const indented = margin !== null && typeof l.x === 'number' && l.x > margin + 4;
    if (rows.length && !l.bullet && indented && !/^[^,]{2,35}:/.test(l.text)) rows[rows.length - 1] += ' ' + l.text;
    else rows.push(l.text.replace(BULLET_RE, ''));
  }
  const skills = [];
  for (let r of rows) {
    r = r.replace(/^[^,:]{2,35}:\s*/, ''); // drop "Programming:" category label
    for (const item of splitTop(r)) {
      const m = item.match(/^(.+?)\s*\((.+)\)\s*$/);
      if (m) { skills.push(m[1]); splitTop(m[2]).forEach((x) => skills.push(x)); } else skills.push(item);
    }
  }
  const seen = new Set();
  return skills
    .map((s) => clean(s.replace(/\.$/, '')))
    .filter((s) => s.length > 0 && s.length <= 40 && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
}

function parseContact(lines, urls = []) {
  const all = lines.map((l) => l.text).join(' | ');
  const name = clean((lines.find((l) => /^[A-Za-z][A-Za-z .'-]{2,40}$/.test(l.text.trim())) || {}).text || '');
  const email = (all.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [])[0] || '';
  const phone = clean((all.match(/(\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/) || [])[0] || '');
  const urlText = all + ' ' + urls.join(' ');
  const pick = (re) => { const m = urlText.match(re); return m ? (m[0].startsWith('http') ? m[0] : 'https://' + m[0]) : ''; };
  const linkedin = pick(/(https?:\/\/)?(www\.)?linkedin\.com\/in\/[\w-]+\/?/i);
  const github = pick(/(https?:\/\/)?(www\.)?github\.com\/[\w-]+\/?(?=[\s|]|$)/i) || pick(/(https?:\/\/)?(www\.)?github\.com\/[\w-]+/i);
  const location = pieces(lines.flatMap((l) => l.segs)).find((p) => /^[A-Z][A-Za-z .'-]+,\s*[A-Z]{2}$/.test(p)) || '';
  const parts = name.split(/\s+/);
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  const isCaps = name === name.toUpperCase();
  return {
    name: isCaps ? parts.map(cap).join(' ') : name,
    firstName: parts[0] ? (isCaps ? cap(parts[0]) : parts[0]) : '',
    lastName: parts.length > 1 ? (isCaps ? cap(parts[parts.length - 1]) : parts[parts.length - 1]) : '',
    email, phone, linkedin, github, location,
  };
}

export function parseLines(lines, urls = []) {
  const s = splitSections(lines);
  const experience = parseExperience(s.experience || []);
  const education = parseEducation(s.education || []);
  return {
    contact: parseContact(s.header || [], urls),
    experience,
    education,
    skills: parseSkills(s.skills || []),
    warnings: [
      !experience.length && 'No work experience found',
      !education.length && 'No education found',
      experience.some((e) => !e.start) && 'A job is missing dates',
    ].filter(Boolean),
  };
}

// ---------- Turning PDF text items into lines ----------
export function itemsToLines(pages) {
  // pages: [{ items: [{str, x, y, w}] }]
  const lines = [];
  for (const page of pages) {
    const rows = [];
    for (const it of page.items) {
      if (!it.str || !it.str.trim()) { if (it.str && rows.length) continue; else continue; }
      let row = rows.find((r) => Math.abs(r.y - it.y) < 3);
      if (!row) { row = { y: it.y, items: [] }; rows.push(row); }
      row.items.push(it);
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      const segs = [];
      let seg = '', lastEnd = null;
      for (const it of r.items) {
        const gap = lastEnd === null ? 0 : it.x - lastEnd;
        if (lastEnd !== null && gap > 25) { segs.push(seg); seg = ''; }
        else if (lastEnd !== null && gap > 1.5 && !/\s$/.test(seg) && !/^\s/.test(it.str)) seg += ' ';
        seg += it.str;
        lastEnd = it.x + (it.w || 0);
      }
      segs.push(seg);
      const cleanSegs = segs.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
      const text = cleanSegs.join('   ');
      lines.push({ text, segs: cleanSegs, x: r.items[0].x, bullet: BULLET_RE.test(text) && !/^-\d/.test(text) });
    }
  }
  return lines;
}

// ---------- Turning DOCX HTML (from mammoth) into lines ----------
export function htmlToLines(html, DOMParserImpl) {
  const doc = new DOMParserImpl().parseFromString(html, 'text/html');
  const lines = [];
  doc.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6').forEach((el) => {
    if (el.querySelector('p, li')) return;
    const raw = el.textContent.replace(/ /g, ' ');
    const segs = raw.split(/\t+| {3,}/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!segs.length) return;
    const text = segs.join('   ');
    lines.push({ text, segs, x: null, bullet: el.tagName === 'LI' || BULLET_RE.test(text) });
  });
  return lines;
}
