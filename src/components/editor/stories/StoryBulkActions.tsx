import { type StoryTextField } from '../../../utils/storyText';
import { parseStoryTags } from '../../../utils/storyTags';
import type { StoriesTabProps, StoryEditor } from './useStoryEditor';

function textExcerpt(text: string, position: number, length: number): string {
  const start = Math.max(0, position - 35);
  const end = Math.min(text.length, position + Math.min(length, 60) + 45);
  return `${start ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}

export function StoryBulkActions({ editor, props }: { editor: StoryEditor; props: StoriesTabProps }) {
  const {
    bulk,
    replaceOpen,
    textField,
    findText,
    replacement,
    replaceStatus,
    bulkTags,
    bulkCategory,
    confirmBulkDelete,
    filteredStories,
    selectedVisible,
    clearSelection,
    replacementPreview,
    replaceCount,
    setPicked,
    setReplaceOpen,
    setTextField,
    setFindText,
    setReplacement,
    setReplaceStatus,
    setBulkTags,
    setBulkCategory,
    setConfirmBulkDelete,
  } = editor;
  const { timeline, onReplaceStoryText, onBulkTags, onBulkStories } = props;
  return (
    <>
      {' '}
      {bulk && (
        <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-2.5 text-xs text-neutral-800">
          <div className="flex flex-wrap items-center gap-2">
            <span role="status">Выбрано: {selectedVisible.length}</span>
            <button
              type="button"
              className="text-blue-700"
              onClick={() => {
                setPicked(filteredStories.map((story) => story.id));
                setConfirmBulkDelete(false);
              }}
            >
              Выбрать найденные
            </button>
            <button type="button" className="text-blue-700" onClick={clearSelection}>
              Снять выбор
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Категория для переноса"
              className="min-w-0 max-w-full rounded border border-neutral-300 bg-white p-1.5"
              value={bulkCategory === null ? 'none' : `cat:${bulkCategory}`}
              onChange={(e) => setBulkCategory(e.target.value === 'none' ? null : e.target.value.slice(4))}
            >
              <option value="none" disabled>
                Категория для переноса
              </option>
              <option value="cat:">Без категории</option>
              {timeline.categories.map((category) => (
                <option key={category.id} value={`cat:${category.id}`}>
                  {category.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="rounded bg-blue-600 px-2 py-1.5 text-white disabled:opacity-40"
              disabled={bulkCategory === null || !selectedVisible.length}
              onClick={() => {
                if (bulkCategory === null) return;
                onBulkStories(selectedVisible, bulkCategory);
                clearSelection();
              }}
            >
              Перенести
            </button>
            <button
              type="button"
              className="text-rose-700 disabled:opacity-40"
              disabled={!selectedVisible.length}
              onClick={() => setConfirmBulkDelete(true)}
            >
              Удалить…
            </button>
          </div>
          <div className="space-y-1 border-t border-blue-200 pt-2">
            <label htmlFor="bulk-story-tags" className="block font-semibold">
              Теги выбранных событий
            </label>
            <div className="flex flex-wrap gap-1.5">
              <input
                id="bulk-story-tags"
                value={bulkTags}
                onChange={(event) => setBulkTags(event.currentTarget.value)}
                maxLength={650}
                placeholder="Например: флот, XVIII век"
                className="min-w-0 flex-1 rounded border border-neutral-300 bg-white p-1.5"
              />
              {([false, true] as const).map((remove) => (
                <button
                  key={String(remove)}
                  type="button"
                  className="rounded border border-blue-300 px-2 py-1 text-blue-800 disabled:opacity-40"
                  disabled={!selectedVisible.length || !parseStoryTags(bulkTags).length}
                  onClick={() => {
                    onBulkTags(selectedVisible, parseStoryTags(bulkTags), remove);
                    setBulkTags('');
                    clearSelection();
                  }}
                >
                  {remove ? 'Убрать теги' : 'Добавить теги'}
                </button>
              ))}
            </div>
            <p className="text-neutral-600">
              Разделяйте теги запятыми. Максимум 15 тегов на событие; существующие теги сохраняются при добавлении.
            </p>
          </div>
          <div className="space-y-2 border-t border-blue-200 pt-2">
            <button
              type="button"
              className="font-semibold text-blue-700"
              aria-expanded={replaceOpen}
              onClick={() => {
                setReplaceOpen(!replaceOpen);
                setReplaceStatus('');
              }}
            >
              Найти и заменить текст
            </button>
            {replaceOpen && (
              <div className="space-y-2">
                <p>Только в выбранных событиях. Поиск точный, с учётом регистра.</p>
                <label className="block">
                  Поле{' '}
                  <select
                    value={textField}
                    onChange={(event) => {
                      setTextField(event.currentTarget.value as StoryTextField);
                      setReplaceStatus('');
                    }}
                    className="ml-1 rounded border border-neutral-300 bg-white p-1"
                  >
                    <option value="title">Заголовок</option>
                    <option value="intro">Краткое описание</option>
                    <option value="body">Подробный текст</option>
                  </select>
                </label>
                <label className="block">
                  Найти
                  <input
                    className="mt-1 w-full rounded border border-neutral-300 bg-white p-1.5"
                    value={findText}
                    onChange={(event) => {
                      setFindText(event.currentTarget.value);
                      setReplaceStatus('');
                    }}
                  />
                </label>
                <label className="block">
                  Заменить на
                  <input
                    className="mt-1 w-full rounded border border-neutral-300 bg-white p-1.5"
                    value={replacement}
                    onChange={(event) => {
                      setReplacement(event.currentTarget.value);
                      setReplaceStatus('');
                    }}
                  />
                </label>
                <p role="status">
                  {replaceStatus || `Изменится событий: ${replaceCount}.`}
                  {replacementPreview.length > replaceCount &&
                    ` Пропущено: ${replacementPreview.length - replaceCount} (пустой заголовок или превышение длины).`}
                </p>
                {replacementPreview
                  .filter(({ blocked }) => !blocked)
                  .slice(0, 3)
                  .map(({ story, updated }) => (
                    <div key={story.id} className="space-y-0.5 break-words rounded bg-white p-2">
                      <p className="font-semibold">{story.title}</p>
                      <p>Было: {textExcerpt(story[textField], story[textField].indexOf(findText), findText.length)}</p>
                      <p>
                        Стало: {textExcerpt(updated[textField], story[textField].indexOf(findText), replacement.length)}
                      </p>
                    </div>
                  ))}
                <button
                  type="button"
                  className="rounded bg-blue-600 px-2 py-1.5 text-white disabled:opacity-40"
                  disabled={!replaceCount}
                  onClick={() => {
                    onReplaceStoryText(
                      replacementPreview.filter(({ blocked }) => !blocked).map(({ story }) => story.id),
                      textField,
                      findText,
                      replacement,
                    );
                    setReplaceStatus(`Обновлено событий: ${replaceCount}.`);
                    setFindText('');
                    setReplacement('');
                    clearSelection();
                  }}
                >
                  Применить замену
                </button>
              </div>
            )}
          </div>
          {confirmBulkDelete && selectedVisible.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded border border-rose-200 bg-rose-50 p-2">
              <span>Удалить выбранные события ({selectedVisible.length})?</span>
              <button
                type="button"
                className="rounded bg-rose-700 px-2 py-1 text-white"
                onClick={() => {
                  onBulkStories(selectedVisible, null);
                  clearSelection();
                }}
              >
                Да, удалить
              </button>
              <button type="button" onClick={() => setConfirmBulkDelete(false)}>
                Отмена
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
