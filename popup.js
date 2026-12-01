// Small pop-up shown when the icon is clicked on a page that isn't a job application
// Clicking the icon brings Lionfill back if it was hidden "until I click the extension" or "until Chrome restarts"
chrome.storage.local.remove('hideUntilIcon');
chrome.storage.session.remove('hideAll').catch(() => {});
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`;

chrome.storage.local.remove('hideUntilIcon');
chrome.storage.session.remove('hideAll').catch(() => {});

$('menu').onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL('options.html') }); window.close(); };

chrome.storage.local.get(['baseResume', 'account']).then(({ baseResume: b, account: acc }) => {
  if (!acc || !acc.agreedAt) {
    $('main').innerHTML = '<div class="lab">WELCOME</div><button class="empty" id="set">Finish setting up Lionfill.<br>Click to continue</button>';
    $('set').onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL('options.html#welcome') }); window.close(); };
    return;
  }
  if (!b) {
    $('main').innerHTML = '<div class="lab">BASE RESUME</div><button class="empty" id="set">No Base Resume yet.<br>Click to add one</button>';
    $('set').onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL('options.html#resume') }); window.close(); };
    return;
  }
  const p = b.parsed || { experience: [], education: [], skills: [] };
  $('main').innerHTML = `<div class="lab">BASE RESUME</div>
    <div class="res"><b>${esc(b.name)}</b><span class="badge">Base</span>
    <div class="muted">${[n(p.experience.length, 'job'), n(p.education.length, 'school'), n(p.skills.length, 'skill')].join(' · ')}</div></div>`;
});
