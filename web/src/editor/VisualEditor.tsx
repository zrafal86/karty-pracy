import { useState } from 'preact/hooks';
import type { EmailField, EmailMode, EmailOp, FileKind, MatchingStyle, Question, QuestionType, Worksheet } from '@shared/model';
import { EMAIL_FIELD_LABELS, EMAIL_OP_LABELS, QUESTION_TYPE_LABELS } from '@shared/model';
import { formatEmailValues, parseEmailValues, parseFileNames } from '@shared/textFormat';
import { linesToTable, splitBar, tableToLines } from '@shared/table';
import { convertQuestion, gapsToSource, renumber, sourceToGaps, validateQuestion } from '@shared/validate';

const TYPES = Object.keys(QUESTION_TYPE_LABELS) as QuestionType[];

export function VisualEditor({ ws, onChange }: { ws: Worksheet; onChange: (ws: Worksheet) => void }) {
  const set = (patch: Partial<Worksheet>) => onChange({ ...ws, ...patch });
  const setQuestions = (qs: Question[]) => set({ questions: renumber(qs) });
  const updateQ = (i: number, q: Question) => setQuestions(ws.questions.map((x, j) => (j === i ? q : x)));
  const [newType, setNewType] = useState<QuestionType>('single');

  const move = (i: number, d: -1 | 1) => {
    const qs = ws.questions.slice();
    [qs[i], qs[i + d]] = [qs[i + d], qs[i]];
    setQuestions(qs);
  };

  return (
    <div>
      <div class="card" style={{ marginBottom: '1rem' }}>
        <label class="field">
          Tytuł karty
          <input type="text" value={ws.title} onInput={(e) => set({ title: e.currentTarget.value })} />
        </label>
        <label class="field">
          Opis dla ucznia (opcjonalnie)
          <input type="text" value={ws.description ?? ''} onInput={(e) => set({ description: e.currentTarget.value || undefined })} />
        </label>
        <div class="settings-grid">
          <label>
            Termin (włącznie)
            <input type="date" value={ws.deadline ?? ''} onInput={(e) => set({ deadline: e.currentTarget.value || undefined })} />
          </label>
          <label>
            Wynik po wysłaniu
            <select value={ws.showScore ? 'tak' : 'nie'} onChange={(e) => set({ showScore: e.currentTarget.value === 'tak' })}>
              <option value="tak">pokaż uczniowi</option>
              <option value="nie">nie pokazuj</option>
            </select>
          </label>
          <label>
            E-mail do mnie
            <select value={ws.email} onChange={(e) => set({ email: e.currentTarget.value as EmailMode })}>
              <option value="kazde">po każdym zgłoszeniu</option>
              <option value="dzienne">podsumowanie raz dziennie</option>
              <option value="brak">nie wysyłaj</option>
            </select>
          </label>
        </div>
      </div>

      {ws.questions.map((q, i) => (
        <QuestionCard
          key={i}
          q={q}
          index={i}
          count={ws.questions.length}
          onChange={(nq) => updateQ(i, nq)}
          onMove={(d) => move(i, d)}
          onDelete={() => setQuestions(ws.questions.filter((_, j) => j !== i))}
          onDuplicate={() => setQuestions([...ws.questions.slice(0, i + 1), structuredClone(q), ...ws.questions.slice(i + 1)])}
        />
      ))}

      <div class="row card">
        <select value={newType} onChange={(e) => setNewType(e.currentTarget.value as QuestionType)}>
          {TYPES.map((t) => (
            <option value={t} key={t}>
              {QUESTION_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <button type="button" class="primary" onClick={() => setQuestions([...ws.questions, convertQuestion(null, newType)])}>
          + Dodaj pytanie
        </button>
      </div>
    </div>
  );
}

interface CardProps {
  q: Question;
  index: number;
  count: number;
  onChange: (q: Question) => void;
  onMove: (d: -1 | 1) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}

function QuestionCard({ q, index, count, onChange, onMove, onDelete, onDuplicate }: CardProps) {
  const problems = validateQuestion(q);
  return (
    <div class="q-card">
      <header>
        <span class="num">{index + 1}.</span>
        <select value={q.type} onChange={(e) => onChange(convertQuestion(q, e.currentTarget.value as QuestionType))}>
          {TYPES.map((t) => (
            <option value={t} key={t}>
              {QUESTION_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <label class="row small">
          pkt
          <input
            type="number"
            min="0.5"
            step="0.5"
            style={{ width: '5em' }}
            value={q.points ?? 1}
            onInput={(e) => {
              const v = Number(e.currentTarget.value);
              const { points: _old, ...rest } = q;
              onChange(v === 1 || !v ? (rest as Question) : { ...q, points: v });
            }}
          />
        </label>
        <span class="grow" />
        <button type="button" class="icon-btn" title="W górę" disabled={index === 0} onClick={() => onMove(-1)}>
          ▲
        </button>
        <button type="button" class="icon-btn" title="W dół" disabled={index === count - 1} onClick={() => onMove(1)}>
          ▼
        </button>
        <button type="button" class="icon-btn" title="Duplikuj" onClick={onDuplicate}>
          ⧉
        </button>
        <button type="button" class="icon-btn danger" title="Usuń" onClick={() => confirm('Usunąć to pytanie?') && onDelete()}>
          ✕
        </button>
      </header>

      {q.type === 'gaps' || q.type === 'table' ? (
        <input
          type="text"
          placeholder={q.type === 'table' ? 'Polecenie (opcjonalnie), np. Uzupełnij tabelę' : 'Polecenie (opcjonalnie), np. Uzupełnij zdania'}
          value={q.prompt}
          onInput={(e) => onChange({ ...q, prompt: e.currentTarget.value })}
        />
      ) : (
        <textarea
          rows={2}
          placeholder={
            q.type === 'truefalse' ? 'Zdanie do oceny' : q.type === 'email' ? 'Polecenie, np. Napisz do wychowawczyni…' : 'Treść pytania'
          }
          value={q.prompt}
          onInput={(e) => onChange({ ...q, prompt: e.currentTarget.value })}
        />
      )}

      <div style={{ marginTop: '0.6rem' }}>
        <QuestionBody q={q} onChange={onChange} />
      </div>

      {problems.length > 0 && (
        <ul class="errors">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ListEditor({
  items,
  onChange,
  placeholder,
  ordered,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  ordered?: boolean;
}) {
  const set = (i: number, v: string) => onChange(items.map((x, j) => (j === i ? v : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = items.slice();
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <div>
      {items.map((item, i) => (
        <div class="opt" key={i}>
          {ordered && <span class="num">{i + 1}.</span>}
          <input type="text" placeholder={placeholder} value={item} onInput={(e) => set(i, e.currentTarget.value)} />
          {ordered && (
            <>
              <button type="button" class="icon-btn" disabled={i === 0} onClick={() => move(i, -1)}>
                ▲
              </button>
              <button type="button" class="icon-btn" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                ▼
              </button>
            </>
          )}
          <button type="button" class="icon-btn danger" disabled={items.length <= 2} onClick={() => onChange(items.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" class="link small" onClick={() => onChange([...items, ''])}>
        + dodaj
      </button>
    </div>
  );
}

function QuestionBody({ q, onChange }: { q: Question; onChange: (q: Question) => void }) {
  switch (q.type) {
    case 'single':
    case 'multi': {
      const isCorrect = (i: number) => (q.type === 'single' ? q.correct === i : q.correct.includes(i));
      const toggle = (i: number) => {
        if (q.type === 'single') onChange({ ...q, correct: i });
        else onChange({ ...q, correct: isCorrect(i) ? q.correct.filter((c) => c !== i) : [...q.correct, i].sort((a, b) => a - b) });
      };
      const remove = (i: number) => {
        const options = q.options.filter((_, j) => j !== i);
        if (q.type === 'single') onChange({ ...q, options, correct: q.correct === i ? 0 : q.correct > i ? q.correct - 1 : q.correct });
        else onChange({ ...q, options, correct: q.correct.filter((c) => c !== i).map((c) => (c > i ? c - 1 : c)) });
      };
      return (
        <div>
          <p class="hint">Zaznacz {q.type === 'single' ? 'poprawną odpowiedź' : 'wszystkie poprawne odpowiedzi'}.</p>
          {q.options.map((o, i) => (
            <div class="opt" key={i}>
              <input
                type={q.type === 'single' ? 'radio' : 'checkbox'}
                name={`correct-${q.id}`}
                checked={isCorrect(i)}
                onChange={() => toggle(i)}
                title="Poprawna"
              />
              <input
                type="text"
                placeholder={`Odpowiedź ${i + 1}`}
                value={o}
                onInput={(e) => onChange({ ...q, options: q.options.map((x, j) => (j === i ? e.currentTarget.value : x)) })}
              />
              <button type="button" class="icon-btn danger" disabled={q.options.length <= 2} onClick={() => remove(i)}>
                ✕
              </button>
            </div>
          ))}
          <button type="button" class="link small" onClick={() => onChange({ ...q, options: [...q.options, ''] })}>
            + dodaj odpowiedź
          </button>
        </div>
      );
    }
    case 'truefalse':
      return (
        <div class="row">
          Poprawna odpowiedź:
          <div class="tabs">
            <button type="button" class={q.correct ? 'active' : ''} onClick={() => onChange({ ...q, correct: true })}>
              Prawda
            </button>
            <button type="button" class={!q.correct ? 'active' : ''} onClick={() => onChange({ ...q, correct: false })}>
              Fałsz
            </button>
          </div>
        </div>
      );
    case 'short':
      return (
        <label class="field small">
          Poprawne odpowiedzi (warianty oddziel znakiem |, wielkość liter nie ma znaczenia)
          <input
            type="text"
            value={q.accepted.join(' | ')}
            onInput={(e) => onChange({ ...q, accepted: e.currentTarget.value.split('|').map((s) => s.trim()) })}
            onBlur={(e) => onChange({ ...q, accepted: e.currentTarget.value.split('|').map((s) => s.trim()).filter(Boolean) })}
          />
        </label>
      );
    case 'gaps':
      return <GapsSource q={q} onChange={onChange} />;
    case 'matching':
      return (
        <div>
          {q.pairs.map(([l, r], i) => (
            <div class="opt" key={i}>
              <input
                type="text"
                placeholder="lewa strona"
                value={l}
                onInput={(e) => onChange({ ...q, pairs: q.pairs.map((p, j) => (j === i ? [e.currentTarget.value, p[1]] : p)) })}
              />
              <span>→</span>
              <input
                type="text"
                placeholder="pasująca prawa strona"
                value={r}
                onInput={(e) => onChange({ ...q, pairs: q.pairs.map((p, j) => (j === i ? [p[0], e.currentTarget.value] : p)) })}
              />
              <button
                type="button"
                class="icon-btn danger"
                disabled={q.pairs.length <= 2}
                onClick={() => onChange({ ...q, pairs: q.pairs.filter((_, j) => j !== i) })}
              >
                ✕
              </button>
            </div>
          ))}
          <button type="button" class="link small" onClick={() => onChange({ ...q, pairs: [...q.pairs, ['', '']] })}>
            + dodaj parę
          </button>
          <div class="settings-grid">
            <label>
              Dodatkowe elementy po prawej, bez pary (oddziel |)
              <ParsedInput
                value={q.extra ?? []}
                format={(x) => x.join(' | ')}
                parse={splitBar}
                placeholder="np. Rzym | Madryt"
                onChange={(extra) => {
                  const { extra: _old, ...rest } = q;
                  onChange(extra.length ? { ...rest, extra } : rest);
                }}
              />
            </label>
            <label>
              Uczeń łączy pary
              <select
                value={q.style ?? 'linie'}
                onChange={(e) => {
                  const { style: _old, ...rest } = q;
                  const style = e.currentTarget.value as MatchingStyle;
                  onChange(style === 'linie' ? rest : { ...rest, style });
                }}
              >
                <option value="linie">kreskami między kolumnami</option>
                <option value="lista">wybierając z listy</option>
              </select>
            </label>
          </div>
          <p class="hint">
            Uczeń zobaczy prawe strony w losowej kolejności. Ta sama prawa strona może pasować do kilku elementów z lewej.
          </p>
        </div>
      );
    case 'table':
      return (
        <div>
          <TableSource q={q} onChange={onChange} />
          <label class="field small">
            Dodatkowe kafelki, które nie pasują nigdzie (oddziel |)
            <ParsedInput
              value={q.extra ?? []}
              format={(x) => x.join(' | ')}
              parse={splitBar}
              placeholder="np. Rzym | Madryt"
              onChange={(extra) => {
                const { extra: _old, ...rest } = q;
                onChange(extra.length ? { ...rest, extra } : rest);
              }}
            />
          </label>
        </div>
      );
    case 'ordering':
      return (
        <div>
          <p class="hint">Wpisz elementy w POPRAWNEJ kolejności. Uczeń zobaczy je pomieszane.</p>
          <ListEditor items={q.items} ordered placeholder="element" onChange={(items) => onChange({ ...q, items })} />
        </div>
      );
    case 'open':
      return <p class="hint">Uczeń wpisze odpowiedź w polu tekstowym. Ocenisz ją sam(a) w arkuszu.</p>;
    case 'file': {
      const kinds: [FileKind, string][] = [
        ['obrazy', 'zdjęcia'],
        ['pdf', 'PDF'],
        ['dokumenty', 'dokumenty (Word, tekst)'],
      ];
      return (
        <div class="row small">
          <label class="row">
            maks. plików
            <input
              type="number"
              min="1"
              max="20"
              style={{ width: '4.5em' }}
              value={q.maxFiles}
              onInput={(e) => onChange({ ...q, maxFiles: Number(e.currentTarget.value) })}
            />
          </label>
          <label class="row">
            maks. MB / plik
            <input
              type="number"
              min="1"
              max="25"
              style={{ width: '4.5em' }}
              value={q.maxSizeMB}
              onInput={(e) => onChange({ ...q, maxSizeMB: Number(e.currentTarget.value) })}
            />
          </label>
          {kinds.map(([k, label]) => (
            <label class="row" key={k}>
              <input
                type="checkbox"
                checked={q.accept.includes(k)}
                onChange={() =>
                  onChange({ ...q, accept: q.accept.includes(k) ? q.accept.filter((x) => x !== k) : [...q.accept, k] })
                }
              />
              {label}
            </label>
          ))}
        </div>
      );
    }
    case 'email':
      return <EmailBody q={q} onChange={onChange} />;
  }
}

const EMAIL_FIELDS = Object.keys(EMAIL_FIELD_LABELS) as EmailField[];
const EMAIL_OPS = Object.keys(EMAIL_OP_LABELS) as EmailOp[];

function EmailBody({ q, onChange }: { q: Extract<Question, { type: 'email' }>; onChange: (q: Question) => void }) {
  const setCriterion = (i: number, patch: Partial<(typeof q.criteria)[number]>) =>
    onChange({ ...q, criteria: q.criteria.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  return (
    <div>
      <div class="settings-grid">
        <label>
          Adres nadawcy „Od” (opcjonalnie)
          <input
            type="text"
            placeholder="np. uczen@szkola.pl"
            value={q.from ?? ''}
            onInput={(e) => {
              const { from: _old, ...rest } = q;
              const v = e.currentTarget.value;
              onChange(v ? { ...rest, from: v } : rest);
            }}
          />
        </label>
        <label>
          Pliki na pulpicie ucznia (oddziel przecinkami)
          <ParsedInput
            value={q.files}
            format={(f) => f.join(', ')}
            parse={parseFileNames}
            placeholder="zwolnienie.pdf, wakacje.jpg"
            onChange={(files) => onChange({ ...q, files })}
          />
        </label>
      </div>
      <p class="hint">
        Kryteria oceny – punkty dzielą się po równo. Warianty oddziel znakiem |, adresy i pliki przecinkiem.
        „(puste)” z „dokładnie” = pole ma zostać puste. Wielkość liter nie ma znaczenia.
      </p>
      {q.criteria.map((c, i) => (
        <div class="opt" key={i}>
          <select aria-label="Pole" value={c.field} onChange={(e) => setCriterion(i, { field: e.currentTarget.value as EmailField })}>
            {EMAIL_FIELDS.map((f) => (
              <option value={f} key={f}>
                {EMAIL_FIELD_LABELS[f]}
              </option>
            ))}
          </select>
          <select aria-label="Warunek" value={c.op} onChange={(e) => setCriterion(i, { op: e.currentTarget.value as EmailOp })}>
            {EMAIL_OPS.map((o) => (
              <option value={o} key={o}>
                {EMAIL_OP_LABELS[o]}
              </option>
            ))}
          </select>
          <ParsedInput
            value={c.values}
            format={formatEmailValues}
            parse={parseEmailValues}
            placeholder={c.field === 'attachments' ? 'nazwa pliku' : c.field === 'body' || c.field === 'subject' ? 'słowo lub fraza' : 'adres'}
            onChange={(values) => setCriterion(i, { values })}
          />
          <button
            type="button"
            class="icon-btn danger"
            title="Usuń kryterium"
            onClick={() => onChange({ ...q, criteria: q.criteria.filter((_, j) => j !== i) })}
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        class="link small"
        onClick={() => onChange({ ...q, criteria: [...q.criteria, { field: 'body', op: '~', values: [] }] })}
      >
        + dodaj kryterium
      </button>
    </div>
  );
}

/** Pole tekstowe nad wartością modelu – trzyma lokalny tekst, żeby separatory nie znikały w trakcie pisania. */
function ParsedInput<T>({
  value,
  format,
  parse,
  onChange,
  placeholder,
}: {
  value: T;
  format: (v: T) => string;
  parse: (s: string) => T;
  onChange: (v: T) => void;
  placeholder?: string;
}) {
  const canonical = format(value);
  const [text, setText] = useState(canonical);
  const shown = format(parse(text)) === canonical ? text : canonical;
  return (
    <input
      type="text"
      placeholder={placeholder}
      value={shown}
      onInput={(e) => {
        const v = e.currentTarget.value;
        setText(v);
        onChange(parse(v));
      }}
    />
  );
}

function GapsSource({ q, onChange }: { q: Extract<Question, { type: 'gaps' }>; onChange: (q: Question) => void }) {
  // Lokalny tekst – żeby kursor nie skakał przy niedomkniętym nawiasie.
  const canonical = gapsToSource(q.parts, q.gaps);
  const [source, setSource] = useState(canonical);
  // Jeśli model zmienił się z zewnątrz (przesunięcie/usunięcie pytania) – pokaż wersję z modelu.
  const local = sourceToGaps(source);
  const shown = gapsToSource(local.parts, local.gaps) === canonical ? source : canonical;
  return (
    <label class="field small">
      Tekst z lukami – poprawne odpowiedzi w nawiasach kwadratowych, warianty oddziel |
      <textarea
        rows={3}
        value={shown}
        placeholder="Stolicą Polski jest [Warszawa]."
        onInput={(e) => {
          const v = e.currentTarget.value;
          setSource(v);
          onChange({ ...q, ...sourceToGaps(v) });
        }}
      />
    </label>
  );
}

function TableSource({ q, onChange }: { q: Extract<Question, { type: 'table' }>; onChange: (q: Question) => void }) {
  // Lokalny tekst – jak w lukach: kursor nie skacze przy niedomkniętym nawiasie.
  const canonical = tableToLines(q).join('\n');
  const [source, setSource] = useState(canonical);
  const shown = tableToLines(linesToTable(source.split('\n'))).join('\n') === canonical ? source : canonical;
  return (
    <label class="field small">
      Tabela – komórki oddziel |, puste pole to [poprawny kafelek], linia --- pod pierwszym wierszem robi z niego nagłówek
      <textarea
        rows={Math.max(4, q.rows.length + (q.head ? 2 : 0) + 1)}
        value={shown}
        placeholder={'Państwo | Stolica\n---\nPolska | [Warszawa]\n[Niemcy] | Berlin'}
        onInput={(e) => {
          const v = e.currentTarget.value;
          setSource(v);
          const { head: _old, ...rest } = q;
          onChange({ ...rest, ...linesToTable(v.split('\n')) });
        }}
      />
    </label>
  );
}
