// Dopasowywanie kreskami: stuknij element z jednej kolumny, potem z drugiej (albo przeciągnij kropkę).

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PublicQuestion } from '@shared/model';
import { useDrag } from './drag';

type MatchingQ = Extract<PublicQuestion, { type: 'matching' }>;
type Side = 'L' | 'R';
interface End {
  side: Side;
  i: number;
}
interface Pt {
  x: number;
  y: number;
}

const COLORS = 6;

interface Props {
  q: MatchingQ;
  values: string[];
  onChange: (values: string[]) => void;
}

export function MatchingLines({ q, values, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<End | null>(null);
  const [points, setPoints] = useState<{ L: Pt[]; R: Pt[]; key: string }>({ L: [], R: [], key: '' });

  /** Indeks elementu z prawej połączonego z i-tym z lewej (albo -1). */
  const rightOf = (li: number) => q.right.indexOf(values[li] ?? '');
  const leftsOf = (ri: number) => q.left.map((_, li) => li).filter((li) => rightOf(li) === ri);

  const connect = (li: number, ri: number) => {
    const r = q.right[ri];
    const next = q.left.map((_, j) => values[j] ?? '');
    if (next[li] === r) {
      next[li] = ''; // ponowne połączenie tej samej pary = rozłączenie
    } else {
      if (!q.reuse) next.forEach((v, j) => v === r && (next[j] = ''));
      next[li] = r;
    }
    onChange(next);
  };

  const link = (a: End, b: End) => {
    if (a.side === b.side) return false;
    const l = a.side === 'L' ? a : b;
    const r = a.side === 'R' ? a : b;
    connect(l.i, r.i);
    return true;
  };

  const pick = (end: End) => {
    if (selected && link(selected, end)) setSelected(null);
    else setSelected(selected && selected.side === end.side && selected.i === end.i ? null : end);
  };

  const { drag, bind, click } = useDrag<End>((from, target) => {
    const el = target?.closest('[data-side]');
    if (!el || !box.current?.contains(el)) return;
    link(from, { side: el.getAttribute('data-side') as Side, i: Number(el.getAttribute('data-i')) });
    setSelected(null);
  });

  // Pozycje kropek – po każdym renderze i przy zmianie rozmiaru.
  const measure = () => {
    const root = box.current;
    if (!root) return;
    const base = root.getBoundingClientRect();
    const read = (side: Side) =>
      [...root.querySelectorAll<HTMLElement>(`[data-side="${side}"] .dot`)].map((d) => {
        const r = d.getBoundingClientRect();
        return { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top };
      });
    const L = read('L');
    const R = read('R');
    const key = JSON.stringify([L, R]);
    setPoints((p) => (p.key === key ? p : { L, R, key }));
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (box.current) ro?.observe(box.current);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, []);

  const color = (li: number) => `mc${li % COLORS}`;
  const lines = q.left.map((_, li) => [li, rightOf(li)] as const).filter(([, ri]) => ri >= 0);
  const boxRect = drag && box.current ? box.current.getBoundingClientRect() : null;
  const dragFrom = drag ? points[drag.from.side][drag.from.i] : undefined;
  const anyLinked = lines.length > 0;

  const item = (side: Side, i: number, text: string) => {
    const linked = side === 'L' ? rightOf(i) >= 0 : leftsOf(i).length > 0;
    const colorOf = side === 'L' ? color(i) : linked ? color(leftsOf(i)[0]) : '';
    const partner =
      side === 'L' ? (linked ? q.right[rightOf(i)] : '') : leftsOf(i).map((li) => q.left[li]).join(', ');
    const isSel = selected?.side === side && selected.i === i;
    return (
      <button
        type="button"
        key={i}
        class={`ml-item ${isSel ? 'selected' : ''} ${linked ? `linked ${colorOf}` : ''}`}
        data-side={side}
        data-i={i}
        aria-pressed={isSel}
        aria-label={partner ? `${text} – połączone z: ${partner}` : text}
        onClick={click(() => pick({ side, i }))}
        {...bind({ side, i })}
      >
        {side === 'R' && <span class="dot" aria-hidden="true" />}
        <span class="txt">{text}</span>
        {side === 'L' && <span class="dot" aria-hidden="true" />}
      </button>
    );
  };

  return (
    <div class="matching-lines">
      <p class="hint">
        Stuknij element po lewej, a potem pasujący po prawej – albo przeciągnij kreskę od kropki. Stuknięcie tej samej pary
        jeszcze raz usuwa połączenie.
        {q.reuse && ' Do jednego elementu po prawej możesz poprowadzić kilka kresek.'}
      </p>
      <div class="ml-box" ref={box}>
        <svg class="ml-svg" aria-hidden="true">
          {lines.map(([li, ri]) => {
            const a = points.L[li];
            const b = points.R[ri];
            return a && b ? <line key={li} class={color(li)} x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> : null;
          })}
          {drag && dragFrom && boxRect && (
            <line class="temp" x1={dragFrom.x} y1={dragFrom.y} x2={drag.x - boxRect.left} y2={drag.y - boxRect.top} />
          )}
        </svg>
        <div class="ml-col">{q.left.map((l, i) => item('L', i, l))}</div>
        <div class="ml-col">{q.right.map((r, i) => item('R', i, r))}</div>
      </div>
      {anyLinked && (
        <button type="button" class="link small" onClick={() => onChange(q.left.map(() => ''))}>
          Usuń wszystkie połączenia
        </button>
      )}
    </div>
  );
}
