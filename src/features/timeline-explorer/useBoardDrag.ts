import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { BoardDrag, BoardItem } from './boardDrop';

interface Gesture {
  x: number;
  y: number;
  pointerId: number;
  moved: boolean;
}

export function useBoardDrag(onDrop?: (drop: BoardDrag) => void) {
  const scroll = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [preview, setPreview] = useState<BoardDrag | null>(null);

  function targetAt(x: number, y: number) {
    const hit = document.elementFromPoint(x, y);
    const lane = hit?.closest<HTMLElement>('[data-lane]');
    const inside = lane && scroll.current?.contains(lane);
    return {
      categoryId: inside ? lane.dataset.lane : undefined,
      processId: inside ? hit?.closest<HTMLElement>('[data-process-id]')?.dataset.processId : undefined,
    };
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
    const target = targetAt(preview.x, preview.y);
    if (target.categoryId !== preview.categoryId || target.processId !== preview.processId)
      setPreview((prev) => (prev === preview ? { ...prev, ...target } : prev));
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

  function handle(item: BoardItem) {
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
        setPreview({ item, x, y, dx: x - drag.x, ...targetAt(x, y) });
      },
      onPointerUp(e: PointerEvent<HTMLButtonElement>) {
        const drag = gesture.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        cancel();
        if (!drag.moved) return;
        const { clientX: x, clientY: y } = e;
        onDrop?.({ item, x, y, dx: x - drag.x, ...targetAt(x, y) });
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
