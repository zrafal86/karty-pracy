import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  describeAnswer,
  describeCorrect,
  emailChecks,
  grade,
  isAnswered,
  isExpired,
  normalize,
  shuffled,
  splitAddresses,
  toPublic,
} from './grading';
import { EXAMPLE_TEXT, parseWorksheet } from './textFormat';
import type { AnswerValue, Answers, EmailQuestion } from './model';
import { emptyEmailAnswer } from './model';

const ws = { ...parseWorksheet(EXAMPLE_TEXT).worksheet, id: 'abc' };

const perfect: Answers = {
  q1: { type: 'single', choice: 1 },
  q2: { type: 'multi', choices: [0, 2] },
  q3: { type: 'truefalse', value: true },
  q4: { type: 'short', text: '  Połowa. ' },
  q5: { type: 'gaps', values: ['2/4', '4/8'] },
  q6: { type: 'matching', values: ['0,5', '0,25', '0,1'] },
  q7: { type: 'ordering', items: ['1/8', '1/4', '1/2'] },
  q8: { type: 'open', text: 'Część całości' },
  q9: { type: 'file', files: [{ fileId: 'f1', name: 'zdjecie.jpg' }] },
};

describe('grade', () => {
  it('daje komplet punktów za poprawne odpowiedzi', () => {
    const r = grade(ws, perfect);
    expect(r.score).toBe(7);
    expect(r.maxAuto).toBe(7);
    expect(r.maxManual).toBe(3);
    expect(r.questions.find((q) => q.id === 'q8')).toEqual({ id: 'q8', score: null, max: 2 });
  });

  it('przyznaje punkty częściowe', () => {
    const r = grade(ws, {
      ...perfect,
      q2: { type: 'multi', choices: [0, 1, 2] }, // 2 dobre, 1 zła -> (2-1)/2
      q5: { type: 'gaps', values: ['2/4', 'x'] },
      q6: { type: 'matching', values: ['0,5', '0,1', '0,25'] },
      q7: { type: 'ordering', items: ['1/8', '1/2', '1/4'] },
    });
    const by = Object.fromEntries(r.questions.map((q) => [q.id, q.score]));
    expect(by.q2).toBe(0.5);
    expect(by.q5).toBe(0.5);
    expect(by.q6).toBe(0.33);
    expect(by.q7).toBe(0.33);
  });

  it('brak odpowiedzi albo zły typ = 0', () => {
    expect(grade(ws, { q1: { type: 'short', text: '3/4' } }).score).toBe(0);
  });
});

describe('pomocnicze', () => {
  it('normalize', () => {
    expect(normalize('  Jedna   DRUGA!! ')).toBe('jedna druga');
    expect(normalize('Żółw')).toBe('żółw');
  });

  it('isAnswered', () => {
    expect(isAnswered({ type: 'short' }, { type: 'short', text: '  ' })).toBe(false);
    expect(isAnswered({ type: 'gaps' }, { type: 'gaps', values: ['a', ''] })).toBe(false);
    expect(isAnswered({ type: 'single' }, { type: 'single', choice: 0 })).toBe(true);
  });

  it('shuffled nigdy nie zwraca poprawnej kolejności', () => {
    expect(shuffled(['a', 'b'], () => 0.99)).toEqual(['b', 'a']);
  });

  it('isExpired – termin włącznie', () => {
    expect(isExpired('2026-12-15', new Date(2026, 11, 15, 22, 0))).toBe(false);
    expect(isExpired('2026-12-15', new Date(2026, 11, 16, 0, 1))).toBe(true);
    expect(isExpired(undefined)).toBe(false);
  });

  it('describeAnswer', () => {
    expect(describeAnswer(ws.questions[0], perfect.q1)).toBe('3/4');
    expect(describeAnswer(ws.questions[5], perfect.q6)).toBe('1/2 → 0,5; 1/4 → 0,25; 1/10 → 0,1');
    expect(describeAnswer(ws.questions[0], undefined)).toMatch(/brak/);
  });
});

describe('toPublic', () => {
  it('nie zawiera poprawnych odpowiedzi', () => {
    const pub = toPublic(ws);
    const json = JSON.stringify(pub);
    expect(json).not.toContain('"correct":');
    expect(json).not.toContain('"accepted":');
    expect(json).not.toContain('"gaps":');
    expect(json).not.toContain('"pairs":');
    expect(json).not.toContain('połowa');
    const ordering = pub.questions[6];
    expect(ordering.type === 'ordering' && ordering.items).not.toEqual(['1/8', '1/4', '1/2']);
  });
});

describe('e-mail', () => {
  const text = readFileSync(new URL('../docs/przyklady/usprawiedliwienie-email.txt', import.meta.url), 'utf8');
  const parsed = parseWorksheet(text);
  const mailWs = { ...parsed.worksheet, id: 'mail' };
  const q = mailWs.questions[0] as EmailQuestion;
  const good: Extract<AnswerValue, { type: 'email' }> = {
    type: 'email',
    to: 'Anna Nowak <Anna.Nowak@szkola.pl>',
    cc: 'sekretariat@szkola.pl;',
    bcc: '',
    subject: 'Usprawiedliwienie nieobecności',
    body: 'Dzień dobry,\nproszę o usprawiedliwienie.\n\nPozdrawiam\nJan',
    attachments: ['zwolnienie_lekarskie.pdf'],
    sent: true,
  };

  it('przykład parsuje się bez błędów', () => {
    expect(parsed.errors).toEqual([]);
    expect(q).toMatchObject({ type: 'email', points: 6, from: 'uczen@szkola.pl' });
    expect(q.files).toHaveLength(4);
    expect(q.criteria).toHaveLength(7);
    expect(q.criteria[2]).toEqual({ field: 'bcc', op: '=', values: [''] });
  });

  it('komplet punktów za poprawną wiadomość', () => {
    expect(grade(mailWs, { q1: good }).score).toBe(6);
  });

  it('punkty częściowe: brak DW, wypełnione UDW, dodatkowy załącznik', () => {
    const r = grade(mailWs, {
      q1: { ...good, cc: '', bcc: 'kolega@x.pl', attachments: ['zwolnienie_lekarskie.pdf', 'gra.exe'] },
    });
    expect(r.score).toBe(Math.round(600 * (4 / 7)) / 100);
    const checks = emailChecks(q, { ...good, attachments: [] });
    expect(checks.filter((c) => !c.ok).map((c) => c.label)).toEqual(['Załączniki dokładnie: zwolnienie_lekarskie.pdf']);
  });

  it('pusta wiadomość nie dostaje punktów za „(puste)”', () => {
    expect(grade(mailWs, { q1: emptyEmailAnswer() }).score).toBe(0);
  });

  it('operatory =, ~ i !~', () => {
    const base = { type: 'email' as const, id: 'x', prompt: 'p', files: ['a.pdf', 'b.exe'] };
    const ans = { ...good, to: 'a@x.pl, b@x.pl', body: 'Siema, co tam', attachments: ['a.pdf'] };
    const ok = (criteria: EmailQuestion['criteria']) => emailChecks({ ...base, criteria }, ans).map((c) => c.ok);
    expect(ok([{ field: 'to', op: '~', values: ['b@x.pl'] }])).toEqual([true]);
    expect(ok([{ field: 'to', op: '=', values: ['b@x.pl'] }])).toEqual([false]);
    expect(ok([{ field: 'to', op: '=', values: ['b@x.pl; A@x.pl'] }])).toEqual([true]);
    expect(ok([{ field: 'body', op: '!~', values: ['siema', 'nara'] }])).toEqual([false]);
    expect(ok([{ field: 'attachments', op: '!~', values: ['b.exe'] }])).toEqual([true]);
    expect(ok([{ field: 'subject', op: '=', values: ['usprawiedliwienie nieobecności.'] }])).toEqual([true]);
  });

  it('isAnswered wymaga kliknięcia „Wyślij”', () => {
    expect(isAnswered({ type: 'email' }, { ...good, sent: false })).toBe(false);
    expect(isAnswered({ type: 'email' }, good)).toBe(true);
  });

  it('toPublic nie zdradza kryteriów; opisy dla nauczyciela', () => {
    expect(toPublic(mailWs).questions[0]).toEqual({
      id: 'q1',
      type: 'email',
      prompt: q.prompt,
      points: 6,
      from: 'uczen@szkola.pl',
      files: q.files,
    });
    expect(describeCorrect(q)).toContain('UDW: puste');
    expect(describeAnswer(q, good)).toContain('Temat: Usprawiedliwienie nieobecności');
    expect(describeAnswer(q, { ...good, sent: false })).toContain('niewysłana');
  });

  it('splitAddresses', () => {
    expect(splitAddresses('Anna <A@x.pl>, b@x.pl; mailto:c@x.pl  d@x.pl')).toEqual(['a@x.pl', 'b@x.pl', 'c@x.pl', 'd@x.pl']);
  });
});

describe('dopasowywanie z dystraktorami i tabela z kafelkami', () => {
  const tws = {
    ...parseWorksheet(
      [
        '# T',
        '',
        '?= Przyporządkuj:',
        'pies = ssak',
        'kot = ssak',
        'wróbel = ptak',
        'dodatkowe: ryba',
        '',
        '?# Tabela {2 pkt}',
        'Państwo | Stolica',
        '---',
        'Polska | [Warszawa]',
        '[Niemcy] | Berlin',
        'dodatkowe: Rzym',
      ].join('\n'),
    ).worksheet,
    id: 'x',
  };

  it('wersja publiczna: unikalne prawe strony, dystraktory, styl; tabela bez odpowiedzi', () => {
    const [m, t] = toPublic(tws).questions;
    expect(m).toMatchObject({ type: 'matching', style: 'linie', reuse: true, left: ['pies', 'kot', 'wróbel'] });
    expect(m.type === 'matching' && [...m.right].sort()).toEqual(['ptak', 'ryba', 'ssak']);
    expect(t).toMatchObject({ type: 'table', head: ['Państwo', 'Stolica'], rows: [['Polska', null], [null, 'Berlin']] });
    expect(t.type === 'table' && [...t.tiles].sort()).toEqual(['Niemcy', 'Rzym', 'Warszawa']);
    expect(JSON.stringify(t)).not.toContain('blanks');
  });

  it('ocenia pary i pola częściowo', () => {
    const r = grade(tws, {
      q1: { type: 'matching', values: ['ssak', 'ssak', 'ryba'] },
      q2: { type: 'table', values: ['warszawa', 'Rzym'] },
    });
    expect(r.questions.map((q) => q.score)).toEqual([0.67, 1]);
    expect(isAnswered({ type: 'table' }, { type: 'table', values: ['Warszawa', ''] })).toBe(false);
    expect(isAnswered({ type: 'table' }, { type: 'table', values: ['Warszawa', 'Rzym'] })).toBe(true);
  });

  it('opisuje odpowiedź i klucz', () => {
    const t = tws.questions[1];
    expect(describeAnswer(t, { type: 'table', values: ['Warszawa', ''] })).toBe('Polska | [Warszawa]; […] | Berlin');
    expect(describeCorrect(t)).toBe('Polska | [Warszawa]; [Niemcy] | Berlin');
    expect(describeCorrect(tws.questions[0])).toBe('pies → ssak; kot → ssak; wróbel → ptak (bez pary: ryba)');
  });
});
