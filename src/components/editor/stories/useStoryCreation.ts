import { useEffect, useMemo, useRef, useState } from 'react';
import type { Story, TimelineDate } from '../../../types/timeline';
import { cursorDate } from '../../../utils/boardLayout';
import { parseEventLines } from '../../../utils/eventPaste';
import { dateToDecimalYear, validDate } from '../../../utils/dateUtils';
import type { StoriesTabProps } from './useStoryEditor';

export function useStoryCreation(props: StoriesTabProps, setBulk: (enabled: boolean) => void) {
  const {
    timeline,
    selectedStoryId,
    onSelectStory,
    createRequest,
    onCreateRequestHandled,
    onAddStory,
    onFocusStoryDate,
    currentUserId,
  } = props;
  const [multi, setMulti] = useState(false);
  const [lines, setLines] = useState('');
  const parsed = useMemo(() => parseEventLines(lines), [lines]);
  const [isCreating, setIsCreating] = useState(false);
  const newTitleRef = useRef<HTMLInputElement>(null);
  const [lastAddedTitle, setLastAddedTitle] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newDate, setNewDate] = useState<TimelineDate>({
    year: Math.round((timeline.startYear + timeline.endYear) / 2),
    month: null,
    day: null,
    era: 'AD',
  });
  const [createError, setCreateError] = useState('');
  useEffect(() => {
    if (!createRequest) return;
    setMulti(false);
    setBulk(false);
    setLines('');

    setIsCreating(true);
    setCreateError('');
    setLastAddedTitle('');
    setNewTitle('');
    setNewCategory(createRequest.categoryId ?? timeline.categories[0]?.id ?? '');
    setNewDate(cursorDate(createRequest.year, createRequest.span ?? 100));
    onSelectStory(null);
    onCreateRequestHandled();
  }, [createRequest, onSelectStory, onCreateRequestHandled]);

  useEffect(() => {
    if (selectedStoryId) setIsCreating(false);
  }, [selectedStoryId]);
  const createStory = (continueAdding: boolean) => {
    if (multi) {
      if (!parsed.length || parsed.some((row) => row.error)) return;
      const batch: Story[] = parsed.map((row) => ({
        id: 'st_' + crypto.randomUUID(),
        timelineId: timeline.id,
        authorId: currentUserId,
        title: row.title,
        intro: '',
        body: '',
        startDate: row.date!,
        endDate: null,
        sortKey: dateToDecimalYear(row.date!),
        categoryId: newCategory,
        tags: [],
        link: '',
        media: [],
      }));
      onAddStory(batch);
      onFocusStoryDate(batch[0].sortKey);
      setLines('');
      setIsCreating(false);
      setMulti(false);
      return;
    }
    if (!validDate(newDate)) {
      setCreateError('Проверьте год, месяц и день.');
      return;
    }
    if (!newTitle.trim()) {
      setCreateError('Укажите название события.');
      return;
    }
    const sortKey = dateToDecimalYear(newDate);
    const story: Story = {
      id: `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timelineId: timeline.id,
      authorId: currentUserId,
      title: newTitle.trim(),
      intro: '',
      body: '',
      startDate: { ...newDate },
      endDate: null,
      sortKey,
      categoryId: timeline.categories.some((category) => category.id === newCategory) ? newCategory : '',
      tags: [],
      link: '',
      media: [],
    };
    onAddStory(story);
    onFocusStoryDate(sortKey);
    setNewTitle('');
    if (continueAdding) {
      setLastAddedTitle(story.title);
      newTitleRef.current?.focus();
      return;
    }
    setLastAddedTitle('');
    setIsCreating(false);
    onSelectStory(story.id);
  };
  return {
    multi,
    lines,
    parsed,
    isCreating,
    newTitleRef,
    lastAddedTitle,
    newTitle,
    newCategory,
    newDate,
    createError,
    createStory,
    setMulti,
    setLines,
    setIsCreating,
    setNewTitle,
    setNewCategory,
    setNewDate,
    setCreateError,
  };
}
