import { processGeometry } from './processGeometry';
import { ProcessTracks, type ProcessTrackProps } from './ProcessTracks';
import { Film, Image as ImageIcon, Music, Pencil } from 'lucide-react';

import { formatDateRange } from '../../utils/dateUtils';
import { getPrimaryImage } from '../../utils/mediaUtils';
import type {TimelineLayout} from './timelineGeometry';
import type { useActivities } from './useActivities';
import type { useCanvasTools } from './useCanvasTools';
import type { TimelineCanvasProps, ImageFailures } from './types';

export function Timeline2D({
  canvas,
  processes,
  viewport,
  activities,
  tools,
  images,
  headingFontClass,
}: {
  canvas: TimelineCanvasProps;
  processes: ProcessTrackProps;
  viewport: TimelineLayout;
  activities: ReturnType<typeof useActivities>;
  tools: ReturnType<typeof useCanvasTools>;
  images: ImageFailures;
  headingFontClass: string;
}) {
  const { timeline, selectedStoryId, onEditStory, canEdit } = canvas;
  const hasProcess = processes.processes.some(p => processGeometry(p, processes.viewport));
  const { columns, placed2D, height, bands } = viewport;
  const { tourStory } = activities;
  const { fullscreen, expanded, onOpenStoryModal } = tools;
  const { failedImages, setFailedImages } = images;
  return (
    <>
      {/* Alternating Zebra Vertical Interval Columns */}
      <div className="pointer-events-none absolute inset-0 z-0">
        {columns.map((col) => (
          <div
            key={col.key}
            className="absolute top-0 bottom-0 border-r border-white/[0.04]"
            style={{
              left: `${col.leftPct}%`,
              width: `${col.widthPct}%`,
              backgroundColor: col.isOdd ? 'rgba(255, 255, 255, 0.065)' : 'rgba(0, 0, 0, 0.09)',
            }}
          />
        ))}

        {/* Period Subtle Highlights on Stage */}
        {bands.map(({ period, leftPct, widthPct }) => {
          return (
            <div
              key={period.id}
              className="absolute top-0 bottom-0 opacity-[0.07]"
              style={{
                left: `${leftPct}%`,
                width: `${Math.max(1, widthPct)}%`,
                backgroundColor: period.color,
              }}
            />
          );
        })}
      </div>

      {/* Story Cards Layer */}
      <div className="absolute inset-0 z-20 overflow-y-auto lenta-scroll linear-scroll">
        <ProcessTracks {...processes} />
        <div
          className={hasProcess ? 'relative' : 'relative min-h-full'}
          style={{ height: hasProcess && !placed2D.length ? 0 : height }}
        >
          {placed2D.length === 0 && !hasProcess && (
            <div className="flex h-full items-center justify-center p-6">
              <div className="max-w-sm rounded-xl border border-white/15 bg-black/45 px-6 py-5 text-center backdrop-blur-md">
                <p className="text-sm font-semibold text-white">В этом отрезке времени историй пока нет</p>
                <p className="mt-1.5 text-xs text-white/75 leading-relaxed">
                  Попробуйте другой масштаб или сбросьте фильтры.
                </p>
              </div>
            </div>
          )}

          {placed2D.map((item) => {
            const { story, xPct, categoryColor } = item;
            const primaryImg = getPrimaryImage(story.media);
            const imgBroken = failedImages[story.id];
            const isSelected = (tourStory?.id ?? selectedStoryId) === story.id;
            const hasVideo = story.media.some((m) => m.type === 'video');
            const hasAudio = story.media.some((m) => m.type === 'audio');
            const isColoredMode = timeline.look.layout === 'colored';

            return (
              <div
                key={story.id}
                data-story-card="true"
                data-id={story.id}
                className="group absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 hover:z-40"
                style={{
                  left: `${xPct}%`,
                  top: item.top,
                  zIndex: isSelected ? 22 : 21,
                }}
              >
                {/* Duration span bar when story has endDate */}
                {item.durationWidth !== null && (
                  <div
                    className="pointer-events-none absolute top-full left-1/2 mt-1 h-1.5 rounded-full opacity-75"
                    style={{
                      width: item.durationWidth,
                      height: timeline.look.layout === 'duration' ? 9 : 4,
                      backgroundColor: categoryColor,
                    }}
                  />
                )}

                {/* Card Shell */}
                <div
                  className={`relative w-[206px] sm:w-[244px] rounded-md shadow-xl transition-all duration-150 ${
                    isSelected ? 'ring-2 ring-white shadow-2xl scale-[1.03]' : 'hover:scale-[1.02] hover:shadow-2xl'
                  }`}
                  style={{
                    backgroundColor: isColoredMode ? categoryColor : '#162133',
                    border: isColoredMode ? '1px solid rgba(255,255,255,0.28)' : `1px solid rgba(255,255,255,0.16)`,
                  }}
                >
                  {/* Top subtle color hairline bar (not a thick left border!) */}
                  {!isColoredMode && (
                    <div className="h-1 w-full rounded-t-md" style={{ backgroundColor: categoryColor }} />
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenStoryModal(story)}
                    className="block w-full text-left p-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-md"
                    aria-label={`Открыть историю: ${story.title}`}
                  >
                    <div className="flex items-start gap-2.5">
                      {primaryImg && !imgBroken && (
                        <div className="h-12 w-14 shrink-0 overflow-hidden rounded bg-black/30">
                          <img
                            src={primaryImg.url}
                            alt={story.title}
                            referrerPolicy="no-referrer"
                            onError={() => setFailedImages((prev) => ({ ...prev, [story.id]: true }))}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[13px] font-bold leading-snug line-clamp-2 ${headingFontClass} ${
                            isColoredMode ? 'text-[#130e1d]' : 'text-white'
                          }`}
                        >
                          {story.title}
                        </p>
                        <p
                          className={`mt-1 text-[11px] font-timeline-mono ${
                            isColoredMode ? 'text-[#1d162c]/80' : 'text-white/70'
                          }`}
                        >
                          {formatDateRange(story.startDate, story.endDate, timeline.settings.dateFormat)}
                        </p>
                      </div>
                    </div>

                    {story.intro && (
                      <p
                        className={`mt-2 text-[11.5px] leading-relaxed line-clamp-2 ${
                          isColoredMode ? 'text-[#181226]/85' : 'text-white/75'
                        }`}
                      >
                        {story.intro}
                      </p>
                    )}

                    {(hasVideo || hasAudio || story.media.length > 1) && (
                      <div
                        className={`mt-2 flex items-center gap-2 text-[10.5px] ${
                          isColoredMode ? 'text-[#181226]/75' : 'text-white/60'
                        }`}
                      >
                        {story.media.filter((m) => m.type === 'image').length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <ImageIcon className="h-3 w-3" />
                            {story.media.filter((m) => m.type === 'image').length}
                          </span>
                        )}
                        {hasVideo && (
                          <span className="inline-flex items-center gap-1">
                            <Film className="h-3 w-3" />
                            Видео
                          </span>
                        )}
                        {hasAudio && (
                          <span className="inline-flex items-center gap-1">
                            <Music className="h-3 w-3" />
                            Аудио
                          </span>
                        )}
                      </div>
                    )}
                  </button>

                  {/* Direct Edit button on card (requested in prompt!) */}
                  {canEdit && !fullscreen && !expanded && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditStory(story);
                      }}
                      className="absolute -top-2.5 -right-2.5 flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#14111c] text-white/85 opacity-0 shadow-md transition-opacity group-hover:opacity-100 focus:opacity-100 hover:bg-indigo-600 hover:text-white"
                      title="Редактировать историю"
                      aria-label={`Редактировать историю: ${story.title}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Speech-bubble downward pointer tail (matching screenshot!) */}
                  <div
                    className="pointer-events-none absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45"
                    style={{
                      backgroundColor: isColoredMode ? categoryColor : '#162133',
                      borderRight: '1px solid rgba(255,255,255,0.18)',
                      borderBottom: '1px solid rgba(255,255,255,0.18)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
