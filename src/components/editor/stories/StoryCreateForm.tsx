import { useLive } from '../../../features/timeline-sharing/Live';
import { ProcessSelect } from '../ProcessSelect';
import { ArrowLeft } from 'lucide-react';
import { formatTimelineDate } from '../../../utils/dateUtils';
import { DateFieldGroup } from '../DateFieldGroup';
import type { StoriesTabProps, StoryEditor } from './useStoryEditor';

export function StoryCreateForm({ editor, props }: { editor: StoryEditor['creation']; props: StoriesTabProps }) {
  const {
    endDate,
    setEndDate,
    processId,
    setProcessId,
    multi,
    lines,
    parsed,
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
  } = editor;
  const { timeline } = props;
  const room = useLive()?.workspace.room;
  const review = room?.student && room.lesson.active && room.lesson.review;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (processId ? props.onOpenProcesses() : setIsCreating(false))}
          className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-neutral-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {processId ? 'К процессам' : 'Все события'}
        </button>
      </div>

      <div className="creation-mode">
        <button
          type="button"
          aria-pressed={!multi}
          onClick={() => {
            setMulti(false);
            setCreateError('');
          }}
        >
          Одно событие
        </button>
        <button
          type="button"
          aria-pressed={multi}
          onClick={() => {
            setMulti(true);
            setCreateError('');
          }}
        >
          Вставить список
        </button>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          createStory(false);
        }}
        className="space-y-4"
      >
        <ProcessSelect
          timeline={timeline}
          value={processId}
          onChange={(id) => {
            setProcessId(id);
            setCreateError('');
            const parent = timeline.processes.find((p) => p.id === id);
            if (parent) setNewCategory(parent.categoryId);
          }}
        />
        {multi ? (
          <>
            <label htmlFor="paste-list" className="text-neutral-700 text-sm">
              По одному событию на строку
            </label>
            <textarea
              id="paste-list"
              autoFocus
              rows={6}
              value={lines}
              onChange={(e) => {
                setLines(e.target.value);
                setCreateError('');
              }}
              placeholder={'1957 — Первый спутник\n12 апреля 1961 — Полёт Гагарина'}
              className="mt-2 w-full bg-white rounded-lg border border-neutral-300 p-3 text-sm"
            />
            <p className="text-xs leading-relaxed text-neutral-500">
              Можно вставить два столбца из таблицы. Сначала дата или год, затем название.
            </p>
            {!!parsed.length && (
              <ol
                className="max-h-48 overflow-auto lenta-scroll text-xs divide-y divide-neutral-200"
                aria-label="Предпросмотр списка"
              >
                {parsed.map((row) => (
                  <li key={row.number} className="py-2 break-words">
                    {row.error ? (
                      <span className="text-rose-600">
                        Строка {row.number} · {row.error}
                      </span>
                    ) : (
                      <>
                        <b className="text-blue-700">{formatTimelineDate(row.date!)}</b> · {row.title}
                      </>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </>
        ) : (
          <>
            {lastAddedTitle && (
              <p role="status" className="rounded-md bg-emerald-50 p-2 text-xs text-emerald-800">
                Добавлено: «{lastAddedTitle}». Дата и категория сохранены для следующего события.
              </p>
            )}
            <div>
              <label htmlFor="new-story-title" className="block text-xs font-semibold text-neutral-700 mb-1">
                Название события *
              </label>
              <input
                id="new-story-title"
                ref={newTitleRef}
                maxLength={200}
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
            </div>

            <DateFieldGroup
              label="Когда это произошло"
              value={newDate}
              onChange={(date) => {
                setNewDate(date);
                setCreateError('');
              }}
            />
            {endDate && (
              <DateFieldGroup
                label="Окончание события"
                value={endDate}
                compact
                onChange={(date) => {
                  setEndDate(date);
                  setCreateError('');
                }}
              />
            )}
            <button
              type="button"
              className="text-blue-600 font-semibold"
              onClick={() => {
                setEndDate(endDate ? null : newDate);
                setCreateError('');
              }}
            >
              {endDate ? 'Убрать дату окончания' : '+ Добавить дату окончания'}
            </button>
          </>
        )}

        {timeline.categories.length > 0 && (
          <div>
            <label htmlFor="new-story-category" className="mb-1 block text-xs font-semibold text-neutral-700">
              Категория
            </label>
            <select
              id="new-story-category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900"
            >
              <option value="">Без категории</option>
              {timeline.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {createError && (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {createError}
          </p>
        )}
        <button
          type="submit"
          disabled={room?.sending || (multi && (!parsed.length || parsed.some((row) => row.error)))}
          className="w-full disabled:opacity-50 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
        >
          {review
            ? 'Отправить на проверку'
            : multi
              ? `Добавить события · ${parsed.length}`
              : 'Добавить на временную шкалу'}
        </button>
        {!multi && !review && (
          <button
            type="button"
            onClick={() => createStory(true)}
            className="w-full rounded-lg border border-blue-300 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
          >
            Добавить и создать ещё
          </button>
        )}
      </form>
    </div>
  );
}
