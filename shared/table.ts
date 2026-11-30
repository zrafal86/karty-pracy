// Tabela z kafelkami: zapis tekstowy ↔ model.
//
//   Państwo | Stolica        <- nagłówek, jeśli pod nim jest linia "---"
//   ---
//   Polska | [Warszawa]      <- [odpowiedź] = puste pole na kafelek
//   [Niemcy] | Berlin
//
// Zewnętrzne "|" (jak w Markdownie) są dozwolone: "| Polska | [Warszawa] |".

import type { TableQuestion } from './model';

export type TableModel = Pick<TableQuestion, 'head' | 'rows' | 'blanks'>;

const SEPARATOR_RE = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;
const BLANK_RE = /^\[([^[\]]*)\]$/;

export function isTableSeparator(line: string): boolean {
  return SEPARATOR_RE.test(line.trim());
}

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

/** Wiersze tekstu → model. Nie zgłasza błędów – do tego służy `tableIssues`. */
export function linesToTable(lines: string[]): TableModel {
  const raw = lines.map((l) => l.trim()).filter((l) => l !== '');
  let head: string[] | undefined;
  const rows: (string | null)[][] = [];
  const blanks: string[] = [];
  raw.forEach((line, i) => {
    if (isTableSeparator(line)) {
      // Separator tylko pod pierwszym wierszem zamienia go w nagłówek; gdzie indziej jest ignorowany.
      if (i === 1 && rows.length === 1 && !head) {
        head = splitRow(raw[0]);
        rows.pop();
        blanks.length = 0;
      }
      return;
    }
    rows.push(
      splitRow(line).map((cell) => {
        const m = BLANK_RE.exec(cell);
        if (!m) return cell;
        blanks.push(m[1].trim());
        return null;
      }),
    );
  });
  return head ? { head, rows, blanks } : { rows, blanks };
}

export function tableToLines(t: TableModel): string[] {
  const out: string[] = [];
  if (t.head) out.push(t.head.join(' | '), '---');
  let k = 0;
  for (const row of t.rows) out.push(row.map((c) => (c === null ? `[${t.blanks[k++] ?? ''}]` : c)).join(' | '));
  return out;
}

/** Problemy z tabelą (dla parsera i edytora wizualnego). */
export function tableIssues(t: TableModel & { extra?: string[] }): string[] {
  const out: string[] = [];
  if (t.rows.length === 0) {
    out.push('Dodaj wiersze tabeli – komórki oddziel znakiem „|”.');
    return out;
  }
  const cols = t.head?.length ?? t.rows[0].length;
  t.rows.forEach((row, i) => {
    if (row.length !== cols) out.push(`Wiersz ${i + 1} ma ${row.length} kom., a powinien mieć ${cols} – jak ${t.head ? 'nagłówek' : 'pierwszy wiersz'}.`);
  });
  const texts = [...(t.head ?? []), ...t.rows.flat().filter((c): c is string => c !== null)];
  if (texts.some((c) => c.includes('[') || c.includes(']'))) {
    out.push('Puste pole musi zajmować całą komórkę, np. „Polska | [Warszawa]”.');
  }
  if (t.blanks.length === 0) out.push('Zaznacz puste pola nawiasami kwadratowymi, np. „Polska | [Warszawa]”.');
  if (t.blanks.some((b) => b === '')) out.push('Puste pole [ ] musi zawierać poprawny kafelek.');
  if ((t.extra ?? []).some((x) => x.trim() === '')) out.push('Dodatkowy kafelek nie może być pusty.');
  return out;
}

/** "a | b" → ["a", "b"] (dla list dodatkowych elementów/kafelków). */
export function splitBar(s: string): string[] {
  return s
    .split('|')
    .map((x) => x.trim())
    .filter((x) => x !== '');
}
