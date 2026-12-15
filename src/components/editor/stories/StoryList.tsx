import { ChevronRight, Search } from 'lucide-react';
import { ProcessIcon } from '../../ProcessIcon';

import { formatTimelineDate } from '../../../utils/dateUtils';
import { StoryBulkActions } from './StoryBulkActions';
import type { StoriesTabProps, StoryEditor } from './useStoryEditor';

export function StoryList({ editor, props }: { editor: StoryEditor; props: StoriesTabProps }) {
  const {
    search,
    categoryFilter,
    reviewOpen,
    reviewFilter,
    newestFirst,
    bulk,
    picked,
    focusedIndex,
    baseStories,
    activeCheck,
    filteredStories,
    clearSelection,
    handleListKeyDown,
    setSearch,
    setCategoryFilter,
    setReviewOpen,
    setReviewFilter,
    setNewestFirst,
    setBulk,
    setPicked,
    setBulkTags,
    setBulkCategory,
    setConfirmBulkDelete,
    setFocusedIndex,
    reviewChecks,
  } = editor;
  const { timeline, onSelectStory, onFocusStoryDate } = props;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium text-neutral-500 truncate max-w-[160px]">{timeline.title}</p>
          <h3 className="text-lg font-bold text-neutral-950">Управление событиями</h3>
        </div>
      </div>

      <button className="proc-action" onClick={props.onOpenProcesses}>
        <ProcessIcon size={18} /> Процессы и события <ChevronRight className="ml-auto" size={16} />
      </button>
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
        <select
          aria-label="Фильтр по категории"
          className="min-w-0 max-w-full rounded border border-neutral-300 bg-white p-1.5"
          value={categoryFilter === null ? 'all' : `cat:${categoryFilter}`}
          onChange={(e) => {
            setCategoryFilter(e.target.value === 'all' ? null : e.target.value.slice(4));
            clearSelection();
            setFocusedIndex(0);
          }}
        >
          <option value="all">Все категории</option>
          <option value="cat:">Без категории</option>
          {timeline.categories.map((category) => (
            <option key={category.id} value={`cat:${category.id}`}>
              {category.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={newestFirst}
          className="rounded border border-neutral-300 px-2 py-1.5"
          onClick={() => {
            setNewestFirst(!newestFirst);
            setFocusedIndex(0);
          }}
        >
          {newestFirst ? 'Сначала поздние' : 'Сначала ранние'}
        </button>
        <button
          type="button"
          aria-pressed={bulk}
          className="rounded border border-blue-300 px-2 py-1.5 text-blue-700"
          onClick={() => {
            setBulk(!bulk);
            clearSelection();
            setBulkCategory(null);
            setBulkTags('');
          }}
        >
          {bulk ? 'Выйти из выбора' : 'Выбрать несколько'}
        </button>
      </div>
      <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 text-xs text-neutral-700">
        <button
          type="button"
          className="font-semibold text-blue-700"
          aria-expanded={reviewOpen}
          onClick={() => {
            setReviewOpen(!reviewOpen);
            if (reviewOpen) {
              setReviewFilter(null);
              clearSelection();
              setFocusedIndex(0);
            }
          }}
        >
          Проверка заполнения{activeCheck ? ` · ${activeCheck.label.toLowerCase()}` : ''}
        </button>
        {reviewOpen && (
          <div className="mt-2 space-y-2">
            <p>Найдите карточки, которые стоит дополнить. Проверка учитывает поиск и категорию.</p>
            <div className="flex flex-wrap gap-1.5">
              {reviewChecks.map((check) => (
                <button
                  key={check.id}
                  type="button"
                  aria-pressed={reviewFilter === check.id}
                  className={`rounded border px-2 py-1 ${reviewFilter === check.id ? 'border-blue-500 bg-blue-100 text-blue-900' : 'border-neutral-300 bg-white'}`}
                  onClick={() => {
                    setReviewFilter(reviewFilter === check.id ? null : check.id);
                    clearSelection();
                    setFocusedIndex(0);
                  }}
                >
                  {check.label}: {baseStories.filter(check.missing).length}
                </button>
              ))}
            </div>
            <p role="status">
              Показано: {filteredStories.length} из {baseStories.length}
            </p>
          </div>
        )}
      </div>
      <StoryBulkActions editor={editor} props={props} />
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
            if (bulk)
              return (
                <label key={story.id} className="flex cursor-pointer items-start gap-2 px-3 py-2.5 hover:bg-blue-50">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={picked.includes(story.id)}
                    onChange={(e) => {
                      const checked = e.currentTarget.checked;
                      setPicked((prev) => (checked ? [...prev, story.id] : prev.filter((id) => id !== story.id)));
                      setConfirmBulkDelete(false);
                    }}
                  />
                  <span className="min-w-0 text-xs font-semibold text-neutral-900">
                    {story.title}
                    <small className="block font-normal text-neutral-600">
                      {formatTimelineDate(story.startDate, timeline.settings.dateFormat)}
                      {cat ? ` · ${cat.title}` : ''}
                      {story.groupName ? ` · ${story.groupName}` : ''}
                    </small>
                  </span>
                </label>
              );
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
        {bulk
          ? 'Действия применяются только к отмеченным событиям из текущего списка. При переносе в другую категорию событие выходит из прежней группы.'
          : 'Подсказка: клавиша Tab открывает список, стрелки ↑ / ↓ перемещают выбор, Enter открывает историю.'}
      </p>
    </div>
  );
}
