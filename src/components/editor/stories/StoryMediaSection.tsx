import { useState } from 'react';
import { Film, Image as ImageIcon, Music, Trash2 } from 'lucide-react';
import type { MediaItem, MediaType, Story } from '../../../types/timeline';
import { ImagePickerPopover } from '../ImagePickerPopover';

export function StoryMediaSection({
  activeStory,
  updateField,
}: {
  activeStory: Story;
  updateField: (patch: Partial<Story>) => void;
}) {
  const [galleryTargetMediaId, setGalleryTargetMediaId] = useState<string | null>(null);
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
    <>
      {' '}
      {/* Media: Images, Video & Audio */}
      <div className="space-y-3 border-t border-neutral-200 pt-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-neutral-900">Изображения, видео и звук</h4>
        </div>

        {activeStory.media.map((media) => (
          <div key={media.id} className="space-y-2.5 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  value={media.type}
                  onChange={(e) => updateMediaItem(media.id, { type: e.target.value as MediaType })}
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
                    onChange={(e) => updateMediaItem(media.id, { index: Number(e.target.value) || 1 })}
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
      {galleryTargetMediaId && (
        <ImagePickerPopover
          onSelect={(url) => updateMediaItem(galleryTargetMediaId, { url })}
          onClose={() => setGalleryTargetMediaId(null)}
        />
      )}
    </>
  );
}
