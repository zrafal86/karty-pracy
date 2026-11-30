import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Worksheet } from '@shared/model';
import { QUESTION_TYPE_LABELS } from '@shared/model';
import { EXAMPLE_TEXT, parseWorksheet, serializeWorksheet, type ParseError } from '@shared/textFormat';
import { validateWorksheet } from '@shared/validate';
import type { TeacherApi } from '../api';
import { studentLink } from '../api';
import { PREVIEW_KEY, plural } from '../util';
import { saveDraft } from './config';
import { ShareDialog } from './ShareDialog';
import { VisualEditor } from './VisualEditor';

export const NEW_TEMPLATE = `# Nowa karta pracy
pokaż wynik: tak
e-mail: każde

? Pierwsze pytanie
+ poprawna odpowiedź
- błędna odpowiedź
`;

interface Props {
  initialId?: string;
  initialText: string;
  api: TeacherApi | null;
  deploymentId: string | null;
  onBack: () => void;
  onSaved: (id: string) => void;
}

export function WorksheetEditor({ initialId, initialText, api, deploymentId, onBack, onSaved }: Props) {
  const [id, setId] = useState(initialId);
  const [text, setText] = useState(initialText);
  const parsed = useMemo(() => parseWorksheet(text), [text]);
  const [ws, setWs] = useState<Worksheet>(parsed.worksheet);
  const [mode, setMode] = useState<'text' | 'visual'>('text');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [share, setShare] = useState(false);

  const errors: ParseError[] = mode === 'text' ? parsed.errors : [];

  useEffect(() => {
    if (!dirty) return;
    saveDraft({ id, text, savedAt: Date.now() });
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, id, text]);

  function onText(v: string) {
    setText(v);
    setDirty(true);
    const r = parseWorksheet(v);
    if (r.errors.length === 0) setWs(r.worksheet);
  }

  function onVisual(next: Worksheet) {
    setWs(next);
    setText(serializeWorksheet(next));
    setDirty(true);
  }

  function switchMode(m: 'text' | 'visual') {
    if (m === 'visual' && parsed.errors.length > 0) {
      setMessage({ kind: 'error', text: 'Najpierw popraw błędy w tekście – wtedy przełączysz się na edytor wizualny.' });
      return;
    }
    if (m === 'visual') setWs(parsed.worksheet);
    setMessage(null);
    setMode(m);
  }

  function current(): Worksheet | null {
    if (mode === 'text') {
      if (parsed.errors.length) {
        setMessage({ kind: 'error', text: `Popraw ${parsed.errors.length} ${plural(parsed.errors.length, 'błąd', 'błędy', 'błędów')} w tekście.` });
        return null;
      }
      return parsed.worksheet;
    }
    return ws;
  }

  function preview() {
    const w = current();
    if (!w) return;
    localStorage.setItem(PREVIEW_KEY, JSON.stringify(w));
    window.open('k.html?preview', '_blank');
  }

  async function save() {
    const w = current();
    if (!w) return;
    const issues = validateWorksheet(w);
    if (issues.length) {
      const first = issues[0];
      setMessage({
        kind: 'error',
        text: (first.question !== null ? `Pytanie ${first.question + 1}: ` : '') + first.message,
      });
      return;
    }
    if (!api) {
      setMessage({ kind: 'error', text: 'Tryb próbny – aby zapisać kartę i dostać link dla uczniów, podłącz swój Dysk Google.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const r = await api.save({ ...w, id }, serializeWorksheet(w));
      setId(r.id);
      setDirty(false);
      saveDraft(null);
      onSaved(r.id);
      setShare(true);
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Nie udało się zapisać.' });
    } finally {
      setSaving(false);
    }
  }

  const back = () => {
    if (dirty && !confirm('Masz niezapisane zmiany. Wyjść mimo to?')) return;
    saveDraft(null);
    onBack();
  };

  const shown = mode === 'text' && parsed.errors.length === 0 ? parsed.worksheet : ws;

  return (
    <div>
      <div class="editor-header">
        <div class="row">
          <button type="button" class="secondary" onClick={back}>
            ← Moje karty
          </button>
          <h1>{shown.title || 'Bez tytułu'}</h1>
          {dirty && <span class="badge closed">niezapisane</span>}
        </div>
        <div class="row">
          <div class="tabs" role="tablist">
            <button type="button" class={mode === 'text' ? 'active' : ''} onClick={() => switchMode('text')}>
              Tekst
            </button>
            <button type="button" class={mode === 'visual' ? 'active' : ''} onClick={() => switchMode('visual')}>
              Wizualnie
            </button>
          </div>
          <button type="button" onClick={preview}>
            👁 Podgląd ucznia
          </button>
          {id && deploymentId && !dirty && (
            <button type="button" onClick={() => setShare(true)}>
              🔗 Link
            </button>
          )}
          <button type="button" class="primary" disabled={saving} onClick={save}>
            {saving ? 'Zapisuję…' : id ? 'Zapisz zmiany' : 'Zapisz i udostępnij'}
          </button>
        </div>
      </div>

      {message && <p class={message.kind}>{message.text}</p>}

      {mode === 'text' ? (
        <div class="split">
          <div>
            <textarea
              class="source"
              spellcheck={false}
              value={text}
              onInput={(e) => onText(e.currentTarget.value)}
              aria-label="Treść karty w formacie tekstowym"
            />
            {errors.length > 0 && (
              <ul class="errors">
                {errors.map((e, i) => (
                  <li key={i}>
                    Linia {e.line}: {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <aside class="card cheatsheet">
            <Outline ws={shown} />
            <h3 style={{ marginTop: '1rem' }}>Ściąga</h3>
            <pre>{CHEATSHEET}</pre>
            <p>
              <button type="button" class="link" onClick={() => onText(EXAMPLE_TEXT)}>
                Wstaw przykładową kartę
              </button>{' '}
              (zastąpi obecny tekst)
            </p>
          </aside>
        </div>
      ) : (
        <VisualEditor ws={ws} onChange={onVisual} />
      )}

      {share && id && deploymentId && (
        <ShareDialog title={shown.title} link={studentLink(deploymentId, id)} onClose={() => setShare(false)} />
      )}
    </div>
  );
}

function Outline({ ws }: { ws: Worksheet }) {
  const auto = ws.questions.filter((q) => q.type !== 'open' && q.type !== 'file');
  const pts = (qs: typeof ws.questions) => qs.reduce((s, q) => s + (q.points ?? 1), 0);
  return (
    <div>
      <h3>
        {ws.questions.length} {plural(ws.questions.length, 'pytanie', 'pytania', 'pytań')}
      </h3>
      <p>
        {pts(auto)} pkt sprawdzanych automatycznie
        {auto.length < ws.questions.length && <>, {pts(ws.questions) - pts(auto)} pkt do oceny ręcznej</>}
        {ws.deadline && <> · termin {ws.deadline}</>}
      </p>
      <ol style={{ paddingLeft: '1.2rem' }}>
        {ws.questions.map((q) => (
          <li key={q.id}>
            <b>{QUESTION_TYPE_LABELS[q.type]}</b>
            {q.prompt && <> – {q.prompt.length > 50 ? q.prompt.slice(0, 49) + '…' : q.prompt}</>}
          </li>
        ))}
      </ol>
    </div>
  );
}

const CHEATSHEET = `# Tytuł karty
opis: tekst dla ucznia
termin: 2026-12-15
pokaż wynik: tak | nie
e-mail: każde | dzienne | brak

? Pytanie wyboru        (jedno „+” = jednokrotny)
+ poprawna
- błędna

?? Wielokrotny wybór
+ dobra
+ też dobra
- zła

? Krótka odpowiedź
= Warszawa | warszawa

?P Zdanie do oceny = prawda

?_ Ala ma [kota|psa].

?= Dopasuj:
pies = ssak
kot = ssak
wróbel = ptak
dodatkowe: ryba | płaz
// uczeń łączy kreskami; „?= Dopasuj: (styl: lista)” = listy rozwijane
// „dodatkowe:” (opcjonalnie) = elementy bez pary

?# Uzupełnij tabelę:
Państwo | Stolica
---
Polska | [Warszawa]
[Niemcy] | Berlin
dodatkowe: Rzym | Madryt
// uczeń wstawia kafelki w pola [ ]; „---” robi nagłówek z wiersza nad nim

?> Uporządkuj:
- pierwszy
- drugi

?~ Pytanie otwarte

?^ Prześlij zdjęcie (pliki: 3, typy: obrazy, pdf, rozmiar: 10)

?@ Napisz e-mail do wychowawczyni…
od: uczen@szkola.pl
pliki: zwolnienie.pdf, wakacje.jpg
do = anna@szkola.pl
udw = (puste)
temat ~ usprawiedliwienie | nieobecność
treść ~ dzień dobry
załącznik = zwolnienie.pdf
   (= dokładnie, ~ zawiera, !~ nie zawiera)

Punkty: {2 pkt} na końcu linii z „?”.
Pytania oddzielaj pustą linią.`;
