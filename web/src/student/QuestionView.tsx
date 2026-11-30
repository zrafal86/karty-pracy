import { Fragment } from 'preact';
import type { AnswerValue, PublicQuestion } from '@shared/model';
import { EmailCompose } from './EmailCompose';
import { FileUpload, type UploadContext } from './FileUpload';
import { MatchingLines } from './MatchingLines';
import { TableTiles } from './TableTiles';

interface Props {
  q: PublicQuestion;
  value: AnswerValue | undefined;
  onChange: (v: AnswerValue) => void;
  upload: UploadContext;
  /** Przejście do następnego pytania (np. po „Wyślij” w symulowanej poczcie). */
  onNext?: () => void;
}

export function QuestionView({ q, value, onChange, upload, onNext }: Props) {
  return (
    <div class="question">
      {q.prompt && <p class="prompt">{q.prompt}</p>}
      {q.points !== 1 && <p class="points">{formatPoints(q.points)}</p>}
      <Body q={q} value={value} onChange={onChange} upload={upload} onNext={onNext} />
    </div>
  );
}

export function formatPoints(n: number): string {
  const s = String(n).replace('.', ',');
  if (n === 1) return '1 punkt';
  if (!Number.isInteger(n)) return `${s} pkt`;
  if ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) return `${s} punkty`;
  return `${s} punktów`;
}

function Body({ q, value, onChange, upload, onNext }: Props) {
  switch (q.type) {
    case 'single': {
      const choice = value?.type === 'single' ? value.choice : -1;
      return (
        <div class="choices" role="radiogroup">
          {q.options.map((o, i) => (
            <label class={`choice ${choice === i ? 'selected' : ''}`} key={i}>
              <input
                type="radio"
                name={q.id}
                checked={choice === i}
                onChange={() => onChange({ type: 'single', choice: i })}
              />
              <span>{o}</span>
            </label>
          ))}
        </div>
      );
    }
    case 'multi': {
      const chosen = value?.type === 'multi' ? value.choices : [];
      const toggle = (i: number) =>
        onChange({
          type: 'multi',
          choices: chosen.includes(i) ? chosen.filter((c) => c !== i) : [...chosen, i].sort((a, b) => a - b),
        });
      return (
        <div class="choices">
          <p class="hint">Możesz zaznaczyć kilka odpowiedzi.</p>
          {q.options.map((o, i) => (
            <label class={`choice ${chosen.includes(i) ? 'selected' : ''}`} key={i}>
              <input type="checkbox" checked={chosen.includes(i)} onChange={() => toggle(i)} />
              <span>{o}</span>
            </label>
          ))}
        </div>
      );
    }
    case 'truefalse': {
      const v = value?.type === 'truefalse' ? value.value : undefined;
      return (
        <div class="tf">
          <button type="button" class={`big ${v === true ? 'selected' : ''}`} onClick={() => onChange({ type: 'truefalse', value: true })}>
            Prawda
          </button>
          <button type="button" class={`big ${v === false ? 'selected' : ''}`} onClick={() => onChange({ type: 'truefalse', value: false })}>
            Fałsz
          </button>
        </div>
      );
    }
    case 'short':
      return (
        <input
          class="text-input"
          type="text"
          autocomplete="off"
          placeholder="Twoja odpowiedź"
          value={value?.type === 'short' ? value.text : ''}
          onInput={(e) => onChange({ type: 'short', text: e.currentTarget.value })}
        />
      );
    case 'open':
      return (
        <textarea
          class="text-input"
          rows={6}
          placeholder="Twoja odpowiedź"
          value={value?.type === 'open' ? value.text : ''}
          onInput={(e) => onChange({ type: 'open', text: e.currentTarget.value })}
        />
      );
    case 'gaps': {
      const n = q.parts.length - 1;
      const values = value?.type === 'gaps' ? value.values : Array<string>(n).fill('');
      const set = (i: number, text: string) => {
        const next = values.slice();
        next[i] = text;
        onChange({ type: 'gaps', values: next });
      };
      return (
        <p class="gaps">
          {q.parts.map((part, i) => (
            <Fragment key={i}>
              <span>{part}</span>
              {i < n && (
                <input
                  class="gap"
                  type="text"
                  autocomplete="off"
                  aria-label={`Luka ${i + 1}`}
                  size={Math.max(4, (values[i] ?? '').length + 1)}
                  value={values[i] ?? ''}
                  onInput={(e) => set(i, e.currentTarget.value)}
                />
              )}
            </Fragment>
          ))}
        </p>
      );
    }
    case 'matching': {
      const values = value?.type === 'matching' ? value.values : Array<string>(q.left.length).fill('');
      const set = (i: number, v: string) => {
        const next = values.slice();
        next[i] = v;
        onChange({ type: 'matching', values: next });
      };
      if (q.style !== 'lista') {
        return <MatchingLines q={q} values={values} onChange={(v) => onChange({ type: 'matching', values: v })} />;
      }
      return (
        <div class="matching">
          {q.left.map((l, i) => {
            const usedElsewhere = new Set(q.reuse ? [] : values.filter((_, j) => j !== i));
            return (
              <label class="pair" key={i}>
                <span class="left">{l}</span>
                <span class="arrow" aria-hidden="true">→</span>
                <select value={values[i] ?? ''} onChange={(e) => set(i, e.currentTarget.value)}>
                  <option value="">wybierz…</option>
                  {q.right.map((r) => (
                    <option value={r} key={r}>
                      {r}
                      {usedElsewhere.has(r) ? ' (użyte)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      );
    }
    case 'table':
      return (
        <TableTiles
          q={q}
          values={value?.type === 'table' ? value.values : []}
          onChange={(values) => onChange({ type: 'table', values })}
        />
      );
    case 'ordering': {
      const items = value?.type === 'ordering' ? value.items : q.items;
      const move = (i: number, d: -1 | 1) => {
        const next = items.slice();
        [next[i], next[i + d]] = [next[i + d], next[i]];
        onChange({ type: 'ordering', items: next });
      };
      return (
        <div class="ordering">
          <ol>
            {items.map((item, i) => (
              <li key={item}>
                <span class="item">{item}</span>
                <span class="moves">
                  <button type="button" aria-label="W górę" disabled={i === 0} onClick={() => move(i, -1)}>
                    ▲
                  </button>
                  <button type="button" aria-label="W dół" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                    ▼
                  </button>
                </span>
              </li>
            ))}
          </ol>
          {!value && (
            <button type="button" class="secondary" onClick={() => onChange({ type: 'ordering', items })}>
              Ta kolejność jest dobra
            </button>
          )}
        </div>
      );
    }
    case 'file':
      return (
        <FileUpload
          q={q}
          files={value?.type === 'file' ? value.files : []}
          onChange={(files) => onChange({ type: 'file', files })}
          ctx={upload}
        />
      );
    case 'email':
      return <EmailCompose q={q} value={value} onChange={onChange} onSent={onNext} />;
  }
}
