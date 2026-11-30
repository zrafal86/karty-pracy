// Przeciąganie wskaźnikiem (mysz, palec, rysik) – wspólne dla łączenia kreskami i kafelków.
// Krótkie stuknięcie bez ruchu to zwykły „click”, więc wszystko działa też samymi kliknięciami.

import { useRef, useState } from 'preact/hooks';

export interface DragState<T> {
  from: T;
  /** Pozycja wskaźnika (clientX/clientY). */
  x: number;
  y: number;
}

const THRESHOLD_PX = 6;

export function useDrag<T>(onDrop: (from: T, target: Element | null) => void) {
  const [drag, setDrag] = useState<DragState<T> | null>(null);
  const start = useRef<{ from: T; x: number; y: number; id: number; moved: boolean } | null>(null);
  /** Po przeciągnięciu przeglądarka może wysłać jeszcze „click” – ignorujemy go. */
  const justDragged = useRef(false);

  const bind = (from: T) => ({
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      start.current = { from, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
      try {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      } catch {
        /* np. środowisko testowe */
      }
    },
    onPointerMove: (e: PointerEvent) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < THRESHOLD_PX) return;
      s.moved = true;
      e.preventDefault();
      setDrag({ from: s.from, x: e.clientX, y: e.clientY });
    },
    onPointerUp: (e: PointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s || !s.moved) return;
      setDrag(null);
      justDragged.current = true;
      setTimeout(() => (justDragged.current = false), 0);
      onDrop(s.from, document.elementFromPoint(e.clientX, e.clientY));
    },
    onPointerCancel: () => {
      start.current = null;
      setDrag(null);
    },
  });

  /** Owija obsługę kliknięcia tak, żeby nie odpalała się zaraz po przeciągnięciu. */
  const click = (fn: () => void) => () => {
    if (!justDragged.current) fn();
  };

  return { drag, bind, click };
}
