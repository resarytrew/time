import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Folder, Copy, Ellipsis, TextCursorInput, Plus, Pencil, Scan } from 'lucide-react';
import type { Story, TimelineData } from '../types/timeline';
import {
  RUSSIAN_MONTHS_SHORT,
  formatDateRange,
  formatTimelineDate,
  formatDecimalYearIndicator,
} from '../utils/dateUtils';
import { useProcessDrag } from '../features/timeline-explorer/useProcessDrag';
import { ProcessTracks, type ProcessTrackProps } from '../features/timeline-explorer/ProcessTracks';
import { boardGeometry, layoutLane } from '../features/timeline-explorer/boardGeometry';
import { dateToDecimalYear } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { timeAt, type TimeViewport } from '../domain/time/TimeViewport';

import { cursorDate, shiftStory } from '../utils/boardLayout';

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
  const processDrag = useProcessDrag(
    onMoveProcess &&
      ((id, categoryId) => {
        onMoveProcess(id, categoryId);
        setCollapsed((ids) => ids.filter((lane) => lane !== categoryId));
        requestAnimationFrame(() => {
          board.current
            ?.querySelector('[data-process-id="' + CSS.escape(id) + '"] .proc-title')
            ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });
      }),
  );
  const moving = processDrag.preview;
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const [hover, setHover] = useState<number | null>(null);
  const [ghost, setGhost] = useState<{ story: Story; x: number; y: number; overLane: boolean } | null>(null);
  const drag = useRef<{ story: Story; x: number; y: number; moved: boolean } | null>(null);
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
  const destination = moving && lanes.find((l) => l.id === moving.categoryId && l.id !== moving.process.categoryId);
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
      <div className="board-scroll lenta-scroll" ref={processDrag.scroll} onScroll={processDrag.onScroll}>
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
              data-target={
                moving ? destination?.id === category.id : ghost?.overLane && ghost.story.categoryId === category.id
              }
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
                  {ghost?.overLane && ghost.story.categoryId === category.id && (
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
                    dragHandle={processDrag.handle}
                    draggingId={moving?.process.id}
                  />
                  {!!groups.length && (
                    <div className="lane-groups">
                      {groups.map(({ id, group, from, to }) => {
                        return (
                          <div key={id}>
                            <button
                              title="Свернуть или раскрыть группу"
                              aria-expanded={!closedGroups.includes(id)}
                              onClick={() => setClosedGroups(toggle(closedGroups, id))}
                            >
                              <Folder size={14} />
                              {group[0].groupName} · {group.length}
                              <ChevronDown size={13} />
                            </button>
                            <button
                              aria-label={'Показать даты группы: ' + group[0].groupName}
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
                                    onPointerDown={(e) => {
                                      drag.current = null;
                                      held.current = false;
                                      if (!onMove || e.button) return;
                                      if (e.pointerType === 'touch') {
                                        cancelHold();
                                        const { clientX, clientY } = e;
                                        touchOrigin.current = { x: clientX, y: clientY };
                                        timer.current = window.setTimeout(() => {
                                          held.current = true;
                                          onWheelMenu?.(story, clientX, clientY);
                                        }, 480);
                                        return;
                                      }
                                      drag.current = { story, x: e.clientX, y: e.clientY, moved: false };
                                      e.currentTarget.setPointerCapture(e.pointerId);
                                    }}
                                    onPointerMove={(e) => {
                                      if (
                                        e.pointerType === 'touch' &&
                                        Math.hypot(
                                          e.clientX - touchOrigin.current.x,
                                          e.clientY - touchOrigin.current.y,
                                        ) > 8
                                      )
                                        cancelHold();
                                      const d = drag.current;
                                      if (
                                        !d ||
                                        d.story.id !== story.id ||
                                        !e.buttons ||
                                        (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6)
                                      )
                                        return;
                                      d.moved = true;
                                      const lane = document
                                        .elementFromPoint(e.clientX, e.clientY)
                                        ?.closest<HTMLElement>('[data-lane]');
                                      const moved = shiftStory(
                                        story,
                                        (e.clientX - d.x) / viewport.scale,
                                        lane?.dataset.lane ?? story.categoryId,
                                        span,
                                      );
                                      setGhost({ story: moved, x: e.clientX, y: e.clientY, overLane: !!lane });
                                    }}
                                    onPointerUp={(e) => {
                                      cancelHold();
                                      if (
                                        ghost &&
                                        drag.current?.moved &&
                                        document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-lane]') &&
                                        (ghost.story.sortKey !== story.sortKey ||
                                          ghost.story.categoryId !== story.categoryId)
                                      )
                                        onMove?.(ghost.story);
                                      setGhost(null);
                                    }}
                                    onPointerCancel={() => {
                                      cancelHold();
                                      drag.current = null;
                                      setGhost(null);
                                    }}
                                    onClick={(e) => {
                                      if ((!held.current && !drag.current?.moved) || !e.detail) onOpen(story);
                                      drag.current = null;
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
          className="drag-label"
          style={{
            left: Math.min(ghost.x + 14, window.innerWidth - 238),
            top: Math.max(8, ghost.y - 74),
            borderLeftColor: lanes.find((l) => l.id === ghost.story.categoryId)?.color,
          }}
        >
          <strong>{ghost.story.title}</strong>
          {ghost.overLane ? (
            <>
              {formatTimelineDate(ghost.story.startDate, span <= 25 ? 'auto' : 'yyyy')} ·{' '}
              {lanes.find((l) => l.id === ghost.story.categoryId)?.title}
            </>
          ) : (
            'Отпустите для отмены'
          )}
        </div>
      )}
    </div>
  );
}
