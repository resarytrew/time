import { lazy, Suspense, useState } from 'react';
import { useLive, EditingPeers } from '../../../features/timeline-sharing/Live';
import { useSharedStory } from '../../../features/timeline-sharing/useSharedStory';
import { ProcessSelect } from '../ProcessSelect';
import { copyStory } from '../../../utils/copyStory';
import { normalizeStoryGroup } from '../../../utils/storyGroups';
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, Folder, Trash2 } from 'lucide-react';
import type { Story } from '../../../types/timeline';
import { dateToDecimalYear } from '../../../utils/dateUtils';
import { StoryMediaSection } from './StoryMediaSection';
import { StoryDateSection } from './StoryDateSection';
import type { StoriesTabProps, StoryEditor } from './useStoryEditor';

const Comments = lazy(() =>
  import('../../../features/timeline-sharing/Comments').then(({ Comments }) => ({ default: Comments })),
);

export function StoryForm({ editor, props }: { editor: StoryEditor; props: StoriesTabProps }) {
  const live = useLive();
  const { sortedStories, activeStory, activeIndex } = editor;
  const {
    timeline,
    onSelectStory,
    onAddStory,
    onGroupStories,
    onUpdateStory,
    onDeleteStory,
    onFocusStoryDate,
    currentUserId,
  } = props;
  const [groupDraft, setGroupDraft] = useState<{ storyId: string; name: string; ids: string[] } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const shared = useSharedStory(activeStory ?? undefined, onUpdateStory);
  if (!activeStory) return null;
  const duplicateStory = () => {
    const copy = copyStory(activeStory, currentUserId);
    if (!onAddStory(copy)) return;
    onSelectStory(copy.id);
    onFocusStoryDate(copy.sortKey);
  };

  const updateField = (patch: Partial<Story>) => {
    const next: Story = { ...activeStory, ...patch };
    next.sortKey = dateToDecimalYear(next.startDate);
    onUpdateStory(next);
  };

  return (
    <div className="space-y-5" onFocus={(e) => shared.focus(e.target.id)} onBlur={shared.blur}>
      <EditingPeers id={activeStory.id} />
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
      <button
        type="button"
        onClick={duplicateStory}
        className="inline-flex items-center gap-1.5 self-start rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
      >
        <Copy size={14} /> Дублировать событие
      </button>
      <ProcessSelect
        timeline={timeline}
        value={activeStory.processId ?? ''}
        story={activeStory}
        onChange={(id) => updateField({ processId: id || undefined })}
        onOpen={props.onOpenProcesses}
      />
      {timeline.categories.some((category) => category.id === activeStory.categoryId) && (
        <div className="rounded-lg border border-neutral-200 p-3 text-xs text-neutral-800">
          <button
            type="button"
            className="inline-flex items-center gap-2 font-semibold text-blue-700"
            aria-expanded={groupDraft?.storyId === activeStory.id}
            onClick={() => {
              const name = activeStory.groupName || '';
              setGroupDraft(
                groupDraft?.storyId === activeStory.id
                  ? null
                  : {
                      storyId: activeStory.id,
                      name,
                      ids: name
                        ? sortedStories
                            .filter(
                              (story) =>
                                story.categoryId === activeStory.categoryId && story.groupName === name,
                            )
                            .map((story) => story.id)
                        : [activeStory.id],
                    },
              );
            }}
          >
            <Folder size={15} /> {activeStory.groupName || 'Объединить в группу'}
          </button>
          {groupDraft?.storyId === activeStory.id && (
            <div className="mt-2 space-y-2">
              <label className="block font-semibold">
                Название группы
                <input
                  value={groupDraft.name}
                  maxLength={80}
                  onChange={(e) => setGroupDraft({ ...groupDraft, name: e.target.value })}
                  placeholder="Например: Северная война"
                  className="mt-1 w-full rounded border border-neutral-300 px-2 py-1.5"
                />
              </label>
              <p>Выберите события из этой категории. События из другой группы будут перенесены.</p>
              <div className="max-h-44 space-y-1 overflow-auto">
                {sortedStories
                  .filter((story) => story.categoryId === activeStory.categoryId)
                  .map((story) => (
                    <label key={story.id} className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={groupDraft.ids.includes(story.id)}
                        onChange={(e) =>
                          setGroupDraft({
                            ...groupDraft,
                            ids: e.target.checked
                              ? [...groupDraft.ids, story.id]
                              : groupDraft.ids.filter((id) => id !== story.id),
                          })
                        }
                      />
                      <span>
                        {story.title}
                        {story.groupName && story.groupName !== activeStory.groupName
                          ? ` · ${story.groupName}`
                          : ''}
                      </span>
                    </label>
                  ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!normalizeStoryGroup(groupDraft.name) || !groupDraft.ids.length}
                  className="rounded bg-blue-600 px-2 py-1 text-white disabled:opacity-40"
                  onClick={() => {
                    const removed = activeStory.groupName
                      ? sortedStories
                          .filter(
                            (story) =>
                              story.categoryId === activeStory.categoryId &&
                              story.groupName === activeStory.groupName &&
                              !groupDraft.ids.includes(story.id),
                          )
                          .map((story) => story.id)
                      : [];
                    onGroupStories(activeStory.categoryId, groupDraft.ids, groupDraft.name, removed);
                    setGroupDraft(null);
                  }}
                >
                  Применить группу
                </button>
                {activeStory.groupName && (
                  <button
                    type="button"
                    className="text-blue-700"
                    onClick={() => {
                      onGroupStories(activeStory.categoryId, [activeStory.id], '');
                      setGroupDraft(null);
                    }}
                  >
                    Убрать это событие из группы
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      {/* Title */}
      <div>
        <label htmlFor="edit-story-title" className="block text-xs font-semibold text-neutral-700 mb-1">
          Заголовок
        </label>
        <input
          id="edit-story-title"
          maxLength={200}
          type="text"
          {...shared.bind('title')}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-neutral-900 focus:border-blue-500 focus:outline-none"
        />
      </div>
      <StoryDateSection
        activeStory={activeStory}
        updateField={updateField}
        onFocusStoryDate={onFocusStoryDate}
      />{' '}
      {/* Introduction */}
      <div>
        <label htmlFor="edit-story-intro" className="block text-xs font-semibold text-neutral-700 mb-1">
          Введение
        </label>
        <textarea
          id="edit-story-intro"
          rows={3}
          {...shared.bind('intro')}
          maxLength={1200}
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
          onChange={(e) =>
            updateField({ categoryId: e.target.value, ...(activeStory.groupName ? { groupName: '' } : {}) })
          }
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
      <StoryMediaSection activeStory={activeStory} updateField={updateField} /> {/* Tags & Web Link */}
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
          {...shared.bind('body')}
          maxLength={12000}
          placeholder="Подробный рассказ. Используйте пустую строку между абзацами. Для ссылки напишите [текст](https://example.com)."
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs leading-relaxed text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
        />
      </div>
      {live && (
        <Suspense fallback={null}>
          <Comments storyId={activeStory.id} />
        </Suspense>
      )}
      {/* Delete Story with safe inline confirmation */}
      <div className="border-t border-neutral-200 pt-4">
        {confirmDeleteId === activeStory.id ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
            <p className="text-xs font-semibold text-rose-800">Удалить событие «{activeStory.title}»?</p>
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
    </div>
  );
}
