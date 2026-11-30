// Wspólny model danych karty pracy – używany przez edytor, widok ucznia i Apps Script.

export type EmailMode = 'kazde' | 'dzienne' | 'brak';
export type FileKind = 'obrazy' | 'pdf' | 'dokumenty';

interface QuestionBase {
  id: string;
  prompt: string;
  /** Liczba punktów za pytanie (domyślnie 1). */
  points?: number;
}

export interface SingleChoiceQuestion extends QuestionBase {
  type: 'single';
  options: string[];
  correct: number;
}

export interface MultiChoiceQuestion extends QuestionBase {
  type: 'multi';
  options: string[];
  correct: number[];
}

export interface TrueFalseQuestion extends QuestionBase {
  type: 'truefalse';
  correct: boolean;
}

export interface ShortAnswerQuestion extends QuestionBase {
  type: 'short';
  /** Akceptowane warianty odpowiedzi. */
  accepted: string[];
}

export interface GapsQuestion extends QuestionBase {
  type: 'gaps';
  /** Tekst między lukami – zawsze o 1 dłuższe niż `gaps`. */
  parts: string[];
  /** Dla każdej luki: akceptowane warianty. */
  gaps: string[][];
}

export interface MatchingQuestion extends QuestionBase {
  type: 'matching';
  pairs: [string, string][];
}

export interface OrderingQuestion extends QuestionBase {
  type: 'ordering';
  /** Elementy w poprawnej kolejności. */
  items: string[];
}

export interface OpenQuestion extends QuestionBase {
  type: 'open';
}

export interface FileQuestion extends QuestionBase {
  type: 'file';
  maxFiles: number;
  maxSizeMB: number;
  accept: FileKind[];
}

export type Question =
  | SingleChoiceQuestion
  | MultiChoiceQuestion
  | TrueFalseQuestion
  | ShortAnswerQuestion
  | GapsQuestion
  | MatchingQuestion
  | OrderingQuestion
  | OpenQuestion
  | FileQuestion;

export type QuestionType = Question['type'];

export interface Worksheet {
  id?: string;
  title: string;
  description?: string;
  /** Ostatni dzień, w którym można wysyłać odpowiedzi (YYYY-MM-DD, włącznie). */
  deadline?: string;
  showScore: boolean;
  email: EmailMode;
  questions: Question[];
}

// ---------- Widok ucznia (bez poprawnych odpowiedzi) ----------

export type PublicQuestion =
  | { id: string; type: 'single' | 'multi'; prompt: string; points: number; options: string[] }
  | { id: string; type: 'truefalse' | 'short' | 'open'; prompt: string; points: number }
  | { id: string; type: 'gaps'; prompt: string; points: number; parts: string[] }
  | { id: string; type: 'matching'; prompt: string; points: number; left: string[]; right: string[] }
  | { id: string; type: 'ordering'; prompt: string; points: number; items: string[] }
  | {
      id: string;
      type: 'file';
      prompt: string;
      points: number;
      maxFiles: number;
      maxSizeMB: number;
      accept: FileKind[];
    };

export interface PublicWorksheet {
  id: string;
  title: string;
  description?: string;
  deadline?: string;
  questions: PublicQuestion[];
}

// ---------- Odpowiedzi ucznia ----------

export interface UploadedFileRef {
  fileId: string;
  name: string;
  url?: string;
}

export type AnswerValue =
  | { type: 'single'; choice: number }
  | { type: 'multi'; choices: number[] }
  | { type: 'truefalse'; value: boolean }
  | { type: 'short'; text: string }
  | { type: 'gaps'; values: string[] }
  /** Dla każdego elementu z lewej (w kolejności) – wybrany element z prawej. */
  | { type: 'matching'; values: string[] }
  | { type: 'ordering'; items: string[] }
  | { type: 'open'; text: string }
  | { type: 'file'; files: UploadedFileRef[] };

export type Answers = Record<string, AnswerValue>;

export interface Submission {
  submissionId: string;
  worksheetId: string;
  student: { name: string; className: string };
  answers: Answers;
  startedAt: string;
  submittedAt: string;
}

// ---------- Wynik ----------

export interface QuestionResult {
  id: string;
  /** null = pytanie oceniane ręcznie (otwarte / plik). */
  score: number | null;
  max: number;
}

export interface GradeResult {
  score: number;
  /** Maksimum punktów z pytań ocenianych automatycznie. */
  maxAuto: number;
  /** Maksimum punktów z pytań do oceny ręcznej. */
  maxManual: number;
  questions: QuestionResult[];
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: 'Jednokrotny wybór',
  multi: 'Wielokrotny wybór',
  truefalse: 'Prawda / fałsz',
  short: 'Krótka odpowiedź',
  gaps: 'Uzupełnij luki',
  matching: 'Dopasuj pary',
  ordering: 'Uporządkuj',
  open: 'Pytanie otwarte',
  file: 'Prześlij plik',
};

export const FILE_KIND_MIME: Record<FileKind, string[]> = {
  obrazy: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif'],
  pdf: ['application/pdf'],
  dokumenty: [
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.oasis.opendocument.text',
    'text/plain',
  ],
};

export const FILE_KIND_EXT: Record<FileKind, string[]> = {
  obrazy: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif'],
  pdf: ['.pdf'],
  dokumenty: ['.doc', '.docx', '.odt', '.txt'],
};

export function isManual(q: { type: QuestionType }): boolean {
  return q.type === 'open' || q.type === 'file';
}
