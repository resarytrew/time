import { boardWidth } from './boardGeometry';
import { panViewport, type TimeViewport } from '../../domain/time/TimeViewport';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatDecimalYearIndicator } from '../../utils/dateUtils';
import type { useTimelineFilters } from './useTimelineFilters';
import type { TimelineCanvasProps } from './types';
import { getViewport, layoutTimeline, zoomForRange, clampYear, wheelViewport, wheelPan } from './timelineGeometry';

export function useTimelineViewport(
  { timeline, centerYear: requestedYear, onCenterYearChange, onZoomChange }: TimelineCanvasProps,
  { filteredStories, sortedAllStories }: ReturnType<typeof useTimelineFilters>,
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(1000);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; window: TimeViewport } | null>(null);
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
  const widthPx =
    timeline.look.layout === 'categories' && timeline.look.viewMode === '2d'
      ? boardWidth(stageWidth).track
      : stageWidth;
  const viewport = useMemo(
    () => getViewport(timeline, requestedYear, widthPx),
    [
      timeline.startYear,
      timeline.endYear,
      timeline.look.layout,
      timeline.look.zoom,
      timeline.look.viewMode,
      requestedYear,
      widthPx,
    ],
  );
  const { categoryBoard, centerYear, visibleSpan, viewStart, totalSpan } = viewport;
  const { columns, placed2D, placed3D, height, bands, activePeriod } = useMemo(
    () => layoutTimeline(timeline, filteredStories, viewport, stageWidth),
    [
      timeline.categories,
      timeline.periods,
      timeline.look.layout,
      timeline.look.spacing,
      timeline.look.primaryColor,
      timeline.look.panel3dDepth,
      filteredStories,
      viewport,
      stageWidth,
    ],
  );
  const clampCenter = (year: number) => clampYear(timeline.startYear, timeline.endYear, year);
  const centerIndicator = formatDecimalYearIndicator(centerYear, visibleSpan);
  const snapshot = { viewport, startYear: timeline.startYear, endYear: timeline.endYear, zoom: timeline.look.zoom };
  const latestRef = useRef(snapshot);
  latestRef.current = snapshot;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as Element).closest('.timeline-index,.timeline-compare,.timeline-tour')) return;
    if (
      (e.target as HTMLElement).closest(
        'button, a, input, select, textarea, [data-story-card="true"], .lenta-settings-popover, .lenta-corner-right',
      )
    )
      return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX, window: viewport.window };
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !stageRef.current) return;
    const drag = dragStartRef.current;
    onCenterYearChange(clampCenter(panViewport(drag.window, e.clientX - drag.x).center));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element).closest('.timeline-index,.timeline-compare,.periods')) return;
      const { viewport: view, startYear, endYear, zoom } = latestRef.current;
      const clamp = (y: number) => clampYear(startYear, endYear, y);
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        onCenterYearChange(clamp(wheelPan(view.window, e.deltaX, true).center));
      } else if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const area = el.querySelector('.lane-body')?.getBoundingClientRect() ?? el.getBoundingClientRect();
        const next = wheelViewport(view, zoom, e.deltaY, e.clientX - area.left);
        onCenterYearChange(clamp(next.window.center));
        onZoomChange(next.zoom);
      } else {
        if (
          (e.target as Element | null)?.closest(
            '[data-category-board], .timeline-index, .timeline-compare, .linear-scroll',
          )
        )
          return;
        // Vertical scroll pans the timeline.
        e.preventDefault();
        onCenterYearChange(clamp(wheelPan(view.window, e.deltaY, false).center));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onCenterYearChange, onZoomChange]);
  const [jumpId, setJumpId] = useState<string | null>(null);
  const jumpToAdjacentStory = (dir: -1 | 1) => {
    if (sortedAllStories.length === 0) return;
    if (categoryBoard) {
      const i = sortedAllStories.findIndex((s) => s.id === jumpId);
      const next =
        sortedAllStories[
          i < 0
            ? dir > 0
              ? 0
              : sortedAllStories.length - 1
            : (i + dir + sortedAllStories.length) % sortedAllStories.length
        ];
      setJumpId(next.id);
      onCenterYearChange(next.sortKey);
      return;
    }
    if (dir === 1) {
      const next = sortedAllStories.find((s) => s.sortKey > centerYear) ?? sortedAllStories[0];
      onCenterYearChange(next.sortKey);
    } else {
      const prev =
        [...sortedAllStories].reverse().find((s) => s.sortKey < centerYear) ??
        sortedAllStories[sortedAllStories.length - 1];
      onCenterYearChange(prev.sortKey);
    }
  };
  const fitRange = (from: number, to: number) => {
    onZoomChange(zoomForRange(totalSpan, from, to));
    onCenterYearChange(clampCenter((from + to) / 2));
  };
  const zoom = timeline.look.zoom;
  const zoomLabel = Math.round((100 * totalSpan * 1.05) / visibleSpan) + '%';
  return {
    window: viewport.window,
    stageRef,
    stageWidth,
    dragging,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    categoryBoard,
    centerYear,
    visibleSpan,
    viewStart,
    totalSpan,
    columns,
    placed2D,
    placed3D,
    height,
    bands,
    activePeriod,
    centerIndicator,
    jumpId,
    setJumpId,
    jumpToAdjacentStory,
    fitRange,
    zoom,
    zoomLabel,
  };
}
