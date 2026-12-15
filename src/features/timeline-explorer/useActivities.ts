import { useEffect, useState } from 'react';
import type { Story } from '../../types/timeline';
import type { TimelineCanvasProps } from './types';

export function useActivities({ timeline, onCenterYearChange }: TimelineCanvasProps, sortedAllStories: Story[]) {
  // Load the classroom on first use and retain its settings until the timeline changes.
  const [classroomOpen, setClassroomOpen] = useState<boolean | null>(null);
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

  return {
    classroomOpen,
    setClassroomOpen,
    comparison,
    comparedStories,
    listOpen,
    tour,
    tourIndex,
    tourStory,
    tourPlaying,
    goToTourStep,
    setCompare,
    setListOpen,
    setTour,
  };
}
