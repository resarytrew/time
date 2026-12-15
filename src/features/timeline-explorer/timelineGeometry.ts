import { timeViewport, zoomViewport, panViewport, type TimeViewport } from '../../domain/time/TimeViewport';
import { processEnd } from '../../domain/timeline/processes';
import { dateToDecimalYear } from '../../domain/time/calendar';
import type { AxisColumn, PositionedStory, Positioned3DCard } from '../../utils/timelineMath';
import type { Period } from '../../types/timeline';
import type { Story, TimelineData } from '../../types/timeline';
import {
  buildAxisColumns,
  computeVisibleSpan,
  getActivePeriod,
  layoutStories2D,
  layoutStories3D,
} from '../../utils/timelineMath';

export function computeInitialCenterYear(tl: TimelineData): number {
  const sorted = [...tl.stories].sort((a, b) => a.sortKey - b.sortKey);
  if (tl.look.zoom === 1) return (tl.startYear + tl.endYear) / 2;
  if (tl.processes.length && (tl.opensAt === 'first' || tl.opensAt === 'last')) {
    if (tl.opensAt === 'first')
      return Math.min(sorted[0]?.sortKey ?? Infinity, ...tl.processes.map((p) => dateToDecimalYear(p.startDate)));
    return Math.max(sorted.at(-1)?.sortKey ?? -Infinity, ...tl.processes.map((p) => processEnd(p.endDate)));
  }
  if (tl.opensAt === 'first' && sorted.length > 0) {
    return sorted[0].sortKey + Math.min(5.2, (tl.endYear - tl.startYear) * 0.085);
  }
  if (tl.opensAt === 'last' && sorted.length > 0) {
    return sorted[sorted.length - 1].sortKey;
  }
  if (tl.opensAt === 'today') {
    return new Date().getFullYear();
  }
  return tl.startYear;
}

export interface TimelineViewportModel {
  window: TimeViewport;
  totalSpan: number;
  categoryBoard: boolean;
  centerYear: number;
  visibleSpan: number;
  viewStart: number;
  viewEnd: number;
}
export interface TimelineLayout {
  columns: AxisColumn[];
  placed2D: (PositionedStory & { top: number; durationWidth: number | null })[];
  placed3D: (Positioned3DCard & { rotation: number; offsetX: number })[];
  height: number;
  bands: { period: Period; leftPct: number; widthPct: number }[];
  activePeriod: Period | null;
}
export interface Navigation {
  fitRange: (from: number, to: number) => void;
  zoom: number;
  zoomLabel: string;
}
export function getViewport(
  timeline: Pick<TimelineData, 'startYear' | 'endYear' | 'look'>,
  requestedYear: number,
  widthPx = 1000,
): TimelineViewportModel {
  const categoryBoard = timeline.look.viewMode === '2d' && timeline.look.layout === 'categories';
  const totalSpan = Math.max(1, timeline.endYear - timeline.startYear);
  const visibleSpan = computeVisibleSpan(totalSpan, timeline.look.zoom);
  const halfRange = Math.min(visibleSpan, totalSpan) / 2;
  const centerYear = categoryBoard
    ? Math.max(timeline.startYear + halfRange, Math.min(timeline.endYear - halfRange, requestedYear))
    : requestedYear;
  const window = timeViewport(centerYear, visibleSpan, widthPx);
  return { window, totalSpan, visibleSpan, centerYear, viewStart: window.start, viewEnd: window.end, categoryBoard };
}

export function clampYear(startYear: number, endYear: number, y: number) {
  const margin = Math.max(1, endYear - startYear) * 0.05;
  return Math.max(startYear - margin, Math.min(endYear + margin, y));
}
export function wheelViewport(view: TimelineViewportModel, zoom: number, delta: number, anchor: number) {
  const next = Math.max(1, Math.min(100, zoom + (delta < 0 ? 6 : -6)));
  return {
    zoom: next,
    window: zoomViewport(view.window, view.visibleSpan / computeVisibleSpan(view.totalSpan, next), anchor),
  };
}
export function wheelPan(window: TimeViewport, delta: number, horizontal: boolean) {
  return panViewport(window, (-delta * window.widthPx) / (horizontal ? 600 : 700));
}
export function resizeRange(total: number, side: string, edge: number, year: number) {
  const dir = side === 'left' ? -1 : 1;
  const min = computeVisibleSpan(total, 100);
  const target = Math.max(min, dir * (year - edge));
  const max = computeVisibleSpan(total, 1);
  const zoom = Math.max(1, Math.min(100, 1 + (99 * Math.log(target / max)) / Math.log(min / max)));
  return { zoom, center: edge + (dir * computeVisibleSpan(total, zoom)) / 2 };
}
export function zoomForRange(totalSpan: number, from: number, to: number) {
  const wanted = Math.max(0.6, (to - from) * 1.2);
  let zoom = 1;
  while (zoom < 100 && computeVisibleSpan(totalSpan, zoom + 1) >= wanted) zoom++;
  return zoom;
}
export function layoutTimeline(
  timeline: Pick<TimelineData, 'categories' | 'look' | 'periods'>,
  filteredStories: Story[],
  viewport: TimelineViewportModel,
  stageWidth = viewport.window.widthPx,
): TimelineLayout {
  const {
    window: { start: viewStart, end: viewEnd, center: centerYear },
    categoryBoard,
    visibleSpan,
  } = viewport;
  const maxColumns = Math.max(4, Math.min(16, Math.floor(stageWidth / 89)));
  const columns = buildAxisColumns(viewStart, viewEnd, maxColumns);
  const cards =
    categoryBoard || timeline.look.viewMode !== '2d'
      ? []
      : layoutStories2D(
          filteredStories.filter((s) => !s.processId),
          timeline.categories,
          viewStart,
          viewEnd,
          timeline.look.layout,
          timeline.look.spacing,
          timeline.look.primaryColor,
          stageWidth,
        );
  const placed2D = cards.map((item) => {
    const { xPct, endXPct, lane } = item;
    return {
      ...item,
      top: 94 + lane * 174,
      durationWidth:
        endXPct !== null && endXPct > xPct + 1
          ? Math.min((stageWidth * (100 - xPct)) / 100, Math.max(12, ((endXPct - xPct) * stageWidth) / 100))
          : null,
    };
  });
  const height = (Math.max(0, ...cards.map((item) => item.lane)) + 1) * 174 + 22;
  const slides =
    timeline.look.viewMode !== '3d'
      ? []
      : layoutStories3D(
          filteredStories,
          timeline.categories,
          centerYear,
          visibleSpan,
          timeline.look.primaryColor,
          timeline.look.panel3dDepth,
        );
  const placed3D = slides.map((card) => ({
    ...card,
    offsetX: card.translateX * Math.min(1, Math.max(0.72, stageWidth / 1120)),
    rotation: -Math.sign(card.translateX) * 26,
  }));
  const bands = timeline.periods.flatMap((period) => {
    const pStart = dateToDecimalYear(period.startDate);
    const pEnd = dateToDecimalYear(period.endDate);
    const leftPct = ((pStart - viewStart) / visibleSpan) * 100;
    const widthPct = ((pEnd - pStart) / visibleSpan) * 100;
    return leftPct + widthPct < 0 || leftPct > 100 ? [] : [{ period, leftPct, widthPct: Math.max(1, widthPct) }];
  });
  const activePeriod = getActivePeriod(timeline.periods, centerYear);
  return { columns, placed2D, height, placed3D, bands, activePeriod };
}
