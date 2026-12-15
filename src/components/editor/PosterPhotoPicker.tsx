import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ImageOff, Link2, RotateCcw, Upload } from 'lucide-react';
import { BUILT_IN_GALLERY } from '../../data/demoTimeline';
import type { TimelineData } from '../../types/timeline';
type Picture = { url: string; title: string };
export type PhotoSources = {
  timeline: TimelineData;
  uploads: Picture[];
  onUpload: (picture: Picture) => void;
};

function gallery(timeline: TimelineData, uploads: Picture[], automatic?: string) {
  const seen = new Set<string>();
  const unique = (items: Picture[]) =>
    items.filter(({ url }) => {
      if (!url || seen.has(url)) return false;
      seen.add(url);
      return true;
    });
  const project = unique([
    ...uploads,
    { url: timeline.introImage, title: 'Обложка ленты' },
    { url: timeline.look.backgroundImage, title: 'Фон ленты' },
    ...timeline.stories.flatMap((s) =>
      s.media.filter((m) => m.type === 'image').map((m) => ({ url: m.url, title: m.caption || s.title })),
    ),
    { url: automatic || '', title: 'Обложка фотоплаката' },
  ]);
  return [
    { label: 'Изображения ленты', items: project },
    { label: 'Галерея', items: unique(BUILT_IN_GALLERY) },
  ];
}

export function Thumbnail({ src }: { src?: string }) {
  const [failed, setFailed] = useState('');
  return src && failed !== src ? (
    <img src={src} alt="" crossOrigin="anonymous" loading="lazy" onError={() => setFailed(src)} />
  ) : (
    <ImageOff size={19} />
  );
}

export function PhotoPicker({
  timeline,
  uploads,
  onUpload,
  heading,
  automatic,
  autoLabel = 'Авто',
  selected,
  onPick,
  onBack,
}: PhotoSources & {
  heading: string;
  automatic?: string;
  autoLabel?: string;
  selected?: string;
  onPick: (url?: string | null) => void;
  onBack: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const active = useRef<HTMLImageElement | null>(null);
  useEffect(
    () => () => {
      active.current?.removeAttribute('src');
      active.current = null;
    },
    [],
  );
  const groups = gallery(timeline, uploads, automatic);
  async function choose(url: string, title?: string) {
    if (checking) return;
    setError('');
    setChecking(true);
    const img = new Image();
    active.current = img;
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => img.removeAttribute('src'), 6000);
    try {
      img.src = url;
      await img.decode();
      if (active.current === img) {
        if (title) onUpload({ url, title });
        onPick(url);
      } else if (title && url.startsWith('blob:')) URL.revokeObjectURL(url);
    } catch {
      if (title && url.startsWith('blob:')) URL.revokeObjectURL(url);
      if (active.current === img)
        setError('Не удалось открыть изображение. Выберите другой файл или ссылку с доступом для экспорта.');
    } finally {
      clearTimeout(timer);
      if (active.current === img) setChecking(false);
    }
  }
  return (
    <div className="poster-picker">
      <button type="button" className="poster-back" onClick={onBack} autoFocus>
        <ArrowLeft size={17} />
        <span>{heading}</span>
      </button>
      <div className="poster-scroll">
        <input
          hidden
          ref={fileInput}
          type="file"
          accept="image/*"
          aria-label="Файл изображения"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void choose(URL.createObjectURL(file), file.name);
          }}
        />
        <button type="button" className="poster-upload" disabled={checking} onClick={() => fileInput.current?.click()}>
          <Upload size={16} />
          Выбрать файл
        </button>
        <form
          className="poster-link"
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^https?:\/\//i.test(link.trim()))
              return setError('Укажите ссылку, начинающуюся с https:// или http://');
            void choose(link.trim(), 'Изображение по ссылке');
          }}
        >
          <Link2 size={16} />
          <input
            aria-label="Ссылка на изображение"
            placeholder="Ссылка на изображение"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
          <button type="submit" aria-label="Применить ссылку" disabled={checking || !link.trim()}>
            <ArrowRight size={17} />
          </button>
        </form>
        {checking && <p role="status">Проверяем изображение…</p>}
        {error && <p role="alert">{error}</p>}
        <div className="poster-choices">
          {autoLabel && (
            <button type="button" onClick={() => onPick()}>
              <RotateCcw size={14} />
              {autoLabel}
            </button>
          )}
          <button type="button" onClick={() => onPick(null)}>
            <ImageOff size={14} />
            Без фото
          </button>
        </div>
        {groups.map(
          (g) =>
            g.items.length > 0 && (
              <section key={g.label}>
                <h4>{g.label}</h4>
                <div className="poster-gallery">
                  {g.items.map(({ url, title }) => (
                    <button
                      type="button"
                      key={url}
                      aria-label={title}
                      title={title}
                      disabled={checking}
                      aria-pressed={selected === url}
                      onClick={() => void choose(url)}
                    >
                      <Thumbnail src={url} />
                      {selected === url && <Check size={18} />}
                    </button>
                  ))}
                </div>
              </section>
            ),
        )}
      </div>
    </div>
  );
}
