import { formatTimelineDate } from '../../utils/dateUtils';
import { getPrimaryImage } from '../../utils/mediaUtils';
import type {TimelineLayout} from './timelineGeometry';
import type { useCanvasTools } from './useCanvasTools';
import type { TimelineCanvasProps, ImageFailures } from './types';

export function Timeline3D({
  canvas,
  viewport,
  tools,
  images,
  headingFontClass,
}: {
  canvas: TimelineCanvasProps;
  viewport: TimelineLayout;
  tools: ReturnType<typeof useCanvasTools>;
  images: ImageFailures;
  headingFontClass: string;
}) {
  const { timeline, onCenterYearChange } = canvas;
  const { placed3D, activePeriod } = viewport;
  const { onOpenStoryModal } = tools;
  const { failedImages, setFailedImages } = images;
  return (
    <div className="lenta-3d-stage relative h-full w-full overflow-hidden">
      <div className="gallery-grid" style={{ transform: 'rotateX(' + timeline.look.panel3dAngle + 'deg)' }} />
      {activePeriod && <div className="gallery-period">{activePeriod.title}</div>}
      {/* 3D Projected Story Cards */}
      <div className="absolute inset-0 flex items-center justify-center">
        {placed3D.length === 0 ? (
          <div className="rounded-xl border border-white/15 bg-black/55 px-6 py-4 text-center backdrop-blur-md">
            <p className="text-sm font-semibold text-white">Передвиньте ползунок в 3D-пространстве</p>
            <p className="mt-1 text-xs text-white/70">
              Карточки историй будут плавно приближаться вдоль временного коридора.
            </p>
          </div>
        ) : (
          placed3D.map((card) => {
            const primaryImg = getPrimaryImage(card.story.media);
            const imgBroken = failedImages[card.story.id];
            return (
              <div
                key={card.story.id}
                data-story-card="true"
                data-id={card.story.id}
                className="group absolute gallery-slide"
                style={{
                  transform: `translate3d(${card.offsetX}px, ${card.translateY}px, 0) rotateY(${card.rotation}deg) scale(${card.scale})`,
                  filter: `brightness(${card.opacity})`,
                  zIndex: card.zIndex,
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    card.depthRatio ? onCenterYearChange(card.story.sortKey) : onOpenStoryModal(card.story)
                  }
                  className="gallery-item"
                >
                  <div className="h-1.5 w-full" style={{ backgroundColor: card.categoryColor }} />
                  {primaryImg && !imgBroken && (
                    <div className="gallery-photo">
                      <img
                        src={primaryImg.url}
                        alt={card.story.title}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [card.story.id]: true }))}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-3">
                    <p className="text-[11px] font-timeline-mono text-white/65">
                      {formatTimelineDate(card.story.startDate, timeline.settings.dateFormat)} · {card.categoryTitle}
                    </p>
                    <h3 className={`mt-1 text-sm font-bold text-white leading-snug line-clamp-2 ${headingFontClass}`}>
                      {card.story.title}
                    </h3>
                    {card.story.intro && (
                      <p className="mt-1.5 text-xs text-white/75 line-clamp-2 leading-relaxed">{card.story.intro}</p>
                    )}
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
