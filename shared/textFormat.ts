// Prosty format tekstowy kart pracy.
//
// # Tytuł karty
// opis: krótki opis dla ucznia
// termin: 2026-12-15
// pokaż wynik: tak | nie
// e-mail: każde | dzienne | brak
//
// ? Pytanie (jednokrotny wybór; gdy kilka "+", to wielokrotny)   {2 pkt}
// + poprawna
// - błędna
// ?? Pytanie wielokrotnego wyboru
// ? Pytanie z krótką odpowiedzią
// = wariant 1 | wariant 2
// ?P Zdanie do oceny = prawda
// ?_ Tekst z [luką|wariantem] do uzupełnienia
// ?= Dopasuj: (styl: linie | lista)   (dalej linie "lewa = prawa", opcjonalnie "dodatkowe: x | y")
// ?# Uzupełnij tabelę:   (dalej wiersze "a | [b]", nagłówek nad linią "---", opcjonalnie "dodatkowe: x | y")
// ?> Uporządkuj:         (dalej elementy w poprawnej kolejności)
// ?~ Pytanie otwarte
// ?^ Prześlij plik (pliki: 3, typy: obrazy, pdf, rozmiar: 10)
// ?@ Napisz e-mail…      (dalej: "od: adres", "pliki: a.pdf, b.jpg" i kryteria
//                         "do|dw|udw|temat|treść|załącznik  =|~|!~  wariant | wariant")
//
// Pytania oddziela pusta linia lub kolejny nagłówek "?". Linie "//" to komentarze.

import type {
  EmailCriterion,
  EmailField,
  EmailMode,
  EmailOp,
  FileKind,
  MatchingQuestion,
  MatchingStyle,
  Question,
  TableQuestion,
  Worksheet,
} from './model';
import { linesToTable, splitBar, tableIssues, tableToLines } from './table';

export interface ParseError {
  line: number;
  message: string;
}

export interface ParseResult {
  worksheet: Worksheet;
  errors: ParseError[];
}

const MARKERS: Record<string, Question['type'] | 'auto'> = {
  '?': 'auto',
  '??': 'multi',
  '?P': 'truefalse',
  '?PF': 'truefalse',
  '?_': 'gaps',
  '?=': 'matching',
  '?#': 'table',
  '?>': 'ordering',
  '?~': 'open',
  '?^': 'file',
  '?@': 'email',
};

const HEADER_RE = /^(\?PF|\?P|\?\?|\?_|\?=|\?#|\?>|\?~|\?\^|\?@|\?)(?:\s+|$)(.*)$/i;
const EMAIL_SETTING_RE = /^(od|pliki)\s*:\s*(.*)$/i;
const EMAIL_CRITERION_RE = /^(do|dw|udw|temat|treść|tresc|załączniki?|zalaczniki?)\s*(!~|~|=)\s*(.*)$/i;
const EMPTY_VALUE = '(puste)';

const EMAIL_FIELD_KEYS: Record<string, EmailField> = {
  do: 'to',
  dw: 'cc',
  udw: 'bcc',
  temat: 'subject',
  treść: 'body',
  tresc: 'body',
  załącznik: 'attachments',
  załączniki: 'attachments',
  zalacznik: 'attachments',
  zalaczniki: 'attachments',
};

const EMAIL_FIELD_TEXT: Record<EmailField, string> = {
  to: 'do',
  cc: 'dw',
  bcc: 'udw',
  subject: 'temat',
  body: 'treść',
  attachments: 'załącznik',
};

/** "a | (puste)" -> ["a", ""] – pusty wariant oznacza „pole puste”. */
export function parseEmailValues(s: string): string[] {
  return s
    .split('|')
    .map((x) => x.trim())
    .filter((x) => x !== '')
    .map((x) => (x.toLocaleLowerCase('pl') === EMPTY_VALUE ? '' : x));
}

export function formatEmailValues(values: string[]): string {
  return values.map((v) => (v === '' ? EMPTY_VALUE : v)).join(' | ');
}

export function parseFileNames(s: string): string[] {
  return [
    ...new Set(
      s
        .split(/[,;]/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
}
const POINTS_RE = /\s*\{\s*(\d+(?:[.,]\d+)?)\s*(?:pkt|p|punkt\w*)?\s*\}\s*$/i;
const TF_INLINE_RE = /\s+=\s*(prawda|fałsz|falsz|tak|nie|p|f|true|false)\s*$/i;
const FILE_OPTS_RE = /\s*\(([^()]*(?:pliki|typy|rozmiar)\s*:[^()]*)\)\s*$/i;
const GAP_RE = /\[([^\]]*)\]/g;
const STYLE_RE = /\s*\(\s*styl\s*:\s*([^()]*)\)\s*$/i;
const EXTRA_RE = /^dodatkowe\s*:\s*(.*)$/i;

const MATCHING_STYLES: Record<string, MatchingStyle> = {
  linie: 'linie',
  linia: 'linie',
  kreski: 'linie',
  lista: 'lista',
  listy: 'lista',
  rozwijana: 'lista',
};

const TRUE_WORDS = ['prawda', 'tak', 'p', 'true', '1'];
const FALSE_WORDS = ['fałsz', 'falsz', 'nie', 'f', 'false', '0'];

function parseBool(s: string): boolean | undefined {
  const v = s.trim().toLocaleLowerCase('pl');
  if (TRUE_WORDS.includes(v)) return true;
  if (FALSE_WORDS.includes(v)) return false;
  return undefined;
}

function splitVariants(s: string): string[] {
  return s
    .split('|')
    .map((x) => x.trim())
    .filter((x) => x !== '');
}

const FILE_KIND_ALIASES: Record<string, FileKind> = {
  obrazy: 'obrazy',
  obraz: 'obrazy',
  zdjęcia: 'obrazy',
  zdjecia: 'obrazy',
  zdjęcie: 'obrazy',
  pdf: 'pdf',
  dokumenty: 'dokumenty',
  dokument: 'dokumenty',
  word: 'dokumenty',
  docx: 'dokumenty',
};

interface Block {
  marker: string;
  header: string;
  headerLine: number;
  body: { text: string; line: number }[];
}

export function parseWorksheet(text: string): ParseResult {
  const errors: ParseError[] = [];
  const ws: Worksheet = { title: '', showScore: true, email: 'kazde', questions: [] };
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  const blocks: Block[] = [];
  let current: Block | null = null;
  let seenQuestion = false;

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.trim();
    if (line.startsWith('//')) return;
    if (line === '') {
      current = null;
      return;
    }
    const h = HEADER_RE.exec(line);
    if (h) {
      seenQuestion = true;
      current = { marker: h[1].toUpperCase(), header: h[2].trim(), headerLine: lineNo, body: [] };
      blocks.push(current);
      return;
    }
    if (current) {
      (current as Block).body.push({ text: line, line: lineNo });
      return;
    }
    if (!seenQuestion) {
      if (line.startsWith('#')) {
        ws.title = line.replace(/^#+\s*/, '').trim();
        return;
      }
      const meta = /^([^:]+):\s*(.*)$/.exec(line);
      if (meta) {
        applyMeta(ws, meta[1].trim().toLocaleLowerCase('pl'), meta[2].trim(), lineNo, errors);
        return;
      }
    }
    errors.push({ line: lineNo, message: 'Nie wiem, do czego należy ta linia. Pytanie zaczyna się od „?”.' });
  });

  if (!ws.title) errors.push({ line: 1, message: 'Brak tytułu – pierwsza linia powinna wyglądać tak: # Tytuł karty' });

  blocks.forEach((b, i) => {
    const q = parseBlock(b, `q${i + 1}`, errors);
    if (q) ws.questions.push(q);
  });

  if (ws.questions.length === 0 && errors.length === 0) {
    errors.push({ line: lines.length, message: 'Karta nie ma żadnych pytań.' });
  }

  return { worksheet: ws, errors };
}

function applyMeta(ws: Worksheet, key: string, value: string, line: number, errors: ParseError[]) {
  switch (key) {
    case 'opis':
      ws.description = value;
      return;
    case 'termin':
      if (value === '') {
        delete ws.deadline;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        ws.deadline = value;
      } else {
        errors.push({ line, message: 'Termin podaj w formacie RRRR-MM-DD, np. 2026-12-15.' });
      }
      return;
    case 'pokaż wynik':
    case 'pokaz wynik': {
      const b = parseBool(value);
      if (b === undefined) errors.push({ line, message: '„pokaż wynik” może mieć wartość tak albo nie.' });
      else ws.showScore = b;
      return;
    }
    case 'e-mail':
    case 'email': {
      const v = value.toLocaleLowerCase('pl');
      const map: Record<string, EmailMode> = { każde: 'kazde', kazde: 'kazde', dzienne: 'dzienne', brak: 'brak', nie: 'brak' };
      if (map[v]) ws.email = map[v];
      else errors.push({ line, message: '„e-mail” może mieć wartość: każde, dzienne albo brak.' });
      return;
    }
    default:
      errors.push({ line, message: `Nieznane ustawienie „${key}”. Dostępne: opis, termin, pokaż wynik, e-mail.` });
  }
}

function parseBlock(b: Block, id: string, errors: ParseError[]): Question | null {
  const err = (message: string, line = b.headerLine) => {
    errors.push({ line, message });
    return null;
  };

  let header = b.header;
  let points: number | undefined;
  const pm = POINTS_RE.exec(header);
  if (pm) {
    points = Number(pm[1].replace(',', '.'));
    header = header.slice(0, pm.index).trim();
  }
  const withPoints = <T extends Question>(q: T): T => (points !== undefined && points !== 1 ? { ...q, points } : q);

  let kind = MARKERS[b.marker];
  const prefixed = (prefix: string) => b.body.filter((l) => l.text.startsWith(prefix));
  const plainBody = (exclude: RegExp) => b.body.filter((l) => !exclude.test(l.text)).map((l) => l.text);
  const joinPrompt = (extra: string[]) => [header, ...extra].filter((s) => s !== '').join('\n');

  if (kind === 'auto' || kind === 'multi') {
    const optionLines = b.body.filter((l) => /^[+-](\s|$)/.test(l.text));
    const answerLines = prefixed('=');
    if (kind === 'auto' && optionLines.length === 0) {
      if (answerLines.length === 0) {
        return err('Dodaj odpowiedzi: linie „+ poprawna” i „- błędna” albo „= odpowiedź” dla krótkiej odpowiedzi.');
      }
      const accepted = answerLines.flatMap((l) => splitVariants(l.text.slice(1)));
      if (accepted.length === 0) return err('Pusta odpowiedź po „=”.', answerLines[0].line);
      const prompt = joinPrompt(plainBody(/^=/));
      if (!prompt) return err('Brak treści pytania.');
      return withPoints({ id, type: 'short', prompt, accepted });
    }
    const options = optionLines.map((l) => l.text.slice(1).trim());
    const correct = optionLines.map((l, i) => (l.text.startsWith('+') ? i : -1)).filter((i) => i >= 0);
    const prompt = joinPrompt(plainBody(/^([+-](\s|$)|=)/));
    if (!prompt) return err('Brak treści pytania.');
    if (options.length < 2) return err('Pytanie wyboru potrzebuje co najmniej dwóch odpowiedzi (+ / -).');
    if (options.some((o) => o === '')) return err('Jedna z odpowiedzi jest pusta.');
    if (correct.length === 0) return err('Zaznacz poprawną odpowiedź znakiem „+”.');
    if (kind === 'auto' && correct.length === 1) {
      return withPoints({ id, type: 'single', prompt, options, correct: correct[0] });
    }
    return withPoints({ id, type: 'multi', prompt, options, correct });
  }

  switch (kind) {
    case 'truefalse': {
      let value: boolean | undefined;
      let prompt = header;
      const inline = TF_INLINE_RE.exec(prompt);
      if (inline) {
        value = parseBool(inline[1]);
        prompt = prompt.slice(0, inline.index).trim();
      }
      for (const l of prefixed('=')) value = parseBool(l.text.slice(1));
      prompt = [prompt, ...plainBody(/^=/)].filter((s) => s !== '').join('\n');
      if (!prompt) return err('Brak treści zdania.');
      if (value === undefined) return err('Dopisz na końcu „= prawda” albo „= fałsz”.');
      return withPoints({ id, type: 'truefalse', prompt, correct: value });
    }
    case 'gaps': {
      const hasBody = b.body.length > 0;
      const source = hasBody ? b.body.map((l) => l.text).join('\n') : header;
      const prompt = hasBody ? header : '';
      const parts: string[] = [];
      const gaps: string[][] = [];
      let last = 0;
      for (const m of source.matchAll(GAP_RE)) {
        parts.push(source.slice(last, m.index));
        const variants = splitVariants(m[1]);
        if (variants.length === 0) return err('Luka [ ] nie może być pusta – wpisz w nawias poprawną odpowiedź.');
        gaps.push(variants);
        last = (m.index ?? 0) + m[0].length;
      }
      parts.push(source.slice(last));
      if (gaps.length === 0) return err('Zaznacz luki nawiasami kwadratowymi, np. „Stolicą Polski jest [Warszawa].”');
      return withPoints({ id, type: 'gaps', prompt, parts, gaps });
    }
    case 'matching': {
      let prompt = header;
      let style: MatchingStyle | undefined;
      const sm = STYLE_RE.exec(prompt);
      if (sm) {
        prompt = prompt.slice(0, sm.index).trim();
        const v = sm[1].trim().toLocaleLowerCase('pl');
        if (!MATCHING_STYLES[v]) return err(`Nieznany styl „${sm[1].trim()}”. Dostępne: linie, lista.`);
        if (MATCHING_STYLES[v] !== 'linie') style = MATCHING_STYLES[v];
      }
      const pairs: [string, string][] = [];
      const extra: string[] = [];
      for (const l of b.body) {
        const ex = EXTRA_RE.exec(l.text);
        if (ex) {
          extra.push(...splitBar(ex[1]));
          continue;
        }
        const i = l.text.indexOf('=');
        if (i < 0) return err('Para musi mieć postać „lewa = prawa”.', l.line);
        const left = l.text.slice(0, i).trim();
        const right = l.text.slice(i + 1).trim();
        if (!left || !right) return err('Obie strony pary muszą być wypełnione.', l.line);
        pairs.push([left, right]);
      }
      if (pairs.length < 2) return err('Dopasowywanie potrzebuje co najmniej dwóch par w kolejnych liniach („lewa = prawa”).');
      const q: MatchingQuestion = { id, type: 'matching', prompt, pairs };
      if (extra.length) q.extra = extra;
      if (style) q.style = style;
      const problem = matchingIssue(q);
      if (problem) return err(problem);
      return withPoints(q);
    }
    case 'table': {
      const extra: string[] = [];
      const lines: string[] = [];
      for (const l of b.body) {
        const ex = EXTRA_RE.exec(l.text);
        if (ex) extra.push(...splitBar(ex[1]));
        else lines.push(l.text);
      }
      const q: TableQuestion = { id, type: 'table', prompt: header, ...linesToTable(lines) };
      if (extra.length) q.extra = extra;
      const problems = tableIssues(q);
      if (problems.length) return err(problems[0]);
      return withPoints(q);
    }
    case 'ordering': {
      const items = b.body.map((l) => l.text.replace(/^(-|\d+[.)])\s+/, '').trim()).filter((s) => s !== '');
      if (items.length < 2) return err('Porządkowanie potrzebuje co najmniej dwóch elementów w kolejnych liniach.');
      if (new Set(items).size !== items.length) return err('Elementy do uporządkowania muszą być różne.');
      return withPoints({ id, type: 'ordering', prompt: header, items });
    }
    case 'open': {
      const prompt = joinPrompt(b.body.map((l) => l.text));
      if (!prompt) return err('Brak treści pytania.');
      return withPoints({ id, type: 'open', prompt });
    }
    case 'file': {
      let maxFiles = 5;
      let maxSizeMB = 10;
      let accept: FileKind[] = ['obrazy', 'pdf'];
      let prompt = header;
      const fm = FILE_OPTS_RE.exec(prompt);
      if (fm) {
        prompt = prompt.slice(0, fm.index).trim();
        const opts = fm[1];
        const n = /pliki\s*:\s*(\d+)/i.exec(opts);
        if (n) maxFiles = Math.max(1, Math.min(20, Number(n[1])));
        const s = /rozmiar\s*:\s*(\d+)/i.exec(opts);
        if (s) maxSizeMB = Math.max(1, Math.min(25, Number(s[1])));
        const t = /typy\s*:\s*(.+?)(?=,\s*[\p{L}]+\s*:|$)/iu.exec(opts);
        if (t) {
          const kinds = new Set<FileKind>();
          for (const w of t[1].split(/[,\s]+/).filter(Boolean)) {
            const k = FILE_KIND_ALIASES[w.toLocaleLowerCase('pl')];
            if (!k) return err(`Nieznany typ pliku „${w}”. Dostępne: obrazy, pdf, dokumenty.`);
            kinds.add(k);
          }
          accept = [...kinds];
        }
      }
      prompt = [prompt, ...b.body.map((l) => l.text)].filter((x) => x !== '').join('\n');
      if (!prompt) return err('Brak treści polecenia.');
      return withPoints({ id, type: 'file', prompt, maxFiles, maxSizeMB, accept });
    }
    case 'email': {
      let from: string | undefined;
      let files: string[] = [];
      const criteria: EmailCriterion[] = [];
      const criteriaLines: number[] = [];
      const promptLines: string[] = [];
      for (const l of b.body) {
        const setting = EMAIL_SETTING_RE.exec(l.text);
        if (setting) {
          if (setting[1].toLocaleLowerCase('pl') === 'od') from = setting[2].trim() || undefined;
          else files = parseFileNames(setting[2]);
          continue;
        }
        const c = EMAIL_CRITERION_RE.exec(l.text);
        if (!c) {
          promptLines.push(l.text);
          continue;
        }
        const field = EMAIL_FIELD_KEYS[c[1].toLocaleLowerCase('pl')];
        const op = c[2] as EmailOp;
        const values = parseEmailValues(c[3]);
        if (values.length === 0) return err(`Podaj wartość po „${op}” (albo ${EMPTY_VALUE}, gdy pole ma zostać puste).`, l.line);
        if (op !== '=' && values.includes('')) return err(`${EMPTY_VALUE} działa tylko z „=”.`, l.line);
        criteria.push({ field, op, values });
        criteriaLines.push(l.line);
      }
      const prompt = joinPrompt(promptLines);
      if (!prompt) return err('Brak treści polecenia.');
      if (criteria.length === 0) {
        return err('Dodaj co najmniej jedno kryterium oceny, np. „do = anna@szkola.pl” albo „temat ~ wycieczka”.');
      }
      const known = new Set(files.map((f) => f.toLocaleLowerCase('pl')));
      for (let i = 0; i < criteria.length; i++) {
        if (criteria[i].field !== 'attachments') continue;
        for (const name of criteria[i].values.flatMap(parseFileNames)) {
          if (!known.has(name.toLocaleLowerCase('pl'))) {
            return err(`Pliku „${name}” nie ma na liście „pliki: …”.`, criteriaLines[i]);
          }
        }
      }
      return withPoints({ id, type: 'email', prompt, ...(from ? { from } : {}), files, criteria });
    }
  }
  return err('Nieznany typ pytania.');
}

// ---------- Serializacja ----------

function pointsSuffix(q: Question): string {
  return q.points !== undefined && q.points !== 1 ? ` {${String(q.points).replace('.', ',')} pkt}` : '';
}

function headerWithPrompt(marker: string, q: Question, prompt = q.prompt, suffix = ''): string[] {
  const [first, ...rest] = prompt.split('\n');
  return [`${marker} ${first}${suffix}${pointsSuffix(q)}`.trimEnd(), ...rest];
}

export function serializeWorksheet(ws: Worksheet): string {
  const out: string[] = [`# ${ws.title}`];
  if (ws.description) out.push(`opis: ${ws.description}`);
  if (ws.deadline) out.push(`termin: ${ws.deadline}`);
  out.push(`pokaż wynik: ${ws.showScore ? 'tak' : 'nie'}`);
  out.push(`e-mail: ${{ kazde: 'każde', dzienne: 'dzienne', brak: 'brak' }[ws.email]}`);

  for (const q of ws.questions) {
    out.push('');
    switch (q.type) {
      case 'single':
      case 'multi': {
        const correct = new Set(q.type === 'single' ? [q.correct] : q.correct);
        const marker = q.type === 'multi' && correct.size === 1 ? '??' : '?';
        out.push(...headerWithPrompt(marker, q));
        q.options.forEach((o, i) => out.push(`${correct.has(i) ? '+' : '-'} ${o}`));
        break;
      }
      case 'short':
        out.push(...headerWithPrompt('?', q), `= ${q.accepted.join(' | ')}`);
        break;
      case 'truefalse':
        out.push(...headerWithPrompt('?P', q), `= ${q.correct ? 'prawda' : 'fałsz'}`);
        break;
      case 'gaps': {
        let text = q.parts[0] ?? '';
        q.gaps.forEach((g, i) => (text += `[${g.join('|')}]${q.parts[i + 1] ?? ''}`));
        if (q.prompt) out.push(...headerWithPrompt('?_', q), ...text.split('\n'));
        else out.push(...headerWithPrompt('?_', q, text));
        break;
      }
      case 'matching':
        out.push(
          ...headerWithPrompt('?=', q, q.prompt, q.style && q.style !== 'linie' ? ` (styl: ${q.style})` : ''),
          ...q.pairs.map(([l, r]) => `${l} = ${r}`),
        );
        if (q.extra?.length) out.push(`dodatkowe: ${q.extra.join(' | ')}`);
        break;
      case 'table':
        out.push(...headerWithPrompt('?#', q), ...tableToLines(q));
        if (q.extra?.length) out.push(`dodatkowe: ${q.extra.join(' | ')}`);
        break;
      case 'ordering':
        out.push(...headerWithPrompt('?>', q), ...q.items.map((i) => `- ${i}`));
        break;
      case 'open':
        out.push(...headerWithPrompt('?~', q));
        break;
      case 'file': {
        const [first, ...rest] = q.prompt.split('\n');
        const opts = ` (pliki: ${q.maxFiles}, typy: ${q.accept.join(', ')}, rozmiar: ${q.maxSizeMB})`;
        out.push(`?^ ${first}${opts}${pointsSuffix(q)}`, ...rest);
        break;
      }
      case 'email':
        out.push(...headerWithPrompt('?@', q));
        if (q.from) out.push(`od: ${q.from}`);
        if (q.files.length) out.push(`pliki: ${q.files.join(', ')}`);
        for (const c of q.criteria) out.push(`${EMAIL_FIELD_TEXT[c.field]} ${c.op} ${formatEmailValues(c.values)}`);
        break;
    }
  }
  return out.join('\n') + '\n';
}

export const EXAMPLE_TEXT = `# Ułamki – powtórka
opis: Rozwiąż wszystkie zadania. Powodzenia!
termin: 2026-12-15
pokaż wynik: tak
e-mail: każde

? Ile to 1/2 + 1/4?
- 2/6
+ 3/4
- 1/8

?? Które ułamki są większe od 1/2?
+ 3/4
- 1/3
+ 5/8

?P Ułamek 2/4 to to samo co 1/2. = prawda

? Zapisz słownie ułamek 1/2.
= jedna druga | połowa

?_ Uzupełnij: 1/2 = [2/4] = [4/8]

?= Dopasuj ułamek do liczby dziesiętnej:
1/2 = 0,5
1/4 = 0,25
1/10 = 0,1

?> Uporządkuj od najmniejszego:
- 1/8
- 1/4
- 1/2

?~ Wyjaśnij własnymi słowami, czym jest ułamek. {2 pkt}

?^ Prześlij zdjęcie rozwiązania zadania 5 z zeszytu. (pliki: 3, typy: obrazy, pdf, rozmiar: 10)
`;

/** Problemy z pytaniem „dopasuj” wspólne dla parsera i edytora wizualnego. */
export function matchingIssue(q: MatchingQuestion): string | null {
  const rights = new Set(q.pairs.map((p) => p[1].trim()));
  const extra = (q.extra ?? []).map((x) => x.trim());
  if (extra.some((x) => x === '')) return 'Dodatkowy element nie może być pusty.';
  const dup = extra.find((x) => rights.has(x));
  if (dup) return `Dodatkowy element „${dup}” jest już prawą stroną jednej z par.`;
  if (rights.size + new Set(extra).size < 2) return 'Po prawej muszą być co najmniej dwa różne elementy.';
  return null;
}
