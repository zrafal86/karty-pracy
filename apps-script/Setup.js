/**
 * Jednorazowa konfiguracja. Uruchom z edytora Apps Script (Uruchom → setup)
 * i zaakceptuj uprawnienia. Można uruchamiać wielokrotnie – nic nie zostanie zduplikowane.
 */
function setup() {
  var p = props_();

  var root = getFolderOrNull_(p.getProperty('ROOT_FOLDER_ID'));
  if (!root) {
    root = DriveApp.createFolder('Karty pracy');
    p.setProperty('ROOT_FOLDER_ID', root.getId());
  }

  var defs = getFolderOrNull_(p.getProperty('DEFS_FOLDER_ID'));
  if (!defs) {
    defs = root.createFolder('_definicje (nie usuwaj)');
    p.setProperty('DEFS_FOLDER_ID', defs.getId());
  }

  var ss = getSpreadsheetOrNull_(p.getProperty('SHEET_ID'));
  if (!ss) {
    ss = SpreadsheetApp.create('Karty pracy – wyniki');
    DriveApp.getFileById(ss.getId()).moveTo(root);
    p.setProperty('SHEET_ID', ss.getId());
  }

  if (!p.getProperty('TEACHER_TOKEN')) {
    p.setProperty('TEACHER_TOKEN', Utilities.getUuid().replace(/-/g, ''));
  }
  if (!p.getProperty('TEACHER_EMAIL')) {
    p.setProperty('TEACHER_EMAIL', Session.getEffectiveUser().getEmail());
  }

  installDailyTrigger_();

  var msg = [
    'Gotowe!',
    'Folder: ' + root.getUrl(),
    'Arkusz z wynikami: ' + ss.getUrl(),
    'TOKEN NAUCZYCIELA (wklej w edytorze kart): ' + p.getProperty('TEACHER_TOKEN'),
    'Teraz: Wdróż → Nowe wdrożenie → Aplikacja internetowa (Wykonaj jako: Ja, Dostęp: Każdy).',
  ].join('\n');
  console.log(msg);
  return msg;
}

/** Pokazuje token ponownie (gdy zginął). */
function showToken() {
  var t = props_().getProperty('TEACHER_TOKEN');
  console.log(t ? 'TOKEN NAUCZYCIELA: ' + t : 'Najpierw uruchom setup.');
  return t;
}

/** Generuje nowy token (stary przestaje działać w edytorze). */
function resetToken() {
  props_().setProperty('TEACHER_TOKEN', Utilities.getUuid().replace(/-/g, ''));
  return showToken();
}

function installDailyTrigger_() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'dailyJob';
  });
  if (!exists) {
    ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(17).create();
  }
}

function getFolderOrNull_(id) {
  if (!id) return null;
  try {
    var f = DriveApp.getFolderById(id);
    return f.isTrashed() ? null : f;
  } catch (e) {
    return null;
  }
}

function getSpreadsheetOrNull_(id) {
  if (!id) return null;
  try {
    return SpreadsheetApp.openById(id);
  } catch (e) {
    return null;
  }
}

function rootFolder_() {
  var f = getFolderOrNull_(props_().getProperty('ROOT_FOLDER_ID'));
  if (!f) throw apiError_('not_setup', 'Brak folderu „Karty pracy” – uruchom ponownie funkcję setup.');
  return f;
}

function defsFolder_() {
  var f = getFolderOrNull_(props_().getProperty('DEFS_FOLDER_ID'));
  if (!f) throw apiError_('not_setup', 'Brak folderu z definicjami – uruchom ponownie funkcję setup.');
  return f;
}

function spreadsheet_() {
  var ss = getSpreadsheetOrNull_(props_().getProperty('SHEET_ID'));
  if (!ss) throw apiError_('not_setup', 'Brak arkusza wyników – uruchom ponownie funkcję setup.');
  return ss;
}
