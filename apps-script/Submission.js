// Przesyłanie plików i odpowiedzi przez ucznia.

var SUBMISSION_ID_RE_ = /^[\w-]{8,64}$/;

function validateStudent_(student) {
  var name = safeName_(str_(student && student.name, 80), 80);
  var className = safeName_(str_(student && student.className, 20), 20);
  if (!student || name === 'bez nazwy' || className === 'bez nazwy') {
    throw apiError_('invalid', 'Podaj imię, nazwisko i klasę.');
  }
  return { name: name, className: className };
}

function studentFolderName_(student, submissionId) {
  return student.className + ' ' + student.name + ' (' + submissionId.slice(0, 4) + ')';
}

/** Folder ucznia w folderze wyników karty (tworzony przy pierwszym pliku albo wysłaniu). */
function studentFolder_(rec, student, submissionId, alreadyLocked) {
  var results = getFolderOrNull_(rec.resultsFolderId);
  if (!results) throw apiError_('not_found', 'Folder z wynikami tej karty nie istnieje.');
  var name = studentFolderName_(student, submissionId);
  var findOrCreate = function () {
    var it = results.getFoldersByName(name);
    return it.hasNext() ? it.next() : results.createFolder(name);
  };
  return alreadyLocked ? findOrCreate() : withLock_(findOrCreate);
}

function findQuestion_(ws, id) {
  for (var i = 0; i < ws.questions.length; i++) {
    if (ws.questions[i].id === id) return { q: ws.questions[i], index: i };
  }
  return null;
}

// ---------------- Upload ----------------

function apiUpload_(body) {
  if (!body || !SUBMISSION_ID_RE_.test(String(body.submissionId))) throw apiError_('invalid', 'Brak identyfikatora zgłoszenia.');
  var rec = openDef_(body.worksheetId, GRACE_MS_);
  var student = validateStudent_(body.student);
  var found = findQuestion_(rec.worksheet, body.questionId);
  if (!found || found.q.type !== 'file') throw apiError_('invalid', 'To pytanie nie przyjmuje plików.');
  var q = found.q;

  var name = safeName_(str_(body.name, 120), 120);
  var mime = str_(body.mimeType, 120) || 'application/octet-stream';
  if (!fileAllowed_(name, mime, q.accept)) {
    throw apiError_('bad_type', 'Ten typ pliku nie jest dozwolony w tym zadaniu.');
  }

  var bytes;
  try {
    bytes = Utilities.base64Decode(String(body.dataBase64 || ''));
  } catch (e) {
    throw apiError_('invalid', 'Uszkodzony plik.');
  }
  if (!bytes.length) throw apiError_('invalid', 'Plik jest pusty.');
  if (bytes.length > q.maxSizeMB * 1024 * 1024) {
    throw apiError_('too_big', 'Plik jest za duży (limit ' + q.maxSizeMB + ' MB).');
  }

  var folder = studentFolder_(rec, student, body.submissionId);
  var prefix = 'zad' + (found.index + 1) + '_';
  // Zabezpieczenie przed zalaniem folderu (uczeń może usuwać pliki z listy i wgrywać ponownie).
  var count = 0;
  var it = folder.getFiles();
  while (it.hasNext()) if (it.next().getName().indexOf(prefix) === 0) count++;
  if (count >= q.maxFiles * 3) throw apiError_('too_many', 'Przesłano już za dużo plików do tego zadania.');

  var file = folder.createFile(Utilities.newBlob(bytes, mime, prefix + name));
  return { fileId: file.getId(), name: name, url: file.getUrl() };
}

function fileAllowed_(name, mime, kinds) {
  var lower = name.toLowerCase();
  return (kinds || []).some(function (k) {
    var mimes = Shared.FILE_KIND_MIME[k] || [];
    var exts = Shared.FILE_KIND_EXT[k] || [];
    return (
      mimes.indexOf(mime) >= 0 ||
      exts.some(function (ext) {
        return lower.slice(-ext.length) === ext;
      })
    );
  });
}

// ---------------- Wysłanie odpowiedzi ----------------

function apiSubmit_(s) {
  if (!s || !SUBMISSION_ID_RE_.test(String(s.submissionId))) throw apiError_('invalid', 'Brak identyfikatora zgłoszenia.');
  var p = props_();
  var dupKey = 'sub_' + s.submissionId;
  var prev = p.getProperty(dupKey);
  if (prev) return withDuplicateFlag_(JSON.parse(prev));

  var rec = openDef_(s.worksheetId, GRACE_MS_);
  var ws = rec.worksheet;
  var student = validateStudent_(s.student);
  var answers = sanitizeAnswers_(ws, s.answers);
  var result = Shared.grade(ws, answers);

  return withLock_(function () {
    // Druga kontrola już pod blokadą (równoległe ponowienia z przeglądarki).
    var again = p.getProperty(dupKey);
    if (again) return withDuplicateFlag_(JSON.parse(again));

    var folder = studentFolder_(rec, student, s.submissionId, true);
    var files = collectFiles_(ws, answers, folder);
    var submittedAt = nowStr_();

    var html = reportHtml_(rec, student, answers, result, files, submittedAt);
    var pdfName = safeName_(student.className + ' ' + student.name + ' – ' + ws.title, 120) + '.pdf';
    var pdf = folder.createFile(Utilities.newBlob(html, 'text/html', 'raport.html').getAs('application/pdf').setName(pdfName));
    folder.createFile(
      'odpowiedzi.json',
      JSON.stringify({ submissionId: s.submissionId, student: student, answers: answers, result: result, submittedAt: submittedAt }, null, 2),
      'application/json',
    );

    appendResultRow_(rec, student, answers, result, files, pdf.getUrl(), s.submissionId, submittedAt);

    var info = {
      worksheetId: rec.id,
      title: ws.title,
      student: student,
      score: result.score,
      maxAuto: result.maxAuto,
      maxManual: result.maxManual,
      pdfUrl: pdf.getUrl(),
      folderUrl: folder.getUrl(),
      submittedAt: submittedAt,
    };
    notify_(ws.email, info);

    p.setProperty('count_' + rec.id, String(Number(p.getProperty('count_' + rec.id) || 0) + 1));
    var response = ws.showScore ? { score: result.score, maxAuto: result.maxAuto, maxManual: result.maxManual } : {};
    p.setProperty(dupKey, JSON.stringify(response));
    return response;
  });
}

function withDuplicateFlag_(r) {
  r.duplicate = true;
  return r;
}

/** Zostawia tylko odpowiedzi na istniejące pytania, właściwego typu, z przyciętymi tekstami. */
function sanitizeAnswers_(ws, answers) {
  var out = {};
  if (!answers || typeof answers !== 'object') return out;
  ws.questions.forEach(function (q) {
    var a = answers[q.id];
    if (!a || a.type !== q.type) return;
    var clip = function (v) {
      return typeof v === 'string' ? v.slice(0, 5000) : '';
    };
    var arr = function (v) {
      return Array.isArray(v) ? v.slice(0, 100) : [];
    };
    switch (q.type) {
      case 'single':
        out[q.id] = { type: 'single', choice: Number(a.choice) };
        break;
      case 'multi':
        out[q.id] = { type: 'multi', choices: arr(a.choices).map(Number) };
        break;
      case 'truefalse':
        out[q.id] = { type: 'truefalse', value: a.value === true };
        break;
      case 'short':
      case 'open':
        out[q.id] = { type: q.type, text: clip(a.text) };
        break;
      case 'gaps':
      case 'matching':
      case 'table':
        out[q.id] = { type: q.type, values: arr(a.values).map(clip) };
        break;
      case 'ordering':
        out[q.id] = { type: 'ordering', items: arr(a.items).map(clip) };
        break;
      case 'file':
        out[q.id] = {
          type: 'file',
          files: arr(a.files).map(function (f) {
            return { fileId: str_(f && f.fileId, 100), name: str_(f && f.name, 200) };
          }),
        };
        break;
      case 'email':
        // Załączniki tylko z „pulpitu” zdefiniowanego przez nauczyciela.
        out[q.id] = {
          type: 'email',
          to: str_(a.to, 1000),
          cc: str_(a.cc, 1000),
          bcc: str_(a.bcc, 1000),
          subject: str_(a.subject, 500),
          body: str_(a.body, 10000),
          attachments: arr(a.attachments).filter(function (f, i, all) {
            return typeof f === 'string' && (q.files || []).indexOf(f) >= 0 && all.indexOf(f) === i;
          }),
          sent: a.sent === true,
        };
        break;
    }
  });
  return out;
}

/** Sprawdza, że pliki naprawdę leżą w folderze ucznia, i dodaje linki. */
function collectFiles_(ws, answers, folder) {
  var out = [];
  ws.questions.forEach(function (q, i) {
    var a = answers[q.id];
    if (!a || a.type !== 'file') return;
    a.files = a.files.filter(function (f) {
      try {
        var file = DriveApp.getFileById(f.fileId);
        var parents = file.getParents();
        var inFolder = false;
        while (parents.hasNext()) if (parents.next().getId() === folder.getId()) inFolder = true;
        if (!inFolder) return false;
        f.url = file.getUrl();
        out.push({ question: i + 1, name: f.name, url: f.url });
        return true;
      } catch (e) {
        return false;
      }
    });
  });
  return out;
}

function appendResultRow_(rec, student, answers, result, files, pdfUrl, submissionId, submittedAt) {
  var sheet = resultsSheet_(rec, true);
  if (sheet.getLastRow() === 0) writeHeader_(sheet, rec.worksheet);
  else migratePercentColumn_(sheet);
  var perQuestion = rec.worksheet.questions.map(function (q, i) {
    var r = result.questions[i];
    var answer = Shared.describeAnswer(q, answers[q.id]);
    if (r.score === null) return '✎ ' + answer;
    var mark = r.score >= r.max ? '✓' : r.score > 0 ? '◐' : '✗';
    return mark + ' ' + answer;
  });
  var row = [submittedAt, student.className, student.name, result.score, result.maxAuto, percentValue_(result.score, result.maxAuto), result.maxManual]
    .concat(perQuestion)
    .concat([
      '',
      files
        .map(function (f) {
          return f.url;
        })
        .join('\n'),
      pdfUrl,
      submissionId,
    ]);
  sheet.appendRow(row);
  sheet.getRange(sheet.getLastRow(), PERCENT_COL_).setNumberFormat(PERCENT_FORMAT_);
  saveRecId_(rec);
}

/** resultsSheet_ mogło utworzyć nową zakładkę (np. usuniętą przez nauczyciela) – zapamiętaj jej id. */
function saveRecId_(rec) {
  var stored = readDef_(rec.id);
  if (stored && stored.sheetId !== rec.sheetId) {
    stored.sheetId = rec.sheetId;
    writeDef_(stored);
  }
}

// ---------------- Raport PDF ----------------

function reportHtml_(rec, student, answers, result, files, submittedAt) {
  var ws = rec.worksheet;
  var rows = ws.questions
    .map(function (q, i) {
      var r = result.questions[i];
      var pts = r.score === null ? '— / ' + fmt_(r.max) + ' (ocena nauczyciela)' : fmt_(r.score) + ' / ' + fmt_(r.max);
      var color = r.score === null ? '#555' : r.score >= r.max ? '#2f6b4f' : r.score > 0 ? '#9a5b00' : '#b3261e';
      var answer = Shared.describeAnswer(q, answers[q.id]);
      var qFiles = files.filter(function (f) {
        return f.question === i + 1;
      });
      if (qFiles.length) {
        answer = qFiles
          .map(function (f) {
            return '<a href="' + escapeHtml_(f.url) + '">' + escapeHtml_(f.name) + '</a>';
          })
          .join('<br>');
      } else {
        answer = escapeHtml_(answer);
      }
      var prompt = q.prompt || '';
      if (q.type === 'gaps') {
        prompt =
          (prompt ? prompt + '\n' : '') +
          q.parts
            .map(function (p, j) {
              return p + (j < q.gaps.length ? '[' + (j + 1) + ']' : '');
            })
            .join('');
      }
      return (
        '<tr><td class="n">' +
        (i + 1) +
        '</td><td><div class="q">' +
        escapeHtml_(prompt) +
        '</div><div class="a"><b>Odpowiedź:</b> ' +
        answer +
        '</div>' +
        (r.score === null ? '' : correctHtml_(q, answers[q.id])) +
        '</td><td class="p" style="color:' +
        color +
        '">' +
        pts +
        '</td></tr>'
      );
    })
    .join('');

  return (
    '<html><head><meta charset="utf-8"><style>' +
    'body{font-family:Arial,sans-serif;font-size:11pt;color:#1d1d1f}' +
    'h1{font-size:16pt;margin:0 0 4px}.meta{color:#555;margin-bottom:12px}' +
    'table{border-collapse:collapse;width:100%}td{border-top:1px solid #ddd;padding:8px 6px;vertical-align:top}' +
    '.n{width:24px;color:#777;font-weight:bold}.p{width:120px;text-align:right;font-weight:bold}' +
    '.q{white-space:pre-wrap;font-weight:bold;margin-bottom:4px}.a{white-space:pre-wrap}.c{color:#555;font-size:10pt;margin-top:2px}' +
    '.sum{font-size:13pt;margin:10px 0 16px;padding:8px 10px;background:#eef5f0}' +
    '</style></head><body>' +
    '<h1>' +
    escapeHtml_(ws.title) +
    '</h1>' +
    '<div class="meta">' +
    escapeHtml_(student.name) +
    ', klasa ' +
    escapeHtml_(student.className) +
    ' · wysłano ' +
    escapeHtml_(submittedAt) +
    '</div>' +
    '<div class="sum">Punkty (automatycznie): <b>' +
    fmt_(result.score) +
    ' / ' +
    fmt_(result.maxAuto) +
    '</b>' +
    (result.maxAuto ? ' (' + Shared.percent(result.score, result.maxAuto) + '%)' : '') +
    (result.maxManual ? ' · do oceny przez nauczyciela: ' + fmt_(result.maxManual) + ' pkt' : '') +
    '</div>' +
    '<table>' +
    rows +
    '</table></body></html>'
  );
}

function correctHtml_(q, answer) {
  if (q.type === 'email') {
    return (
      '<div class="c"><b>Kryteria:</b>' +
      Shared.emailChecks(q, answer)
        .map(function (c) {
          return '<br>' + (c.ok ? '✓ ' : '✗ ') + escapeHtml_(c.label);
        })
        .join('') +
      '</div>'
    );
  }
  return '<div class="c"><b>Poprawnie:</b> ' + escapeHtml_(Shared.describeCorrect(q)) + '</div>';
}

function fmt_(n) {
  return String(n).replace('.', ',');
}
