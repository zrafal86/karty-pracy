import type {
  AnswerValue,
  Answers,
  EmailCriterion,
  EmailQuestion,
  GradeResult,
  PublicQuestion,
  PublicWorksheet,
  Question,
  QuestionResult,
  Worksheet,
} from './model';
import { EMAIL_FIELD_LABELS, EMAIL_OP_LABELS, isManual } from './model';

/** Normalizacja tekstu do porównań: wielkość liter, spacje, końcowa interpunkcja. Polskie znaki zostają. */
export function normalize(s: string): string {
  return s
    .normalize('NFC')
    .toLocaleLowerCase('pl')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?;:,]+$/, '')
    .trim();
}

function matchesAny(value: string, accepted: string[]): boolean {
  const v = normalize(value);
  return v !== '' && accepted.some((a) => normalize(a) === v);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Ułamek poprawności 0..1 dla pytania ocenianego automatycznie. */
export function gradeFraction(q: Question, a: AnswerValue | undefined): number {
  if (!a || a.type !== q.type) return 0;
  switch (q.type) {
    case 'single':
      return a.type === 'single' && a.choice === q.correct ? 1 : 0;
    case 'truefalse':
      return a.type === 'truefalse' && a.value === q.correct ? 1 : 0;
    case 'short':
      return a.type === 'short' && matchesAny(a.text, q.accepted) ? 1 : 0;
    case 'multi': {
      if (a.type !== 'multi') return 0;
      const chosen = new Set(a.choices);
      const correct = new Set(q.correct);
      let hits = 0;
      let wrong = 0;
      for (const c of chosen) (correct.has(c) ? hits++ : wrong++);
      return Math.max(0, (hits - wrong) / Math.max(1, correct.size));
    }
    case 'gaps': {
      if (a.type !== 'gaps' || q.gaps.length === 0) return 0;
      const ok = q.gaps.filter((acc, i) => matchesAny(a.values[i] ?? '', acc)).length;
      return ok / q.gaps.length;
    }
    case 'matching': {
      if (a.type !== 'matching' || q.pairs.length === 0) return 0;
      const ok = q.pairs.filter(([, right], i) => a.values[i] === right).length;
      return ok / q.pairs.length;
    }
    case 'table': {
      if (a.type !== 'table' || q.blanks.length === 0) return 0;
      const ok = q.blanks.filter((b, i) => normalize(a.values[i] ?? '') === normalize(b) && normalize(b) !== '').length;
      return ok / q.blanks.length;
    }
    case 'ordering': {
      if (a.type !== 'ordering' || q.items.length === 0) return 0;
      const ok = q.items.filter((item, i) => a.items[i] === item).length;
      return ok / q.items.length;
    }
    case 'email': {
      if (a.type !== 'email') return 0;
      const checks = emailChecks(q, a);
      return checks.length === 0 ? 0 : checks.filter((c) => c.ok).length / checks.length;
    }
    case 'open':
    case 'file':
      return 0;
  }
}

// ---------- E-mail ----------

type EmailAnswer = Extract<AnswerValue, { type: 'email' }>;

const LIST_FIELDS = new Set<EmailCriterion['field']>(['to', 'cc', 'bcc', 'attachments']);

/** "Anna Nowak <anna@x.pl>; b@x.pl" -> ["anna@x.pl", "b@x.pl"] */
export function splitAddresses(s: string): string[] {
  return s
    .replace(/[^<>,;]*<([^>]*)>/g, ' $1 ')
    .split(/[,;\s]+/)
    .map((x) => x.replace(/^mailto:/i, '').toLocaleLowerCase('pl').trim())
    .filter(Boolean);
}

function splitNames(s: string): string[] {
  return s
    .split(/[,;]/)
    .map((x) => normalize(x))
    .filter(Boolean);
}

/** Wartość kryterium (wariant) jako zbiór elementów – dla pól listowych. */
function criterionItems(field: EmailCriterion['field'], variant: string): string[] {
  return field === 'attachments' ? splitNames(variant) : splitAddresses(variant);
}

function answerItems(field: EmailCriterion['field'], a: EmailAnswer): string[] {
  switch (field) {
    case 'to':
    case 'cc':
    case 'bcc':
      return splitAddresses(a[field]);
    case 'attachments':
      return a.attachments.map((x) => normalize(x)).filter(Boolean);
    default:
      return [];
  }
}

function sameSet(a: string[], b: string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
}

/** Czy wiadomość spełnia kryterium. */
export function checkEmailCriterion(c: EmailCriterion, a: EmailAnswer): boolean {
  if (LIST_FIELDS.has(c.field)) {
    const have = answerItems(c.field, a);
    const set = new Set(have);
    const variants = c.values.map((v) => criterionItems(c.field, v));
    switch (c.op) {
      case '=':
        return variants.some((v) => sameSet(v, have));
      case '~':
        return variants.some((v) => v.length > 0 && v.every((x) => set.has(x)));
      case '!~':
        return variants.every((v) => v.every((x) => !set.has(x)));
    }
  }
  const text = normalize(c.field === 'subject' ? a.subject : a.body);
  const variants = c.values.map((v) => normalize(v));
  switch (c.op) {
    case '=':
      return variants.some((v) => v === text);
    case '~':
      return variants.some((v) => v !== '' && text.includes(v));
    case '!~':
      return variants.every((v) => v === '' || !text.includes(v));
  }
  return false;
}

function isEmptyEmail(a: EmailAnswer): boolean {
  return [a.to, a.cc, a.bcc, a.subject, a.body].every((s) => s.trim() === '') && a.attachments.length === 0;
}

/** Wynik każdego kryterium – do oceny i do raportu dla nauczyciela. Pusta wiadomość nie spełnia żadnego. */
export function emailChecks(q: EmailQuestion, a: AnswerValue | undefined): { label: string; ok: boolean }[] {
  const answer = a && a.type === 'email' && !isEmptyEmail(a) ? a : null;
  return q.criteria.map((c) => ({ label: describeCriterion(c), ok: answer ? checkEmailCriterion(c, answer) : false }));
}

export function describeCriterion(c: EmailCriterion): string {
  const label = EMAIL_FIELD_LABELS[c.field];
  if (c.op === '=' && c.values.length === 1 && c.values[0] === '') return `${label}: puste`;
  const values = c.values.map((v) => (v === '' ? '(puste)' : v)).join(' / ');
  return `${label} ${EMAIL_OP_LABELS[c.op]}: ${values}`;
}

export function grade(ws: Worksheet, answers: Answers): GradeResult {
  let score = 0;
  let maxAuto = 0;
  let maxManual = 0;
  const questions: QuestionResult[] = ws.questions.map((q) => {
    const max = q.points ?? 1;
    if (isManual(q)) {
      maxManual += max;
      return { id: q.id, score: null, max };
    }
    maxAuto += max;
    const s = round2(gradeFraction(q, answers[q.id]) * max);
    score += s;
    return { id: q.id, score: s, max };
  });
  return { score: round2(score), maxAuto, maxManual, questions };
}

/** Procent zdobytych punktów (zaokrąglony do całości) albo null, gdy nie ma czego liczyć. */
export function percent(score: number, max: number): number | null {
  return max > 0 ? Math.round((score / max) * 100) : null;
}

/** Czy uczeń udzielił (niepustej) odpowiedzi na pytanie. */
export function isAnswered(q: Pick<PublicQuestion, 'type'>, a: AnswerValue | undefined): boolean {
  if (!a || a.type !== q.type) return false;
  switch (a.type) {
    case 'single':
      return a.choice >= 0;
    case 'multi':
      return a.choices.length > 0;
    case 'truefalse':
      return typeof a.value === 'boolean';
    case 'short':
    case 'open':
      return a.text.trim() !== '';
    case 'gaps':
    case 'matching':
    case 'table':
      return a.values.length > 0 && a.values.every((v) => v.trim() !== '');
    case 'ordering':
      return a.items.length > 0;
    case 'file':
      return a.files.length > 0;
    case 'email':
      return a.sent === true;
  }
}

/** Fisher–Yates; jeśli wynik równa się wejściu (i jest >1 element), przesuwa o 1. */
export function shuffled<T>(items: T[], rng: () => number = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (out.length > 1 && out.every((x, i) => x === items[i])) out.push(out.shift() as T);
  return out;
}

/** Wersja karty dla ucznia – bez poprawnych odpowiedzi. */
export function toPublic(ws: Worksheet & { id: string }, rng: () => number = Math.random): PublicWorksheet {
  const questions = ws.questions.map((q): PublicQuestion => {
    const base = { id: q.id, prompt: q.prompt, points: q.points ?? 1 };
    switch (q.type) {
      case 'single':
      case 'multi':
        return { ...base, type: q.type, options: q.options.slice() };
      case 'truefalse':
      case 'short':
      case 'open':
        return { ...base, type: q.type };
      case 'gaps':
        return { ...base, type: 'gaps', parts: q.parts.slice() };
      case 'matching': {
        const rights = q.pairs.map((p) => p[1]);
        const unique = [...new Set([...rights, ...(q.extra ?? [])])];
        return {
          ...base,
          type: 'matching',
          left: q.pairs.map((p) => p[0]),
          right: shuffled(unique, rng),
          style: q.style ?? 'linie',
          reuse: new Set(rights).size < rights.length,
        };
      }
      case 'table':
        return {
          ...base,
          type: 'table',
          ...(q.head ? { head: q.head.slice() } : {}),
          rows: q.rows.map((r) => r.slice()),
          tiles: shuffled([...q.blanks, ...(q.extra ?? [])], rng),
        };
      case 'ordering':
        return { ...base, type: 'ordering', items: shuffled(q.items, rng) };
      case 'file':
        return { ...base, type: 'file', maxFiles: q.maxFiles, maxSizeMB: q.maxSizeMB, accept: q.accept.slice() };
      case 'email':
        return { ...base, type: 'email', ...(q.from ? { from: q.from } : {}), files: q.files.slice() };
    }
  });
  return { id: ws.id, title: ws.title, description: ws.description, deadline: ws.deadline, questions };
}

/** Czytelna odpowiedź ucznia (do PDF / e-maila / arkusza). */
export function describeAnswer(q: Question, a: AnswerValue | undefined): string {
  if (!a || a.type !== q.type) return '— brak odpowiedzi —';
  switch (a.type) {
    case 'single':
      return q.type === 'single' ? (q.options[a.choice] ?? '?') : '?';
    case 'multi':
      return q.type === 'multi' ? a.choices.map((c) => q.options[c] ?? '?').join('; ') : '?';
    case 'truefalse':
      return a.value ? 'Prawda' : 'Fałsz';
    case 'short':
    case 'open':
      return a.text;
    case 'gaps':
      return a.values.map((v, i) => `(${i + 1}) ${v}`).join('  ');
    case 'matching':
      return q.type === 'matching' ? q.pairs.map((p, i) => `${p[0]} → ${a.values[i] ?? '?'}`).join('; ') : '?';
    case 'table':
      return q.type === 'table' ? describeTable(q, (k) => a.values[k] || '…') : '?';
    case 'ordering':
      return a.items.join(' → ');
    case 'file':
      return a.files.map((f) => f.name).join(', ');
    case 'email': {
      const head: string[] = [];
      if (q.type === 'email' && q.from) head.push(`Od: ${q.from}`);
      head.push(`Do: ${a.to}`);
      if (a.cc.trim()) head.push(`DW: ${a.cc}`);
      if (a.bcc.trim()) head.push(`UDW: ${a.bcc}`);
      head.push(`Temat: ${a.subject}`);
      if (a.attachments.length) head.push(`Załączniki: ${a.attachments.join(', ')}`);
      const note = a.sent ? '' : '\n\n(wiadomość niewysłana)';
      return `${head.join('\n')}\n\n${a.body}${note}`;
    }
  }
}

/** Czytelna poprawna odpowiedź (dla nauczyciela). */
export function describeCorrect(q: Question): string {
  switch (q.type) {
    case 'single':
      return q.options[q.correct] ?? '?';
    case 'multi':
      return q.correct.map((c) => q.options[c]).join('; ');
    case 'truefalse':
      return q.correct ? 'Prawda' : 'Fałsz';
    case 'short':
      return q.accepted.join(' / ');
    case 'gaps':
      return q.gaps.map((g, i) => `(${i + 1}) ${g.join(' / ')}`).join('  ');
    case 'matching':
      return (
        q.pairs.map((p) => `${p[0]} → ${p[1]}`).join('; ') + (q.extra?.length ? ` (bez pary: ${q.extra.join(', ')})` : '')
      );
    case 'table':
      return describeTable(q, (k) => q.blanks[k]);
    case 'ordering':
      return q.items.join(' → ');
    case 'email':
      return q.criteria.map(describeCriterion).join('; ');
    case 'open':
    case 'file':
      return '(ocena nauczyciela)';
  }
}

/** Tabela jako tekst: wiersze oddzielone „; ”, puste pola w nawiasach z treścią z `fill`. */
function describeTable(q: Extract<Question, { type: 'table' }>, fill: (k: number) => string): string {
  let k = 0;
  return q.rows.map((row) => row.map((c) => (c === null ? `[${fill(k++)}]` : c)).join(' | ')).join('; ');
}

/** Czy termin karty minął (deadline włącznie, w strefie lokalnej). */
export function isExpired(deadline: string | undefined, now: Date = new Date()): boolean {
  if (!deadline) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline);
  if (!m) return false;
  const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999);
  return now.getTime() > end.getTime();
}
