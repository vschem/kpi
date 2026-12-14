// VS Chem KPI - ฐานข้อมูลบน Google Sheet ใหม่ (วางทั้งไฟล์นี้ใน Extensions > Apps Script ของชีตใหม่)
// 1) เปลี่ยน TOKEN เป็นรหัสลับของคุณ (ใช้เฉพาะตอนส่งข้อมูล/ตั้ง PIN จากแอปใบงาน ไม่ต้องใส่ใน KPI App)
// 2) Deploy > New deployment > Web app   Execute as: Me   Who has access: Anyone
// 3) คัดลอก URL ที่ลงท้าย /exec ไปใส่ใน KPI App และในแท็บ Admin ของแอปใบงาน
// ความปลอดภัย: พนักงานล็อกอินด้วย "รหัสพนักงาน + PIN" ระบบคืนเฉพาะข้อมูลของรหัสนั้น
//   PIN เก็บเป็นค่าแฮชพร้อม salt ในแท็บ Employees (ไม่เก็บ PIN จริง) ใส่ผิด 5 ครั้งล็อก 15 นาที
const TOKEN = 'เปลี่ยนเป็นรหัสลับของคุณ';
const DAILY_COLS = ['date', 'empId', 'name', 'jobs', 'driverJobs', 'trips', 'nights', 'drops', 'kg', 'km', 'fuelL', 'fuelB', 'loadSum', 'loadN', 'chkOk', 'done', 'tripPay', 'nightPay', 'verPay'];
const EMP_COLS = ['empId', 'name', 'role', 'active', 'startDate', 'pinSalt', 'pinHash', 'pinMust'];
const SC_COLS = ['month', 'key', 'value'];   // ผลประเมิน KPI Scorecard แผนกรายเดือน (key = id ตัวชี้วัด หรือ v:ทะเบียน)
const MAN_COLS = ['month', 'empId', 'itemId', 'value'];   // ผล KPI ที่ Admin กรอกเอง (หัวข้อที่เพิ่มเอง)
const MAX_FAIL = 5, LOCK_MIN = 15;

function sheet_(name, header, textCols) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.appendRow(header); s.setFrozenRows(1); }
  else if (header) { s.getRange(1, 1, 1, header.length).setValues([header]); }
  (textCols || []).forEach(function (c) { s.getRange(1, c, s.getMaxRows(), 1).setNumberFormat('@'); });
  return s;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function str_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(v == null ? '' : v); }
function n_(v) { return Number(v) || 0; }
function hash_(salt, pin) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin, Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x < 0 ? x + 256 : x).toString(16)).slice(-2); }).join('');
}
function newSalt_() { return Utilities.getUuid().replace(/-/g, ''); }
function okPin_(p) { return /^\d{4,8}$/.test(String(p || '')); }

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
// รวมคอลัมน์ PIN (ใช้ภายในเท่านั้น ไม่ส่งกลับให้ผู้ใช้)
function readEmployees_() {
  const s = sheet_('Employees', EMP_COLS, [1, 5, 6, 7]), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, EMP_COLS.length).getValues().map(function (r) {
    return { empId: str_(r[0]).trim(), name: str_(r[1]), role: str_(r[2]), active: r[3] === true || r[3] === 'TRUE', startDate: str_(r[4]), pinSalt: str_(r[5]), pinHash: str_(r[6]), pinMust: r[7] === true || r[7] === 'TRUE' };
  }).filter(function (e) { return e.empId; });
}
function writeEmployees_(list) {
  const old = {};
  readEmployees_().forEach(function (e) { old[e.empId] = e; });
  const s = sheet_('Employees', EMP_COLS, [1, 5, 6, 7]), n = s.getLastRow();
  if (n > 1) s.getRange(2, 1, n - 1, EMP_COLS.length).clearContent();
  if (!list.length) return;
  if (s.getMaxRows() < list.length + 1) s.insertRowsAfter(s.getMaxRows(), list.length + 1 - s.getMaxRows());
  s.getRange(2, 1, list.length, EMP_COLS.length).setValues(list.map(function (e) {
    const o = old[String(e.empId)] || {};
    return [String(e.empId), e.name || '', e.role || '', e.active !== false, e.startDate || '', o.pinSalt || '', o.pinHash || '', o.pinMust === true];   // คง PIN เดิมไว้
  }));
}
function savePin_(empId, pin, must) {
  const s = sheet_('Employees', EMP_COLS, [1, 5, 6, 7]), n = s.getLastRow();
  if (n < 2) return false;
  const ids = s.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (str_(ids[i][0]).trim() === String(empId)) {
      const salt = newSalt_();
      s.getRange(i + 2, 6, 1, 3).setValues([[salt, hash_(salt, pin), must === true]]);
      return true;
    }
  }
  return false;
}
function readConfig_() {
  const s = sheet_('Config', ['key', 'value']), n = s.getLastRow(), cfg = { targets: {}, items: [], off: {}, scorecard: null, updatedAt: '' };
  if (n < 2) return cfg;
  s.getRange(2, 1, n - 1, 2).getValues().forEach(function (r) {
    if (r[0] === 'targets') { try { cfg.targets = JSON.parse(r[1]); } catch (e) {} }
    if (r[0] === 'items') { try { cfg.items = JSON.parse(r[1]); } catch (e) {} }
    if (r[0] === 'off') { try { cfg.off = JSON.parse(r[1]); } catch (e) {} }
    if (r[0] === 'scorecard') { try { cfg.scorecard = JSON.parse(r[1]); } catch (e) {} }
    if (r[0] === 'updatedAt') cfg.updatedAt = str_(r[1]);
  });
  return cfg;
}
function writeConfig_(c) {
  const s = sheet_('Config', ['key', 'value']), n = s.getLastRow();
  if (n > 1) s.getRange(2, 1, n - 1, 2).clearContent();
  s.getRange(2, 1, 5, 2).setValues([['targets', JSON.stringify(c.targets || {})], ['items', JSON.stringify(c.items || [])], ['off', JSON.stringify(c.off || {})], ['scorecard', JSON.stringify(c.scorecard || null)], ['updatedAt', c.updatedAt || new Date().toISOString()]]);
}
function readSc_() {
  const s = sheet_('SC', SC_COLS, [1, 2]), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, SC_COLS.length).getValues().map(function (r) { return { month: str_(r[0]), key: str_(r[1]), value: r[2] === '' ? null : Number(r[2]) }; })
    .filter(function (o) { return o.month && o.key && o.value !== null && !isNaN(o.value); });
}
function writeSc_(rows) {
  const s = sheet_('SC', SC_COLS, [1, 2]), n = s.getLastRow();
  if (n > 1) s.getRange(2, 1, n - 1, SC_COLS.length).clearContent();
  if (!rows.length) return;
  if (s.getMaxRows() < rows.length + 1) s.insertRowsAfter(s.getMaxRows(), rows.length + 1 - s.getMaxRows());
  s.getRange(2, 1, rows.length, SC_COLS.length).setValues(rows.map(function (o) { return [String(o.month), String(o.key), Number(o.value)]; }));
}
function readManual_() {
  const s = sheet_('Manual', MAN_COLS, [1, 2, 3]), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, MAN_COLS.length).getValues().map(function (r) { return { month: str_(r[0]), empId: str_(r[1]), itemId: str_(r[2]), value: r[3] === '' ? null : Number(r[3]) }; })
    .filter(function (o) { return o.month && o.empId && o.itemId && o.value !== null && !isNaN(o.value); });
}
function writeManual_(rows) {
  const s = sheet_('Manual', MAN_COLS, [1, 2, 3]), n = s.getLastRow();
  if (n > 1) s.getRange(2, 1, n - 1, MAN_COLS.length).clearContent();
  if (!rows.length) return;
  if (s.getMaxRows() < rows.length + 1) s.insertRowsAfter(s.getMaxRows(), rows.length + 1 - s.getMaxRows());
  s.getRange(2, 1, rows.length, MAN_COLS.length).setValues(rows.map(function (o) { return [String(o.month), String(o.empId), String(o.itemId), Number(o.value)]; }));
}

// ค่าเฉลี่ยของทีมต่อเดือน (ไม่มีข้อมูลรายคน)
function team_(daily, manual) {
  const byMonth = {};
  daily.forEach(function (r) {
    const mo = r.date.slice(0, 7), emps = byMonth[mo] || (byMonth[mo] = {});
    const a = emps[r.empId] || (emps[r.empId] = { jobs: 0, driverJobs: 0, trips: 0, nights: 0, drops: 0, kg: 0, km: 0, fuelL: 0, fuelB: 0, loadSum: 0, loadN: 0, chkOk: 0, done: 0 });
    Object.keys(a).forEach(function (k) { a[k] += n_(r[k]); });
  });
  const out = {}, r2 = function (x) { return Math.round(x * 100) / 100; };
  Object.keys(byMonth).forEach(function (mo) {
    const list = Object.keys(byMonth[mo]).map(function (k) { return byMonth[mo][k]; }), act = list.filter(function (a) { return a.jobs > 0 || a.trips > 0; }), n = act.length || 1;
    const s = { jobs: 0, driverJobs: 0, trips: 0, nights: 0, drops: 0, kg: 0, km: 0, fuelL: 0, fuelB: 0, loadSum: 0, loadN: 0, chkOk: 0, done: 0 };
    act.forEach(function (a) { Object.keys(s).forEach(function (k) { s[k] += a[k]; }); });
    out[mo] = { n: act.length, jobs: r2(s.jobs / n), trips: r2(s.trips / n), nights: r2(s.nights / n), fuelB: r2(s.fuelB / n), drops: r2(s.drops / n), tons: r2(s.kg / 1000 / n), km: r2(s.km / n),
      kmPerL: (s.fuelL > 0 && s.km > 0) ? r2(s.km / s.fuelL) : null, load: s.loadN ? r2(s.loadSum / s.loadN) : null,
      chk: s.driverJobs ? r2(s.chkOk / s.driverJobs * 100) : null, done: s.jobs ? r2(s.done / s.jobs * 100) : null };
  });
  // ค่าเฉลี่ยทีมของหัวข้อที่ Admin กรอกเอง
  const man = {};
  (manual || []).forEach(function (r) { const m = man[r.month] || (man[r.month] = {}), x = m[r.itemId] || (m[r.itemId] = { s: 0, n: 0 }); x.s += r.value; x.n++; });
  Object.keys(man).forEach(function (mo) {
    const o = out[mo] || (out[mo] = {}); o.manual = {};
    Object.keys(man[mo]).forEach(function (id) { o.manual[id] = r2(man[mo][id].s / man[mo][id].n); });
  });
  return out;
}

// ตรวจรหัสพนักงาน + PIN พร้อมกันเดาสุ่ม (ล็อกหลังผิดครบ MAX_FAIL ครั้ง)
function auth_(empId, pin) {
  const id = String(empId || '').trim();
  const emp = id ? readEmployees_().filter(function (x) { return x.empId === id && x.active; })[0] : null;
  if (!emp) return { ok: false, error: 'not_found' };
  const props = PropertiesService.getScriptProperties(), fk = 'fail_' + id, now = Date.now();
  var f = {}; try { f = JSON.parse(props.getProperty(fk) || '{}'); } catch (e) {}
  if (f.until && f.until > now) return { ok: false, error: 'locked', minutes: Math.ceil((f.until - now) / 60000) };
  if (!emp.pinHash) return { ok: false, error: 'no_pin' };
  if (hash_(emp.pinSalt, String(pin || '').trim()) !== emp.pinHash) {
    f.n = (f.n || 0) + 1; f.until = 0;
    if (f.n >= MAX_FAIL) { f.until = now + LOCK_MIN * 60000; f.n = 0; }
    props.setProperty(fk, JSON.stringify(f));
    return { ok: false, error: f.until ? 'locked' : 'bad_pin', minutes: f.until ? LOCK_MIN : 0 };
  }
  props.deleteProperty(fk);
  return { ok: true, emp: emp };
}

function doGet(e) { return out_({ ok: true, service: 'vschem-kpi' }); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.action === 'login') {
      const a = auth_(b.empId, b.pin);
      if (!a.ok) return out_(a);
      const daily = readDaily_(), cfg = readConfig_(), em = a.emp, manual = readManual_();
      return out_({ ok: true, mustChange: em.pinMust, employee: { empId: em.empId, name: em.name, role: em.role, startDate: em.startDate },
        daily: daily.filter(function (r) { return r.empId === em.empId; }), team: team_(daily, manual), targets: cfg.targets, items: cfg.items, off: cfg.off,
        manual: manual.filter(function (r) { return r.empId === em.empId; }), scorecard: cfg.scorecard, sc: readSc_(), updatedAt: cfg.updatedAt });
    }
    if (b.action === 'changepin') {
      const a = auth_(b.empId, b.pin);
      if (!a.ok) return out_(a);
      if (!okPin_(b.newPin)) return out_({ ok: false, error: 'bad_new_pin' });
      savePin_(a.emp.empId, String(b.newPin), false);
      return out_({ ok: true });
    }
    // ต่อไปนี้เฉพาะแอปใบงาน (ต้องมี TOKEN)
    if (b.token !== TOKEN) return out_({ ok: false, error: 'unauthorized' });
    if (b.action === 'pinstatus') {
      return out_({ ok: true, set: readEmployees_().filter(function (x) { return x.pinHash; }).map(function (x) { return x.empId; }) });
    }
    if (b.action === 'setpins') {
      var done = 0;
      (b.pins || []).forEach(function (p) { if (okPin_(p.pin) && savePin_(String(p.empId), String(p.pin), true)) { done++; PropertiesService.getScriptProperties().deleteProperty('fail_' + String(p.empId)); } });
      return out_({ ok: true, done: done });
    }
    if (b.employees) writeEmployees_(b.employees);
    if (b.daily) {
      const from = b.from || '0000-00-00', to = b.to || '9999-99-99';
      const keep = readDaily_().filter(function (r) { return r.date < from || r.date > to; });
      writeDaily_(keep.concat(b.daily));
    }
    if (b.config) writeConfig_(b.config);
    if (b.sc) {
      const scm = b.scMonths || [];
      writeSc_(readSc_().filter(function (r) { return scm.indexOf(r.month) < 0; }).concat(b.sc));
    }
    if (b.manual) {
      const months = b.manualMonths || [];
      writeManual_(readManual_().filter(function (r) { return months.indexOf(r.month) < 0; }).concat(b.manual));
    }
    return out_({ ok: true, employees: (b.employees || []).length, daily: (b.daily || []).length, manual: (b.manual || []).length });
  } finally { lock.releaseLock(); }
}
