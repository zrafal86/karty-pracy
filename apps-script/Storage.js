// Definicje kart (JSON na Drive) + akcje nauczyciela + odczyt karty przez ucznia.

var ID_RE_ = /^[a-z0-9]{6,24}$/;
/** Ile czasu po terminie uczeń może jeszcze dokończyć i wysłać rozpoczętą kartę. */
var GRACE_MS_ = 2 * 60 * 60 * 1000;

function newWorksheetId_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 12).toLowerCase();
}

function defFile_(id) {
  if (typeof id !== 'string' || !ID_RE_.test(id)) return null;
  var it = defsFolder_().getFilesByName(id + '.json');
  return it.hasNext() ? it.next() : null;
}

function readDef_(id) {
  var f = defFile_(id);
  if (!f) return null;
  return JSON.parse(f.getBlob().getDataAsString('UTF-8'));
}

function writeDef_(rec) {
  var json = JSON.stringify(rec);
  var f = defFile_(rec.id);
  if (f) f.setContent(json);
  else defsFolder_().createFile(rec.id + '.json', json, 'application/json');
}

function isClosed_(rec, graceMs) {
  if (rec.closed) return true;
  var now = new Date(Date.now() - (graceMs || 0));
  return Shared.isExpired(rec.worksheet.deadline, now);
}

/** Karta otwarta dla ucznia – albo wyjątek z czytelnym komunikatem. */
function openDef_(id, graceMs) {
  var rec = readDef_(id);
  if (!rec) throw apiError_('not_found', 'Nie znaleziono tej karty pracy. Sprawdź link albo zapytaj nauczyciela.');
  if (isClosed_(rec, graceMs)) {
    throw apiError_('closed', 'Ta karta pracy jest już zamknięta – nie można wysyłać odpowiedzi.');
  }
  return rec;
}

// ---------------- Uczeń ----------------

function apiGetSheet_(id) {
  var rec = openDef_(id, 0);
  var ws = rec.worksheet;
  ws.id = rec.id;
  return Shared.toPublic(ws);
}

// ---------------- Nauczyciel ----------------

function apiPing_() {
  return {
    email: teacherEmail_(),
    sheetUrl: spreadsheet_().getUrl(),
    rootFolderUrl: rootFolder_().getUrl(),
    version: APP_VERSION,
    build: APP_BUILD,
  };
}

function apiList_() {
  var out = [];
  var it = defsFolder_().getFiles();
  var p = props_();
  while (it.hasNext()) {
    var f = it.next();
    if (!/\.json$/.test(f.getName())) continue;
    try {
      var rec = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
      out.push(summary_(rec, p));
    } catch (e) {
      console.warn('Uszkodzona definicja: ' + f.getName());
    }
  }
  out.sort(function (a, b) {
    return a.updatedAt < b.updatedAt ? 1 : -1;
  });
  return out;
}

function summary_(rec, p) {
  return {
    id: rec.id,
    title: rec.worksheet.title,
    deadline: rec.worksheet.deadline,
    updatedAt: rec.updatedAt,
    submissions: Number((p || props_()).getProperty('count_' + rec.id) || 0),
    closed: isClosed_(rec, 0),
    manuallyClosed: !!rec.closed,
    folderUrl: rec.resultsFolderId ? 'https://drive.google.com/drive/folders/' + rec.resultsFolderId : undefined,
    shared: !!rec.shared,
    shareUntil: rec.shareUntil || undefined,
  };
}

function apiLoad_(id) {
  var rec = readDef_(id);
  if (!rec) throw apiError_('not_found', 'Nie znaleziono karty.');
  var ws = rec.worksheet;
  ws.id = rec.id;
  return { worksheet: ws, text: rec.text || '' };
}

function apiSave_(worksheet, text) {
  var ws = validateWorksheet_(worksheet);
  return withLock_(function () {
    var now = new Date().toISOString();
    var rec = ws.id ? readDef_(ws.id) : null;
    if (ws.id && !rec) throw apiError_('not_found', 'Nie znaleziono karty do aktualizacji.');
    if (!rec) {
      rec = { id: newWorksheetId_(), createdAt: now, closed: false, shared: false };
    }
    delete ws.id;
    rec.worksheet = ws;
    rec.text = typeof text === 'string' ? text.slice(0, 200000) : '';
    rec.updatedAt = now;

    // Folder z wynikami
    var folderName = safeName_(ws.title, 70) + ' – wyniki';
    var folder = rec.resultsFolderId ? getFolderOrNull_(rec.resultsFolderId) : null;
    if (!folder) {
      folder = rootFolder_().createFolder(folderName);
      rec.resultsFolderId = folder.getId();
    } else if (folder.getName() !== folderName) {
      folder.setName(folderName);
    }

    // Zakładka w arkuszu
    var sheet = resultsSheet_(rec, true);
    writeHeader_(sheet, ws);

    writeDef_(rec);
    return { id: rec.id, folderUrl: folder.getUrl() };
  });
}

function apiShare_(id, shared) {
  return withLock_(function () {
    var rec = readDef_(id);
    if (!rec) throw apiError_('not_found', 'Nie znaleziono karty.');
    var folder = getFolderOrNull_(rec.resultsFolderId);
    if (!folder) throw apiError_('not_found', 'Folder z wynikami nie istnieje.');
    try {
      if (shared) folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      else folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    } catch (e) {
      throw apiError_(
        'share_failed',
        'Nie udało się zmienić udostępniania folderu. Konto szkolne może blokować udostępnianie linkiem – sprawdź ustawienia Dysku. (' +
          e.message +
          ')',
      );
    }
    rec.shared = shared;
    rec.shareUntil = shared ? shareUntilDate_(rec.worksheet.deadline) : null;
    writeDef_(rec);
    return { folderUrl: folder.getUrl(), shared: shared, shareUntil: rec.shareUntil || undefined };
  });
}

/** Udostępnienie linkiem wygasa 7 dni po terminie karty (albo 7 dni od dziś, gdy brak terminu / termin minął). */
function shareUntilDate_(deadline) {
  var tz = Session.getScriptTimeZone();
  var base = new Date();
  if (deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    var parts = deadline.split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (d.getTime() > base.getTime()) base = d;
  }
  base.setDate(base.getDate() + 7);
  return Utilities.formatDate(base, tz, 'yyyy-MM-dd');
}

function apiClose_(id, closed) {
  return withLock_(function () {
    var rec = readDef_(id);
    if (!rec) throw apiError_('not_found', 'Nie znaleziono karty.');
    rec.closed = closed;
    writeDef_(rec);
    return summary_(rec);
  });
}

// ---------------- Walidacja ----------------

var QUESTION_TYPES_ = ['single', 'multi', 'truefalse', 'short', 'gaps', 'matching', 'table', 'ordering', 'open', 'file', 'email'];

function validateWorksheet_(ws) {
  if (!ws || typeof ws !== 'object') throw apiError_('invalid', 'Brak danych karty.');
  if (typeof ws.title !== 'string' || !ws.title.trim()) throw apiError_('invalid', 'Karta musi mieć tytuł.');
  if (!Array.isArray(ws.questions) || ws.questions.length === 0) throw apiError_('invalid', 'Karta musi mieć pytania.');
  if (ws.questions.length > 200) throw apiError_('invalid', 'Za dużo pytań (maks. 200).');
  if (ws.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(ws.deadline)) throw apiError_('invalid', 'Zły format terminu.');
  var ids = {};
  ws.questions.forEach(function (q, i) {
    if (!q || QUESTION_TYPES_.indexOf(q.type) < 0) throw apiError_('invalid', 'Pytanie ' + (i + 1) + ': nieznany typ.');
    if (typeof q.id !== 'string' || ids[q.id]) throw apiError_('invalid', 'Pytanie ' + (i + 1) + ': zły identyfikator.');
    ids[q.id] = true;
  });
  if (JSON.stringify(ws).length > 500000) throw apiError_('invalid', 'Karta jest za duża.');
  return {
    id: typeof ws.id === 'string' && ID_RE_.test(ws.id) ? ws.id : undefined,
    title: ws.title.trim().slice(0, 200),
    description: typeof ws.description === 'string' ? ws.description.slice(0, 2000) : undefined,
    deadline: ws.deadline || undefined,
    showScore: ws.showScore !== false,
    email: ['kazde', 'dzienne', 'brak'].indexOf(ws.email) >= 0 ? ws.email : 'kazde',
    questions: ws.questions,
  };
}

// ---------------- Arkusz ----------------

var PERCENT_HEADER_ = 'Procent (auto)';
/** Kolumna z procentem (1 = A) – zaraz po punktach. */
var PERCENT_COL_ = 6;
var PERCENT_FORMAT_ = '0%';
var FIXED_COLS_BEFORE_ = ['Wysłano', 'Klasa', 'Uczeń', 'Punkty (auto)', 'Maks. (auto)', PERCENT_HEADER_, 'Do oceny ręcznej (maks.)'];
var FIXED_COLS_AFTER_ = ['Ocena ręczna', 'Pliki', 'Raport PDF', 'ID zgłoszenia'];

/** Ułamek 0..1 do komórki z formatem procentowym (pusta, gdy nie ma pytań ocenianych automatycznie). */
function percentValue_(score, max) {
  return Number(max) > 0 ? Math.round((Number(score) / Number(max)) * 10000) / 10000 : '';
}

/** Zakładki sprzed dodania kolumny z procentem: wstawia ją i wylicza procent dla istniejących wierszy. */
function migratePercentColumn_(sheet) {
  if (sheet.getLastRow() === 0) return;
  var head = sheet.getRange(1, 1, 1, PERCENT_COL_).getValues()[0];
  if (head[PERCENT_COL_ - 2] !== 'Maks. (auto)' || head[PERCENT_COL_ - 1] === PERCENT_HEADER_) return;
  sheet.insertColumnAfter(PERCENT_COL_ - 1);
  sheet.getRange(1, PERCENT_COL_).setValues([[PERCENT_HEADER_]]);
  var n = sheet.getLastRow() - 1;
  if (n < 1) return;
  var values = sheet
    .getRange(2, PERCENT_COL_ - 2, n, 2)
    .getValues()
    .map(function (r) {
      return [r[0] === '' ? '' : percentValue_(r[0], r[1])];
    });
  sheet.getRange(2, PERCENT_COL_, n, 1).setValues(values).setNumberFormat(PERCENT_FORMAT_);
}

function resultsSheet_(rec, create) {
  var ss = spreadsheet_();
  if (rec.sheetId != null) {
    var found = ss.getSheets().filter(function (s) {
      return s.getSheetId() === rec.sheetId;
    })[0];
    if (found) return found;
  }
  if (!create) return null;
  var base = safeName_(rec.worksheet.title, 90);
  var name = base;
  for (var i = 2; ss.getSheetByName(name); i++) name = base + ' (' + i + ')';
  var sheet = ss.insertSheet(name);
  rec.sheetId = sheet.getSheetId();
  // Usuwamy domyślny pusty „Arkusz1”, jeśli został.
  var def = ss.getSheetByName('Arkusz1') || ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  return sheet;
}

function writeHeader_(sheet, ws) {
  migratePercentColumn_(sheet);
  var header = FIXED_COLS_BEFORE_.concat(
    ws.questions.map(function (q, i) {
      var label = (q.prompt || (q.type === 'table' ? 'Uzupełnij tabelę' : 'Uzupełnij luki')).replace(/\s+/g, ' ');
      return i + 1 + '. ' + (label.length > 60 ? label.slice(0, 59) + '…' : label);
    }),
    FIXED_COLS_AFTER_,
  );
  sheet.getRange(1, 1, 1, header.length).setValues([header]);
  sheet.setFrozenRows(1);
  return header;
}
