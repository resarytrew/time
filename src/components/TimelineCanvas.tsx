import { buildTimelineQuiz } from '../utils/timelineQuiz';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Compass,
  Columns2,
  Film,
  Image as ImageIcon,
  Layers,
  GraduationCap,
  List,
  Maximize,
  Minimize,
  Minus,
  Music,
  Pencil,
  Plus,
  Play,
  Pause,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { Story, TimelineData } from '../types/timeline';
import {
  formatDateRange,
  formatDecimalYearIndicator,
  formatTimelineDate,
} from '../utils/dateUtils';
import { getPrimaryImage } from '../utils/mediaUtils';
import {
  buildAxisColumns,
  computeVisibleSpan,
  getActivePeriod,
  layoutStories2D,
  layoutStories3D,
} from '../utils/timelineMath';
import { CategoryBoard } from './CategoryBoard';
import { BottomScrubber } from './BottomScrubber';

interface TimelineCanvasProps {
  timeline: TimelineData;
  centerYear: number;
  onCenterYearChange: (year: number) => void;
  onZoomChange: (zoom: number) => void;
  onToggleViewMode: () => void;
  selectedStoryId: string | null;
  onOpenStoryModal: (story: Story) => void;
  onEditStory: (story: Story) => void;
  onOpenAbout: () => void;
  canEdit: boolean;
}

export const TimelineCanvas: React.FC<TimelineCanvasProps> = ({
  timeline,
  centerYear,
  onCenterYearChange,
  onZoomChange,
  onToggleViewMode,
  selectedStoryId,
  onOpenStoryModal: openStoryModal,
  onEditStory,
  onOpenAbout,
  canEdit,
}) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const categoryBoard = timeline.look.viewMode === '2d' && timeline.look.layout === 'categories';
  const [stageWidth, setStageWidth] = useState(1000);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; startCenter: number } | null>(null);
  const [quiz, setQuiz] = useState<{ timelineId: string; ids: string[]; picks: string[] } | null>(null);
  const round = quiz?.timelineId === timeline.id ? quiz : null;
  const quizStories = (round?.ids ?? []).flatMap((id) => timeline.stories.find((story) => story.id === id) ?? []);
  const quizFinished = Boolean(round && quizStories.length >= 3 && round.picks.length === quizStories.length);
  const [compare, setCompare] = useState<{ timelineId: string; ids: string[]; open: boolean } | null>(null);
  const comparison = compare?.timelineId === timeline.id ? compare : null;
  const comparedStories = (comparison?.ids ?? []).flatMap((id) => timeline.stories.find((story) => story.id === id) ?? []);
  const [listOpen, setListOpen] = useState(false);
  const [backgroundVisible, setBackgroundVisible] = useState(true);
  const [shortcutsVisible, setShortcutsVisible] = useState(false);
  const [tour, setTour] = useState<{ timelineId: string; index: number; playing: boolean } | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hiddenCategoryIds, setHiddenCategoryIds] = useState<string[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => setStageWidth(el.clientWidth || 1000);
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(update);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === canvasRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggleFullscreen = async () => {
    if (expanded) { setExpanded(false); return; }
    if (!document.fullscreenEnabled) { setExpanded(true); return; }
    try {
      if (document.fullscreenElement === canvasRef.current) await document.exitFullscreen();
      else await canvasRef.current?.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  };

  const onOpenStoryModal = (story: Story) => {
    if (document.fullscreenElement === canvasRef.current) void document.exitFullscreen().catch(() => {});
    setExpanded(false);
    openStoryModal(story);
  };

  const totalSpan = Math.max(2, timeline.endYear - timeline.startYear);
  const visibleSpan = computeVisibleSpan(totalSpan, timeline.look.zoom);
  const viewStart = centerYear - visibleSpan / 2;
  const viewEnd = centerYear + visibleSpan / 2;

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return timeline.stories.filter((s) => {
      if (hiddenCategoryIds.includes(s.categoryId)) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.intro.toLowerCase().includes(q) ||
        String(s.startDate.year).includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [timeline.stories, hiddenCategoryIds, searchQuery]);

  const maxColumns = Math.max(5, Math.min(16, Math.floor(stageWidth / 76)));
  const columns = useMemo(
    () => buildAxisColumns(viewStart, viewEnd, maxColumns),
    [viewStart, viewEnd, maxColumns]
  );

  const placed2D = useMemo(
    () =>
      layoutStories2D(
        filteredStories,
        timeline.categories,
        viewStart,
        viewEnd,
        timeline.look.layout,
        timeline.look.spacing,
        timeline.look.primaryColor,
        stageWidth
      ),
    [
      filteredStories,
      timeline.categories,
      viewStart,
      viewEnd,
      timeline.look.layout,
      timeline.look.spacing,
      timeline.look.primaryColor,
      stageWidth,
    ]
  );

  const placed3D = useMemo(
    () =>
      layoutStories3D(
        filteredStories,
        timeline.categories,
        centerYear,
        visibleSpan,
        timeline.look.primaryColor,
        timeline.look.panel3dDepth
      ),
    [
      filteredStories,
      timeline.categories,
      centerYear,
      visibleSpan,
      timeline.look.primaryColor,
      timeline.look.panel3dDepth,
    ]
  );

  const activePeriod = useMemo(
    () => getActivePeriod(timeline.periods, centerYear),
    [timeline.periods, centerYear]
  );

  const centerIndicator = formatDecimalYearIndicator(centerYear, visibleSpan);

  const clampCenter = (y: number) =>
    Math.max(timeline.startYear - totalSpan * 0.05, Math.min(timeline.endYear + totalSpan * 0.05, y));

  const latestRef = useRef({
    centerYear,
    visibleSpan,
    totalSpan,
    startYear: timeline.startYear,
    endYear: timeline.endYear,
    zoom: timeline.look.zoom,
  });
  latestRef.current = {
    centerYear,
    visibleSpan,
    totalSpan,
    startYear: timeline.startYear,
    endYear: timeline.endYear,
    zoom: timeline.look.zoom,
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (categoryBoard && e.pointerType === 'touch') return;
    if ((e.target as HTMLElement).closest('button, a, input, [data-story-card="true"]')) return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX, startCenter: centerYear };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !stageRef.current) return;
    const width = stageRef.current.clientWidth || 1000;
    const dx = e.clientX - dragStartRef.current.x;
    const deltaYears = -(dx / width) * visibleSpan;
    onCenterYearChange(clampCenter(dragStartRef.current.startCenter + deltaYears));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const { centerYear: cy, visibleSpan: vs, totalSpan: ts, startYear, endYear, zoom } = latestRef.current;
      const clamp = (y: number) => Math.max(startYear - ts * 0.05, Math.min(endYear + ts * 0.05, y));
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        const shift = (e.deltaX / 600) * vs;
        onCenterYearChange(clamp(cy + shift));
      } else if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const nextZoom = Math.max(1, Math.min(100, zoom + (e.deltaY < 0 ? 6 : -6)));
        onZoomChange(nextZoom);
      } else {
        if ((e.target as Element | null)?.closest('[data-category-board], .timeline-index, .timeline-compare')) return;
        // Vertical scroll pans the timeline.
        e.preventDefault();
        const shift = (e.deltaY / 700) * vs;
        onCenterYearChange(clamp(cy + shift));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onCenterYearChange, onZoomChange]);

  const toggleCategoryFilter = (catId: string) => {
    setHiddenCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const fontClass =
    timeline.settings.fontFamily === 'editorial'
      ? 'font-editorial-body'
      : timeline.settings.fontFamily === 'mono'
      ? 'font-timeline-mono'
      : '';

  const headingFontClass =
    timeline.settings.fontFamily === 'editorial' ? 'font-editorial-display' : '';

  const sortedAllStories = useMemo(
    () => [...filteredStories].sort((a, b) => a.sortKey - b.sortKey),
    [filteredStories]
  );

  const jumpToAdjacentStory = (dir: -1 | 1) => {
    if (sortedAllStories.length === 0) return;
    if (dir === 1) {
      const next = sortedAllStories.find((s) => s.sortKey > centerYear + 0.001) ?? sortedAllStories[0];
      onCenterYearChange(next.sortKey);
    } else {
      const prev =
        [...sortedAllStories].reverse().find((s) => s.sortKey < centerYear - 0.001) ??
        sortedAllStories[sortedAllStories.length - 1];
      onCenterYearChange(prev.sortKey);
    }
  };

  const tourIndex = tour?.timelineId === timeline.id ? tour.index : -1;
  const tourStory = sortedAllStories[tourIndex];
  const tourPlaying = Boolean(tourStory && tour?.playing);
  const goToTourStep = (index: number, playing: boolean) => {
    const story = sortedAllStories[index];
    if (!story) return;
    setTour({ timelineId: timeline.id, index, playing });
    onCenterYearChange(story.sortKey);
  };

  useEffect(() => {
    if (!tourStory || !tourPlaying) return;
    const next = sortedAllStories[tourIndex + 1];
    const timeout = window.setTimeout(() => {
      if (next) {
        setTour({ timelineId: timeline.id, index: tourIndex + 1, playing: true });
        onCenterYearChange(next.sortKey);
      } else {
        setTour({ timelineId: timeline.id, index: tourIndex, playing: false });
      }
    }, 5000);
    return () => window.clearTimeout(timeout);
  }, [tourIndex, tourStory, tourPlaying, sortedAllStories, timeline.id, onCenterYearChange]);

  const startQuiz = () => {
    const options = buildTimelineQuiz(sortedAllStories);
    if (!options.length) return;
    setQuiz({ timelineId: timeline.id, ids: options.map((story) => story.id), picks: [] });
    setTour(null);
    setToolsOpen(false);
  };

  const fitRange = (from: number, to: number) => {
    const wanted = Math.max(0.6, (to - from) * 1.2);
    let zoom = 1;
    while (zoom < 100 && computeVisibleSpan(totalSpan, zoom + 1) >= wanted) zoom++;
    onZoomChange(zoom);
    onCenterYearChange(clampCenter((from + to) / 2));
  };

  const handleStageKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.altKey || event.metaKey || event.ctrlKey) return;
    switch (event.key) {
      case 'Escape': if (!tourStory && !listOpen && !toolsOpen && !expanded) return; setTour(null); setListOpen(false); setToolsOpen(false); setExpanded(false); break;
      case 'ArrowLeft': jumpToAdjacentStory(-1); break;
      case 'ArrowRight': jumpToAdjacentStory(1); break;
      case '+': case '=': onZoomChange(Math.min(100, timeline.look.zoom + 10)); break;
      case '-': onZoomChange(Math.max(1, timeline.look.zoom - 10)); break;
      case '0': fitRange(timeline.startYear, timeline.endYear); break;
      default: return;
    }
    event.preventDefault();
  };

  return (
    <div
      className={`${expanded ? '!fixed inset-0 z-50' : 'relative'} flex flex-1 flex-col overflow-hidden select-none ${fontClass}`}
      style={{ backgroundColor: categoryBoard ? '#071424' : timeline.look.backgroundColor }}
      ref={canvasRef}
      data-testid="timeline-canvas"
      data-view-mode={timeline.look.viewMode}
    >
      {/* Optional Background Image */}
      {backgroundVisible && timeline.look.backgroundImage && (
        <div className="pointer-events-none absolute inset-0 z-0">
          <img
            src={timeline.look.backgroundImage}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/25 to-black/65" />
        </div>
      )}

      {/* Main Interactive Stage */}
      <div
        ref={stageRef}
        tabIndex={0}
        aria-label="Хронология. Стрелки — переход между событиями, плюс и минус — масштаб, 0 — вся шкала"
        onKeyDown={handleStageKeys}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex-1 overflow-hidden ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {<button type="button" className="studio-tool canvas-fullscreen"
          onClick={() => void toggleFullscreen()} aria-label={(fullscreen || expanded) ? 'Выйти из полноэкранного режима' : 'На весь экран'}
          title={(fullscreen || expanded) ? 'Выйти из полноэкранного режима' : 'На весь экран'}>
          {fullscreen || expanded ? <Minimize size={15} /> : <Maximize size={15} />}
        </button>}
        {/* 2D VIEWPORT */}
        {categoryBoard ? (
          <CategoryBoard key={timeline.id} timeline={timeline} stories={filteredStories} start={viewStart} span={visibleSpan}
            width={stageWidth} hidden={hiddenCategoryIds} selected={tourStory?.id ?? selectedStoryId}
            onOpen={onOpenStoryModal} onEdit={canEdit && !fullscreen && !expanded ? onEditStory : undefined} onFocusPeriod={fitRange} />
        ) : timeline.look.viewMode === '2d' ? (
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
                    backgroundColor: col.isOdd
                      ? 'rgba(255, 255, 255, 0.065)'
                      : 'rgba(0, 0, 0, 0.09)',
                  }}
                />
              ))}

              {/* Period Subtle Highlights on Stage */}
              {timeline.periods.map((period) => {
                const pStart =
                  period.startDate.era === 'BC' ? -period.startDate.year : period.startDate.year;
                const pEnd =
                  period.endDate.era === 'BC' ? -period.endDate.year : period.endDate.year;
                const leftPct = ((pStart - viewStart) / visibleSpan) * 100;
                const widthPct = ((pEnd - pStart) / visibleSpan) * 100;
                if (leftPct + widthPct < 0 || leftPct > 100) return null;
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
            <div className="absolute inset-x-0 top-24 sm:top-20 bottom-6 z-20">
              {placed2D.length === 0 && (
                <div className="flex h-full items-center justify-center p-6">
                  <div className="max-w-sm rounded-xl border border-white/15 bg-black/45 px-6 py-5 text-center backdrop-blur-md">
                    <p className="text-sm font-semibold text-white">
                      В этом отрезке времени историй пока нет
                    </p>
                    <p className="mt-1.5 text-xs text-white/75 leading-relaxed">
                      Передвиньте нижний ползунок, измените масштаб или добавьте новую историю в правой панели редактора.
                    </p>
                  </div>
                </div>
              )}

              {placed2D.map((item) => {
                const { story, xPct, endXPct, lane, categoryColor } = item;
                const primaryImg = getPrimaryImage(story.media);
                const imgBroken = failedImages[story.id];
                const isSelected = (tourStory?.id ?? selectedStoryId) === story.id;
                const hasVideo = story.media.some((m) => m.type === 'video');
                const hasAudio = story.media.some((m) => m.type === 'audio');
                const laneCount =
                  timeline.look.layout === 'categories'
                    ? Math.max(1, timeline.categories.length)
                    : 4;
                const topPct =
                  laneCount === 4
                    ? [15, 39, 63, 85][lane % 4]
                    : ((lane + 0.5) / laneCount) * 100;
                const isColoredMode = timeline.look.layout === 'colored';

                return (
                  <div
                    key={story.id}
                    data-story-card="true"
                    className="group absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 hover:z-40"
                    style={{
                      left: `${xPct}%`,
                      top: `${Math.max(13, Math.min(87, topPct))}%`,
                      zIndex: isSelected ? 35 : 20 + lane,
                    }}
                  >
                    {/* Duration span bar when story has endDate */}
                    {endXPct !== null && endXPct > xPct + 1 && (
                      <div
                        className="pointer-events-none absolute top-full left-1/2 mt-1 h-1.5 rounded-full opacity-75"
                        style={{
                          width: `${Math.min(480, Math.max(24, (endXPct - xPct) * 8))}px`,
                          backgroundColor: categoryColor,
                        }}
                      />
                    )}

                    {/* Card Shell */}
                    <div
                      className={`relative w-[206px] sm:w-[244px] rounded-md shadow-xl transition-all duration-150 ${
                        isSelected
                          ? 'ring-2 ring-white shadow-2xl scale-[1.03]'
                          : 'hover:scale-[1.02] hover:shadow-2xl'
                      }`}
                      style={{
                        backgroundColor: isColoredMode ? categoryColor : 'rgba(22, 18, 34, 0.92)',
                        border: isColoredMode
                          ? '1px solid rgba(255,255,255,0.28)'
                          : `1px solid rgba(255,255,255,0.16)`,
                      }}
                    >
                      {/* Top subtle color hairline bar (not a thick left border!) */}
                      {!isColoredMode && (
                        <div
                          className="h-1 w-full rounded-t-md"
                          style={{ backgroundColor: categoryColor }}
                        />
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
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [story.id]: true }))
                                }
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
                              {formatDateRange(
                                story.startDate,
                                story.endDate,
                                timeline.settings.dateFormat
                              )}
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
                          backgroundColor: isColoredMode ? categoryColor : 'rgba(22, 18, 34, 0.92)',
                          borderRight: '1px solid rgba(255,255,255,0.18)',
                          borderBottom: '1px solid rgba(255,255,255,0.18)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* 3D PERSPECTIVE VIEWPORT */
          <div className="lenta-3d-stage relative h-full w-full overflow-hidden">
            {/* Horizon sky glow */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[34%] bg-gradient-to-b from-black/75 via-black/40 to-transparent"
            />

            {/* Receding 3D Timeline Runway Plane */}
            <div
              className="pointer-events-none absolute inset-x-[-20%] bottom-[-8%] h-[82%] origin-bottom"
              style={{
                transform: `rotateX(${timeline.look.panel3dAngle}deg)`,
                background: `repeating-linear-gradient(
                  to top,
                  rgba(255,255,255,0.09) 0px,
                  rgba(255,255,255,0.09) 48px,
                  rgba(0,0,0,0.18) 48px,
                  rgba(0,0,0,0.18) 96px
                )`,
                borderTop: '2px solid rgba(255,255,255,0.22)',
              }}
            >
              {/* Longitudinal guide rails */}
              <div className="absolute inset-y-0 left-[25%] w-px bg-white/15" />
              <div className="absolute inset-y-0 left-[50%] w-[2px] bg-white/25" />
              <div className="absolute inset-y-0 left-[75%] w-px bg-white/15" />
            </div>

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
                      className="group absolute transition-transform duration-150"
                      style={{
                        transform: `translate3d(${card.translateX}px, ${card.translateY}px, 0) scale(${card.scale})`,
                        opacity: card.opacity,
                        zIndex: card.zIndex,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenStoryModal(card.story)}
                        className="w-[260px] overflow-hidden rounded-lg border border-white/20 bg-[#171324]/95 text-left shadow-2xl backdrop-blur-md transition-all hover:border-white/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        <div
                          className="h-1.5 w-full"
                          style={{ backgroundColor: card.categoryColor }}
                        />
                        {primaryImg && !imgBroken && (
                          <div className="h-32 w-full overflow-hidden bg-black/40">
                            <img
                              src={primaryImg.url}
                              alt={card.story.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [card.story.id]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        <div className="p-3">
                          <p className="text-[11px] font-timeline-mono text-white/65">
                            {formatTimelineDate(card.story.startDate, timeline.settings.dateFormat)} ·{' '}
                            {card.categoryTitle}
                          </p>
                          <h3
                            className={`mt-1 text-sm font-bold text-white leading-snug line-clamp-2 ${headingFontClass}`}
                          >
                            {card.story.title}
                          </h3>
                          {card.story.intro && (
                            <p className="mt-1.5 text-xs text-white/75 line-clamp-2 leading-relaxed">
                              {card.story.intro}
                            </p>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {round && quizStories.length >= 3 && <section className="timeline-compare timeline-quiz lenta-scroll" aria-label="Хроноквиз">
          <header><div><h2>Хроноквиз</h2><small>Выберите события от самого раннего к самому позднему.</small></div>
            <button type="button" className="studio-tool" onClick={() => setQuiz(null)} aria-label="Закрыть хроноквиз"><X size={15} /></button>
          </header>
          {!quizFinished ? <div className="timeline-quiz-body">
            <p>Выбрано: {round.picks.length} из {quizStories.length}</p>
            {quizStories.map((story) => {
              const position = round.picks.indexOf(story.id);
              return <button key={story.id} type="button" className="timeline-quiz-option" disabled={position >= 0}
                onClick={() => setQuiz({ ...round, picks: [...round.picks, story.id] })}>
                <span aria-hidden="true">{position < 0 ? '–' : position + 1}</span>{story.title}
              </button>;
            })}
            <button type="button" className="studio-tool" disabled={!round.picks.length} onClick={() => setQuiz({ ...round, picks: round.picks.slice(0, -1) })}>Отменить последний выбор</button>
          </div> : <div className="timeline-quiz-body">
            <p role="status"><strong>{[...quizStories].sort((a, b) => a.sortKey - b.sortKey).every((story, index) => story.id === round.picks[index]) ? 'Всё верно!' : 'Не совсем. Вот правильный порядок:'}</strong></p>
            {[...quizStories].sort((a, b) => a.sortKey - b.sortKey).map((story, index) => <button type="button" className="timeline-quiz-option" key={story.id}
              onClick={() => { setQuiz(null); onCenterYearChange(story.sortKey); onOpenStoryModal(story); }}>
              <span>{index + 1}</span><span className="timeline-index-date">{formatTimelineDate(story.startDate, timeline.settings.dateFormat)}</span> {story.title}
            </button>)}
            <button type="button" className="studio-tool" onClick={startQuiz}>Новый раунд</button>
          </div>}
        </section>}

        {comparison?.open && comparedStories.length === 2 && <section className="timeline-compare lenta-scroll" aria-label="Сравнение событий">
          <header><div><h2>Сравнение событий</h2><small>Два события рядом. Даты и описание — без переключения карточек.</small></div>
            <button type="button" className="studio-tool" onClick={() => { setCompare({ ...comparison, open: false }); setListOpen(true); }} aria-label="Вернуться к списку"><X size={15} /></button>
          </header>
          <div className="timeline-compare-grid">
            {[...comparedStories].sort((a, b) => a.sortKey - b.sortKey).map((story) => {
              const category = timeline.categories.find((item) => item.id === story.categoryId);
              const image = getPrimaryImage(story.media);
              return <article key={story.id}>
                {image && !failedImages[story.id] && <img loading="lazy" src={image.url} alt={image.caption || ''}
                  onError={() => setFailedImages((prev) => ({ ...prev, [story.id]: true }))} />}
                <div className="timeline-compare-content">
                  <p className="timeline-index-date">{formatDateRange(story.startDate, story.endDate, timeline.settings.dateFormat)}</p>
                  <h3>{story.title}</h3>
                  {(category || story.groupName) && <small>{[category?.title, story.groupName].filter(Boolean).join(' · ')}</small>}
                  {(story.intro || story.body) && <p>{story.intro || story.body.split(/\n\s*\n/)[0]}</p>}
                  <button type="button" className="studio-tool" onClick={() => {
                    setCompare({ ...comparison, open: false }); onCenterYearChange(story.sortKey); onOpenStoryModal(story);
                  }}>Открыть событие</button>
                </div>
              </article>;
            })}
          </div>
        </section>}

        {listOpen && <section className="timeline-index lenta-scroll" aria-label="Список событий">
          <header><div><h2>События по порядку</h2><small>В списке: {sortedAllStories.length}</small></div>
            <button type="button" className="studio-tool" onClick={() => setListOpen(false)} aria-label="Закрыть список событий"><X size={15} /></button>
          </header>
          <div className="timeline-index-compare">
            {!comparison ? <button type="button" className="studio-tool" onClick={() => setCompare({ timelineId: timeline.id, ids: [], open: false })}><Columns2 size={15} /> Сравнить события</button> : <>
              <span>Выбрано: {comparedStories.length} из 2</span>
              <button type="button" className="studio-tool" disabled={comparedStories.length !== 2} onClick={() => { setCompare({ ...comparison, open: true }); setListOpen(false); }}>Сравнить</button>
              <button type="button" className="studio-tool" onClick={() => setCompare(null)}>Сбросить</button>
            </>}
          </div>
          {sortedAllStories.length === 0 && <p className="category-empty">Нет событий по текущим фильтрам.</p>}
          <ol>
            {sortedAllStories.map((story) => {
              const category = timeline.categories.find((item) => item.id === story.categoryId);
              const checked = comparison?.ids.includes(story.id) ?? false;
              return <li key={story.id} className={comparison ? 'timeline-index-pick' : undefined}>
                {comparison && <input type="checkbox" aria-label={`Выбрать для сравнения: ${story.title}`} checked={checked}
                  disabled={!checked && comparedStories.length >= 2}
                  onChange={() => setCompare({ ...comparison, ids: checked ? comparison.ids.filter((id) => id !== story.id) : [...comparedStories.map((item) => item.id), story.id] })} />}
                <button type="button" className="timeline-index-event" onClick={() => { setListOpen(false); setTour(null); onCenterYearChange(story.sortKey); onOpenStoryModal(story); }}>
                  <span className="timeline-index-date">{formatDateRange(story.startDate, story.endDate, timeline.settings.dateFormat)}</span>
                  <span className="timeline-index-description"><strong>{story.title}</strong>
                    {category && <small><span className="timeline-index-dot" style={{ backgroundColor: category.color }} />{category.title}</small>}
                    {story.intro && <span className="timeline-index-intro">{story.intro}</span>}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>;
            })}
          </ol>
        </section>}

        {tourStory && <div className="timeline-tour" role="region" aria-label="Показ хронологии">
          <button type="button" className="studio-tool" disabled={tourIndex === 0} onClick={() => goToTourStep(tourIndex - 1, false)} aria-label="Предыдущее событие"><ChevronLeft size={15} /></button>
          <button type="button" className="studio-tool" onClick={() => goToTourStep(tourIndex, !tourPlaying)} aria-label={tourPlaying ? 'Пауза' : 'Автопоказ'}>{tourPlaying ? <Pause size={15} /> : <Play size={15} />}</button>
          <button type="button" className="timeline-tour-title" onClick={() => { goToTourStep(tourIndex, false); onOpenStoryModal(tourStory); }}>
            <small>{tourIndex + 1} / {sortedAllStories.length} · {formatTimelineDate(tourStory.startDate, 'yyyy')}</small>
            <strong>{tourStory.title}</strong>
          </button>
          <button type="button" className="studio-tool" disabled={tourIndex + 1 >= sortedAllStories.length} onClick={() => goToTourStep(tourIndex + 1, false)} aria-label="Следующее событие"><ChevronRight size={15} /></button>
          <button type="button" className="studio-tool" onClick={() => setTour(null)} aria-label="Завершить показ"><X size={15} /></button>
        </div>}

        {/* TOP-LEFT ACTIVE PERIOD OVERLAY (cleanly below date badge on narrow mobile!) */}
        {!categoryBoard && activePeriod && (
          <div className="pointer-events-none absolute top-10 sm:top-3.5 left-3.5 sm:left-4 z-30 max-w-[260px] sm:max-w-sm">
            <h2
              className={`text-base sm:text-2xl font-bold tracking-tight text-white drop-shadow leading-tight ${headingFontClass}`}
            >
              {activePeriod.title}
            </h2>
            <p className="mt-0.5 text-[10px] sm:text-[11px] font-semibold tracking-wider text-white/80 uppercase font-timeline-mono">
              {formatTimelineDate(activePeriod.startDate, 'MMMM yyyy')} —{' '}
              {formatTimelineDate(activePeriod.endDate, 'MMMM yyyy')}
            </p>
          </div>
        )}

        {/* TOP-CENTER CURRENT DATE INDICATOR (matches screenshot!) */}
        <div className="pointer-events-none absolute top-2 left-1/2 z-30 -translate-x-1/2">
          <div
            data-testid="current-date-indicator"
            className="rounded-sm bg-gradient-to-r from-transparent via-black/70 to-transparent px-8 sm:px-10 py-1 text-center text-xs sm:text-sm font-semibold tracking-wide text-white whitespace-nowrap font-timeline-mono"
          >
            {centerIndicator}
          </div>
        </div>

        {/* LEFT / RIGHT FLOATING STORY JUMP ARROWS */}
        <button
          type="button"
          onClick={() => jumpToAdjacentStory(-1)}
          aria-label="Перейти к предыдущей истории на шкале"
          className="absolute bottom-3.5 left-3 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white/80 backdrop-blur-sm transition-colors hover:bg-black/75 hover:text-white"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => jumpToAdjacentStory(1)}
          aria-label="Перейти к следующей истории на шкале"
          className="absolute bottom-3.5 left-16 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white/80 backdrop-blur-sm transition-colors hover:bg-black/75 hover:text-white"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        {/* BOTTOM-RIGHT FLOATING VIEW TOOLS WRENCH BUTTON (matches screenshot!) */}
        <div className="absolute right-3.5 bottom-3.5 z-30 flex items-end gap-2">
          <button type="button" className="studio-tool" aria-label="Список событий" title="Список событий" aria-expanded={listOpen} onClick={() => { setQuiz(null); setTour(null); setToolsOpen(false); if (comparison?.open) setCompare({ ...comparison, open: false }); setListOpen(!listOpen); }}><List size={15} /></button>
          {categoryBoard && timeline.settings.showZoomControls && <button type="button" className="studio-tool" onClick={() => fitRange(timeline.startYear, timeline.endYear)}>Вся шкала</button>}
          {timeline.settings.show3dButton && (
            <button
              type="button"
              onClick={onToggleViewMode}
              className={`flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold shadow-lg backdrop-blur-md transition-colors whitespace-nowrap ${
                timeline.look.viewMode === '3d'
                  ? 'border-white/40 bg-white text-[#14111d]'
                  : 'border-white/20 bg-black/65 text-white hover:bg-black/85'
              }`}
              aria-label="Переключить 2D и 3D-вид"
            >
              <Box className="h-3.5 w-3.5" />
              {timeline.look.viewMode === '3d' ? '2D-вид' : '3D-вид'}
            </button>
          )}

          <button
            type="button"
            onClick={() => { setQuiz(null); setListOpen(false); if (comparison?.open) setCompare({ ...comparison, open: false }); setToolsOpen((o) => !o); }}
            aria-label="Инструменты просмотра шкалы"
            aria-expanded={toolsOpen}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#1a1626] shadow-lg transition-transform hover:scale-105"
          >
            {toolsOpen ? <X className="h-4 w-4" /> : <Settings className="h-4 w-4" />}
          </button>
        </div>

        {/* VIEW TOOLS POPOVER */}
        {toolsOpen && (
          <div className="absolute right-3.5 bottom-14 z-40 max-h-[calc(100%-4rem)] w-72 max-w-[calc(100%-1.75rem)] overflow-auto rounded-xl border border-white/15 bg-[#112238]/95 p-4 text-white shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-bold tracking-wide text-white/90">
                Инструменты просмотра
              </span>
              <button
                type="button"
                onClick={() => { if (fullscreen) void document.exitFullscreen().catch(() => {}); setExpanded(false); onOpenAbout(); }}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-300 hover:text-indigo-200"
              >
                <Compass className="h-3.5 w-3.5" />
                О шкале
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {new Set(sortedAllStories.map((story) => story.sortKey)).size >= 3 && <button type="button" className="studio-tool" onClick={startQuiz}><GraduationCap size={15} /> Хроноквиз</button>}
              {sortedAllStories.length > 0 && <button type="button" className="studio-tool" onClick={() => { goToTourStep(0, false); setToolsOpen(false); }}><Play size={14} /> Показ событий</button>}
              {timeline.look.backgroundImage && <button type="button" className="studio-tool" aria-pressed={backgroundVisible} onClick={() => setBackgroundVisible(!backgroundVisible)}><ImageIcon size={14} /> Фон: {backgroundVisible ? 'вкл.' : 'выкл.'}</button>}
              <button type="button" className="studio-tool" aria-expanded={shortcutsVisible} onClick={() => setShortcutsVisible(!shortcutsVisible)}>Горячие клавиши</button>
            </div>
            {shortcutsVisible && <p className="mt-2 text-xs text-slate-200">Переведите фокус на шкалу клавишей Tab. ← / → — события, + / − — масштаб, 0 — вся шкала.</p>}

            {timeline.settings.showSearch && (
              <div className="mt-3">
                <label className="sr-only" htmlFor="canvas-story-search">
                  Поиск историй на шкале
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-white/50" />
                  <input
                    id="canvas-story-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Найти событие или год..."
                    className="w-full rounded-lg border border-white/15 bg-white/10 py-1.5 pr-3 pl-8 text-xs text-white placeholder:text-white/45 focus:border-white/40 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {timeline.settings.showSearch && searchQuery.trim() && <div className="mt-2" aria-label="Результаты поиска">
              <p className="mb-1 text-xs text-slate-300" role="status">Найдено: {sortedAllStories.length}</p>
              <ul className="max-h-32 space-y-1 overflow-auto">
                {sortedAllStories.slice(0, 30).map((story) => <li key={story.id}>
                  <button type="button" className="w-full rounded bg-white/10 px-2 py-1 text-left text-xs hover:bg-white/20"
                    onClick={() => { onCenterYearChange(story.sortKey); setToolsOpen(false); onOpenStoryModal(story); }}>
                    <span className="mr-2 text-sky-300">{formatTimelineDate(story.startDate, 'yyyy')}</span>{story.title}
                  </button>
                </li>)}
              </ul>
              {sortedAllStories.length > 30 && <p className="mt-1 text-xs text-slate-300">Первые 30 результатов. Уточните запрос.</p>}
              <button type="button" className="mt-1 text-xs text-sky-300" onClick={() => setSearchQuery('')}>Сбросить поиск</button>
            </div>}

            {timeline.settings.showZoomControls && (
              <div className="mt-3">
                <div className="flex items-center justify-between text-xs text-white/75">
                  <span>Масштаб</span>
                  <span className="font-timeline-mono">{timeline.look.zoom}%</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onZoomChange(Math.max(1, timeline.look.zoom - 10))}
                    aria-label="Уменьшить масштаб"
                    className="flex h-7 w-7 items-center justify-center rounded bg-white/10 hover:bg-white/20"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={timeline.look.zoom}
                    onChange={(e) => onZoomChange(Number(e.target.value))}
                    aria-label="Ползунок масштаба"
                    className="h-1.5 flex-1 accent-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={() => onZoomChange(Math.min(100, timeline.look.zoom + 10))}
                    aria-label="Увеличить масштаб"
                    className="flex h-7 w-7 items-center justify-center rounded bg-white/10 hover:bg-white/20"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {timeline.categories.length > 0 && (
              <div className="mt-3 border-t border-white/10 pt-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white/80">
                  <Layers className="h-3.5 w-3.5" />
                  Фильтр категорий
                </div>
                <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto lenta-scroll">
                  {timeline.categories.map((cat) => {
                    const active = !hiddenCategoryIds.includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className="flex cursor-pointer items-center gap-2 text-xs text-white/85"
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleCategoryFilter(cat.id)}
                          className="h-3.5 w-3.5 rounded accent-indigo-400"
                        />
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate">{cat.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SIGNATURE INTERACTIVE BOTTOM SCRUBBER & RULER */}
      {timeline.settings.showMinimap && (
        <BottomScrubber
          timeline={timeline}
          columns={columns}
          centerYear={centerYear}
          visibleSpan={visibleSpan}
          onCenterYearChange={onCenterYearChange}
        />
      )}
    </div>
  );
};
