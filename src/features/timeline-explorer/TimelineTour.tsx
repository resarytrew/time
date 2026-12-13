import { ChevronLeft, ChevronRight, Play, Pause, X } from 'lucide-react';
import { formatTimelineDate } from '../../utils/dateUtils';
import type { useTimelineFilters } from './useTimelineFilters';
import type { useActivities } from './useActivities';
import type { useCanvasTools } from './useCanvasTools';

export function TimelineTour({
  filters,
  activities,
  tools,
}: {
  filters: ReturnType<typeof useTimelineFilters>;
  activities: ReturnType<typeof useActivities>;
  tools: ReturnType<typeof useCanvasTools>;
}) {
  const { sortedAllStories } = filters;
  const { tourIndex, tourStory, tourPlaying, goToTourStep, setTour } = activities;
  const { onOpenStoryModal } = tools;
  if (!tourStory) return null;
  return (
    <div className="timeline-tour" role="region" aria-label="Показ хронологии">
      <button
        type="button"
        className="studio-tool"
        disabled={tourIndex === 0}
        onClick={() => goToTourStep(tourIndex - 1, false)}
        aria-label="Предыдущее событие"
      >
        <ChevronLeft size={15} />
      </button>
      <button
        type="button"
        className="studio-tool"
        onClick={() => goToTourStep(tourIndex, !tourPlaying)}
        aria-label={tourPlaying ? 'Пауза' : 'Автопоказ'}
      >
        {tourPlaying ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <button
        type="button"
        className="timeline-tour-title"
        onClick={() => {
          goToTourStep(tourIndex, false);
          onOpenStoryModal(tourStory);
        }}
      >
        <small>
          {tourIndex + 1} / {sortedAllStories.length} · {formatTimelineDate(tourStory.startDate, 'yyyy')}
        </small>
        <strong>{tourStory.title}</strong>
      </button>
      <button
        type="button"
        className="studio-tool"
        disabled={tourIndex + 1 >= sortedAllStories.length}
        onClick={() => goToTourStep(tourIndex + 1, false)}
        aria-label="Следующее событие"
      >
        <ChevronRight size={15} />
      </button>
      <button type="button" className="studio-tool" onClick={() => setTour(null)} aria-label="Завершить показ">
        <X size={15} />
      </button>
    </div>
  );
}
