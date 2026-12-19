import { useLive } from '../../../features/timeline-sharing/Live';
import { yearDate, astronomicalYear } from '../../../domain/time/calendar';
import { containsStory } from '../../../domain/timeline/processes';
import { createStory as buildStory } from '../../../domain/timeline/timelineOperations';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TimelineDate } from '../../../types/timeline';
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
  const room = useLive()?.workspace.room;
  const assignment = room?.student && room.lesson.active ? room.group : undefined;
  const [multi, setMulti] = useState(false);
  const [lines, setLines] = useState('');
  const parsed = useMemo(() => parseEventLines(lines), [lines]);
  const [isCreating, setIsCreating] = useState(false);
  const newTitleRef = useRef<HTMLInputElement>(null);
  const [lastAddedTitle, setLastAddedTitle] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [processId, setProcessId] = useState('');
  const process = timeline.processes.find((p) => p.id === processId);
  const [endDate, setEndDate] = useState<TimelineDate | null>(null);
  const [newCategory, setNewCategory] = useState('');
  const [newDate, setNewDate] = useState<TimelineDate>(() =>
    cursorDate((timeline.startYear + timeline.endYear) / 2, 100),
  );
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
    setNewCategory(assignment?.category || (createRequest.categoryId ?? timeline.categories[0]?.id ?? ''));
    setProcessId(createRequest.processId ?? '');
    setEndDate(null);
    const parent = timeline.processes.find((p) => p.id === createRequest.processId);
    const initial = parent?.startDate ?? cursorDate(createRequest.year, createRequest.span ?? 100);
    const year = astronomicalYear(initial);
    setNewDate(
      assignment && (year < assignment.from || year > assignment.to) ? yearDate(assignment.from) : initial,
    );
    onSelectStory(null);
    onCreateRequestHandled();
  }, [createRequest, onSelectStory, onCreateRequestHandled, assignment, setBulk, timeline.categories, timeline.processes]);

  useEffect(() => {
    if (selectedStoryId) setIsCreating(false);
  }, [selectedStoryId]);
  const createStory = (continueAdding: boolean) => {
    if (processId && !process) {
      setCreateError('Процесс удалён. Выберите другой процесс или отдельное событие.');
      return;
    }
    if (multi) {
      if (!parsed.length || parsed.some((row) => row.error)) return;
      const batch = parsed.map((row) =>
        buildStory(
          timeline,
          'st_' + crypto.randomUUID(),
          currentUserId,
          row.title,
          row.date!,
          newCategory,
          processId,
        ),
      );
      const outside = process && batch.findIndex((s) => !containsStory(process, s));
      if (outside != null && outside >= 0) {
        setCreateError('Строка ' + (parsed[outside]?.number ?? outside + 1) + ' выходит за границы процесса.');
        return;
      }
      if (!batch[0] || !onAddStory(batch)) return;
      if (!processId) onFocusStoryDate(batch[0].sortKey);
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
    const story = {
      ...buildStory(
        timeline,
        'st_' + crypto.randomUUID(),
        currentUserId,
        newTitle,
        newDate,
        newCategory,
        processId,
      ),
      endDate,
    };
    if (endDate && (!validDate(endDate) || dateToDecimalYear(endDate) < story.sortKey)) {
      setCreateError('Проверьте дату окончания события.');
      return;
    }
    if (process && !containsStory(process, story)) {
      setCreateError('Укажите даты в пределах выбранного процесса.');
      return;
    }
    if (!onAddStory(story)) return;
    onFocusStoryDate(story.sortKey);
    setNewTitle('');
    if (continueAdding) {
      setLastAddedTitle(story.title);
      setEndDate(null);
      newTitleRef.current?.focus();
      return;
    }
    setLastAddedTitle('');
    setIsCreating(false);
    onSelectStory(story.id);
  };
  return {
    endDate,
    setEndDate,
    processId,
    setProcessId,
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
