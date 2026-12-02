// VS Chem KPI - ฐานข้อมูลบน Google Sheet ใหม่ (วางทั้งไฟล์นี้ใน Extensions > Apps Script ของชีตใหม่)
// 1) เปลี่ยน TOKEN เป็นรหัสลับของคุณ (ใช้เฉพาะตอนส่งข้อมูลจากแอปใบงาน ไม่ต้องใส่ใน KPI App)
// 2) Deploy > New deployment > Web app   Execute as: Me   Who has access: Anyone
// 3) คัดลอก URL ที่ลงท้าย /exec ไปใส่ใน KPI App และในแท็บ Admin ของแอปใบงาน
// หมายเหตุ: การอ่านข้อมูล (ล็อกอินด้วยรหัสพนักงาน) คืนเฉพาะข้อมูลของรหัสนั้น ส่วนการเขียนต้องมี TOKEN
const TOKEN = 'เปลี่ยนเป็นรหัสลับของคุณ';
const DAILY_COLS = ['date', 'empId', 'name', 'jobs', 'driverJobs', 'trips', 'nights', 'drops', 'kg', 'km', 'fuelL', 'fuelB', 'loadSum', 'loadN', 'chkOk', 'done'];
const EMP_COLS = ['empId', 'name', 'role', 'active', 'startDate'];

function sheet_(name, header, textCols) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.appendRow(header); s.setFrozenRows(1); }
  (textCols || []).forEach(function (c) { s.getRange(1, c, s.getMaxRows(), 1).setNumberFormat('@'); });
  return s;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function str_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(v == null ? '' : v); }
function n_(v) { return Number(v) || 0; }

function readDaily_() {
  const s = sheet_('Daily', DAILY_COLS, [1, 2, 3]), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, DAILY_COLS.length).getValues().map(function (r) {
    const o = {};
    DAILY_COLS.forEach(function (c, i) { o[c] = (i < 3) ? str_(r[i]) : n_(r[i]); });
    return o;
  }).filter(function (o) { return o.date && o.empId; });
}
function writeDaily_(rows) {
  const s = sheet_('Daily', DAILY_COLS, [1, 2, 3]);
  const n = s.getLastRow();
  if (n > 1) s.getRange(2, 1, n - 1, DAILY_COLS.length).clearContent();
  if (!rows.length) return;
  rows.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : (a.empId < b.empId ? -1 : 1)); });
  if (s.getMaxRows() < rows.length + 1) s.insertRowsAfter(s.getMaxRows(), rows.length + 1 - s.getMaxRows());
  s.getRange(2, 1, rows.length, DAILY_COLS.length).setValues(rows.map(function (o) { return DAILY_COLS.map(function (c, i) { return i < 3 ? String(o[c]) : n_(o[c]); }); }));
}
function readEmployees_() {
  const s = sheet_('Employees', EMP_COLS, [1, 5]), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, EMP_COLS.length).getValues().map(function (r) {
    return { empId: str_(r[0]).trim(), name: str_(r[1]), role: str_(r[2]), active: r[3] === true || r[3] === 'TRUE', startDate: str_(r[4]) };
  }).filter(function (e) { return e.empId; });
}
function writeEmployees_(list) {
  const s = sheet_('Employees', EMP_COLS, [1, 5]), n = s.getLastRow();
  if (n > 1) s.getRange(2, 1, n - 1, EMP_COLS.length).clearContent();
  if (!list.length) return;
  if (s.getMaxRows() < list.length + 1) s.insertRowsAfter(s.getMaxRows(), list.length + 1 - s.getMaxRows());
  s.getRange(2, 1, list.length, EMP_COLS.length).setValues(list.map(function (e) { return [String(e.empId), e.name || '', e.role || '', e.active !== false, e.startDate || '']; }));
}
function readConfig_() {
  const s = sheet_('Config', ['key', 'value']), n = s.getLastRow(), cfg = { targets: {}, updatedAt: '' };
  if (n < 2) return cfg;
  s.getRange(2, 1, n - 1, 2).getValues().forEach(function (r) {
    if (r[0] === 'targets') { try { cfg.targets = JSON.parse(r[1]); } catch (e) {} }
    if (r[0] === 'updatedAt') cfg.updatedAt = str_(r[1]);
  });
  return cfg;
}
function writeConfig_(c) {
  const s = sheet_('Config', ['key', 'value']), n = s.getLastRow();
  if (n > 1) s.getRange(2, 1, n - 1, 2).clearContent();
  s.getRange(2, 1, 2, 2).setValues([['targets', JSON.stringify(c.targets || {})], ['updatedAt', c.updatedAt || new Date().toISOString()]]);
}

// ค่าเฉลี่ยของทีมต่อเดือน (ไม่มีข้อมูลรายคน)
function team_(daily) {
  const byMonth = {};
  daily.forEach(function (r) {
    const mo = r.date.slice(0, 7), emps = byMonth[mo] || (byMonth[mo] = {});
    const a = emps[r.empId] || (emps[r.empId] = { jobs: 0, driverJobs: 0, trips: 0, drops: 0, kg: 0, km: 0, fuelL: 0, loadSum: 0, loadN: 0, chkOk: 0, done: 0 });
    Object.keys(a).forEach(function (k) { a[k] += n_(r[k]); });
  });
  const out = {}, r2 = function (x) { return Math.round(x * 100) / 100; };
  Object.keys(byMonth).forEach(function (mo) {
    const list = Object.keys(byMonth[mo]).map(function (k) { return byMonth[mo][k]; }), act = list.filter(function (a) { return a.jobs > 0 || a.trips > 0; }), n = act.length || 1;
    const s = { jobs: 0, driverJobs: 0, trips: 0, drops: 0, kg: 0, km: 0, fuelL: 0, loadSum: 0, loadN: 0, chkOk: 0, done: 0 };
    act.forEach(function (a) { Object.keys(s).forEach(function (k) { s[k] += a[k]; }); });
    out[mo] = { n: act.length, trips: r2(s.trips / n), drops: r2(s.drops / n), tons: r2(s.kg / 1000 / n), km: r2(s.km / n),
      kmPerL: (s.fuelL > 0 && s.km > 0) ? r2(s.km / s.fuelL) : null, load: s.loadN ? r2(s.loadSum / s.loadN) : null,
      chk: s.driverJobs ? r2(s.chkOk / s.driverJobs * 100) : null, done: s.jobs ? r2(s.done / s.jobs * 100) : null };
  });
  return out;
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'ping') return out_({ ok: true });
  if (p.action !== 'login') return out_({ ok: false, error: 'bad_action' });
  const id = String(p.empId || '').trim();
  if (!id) return out_({ ok: false, error: 'not_found' });
  const emp = readEmployees_().filter(function (x) { return x.empId === id && x.active; })[0];
  if (!emp) return out_({ ok: false, error: 'not_found' });
  const daily = readDaily_(), cfg = readConfig_();
  return out_({ ok: true, employee: emp, daily: daily.filter(function (r) { return r.empId === id; }), team: team_(daily), targets: cfg.targets, updatedAt: cfg.updatedAt });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== TOKEN) return out_({ ok: false, error: 'unauthorized' });
    if (b.employees) writeEmployees_(b.employees);
    if (b.daily) {
      const from = b.from || '0000-00-00', to = b.to || '9999-99-99';
      const keep = readDaily_().filter(function (r) { return r.date < from || r.date > to; });
      writeDaily_(keep.concat(b.daily));
    }
    if (b.config) writeConfig_(b.config);
    return out_({ ok: true, employees: (b.employees || []).length, daily: (b.daily || []).length });
  } finally { lock.releaseLock(); }
}
