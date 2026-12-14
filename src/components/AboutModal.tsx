import {yearLabel} from '../domain/time/calendar';
import React, { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { TimelineData } from '../types/timeline';
import { parseInlineLinks } from '../utils/mediaUtils';

interface AboutModalProps {
  timeline: TimelineData;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ timeline, onClose }) => {
  const [imgBroken, setImgBroken] = useState(false);
  const aboutParagraphs = (timeline.about || '').split(/\n\s*\n/).filter((p) => p.trim().length > 0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`О шкале: ${timeline.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/10 bg-white text-neutral-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {timeline.introImage && !imgBroken && (
          <div className="relative h-56 w-full shrink-0 overflow-hidden bg-neutral-900">
            <img
              src={timeline.introImage}
              alt={timeline.title}
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute bottom-4 left-6 right-12">
              <p className="text-xs font-timeline-mono text-white/80">
                {yearLabel(timeline.startYear)} — {yearLabel(timeline.endYear)} · {timeline.stories.length} историй
              </p>
              <h2 className="mt-1 text-2xl font-bold text-white text-balance">
                {timeline.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть окно о шкале"
              className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/80"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {(!timeline.introImage || imgBroken) && (
          <div className="flex items-start justify-between border-b border-neutral-200 px-6 py-4">
            <div>
              <p className="text-xs font-timeline-mono text-neutral-500">
                {yearLabel(timeline.startYear)} — {yearLabel(timeline.endYear)} · {timeline.stories.length} историй
              </p>
              <h2 className="mt-1 text-2xl font-bold text-neutral-950">{timeline.title}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть окно о шкале"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 lenta-scroll">
          {timeline.intro && (
            <p className="text-base font-medium leading-relaxed text-neutral-800">
              {timeline.intro}
            </p>
          )}

          {aboutParagraphs.map((para, idx) => (
            <p key={idx} className="text-sm leading-relaxed text-neutral-600">
              {parseInlineLinks(para).map((seg, sIdx) =>
                seg.type === 'link' && seg.href ? (
                  <a
                    key={sIdx}
                    href={seg.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900"
                  >
                    {seg.text}
                  </a>
                ) : (
                  <React.Fragment key={sIdx}>{seg.text}</React.Fragment>
                )
              )}
            </p>
          ))}

          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-neutral-500 border-t border-neutral-200">
            <span>Автор: {timeline.ownerName}</span>
            <span aria-hidden="true">·</span>
            <span>Категорий: {timeline.categories.length}</span>
            <span aria-hidden="true">·</span>
            <span>Периодов: {timeline.periods.length}</span>
          </div>
        </div>

        <div className="flex justify-end border-t border-neutral-200 bg-neutral-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-lg bg-[#161321] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2a243d] transition-colors"
          >
            Перейти к временной шкале
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
