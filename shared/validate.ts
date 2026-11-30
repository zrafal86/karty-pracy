import type { Question, Worksheet } from './model';
import { EMAIL_FIELD_LABELS } from './model';
import { matchingIssue, parseFileNames } from './textFormat';
import { tableIssues } from './table';

export interface ValidationIssue {
  /** Indeks pytania (od 0) albo null dla ustawień karty. */
  question: number | null;
  message: string;
}

export function validateQuestion(q: Question): string[] {
  const out: string[] = [];
  const needsPrompt = q.type !== 'gaps' && q.type !== 'table';
  if (needsPrompt && !q.prompt.trim()) out.push('Brak treści pytania.');
  if (q.points !== undefined && !(q.points > 0)) out.push('Liczba punktów musi być większa od zera.');
  switch (q.type) {
    case 'single':
    case 'multi': {
      if (q.options.length < 2) out.push('Potrzebne są co najmniej dwie odpowiedzi.');
      if (q.options.some((o) => !o.trim())) out.push('Jedna z odpowiedzi jest pusta.');
      const correct = q.type === 'single' ? [q.correct] : q.correct;
      if (correct.length === 0 || correct.some((c) => c < 0 || c >= q.options.length)) {
        out.push('Zaznacz poprawną odpowiedź.');
      }
      break;
    }
    case 'short':
      if (q.accepted.filter((a) => a.trim()).length === 0) out.push('Podaj co najmniej jedną poprawną odpowiedź.');
      break;
    case 'gaps':
      if (q.gaps.length === 0) out.push('Zaznacz luki nawiasami kwadratowymi, np. [Warszawa].');
      if (q.gaps.some((g) => g.length === 0)) out.push('Luka nie może być pusta.');
      break;
    case 'matching':
      if (q.pairs.length < 2) out.push('Potrzebne są co najmniej dwie pary.');
      if (q.pairs.some(([l, r]) => !l.trim() || !r.trim())) out.push('Obie strony pary muszą być wypełnione.');
      {
        const problem = matchingIssue(q);
        if (problem) out.push(problem);
      }
      break;
    case 'table':
      out.push(...tableIssues(q));
      break;
    case 'ordering':
      if (q.items.length < 2) out.push('Potrzebne są co najmniej dwa elementy.');
      if (q.items.some((i) => !i.trim())) out.push('Jeden z elementów jest pusty.');
      if (new Set(q.items.map((i) => i.trim())).size !== q.items.length) out.push('Elementy muszą być różne.');
      break;
    case 'file':
      if (q.accept.length === 0) out.push('Wybierz co najmniej jeden typ pliku.');
      if (!(q.maxFiles >= 1)) out.push('Limit plików musi wynosić co najmniej 1.');
      if (!(q.maxSizeMB >= 1 && q.maxSizeMB <= 25)) out.push('Limit rozmiaru: od 1 do 25 MB.');
      break;
    case 'email': {
      if (q.criteria.length === 0) out.push('Dodaj co najmniej jedno kryterium oceny.');
      if (q.files.some((f) => !f.trim())) out.push('Nazwa pliku na pulpicie nie może być pusta.');
      const known = new Set(q.files.map((f) => f.trim().toLocaleLowerCase('pl')));
      q.criteria.forEach((c, i) => {
        const where = `Kryterium ${i + 1} (${EMAIL_FIELD_LABELS[c.field]})`;
        if (c.values.length === 0) out.push(`${where}: podaj wartość albo (puste).`);
        else if (c.op !== '=' && c.values.includes('')) out.push(`${where}: (puste) działa tylko z „dokładnie”.`);
        if (c.field === 'attachments') {
          for (const name of c.values.flatMap(parseFileNames)) {
            if (!known.has(name.toLocaleLowerCase('pl'))) out.push(`${where}: pliku „${name}” nie ma na pulpicie.`);
          }
        }
      });
      break;
    }
  }
  return out;
}

export function validateWorksheet(ws: Worksheet): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!ws.title.trim()) issues.push({ question: null, message: 'Karta musi mieć tytuł.' });
  if (ws.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(ws.deadline)) {
    issues.push({ question: null, message: 'Termin w formacie RRRR-MM-DD.' });
  }
  if (ws.questions.length === 0) issues.push({ question: null, message: 'Dodaj co najmniej jedno pytanie.' });
  ws.questions.forEach((q, i) => validateQuestion(q).forEach((message) => issues.push({ question: i, message })));
  return issues;
}

/** Numeracja pytań q1..qn – zgodna z parserem tekstu i kolumnami arkusza. */
export function renumber(questions: Question[]): Question[] {
  return questions.map((q, i) => (q.id === `q${i + 1}` ? q : { ...q, id: `q${i + 1}` }));
}

/** Nowe pytanie danego typu z sensownymi wartościami domyślnymi (zachowuje treść i punkty). */
export function convertQuestion(q: Question | null, type: Question['type']): Question {
  const base = { id: q?.id ?? 'q0', prompt: q?.prompt ?? '', ...(q?.points !== undefined ? { points: q.points } : {}) };
  const options = q && (q.type === 'single' || q.type === 'multi') ? q.options : ['', ''];
  switch (type) {
    case 'single':
      return { ...base, type, options, correct: q?.type === 'multi' ? (q.correct[0] ?? 0) : q?.type === 'single' ? q.correct : 0 };
    case 'multi':
      return { ...base, type, options, correct: q?.type === 'single' ? [q.correct] : q?.type === 'multi' ? q.correct : [0] };
    case 'truefalse':
      return { ...base, type, correct: true };
    case 'short':
      return { ...base, type, accepted: [''] };
    case 'gaps':
      return { ...base, type, parts: ['Stolicą Polski jest ', '.'], gaps: [['Warszawa']] };
    case 'matching':
      return { ...base, type, pairs: [['', ''], ['', '']] };
    case 'table':
      return {
        ...base,
        type,
        head: ['Państwo', 'Stolica'],
        rows: [
          ['Polska', null],
          [null, 'Berlin'],
        ],
        blanks: ['Warszawa', 'Niemcy'],
        extra: ['Rzym'],
      };
    case 'ordering':
      return { ...base, type, items: ['', ''] };
    case 'open':
      return { ...base, type };
    case 'file':
      return { ...base, type, maxFiles: 3, maxSizeMB: 10, accept: ['obrazy', 'pdf'] };
    case 'email':
      return {
        ...base,
        type,
        files: ['dokument.pdf', 'zdjęcie.jpg'],
        criteria: [
          { field: 'to', op: '=', values: [] },
          { field: 'subject', op: '~', values: [] },
        ],
      };
  }
}

/** Tekst luk ↔ model: "Ala ma [kota|psa]." */
export function gapsToSource(parts: string[], gaps: string[][]): string {
  return parts.reduce((acc, p, i) => acc + p + (i < gaps.length ? `[${gaps[i].join('|')}]` : ''), '');
}

export function sourceToGaps(source: string): { parts: string[]; gaps: string[][] } {
  const parts: string[] = [];
  const gaps: string[][] = [];
  let last = 0;
  for (const m of source.matchAll(/\[([^\]]*)\]/g)) {
    parts.push(source.slice(last, m.index));
    gaps.push(
      m[1]
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean),
    );
    last = (m.index ?? 0) + m[0].length;
  }
  parts.push(source.slice(last));
  return { parts, gaps };
}
