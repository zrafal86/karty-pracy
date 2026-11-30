/**
 * Karty pracy – backend (Google Apps Script Web App).
 *
 * Wdrożenie: Wdróż → Nowe wdrożenie → Aplikacja internetowa
 *   Wykonaj jako: Ja,  Kto ma dostęp: Każdy.
 * Przed pierwszym wdrożeniem uruchom funkcję `setup` (menu „Uruchom”).
 */

var APP_VERSION = '0.1.0';
// Uzupełniane przez scripts/build-gas.mjs skrótem treści skryptu.
var APP_BUILD = 'dev';

function doGet(e) {
  return handle_(function () {
    var p = (e && e.parameter) || {};
    if (p.action === 'sheet') return apiGetSheet_(p.id);
    if (!p.action) return { app: 'karty-pracy', version: APP_VERSION, build: APP_BUILD };
    throw apiError_('bad_action', 'Nieznana akcja.');
  });
}

function doPost(e) {
  return handle_(function () {
    var body;
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (err) {
      throw apiError_('bad_request', 'Niepoprawne dane.');
    }
    switch (body.action) {
      // --- uczeń ---
      case 'upload':
        return apiUpload_(body);
      case 'submit':
        return apiSubmit_(body.submission);
      // --- nauczyciel ---
      case 'ping':
        requireTeacher_(body);
        return apiPing_();
      case 'list':
        requireTeacher_(body);
        return apiList_();
      case 'load':
        requireTeacher_(body);
        return apiLoad_(body.id);
      case 'save':
        requireTeacher_(body);
        return apiSave_(body.worksheet, body.text);
      case 'share':
        requireTeacher_(body);
        return apiShare_(body.id, !!body.shared);
      case 'close':
        requireTeacher_(body);
        return apiClose_(body.id, !!body.closed);
      default:
        throw apiError_('bad_action', 'Nieznana akcja.');
    }
  });
}

// ---------------- Pomocnicze ----------------

function apiError_(code, message) {
  var err = new Error(message);
  err.apiCode = code;
  return err;
}

function handle_(fn) {
  var out;
  try {
    out = { ok: true, data: fn() };
  } catch (err) {
    if (err && err.apiCode) {
      out = { ok: false, error: { code: err.apiCode, message: err.message } };
    } else {
      console.error(err && err.stack ? err.stack : err);
      out = { ok: false, error: { code: 'internal', message: 'Błąd serwera: ' + (err && err.message ? err.message : err) } };
    }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function requireTeacher_(body) {
  var token = props_().getProperty('TEACHER_TOKEN');
  if (!token) throw apiError_('not_setup', 'Skrypt nie jest skonfigurowany – uruchom funkcję setup w edytorze Apps Script.');
  if (!body || typeof body.token !== 'string' || body.token !== token) {
    throw apiError_('unauthorized', 'Nieprawidłowy token nauczyciela.');
  }
}

function props_() {
  return PropertiesService.getScriptProperties();
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function escapeHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Nazwa bezpieczna dla Drive / arkusza. */
function safeName_(s, max) {
  var out = String(s || '')
    .replace(/[\\/:*?"<>|\[\]\n\r\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return out.slice(0, max || 80) || 'bez nazwy';
}

function nowStr_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
}

function teacherEmail_() {
  return props_().getProperty('TEACHER_EMAIL') || Session.getEffectiveUser().getEmail();
}

function str_(v, max) {
  if (typeof v !== 'string') return '';
  return v.slice(0, max || 200);
}
