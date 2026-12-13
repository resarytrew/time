import { X } from 'lucide-react';
import { formatDateRange } from '../../utils/dateUtils';
import { getPrimaryImage } from '../../utils/mediaUtils';
import type { useActivities } from './useActivities';
import type { useCanvasTools } from './useCanvasTools';
import type { TimelineCanvasProps, ImageFailures } from './types';

export function TimelineCompare({
  canvas,
  activities,
  tools,
  images,
}: {
  canvas: TimelineCanvasProps;
  activities: ReturnType<typeof useActivities>;
  tools: ReturnType<typeof useCanvasTools>;
  images: ImageFailures;
}) {
  const { timeline, onCenterYearChange } = canvas;
  const { comparison, comparedStories, setCompare, setListOpen } = activities;
  const { onOpenStoryModal } = tools;
  const { failedImages, setFailedImages } = images;
  if (!(comparison?.open && comparedStories.length === 2)) return null;
  return (
    <section className="timeline-compare lenta-scroll" aria-label="Сравнение событий">
      <header>
        <div>
          <h2>Сравнение событий</h2>
          <small>Два события рядом. Даты и описание — без переключения карточек.</small>
        </div>
        <button
          type="button"
          className="studio-tool"
          onClick={() => {
            setCompare({ ...comparison, open: false });
            setListOpen(true);
          }}
          aria-label="Вернуться к списку"
        >
          <X size={15} />
        </button>
      </header>
      <div className="timeline-compare-grid">
        {[...comparedStories]
          .sort((a, b) => a.sortKey - b.sortKey)
          .map((story) => {
            const category = timeline.categories.find((item) => item.id === story.categoryId);
            const image = getPrimaryImage(story.media);
            return (
              <article key={story.id}>
                {image && !failedImages[story.id] && (
                  <img
                    loading="lazy"
                    src={image.url}
                    alt={image.caption || ''}
                    onError={() => setFailedImages((prev) => ({ ...prev, [story.id]: true }))}
                  />
                )}
                <div className="timeline-compare-content">
                  <p className="timeline-index-date">
                    {formatDateRange(story.startDate, story.endDate, timeline.settings.dateFormat)}
                  </p>
                  <h3>{story.title}</h3>
                  {(category || story.groupName) && (
                    <small>{[category?.title, story.groupName].filter(Boolean).join(' · ')}</small>
                  )}
                  {(story.intro || story.body) && <p>{story.intro || story.body.split(/\n\s*\n/)[0]}</p>}
                  <button
                    type="button"
                    className="studio-tool"
                    onClick={() => {
                      setCompare({ ...comparison, open: false });
                      onCenterYearChange(story.sortKey);
                      onOpenStoryModal(story);
                    }}
                  >
                    Открыть событие
                  </button>
                </div>
              </article>
            );
          })}
      </div>
    </section>
  );
}
