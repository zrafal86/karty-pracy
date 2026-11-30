import type { PublicWorksheet, Submission, UploadedFileRef, Worksheet } from '@shared/model';
import { grade, toPublic } from '@shared/grading';
import { EXAMPLE_TEXT, parseWorksheet } from '@shared/textFormat';

export interface SubmitResult {
  duplicate?: boolean;
  /** Obecne tylko gdy karta pokazuje wynik uczniowi. */
  score?: number;
  maxAuto?: number;
  maxManual?: number;
}

export interface UploadRequest {
  worksheetId: string;
  submissionId: string;
  student: Submission['student'];
  questionId: string;
  name: string;
  mimeType: string;
  dataBase64: string;
}

export interface WorksheetSummary {
  id: string;
  title: string;
  deadline?: string;
  updatedAt: string;
  submissions: number;
  closed: boolean;
  manuallyClosed: boolean;
  folderUrl?: string;
  shared: boolean;
  shareUntil?: string;
}

export interface TeacherInfo {
  email: string;
  sheetUrl: string;
  rootFolderUrl: string;
  version?: string;
  /** Skrót treści wdrożonego skryptu (brak w wersjach sprzed tej funkcji). */
  build?: string;
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface StudentApi {
  getSheet(id: string): Promise<PublicWorksheet>;
  upload(req: UploadRequest): Promise<UploadedFileRef>;
  submit(s: Submission): Promise<SubmitResult>;
}

export interface TeacherApi {
  ping(): Promise<TeacherInfo>;
  list(): Promise<WorksheetSummary[]>;
  load(id: string): Promise<{ worksheet: Worksheet; text: string }>;
  save(worksheet: Worksheet, text: string): Promise<{ id: string }>;
  setSharing(id: string, shared: boolean): Promise<{ folderUrl: string; shared: boolean; shareUntil?: string }>;
  setClosed(id: string, closed: boolean): Promise<WorksheetSummary>;
}

// ---------- Adres skryptu ----------

const DEPLOYMENT_RE = /\/macros\/(?:[^/]+\/)*s\/([\w-]+)\/(?:exec|dev)/;

/** Z pełnego URL Web App wyciąga identyfikator wdrożenia; akceptuje też sam identyfikator. */
export function deploymentIdFrom(input: string): string | null {
  const s = input.trim();
  const m = DEPLOYMENT_RE.exec(s);
  if (m) return m[1];
  return /^[\w-]{20,}$/.test(s) ? s : null;
}

export function scriptUrl(deploymentId: string): string {
  return `https://script.google.com/macros/s/${deploymentId}/exec`;
}

export function studentLink(deploymentId: string, worksheetId: string): string {
  const base = new URL('k.html', window.location.href);
  base.search = new URLSearchParams({ a: deploymentId, k: worksheetId }).toString();
  return base.toString();
}

// ---------- Apps Script ----------

interface Envelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function unwrap<T>(res: Response): Promise<T> {
  if (!res.ok) throw new ApiError('http', `Błąd serwera (${res.status}). Spróbuj ponownie za chwilę.`);
  let body: Envelope<T>;
  try {
    body = await res.json();
  } catch {
    throw new ApiError(
      'bad_response',
      'Serwer odpowiedział w nieoczekiwany sposób. Sprawdź, czy skrypt jest wdrożony z dostępem „Każdy”.',
    );
  }
  if (!body.ok) throw new ApiError(body.error?.code ?? 'error', body.error?.message ?? 'Nieznany błąd.');
  return body.data as T;
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      // Błędy logiczne (np. karta zamknięta) – nie ponawiamy.
      if (e instanceof ApiError && !['http', 'bad_response'].includes(e.code)) throw e;
      await new Promise((r) => setTimeout(r, 800 * 2 ** i));
    }
  }
  if (last instanceof ApiError) throw last;
  throw new ApiError('network', 'Brak połączenia z internetem. Sprawdź sieć i spróbuj ponownie.');
}

function post<T>(url: string, action: string, payload: object): Promise<T> {
  return withRetry(async () => {
    // text/plain = "simple request" – bez preflight CORS, którego Apps Script nie obsługuje.
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...payload }),
      redirect: 'follow',
    });
    return unwrap<T>(res);
  });
}

function get<T>(url: string, params: Record<string, string>): Promise<T> {
  return withRetry(async () => {
    const res = await fetch(`${url}?${new URLSearchParams(params)}`, { redirect: 'follow' });
    return unwrap<T>(res);
  });
}

export function createStudentApi(deploymentId: string): StudentApi {
  const url = scriptUrl(deploymentId);
  return {
    getSheet: (id) => get(url, { action: 'sheet', id }),
    upload: (req) => post(url, 'upload', req),
    submit: (submission) => post(url, 'submit', { submission }),
  };
}

export function createTeacherApi(deploymentId: string, token: string): TeacherApi {
  const url = scriptUrl(deploymentId);
  return {
    ping: () => post(url, 'ping', { token }),
    list: () => post(url, 'list', { token }),
    load: (id) => post(url, 'load', { token, id }),
    save: (worksheet, text) => post(url, 'save', { token, worksheet, text }),
    setSharing: (id, shared) => post(url, 'share', { token, id, shared }),
    setClosed: (id, closed) => post(url, 'close', { token, id, closed }),
  };
}

// ---------- Tryb demo (bez backendu) ----------

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createDemoStudentApi(worksheet?: Worksheet): StudentApi {
  const ws = { ...(worksheet ?? parseWorksheet(EXAMPLE_TEXT).worksheet), id: 'demo' };
  return {
    async getSheet() {
      await delay(200);
      return toPublic(ws);
    },
    async upload(req) {
      await delay(400);
      return { fileId: `demo-${Date.now()}`, name: req.name };
    },
    async submit(s) {
      await delay(500);
      console.info('[demo] wysłano', s);
      const r = grade(ws, s.answers);
      return ws.showScore ? { score: r.score, maxAuto: r.maxAuto, maxManual: r.maxManual } : {};
    },
  };
}
