// Lionfill Users: sign-ups from the extension.
// Columns: User ID (LF-0001…) | First name | Last name | Email | Joined | Updated | Install key
// The install key is the long code each Lionfill install sends; it finds the person's row when they update their name.

const SHEET_NAME = ''; // leave empty to use the first sheet
const COLS = ['User ID', 'First name', 'Last name', 'Email', 'Joined', 'Updated', 'Install key'];

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : ss.getSheets()[0];
}

function nextId_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return 'LF-0001';
  const ids = sh.getRange(2, 1, last - 1, 1).getValues().flat();
  let max = 0;
  ids.forEach(function (v) { const m = String(v).match(/^LF-(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  return 'LF-' + String(max + 1).padStart(4, '0');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000); // two sign-ups at once never get the same number
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    const key = String(d.id || '').slice(0, 64);
    if (!key || !d.first) return out_({ ok: false });
    const sh = sheet_();
    const now = new Date();
    const last = sh.getLastRow();
    let keys = last >= 2 ? sh.getRange(2, 7, last - 1, 1).getValues().flat() : [];
    // After a restore from backup, Lionfill sends the extra install key it had signed up with: that row is removed
    const old = String(d.replaces || '').slice(0, 64);
    if (old && old !== key) {
      const j = keys.indexOf(old);
      if (j >= 0 && keys.indexOf(key) >= 0) { sh.deleteRow(j + 2); keys.splice(j, 1); }
    }
    const i = keys.indexOf(key);
    const first = String(d.first).slice(0, 80), lastName = String(d.last || '').slice(0, 80), email = String(d.email || '').slice(0, 120);
    if (i >= 0) {
      const row = i + 2;
      sh.getRange(row, 2, 1, 3).setValues([[first, lastName, email]]);
      sh.getRange(row, 6).setValue(now);
      return out_({ ok: true, userId: sh.getRange(row, 1).getValue() });
    }
    const id = nextId_(sh);
    sh.appendRow([id, first, lastName, email, now, now, key]);
    return out_({ ok: true, userId: id });
  } finally {
    lock.releaseLock();
  }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Run ONCE by hand (select convertExisting above, then Run).
// Moves today's long codes into "Install key" and numbers the existing rows LF-0001, LF-0002… in the order they joined.
function convertExisting() {
  const sh = sheet_();
  sh.getRange(1, 1, 1, COLS.length).setValues([COLS]);
  const last = sh.getLastRow();
  if (last < 2) return;
  const rows = sh.getRange(2, 1, last - 1, 7).getValues();
  const order = rows.map(function (r, i) { return { i: i, joined: new Date(r[4]).getTime() || 0 }; })
    .sort(function (a, b) { return a.joined - b.joined; });
  let n = 0;
  order.forEach(function (o) {
    const r = rows[o.i];
    if (/^LF-\d+$/.test(String(r[0]))) return; // already converted
    if (!r[6]) r[6] = r[0];                      // long code moves to Install key
    r[0] = 'LF-' + String(++n).padStart(4, '0');
  });
  sh.getRange(2, 1, rows.length, 7).setValues(rows);
}
