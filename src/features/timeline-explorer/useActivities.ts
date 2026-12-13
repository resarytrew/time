import { buildTimelineQuiz } from '../../utils/timelineQuiz';
import { useEffect, useState } from 'react';
import type { Story } from '../../types/timeline';
import type { TimelineCanvasProps } from './types';

export function useActivities({ timeline, onCenterYearChange }: TimelineCanvasProps, sortedAllStories: Story[]) {
  const [quiz, setQuiz] = useState<{ timelineId: string; ids: string[]; picks: string[] } | null>(null);
  const round = quiz?.timelineId === timeline.id ? quiz : null;
  const quizStories = (round?.ids ?? []).flatMap((id) => timeline.stories.find((story) => story.id === id) ?? []);
  const quizFinished = Boolean(round && quizStories.length >= 3 && round.picks.length === quizStories.length);
  const [compare, setCompare] = useState<{ timelineId: string; ids: string[]; open: boolean } | null>(null);
  const comparison = compare?.timelineId === timeline.id ? compare : null;
  const comparedStories = (comparison?.ids ?? []).flatMap(
    (id) => timeline.stories.find((story) => story.id === id) ?? [],
  );
  const [listOpen, setListOpen] = useState(false);
  const [tour, setTour] = useState<{ timelineId: string; index: number; playing: boolean } | null>(null);
  const tourIndex = tour?.timelineId === timeline.id ? tour.index : -1;
  const tourStory = sortedAllStories[tourIndex];
  const tourPlaying = Boolean(tourStory && tour?.playing);
  const goToTourStep = (index: number, playing: boolean) => {
    const story = sortedAllStories[index];
    if (!story) return;
    setTour({ timelineId: timeline.id, index, playing });
    onCenterYearChange(story.sortKey);
  };

  useEffect(() => {
    if (!tourStory || !tourPlaying) return;
    const next = sortedAllStories[tourIndex + 1];
    const timeout = window.setTimeout(() => {
      if (next) {
        setTour({ timelineId: timeline.id, index: tourIndex + 1, playing: true });
        onCenterYearChange(next.sortKey);
      } else {
        setTour({ timelineId: timeline.id, index: tourIndex, playing: false });
      }
    }, 5000);
    return () => window.clearTimeout(timeout);
  }, [tourIndex, tourStory, tourPlaying, sortedAllStories, timeline.id, onCenterYearChange]);

  const startQuiz = () => {
    const options = buildTimelineQuiz(sortedAllStories);
    if (!options.length) return;
    setQuiz({ timelineId: timeline.id, ids: options.map((story) => story.id), picks: [] });
    setTour(null);
  };
  return {
    round,
    quizStories,
    quizFinished,
    comparison,
    comparedStories,
    listOpen,
    tour,
    tourIndex,
    tourStory,
    tourPlaying,
    goToTourStep,
    startQuiz,
    setQuiz,
    setCompare,
    setListOpen,
    setTour,
  };
}
