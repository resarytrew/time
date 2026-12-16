import { useEffect, useRef } from 'react';
import { ChevronDown, ChevronRight, Pencil, Plus, Scan, X } from 'lucide-react';
import { ProcessIcon } from '../../components/ProcessIcon';
import type { HistoricalProcess, Story, TimelineData } from '../../types/timeline';
import type { TimeViewport } from '../../domain/time/TimeViewport';
import { dateToDecimalYear } from '../../domain/time/calendar';
import { processEnd } from '../../domain/timeline/processes';
import { formatDateRange, processDates } from '../../utils/dateUtils';
import { getPrimaryImage } from '../../utils/mediaUtils';
import type { useBoardDrag } from './useBoardDrag';
import type { storyDrop } from './boardDrop';
import { processCards, processGeometry } from './processGeometry';

type ProcessAction = (p: HistoricalProcess) => void;

interface Actions {
  onCreate?: ProcessAction;
  onOpenStory: (story: Story) => void;
  fitRange: (start: number, end: number) => void;
}

export interface ProcessTrackProps extends Actions {
  processes: HistoricalProcess[];
  stories: Story[];
  viewport: TimeViewport;
  selected: string | null;
  open: ProcessAction;
  onEditStory?: (story: Story) => void;
  compact?: boolean;
  collapsed: string[];
  setCollapsed: (ids: string[]) => void;
  requestedDetail: string | null;
  setRequestedDetail: (id: string) => void;
  dragHandle?: ReturnType<typeof useBoardDrag>['handle'];
  storyHandle?: ReturnType<typeof useBoardDrag>['handle'];
  movingStoryId?: string;
  targetId?: string;
  dropAction?: ReturnType<typeof storyDrop>['action'];
  draggingId?: string;
}

export function ProcessTracks({
  processes,
  stories,
  viewport,
  selected,
  open,
  onOpenStory,
  onEditStory,
  onCreate,
  fitRange,
  compact,
  collapsed,
  setCollapsed,
  requestedDetail,
  setRequestedDetail,
  dragHandle,
  storyHandle,
  movingStoryId,
  targetId,
  dropAction,
  draggingId,
}: ProcessTrackProps) {
  return [...processes]
    .sort((a, b) => dateToDecimalYear(a.startDate) - dateToDecimalYear(b.startDate))
    .map((p) => {
      const range = processGeometry(p, viewport);
      if (!range) return null;
      const { from, to, start, end, left, width, box, offset, detailed } = range;
      const members = stories.filter((s) => s.processId === p.id);
      const visible = members.filter((s) => s.sortKey >= start && s.sortKey <= end);
      const expanded =
        !compact && (detailed || requestedDetail === p.id) && !collapsed.includes(p.id) && !!visible.length;
      const axis = { left: left - offset, width: Math.max(3, width) };
      const boxStart = start - axis.left / viewport.scale;
      const boxEnd = end + Math.max(0, box - width - axis.left) / viewport.scale;
      const cards = expanded ? processCards(visible, boxStart, boxEnd, box) : [];
      const rows = (cards.at(-1)?.row ?? -1) + 1;
      const focus = () => {
        setRequestedDetail(p.id);
        setCollapsed(collapsed.filter((id) => id !== p.id));
        fitRange(from, to);
      };
      const dates = processDates(p);
      return (
        <section
          key={p.id}
          data-process-id={p.id}
          data-dragging={draggingId === p.id}
          data-drop={targetId === p.id ? dropAction : undefined}
          className="process-track"
          aria-label={p.title}
          data-expanded={expanded}
          data-narrow={box <= 400}
          data-short={width < box && !expanded}
          data-selected={!expanded && members.some((s) => s.id === selected)}
          style={{ marginLeft: offset, width: box }}
        >
          <div className="proc-bar">
            {!compact && !!members.length && (
              <button
                aria-expanded={expanded}
                aria-label={(expanded ? 'Свернуть ' : 'Раскрыть ') + p.title}
                onClick={() => {
                  if (expanded) setCollapsed([...collapsed, p.id]);
                  else if (detailed && visible.length) setCollapsed(collapsed.filter((id) => id !== p.id));
                  else focus();
                }}
              >
                <ChevronDown size={16} />
              </button>
            )}
            <button
              className="proc-title"
              data-movable={!!dragHandle}
              {...dragHandle?.({ kind: 'process', process: p })}
              onClick={() => open(p)}
              title={
                p.title + ' · ' + dates + (dragHandle ? ' · Перетащите в другую категорию вместе с событиями' : '')
              }
              aria-label={'Открыть процесс ' + p.title}
            >
              {box > 400 && <ProcessIcon size={19} />}
              <strong>{p.title}</strong>
              <time>{dates}</time>
              {!expanded && !!members.length && <small>{members.length}</small>}
            </button>
            {box > 360 && (
              <button title="Приблизить процесс" aria-label={'Приблизить ' + p.title} onClick={focus}>
                <Scan size={15} />
              </button>
            )}
            {onCreate && (
              <button
                title="Добавить событие в процесс"
                aria-label={'Добавить событие в ' + p.title}
                onClick={() => onCreate(p)}
              >
                <Plus size={17} />
              </button>
            )}
          </div>
          {expanded ? (
            Array.from({ length: rows }, (_, row) => (
              <div className="proc-row" key={row}>
                <button
                  type="button"
                  className="proc-axis expanded"
                  style={axis}
                  tabIndex={-1}
                  aria-label={'Подробности процесса ' + p.title}
                  onClick={() => open(p)}
                />
                {cards
                  .filter((c) => c.row === row)
                  .map(({ story, anchor, left: x, size, pin }) => {
                    const image = getPrimaryImage(story.media);
                    const date = formatDateRange(story.startDate, story.endDate);
                    return (
                      <div
                        key={story.id}
                        data-id={story.id}
                        data-dragging={story.id === movingStoryId}
                        data-selected={story.id === selected}
                        data-story-card="true"
                      >
                        <svg width={box} height="17" aria-hidden="true">
                          <path d={`M${pin} 0 C${pin} 11 ${anchor} 6 ${anchor} 17`} />
                        </svg>
                        <i className="proc-dot" style={{ left: anchor }} />
                        <article className="proc-card" style={{ marginLeft: x, width: size }}>
                          <button
                            className="proc-read"
                            data-movable={!!storyHandle}
                            {...storyHandle?.({ kind: 'story', story })}
                            title={
                              date +
                              ' · ' +
                              story.title +
                              (storyHandle ? ' · Перетащите в другой процесс или на дорожку' : '')
                            }
                            onClick={() => onOpenStory(story)}
                          >
                            {image && size >= 220 && (
                              <img
                                draggable={false}
                                src={image.url}
                                loading="lazy"
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.hidden = true;
                                }}
                              />
                            )}
                            <span>
                              <time>{date}</time>
                              <strong>{story.title || 'Без названия'}</strong>
                            </span>
                          </button>
                          {onEditStory && (
                            <button
                              className="proc-pencil"
                              aria-label={'Изменить ' + story.title}
                              onClick={() => onEditStory(story)}
                            >
                              <Pencil size={14} />
                            </button>
                          )}
                        </article>
                      </div>
                    );
                  })}
              </div>
            ))
          ) : (
            <button
              className="proc-axis compact"
              style={axis}
              aria-label={'Подробности процесса ' + p.title}
              onClick={() => open(p)}
            >
              {visible.map((s) => (
                <i className="proc-dot" key={s.id} style={{ left: (s.sortKey - start) * viewport.scale }} />
              ))}
            </button>
          )}
        </section>
      );
    });
}

export function ProcessDialog({
  process: p,
  timeline,
  close,
  onEdit,
  onCreate,
  onOpenStory,
  fitRange,
}: Actions & {
  process: HistoricalProcess;
  timeline: TimelineData;
  onEdit?: ProcessAction;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const category = timeline.categories.find((c) => c.id === p.categoryId);
  const members = timeline.stories.filter((s) => s.processId === p.id).sort((a, b) => a.sortKey - b.sortKey);
  return (
    <dialog
      role="dialog"
      ref={ref}
      aria-labelledby="process-title"
      className="process-dialog lenta-scroll"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <header>
          <ProcessIcon size={22} /> Исторический процесс
          <button aria-label="Закрыть" onClick={close}>
            <X size={19} />
          </button>
        </header>
        <h2 id="process-title">{p.title}</h2>
        <div className="proc-info">
          <time>{processDates(p)}</time>
          {category && (
            <span>
              <i style={{ background: category.color }} />
              {category.title}
            </span>
          )}
        </div>
        {p.description && <p>{p.description}</p>}
        <h3>События · {members.length}</h3>
        <ol className="proc-list">
          {members.map((s) => (
            <li key={s.id}>
              <button
                onClick={() => {
                  close();
                  onOpenStory(s);
                }}
              >
                <time>{formatDateRange(s.startDate, s.endDate)}</time>
                <span>{s.title}</span>
                <ChevronRight size={16} />
              </button>
            </li>
          ))}
        </ol>
        {!members.length && <p>В этом процессе пока нет событий.</p>}
        <footer>
          <button
            className="proc-action"
            onClick={() => {
              close();
              fitRange(dateToDecimalYear(p.startDate), processEnd(p.endDate));
            }}
          >
            <Scan size={15} /> Приблизить
          </button>
          {onEdit && (
            <button
              className="proc-action"
              onClick={() => {
                close();
                onEdit(p);
              }}
            >
              <Pencil size={14} /> Изменить
            </button>
          )}
          {onCreate && (
            <button
              className="proc-action primary"
              onClick={() => {
                close();
                onCreate(p);
              }}
            >
              <Plus size={16} /> Добавить событие
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}
