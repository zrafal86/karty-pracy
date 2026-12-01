import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { EXAMPLE_TEXT, parseWorksheet, serializeWorksheet } from './textFormat';

describe('parseWorksheet', () => {
  it('parsuje przykładową kartę bez błędów', () => {
    const { worksheet, errors } = parseWorksheet(EXAMPLE_TEXT);
    expect(errors).toEqual([]);
    expect(worksheet.title).toBe('Ułamki – powtórka');
    expect(worksheet.deadline).toBe('2026-12-15');
    expect(worksheet.showScore).toBe(true);
    expect(worksheet.email).toBe('kazde');
    expect(worksheet.questions.map((q) => q.type)).toEqual([
      'single', 'multi', 'truefalse', 'short', 'gaps', 'matching', 'ordering', 'open', 'file',
    ]);
  });

  it('rozpoznaje szczegóły pytań', () => {
    const q = parseWorksheet(EXAMPLE_TEXT).worksheet.questions;
    expect(q[0]).toMatchObject({ id: 'q1', prompt: 'Ile to 1/2 + 1/4?', options: ['2/6', '3/4', '1/8'], correct: 1 });
    expect(q[1]).toMatchObject({ correct: [0, 2] });
    expect(q[2]).toMatchObject({ prompt: 'Ułamek 2/4 to to samo co 1/2.', correct: true });
    expect(q[3]).toMatchObject({ accepted: ['jedna druga', 'połowa'] });
    expect(q[4]).toMatchObject({ prompt: '', parts: ['Uzupełnij: 1/2 = ', ' = ', ''], gaps: [['2/4'], ['4/8']] });
    expect(q[5]).toMatchObject({ pairs: [['1/2', '0,5'], ['1/4', '0,25'], ['1/10', '0,1']] });
    expect(q[6]).toMatchObject({ items: ['1/8', '1/4', '1/2'] });
    expect(q[7]).toMatchObject({ points: 2 });
    expect(q[8]).toMatchObject({
      prompt: 'Prześlij zdjęcie rozwiązania zadania 5 z zeszytu.',
      maxFiles: 3,
      maxSizeMB: 10,
      accept: ['obrazy', 'pdf'],
    });
  });

  it('obsługuje luki z poleceniem i tekstem w osobnych liniach', () => {
    const { worksheet, errors } = parseWorksheet('# T\n\n?_ Uzupełnij zdania:\nAla ma [kota|psa].\nOla ma [rybkę].');
    expect(errors).toEqual([]);
    expect(worksheet.questions[0]).toMatchObject({
      prompt: 'Uzupełnij zdania:',
      parts: ['Ala ma ', '.\nOla ma ', '.'],
      gaps: [['kota', 'psa'], ['rybkę']],
    });
  });

  it('zgłasza błędy z numerami linii', () => {
    const { errors } = parseWorksheet(
      '# T\ntermin: 15.12.2026\n\n? Pytanie bez odpowiedzi\n\n? Wybór\n- a\n- b\n\nlinia bez sensu',
    );
    expect(errors.map((e) => e.line)).toEqual([2, 10, 4, 6]);
  });

  it('wymaga tytułu', () => {
    const { errors } = parseWorksheet('? A?\n= b');
    expect(errors[0].message).toMatch(/tytułu/);
  });

  it('pomija komentarze', () => {
    const { worksheet, errors } = parseWorksheet('# T\n// notatka\n? A?\n// też\n= b');
    expect(errors).toEqual([]);
    expect(worksheet.questions).toHaveLength(1);
  });
});

describe('serializeWorksheet', () => {
  it('round-trip: parse(serialize(x)) == x', () => {
    const first = parseWorksheet(EXAMPLE_TEXT).worksheet;
    const second = parseWorksheet(serializeWorksheet(first));
    expect(second.errors).toEqual([]);
    expect(second.worksheet).toEqual(first);
  });

  it('zachowuje wielokrotny wybór z jedną poprawną i luki z poleceniem', () => {
    const first = parseWorksheet('# T\n\n?? Wybierz:\n+ a\n- b\n\n?_ Polecenie {3 pkt}\nX [y] z').worksheet;
    expect(first.questions[0].type).toBe('multi');
    expect(first.questions[1]).toMatchObject({ prompt: 'Polecenie', points: 3 });
    expect(parseWorksheet(serializeWorksheet(first)).worksheet).toEqual(first);
  });
});

describe('e-mail (?@)', () => {
  const src = [
    '# T',
    '',
    '?@ Napisz e-mail. {3 pkt}',
    'Druga linia polecenia.',
    'od: ja@x.pl',
    'pliki: a.pdf, b.jpg',
    'do = anna@x.pl, ola@x.pl | kasia@x.pl',
    'UDW = (puste)',
    'temat ~ wycieczka',
    'tresc !~ siema',
    'załączniki = a.pdf',
  ].join('\n');

  it('parsuje ustawienia, kryteria i polecenie', () => {
    const { worksheet, errors } = parseWorksheet(src);
    expect(errors).toEqual([]);
    expect(worksheet.questions[0]).toEqual({
      id: 'q1',
      type: 'email',
      prompt: 'Napisz e-mail.\nDruga linia polecenia.',
      points: 3,
      from: 'ja@x.pl',
      files: ['a.pdf', 'b.jpg'],
      criteria: [
        { field: 'to', op: '=', values: ['anna@x.pl, ola@x.pl', 'kasia@x.pl'] },
        { field: 'bcc', op: '=', values: [''] },
        { field: 'subject', op: '~', values: ['wycieczka'] },
        { field: 'body', op: '!~', values: ['siema'] },
        { field: 'attachments', op: '=', values: ['a.pdf'] },
      ],
    });
  });

  it('round-trip', () => {
    const first = parseWorksheet(src).worksheet;
    expect(parseWorksheet(serializeWorksheet(first)).worksheet).toEqual(first);
  });

  it('zgłasza błędy', () => {
    const errs = (body: string) => parseWorksheet(`# T\n\n?@ Napisz\n${body}`).errors.map((e) => e.message);
    expect(errs('pliki: a.pdf')[0]).toMatch(/kryterium/);
    expect(errs('do =')[0]).toMatch(/Podaj wartość/);
    expect(errs('temat ~ (puste)')[0]).toMatch(/tylko z „=”/);
    expect(errs('pliki: a.pdf\nzałącznik = b.pdf')[0]).toMatch(/Pliku „b.pdf”/);
  });
});

describe('dopasowywanie (?=): styl, dodatkowe, powtórzenia', () => {
  const src = '# T\n\n?= Przyporządkuj: (styl: lista) {2 pkt}\npies = ssak\nkot = ssak\nwróbel = ptak\ndodatkowe: ryba | płaz';

  it('parsuje styl, dystraktory i powtarzające się prawe strony', () => {
    const { worksheet, errors } = parseWorksheet(src);
    expect(errors).toEqual([]);
    expect(worksheet.questions[0]).toEqual({
      id: 'q1',
      type: 'matching',
      prompt: 'Przyporządkuj:',
      points: 2,
      style: 'lista',
      pairs: [['pies', 'ssak'], ['kot', 'ssak'], ['wróbel', 'ptak']],
      extra: ['ryba', 'płaz'],
    });
  });

  it('domyślny styl „linie” nie jest zapisywany; round-trip', () => {
    const plain = parseWorksheet('# T\n\n?= Dopasuj: (styl: kreski)\na = 1\nb = 2').worksheet.questions[0];
    expect(plain).not.toHaveProperty('style');
    const first = parseWorksheet(src).worksheet;
    expect(serializeWorksheet(first)).toContain('?= Przyporządkuj: (styl: lista) {2 pkt}\n');
    expect(parseWorksheet(serializeWorksheet(first)).worksheet).toEqual(first);
  });

  it('zgłasza błędy', () => {
    const errs = (s: string) => parseWorksheet(`# T\n\n${s}`).errors.map((e) => e.message);
    expect(errs('?= D (styl: strzałki)\na = 1\nb = 2')[0]).toMatch(/Nieznany styl/);
    expect(errs('?= D\na = 1\nb = 2\ndodatkowe: 1')[0]).toMatch(/„1” jest już/);
    expect(errs('?= D\na = 1\nb = 1')[0]).toMatch(/dwa różne/);
  });
});

describe('tabela z kafelkami (?#)', () => {
  const src = [
    '# T',
    '',
    '?# Uzupełnij tabelę: {3 pkt}',
    '| Państwo | Stolica |',
    '|---|---|',
    '| Polska | [Warszawa] |',
    '| [Niemcy] | Berlin |',
    '| Francja | [ Paryż ] |',
    'dodatkowe: Rzym | Madryt',
  ].join('\n');

  it('parsuje nagłówek, puste pola i dodatkowe kafelki', () => {
    const { worksheet, errors } = parseWorksheet(src);
    expect(errors).toEqual([]);
    expect(worksheet.questions[0]).toEqual({
      id: 'q1',
      type: 'table',
      prompt: 'Uzupełnij tabelę:',
      points: 3,
      head: ['Państwo', 'Stolica'],
      rows: [
        ['Polska', null],
        [null, 'Berlin'],
        ['Francja', null],
      ],
      blanks: ['Warszawa', 'Niemcy', 'Paryż'],
      extra: ['Rzym', 'Madryt'],
    });
  });

  it('bez nagłówka i bez polecenia; round-trip', () => {
    const t = parseWorksheet('# T\n\n?#\na | [b] | c\n[d] | e | f').worksheet.questions[0];
    expect(t).toMatchObject({ prompt: '', rows: [['a', null, 'c'], [null, 'e', 'f']], blanks: ['b', 'd'] });
    expect(t).not.toHaveProperty('head');
    const first = parseWorksheet(src).worksheet;
    expect(parseWorksheet(serializeWorksheet(first)).worksheet).toEqual(first);
  });

  it('zgłasza błędy', () => {
    const errs = (body: string) => parseWorksheet(`# T\n\n?# Tabela\n${body}`).errors.map((e) => e.message);
    expect(errs('a | [b]\nc')[0]).toMatch(/Wiersz 2 ma 1 kom\., a powinien mieć 2/);
    expect(errs('a | ok. [5] mln')[0]).toMatch(/całą komórkę/);
    expect(errs('a | b')[0]).toMatch(/Zaznacz puste pola/);
    expect(errs('a | []')[0]).toMatch(/musi zawierać/);
    expect(errs('')[0]).toMatch(/Dodaj wiersze/);
  });
});

describe('docs/przyklady/dopasowania-i-tabele.txt', () => {
  const text = readFileSync(new URL('../docs/przyklady/dopasowania-i-tabele.txt', import.meta.url), 'utf8');

  it('parsuje się bez błędów i pokazuje wszystkie warianty', () => {
    const { worksheet, errors } = parseWorksheet(text);
    expect(errors).toEqual([]);
    const [pairs, groups, list, countries, md, noHead] = worksheet.questions;
    expect(worksheet.questions.map((q) => q.type)).toEqual(['matching', 'matching', 'matching', 'table', 'table', 'table']);
    expect(pairs).not.toHaveProperty('style');
    expect(groups).toMatchObject({ extra: ['ryba', 'płaz'] });
    expect(list).toMatchObject({ style: 'lista', prompt: 'Dopasuj angielskie słowo do polskiego:' });
    expect(countries).toMatchObject({ head: ['Państwo', 'Stolica', 'Kontynent'], blanks: ['Warszawa', 'Egipt', 'Afryka', 'Tokio'] });
    expect(md).toMatchObject({ head: ['Liczba', 'Połowa', 'Podwojenie'], blanks: ['5', '8', '16', '1,5'] });
    expect(noHead).toMatchObject({ prompt: '', blanks: ['rzeczownik', 'przymiotnik', 'czasownik', 'rzeczownik'] });
    expect(noHead).not.toHaveProperty('head');
    expect(parseWorksheet(serializeWorksheet(worksheet)).worksheet).toEqual(worksheet);
  });
});

describe('docs/przyklady/rekrutacja-kierownik-budowy-okretu.txt', () => {
  const text = readFileSync(new URL('../docs/przyklady/rekrutacja-kierownik-budowy-okretu.txt', import.meta.url), 'utf8');

  it('parsuje się bez błędów', () => {
    const { worksheet, errors } = parseWorksheet(text);
    expect(errors).toEqual([]);
    expect(worksheet.showScore).toBe(false);
    expect(worksheet.questions.map((q) => q.type)).toEqual([
      'single', 'ordering', 'truefalse', 'multi', 'single', 'matching', 'gaps', 'short',
      'table', 'truefalse', 'multi', 'single', 'open', 'open', 'email', 'file',
    ]);
    expect(parseWorksheet(serializeWorksheet(worksheet)).worksheet).toEqual(worksheet);
  });
});
