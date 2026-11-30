import { describe, expect, it } from 'vitest';
import { describeAnswer, grade, isAnswered, isExpired, normalize, shuffled, toPublic } from './grading';
import { EXAMPLE_TEXT, parseWorksheet } from './textFormat';
import type { Answers } from './model';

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
