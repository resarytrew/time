import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Music,
  Plus,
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
import { dateToDecimalYear, formatTimelineDate } from '../../utils/dateUtils';
import { DateFieldGroup } from './DateFieldGroup';
import { ImagePickerPopover } from './ImagePickerPopover';

interface StoriesTabProps {
  timeline: TimelineData;
  selectedStoryId: string | null;
  onSelectStory: (storyId: string | null) => void;
  onAddStory: (story: Story) => void;
  onUpdateStory: (story: Story) => void;
  onDeleteStory: (storyId: string) => void;
  onFocusStoryDate: (decimalYear: number) => void;
  currentUserId: string;
}

export const StoriesTab: React.FC<StoriesTabProps> = ({
  timeline,
  selectedStoryId,
  onSelectStory,
  onAddStory,
  onUpdateStory,
  onDeleteStory,
  onFocusStoryDate,
  currentUserId,
}) => {
  const [search, setSearch] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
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

  const sortedStories = useMemo(
    () => [...timeline.stories].sort((a, b) => a.sortKey - b.sortKey),
    [timeline.stories]
  );

  const filteredStories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedStories;
    return sortedStories.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        String(s.startDate.year).includes(q) ||
        s.intro.toLowerCase().includes(q)
    );
  }, [sortedStories, search]);

  const activeStory = useMemo(
    () => sortedStories.find((s) => s.id === selectedStoryId) ?? null,
    [sortedStories, selectedStoryId]
  );

  const activeIndex = activeStory
    ? sortedStories.findIndex((s) => s.id === activeStory.id)
    : -1;

  const handleOpenCreateForm = () => {
    setIsCreating(true);
    setCreateError('');
    setNewTitle('');
    setNewDate({
      year: Math.round((timeline.startYear + timeline.endYear) / 2),
      month: null,
      day: null,
      era: 'AD',
    });
    onSelectStory(null);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setCreateError('Введите заголовок истории.');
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
      categoryId: timeline.categories[0]?.id ?? '',
      tags: [],
      link: '',
      media: [],
    };
    onAddStory(story);
    onFocusStoryDate(sortKey);
    setIsCreating(false);
    setNewTitle('');
    onSelectStory(story.id);
  };

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (filteredStories.length === 0) return;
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
            Все истории
          </button>
          <span className="text-xs font-medium text-neutral-400">Новая история</span>
        </div>

        <h3 className="text-lg font-bold text-neutral-900">Добавить историю</h3>

        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label htmlFor="new-story-title" className="block text-xs font-semibold text-neutral-700 mb-1">
              Заголовок истории *
            </label>
            <input
              id="new-story-title"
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
            onChange={setNewDate}
          />

          <button
            type="submit"
            className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
          >
            Добавить на временную шкалу
          </button>
        </form>
      </div>
    );
  }

  // --- EDIT EXISTING STORY VIEW ---
  if (activeStory) {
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
        {/* Top bar: Все истории + Prev/Next arrows + Add Story */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-200">
          <button
            type="button"
            onClick={() => onSelectStory(null)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 hover:text-neutral-950 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Все истории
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
            <button
              type="button"
              onClick={handleOpenCreateForm}
              className="ml-1 inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Добавить историю
            </button>
          </div>
        </div>

        {/* Title */}
        <div>
          <label htmlFor="edit-story-title" className="block text-xs font-semibold text-neutral-700 mb-1">
            Заголовок
          </label>
          <input
            id="edit-story-title"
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
            onChange={(e) => updateField({ categoryId: e.target.value })}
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
                Удалить историю «{activeStory.title}»?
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
              Удалить историю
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
          <h3 className="text-lg font-bold text-neutral-950">Истории</h3>
        </div>
        <button
          type="button"
          onClick={handleOpenCreateForm}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Добавить историю
        </button>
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
            setFocusedIndex(0);
          }}
          placeholder="Найти историю по названию или году..."
          className="w-full rounded-lg border border-neutral-300 bg-white py-2 pr-3 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
        />
      </div>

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
              Измените поисковый запрос или нажмите «Добавить историю».
            </p>
          </div>
        ) : (
          filteredStories.map((story, idx) => {
            const cat = timeline.categories.find((c) => c.id === story.categoryId);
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
                  </p>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-neutral-300" />
              </button>
            );
          })
        )}
      </div>

      <p className="text-[11px] text-neutral-400">
        Подсказка: клавиша Tab открывает список, стрелки ↑ / ↓ перемещают выбор, Enter открывает историю.
      </p>
    </div>
  );
};
