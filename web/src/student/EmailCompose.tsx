import { useState } from 'preact/hooks';
import type { AnswerValue, PublicQuestion } from '@shared/model';
import { emptyEmailAnswer } from '@shared/model';

type EmailQ = Extract<PublicQuestion, { type: 'email' }>;
type EmailA = Extract<AnswerValue, { type: 'email' }>;

const ICONS: [RegExp, string][] = [
  [/\.pdf$/i, '📕'],
  [/\.(jpe?g|png|gif|webp|heic|bmp|svg)$/i, '🖼️'],
  [/\.(docx?|odt|rtf|txt)$/i, '📝'],
  [/\.(xlsx?|ods|csv)$/i, '📊'],
  [/\.(pptx?|odp)$/i, '📽️'],
  [/\.(zip|rar|7z)$/i, '🗜️'],
  [/\.(exe|bat|msi|cmd|scr)$/i, '⚙️'],
  [/\.(mp3|wav|ogg|m4a)$/i, '🎵'],
  [/\.(mp4|avi|mov|mkv)$/i, '🎬'],
];

export function fileIcon(name: string): string {
  return ICONS.find(([re]) => re.test(name))?.[1] ?? '📄';
}

/**
 * Symulowane okno nowej wiadomości. Nic nie jest sprawdzane ani naprawdę wysyłane –
 * wpisane wartości są odpowiedzią ucznia, którą ocenia serwer według kryteriów nauczyciela.
 */
export function EmailCompose({
  q,
  value,
  onChange,
  onSent,
}: {
  q: EmailQ;
  value: AnswerValue | undefined;
  onChange: (v: EmailA) => void;
  onSent?: () => void;
}) {
  const a = value?.type === 'email' ? value : emptyEmailAnswer();
  const [copies, setCopies] = useState(a.cc !== '' || a.bcc !== '');
  const [picker, setPicker] = useState(false);
  const set = (patch: Partial<EmailA>) => onChange({ ...a, ...patch });
  const id = (f: string) => `${q.id}-${f}`;

  if (a.sent) {
    return (
      <div class="mail mail-sent">
        <p class="mail-sent-title">✓ Wiadomość wysłana</p>
        <dl>
          <dt>Do</dt>
          <dd>{a.to || '—'}</dd>
          {a.cc && (
            <>
              <dt>DW</dt>
              <dd>{a.cc}</dd>
            </>
          )}
          {a.bcc && (
            <>
              <dt>UDW</dt>
              <dd>{a.bcc}</dd>
            </>
          )}
          <dt>Temat</dt>
          <dd>{a.subject || '(bez tematu)'}</dd>
          {a.attachments.length > 0 && (
            <>
              <dt>Załączniki</dt>
              <dd>{a.attachments.join(', ')}</dd>
            </>
          )}
        </dl>
        <button type="button" class="secondary" onClick={() => set({ sent: false })}>
          ✎ Popraw wiadomość
        </button>
      </div>
    );
  }

  const field = (key: 'to' | 'cc' | 'bcc' | 'subject', label: string, extra?: preact.ComponentChildren) => (
    <div class="mail-row">
      <label class="mail-label" for={id(key)}>
        {label}
      </label>
      <input
        id={id(key)}
        type="text"
        autocomplete="off"
        autocapitalize="off"
        spellcheck={key === 'subject'}
        value={a[key]}
        onInput={(e) => set({ [key]: e.currentTarget.value })}
      />
      {extra}
    </div>
  );

  return (
    <div class="mail">
      <div class="mail-bar">Nowa wiadomość</div>
      {q.from && (
        <div class="mail-row">
          <span class="mail-label">Od</span>
          <span class="mail-from">{q.from}</span>
        </div>
      )}
      {field(
        'to',
        'Do',
        !copies && (
          <button type="button" class="link small" onClick={() => setCopies(true)}>
            DW/UDW
          </button>
        ),
      )}
      {copies && field('cc', 'DW')}
      {copies && field('bcc', 'UDW')}
      {field('subject', 'Temat')}
      <textarea
        class="mail-body"
        aria-label="Treść wiadomości"
        rows={10}
        value={a.body}
        onInput={(e) => set({ body: e.currentTarget.value })}
      />

      {a.attachments.length > 0 && (
        <ul class="mail-attachments" aria-label="Załączniki">
          {a.attachments.map((f) => (
            <li key={f}>
              <span>
                {fileIcon(f)} {f}
              </span>
              <button
                type="button"
                class="link"
                aria-label={`Usuń załącznik ${f}`}
                onClick={() => set({ attachments: a.attachments.filter((x) => x !== f) })}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {picker && (
        <div class="mail-picker" role="dialog" aria-label="Wybierz plik do załączenia">
          <div class="mail-picker-bar">📁 Pulpit</div>
          {q.files.length === 0 ? (
            <p class="hint">Ten folder jest pusty.</p>
          ) : (
            <ul>
              {q.files.map((f) => {
                const attached = a.attachments.includes(f);
                return (
                  <li key={f}>
                    <button
                      type="button"
                      disabled={attached}
                      onClick={() => {
                        set({ attachments: [...a.attachments, f] });
                        setPicker(false);
                      }}
                    >
                      <span aria-hidden="true">{fileIcon(f)}</span> {f}
                      {attached && <small> (już załączony)</small>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div class="mail-picker-actions">
            <button type="button" class="secondary" onClick={() => setPicker(false)}>
              Anuluj
            </button>
          </div>
        </div>
      )}

      <div class="mail-actions">
        <button type="button" class="secondary" onClick={() => setPicker(!picker)}>
          📎 Załącz plik
        </button>
        <button
          type="button"
          class="primary"
          onClick={() => {
            set({ sent: true });
            onSent?.();
          }}
        >
          Wyślij ➤
        </button>
      </div>
    </div>
  );
}
