import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Music,
  Pencil,
  Tag,
  X,
} from 'lucide-react';
import { ProcessIcon } from './ProcessIcon';
import type { Category, HistoricalProcess, Story, TimelineSettings } from '../types/timeline';
import { formatDateRange } from '../utils/dateUtils';
import { getSortedMedia, isSafeHttpUrl, parseInlineLinks, parseVideoUrl } from '../utils/mediaUtils';

interface StoryModalProps {
  story: Story;
  process?: HistoricalProcess;
  onOpenProcess: (id: string) => void;
  category: Category | undefined;
  settings: TimelineSettings;
  canEdit: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onEdit: (story: Story) => void;
  onClose: () => void;
}

export const StoryModal: React.FC<StoryModalProps> = ({
  story,
  process,
  onOpenProcess,
  category,
  settings,
  canEdit,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onEdit,
  onClose,
}) => {
  const mediaList = getSortedMedia(story.media).filter((m) => m.url.trim().length > 0);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [imgError, setImgError] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveMediaIdx(0);
  }, [story.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.target as Element)?.closest?.('audio,video,input')) return;
      if (e.key === 'ArrowLeft' && hasPrev) onPrev();
      if (e.key === 'ArrowRight' && hasNext) onNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onPrev, onNext, hasPrev, hasNext]);

  const activeMedia = mediaList[Math.min(activeMediaIdx, Math.max(0, mediaList.length - 1))];
  const paragraphs = (story.body || '').split(/\n\s*\n/).filter((p) => p.trim().length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={story.title}
      className="story-modal fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2.5 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-2xl border bg-white text-neutral-900 shadow-2xl ${activeMedia ? 'max-w-[70rem]' : 'max-w-2xl'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-neutral-200 py-2 pr-2 pl-4 sm:py-3 sm:pr-4 sm:pl-6">
          <div className="flex min-w-0 items-center gap-2.5 text-sm font-semibold">
            {category && <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />}
            <span className="line-clamp-2" title={category?.title}>{category?.title || 'Событие'}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(story);
                }}
                aria-label="Редактировать событие"
                className="flex h-9 min-w-9 items-center justify-center gap-2 rounded-full text-sm font-semibold text-neutral-700 hover:bg-neutral-100 sm:px-3"
              >
                <Pencil className="size-4" />
                <span className="hidden sm:inline">Редактировать</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть окно истории"
              className="flex size-9 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="size-5" />
            </button>
          </div>
        </header>

        <div className={`lenta-scroll min-h-0 overflow-y-auto overscroll-contain ${activeMedia ? 'md:grid md:grid-cols-2 md:grid-rows-1' : ''}`}>
          {activeMedia && (
            <figure className="lenta-scroll min-w-0 p-4 pb-0 sm:p-6 sm:pb-0 md:overflow-y-auto md:pr-4 md:pb-6">
              <div className="overflow-hidden rounded-lg bg-[#101419]">
                {activeMedia.type === 'image' && (
                  imgError[activeMedia.id] ? (
                    <div className="flex aspect-video flex-col items-center justify-center gap-2 p-4 text-center text-neutral-400">
                      <ImageIcon className="h-8 w-8" />
                      <span className="text-xs">Изображение недоступно по указанному адресу</span>
                    </div>
                  ) : (
                    <img
                      src={activeMedia.url}
                      alt={activeMedia.caption || story.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgError((prev) => ({ ...prev, [activeMedia.id]: true }))
                      }
                      className="max-h-[40dvh] w-full object-contain md:max-h-[min(60dvh,32rem)]"
                    />
                  )
                )}

                {activeMedia.type === 'video' && (() => {
                  const parsed = parseVideoUrl(activeMedia.url);
                  if (!parsed) {
                    return (
                      <div className="flex h-56 items-center justify-center text-xs text-neutral-400">
                        Некорректный адрес видео
                      </div>
                    );
                  }
                  if (parsed.provider === 'youtube' || parsed.provider === 'vimeo') {
                    return (
                      <div className="aspect-video w-full">
                        <iframe
                          src={parsed.embedUrl}
                          title={activeMedia.caption || story.title}
                          className="h-full w-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    );
                  }
                  return (
                    <div className="p-2">
                      <video
                        controls
                        src={parsed.embedUrl}
                        className="max-h-[50dvh] w-full rounded"
                      >
                        Ваш браузер не поддерживает воспроизведение этого видеоформата.
                      </video>
                      {parsed.originalUrl.toLowerCase().endsWith('.avi') && (
                        <p className="mt-2 px-2 pb-1 text-xs text-neutral-600">
                          Формат AVI поддерживается не всеми браузерами —{' '}
                          <a
                            href={parsed.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline text-indigo-700"
                          >
                            открыть видеофайл напрямую
                          </a>
                          .
                        </p>
                      )}
                    </div>
                  );
                })()}

                {activeMedia.type === 'audio' && (
                  <div className="flex flex-col items-center justify-center gap-3 px-6 py-8 text-white">
                    <Music className="h-8 w-8 text-neutral-500" />
                    <audio controls src={activeMedia.url} className="w-full max-w-md">
                      Ваш браузер не поддерживает элемент audio.
                    </audio>
                  </div>
                )}
              </div>

              {(activeMedia.caption || activeMedia.credit) && (
                <figcaption className="mt-3 space-y-1 text-xs text-neutral-500">
                  {activeMedia.caption && <p className="text-[13px] font-medium text-neutral-700">{activeMedia.caption}</p>}
                  {activeMedia.credit && <p>{activeMedia.credit}</p>}
                </figcaption>
              )}

              {/* Media Thumbnails Switcher */}
              {mediaList.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {mediaList.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActiveMediaIdx(idx)}
                      aria-pressed={idx === activeMediaIdx}
                      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
                        idx === activeMediaIdx
                          ? 'border-neutral-900 bg-neutral-900 text-white'
                          : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {m.type === 'image' && <ImageIcon className="h-3.5 w-3.5" />}
                      {m.type === 'video' && <Film className="h-3.5 w-3.5" />}
                      {m.type === 'audio' && <Music className="h-3.5 w-3.5" />}
                      <span className="max-w-[190px] truncate" title={m.caption || `Медиа #${m.index}`}>
                        {m.caption || `Медиа #${m.index}`}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </figure>
          )}

          <article
            className={`lenta-scroll min-w-0 space-y-4 p-4 sm:p-6 md:overflow-y-auto md:pr-8 ${
              activeMedia && !paragraphs.length ? 'md:max-h-full md:self-center' : ''
            }`}
          >
            <div>
              <p
                className="text-sm font-bold tabular-nums text-neutral-600"
                style={category ? { color: `oklch(from ${category.color} max(l, 0.72) c h)` } : undefined}
              >
                {formatDateRange(story.startDate, story.endDate, settings.dateFormat)}
              </p>
              <h2 className="mt-1.5 text-2xl leading-tight font-bold tracking-tight text-balance text-neutral-950 lg:text-3xl">
                {story.title}
              </h2>
            </div>
            {process && (
              <button className="story-process-link" onClick={() => { onClose(); onOpenProcess(process.id); }}>
                <ProcessIcon size={18} />
                <span>{process.title}</span>
                <ChevronRight size={14} />
              </button>
            )}
            {story.intro && (
              <p className="text-base font-semibold leading-relaxed text-pretty text-neutral-800">
                {story.intro}
              </p>
            )}

            {/* Detailed Body Paragraphs with safe inline links */}
            {paragraphs.length > 0 && (
              <div className="space-y-3.5 text-[15px] leading-relaxed text-pretty text-neutral-700">
                {paragraphs.map((para, pIdx) => (
                  <p key={pIdx}>
                    {parseInlineLinks(para).map((seg, sIdx) =>
                      seg.type === 'link' && seg.href ? (
                        <a
                          key={sIdx}
                          href={seg.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-indigo-700 underline underline-offset-2 hover:decoration-2"
                        >
                          {seg.text}
                        </a>
                      ) : (
                        <React.Fragment key={sIdx}>{seg.text}</React.Fragment>
                      )
                    )}
                  </p>
                ))}
              </div>
            )}

            {story.tags.length > 0 && (
              <p className="flex items-start gap-2 pt-1 text-[13px] text-neutral-500">
                <Tag className="mt-0.5 size-4 shrink-0" aria-label="Теги" />
                {story.tags.join(', ')}
              </p>
            )}
          </article>
        </div>

        <footer className="flex shrink-0 items-center gap-2 border-t border-neutral-200 px-3 py-3 sm:px-6">
          {story.link && isSafeHttpUrl(story.link) && (
            <a
              href={story.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 underline-offset-4 hover:underline"
            >
              <span className="hidden sm:inline">Открыть источник</span>
              <span className="sm:hidden">Источник</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            className="surface ml-auto"
          >
            <ChevronLeft className="h-4 w-4" />
            Назад
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="surface"
          >
            Далее
            <ChevronRight className="h-4 w-4" />
          </button>
        </footer>
      </div>
    </div>
  );
};
