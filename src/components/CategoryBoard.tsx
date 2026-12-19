import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Folder, Copy, Ellipsis, TextCursorInput, Plus, Pencil, Scan } from 'lucide-react';
import type { Story, TimelineData } from '../types/timeline';
import {
  RUSSIAN_MONTHS_SHORT,
  formatDateRange,
  formatTimelineDate,
  formatDecimalYearIndicator,
} from '../utils/dateUtils';
import { useBoardDrag } from '../features/timeline-explorer/useBoardDrag';
import { storyDrop, type BoardDrag } from '../features/timeline-explorer/boardDrop';
import { ProcessTracks, type ProcessTrackProps } from '../features/timeline-explorer/ProcessTracks';
import { boardGeometry, layoutLane } from '../features/timeline-explorer/boardGeometry';
import { dateToDecimalYear } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { timeAt, type TimeViewport } from '../domain/time/TimeViewport';

import { cursorDate } from '../utils/boardLayout';

interface Props {
  timeline: TimelineData;
  processTracks: ProcessTrackProps;
  stories: Story[];
  viewport: TimeViewport;
  width: number;
  hidden: string[];
  selected: string | null;
  onOpen: (story: Story) => void;
  onEdit?: (story: Story) => void;
  onMove?: (story: Story) => void;
  onMoveProcess?: (id: string, categoryId: string) => void;
  onDuplicate?: (story: Story) => void;
  onWheelMenu?: (story: Story, x: number, y: number) => void;
  contextId?: string;
  renaming: string | null;
  onRename: (id: string | null) => void;
  onCreate?: (year: number, categoryId: string, span?: number) => void;
  onFocusPeriod: (from: number, to: number) => void;
}

const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

export function CategoryBoard({
  timeline,
  processTracks,
  stories,
  viewport,
  width,
  hidden,
  selected,
  onOpen,
  onEdit,
  onCreate,
  onMove,
  onMoveProcess,
  onFocusPeriod,
  onWheelMenu,
  onDuplicate,
  contextId,
  renaming,
  onRename,
}: Props) {
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const [hover, setHover] = useState<number | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const touchOrigin = useRef({ x: 0, y: 0 });
  const cancelHold = () => window.clearTimeout(timer.current);
  useEffect(() => cancelHold, []);
  const [hoverLane, setHoverLane] = useState<string | undefined>();
  const start = viewport.start,
    span = viewport.end - start;
  const metrics = boardGeometry(timeline, viewport, width);
  const {
    compact,
    labelWidth,
    pad,
    inset,
    track,
    spacious,
    x,
    rangeStart,
    rangeEnd,
    columns,
    singleYear,
    bands,
    periodHeight,
  } = metrics;
  const categoryIds = new Set(timeline.categories.map((c) => c.id));
  const lanes = timeline.categories.filter((c) => !hidden.includes(c.id));
  if (
    processTracks.processes.some((p) => !p.categoryId) ||
    stories.some((s) => !categoryIds.has(s.categoryId)) ||
    !timeline.categories.length
  ) {
    lanes.push({ id: '', title: 'Без категории', color: '#9fb2c9' });
  }
  function resolveStory(drag: BoardDrag) {
    if (drag.item.kind !== 'story') return;
    const target = processTracks.processes.find((p) => p.id === drag.processId);
    if (drag.processId && !target) return;
    const result = storyDrop(drag.item.story, drag.categoryId, target, drag.dx / viewport.scale, span);
    return { ...result, target, x: drag.x, y: drag.y };
  }

  function drop(drag: BoardDrag) {
    const { item, categoryId } = drag;
    if (categoryId === undefined) return;
    let selector: string;
    if (item.kind === 'process') {
      if (!onMoveProcess || categoryId === item.process.categoryId) return;
      onMoveProcess(item.process.id, categoryId);
      selector = '[data-process-id="' + CSS.escape(item.process.id) + '"] .proc-title';
    } else {
      const result = resolveStory(drag);
      if (!onMove || !result || result.action === 'outside' || result.action === 'same' || result.action === 'cancel')
        return;
      const { story, target } = result;
      if (
        result.action === 'move' &&
        story.sortKey === item.story.sortKey &&
        story.categoryId === item.story.categoryId
      )
        return;
      onMove(story);
      if (target) {
        processTracks.setCollapsed(processTracks.collapsed.filter((id) => id !== target.id));
        processTracks.setRequestedDetail(target.id);
      } else if (story.groupName && categoryId === item.story.categoryId) {
        setClosedGroups((ids) => ids.filter((id) => id !== JSON.stringify([categoryId, story.groupName])));
      }
      selector = '[data-story-card][data-id="' + CSS.escape(story.id) + '"]';
    }
    setCollapsed((ids) => ids.filter((id) => id !== categoryId));
    requestAnimationFrame(() => {
      const placed = board.current?.querySelector(selector);
      placed?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (item.kind === 'story' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const card = placed?.querySelector('.proc-card') ?? placed;
        card?.animate(
          [
            { outline: '2px solid #e1ccff', outlineOffset: '2px' },
            { outline: '2px solid transparent', outlineOffset: '6px' },
          ],
          { duration: 600, easing: 'ease-out' },
        );
      }
    });
  }

  const drag = useBoardDrag(onMove || onMoveProcess ? drop : undefined);
  const preview = drag.preview;
  const moving = preview?.item.kind === 'process' ? { ...preview, process: preview.item.process } : null;
  const ghost = preview && resolveStory(preview);
  const destination = lanes.find(
    (l) => l.id === preview?.categoryId && l.id !== moving?.process.categoryId && !ghost?.target,
  );
  const laneDrop = ghost && (ghost.action === 'move' || ghost.action === 'detach');
  const dropLabel = ghost && {
    cancel: 'Отпустите для отмены',
    same: 'Уже в этом процессе',
    outside: 'Даты за пределами процесса',
    attach: 'В процесс · ' + ghost.target?.title,
    detach: 'Из процесса → ' + destination?.title,
    move: destination?.title,
  }[ghost.action];
  useEffect(() => {
    if (!selected) return;
    const card = board.current?.querySelector<HTMLElement>('[data-selected="true"]');
    card?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected, start, width]);

  const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((k) => k !== id) : [...ids, id]);
  const pointerPosition = (e: React.PointerEvent) =>
    e.clientX - (board.current?.getBoundingClientRect().left || 0) - labelWidth - pad;

  const placeToolbar = (e: React.SyntheticEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.dataset.below = String(
      el.getBoundingClientRect().top - el.closest('.board-scroll')!.getBoundingClientRect().top < 48,
    );
  };

  return (
    <div
      className="category-board"
      data-spacious={spacious}
      data-category-board
      data-moving-process={!!moving}
      data-moving-story={!!ghost}
      ref={board}
      style={
        {
          '--labels': labelWidth + 'px',
          '--pad': pad + 'px',
          '--inset': inset + 'px',
          '--track': track + 'px',
        } as React.CSSProperties
      }
      onPointerLeave={() => setHover(null)}
      onPointerMove={(e) => {
        const pos = pointerPosition(e);
        const target = e.target as Element;
        if (target.closest('.insert-here')) {
          if (!e.buttons) setHover(clamp(pos, 0, track));
          return;
        }
        setHoverLane(target.closest<HTMLElement>('[data-lane]')?.dataset.lane);
        setHover(
          !contextId &&
            !renaming &&
            e.pointerType === 'mouse' &&
            !e.buttons &&
            pos >= 0 &&
            pos <= track &&
            !(e.target as Element).closest('button,[data-story-card],.process-track')
            ? pos
            : null,
        );
      }}
    >
      <div className="board-head">
        {!compact && (
          <div className="board-summary">
            {singleYear ? (
              formatDecimalYearIndicator(viewport.center, 100)
            ) : (
              <>
                {formatDecimalYearIndicator(rangeStart, Math.max(span, 26))} –{' '}
                {formatDecimalYearIndicator(rangeEnd, Math.max(span, 26))}
              </>
            )}
          </div>
        )}
        <div className="axis">
          {bands.length > 0 && (
            <div className="periods" style={{ height: periodHeight }}>
              {bands.map((p) => (
                <button
                  key={p.id}
                  style={{ left: p.left, top: p.row * 29, width: Math.max(3, p.right - p.left - 4), color: p.color }}
                  onClick={() => onFocusPeriod(p.from, p.to)}
                  title={p.title + ' · ' + formatDateRange(p.startDate, p.endDate, 'yyyy') + ' — приблизить'}
                  aria-label={p.title}
                >
                  <span>{p.title}</span>
                </button>
              ))}
            </div>
          )}
          <div className="ruler">
            {columns.map((col) => (
              <div key={col.key} style={{ left: col.leftPct + '%', width: col.widthPct + '%' }}>
                {col.leftPct >= 0 && col.leftPct <= 100 && (
                  <span>{singleYear && col.isMajor ? RUSSIAN_MONTHS_SHORT[0] : col.label}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      {hover !== null && (!onCreate || hoverLane === undefined) && (
        <div className="date-guide" style={{ left: labelWidth + pad + hover }}>
          <span
            style={{ transform: hover > track - 60 ? 'translateX(-85%)' : hover < 60 ? 'translateX(-15%)' : undefined }}
          >
            {formatTimelineDate(cursorDate(timeAt(viewport, hover), span))}
          </span>
        </div>
      )}
      <div className="board-scroll lenta-scroll" ref={drag.scroll} onScroll={drag.onScroll}>
        {!lanes.length && <p className="category-empty">Включите хотя бы одну категорию в фильтрах.</p>}
        {lanes.map((category) => {
          const laneProcesses = processTracks.processes.filter((p) => p.categoryId === category.id);
          const hasProcess = laneProcesses.some(
            (p) => dateToDecimalYear(p.startDate) < viewport.end && processEnd(p.endDate) > start,
          );
          const folded = collapsed.includes(category.id);
          const { members, groups, rows, cards } = layoutLane(
            viewport,
            metrics,
            stories,
            category.id,
            categoryIds,
            closedGroups,
            timeline.settings.dateFormat,
          );
          const laneIds = new Set(laneProcesses.map((p) => p.id));
          const count =
            members.length + processTracks.stories.filter((s) => s.processId && laneIds.has(s.processId)).length;
          return (
            <section
              key={category.id}
              className="category-lane"
              data-lane={category.id}
              data-folded={folded}
              data-target={destination?.id === category.id}
              style={{ '--lane': category.color } as React.CSSProperties}
            >
              <h2>
                <button
                  className="lane-toggle"
                  aria-expanded={!folded}
                  title={category.description || category.title}
                  onClick={() => setCollapsed(toggle(collapsed, category.id))}
                >
                  <i />
                  <span>
                    {category.title}
                    <small>
                      {count}{' '}
                      {count % 10 === 1 && count % 100 !== 11
                        ? 'событие'
                        : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100)
                          ? 'события'
                          : 'событий'}
                    </small>
                  </span>
                  <ChevronDown size={14} />
                </button>
              </h2>
              {!folded && (
                <div
                  className="lane-body"
                  onDoubleClick={(e) => {
                    if (!onCreate || (e.target as Element).closest('button,[data-story-card],.process-track')) return;
                    const pos = clamp(e.clientX - e.currentTarget.getBoundingClientRect().left, 0, track);
                    onCreate(timeAt(viewport, pos), category.id, span);
                  }}
                >
                  {laneDrop && ghost.story.categoryId === category.id && (
                    <i className="drop-guide" style={{ left: clamp(x(ghost.story.sortKey), 0, track) }} />
                  )}
                  {columns.map(
                    (col) =>
                      col.leftPct >= 0 &&
                      col.leftPct <= 100 && (
                        <i key={col.key} className="lane-grid" style={{ left: col.leftPct + '%' }} />
                      ),
                  )}
                  <ProcessTracks
                    {...processTracks}
                    processes={laneProcesses}
                    dragHandle={onMoveProcess ? drag.handle : undefined}
                    storyHandle={onMove ? drag.handle : undefined}
                    movingStoryId={ghost?.story.id}
                    targetId={ghost?.target?.id}
                    dropAction={ghost?.action}
                    draggingId={moving?.process.id}
                  />
                  {!!groups.length && (
                    <div className="lane-groups">
                      {groups.map(({ id, group, from, to }) => {
                        const first = group[0];
                        if (!first) return null;
                        return (
                          <div key={id}>
                            <button
                              title="Свернуть или раскрыть группу"
                              aria-expanded={!closedGroups.includes(id)}
                              onClick={() => setClosedGroups(toggle(closedGroups, id))}
                            >
                              <Folder size={14} />
                              {first.groupName} · {group.length}
                              <ChevronDown size={13} />
                            </button>
                            <button
                              aria-label={'Показать даты группы: ' + first.groupName}
                              title="Приблизить группу"
                              onClick={() => {
                                setClosedGroups(closedGroups.filter((k) => k !== id));
                                onFocusPeriod(from, to);
                              }}
                            >
                              <Scan size={13} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {Array.from({ length: !members.length && hasProcess ? 0 : rows }, (_, row) => (
                    <div key={row} className="lane-row" data-empty={!cards.length}>
                      <div className="lane-line" />
                      {!row && hover !== null && hoverLane === category.id && onCreate && !ghost && (
                        <button
                          type="button"
                          className="insert-here"
                          style={{ left: hover }}
                          data-flip={hover > track - 142}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => onCreate(timeAt(viewport, hover), category.id, span)}
                          aria-label="Добавить событие на выбранную дату"
                        >
                          <Plus size={17} />
                          <span>{formatTimelineDate(cursorDate(timeAt(viewport, hover), span))}</span>
                        </button>
                      )}
                      {cards
                        .filter((card) => card.row === row)
                        .map(({ story, anchor, left, image, date, label, pin, width }) => {
                          return (
                            <React.Fragment key={story.id}>
                              <svg className="stem" width={track} height="21" aria-hidden="true">
                                <path d={`M${pin} 0 C${pin} 12 ${anchor} 9 ${anchor} 21`} />
                              </svg>
                              <i className="date-pin" style={{ left: anchor }} />
                              <article
                                className="category-card"
                                data-story-card="true"
                                data-id={story.id}
                                data-selected={selected === story.id || contextId === story.id || renaming === story.id}
                                onFocusCapture={placeToolbar}
                                onMouseEnter={placeToolbar}
                                onContextMenu={(e) => {
                                  if (!onWheelMenu || renaming) return;
                                  e.preventDefault();
                                  cancelHold();
                                  const bounds = e.currentTarget.getBoundingClientRect();
                                  onWheelMenu(
                                    story,
                                    e.clientX || bounds.left + bounds.width / 2,
                                    e.clientY || bounds.top + bounds.height / 2,
                                  );
                                }}
                                style={{ left, width }}
                                data-dragging={ghost?.story.id === story.id}
                              >
                                {renaming === story.id ? (
                                  <textarea
                                    autoFocus
                                    maxLength={200}
                                    aria-label="Заголовок события"
                                    defaultValue={story.title}
                                    onFocus={(e) => e.currentTarget.select()}
                                    onBlur={(e) => {
                                      const title = e.currentTarget.value.trim();
                                      if (title && title !== story.title) onMove?.({ ...story, title });
                                      onRename(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.nativeEvent.isComposing) return;
                                      if (e.key === 'Enter' || e.key === 'Escape') {
                                        e.preventDefault();
                                        if (e.key === 'Escape') e.currentTarget.value = story.title;
                                        e.currentTarget.blur();
                                      }
                                    }}
                                  />
                                ) : (
                                  <button
                                    className="card-open"
                                    title={date + ' · ' + story.title}
                                    aria-label={story.title + ', ' + date}
                                    {...(onMove && drag.handle?.({ kind: 'story', story }))}
                                    onPointerDownCapture={(e) => {
                                      held.current = false;
                                      if (!onMove || e.button || e.pointerType !== 'touch') return;
                                      cancelHold();
                                      const { clientX, clientY } = e;
                                      touchOrigin.current = { x: clientX, y: clientY };
                                      timer.current = window.setTimeout(() => {
                                        held.current = true;
                                        onWheelMenu?.(story, clientX, clientY);
                                      }, 480);
                                    }}
                                    onPointerMoveCapture={(e) => {
                                      if (
                                        e.pointerType === 'touch' &&
                                        Math.hypot(
                                          e.clientX - touchOrigin.current.x,
                                          e.clientY - touchOrigin.current.y,
                                        ) > 8
                                      )
                                        cancelHold();
                                    }}
                                    onPointerUpCapture={cancelHold}
                                    onPointerCancelCapture={cancelHold}
                                    onClick={(e) => {
                                      if (!held.current || !e.detail) onOpen(story);
                                    }}
                                  >
                                    {image && !broken[image.url] && (
                                      <img
                                        draggable={false}
                                        src={image.url}
                                        alt=""
                                        loading="lazy"
                                        onError={() => setBroken((prev) => ({ ...prev, [image.url]: true }))}
                                      />
                                    )}
                                    <span>
                                      <small>{label}</small>
                                      <strong>{story.title || 'Без названия'}</strong>
                                    </span>
                                  </button>
                                )}
                                {onEdit && !renaming && !ghost && !contextId && (
                                  <div className="card-tools" role="group" aria-label="Команды события">
                                    <button
                                      title="Редактировать"
                                      aria-label={'Редактировать: ' + story.title}
                                      onClick={() => onEdit(story)}
                                    >
                                      <Pencil />
                                    </button>
                                    <button
                                      title="Переименовать"
                                      aria-label="Переименовать"
                                      onClick={() => onRename(story.id)}
                                    >
                                      <TextCursorInput />
                                    </button>
                                    <button
                                      title="Дублировать"
                                      aria-label="Дублировать"
                                      onClick={() => onDuplicate?.(story)}
                                    >
                                      <Copy />
                                    </button>
                                    <button
                                      title="Круговое меню события"
                                      aria-label="Круговое меню события"
                                      onClick={(e) => {
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        onWheelMenu?.(story, rect.left + rect.width / 2, rect.top + rect.height / 2);
                                      }}
                                    >
                                      <Ellipsis />
                                    </button>
                                  </div>
                                )}
                              </article>
                            </React.Fragment>
                          );
                        })}
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {moving && (
        <div
          className="drag-label process-drag-label"
          style={{
            left: clamp(moving.x + 14, 8, width - 260),
            top: Math.max(8, moving.y - 78),
            borderLeftColor: destination?.color ?? 'var(--proc)',
          }}
        >
          <strong>{moving.process.title}</strong>
          <span>
            {destination
              ? '→ ' + destination.title
              : moving.categoryId === moving.process.categoryId
                ? 'Выберите дорожку'
                : 'Отпустите для отмены'}
          </span>
          <small>Событий · {timeline.stories.filter((s) => s.processId === moving.process.id).length}</small>
        </div>
      )}
      {ghost && (
        <div
          className="drag-label story-drag-label"
          data-action={ghost.action}
          style={{
            left: clamp(ghost.x + 14, 8, window.innerWidth - 352),
            top: Math.max(8, ghost.y - 98),
            borderLeftColor: ghost.target ? undefined : destination?.color,
          }}
        >
          <strong>{ghost.story.title}</strong>
          <span>{dropLabel}</span>
          {ghost.action !== 'cancel' && (
            <time>
              {formatDateRange(ghost.story.startDate, ghost.story.endDate)}
              {ghost.action === 'outside' &&
                ghost.target &&
                ' · ' + formatDateRange(ghost.target.startDate, ghost.target.endDate)}
            </time>
          )}
        </div>
      )}
    </div>
  );
}
