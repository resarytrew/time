import { X } from 'lucide-react';
import { formatTimelineDate } from '../../utils/dateUtils';
import type { useActivities } from './useActivities';
import type { useCanvasTools } from './useCanvasTools';
import type { TimelineCanvasProps } from './types';

export function TimelineQuiz({
  canvas,
  activities,
  tools,
}: {
  canvas: TimelineCanvasProps;
  activities: ReturnType<typeof useActivities>;
  tools: ReturnType<typeof useCanvasTools>;
}) {
  const { timeline, onCenterYearChange } = canvas;
  const { round, quizStories, quizFinished, startQuiz, setQuiz } = activities;
  const { onOpenStoryModal } = tools;
  if (!(round && quizStories.length >= 3)) return null;
  return (
    <section className="timeline-compare timeline-quiz lenta-scroll" aria-label="Хроноквиз">
      <header>
        <div>
          <h2>Хроноквиз</h2>
          <small>Выберите события от самого раннего к самому позднему.</small>
        </div>
        <button type="button" className="studio-tool" onClick={() => setQuiz(null)} aria-label="Закрыть хроноквиз">
          <X size={15} />
        </button>
      </header>
      {!quizFinished ? (
        <div className="timeline-quiz-body">
          <p>
            Выбрано: {round.picks.length} из {quizStories.length}
          </p>
          {quizStories.map((story) => {
            const position = round.picks.indexOf(story.id);
            return (
              <button
                key={story.id}
                type="button"
                className="timeline-quiz-option"
                disabled={position >= 0}
                onClick={() => setQuiz({ ...round, picks: [...round.picks, story.id] })}
              >
                <span aria-hidden="true">{position < 0 ? '–' : position + 1}</span>
                {story.title}
              </button>
            );
          })}
          <button
            type="button"
            className="studio-tool"
            disabled={!round.picks.length}
            onClick={() => setQuiz({ ...round, picks: round.picks.slice(0, -1) })}
          >
            Отменить последний выбор
          </button>
        </div>
      ) : (
        <div className="timeline-quiz-body">
          <p role="status">
            <strong>
              {[...quizStories]
                .sort((a, b) => a.sortKey - b.sortKey)
                .every((story, index) => story.id === round.picks[index])
                ? 'Всё верно!'
                : 'Не совсем. Вот правильный порядок:'}
            </strong>
          </p>
          {[...quizStories]
            .sort((a, b) => a.sortKey - b.sortKey)
            .map((story, index) => (
              <button
                type="button"
                className="timeline-quiz-option"
                key={story.id}
                onClick={() => {
                  setQuiz(null);
                  onCenterYearChange(story.sortKey);
                  onOpenStoryModal(story);
                }}
              >
                <span>{index + 1}</span>
                <span className="timeline-index-date">
                  {formatTimelineDate(story.startDate, timeline.settings.dateFormat)}
                </span>{' '}
                {story.title}
              </button>
            ))}
          <button type="button" className="studio-tool" onClick={startQuiz}>
            Новый раунд
          </button>
        </div>
      )}
    </section>
  );
}
