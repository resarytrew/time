import { replaceStoryText, type StoryTextField } from '../../utils/storyText';
import { parseStoryTags } from '../../utils/storyTags';
import { normalizeStoryGroup } from '../../utils/storyGroups';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Folder,
  Film,
  Image as ImageIcon,
  Music,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  MediaItem,
  MediaType,
  Story,
  TimelineData,
  TimelineDate,
} from '../../types/timeline';
import { cursorDate } from '../../utils/boardLayout';
import { parseEventLines } from '../../utils/eventPaste';
import { dateToDecimalYear, formatTimelineDate, validDate } from '../../utils/dateUtils';
import { DateFieldGroup } from './DateFieldGroup';
import { ImagePickerPopover } from './ImagePickerPopover';

function textExcerpt(text: string, position: number, length: number): string {
  const start = Math.max(0, position - 35);
  const end = Math.min(text.length, position + Math.min(length, 60) + 45);
  return `${start ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}

const reviewChecks = [
  { id: 'intro', label: 'Без краткого описания', missing: (story: Story) => !story.intro.trim() },
  { id: 'image', label: 'Без изображения', missing: (story: Story) => !story.media.some((item) => item.type === 'image' && item.url.trim()) },
  { id: 'source', label: 'Без ссылки на источник', missing: (story: Story) => !story.link.trim() },
] as const;

interface StoriesTabProps {
  timeline: TimelineData;
  selectedStoryId: string | null;
  onSelectStory: (storyId: string | null) => void;
  createRequest: { year: number; categoryId?: string; span?: number } | null;
  onCreateRequestHandled: () => void;
  onAddStory: (story: Story | Story[]) => void;
  onReplaceStoryText: (ids: string[], field: StoryTextField, find: string, replacement: string) => void;
  onBulkTags: (ids: string[], tags: string[], remove: boolean) => void;
  onBulkStories: (ids: string[], categoryId: string | null) => void;
  onGroupStories: (categoryId: string, ids: string[], name: string, removed?: string[]) => void;
  onUpdateStory: (story: Story) => void;
  onDeleteStory: (storyId: string) => void;
  onFocusStoryDate: (decimalYear: number) => void;
  currentUserId: string;
}

export const StoriesTab: React.FC<StoriesTabProps> = ({
  timeline,
  selectedStoryId,
  onSelectStory,
  createRequest,
  onCreateRequestHandled,
  onAddStory,
  onReplaceStoryText,
  onBulkTags,
  onBulkStories,
  onGroupStories,
  onUpdateStory,
  onDeleteStory,
  onFocusStoryDate,
  currentUserId,
}) => {
  const [groupDraft, setGroupDraft] = useState<{ storyId: string; name: string; ids: string[] } | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<string | null>(null);
  const [newestFirst, setNewestFirst] = useState(false);
  const [bulk, setBulk] = useState(!selectedStoryId && !createRequest);
  const [picked, setPicked] = useState<string[]>([]);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [textField, setTextField] = useState<StoryTextField>('title');
  const [findText, setFindText] = useState('');
  const [replacement, setReplacement] = useState('');
  const [replaceStatus, setReplaceStatus] = useState('');
  const [bulkTags, setBulkTags] = useState('');
  const [bulkCategory, setBulkCategory] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [galleryTargetMediaId, setGalleryTargetMediaId] = useState<string | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(0);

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
    setNewDate(cursorDate(createRequest.year,createRequest.span ?? 100));
    onSelectStory(null);
    onCreateRequestHandled();
  }, [createRequest, onSelectStory, onCreateRequestHandled]);

  useEffect(() => { if (selectedStoryId) setIsCreating(false); },[selectedStoryId]);

  const sortedStories = useMemo(
    () => [...timeline.stories].sort((a, b) => a.sortKey - b.sortKey),
    [timeline.stories]
  );

  const baseStories = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matching = sortedStories.filter((story) =>
      (categoryFilter === null || (categoryFilter === ''
        ? !timeline.categories.some((category) => category.id === story.categoryId)
        : story.categoryId === categoryFilter)) &&
      (!q || [story.title, String(story.startDate.year), story.intro, story.groupName || '', ...story.tags]
        .some((value) => value.toLowerCase().includes(q)))
    );
    return newestFirst ? matching.reverse() : matching;
  }, [sortedStories, search, newestFirst, categoryFilter, timeline.categories]);

  const activeCheck = reviewChecks.find((check) => check.id === reviewFilter);
  const filteredStories = activeCheck ? baseStories.filter(activeCheck.missing) : baseStories;

  const selectedVisible = filteredStories.filter((story) => picked.includes(story.id)).map((story) => story.id);
  const clearSelection = () => { setPicked([]); setConfirmBulkDelete(false); };

  const replacementPreview = useMemo(() => {
    if (!bulk || !replaceOpen || !findText.trim() || findText === replacement) return [];
    const selected = new Set(picked);
    return filteredStories.flatMap((story) => {
      if (!selected.has(story.id) || !story[textField].includes(findText)) return [];
      const updated = replaceStoryText(story, textField, findText, replacement);
      return [{ story, updated, blocked: updated === story }];
    });
  }, [bulk, replaceOpen, findText, replacement, picked, filteredStories, textField]);
  const replaceCount = replacementPreview.filter(({ blocked }) => !blocked).length;

  const activeStory = useMemo(
    () => sortedStories.find((s) => s.id === selectedStoryId) ?? null,
    [sortedStories, selectedStoryId]
  );

  const activeIndex = activeStory
    ? sortedStories.findIndex((s) => s.id === activeStory.id)
    : -1;

  const createStory = (continueAdding: boolean) => {
    if (multi) {
      if (!parsed.length || parsed.some(row => row.error)) return;
      const batch: Story[] = parsed.map(row => ({
        id: 'st_' + crypto.randomUUID(), timelineId:timeline.id, authorId:currentUserId,
        title:row.title, intro:'', body:'', startDate:row.date!, endDate:null, sortKey:dateToDecimalYear(row.date!),
        categoryId:newCategory, tags:[], link:'', media:[],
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

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (bulk || filteredStories.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex((prev) => Math.min(filteredStories.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredStories[focusedIndex];
      if (target) {
        onSelectStory(target.id);
        onFocusStoryDate(target.sortKey);
      }
    }
  };

  // --- CREATE NEW STORY VIEW ---
  if (isCreating) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setIsCreating(false)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-neutral-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Все события
          </button>

        </div>

        <div className="creation-mode">
          <button type="button" aria-pressed={!multi} onClick={()=>setMulti(false)}>Одно событие</button>
          <button type="button" aria-pressed={multi} onClick={()=>setMulti(true)}>Вставить список</button>
        </div>

        <form onSubmit={(event) => { event.preventDefault(); createStory(false); }} className="space-y-4">
          {multi ? <>
            <label htmlFor="paste-list" className="text-neutral-700 text-sm">По одному событию на строку</label>
            <textarea id="paste-list" autoFocus rows={6} value={lines} onChange={e=>setLines(e.target.value)}
              placeholder={'1957 — Первый спутник\n12 апреля 1961 — Полёт Гагарина'}
              className="mt-2 w-full bg-white rounded-lg border border-neutral-300 p-3 text-sm"/>
            <p className="text-xs leading-relaxed text-neutral-500">Можно вставить два столбца из таблицы. Сначала дата или год, затем название.</p>
            {!!parsed.length && <ol className="max-h-48 overflow-auto lenta-scroll text-xs divide-y divide-neutral-200" aria-label="Предпросмотр списка">
              {parsed.map(row=><li key={row.number} className="py-2 break-words">
                {row.error ? <span className="text-rose-600">Строка {row.number} · {row.error}</span> :
                  <><b className="text-blue-700">{formatTimelineDate(row.date!)}</b> · {row.title}</>}
              </li>)}
            </ol>}
          </> : <>
          {lastAddedTitle && <p role="status" className="rounded-md bg-emerald-50 p-2 text-xs text-emerald-800">Добавлено: «{lastAddedTitle}». Дата и категория сохранены для следующего события.</p>}
          <div>
            <label htmlFor="new-story-title" className="block text-xs font-semibold text-neutral-700 mb-1">
              Название события *
            </label>
            <input
              id="new-story-title"
              ref={newTitleRef} maxLength={200}
              type="text"
              value={newTitle}
              onChange={(e) => {
                setNewTitle(e.target.value);
                if (createError) setCreateError('');
              }}
              placeholder="Например: Выход в открытый космос"
              autoFocus
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
            />
            {createError && <p className="mt-1 text-xs font-medium text-rose-600">{createError}</p>}
          </div>

          <DateFieldGroup
            label="Когда это произошло"
            value={newDate}
            onChange={date => {setNewDate(date);setCreateError('');}}
          />
          </>}

          {timeline.categories.length > 0 && <div>
            <label htmlFor="new-story-category" className="mb-1 block text-xs font-semibold text-neutral-700">Категория</label>
            <select id="new-story-category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900">
              <option value="">Без категории</option>
              {timeline.categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}
            </select>
          </div>}

          <button
            type="submit" disabled={multi && (!parsed.length || parsed.some(row=>row.error))}
            className="w-full disabled:opacity-50 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
          >
            {multi ? `Добавить события · ${parsed.length}` : 'Добавить на временную шкалу'}
          </button>
          {!multi && <button type="button" onClick={() => createStory(true)} className="w-full rounded-lg border border-blue-300 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">
            Добавить и создать ещё
          </button>}
        </form>
      </div>
    );
  }

  // --- EDIT EXISTING STORY VIEW ---
  if (activeStory) {
    const duplicateStory = () => {
      const suffix = ' (копия)';
      const copy: Story = {
        ...activeStory,
        id: `st_${crypto.randomUUID()}`,
        title: `${activeStory.title.slice(0, 200 - suffix.length)}${suffix}`,
        authorId: currentUserId,
        startDate: { ...activeStory.startDate },
        endDate: activeStory.endDate ? { ...activeStory.endDate } : null,
        tags: [...activeStory.tags],
        media: activeStory.media.map((item) => ({ ...item, id: `m_${crypto.randomUUID()}` })),
      };
      onAddStory(copy);
      onSelectStory(copy.id);
      onFocusStoryDate(copy.sortKey);
    };

    const updateField = (patch: Partial<Story>) => {
      const next: Story = { ...activeStory, ...patch };
      next.sortKey = dateToDecimalYear(next.startDate);
      onUpdateStory(next);
    };

    const addMediaItem = () => {
      const maxIndex = activeStory.media.reduce((acc, m) => Math.max(acc, m.index), 0);
      const item: MediaItem = {
        id: `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        type: 'image',
        url: '',
        caption: '',
        credit: '',
        index: maxIndex + 1,
      };
      updateField({ media: [...activeStory.media, item] });
    };

    const updateMediaItem = (id: string, patch: Partial<MediaItem>) => {
      updateField({
        media: activeStory.media.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      });
    };

    const removeMediaItem = (id: string) => {
      updateField({
        media: activeStory.media.filter((m) => m.id !== id),
      });
    };

    return (
      <div className="space-y-5">
        {/* Top bar: Все события + Prev/Next arrows + Add Story */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-200">
          <button
            type="button"
            onClick={() => onSelectStory(null)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 hover:text-neutral-950 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Все события
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => {
                const prev = sortedStories[activeIndex - 1];
                if (prev) {
                  onSelectStory(prev.id);
                  onFocusStoryDate(prev.sortKey);
                }
              }}
              aria-label="Предыдущая история в списке"
              className="flex h-7 w-7 items-center justify-center rounded border border-neutral-200 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={activeIndex < 0 || activeIndex >= sortedStories.length - 1}
              onClick={() => {
                const next = sortedStories[activeIndex + 1];
                if (next) {
                  onSelectStory(next.id);
                  onFocusStoryDate(next.sortKey);
                }
              }}
              aria-label="Следующая история в списке"
              className="flex h-7 w-7 items-center justify-center rounded border border-neutral-200 text-neutral-600 hover:bg-neutral-100 disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

          </div>
        </div>

        <button type="button" onClick={duplicateStory} className="inline-flex items-center gap-1.5 self-start rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100">
          <Copy size={14} /> Дублировать событие
        </button>

        {timeline.categories.some((category) => category.id === activeStory.categoryId) && <div className="rounded-lg border border-neutral-200 p-3 text-xs text-neutral-800">
          <button type="button" className="inline-flex items-center gap-2 font-semibold text-blue-700" aria-expanded={groupDraft?.storyId === activeStory.id} onClick={() => {
            const name = activeStory.groupName || '';
            setGroupDraft(groupDraft?.storyId === activeStory.id ? null : { storyId: activeStory.id, name,
              ids: name ? sortedStories.filter((story) => story.categoryId === activeStory.categoryId && story.groupName === name).map((story) => story.id) : [activeStory.id] });
          }}><Folder size={15} /> {activeStory.groupName || 'Объединить в группу'}</button>
          {groupDraft?.storyId === activeStory.id && <div className="mt-2 space-y-2">
            <label className="block font-semibold">Название группы
              <input value={groupDraft.name} maxLength={80} onChange={(e) => setGroupDraft({ ...groupDraft, name: e.target.value })}
                placeholder="Например: Северная война" className="mt-1 w-full rounded border border-neutral-300 px-2 py-1.5" />
            </label>
            <p>Выберите события из этой категории. События из другой группы будут перенесены.</p>
            <div className="max-h-44 space-y-1 overflow-auto">
              {sortedStories.filter((story) => story.categoryId === activeStory.categoryId).map((story) => <label key={story.id} className="flex items-start gap-2">
                <input type="checkbox" checked={groupDraft.ids.includes(story.id)} onChange={(e) => setGroupDraft({ ...groupDraft, ids: e.target.checked ? [...groupDraft.ids, story.id] : groupDraft.ids.filter((id) => id !== story.id) })} />
                <span>{story.title}{story.groupName && story.groupName !== activeStory.groupName ? ` · ${story.groupName}` : ''}</span>
              </label>)}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={!normalizeStoryGroup(groupDraft.name) || !groupDraft.ids.length} className="rounded bg-blue-600 px-2 py-1 text-white disabled:opacity-40" onClick={() => {
                const removed = activeStory.groupName ? sortedStories.filter((story) => story.categoryId === activeStory.categoryId && story.groupName === activeStory.groupName && !groupDraft.ids.includes(story.id)).map((story) => story.id) : [];
                onGroupStories(activeStory.categoryId, groupDraft.ids, groupDraft.name, removed);
                setGroupDraft(null);
              }}>Применить группу</button>
              {activeStory.groupName && <button type="button" className="text-blue-700" onClick={() => { onGroupStories(activeStory.categoryId, [activeStory.id], ''); setGroupDraft(null); }}>Убрать это событие из группы</button>}
            </div>
          </div>}
        </div>}

        {/* Title */}
        <div>
          <label htmlFor="edit-story-title" className="block text-xs font-semibold text-neutral-700 mb-1">
            Заголовок
          </label>
          <input
            id="edit-story-title" maxLength={200}
            type="text"
            value={activeStory.title}
            onChange={(e) => updateField({ title: e.target.value })}
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-neutral-900 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Start Date */}
        <DateFieldGroup
          key={`${activeStory.id}:start`}
          label="Дата начала"
          value={activeStory.startDate}
          onChange={(nextDate) => {
            updateField({ startDate: nextDate });
            onFocusStoryDate(dateToDecimalYear(nextDate));
          }}
          allowTimeAndFormat
        />

        {/* End Date Toggle */}
        <div className="pt-1">
          {!activeStory.endDate ? (
            <button
              type="button"
              onClick={() =>
                updateField({
                  endDate: { ...activeStory.startDate, year: activeStory.startDate.year + 1 },
                })
              }
              className="text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              + Добавить дату окончания
            </button>
          ) : (
            <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-neutral-700">Промежуток времени</span>
                <button
                  type="button"
                  onClick={() => updateField({ endDate: null })}
                  className="text-xs font-medium text-rose-600 hover:text-rose-800"
                >
                  Убрать дату окончания
                </button>
              </div>
              <DateFieldGroup
                key={`${activeStory.id}:end`}
                label="Дата окончания"
                value={activeStory.endDate}
                onChange={(nextEnd) => updateField({ endDate: nextEnd })}
                compact
              />
            </div>
          )}
        </div>

        {/* Introduction */}
        <div>
          <label htmlFor="edit-story-intro" className="block text-xs font-semibold text-neutral-700 mb-1">
            Введение
          </label>
          <textarea
            id="edit-story-intro"
            rows={3}
            value={activeStory.intro}
            onChange={(e) => updateField({ intro: e.target.value })}
            placeholder="Краткое описание события (отображается на карточке и в начале окна истории)"
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs leading-relaxed text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Category */}
        <div>
          <label htmlFor="edit-story-cat" className="block text-xs font-semibold text-neutral-700 mb-1">
            Категория
          </label>
          <select
            id="edit-story-cat"
            value={activeStory.categoryId}
            onChange={(e) => updateField({ categoryId: e.target.value, ...(activeStory.groupName ? { groupName: '' } : {}) })}
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="">Без категории</option>
            {timeline.categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.title}
              </option>
            ))}
          </select>
        </div>

        {/* Media: Images, Video & Audio */}
        <div className="space-y-3 border-t border-neutral-200 pt-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-neutral-900">Изображения, видео и звук</h4>
          </div>

          {activeStory.media.map((media) => (
            <div
              key={media.id}
              className="space-y-2.5 rounded-lg border border-neutral-200 bg-neutral-50 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <select
                    value={media.type}
                    onChange={(e) =>
                      updateMediaItem(media.id, { type: e.target.value as MediaType })
                    }
                    aria-label="Тип медиа"
                    className="rounded border border-neutral-300 bg-white px-2 py-1 text-xs font-medium text-neutral-800"
                  >
                    <option value="image">Изображение</option>
                    <option value="video">Видео (YouTube / Vimeo / AVI)</option>
                    <option value="audio">Звук (MP3 / OGG)</option>
                  </select>

                  <div className="flex items-center gap-1">
                    <label className="text-[11px] text-neutral-500">Индекс:</label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={media.index}
                      onChange={(e) =>
                        updateMediaItem(media.id, { index: Number(e.target.value) || 1 })
                      }
                      aria-label="Индекс порядка медиа"
                      className="w-12 rounded border border-neutral-300 bg-white px-1.5 py-1 text-xs font-timeline-mono text-neutral-900"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => removeMediaItem(media.id)}
                  aria-label="Удалить медиафайл"
                  className="text-neutral-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* URL + Gallery Picker Button (matches screenshot!) */}
              <div className="flex items-center gap-1.5">
                {media.type === 'image' && (
                  <button
                    type="button"
                    onClick={() => setGalleryTargetMediaId(media.id)}
                    title="Выбрать изображение из галереи"
                    aria-label="Выбрать изображение из галереи"
                    className="flex h-8 w-9 shrink-0 items-center justify-center rounded-md border border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-100"
                  >
                    <ImageIcon className="h-4 w-4" />
                  </button>
                )}
                {media.type === 'video' && (
                  <span className="flex h-8 w-9 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-500">
                    <Film className="h-4 w-4" />
                  </span>
                )}
                {media.type === 'audio' && (
                  <span className="flex h-8 w-9 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-500">
                    <Music className="h-4 w-4" />
                  </span>
                )}
                <input
                  type="text"
                  value={media.url}
                  onChange={(e) => updateMediaItem(media.id, { url: e.target.value })}
                  placeholder={
                    media.type === 'image'
                      ? 'Веб-адрес изображения (https://...)'
                      : media.type === 'video'
                      ? 'Ссылка на YouTube, Vimeo или .mp4/.avi'
                      : 'Ссылка на аудиофайл (.mp3, .ogg)'
                  }
                  className="min-w-0 flex-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <input
                type="text"
                value={media.caption}
                onChange={(e) => updateMediaItem(media.id, { caption: e.target.value })}
                placeholder="Подпись к медиафайлу"
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
              />
            </div>
          ))}

          <button
            type="button"
            onClick={addMediaItem}
            className="w-full rounded-lg border border-dashed border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-blue-600 hover:border-blue-400 hover:bg-blue-50/40 transition-colors"
          >
            + Добавить изображение, видео или звук
          </button>
          <p className="text-[11px] text-neutral-500">
            Параметр «Индекс» задаёт порядок: изображение с наименьшим номером становится основной обложкой статьи.
          </p>
        </div>

        {/* Tags & Web Link */}
        <div className="grid grid-cols-1 gap-3 border-t border-neutral-200 pt-4">
          <div>
            <label htmlFor="edit-story-tags" className="block text-xs font-semibold text-neutral-700 mb-1">
              Теги (через запятую)
            </label>
            <input
              id="edit-story-tags"
              type="text"
              value={activeStory.tags.join(', ')}
              onChange={(e) =>
                updateField({
                  tags: e.target.value
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean),
                })
              }
              placeholder="космос, история, наука"
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-story-link" className="block text-xs font-semibold text-neutral-700 mb-1">
              Веб-ссылка (источник)
            </label>
            <input
              id="edit-story-link"
              type="url"
              value={activeStory.link}
              onChange={(e) => updateField({ link: e.target.value })}
              placeholder="https://example.com/article"
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Extended Story Text */}
        <div>
          <label htmlFor="edit-story-body" className="block text-xs font-semibold text-neutral-700 mb-1">
            Подробный текст статьи
          </label>
          <textarea
            id="edit-story-body"
            rows={5}
            value={activeStory.body}
            onChange={(e) => updateField({ body: e.target.value })}
            placeholder="Подробный рассказ. Используйте пустую строку между абзацами. Для ссылки напишите [текст](https://example.com)."
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs leading-relaxed text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Delete Story with safe inline confirmation */}
        <div className="border-t border-neutral-200 pt-4">
          {confirmDeleteId === activeStory.id ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
              <p className="text-xs font-semibold text-rose-800">
                Удалить событие «{activeStory.title}»?
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteStory(activeStory.id);
                    setConfirmDeleteId(null);
                    onSelectStory(null);
                  }}
                  className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Да, удалить
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  Отмена
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(activeStory.id)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Удалить событие
            </button>
          )}
        </div>

        {galleryTargetMediaId && (
          <ImagePickerPopover
            onSelect={(url) => updateMediaItem(galleryTargetMediaId, { url })}
            onClose={() => setGalleryTargetMediaId(null)}
          />
        )}
      </div>
    );
  }

  // --- STORIES LIST VIEW ---
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium text-neutral-500 truncate max-w-[160px]">
            {timeline.title}
          </p>
          <h3 className="text-lg font-bold text-neutral-950">Управление событиями</h3>
        </div>

      </div>

      {/* Find Story Search Input */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-neutral-400" />
        <label htmlFor="find-story-input" className="sr-only">
          Найти историю
        </label>
        <input
          id="find-story-input"
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            clearSelection();
            setFocusedIndex(0);
          }}
          placeholder="Найти событие по названию или году…"
          className="w-full rounded-lg border border-neutral-300 bg-white py-2 pr-3 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-700">
        <select aria-label="Фильтр по категории" className="min-w-0 max-w-full rounded border border-neutral-300 bg-white p-1.5" value={categoryFilter === null ? 'all' : `cat:${categoryFilter}`}
          onChange={(e) => { setCategoryFilter(e.target.value === 'all' ? null : e.target.value.slice(4)); clearSelection(); setFocusedIndex(0); }}>
          <option value="all">Все категории</option><option value="cat:">Без категории</option>
          {timeline.categories.map((category) => <option key={category.id} value={`cat:${category.id}`}>{category.title}</option>)}
        </select>
        <button type="button" aria-pressed={newestFirst} className="rounded border border-neutral-300 px-2 py-1.5" onClick={() => { setNewestFirst(!newestFirst); setFocusedIndex(0); }}>
          {newestFirst ? 'Сначала поздние' : 'Сначала ранние'}
        </button>
        <button type="button" aria-pressed={bulk} className="rounded border border-blue-300 px-2 py-1.5 text-blue-700" onClick={() => { setBulk(!bulk); clearSelection(); setBulkCategory(null); setBulkTags(''); }}>{bulk ? 'Выйти из выбора' : 'Выбрать несколько'}</button>
      </div>
      <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 text-xs text-neutral-700">
        <button type="button" className="font-semibold text-blue-700" aria-expanded={reviewOpen} onClick={() => {
          setReviewOpen(!reviewOpen);
          if (reviewOpen) { setReviewFilter(null); clearSelection(); setFocusedIndex(0); }
        }}>Проверка заполнения{activeCheck ? ` · ${activeCheck.label.toLowerCase()}` : ''}</button>
        {reviewOpen && <div className="mt-2 space-y-2">
          <p>Найдите карточки, которые стоит дополнить. Проверка учитывает поиск и категорию.</p>
          <div className="flex flex-wrap gap-1.5">
            {reviewChecks.map((check) => <button key={check.id} type="button" aria-pressed={reviewFilter === check.id}
              className={`rounded border px-2 py-1 ${reviewFilter === check.id ? 'border-blue-500 bg-blue-100 text-blue-900' : 'border-neutral-300 bg-white'}`}
              onClick={() => { setReviewFilter(reviewFilter === check.id ? null : check.id); clearSelection(); setFocusedIndex(0); }}>
              {check.label}: {baseStories.filter(check.missing).length}
            </button>)}
          </div>
          <p role="status">Показано: {filteredStories.length} из {baseStories.length}</p>
        </div>}
      </div>
      {bulk && <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-2.5 text-xs text-neutral-800">
        <div className="flex flex-wrap items-center gap-2"><span role="status">Выбрано: {selectedVisible.length}</span>
          <button type="button" className="text-blue-700" onClick={() => { setPicked(filteredStories.map((story) => story.id)); setConfirmBulkDelete(false); }}>Выбрать найденные</button>
          <button type="button" className="text-blue-700" onClick={clearSelection}>Снять выбор</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Категория для переноса" className="min-w-0 max-w-full rounded border border-neutral-300 bg-white p-1.5" value={bulkCategory === null ? 'none' : `cat:${bulkCategory}`} onChange={(e) => setBulkCategory(e.target.value === 'none' ? null : e.target.value.slice(4))}>
            <option value="none" disabled>Категория для переноса</option><option value="cat:">Без категории</option>
            {timeline.categories.map((category) => <option key={category.id} value={`cat:${category.id}`}>{category.title}</option>)}
          </select>
          <button type="button" className="rounded bg-blue-600 px-2 py-1.5 text-white disabled:opacity-40" disabled={bulkCategory === null || !selectedVisible.length}
            onClick={() => { if (bulkCategory === null) return; onBulkStories(selectedVisible, bulkCategory); clearSelection(); }}>Перенести</button>
          <button type="button" className="text-rose-700 disabled:opacity-40" disabled={!selectedVisible.length} onClick={() => setConfirmBulkDelete(true)}>Удалить…</button>
        </div>
        <div className="space-y-1 border-t border-blue-200 pt-2">
          <label htmlFor="bulk-story-tags" className="block font-semibold">Теги выбранных событий</label>
          <div className="flex flex-wrap gap-1.5">
            <input id="bulk-story-tags" value={bulkTags} onChange={(event) => setBulkTags(event.currentTarget.value)}
              maxLength={650} placeholder="Например: флот, XVIII век" className="min-w-0 flex-1 rounded border border-neutral-300 bg-white p-1.5" />
            {([false, true] as const).map((remove) => <button key={String(remove)} type="button"
              className="rounded border border-blue-300 px-2 py-1 text-blue-800 disabled:opacity-40"
              disabled={!selectedVisible.length || !parseStoryTags(bulkTags).length}
              onClick={() => { onBulkTags(selectedVisible, parseStoryTags(bulkTags), remove); setBulkTags(''); clearSelection(); }}>
              {remove ? 'Убрать теги' : 'Добавить теги'}
            </button>)}
          </div>
          <p className="text-neutral-600">Разделяйте теги запятыми. Максимум 15 тегов на событие; существующие теги сохраняются при добавлении.</p>
        </div>
        <div className="space-y-2 border-t border-blue-200 pt-2">
          <button type="button" className="font-semibold text-blue-700" aria-expanded={replaceOpen} onClick={() => { setReplaceOpen(!replaceOpen); setReplaceStatus(''); }}>Найти и заменить текст</button>
          {replaceOpen && <div className="space-y-2">
            <p>Только в выбранных событиях. Поиск точный, с учётом регистра.</p>
            <label className="block">Поле <select value={textField} onChange={(event) => { setTextField(event.currentTarget.value as StoryTextField); setReplaceStatus(''); }} className="ml-1 rounded border border-neutral-300 bg-white p-1">
              <option value="title">Заголовок</option><option value="intro">Краткое описание</option><option value="body">Подробный текст</option>
            </select></label>
            <label className="block">Найти<input className="mt-1 w-full rounded border border-neutral-300 bg-white p-1.5" value={findText} onChange={(event) => { setFindText(event.currentTarget.value); setReplaceStatus(''); }} /></label>
            <label className="block">Заменить на<input className="mt-1 w-full rounded border border-neutral-300 bg-white p-1.5" value={replacement} onChange={(event) => { setReplacement(event.currentTarget.value); setReplaceStatus(''); }} /></label>
            <p role="status">{replaceStatus || `Изменится событий: ${replaceCount}.`}{replacementPreview.length > replaceCount && ` Пропущено: ${replacementPreview.length - replaceCount} (пустой заголовок или превышение длины).`}</p>
            {replacementPreview.filter(({ blocked }) => !blocked).slice(0, 3).map(({ story, updated }) => <div key={story.id} className="space-y-0.5 break-words rounded bg-white p-2">
              <p className="font-semibold">{story.title}</p>
              <p>Было: {textExcerpt(story[textField], story[textField].indexOf(findText), findText.length)}</p>
              <p>Стало: {textExcerpt(updated[textField], story[textField].indexOf(findText), replacement.length)}</p>
            </div>)}
            <button type="button" className="rounded bg-blue-600 px-2 py-1.5 text-white disabled:opacity-40" disabled={!replaceCount} onClick={() => {
              onReplaceStoryText(replacementPreview.filter(({ blocked }) => !blocked).map(({ story }) => story.id), textField, findText, replacement);
              setReplaceStatus(`Обновлено событий: ${replaceCount}.`);
              setFindText('');
              setReplacement('');
              clearSelection();
            }}>Применить замену</button>
          </div>}
        </div>
        {confirmBulkDelete && selectedVisible.length > 0 && <div className="flex flex-wrap items-center gap-2 rounded border border-rose-200 bg-rose-50 p-2">
          <span>Удалить выбранные события ({selectedVisible.length})?</span>
          <button type="button" className="rounded bg-rose-700 px-2 py-1 text-white" onClick={() => { onBulkStories(selectedVisible, null); clearSelection(); }}>Да, удалить</button>
          <button type="button" onClick={() => setConfirmBulkDelete(false)}>Отмена</button>
        </div>}
      </div>}

      {/* Keyboard-Accessible Story List */}
      <div
        tabIndex={0}
        onKeyDown={handleListKeyDown}
        aria-label="Список историй временной шкалы (используйте стрелки вверх и вниз и Enter)"
        className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {filteredStories.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-xs font-semibold text-neutral-700">Истории не найдены</p>
            <p className="mt-1 text-[11px] text-neutral-500">
              Измените запрос или добавьте событие с помощью кнопки «+ Событие».
            </p>
          </div>
        ) : (
          filteredStories.map((story, idx) => {
            const cat = timeline.categories.find((c) => c.id === story.categoryId);
            if (bulk) return <label key={story.id} className="flex cursor-pointer items-start gap-2 px-3 py-2.5 hover:bg-blue-50">
              <input type="checkbox" className="mt-0.5" checked={picked.includes(story.id)} onChange={(e) => {
                const checked = e.currentTarget.checked;
                setPicked((prev) => checked ? [...prev, story.id] : prev.filter((id) => id !== story.id)); setConfirmBulkDelete(false);
              }} />
              <span className="min-w-0 text-xs font-semibold text-neutral-900">{story.title}
                <small className="block font-normal text-neutral-600">{formatTimelineDate(story.startDate, timeline.settings.dateFormat)}{cat ? ` · ${cat.title}` : ''}{story.groupName ? ` · ${story.groupName}` : ''}</small>
              </span>
            </label>;
            const isFocused = idx === focusedIndex;
            return (
              <button
                key={story.id}
                type="button"
                onClick={() => {
                  onSelectStory(story.id);
                  onFocusStoryDate(story.sortKey);
                }}
                onMouseEnter={() => setFocusedIndex(idx)}
                className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors ${
                  isFocused ? 'bg-blue-50/70' : 'hover:bg-neutral-50'
                }`}
              >
                <span
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: cat?.color || timeline.look.primaryColor }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-neutral-900 truncate">{story.title}</p>
                  <p className="mt-0.5 text-[11px] font-timeline-mono text-neutral-500">
                    {formatTimelineDate(story.startDate, timeline.settings.dateFormat)}
                    {cat ? ` · ${cat.title}` : ''}
                    {story.groupName ? ` · ${story.groupName}` : ''}
                  </p>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-neutral-300" />
              </button>
            );
          })
        )}
      </div>

      <p className="text-[11px] text-neutral-500">
        {bulk ? 'Действия применяются только к отмеченным событиям из текущего списка. При переносе в другую категорию событие выходит из прежней группы.' : 'Подсказка: клавиша Tab открывает список, стрелки ↑ / ↓ перемещают выбор, Enter открывает историю.'}
      </p>
    </div>
  );
};
