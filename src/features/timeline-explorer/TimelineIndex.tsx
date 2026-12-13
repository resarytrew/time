import { ChevronRight, Columns2, X } from 'lucide-react';
import { formatDateRange } from '../../utils/dateUtils';
import type { useTimelineFilters } from './useTimelineFilters';
import type { useActivities } from './useActivities';
import type { useCanvasTools } from './useCanvasTools';
import type { TimelineCanvasProps } from './types';

export function TimelineIndex({
  canvas,
  filters,
  activities,
  tools,
}: {
  canvas: TimelineCanvasProps;
  filters: ReturnType<typeof useTimelineFilters>;
  activities: ReturnType<typeof useActivities>;
  tools: ReturnType<typeof useCanvasTools>;
}) {
  const { timeline, onCenterYearChange } = canvas;
  const { sortedAllStories } = filters;
  const { comparison, comparedStories, listOpen, setCompare, setListOpen, setTour } = activities;
  const { onOpenStoryModal } = tools;
  if (!listOpen) return null;
  return (
    <section className="timeline-index lenta-scroll" aria-label="Список событий">
      <header>
        <div>
          <h2>События по порядку</h2>
          <small>В списке: {sortedAllStories.length}</small>
        </div>
        <button
          type="button"
          className="studio-tool"
          onClick={() => setListOpen(false)}
          aria-label="Закрыть список событий"
        >
          <X size={15} />
        </button>
      </header>
      <div className="timeline-index-compare">
        {!comparison ? (
          <button
            type="button"
            className="studio-tool"
            onClick={() => setCompare({ timelineId: timeline.id, ids: [], open: false })}
          >
            <Columns2 size={15} /> Сравнить события
          </button>
        ) : (
          <>
            <span>Выбрано: {comparedStories.length} из 2</span>
            <button
              type="button"
              className="studio-tool"
              disabled={comparedStories.length !== 2}
              onClick={() => {
                setCompare({ ...comparison, open: true });
                setListOpen(false);
              }}
            >
              Сравнить
            </button>
            <button type="button" className="studio-tool" onClick={() => setCompare(null)}>
              Сбросить
            </button>
          </>
        )}
      </div>
      {sortedAllStories.length === 0 && <p className="category-empty">Нет событий по текущим фильтрам.</p>}
      <ol>
        {sortedAllStories.map((story) => {
          const category = timeline.categories.find((item) => item.id === story.categoryId);
          const checked = comparison?.ids.includes(story.id) ?? false;
          return (
            <li key={story.id} className={comparison ? 'timeline-index-pick' : undefined}>
              {comparison && (
                <input
                  type="checkbox"
                  aria-label={`Выбрать для сравнения: ${story.title}`}
                  checked={checked}
                  disabled={!checked && comparedStories.length >= 2}
                  onChange={() =>
                    setCompare({
                      ...comparison,
                      ids: checked
                        ? comparison.ids.filter((id) => id !== story.id)
                        : [...comparedStories.map((item) => item.id), story.id],
                    })
                  }
                />
              )}
              <button
                type="button"
                className="timeline-index-event"
                onClick={() => {
                  setListOpen(false);
                  setTour(null);
                  onCenterYearChange(story.sortKey);
                  onOpenStoryModal(story);
                }}
              >
                <span className="timeline-index-date">
                  {formatDateRange(story.startDate, story.endDate, timeline.settings.dateFormat)}
                </span>
                <span className="timeline-index-description">
                  <strong>{story.title}</strong>
                  {category && (
                    <small>
                      <span className="timeline-index-dot" style={{ backgroundColor: category.color }} />
                      {category.title}
                    </small>
                  )}
                  {story.intro && <span className="timeline-index-intro">{story.intro}</span>}
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
