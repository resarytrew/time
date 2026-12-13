import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatDecimalYearIndicator } from '../../utils/dateUtils';
import type { useTimelineFilters } from './useTimelineFilters';
import type { TimelineCanvasProps } from './types';
import { getViewport, layoutTimeline, zoomForRange, clampYear, zoomAt, panByPixels } from './timelineGeometry';

export function useTimelineViewport(
  { timeline, centerYear: requestedYear, onCenterYearChange, onZoomChange }: TimelineCanvasProps,
  { filteredStories, sortedAllStories }: ReturnType<typeof useTimelineFilters>,
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(1000);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; startCenter: number } | null>(null);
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
  const viewport = useMemo(
    () => getViewport(timeline, requestedYear),
    [
      timeline.startYear,
      timeline.endYear,
      timeline.look.layout,
      timeline.look.zoom,
      timeline.look.viewMode,
      requestedYear,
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
  const snapshot = {
    centerYear,
    visibleSpan,
    totalSpan,
    startYear: timeline.startYear,
    endYear: timeline.endYear,
    zoom: timeline.look.zoom,
  };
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
    dragStartRef.current = { x: e.clientX, startCenter: centerYear };
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !stageRef.current) return;
    const width = stageRef.current.querySelector('.lane-body')?.clientWidth || stageRef.current.clientWidth || 1000;
    const dx = e.clientX - dragStartRef.current.x;
    onCenterYearChange(clampCenter(panByPixels(dragStartRef.current.startCenter, dx, width, visibleSpan)));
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
      const { centerYear: cy, visibleSpan: vs, totalSpan: ts, startYear, endYear, zoom } = latestRef.current;
      const clamp = (y: number) => clampYear(startYear, endYear, y);
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        const shift = (e.deltaX / 600) * vs;
        onCenterYearChange(clamp(cy + shift));
      } else if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const nextZoom = Math.max(1, Math.min(100, zoom + (e.deltaY < 0 ? 6 : -6)));
        const area = el.querySelector('.lane-body')?.getBoundingClientRect() ?? el.getBoundingClientRect();
        onCenterYearChange(clamp(zoomAt(cy, vs, ts, nextZoom, (e.clientX - area.left) / area.width)));
        onZoomChange(nextZoom);
      } else {
        if (
          (e.target as Element | null)?.closest(
            '[data-category-board], .timeline-index, .timeline-compare, .linear-scroll',
          )
        )
          return;
        // Vertical scroll pans the timeline.
        e.preventDefault();
        const shift = (e.deltaY / 700) * vs;
        onCenterYearChange(clamp(cy + shift));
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
      const next = sortedAllStories.find((s) => s.sortKey > centerYear + 0.001) ?? sortedAllStories[0];
      onCenterYearChange(next.sortKey);
    } else {
      const prev =
        [...sortedAllStories].reverse().find((s) => s.sortKey < centerYear - 0.001) ??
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
