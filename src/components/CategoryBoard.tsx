import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Folder, Copy, Ellipsis, TextCursorInput, Plus, Pencil, Scan } from 'lucide-react';
import type { Story, TimelineData } from '../types/timeline';
import {
  RUSSIAN_MONTHS_SHORT,
  dateToDecimalYear,
  formatDateRange,
  formatTimelineDate,
  formatDecimalYearIndicator,
} from '../utils/dateUtils';
import { buildAxisColumns } from '../utils/timelineMath';
import { getPrimaryImage } from '../utils/mediaUtils';
import { cursorDate, placeCards, shiftStory } from '../utils/boardLayout';

interface Props {
  timeline: TimelineData;
  stories: Story[];
  start: number;
  span: number;
  width: number;
  hidden: string[];
  selected: string | null;
  onOpen: (story: Story) => void;
  onEdit?: (story: Story) => void;
  onMove?: (story: Story) => void;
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
  stories,
  start,
  span,
  width,
  hidden,
  selected,
  onOpen,
  onEdit,
  onCreate,
  onMove,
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
  const [ghost, setGhost] = useState<{ story: Story; x: number; y: number; overLane: boolean } | null>(null);
  const drag = useRef<{ story: Story; x: number; y: number; moved: boolean } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const touchOrigin = useRef({ x: 0, y: 0 });
  const cancelHold = () => window.clearTimeout(timer.current);
  useEffect(() => cancelHold, []);
  const [hoverLane, setHoverLane] = useState<string | undefined>();
  const compact = width < 740;
  const labelWidth = compact ? 0 : clamp(width * 0.132, 172, 224);
  const pad = compact ? 16 : 30;
  const inset = compact ? 0 : 48;
  const track = Math.max(1, width - labelWidth - 2 * pad - inset);
  const gap = compact ? 10 : clamp(track * 0.022, 16, 34);
  const maxSize = timeline.look.spacing === 'compact' ? 200 : timeline.look.spacing === 'wide' ? 286 : 252;
  const size = Math.min(
    track,
    compact ? clamp((track - gap) / 2, 158, 216) : clamp((track - gap * 3) / 4, 172, maxSize),
  );
  const spacious = !compact && timeline.categories.length <= 2 && timeline.look.spacing !== 'compact';
  const x = (year: number) => ((year - start) / span) * track;
  const rangeStart = Math.max(timeline.startYear, start);
  const rangeEnd = Math.min(timeline.endYear, start + span);
  const columns = buildAxisColumns(start, start + span, Math.max(4, Math.floor(track / (span < 8 ? 78 : 85))));
  const singleYear =
    span < 1.25 &&
    columns
      .filter((c) => c.leftPct >= 0 && c.leftPct < 100)
      .every((c) => Math.floor(c.startYear + 1e-7) === Math.floor(start + span / 2));
  const categoryIds = new Set(timeline.categories.map((c) => c.id));
  const lanes = timeline.categories.filter((c) => !hidden.includes(c.id));
  if (stories.some((s) => !categoryIds.has(s.categoryId)) || !timeline.categories.length) {
    lanes.push({ id: '', title: 'Без категории', color: '#9fb2c9' });
  }
  const periods = timeline.periods
    .map((period) => ({
      ...period,
      from: dateToDecimalYear(period.startDate),
      to: dateToDecimalYear(period.endDate),
    }))
    .filter(({ from, to }) => to >= start && from <= start + span)
    .sort((a, b) => a.from - b.from);
  const ends: number[] = [];
  const bands = periods.map((period) => {
    const left = Math.max(0, x(period.from));
    const right = Math.min(track, x(period.to));
    let row = ends.findIndex((end) => end <= left + 1);
    if (row < 0) row = ends.length;
    ends[row] = right;
    return { ...period, left, right, row };
  });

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
            !(e.target as Element).closest('button,[data-story-card]')
            ? pos
            : null,
        );
      }}
    >
      <div className="board-head">
        {!compact && (
          <div className="board-summary">
            {singleYear ? (
              formatDecimalYearIndicator(start + span / 2, 100)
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
            <div className="periods" style={{ height: ends.length * 29 }}>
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
            {formatTimelineDate(cursorDate(start + (span * hover) / track, span))}
          </span>
        </div>
      )}
      <div className="board-scroll lenta-scroll">
        {!lanes.length && <p className="category-empty">Включите хотя бы одну категорию в фильтрах.</p>}
        {lanes.map((category) => {
          const members = stories.filter((s) =>
            category.id ? s.categoryId === category.id : !categoryIds.has(s.categoryId),
          );

          const folded = collapsed.includes(category.id);
          const groupKey = (s: Story) => JSON.stringify([category.id, s.groupName]);
          const grouped = new Map<string, Story[]>();
          const shown = members.filter((s) => {
            if (!s.groupName) return true;
            const id = groupKey(s);
            const group = grouped.get(id) ?? [];
            group.push(s);
            grouped.set(id, group);
            return !closedGroups.includes(id);
          });
          const visibleCount = shown.filter((s) => s.sortKey >= start && s.sortKey <= start + span).length;
          const cardWidth =
            spacious && visibleCount <= 3
              ? Math.max(size, Math.min(296, (track + gap) / Math.max(1, visibleCount) - gap))
              : size;
          const cards = placeCards(shown, start, span, track, cardWidth, gap);
          const rows = Math.max(1, (cards.at(-1)?.row ?? 0) + 1);
          return (
            <section
              key={category.id}
              className="category-lane"
              data-lane={category.id}
              data-folded={folded}
              data-target={ghost?.overLane && ghost.story.categoryId === category.id}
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
                      {members.length}{' '}
                      {members.length % 10 === 1 && members.length % 100 !== 11
                        ? 'событие'
                        : [2, 3, 4].includes(members.length % 10) && ![12, 13, 14].includes(members.length % 100)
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
                    if (!onCreate || (e.target as Element).closest('button,[data-story-card]')) return;
                    const pos = clamp(e.clientX - e.currentTarget.getBoundingClientRect().left, 0, track);
                    onCreate(start + (pos / track) * span, category.id, span);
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
                  {!!grouped.size && (
                    <div className="lane-groups">
                      {[...grouped].map(([id, group]) => {
                        const from = Math.min(...group.map((s) => s.sortKey));
                        const to = Math.max(
                          ...group.map((s) => (s.endDate ? dateToDecimalYear(s.endDate) : s.sortKey)),
                        );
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
                  {Array.from({ length: rows }, (_, row) => (
                    <div key={row} className="lane-row" data-empty={!cards.length}>
                      <div className="lane-line" />
                      {!row && hover !== null && hoverLane === category.id && onCreate && !ghost && (
                        <button
                          type="button"
                          className="insert-here"
                          style={{ left: hover }}
                          data-flip={hover > track - 142}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => onCreate(start + (span * hover) / track, category.id, span)}
                          aria-label="Добавить событие на выбранную дату"
                        >
                          <Plus size={17} />
                          <span>{formatTimelineDate(cursorDate(start + (span * hover) / track, span))}</span>
                        </button>
                      )}
                      {cards
                        .filter((card) => card.row === row)
                        .map(({ story, anchor, left }, index, rowCards) => {
                          const image = getPrimaryImage(story.media);
                          const date = formatDateRange(story.startDate, story.endDate, timeline.settings.dateFormat);
                          const shortDate =
                            span > 10 && timeline.settings.dateFormat === 'auto' && !story.startDate.formatOverride;
                          const year = formatTimelineDate({ ...story.startDate, hour: null }, 'yyyy');
                          const label = shortDate
                            ? year +
                              (story.endDate && story.endDate.year !== story.startDate.year
                                ? ' – ' + formatTimelineDate({ ...story.endDate, hour: null }, 'yyyy')
                                : '')
                            : date;
                          const roomLeft = (rowCards[index + 1]?.left ?? track + gap) - gap;
                          const extra = spacious && image ? clamp(roomLeft - left - cardWidth, 0, 112) : 0;
                          const pin = clamp(anchor, left + 17, left + cardWidth + extra - 17);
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
                                style={{ left, width: cardWidth + extra }}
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
                                        ((e.clientX - d.x) / track) * span,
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
