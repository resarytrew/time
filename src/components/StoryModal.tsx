import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Music,
  Pencil,
  X,
} from 'lucide-react';
import type { Category, Story, TimelineSettings } from '../types/timeline';
import { formatDateRange } from '../utils/dateUtils';
import { getSortedMedia, isSafeHttpUrl, parseInlineLinks, parseVideoUrl } from '../utils/mediaUtils';

interface StoryModalProps {
  story: Story;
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
      className="story-modal fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/10 bg-white text-neutral-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Hairline */}
        <div
          className="h-1.5 w-full shrink-0"
          style={{ backgroundColor: category?.color || '#7c5cbf' }}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
              <span className="font-timeline-mono font-medium text-neutral-700">
                {formatDateRange(story.startDate, story.endDate, settings.dateFormat)}
              </span>
              {category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-neutral-700">{category.title}</span>
                </>
              )}
              {story.tags.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{story.tags.join(', ')}</span>
                </>
              )}
            </div>
            <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-neutral-950 text-balance">
              {story.title}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(story);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 whitespace-nowrap"
              >
                <Pencil className="h-3.5 w-3.5" aria-label="Редактировать событие" />
                <span className="hidden sm:inline">Редактировать</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть окно истории"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 lenta-scroll">
          {/* Media Stage */}
          {activeMedia && (
            <div className="mb-5">
              <div className="overflow-hidden rounded-lg bg-neutral-950">
                {activeMedia.type === 'image' && (
                  imgError[activeMedia.id] ? (
                    <div className="flex h-64 flex-col items-center justify-center gap-2 bg-neutral-900 text-neutral-400">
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
                      className="max-h-[380px] w-full object-contain"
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
                        className="max-h-[380px] w-full rounded"
                      >
                        Ваш браузер не поддерживает воспроизведение этого видеоформата.
                      </video>
                      {parsed.originalUrl.toLowerCase().endsWith('.avi') && (
                        <p className="mt-2 px-2 pb-1 text-xs text-neutral-300">
                          Формат AVI поддерживается не всеми браузерами —{' '}
                          <a
                            href={parsed.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline text-indigo-300"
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
                    <Music className="h-8 w-8 text-indigo-300" />
                    <audio controls src={activeMedia.url} className="w-full max-w-md">
                      Ваш браузер не поддерживает элемент audio.
                    </audio>
                  </div>
                )}
              </div>

              {(activeMedia.caption || activeMedia.credit) && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                  <span>{activeMedia.caption}</span>
                  {activeMedia.credit && <span className="italic">{activeMedia.credit}</span>}
                </div>
              )}

              {/* Media Thumbnails Switcher */}
              {mediaList.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {mediaList.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActiveMediaIdx(idx)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
            </div>
          )}

          {/* Intro */}
          {story.intro && (
            <p className="text-base font-medium leading-relaxed text-neutral-800">
              {story.intro}
            </p>
          )}

          {/* Detailed Body Paragraphs with safe inline links */}
          {paragraphs.length > 0 && (
            <div className="mt-4 space-y-3.5 text-[15px] leading-relaxed text-neutral-700">
              {paragraphs.map((para, pIdx) => (
                <p key={pIdx}>
                  {parseInlineLinks(para).map((seg, sIdx) =>
                    seg.type === 'link' && seg.href ? (
                      <a
                        key={sIdx}
                        href={seg.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900"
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

          {/* External Link */}
          {story.link && isSafeHttpUrl(story.link) && (
            <div className="mt-5 pt-4 border-t border-neutral-200">
              <a
                href={story.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:text-indigo-900"
              >
                Открыть источник
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          )}
        </div>

        {/* Footer Story Navigation */}
        <div className="flex items-center justify-between border-t border-neutral-200 bg-neutral-50 px-6 py-3">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Назад
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
          >
            Далее
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
