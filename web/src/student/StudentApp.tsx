import { useEffect, useMemo, useState } from 'preact/hooks';
import type { AnswerValue, Answers, PublicWorksheet } from '@shared/model';
import { isAnswered } from '@shared/grading';
import { ApiError, type StudentApi, type SubmitResult } from '../api';
import { plural } from '../util';
import { QuestionView, formatPoints } from './QuestionView';

interface Progress {
  student?: { name: string; className: string };
  answers: Answers;
  /** -1 = ekran startowy, 0..n-1 = pytania, n = podsumowanie */
  index: number;
  submissionId: string;
  startedAt: string;
  result?: SubmitResult;
}

function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function freshProgress(): Progress {
  return { answers: {}, index: -1, submissionId: newId(), startedAt: new Date().toISOString() };
}

function loadProgress(key: string): Progress {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as Progress;
  } catch {
    /* uszkodzony zapis – zaczynamy od nowa */
  }
  return freshProgress();
}

export function StudentApp({ api, worksheetId, storageKey }: { api: StudentApi; worksheetId: string; storageKey: string }) {
  const [sheet, setSheet] = useState<PublicWorksheet | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress>(() => loadProgress(storageKey));
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSheet(worksheetId)
      .then((s) => {
        setSheet(s);
        document.title = s.title;
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Nie udało się wczytać karty.'));
  }, [api, worksheetId]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      /* tryb prywatny / brak miejsca – trudno */
    }
  }, [progress, storageKey]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [progress.index]);

  const unanswered = useMemo(
    () => (sheet ? sheet.questions.map((q, i) => ({ q, i })).filter(({ q }) => !isAnswered(q, progress.answers[q.id])) : []),
    [sheet, progress.answers],
  );

  if (loadError) {
    return (
      <Shell>
        <div class="card center">
          <h1>Ups…</h1>
          <p>{loadError}</p>
        </div>
      </Shell>
    );
  }
  if (!sheet) {
    return (
      <Shell>
        <div class="card center">
          <span class="spinner big" aria-label="Wczytywanie" />
        </div>
      </Shell>
    );
  }

  const n = sheet.questions.length;
  const go = (index: number) => setProgress((p) => ({ ...p, index }));
  const setAnswer = (id: string, v: AnswerValue) =>
    setProgress((p) => ({ ...p, answers: { ...p.answers, [id]: v } }));

  // ---------- Wysłane ----------
  if (progress.result) {
    const r = progress.result;
    return (
      <Shell title={sheet.title}>
        <div class="card center">
          <div class="done-icon" aria-hidden="true">🎉</div>
          <h1>Wysłane!</h1>
          <p>
            Dziękuję, {progress.student?.name}. Twoje odpowiedzi trafiły do nauczyciela.
          </p>
          {r.score !== undefined && r.maxAuto !== undefined && r.maxAuto > 0 && (
            <p class="score">
              Wynik z zadań sprawdzanych automatycznie: <strong>{String(r.score).replace('.', ',')}</strong> /{' '}
              {String(r.maxAuto).replace('.', ',')}
              {r.maxManual ? (
                <>
                  <br />
                  <small>Pozostałe zadania ({formatPoints(r.maxManual)}) oceni nauczyciel.</small>
                </>
              ) : null}
            </p>
          )}
          <button type="button" class="secondary" onClick={() => setProgress(freshProgress())}>
            Nowy uczeń na tym urządzeniu
          </button>
        </div>
      </Shell>
    );
  }

  // ---------- Start ----------
  if (progress.index < 0 || !progress.student) {
    return (
      <Shell title={sheet.title}>
        <StartScreen
          sheet={sheet}
          initial={progress.student}
          onStart={(student) => setProgress((p) => ({ ...p, student, index: Math.max(0, p.index) }))}
        />
      </Shell>
    );
  }

  const student = progress.student;

  // ---------- Podsumowanie ----------
  if (progress.index >= n) {
    const submit = async () => {
      setSending(true);
      setSendError(null);
      try {
        const result = await api.submit({
          submissionId: progress.submissionId,
          worksheetId,
          student,
          answers: progress.answers,
          startedAt: progress.startedAt,
          submittedAt: new Date().toISOString(),
        });
        setProgress((p) => ({ ...p, result }));
      } catch (e) {
        setSendError(e instanceof ApiError || e instanceof Error ? e.message : 'Nie udało się wysłać.');
      } finally {
        setSending(false);
      }
    };
    return (
      <Shell title={sheet.title}>
        <Progressbar done={n - unanswered.length} total={n} />
        <div class="card">
          <h2>Sprawdź przed wysłaniem</h2>
          <p>
            {student.name}, kl. {student.className}
          </p>
          {unanswered.length > 0 ? (
            <>
              <p class="warn">Brakuje odpowiedzi na {unanswered.length === 1 ? 'pytanie' : 'pytania'}:</p>
              <ul class="jump-list">
                {unanswered.map(({ q, i }) => (
                  <li key={q.id}>
                    <button type="button" class="link" onClick={() => go(i)}>
                      Pytanie {i + 1}: {shorten(q.prompt || 'uzupełnij luki')}
                      {q.type === 'email' && progress.answers[q.id] ? ' (wiadomość niewysłana)' : ''}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p class="ok">Odpowiedziałeś(-aś) na wszystkie pytania. Możesz wysłać kartę.</p>
          )}
          {sendError && <p class="error">{sendError}</p>}
          <div class="nav">
            <button type="button" class="secondary" onClick={() => go(n - 1)}>
              ← Wstecz
            </button>
            <button type="button" class="primary" disabled={unanswered.length > 0 || sending} onClick={submit}>
              {sending ? 'Wysyłam…' : 'Wyślij do nauczyciela'}
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  // ---------- Pytanie ----------
  const q = sheet.questions[progress.index];
  return (
    <Shell title={sheet.title}>
      <Progressbar done={n - unanswered.length} total={n} />
      <div class="card">
        <p class="counter">
          Pytanie {progress.index + 1} z {n}
        </p>
        <QuestionView
          key={q.id}
          q={q}
          value={progress.answers[q.id]}
          onChange={(v) => setAnswer(q.id, v)}
          upload={{ api, worksheetId, submissionId: progress.submissionId, student }}
          onNext={() => go(progress.index + 1)}
        />
        <div class="nav">
          <button type="button" class="secondary" disabled={progress.index === 0} onClick={() => go(progress.index - 1)}>
            ← Wstecz
          </button>
          <button type="button" class="primary" onClick={() => go(progress.index + 1)}>
            {progress.index === n - 1 ? 'Podsumowanie →' : 'Dalej →'}
          </button>
        </div>
      </div>
    </Shell>
  );
}

function StartScreen({
  sheet,
  initial,
  onStart,
}: {
  sheet: PublicWorksheet;
  initial?: { name: string; className: string };
  onStart: (s: { name: string; className: string }) => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [className, setClassName] = useState(initial?.className ?? '');
  const valid = name.trim().length >= 2 && className.trim().length >= 1;
  return (
    <form
      class="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onStart({ name: name.trim(), className: className.trim() });
      }}
    >
      <h1>{sheet.title}</h1>
      {sheet.description && <p class="description">{sheet.description}</p>}
      <p class="meta">
        {sheet.questions.length} {plural(sheet.questions.length, 'pytanie', 'pytania', 'pytań')}
        {sheet.deadline && <> · do {formatDate(sheet.deadline)}</>}
      </p>
      <label class="field">
        Imię i nazwisko
        <input
          type="text"
          autocomplete="name"
          required
          value={name}
          onInput={(e) => setName(e.currentTarget.value)}
        />
      </label>
      <label class="field">
        Klasa
        <input
          type="text"
          placeholder="np. 4b"
          required
          value={className}
          onInput={(e) => setClassName(e.currentTarget.value)}
        />
      </label>
      <button type="submit" class="primary wide" disabled={!valid}>
        Zaczynamy →
      </button>
    </form>
  );
}

function Progressbar({ done, total }: { done: number; total: number }) {
  return (
    <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
      <div class="progress-fill" style={{ width: `${(100 * done) / Math.max(1, total)}%` }} />
    </div>
  );
}

function Shell({ title, children }: { title?: string; children: preact.ComponentChildren }) {
  return (
    <main class="student">
      {title && <header class="topbar">{title}</header>}
      {children}
    </main>
  );
}

function shorten(s: string, max = 60): string {
  const one = s.replace(/\s+/g, ' ');
  return one.length > max ? one.slice(0, max - 1) + '…' : one;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
}
