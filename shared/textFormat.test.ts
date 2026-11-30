import { describe, expect, it } from 'vitest';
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
