import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { HistoricalProcess } from '../../types/timeline';

interface DragPoint {
  process: HistoricalProcess;
  x: number;
  y: number;
}
interface Gesture {
  x: number;
  y: number;
  pointerId: number;
  moved: boolean;
}

export function useProcessDrag(onDrop?: (id: string, categoryId: string) => void) {
  const scroll = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [preview, setPreview] = useState<(DragPoint & { categoryId?: string }) | null>(null);

  function laneAt(x: number, y: number) {
    const lane = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-lane]');
    return lane && scroll.current?.contains(lane) ? lane.dataset.lane : undefined;
  }

  function cancel() {
    gesture.current = null;
    setPreview(null);
  }

  const enabled = !!onDrop;
  useEffect(() => {
    if (!enabled) {
      cancel();
      return;
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gesture.current) {
        e.preventDefault();
        e.stopPropagation();
        suppressClick.current = true;
        cancel();
      }
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', cancel);
    };
  }, [enabled]);

  // Both wheel scrolling and edge scrolling can change the lane under a stationary pointer.
  function onScroll() {
    if (!preview) return;
    const categoryId = laneAt(preview.x, preview.y);
    if (categoryId !== preview.categoryId) setPreview((prev) => (prev === preview ? { ...prev, categoryId } : prev));
  }

  useEffect(() => {
    const el = scroll.current;
    if (!preview || !el) return;
    const { x, y } = preview;
    const rect = el.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return;
    const speed = Math.max(0, y - rect.bottom + 44) - Math.max(0, rect.top + 44 - y);
    if (!speed) return;
    let frame: number;
    const tick = () => {
      const before = el.scrollTop;
      el.scrollTop += Math.sign(speed) * Math.ceil(Math.abs(speed) / 4);
      if (before === el.scrollTop) return;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [preview]);

  function handle(process: HistoricalProcess) {
    return {
      onPointerDown(e: PointerEvent<HTMLButtonElement>) {
        if (!e.isPrimary || e.button !== 0 || e.pointerType === 'touch') return;
        suppressClick.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
        gesture.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      },
      onPointerMove(e: PointerEvent<HTMLButtonElement>) {
        const drag = gesture.current;
        if (!drag || drag.pointerId !== e.pointerId || !e.buttons) return;
        const { clientX: x, clientY: y } = e;
        if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 6) return;
        drag.moved = true;
        suppressClick.current = true;
        setPreview({ process, x, y, categoryId: laneAt(x, y) });
      },
      onPointerUp(e: PointerEvent<HTMLButtonElement>) {
        const drag = gesture.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        cancel();
        if (!drag.moved) return;
        const target = laneAt(e.clientX, e.clientY);
        if (target !== undefined && target !== process.categoryId) onDrop?.(process.id, target);
      },
      onLostPointerCapture: cancel,
      onPointerCancel: cancel,
      onClickCapture(e: React.MouseEvent<HTMLButtonElement>) {
        if (e.detail && suppressClick.current) e.stopPropagation();
        suppressClick.current = false;
      },
    };
  }

  return { scroll, onScroll, preview, handle: enabled ? handle : undefined };
}
