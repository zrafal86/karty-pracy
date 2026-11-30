// Test integracyjny backendu: zbudowany plik Apps Script uruchamiany w node:vm z atrapami usług Google.
import vm from 'node:vm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildGasBundle } from '../scripts/build-gas.mjs';
import { EXAMPLE_TEXT, parseWorksheet } from '../shared/textFormat';
import type { Answers, Worksheet } from '../shared/model';
import { createGasEnv } from './fakes';

let bundle: string;
let buildId: string;
beforeAll(async () => {
  ({ bundle, buildId } = await buildGasBundle());
});

type Env = ReturnType<typeof createGasEnv>;
let g: Env;
let ctx: vm.Context & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let token: string;

function post(body: object) {
  const out = ctx.doPost({ postData: { contents: JSON.stringify(body) } });
  return JSON.parse(out.content);
}
function get(params: Record<string, string>) {
  return JSON.parse(ctx.doGet({ parameter: params }).content);
}

const example = (over: Partial<Worksheet> = {}): Worksheet => ({
  ...parseWorksheet(EXAMPLE_TEXT).worksheet,
  deadline: undefined,
  ...over,
});

const student = { name: 'Jan Kowalski', className: '4b' };
const SID = 'sub-0001-aaaa-bbbb';

function perfectAnswers(fileId: string): Answers {
  return {
    q1: { type: 'single', choice: 1 },
    q2: { type: 'multi', choices: [0, 2] },
    q3: { type: 'truefalse', value: true },
    q4: { type: 'short', text: 'połowa' },
    q5: { type: 'gaps', values: ['2/4', '4/8'] },
    q6: { type: 'matching', values: ['0,5', '0,25', '0,1'] },
    q7: { type: 'ordering', items: ['1/8', '1/4', '1/2'] },
    q8: { type: 'open', text: 'Część całości' },
    q9: { type: 'file', files: [{ fileId, name: 'zeszyt.jpg' }] },
  };
}

function save(ws: Worksheet) {
  const r = post({ action: 'save', token, worksheet: ws, text: '# tekst' });
  expect(r.ok, JSON.stringify(r.error)).toBe(true);
  return r.data.id as string;
}

function upload(id: string, over: object = {}) {
  return post({
    action: 'upload',
    worksheetId: id,
    submissionId: SID,
    student,
    questionId: 'q9',
    name: 'zeszyt.jpg',
    mimeType: 'image/jpeg',
    dataBase64: Buffer.from('fake-jpeg-bytes').toString('base64'),
    ...over,
  });
}

function submit(id: string, answers: Answers, submissionId = SID) {
  return post({
    action: 'submit',
    submission: {
      submissionId,
      worksheetId: id,
      student,
      answers,
      startedAt: new Date().toISOString(),
      submittedAt: new Date().toISOString(),
    },
  });
}

beforeEach(() => {
  g = createGasEnv();
  ctx = vm.createContext({ ...g.env });
  vm.runInContext(bundle, ctx, { filename: 'apps-script.js' });
  ctx.setup();
  token = g.props.get('TEACHER_TOKEN')!;
});

describe('setup', () => {
  it('tworzy folder, arkusz, token i trigger – idempotentnie', () => {
    ctx.setup();
    expect(g.drive.roots.map((f) => f.name)).toEqual(['Karty pracy']);
    expect(g.spreadsheets.size).toBe(1);
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    expect(g.triggers).toEqual(['dailyJob']);
  });
});

describe('nauczyciel', () => {
  it('odrzuca zły token', () => {
    expect(post({ action: 'ping', token: 'zly' }).error.code).toBe('unauthorized');
    expect(post({ action: 'list' }).error.code).toBe('unauthorized');
  });

  it('ping i strona główna zwracają skrót wersji skryptu', () => {
    expect(buildId).toMatch(/^[0-9a-f]{10}$/);
    expect(post({ action: 'ping', token }).data.build).toBe(buildId);
    expect(get({}).data.build).toBe(buildId);
  });

  it('ping, save, list, load', () => {
    expect(post({ action: 'ping', token }).data.email).toBe('nauczyciel@example.com');
    const id = save(example());
    expect(id).toMatch(/^[a-z0-9]{12}$/);

    const list = post({ action: 'list', token }).data;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id, title: 'Ułamki – powtórka', submissions: 0, closed: false, shared: false });

    const loaded = post({ action: 'load', token, id }).data;
    expect(loaded.text).toBe('# tekst');
    expect(loaded.worksheet.questions).toHaveLength(9);

    // Aktualizacja zachowuje id i folder
    const again = post({ action: 'save', token, worksheet: { ...loaded.worksheet, title: 'Nowy tytuł' }, text: 'x' });
    expect(again.data.id).toBe(id);
    expect(post({ action: 'list', token }).data).toHaveLength(1);
    const ss = [...g.spreadsheets.values()][0];
    expect(ss.sheets.map((s) => s.name)).toEqual(['Ułamki – powtórka']);
    expect(ss.sheets[0].rows[0].slice(0, 8)).toEqual([
      'Wysłano', 'Klasa', 'Uczeń', 'Punkty (auto)', 'Maks. (auto)', 'Procent (auto)', 'Do oceny ręcznej (maks.)',
      '1. Ile to 1/2 + 1/4?',
    ]);
  });

  it('waliduje kartę', () => {
    expect(post({ action: 'save', token, worksheet: { title: '', questions: [] } }).error.code).toBe('invalid');
  });
});

describe('uczeń', () => {
  it('pobiera kartę bez odpowiedzi', () => {
    const id = save(example());
    const r = get({ action: 'sheet', id });
    expect(r.ok).toBe(true);
    expect(r.data.questions).toHaveLength(9);
    expect(JSON.stringify(r.data)).not.toContain('"correct":');
    expect(get({ action: 'sheet', id: 'nieistnieje1' }).error.code).toBe('not_found');
    expect(get({ action: 'sheet', id: '../x' }).error.code).toBe('not_found');
  });

  it('upload: zapisuje plik w folderze ucznia, odrzuca zły typ i za duży plik', () => {
    const id = save(example());
    const ok = upload(id);
    expect(ok.ok, JSON.stringify(ok.error)).toBe(true);
    expect(ok.data.name).toBe('zeszyt.jpg');

    const paths = g.drive.walk(g.drive.roots[0]).map((x) => x.path);
    expect(paths).toContain('Karty pracy/Ułamki – powtórka – wyniki/4b Jan Kowalski (sub-)/zad9_zeszyt.jpg');

    expect(upload(id, { name: 'virus.exe', mimeType: 'application/x-msdownload' }).error.code).toBe('bad_type');
    const big = Buffer.alloc(10 * 1024 * 1024 + 1).toString('base64');
    expect(upload(id, { dataBase64: big }).error.code).toBe('too_big');
    expect(upload(id, { questionId: 'q1' }).error.code).toBe('invalid');
  });

  it('submit: ocena, PDF, JSON, wiersz w arkuszu, e-mail, licznik; duplikat ignorowany', () => {
    const id = save(example());
    const fileId = upload(id).data.fileId;
    const r = submit(id, perfectAnswers(fileId));
    expect(r.ok, JSON.stringify(r.error)).toBe(true);
    expect(r.data).toEqual({ score: 7, maxAuto: 7, maxManual: 3 });

    const files = g.drive.walk(g.drive.roots[0]).map((x) => x.path);
    expect(files).toContain('Karty pracy/Ułamki – powtórka – wyniki/4b Jan Kowalski (sub-)/4b Jan Kowalski – Ułamki – powtórka.pdf');
    expect(files).toContain('Karty pracy/Ułamki – powtórka – wyniki/4b Jan Kowalski (sub-)/odpowiedzi.json');

    const sheet = [...g.spreadsheets.values()][0].sheets[0];
    expect(sheet.rows).toHaveLength(2);
    const row = sheet.rows[1];
    expect(row.slice(1, 7)).toEqual(['4b', 'Jan Kowalski', 7, 7, 1, 3]);
    expect(sheet.formats.get('2:6')).toBe('0%');
    expect(row[7]).toBe('✓ 3/4');
    expect(row[14]).toBe('✎ Część całości');
    expect(row[17]).toContain(fileId); // kolumna „Pliki”

    expect(g.mails).toHaveLength(1);
    expect(g.mails[0].to).toBe('nauczyciel@example.com');
    expect(g.mails[0].subject).toContain('Jan Kowalski');
    expect(g.mails[0].htmlBody).toContain('7 / 7 pkt (100%)');
    const pdf = g.drive.walk(g.drive.roots[0]).find((x) => x.path.endsWith('.pdf'))!;
    expect(pdf.file.content.toString()).toContain('<b>7 / 7</b> (100%)');

    expect(post({ action: 'list', token }).data[0].submissions).toBe(1);

    const dup = submit(id, perfectAnswers(fileId));
    expect(dup.data.duplicate).toBe(true);
    expect(sheet.rows).toHaveLength(2);
    expect(g.mails).toHaveLength(1);
  });

  it('submit: odrzuca obce pliki i nie pokazuje wyniku, gdy showScore=false', () => {
    const id = save(example({ showScore: false }));
    const r = submit(id, perfectAnswers('file-obcy'));
    expect(r.data).toEqual({});
    const json = g.drive.walk(g.drive.roots[0]).find((x) => x.path.endsWith('odpowiedzi.json'))!;
    expect(JSON.parse(json.file.content.toString()).answers.q9.files).toEqual([]);
  });

  it('submit e-maila: ocena kryteriów, oczyszczone załączniki, kryteria ✓/✗ w raporcie', () => {
    const ws = parseWorksheet(
      '# Poczta\n\n?@ Napisz {2 pkt}\npliki: a.pdf, b.exe\ndo = anna@x.pl\nzałącznik = a.pdf',
    ).worksheet;
    const id = save(ws);
    const r = submit(id, {
      q1: {
        type: 'email',
        to: 'anna@x.pl',
        cc: '',
        bcc: '',
        subject: 'Hej',
        body: 'Treść',
        attachments: ['a.pdf', 'spoza-pulpitu.zip', 'a.pdf'],
        sent: true,
      },
    });
    expect(r.ok, JSON.stringify(r.error)).toBe(true);
    expect(r.data).toEqual({ score: 2, maxAuto: 2, maxManual: 0 });

    const all = g.drive.walk(g.drive.roots[0]);
    const json = all.find((x) => x.path.endsWith('odpowiedzi.json'))!;
    expect(JSON.parse(json.file.content.toString()).answers.q1.attachments).toEqual(['a.pdf']);
    const pdf = all.find((x) => x.path.endsWith('.pdf'))!;
    expect(pdf.file.content.toString()).toContain('✓ Do dokładnie: anna@x.pl');

    const row = [...g.spreadsheets.values()][0].sheets[0].rows[1];
    expect(row[7]).toContain('Temat: Hej');
  });

  it('submit tabeli z kafelkami i dopasowania z dystraktorem', () => {
    const ws = parseWorksheet(
      ['# Mapa', '', '?#', 'Polska | [Warszawa]', '[Niemcy] | Berlin', '', '?= Dopasuj', 'a = 1', 'b = 2', 'dodatkowe: 3'].join('\n'),
    ).worksheet;
    const id = save(ws);
    const sheet = [...g.spreadsheets.values()][0].sheets[0];
    expect(sheet.rows[0][7]).toBe('1. Uzupełnij tabelę');

    const pub = get({ action: 'sheet', id }).data;
    expect(pub.questions[0]).not.toHaveProperty('blanks');
    expect(pub.questions[0].rows).toEqual([['Polska', null], [null, 'Berlin']]);
    expect([...pub.questions[1].right].sort()).toEqual(['1', '2', '3']);

    const r = submit(id, {
      q1: { type: 'table', values: ['Warszawa', 'Rzym'] },
      q2: { type: 'matching', values: ['1', '3'] },
    });
    expect(r.data).toEqual({ score: 1, maxAuto: 2, maxManual: 0 });
    expect(sheet.rows[1][7]).toBe('◐ Polska | [Warszawa]; [Rzym] | Berlin');
  });

  it('procent: częściowy wynik i dopisanie kolumny w zakładce sprzed aktualizacji', () => {
    const id = save(example());
    const sheet = [...g.spreadsheets.values()][0].sheets[0];
    // Zakładka w starym układzie (bez kolumny z procentem) z jednym wysłanym zgłoszeniem.
    sheet.rows = [
      ['Wysłano', 'Klasa', 'Uczeń', 'Punkty (auto)', 'Maks. (auto)', 'Do oceny ręcznej (maks.)', '1. Pytanie'],
      ['2026-11-01', '4a', 'Ola', 3.5, 7, 3, '✓ 3/4'],
    ];
    const answers = perfectAnswers('x');
    answers.q1 = { type: 'single', choice: 0 };
    answers.q3 = { type: 'truefalse', value: false };
    expect(submit(id, answers).data).toEqual({ score: 5, maxAuto: 7, maxManual: 3 });

    expect(sheet.rows[0].slice(3, 8)).toEqual(['Punkty (auto)', 'Maks. (auto)', 'Procent (auto)', 'Do oceny ręcznej (maks.)', '1. Pytanie']);
    expect(sheet.rows[1].slice(3, 7)).toEqual([3.5, 7, 0.5, 3]);
    expect(sheet.rows[2].slice(3, 7)).toEqual([5, 7, 0.7143, 3]);
    expect(g.mails[0].htmlBody).toContain('5 / 7 pkt (71%)');
  });

  it('karta zamknięta ręcznie albo po terminie', () => {
    const id = save(example());
    post({ action: 'close', token, id, closed: true });
    expect(get({ action: 'sheet', id }).error.code).toBe('closed');
    expect(submit(id, {}).error.code).toBe('closed');

    const old = save(example({ deadline: '2020-01-01' }));
    expect(get({ action: 'sheet', id: old }).error.code).toBe('closed');
    expect(post({ action: 'list', token }).data.find((x: { id: string }) => x.id === old).closed).toBe(true);
  });
});

describe('udostępnianie i zadanie dzienne', () => {
  it('udostępnia folder linkiem i wygasza po terminie', () => {
    const id = save(example());
    const r = post({ action: 'share', token, id, shared: true });
    expect(r.data.shared).toBe(true);
    expect(r.data.shareUntil).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const folder = [...g.drive.folders.values()].find((f) => f.name.endsWith('– wyniki'))!;
    expect(folder.sharing).toBe('ANYONE_WITH_LINK');

    // Udajemy, że data wygaśnięcia minęła.
    const def = [...g.drive.files.values()].find((f) => f.name === `${id}.json`)!;
    def.setContent(JSON.stringify({ ...JSON.parse(def.content.toString()), shareUntil: '2000-01-01' }));
    ctx.dailyJob();
    expect(folder.sharing).toBe('PRIVATE');
    expect(post({ action: 'list', token }).data[0].shared).toBe(false);
  });

  it('czytelny błąd, gdy domena blokuje udostępnianie', () => {
    const id = save(example());
    g.drive.blockSharing = true;
    expect(post({ action: 'share', token, id, shared: true }).error.code).toBe('share_failed');
  });

  it('tryb „dzienne”: brak e-maila od razu, jedno podsumowanie z zadania dziennego', () => {
    const id = save(example({ email: 'dzienne' }));
    submit(id, perfectAnswers('x'), 'sub-0001-aaaa-0001');
    submit(id, perfectAnswers('x'), 'sub-0002-aaaa-0002');
    expect(g.mails).toHaveLength(0);
    ctx.dailyJob();
    expect(g.mails).toHaveLength(1);
    expect(g.mails[0].subject).toContain('(2)');
    ctx.dailyJob();
    expect(g.mails).toHaveLength(1);
  });
});
