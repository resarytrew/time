import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowRight, Check, ChevronLeft, Eye, RotateCcw, X } from 'lucide-react';
import type { Story } from '../../types/timeline';
import { getPrimaryImage } from '../../utils/mediaUtils';
import { dateLabel, difference, initialSlots, place, sample, tasks, type BoardTask, type Slot } from './exercises';

type Props = { task: BoardTask; events: Story[]; onExit: () => void; onNext: () => void };
type Drag = { from: number; id: number; x: number; y: number; dragging: boolean };
type Ghost = { x: number; y: number; target: number; story: Story };
const instructions = {
  order: 'Перенесите события на шкалу от самого раннего к самому позднему.',
  mistake: 'Одно событие стоит не на своём месте. Переставьте его.',
  earlier: 'Коснитесь события, которое началось раньше.',
};

function Card({ story, reveal, feedback }: { story: Story; reveal: boolean; feedback?: boolean }) {
  const photo = getPrimaryImage(story.media);
  const [failed, setFailed] = useState(false);
  const text = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const caption = text.current!;
    const card = caption.parentElement!;
    const fit = () => {
      caption.style.fontSize = '';
      const max = parseFloat(getComputedStyle(caption).fontSize);
      if (caption.offsetHeight <= card.clientHeight) return;
      let low = 8,
        high = Math.ceil(max);
      while (high - low > 1) {
        const mid = Math.floor((high + low) / 2);
        caption.style.fontSize = mid + 'px';
        if (caption.offsetHeight <= card.clientHeight) low = mid;
        else high = mid;
      }
      caption.style.fontSize = low + 'px';
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(card);
    return () => observer.disconnect();
  }, [reveal, failed, story]);
  return (
    <span
      data-event={story.id}
      className={
        'lesson-card' + (story.title.length > 60 ? ' long' : '') + (story.title.length > 120 ? ' extra-long' : '')
      }
    >
      {photo && !failed && (
        <img
          src={photo.url}
          referrerPolicy="no-referrer"
          draggable={false}
          alt=""
          onError={() => setFailed(true)}
        />
      )}
      <span ref={text} className="lesson-caption">
        {story.title}
        {reveal && <strong>{dateLabel(story)}</strong>}
      </span>
      {feedback != null && (
        <span className="lesson-mark">{feedback ? <Check aria-label="Верно" /> : <X aria-label="Неверно" />}</span>
      )}
    </span>
  );
}

export function Board({ task, events, onExit, onNext }: Props) {
  const pair = task === 'earlier';
  const [sorted, setSorted] = useState(() => (pair ? sample(events, 2, task) : events));
  const [initial, setInitial] = useState(() => initialSlots(task, sorted));
  const [slots, setSlots] = useState<Slot[]>(initial);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const drag = useRef<Drag | null>(null);
  const previous = useRef(new Map<string, DOMRect>());
  const surface = useRef<HTMLDivElement>(null);
  const n = sorted.length;
  const complete = slots.slice(0, n).every(Boolean);
  const correct = pair
    ? selected !== null && slots[selected] === sorted[0]
    : sorted.every((s, i) => slots[i] === s);
  const cols = n > 5 ? Math.ceil(n / 2) : n;
  const dense = n > 5;

  useLayoutEffect(() => {
    const next = new Map<string, DOMRect>();
    surface.current?.querySelectorAll<HTMLElement>('[data-event]').forEach((el) => {
      const key = el.dataset.event!;
      const old = previous.current.get(key);
      const rect = el.getBoundingClientRect();
      next.set(key, rect);
      if (!old || (old.x === rect.x && old.y === rect.y) || matchMedia('(prefers-reduced-motion: reduce)').matches)
        return;
      el.animate(
        [{ transform: 'translate(' + (old.x - rect.x) + 'px,' + (old.y - rect.y) + 'px)' }, { transform: 'none' }],
        { duration: 210, easing: 'ease-out' },
      );
    });
    previous.current = next;
  }, [slots]);

  function reset(next = initial) {
    setSlots(next);
    setChecked(false);
    setRevealed(false);
    setSelected(null);
    drag.current = null;
    setGhost(null);
  }
  function next() {
    if (!pair || events.length === 2) {
      onNext();
      return;
    }
    const choice = sample(events, 2, task, sorted);
    const fresh = initialSlots(task, choice);
    setSorted(choice);
    setInitial(fresh);
    reset(fresh);
  }
  function move(from: number, to: number) {
    setSlots(place(slots, from, to, task));
    setSelected(null);
    setChecked(false);
  }
  function tap(index: number) {
    if (revealed) return;
    if (pair) {
      setSelected(index);
      setChecked(true);
      setRevealed(true);
      return;
    }
    if (selected === null) {
      if (slots[index]) setSelected(index);
    } else if (selected === index) setSelected(null);
    else move(selected, index);
  }
  function reveal() {
    if (!pair) setSlots([...sorted, ...Array(slots.length - n).fill(null)]);
    setSelected(null);
    setRevealed(true);
    setChecked(true);
  }
  function target(e: PointerEvent) {
    const button = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]');
    return button ? Number(button.dataset.slot) : -1;
  }
  function down(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (revealed || !e.isPrimary || e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, from: i, x: e.clientX, y: e.clientY, dragging: false };
  }
  function track(e: PointerEvent) {
    const d = drag.current;
    if (pair || !d || d.id !== e.pointerId) return;
    const story = slots[d.from];
    if (!story || (!d.dragging && Math.hypot(d.x - e.clientX, d.y - e.clientY) < 8)) return;
    d.dragging = true;
    setGhost({ story, x: e.clientX, y: e.clientY, target: target(e) });
  }
  function cancel(e: PointerEvent) {
    if (drag.current?.id === e.pointerId) {
      drag.current = null;
      setGhost(null);
    }
  }
  function up(e: PointerEvent) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const to = target(e);
    cancel(e);
    if (d.dragging && to >= 0 && to !== d.from) move(d.from, to);
    else if (!d.dragging && to === d.from) tap(to);
  }

  function lane(start: number) {
    const bank = start === n;
    return (
      <div
        className={'lesson-lane ' + (bank ? 'bank' : 'track')}
        style={{ gridTemplateColumns: 'repeat(' + cols + ', minmax(0,1fr))' }}
      >
        {slots.slice(start, start + n).map((story, j) => {
          const i = start + j;
          const feedback = !bank && checked ? story === sorted[pair ? 0 : j] : undefined;
          return (
            <div className="lesson-cell" key={i}>
              {!bank && !pair && (
                <div className="lesson-position">
                  <span>{j + 1}</span>
                </div>
              )}
              <button
                data-slot={i}
                data-selected={(!revealed && selected === i) || ghost?.target === i}
                data-status={feedback === undefined ? '' : feedback ? 'correct' : 'wrong'}
                className={'lesson-slot' + (!story ? ' empty' : '')}
                disabled={revealed}
                aria-label={!story ? (bank ? 'Свободное место ' : 'Позиция ') + (j + 1) : undefined}
                onPointerDown={(e) => down(e, i)}
                onPointerMove={track}
                onPointerUp={up}
                onPointerCancel={cancel}
                onLostPointerCapture={cancel}
                onClick={(e) => {
                  if (e.detail === 0) tap(i);
                }}
                onContextMenu={(e) => e.preventDefault()}
              >
                {story ? (
                  <Card key={story.id} story={story} reveal={revealed} feedback={feedback} />
                ) : (
                  !bank && <span>+</span>
                )}
              </button>
            </div>
          );
        })}
      </div>
    );
  }
  const message =
    pair && revealed && sorted[0] && sorted[1]
      ? (selected === null ? '' : correct ? 'Верно! ' : 'Ошибка. ') +
        'Разница — ' +
        difference(sorted[0].startDate, sorted[1].startDate)
      : revealed
        ? 'Правильная последовательность'
        : checked
          ? correct
            ? 'Всё верно!'
            : 'Исправьте отмеченные позиции.'
          : selected !== null
            ? 'Коснитесь нужного места на шкале.'
            : instructions[task];
  return (
    <div className={'lesson-board ' + task + (dense ? ' dense' : '') + (revealed ? ' revealed' : '')}>
      <header>
        <h1>{tasks[task]}</h1>
        <p role="status">{message}</p>
      </header>
      <div className="lesson-surface" ref={surface}>
        {lane(0)}
        {task === 'order' && !revealed && lane(n)}
      </div>
      {ghost && (
        <div aria-hidden className="lesson-ghost" style={{ left: ghost.x, top: ghost.y }}>
          <Card story={ghost.story} reveal={false} />
        </div>
      )}
      <footer className="lesson-footer">
        <button className="lesson-button" onClick={onExit}>
          <ChevronLeft />
          Выход
        </button>
        <button className="lesson-button" onClick={() => reset()}>
          <RotateCcw />
          Заново
        </button>
        <button className="lesson-button" disabled={revealed} onClick={reveal}>
          <Eye />
          Показать ответ
        </button>
        {!pair && !revealed && !(checked && correct) && (
          <button
            className="lesson-button primary"
            disabled={!complete}
            onClick={() => {
              setChecked(true);
              setSelected(null);
            }}
          >
            <Check />
            Проверить
          </button>
        )}
        <button
          className={'lesson-button' + (pair || revealed || (checked && correct) ? ' primary' : '')}
          onClick={next}
        >
          {pair ? 'Следующая пара' : 'Следующее задание'}
          <ArrowRight />
        </button>
      </footer>
    </div>
  );
}
