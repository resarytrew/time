import { useRef, useState } from 'react';
import { ChevronDown, ImagePlus, Images, RotateCcw, X } from 'lucide-react';
import { getPrimaryImage } from '../../utils/mediaUtils';
import { posterDate } from '../../utils/posterLayout';
import { PhotoPicker, Thumbnail, type PhotoSources } from './PosterPhotoPicker';

type Props = PhotoSources & {
  images: ReadonlyMap<string, string>;
  onChange: (images: ReadonlyMap<string, string>) => void;
};

export function ChronologyEditor({ images, onChange, ...sources }: Props) {
  const [expanded, setExpanded] = useState(true);
  const [id, setId] = useState<string>();
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const stories = [...sources.timeline.stories].sort((a, b) => a.sortKey - b.sortKey);
  const active = stories.find((s) => s.id === id);
  const primary = active && getPrimaryImage(active.media)?.url;
  const canFill = stories.some((s) => !images.has(s.id) && getPrimaryImage(s.media));
  function back() {
    setId(undefined);
    if (active) requestAnimationFrame(() => buttons.current.get(active.id)?.focus());
  }
  function change(key: string, url?: string | null) {
    const next = new Map(images);
    if (url) next.set(key, url);
    else next.delete(key);
    onChange(next);
  }
  function fill() {
    const next = new Map(images);
    for (const s of stories) {
      const url = getPrimaryImage(s.media)?.url;
      if (url && !next.has(s.id)) next.set(s.id, url);
    }
    onChange(next);
  }
  return (
    <aside
      className="poster-edit"
      data-expanded={expanded}
      aria-label="Изображения событий"
      onKeyDown={(e) => {
        if (active && e.key === 'Escape') {
          e.preventDefault();
          back();
        }
      }}
    >
      {active ? (
        <PhotoPicker
          {...sources}
          heading={active.title}
          autoLabel={primary ? 'Фото события' : ''}
          selected={images.get(active.id)}
          onBack={back}
          onPick={(url) => {
            change(active.id, url === undefined ? primary : url);
            back();
          }}
        />
      ) : (
        <>
          <div className="poster-edit-head">
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              Фото событий <ChevronDown size={16} />
            </button>
            <button
              type="button"
              disabled={!images.size}
              onClick={() => onChange(new Map())}
              aria-label="Убрать все фото"
            >
              <RotateCcw size={15} />
              Сбросить
            </button>
          </div>
          {expanded && (
            <div className="poster-scroll chronology-list">
              {canFill && (
                <button
                  type="button"
                  className="poster-upload"
                  onClick={fill}
                  title="Добавить основные изображения событий, сохранив выбранные вручную"
                >
                  <Images size={17} />
                  Заполнить из ленты
                </button>
              )}
              {stories.map((s) => {
                const url = images.get(s.id);
                return (
                  <div key={s.id} className="chronology-item">
                    <button
                      type="button"
                      className="chronology-select"
                      onClick={() => setId(s.id)}
                      aria-label={(url ? 'Заменить фото — ' : 'Добавить фото — ') + s.title}
                      ref={(node) => {
                        if (node) buttons.current.set(s.id, node);
                        else buttons.current.delete(s.id);
                      }}
                    >
                      <span className="chronology-image">
                        {url ? <Thumbnail src={url} /> : <ImagePlus size={19} />}
                      </span>
                      <span>
                        <small>{posterDate(s, 'auto')}</small>
                        {s.title}
                      </span>
                    </button>
                    {url && (
                      <button
                        type="button"
                        className="chronology-remove"
                        onClick={() => change(s.id)}
                        aria-label={'Убрать фото — ' + s.title}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
              <p>Выбранные фото действуют до закрытия предпросмотра.</p>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
