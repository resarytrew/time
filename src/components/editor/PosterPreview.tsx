import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Columns2,
  Contrast,
  Feather,
  Download,
  GalleryHorizontal,
  Images,
  LoaderCircle,
  Maximize,
  Newspaper,
  Milestone,
  Orbit,
  X,
  ZoomIn,
} from 'lucide-react';
import { EditorialEditor } from './EditorialEditor';
import { ScaleEditor } from './ScaleEditor';
import type { ScaleStyle } from '../../utils/scaleLayout';
import type { EditorialStyle } from '../../utils/editorialLayout';
import type { TimelineData } from '../../types/timeline';
// Load the renderer with the lazy editor. A later Pages deploy can remove old hashed chunks.
import { renderPoster } from '../../utils/exportPoster';
import type { MagazineEdits, PosterEdits, PosterStyle } from '../../utils/posterLayout';
import { ChronologyEditor } from './ChronologyEditor';
import type { PhotoSources } from './PosterPhotoPicker';
import { MagazineEditor } from './MagazineEditor';
import './posterPreview.css';

const templates = [
  { id: 'classic', label: 'Классическая лента', Icon: GalleryHorizontal },
  { id: 'magazine', label: 'Фотоплакат', Icon: Newspaper },
  { id: 'chronology', label: 'Хронологическая шкала', Icon: Milestone },
  { id: 'exhibition', label: 'Выставка', Icon: Images },
  { id: 'orbit', label: 'Орбита', Icon: Orbit },
  { id: 'atlas', label: 'Исторический атлас', Icon: BookOpen },
  { id: 'modernism', label: 'Модернизм', Icon: Columns2 },
  { id: 'contrast', label: 'Контраст', Icon: Contrast },
  { id: 'engraving', label: 'Гравюра', Icon: Feather },
] as const;

type Preview = { url: string; width: number; height: number; skipped: number; edits?: PosterEdits };

export function PosterPreview({ timeline, onClose }: { timeline: TimelineData; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const focus = useRef({ x: 0.5, y: 0.5 });
  const onlyPeriods = !timeline.stories.length && !timeline.processes.length;
  const [style, setStyle] = useState<PosterStyle>(onlyPeriods ? 'modernism' : 'classic');
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [edits, setEdits] = useState<MagazineEdits>({});
  const uploads = useRef<{ url: string; title: string }[]>([]);
  const [chronology, setChronology] = useState<{ eventImages: ReadonlyMap<string, string> }>({
    eventImages: new Map(),
  });
  const [custom, setCustom] = useState<Record<EditorialStyle | ScaleStyle, PosterEdits>>({
    exhibition: { editorial: {} },
    orbit: { editorial: {} },
    atlas: { editorial: {} },
    modernism: { scale: { plates: timeline.isDemo } },
    contrast: { scale: {} },
    engraving: { scale: {} },
  });
  const scale = style === 'modernism' || style === 'contrast' || style === 'engraving' ? style : undefined;
  const editorial = style === 'exhibition' || style === 'orbit' || style === 'atlas' ? style : undefined;
  const settings: PosterEdits | undefined = scale
    ? custom[scale]
    : editorial
      ? custom[editorial]
      : style === 'magazine'
        ? edits
        : style === 'chronology'
          ? chronology
          : undefined;
  const sources: PhotoSources = {
    timeline,
    uploads: uploads.current,
    onUpload: (picture) => {
      if (!uploads.current.some((item) => item.url === picture.url)) uploads.current.unshift(picture);
    },
  };
  const pending = !preview || preview.edits !== settings;
  const previous = useRef(settings);

  useEffect(() => {
    const files = uploads.current;
    return () =>
      files.forEach((file) => {
        if (file.url.startsWith('blob:')) URL.revokeObjectURL(file.url);
      });
  }, []);

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  useLayoutEffect(() => {
    const node = stage.current!;
    if (zoom) {
      node.scrollLeft = node.scrollWidth * focus.current.x - node.clientWidth / 2;
      node.scrollTop = node.scrollHeight * focus.current.y - node.clientHeight / 2;
    }
    focus.current = { x: 0.5, y: 0.5 };
  }, [zoom]);

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const typing =
      settings &&
      previous.current &&
      (settings.titles !== previous.current.titles ||
        (settings.editorial && previous.current.editorial) ||
        (settings.scale && previous.current.scale));
    previous.current = settings;
    setError('');
    setZoom(false);
    async function prepare() {
      try {
        const { blob, ...details } = await renderPoster(timeline, style, signal, settings);
        if (signal.aborted) return;
        setPreview({ url: URL.createObjectURL(blob), ...details, edits: settings });
      } catch (e) {
        if (!signal.aborted) {
          setPreview(undefined);
          setError(e instanceof Error ? e.message : 'Не удалось создать PNG.');
        }
      }
    }
    const timer = setTimeout(prepare, typing ? 260 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [style, timeline, attempt, settings]);

  const name = templates.find((t) => t.id === style)!.label;
  return createPortal(
    <dialog
      role="dialog"
      ref={dialog}
      aria-labelledby="poster-title"
      className="poster-preview no-print"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="poster-bar">
        <h2 id="poster-title">Предпросмотр PNG</h2>
        <div className="poster-options" role="group" aria-label="Шаблон">
          {templates
            .filter(({ id }) => !onlyPeriods || id === 'orbit' || id === 'modernism' || id === 'contrast' || id === 'engraving')
            .map(({ id, label, Icon }) => (
              <button
                type="button"
                key={id}
                aria-pressed={style === id}
                onClick={() => {
                  if (id !== style) {
                    setPreview(undefined);
                    setStyle(id);
                  }
                }}
              >
                <Icon size={17} />
                <span>{label}</span>
              </button>
            ))}
        </div>
        <button type="button" className="poster-close" onClick={onClose} aria-label="Закрыть предпросмотр">
          <X size={21} />
        </button>
      </div>
      <div className="poster-body">
        <div ref={stage} className="poster-stage" data-zoom={zoom} aria-busy={!error && pending}>
          {preview ? (
            <img
              src={preview.url}
              width={preview.width}
              height={preview.height}
              alt={name + ' — ' + timeline.title}
              onClick={(event) => {
                const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
                focus.current = { x: (event.clientX - left) / width, y: (event.clientY - top) / height };
                setZoom(!zoom);
              }}
            />
          ) : error ? (
            <div className="poster-error" role="alert">
              {error}
              <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                Повторить
              </button>
            </div>
          ) : (
            <span role="status">
              <LoaderCircle className="animate-spin" size={20} />
              Создаём изображение…
            </span>
          )}
        </div>
        {style === 'magazine' && <MagazineEditor {...sources} edits={edits} onChange={setEdits} />}
        {scale && (
          <ScaleEditor
            key={scale}
            {...sources}
            style={scale}
            edits={custom[scale].scale!}
            onChange={(value) => setCustom((prev) => ({ ...prev, [scale]: { scale: value } }))}
          />
        )}
        {editorial && (
          <EditorialEditor
            key={editorial}
            {...sources}
            style={editorial}
            edits={custom[editorial].editorial!}
            onChange={(value) => setCustom((prev) => ({ ...prev, [editorial]: { editorial: value } }))}
          />
        )}
        {style === 'chronology' && timeline.stories.length > 0 && (
          <ChronologyEditor
            {...sources}
            images={chronology.eventImages}
            onChange={(eventImages) => setChronology({ eventImages })}
          />
        )}
      </div>
      <div className="poster-bar poster-footer">
        {preview && (
          <>
            <button
              type="button"
              onClick={() => setZoom(!zoom)}
              aria-label={zoom ? 'Показать целиком' : 'Увеличить до 100%'}
            >
              {zoom ? <Maximize size={17} /> : <ZoomIn size={17} />}
              {zoom ? 'Целиком' : '100%'}
            </button>
            {pending ? (
              <span className="poster-size" role="status">
                Обновляем…
              </span>
            ) : (
              <span className="poster-size">
                {preview.width} × {preview.height} px
              </span>
            )}
            {!pending && preview.skipped > 0 && (
              <span className="poster-warning" role="status">
                Не удалось загрузить изображений — {preview.skipped}
              </span>
            )}
          </>
        )}
        {!pending && preview ? (
          <a
            className="poster-save"
            download={(timeline.title || 'Лента') + ' — ' + name + '.png'}
            href={preview.url}
          >
            <Download size={18} />
            Скачать PNG
          </a>
        ) : (
          <button className="poster-save" type="button" disabled>
            <Download size={18} />
            Скачать PNG
          </button>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
