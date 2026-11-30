// Powiadomienia e-mail i codzienne zadanie (podsumowanie + wygaszanie udostępnień).

var DIGEST_SHEET_ = '_powiadomienia';

function notify_(mode, info) {
  if (mode === 'brak') return;
  if (mode === 'dzienne') {
    digestSheet_().appendRow([JSON.stringify(info)]);
    return;
  }
  try {
    if (MailApp.getRemainingDailyQuota() < 1) {
      // Limit wyczerpany – nie gubimy powiadomienia, trafi do jutrzejszego podsumowania.
      digestSheet_().appendRow([JSON.stringify(info)]);
      return;
    }
    MailApp.sendEmail({
      to: teacherEmail_(),
      subject: '✓ ' + info.student.name + ' (' + info.student.className + ') – ' + info.title,
      htmlBody: singleEmailHtml_(info),
      name: 'Karty pracy',
    });
  } catch (e) {
    console.error('Nie wysłano e-maila: ' + e.message);
    digestSheet_().appendRow([JSON.stringify(info)]);
  }
}

function scoreText_(info) {
  var s = info.maxAuto
    ? fmt_(info.score) + ' / ' + fmt_(info.maxAuto) + ' pkt (' + Shared.percent(info.score, info.maxAuto) + '%)'
    : 'brak zadań ocenianych automatycznie';
  if (info.maxManual) s += ' (+ ' + fmt_(info.maxManual) + ' pkt do oceny)';
  return s;
}

function singleEmailHtml_(info) {
  return (
    '<p><b>' +
    escapeHtml_(info.student.name) +
    '</b> (klasa ' +
    escapeHtml_(info.student.className) +
    ') wysłał(a) kartę pracy <b>' +
    escapeHtml_(info.title) +
    '</b>.</p>' +
    '<p>Wynik: <b>' +
    escapeHtml_(scoreText_(info)) +
    '</b></p>' +
    '<p><a href="' +
    escapeHtml_(info.pdfUrl) +
    '">Raport PDF</a> · <a href="' +
    escapeHtml_(info.folderUrl) +
    '">Folder ucznia</a> · <a href="' +
    escapeHtml_(spreadsheet_().getUrl()) +
    '">Arkusz z wynikami</a></p>'
  );
}

function digestSheet_() {
  var ss = spreadsheet_();
  var sh = ss.getSheetByName(DIGEST_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(DIGEST_SHEET_);
    sh.hideSheet();
  }
  return sh;
}

/** Uruchamiane codziennie przez trigger (instalowany w setup). */
function dailyJob() {
  withLock_(sendDigest_);
  expireSharing_();
}

function sendDigest_() {
  var sh = digestSheet_();
  var last = sh.getLastRow();
  if (last === 0) return;
  var items = sh
    .getRange(1, 1, last, 1)
    .getValues()
    .map(function (r) {
      try {
        return JSON.parse(r[0]);
      } catch (e) {
        return null;
      }
    })
    .filter(Boolean);
  if (items.length === 0) {
    sh.clear();
    return;
  }
  var byTitle = {};
  items.forEach(function (it) {
    (byTitle[it.title] = byTitle[it.title] || []).push(it);
  });
  var html = Object.keys(byTitle)
    .map(function (title) {
      var list = byTitle[title];
      return (
        '<h3>' +
        escapeHtml_(title) +
        ' – ' +
        list.length +
        ' ' +
        (list.length === 1 ? 'zgłoszenie' : 'zgłoszeń') +
        '</h3><table cellpadding="4" style="border-collapse:collapse">' +
        list
          .map(function (it) {
            return (
              '<tr><td>' +
              escapeHtml_(it.student.className) +
              '</td><td>' +
              escapeHtml_(it.student.name) +
              '</td><td>' +
              escapeHtml_(scoreText_(it)) +
              '</td><td><a href="' +
              escapeHtml_(it.pdfUrl) +
              '">PDF</a></td></tr>'
            );
          })
          .join('') +
        '</table>'
      );
    })
    .join('');
  MailApp.sendEmail({
    to: teacherEmail_(),
    subject: 'Karty pracy – podsumowanie dnia (' + items.length + ')',
    htmlBody: html + '<p><a href="' + escapeHtml_(spreadsheet_().getUrl()) + '">Arkusz z wynikami</a></p>',
    name: 'Karty pracy',
  });
  sh.clear();
}

function expireSharing_() {
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var it = defsFolder_().getFiles();
  while (it.hasNext()) {
    var f = it.next();
    var rec;
    try {
      rec = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
    } catch (e) {
      continue;
    }
    if (rec.shared && rec.shareUntil && today > rec.shareUntil) {
      try {
        var folder = getFolderOrNull_(rec.resultsFolderId);
        if (folder) folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
        rec.shared = false;
        rec.shareUntil = null;
        f.setContent(JSON.stringify(rec));
      } catch (e) {
        console.error('Nie udało się wyłączyć udostępniania ' + rec.id + ': ' + e.message);
      }
    }
  }
}
