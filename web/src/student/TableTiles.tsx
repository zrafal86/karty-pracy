// Tabela z kafelkami: uczeń wstawia kafelki do pustych komórek (stuknięciami albo przeciągając).

import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import type { PublicQuestion } from '@shared/model';
import { useDrag } from './drag';

type TableQ = Extract<PublicQuestion, { type: 'table' }>;

/** Kafelek z puli (indeks w `q.tiles`) albo kafelek już wstawiony w puste pole `k`. */
type Source = { kind: 'tile'; i: number } | { kind: 'slot'; k: number };

interface Props {
  q: TableQ;
  values: string[];
  onChange: (values: string[]) => void;
}

export function TableTiles({ q, values, onChange }: Props) {
  const blanks = q.rows.flat().filter((c) => c === null).length;
  const vals = Array.from({ length: blanks }, (_, k) => values[k] ?? '');
  const [selected, setSelected] = useState<Source | null>(null);

  // Pula = wszystkie kafelki minus te już wstawione (z powtórzeniami).
  const used = new Map<string, number>();
  for (const v of vals) if (v) used.set(v, (used.get(v) ?? 0) + 1);
  const inBank = q.tiles.map((t) => {
    const n = used.get(t) ?? 0;
    if (n > 0) {
      used.set(t, n - 1);
      return false;
    }
    return true;
  });

  const textOf = (s: Source) => (s.kind === 'tile' ? q.tiles[s.i] : vals[s.k]);

  /** Wstawia źródło do pola k (zawartość pola k wraca do puli albo zamienia się miejscami). */
  const place = (from: Source, k: number) => {
    const next = vals.slice();
    if (from.kind === 'slot') {
      if (from.k === k) return;
      [next[k], next[from.k]] = [next[from.k], next[k]];
    } else {
      next[k] = q.tiles[from.i];
    }
    onChange(next);
  };

  const clear = (k: number) => {
    const next = vals.slice();
    next[k] = '';
    onChange(next);
  };

  const pickSlot = (k: number) => {
    if (selected && !(selected.kind === 'slot' && selected.k === k)) {
      place(selected, k);
      setSelected(null);
    } else if (selected) {
      setSelected(null);
    } else {
      setSelected({ kind: 'slot', k });
    }
  };

  const pickTile = (i: number) => {
    if (selected?.kind === 'slot') {
      place({ kind: 'tile', i }, selected.k);
      setSelected(null);
    } else {
      setSelected(selected?.kind === 'tile' && selected.i === i ? null : { kind: 'tile', i });
    }
  };

  const { drag, bind, click } = useDrag<Source>((from, target) => {
    setSelected(null);
    const slot = target?.closest('[data-slot]');
    if (slot) return place(from, Number(slot.getAttribute('data-slot')));
    if (from.kind === 'slot' && target?.closest('.tt-bank')) clear(from.k);
  });

  const isSel = (s: Source) => !!selected && JSON.stringify(s) === JSON.stringify(selected);

  let k = 0;
  return (
    <div class="table-tiles">
      <p class="hint">
        Stuknij kafelek, a potem puste pole (albo przeciągnij kafelek). Stuknij wypełnione pole, żeby je przenieść; „×” odkłada
        kafelek z powrotem.
      </p>
      <div class="tt-scroll">
        <table class="tt">
          {q.head && (
            <thead>
              <tr>
                {q.head.map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {q.rows.map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => {
                  if (cell !== null) return <td key={ci}>{cell}</td>;
                  const slot = k++;
                  const v = vals[slot];
                  const src: Source = { kind: 'slot', k: slot };
                  return (
                    <td key={ci} class="tt-cell">
                      <span class="tt-slotwrap">
                        <button
                          type="button"
                          class={`tt-slot ${v ? 'filled' : ''} ${isSel(src) ? 'selected' : ''}`}
                          data-slot={slot}
                          aria-label={`Pole ${slot + 1}${v ? `: ${v}` : ' (puste)'}`}
                          aria-pressed={isSel(src)}
                          onClick={click(() => pickSlot(slot))}
                          {...(v ? bind(src) : {})}
                        >
                          {v || ' '}
                        </button>
                        {v && (
                          <button type="button" class="tt-clear" aria-label={`Wyczyść pole ${slot + 1}`} onClick={() => clear(slot)}>
                            ×
                          </button>
                        )}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div class="tt-bank" aria-label="Kafelki">
        {q.tiles.map((t, i) =>
          inBank[i] ? (
            <button
              type="button"
              key={i}
              class={`tile ${isSel({ kind: 'tile', i }) ? 'selected' : ''}`}
              aria-pressed={isSel({ kind: 'tile', i })}
              onClick={click(() => pickTile(i))}
              {...bind({ kind: 'tile', i })}
            >
              {t}
            </button>
          ) : (
            <Fragment key={i} />
          ),
        )}
        {inBank.every((b) => !b) && <span class="hint">Wszystkie kafelki są w tabeli.</span>}
      </div>
      {drag && (
        <div class="tile ghost" style={{ left: `${drag.x}px`, top: `${drag.y}px` }} aria-hidden="true">
          {textOf(drag.from)}
        </div>
      )}
    </div>
  );
}
