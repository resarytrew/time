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

export function getViewport(timeline: Pick<TimelineData, 'startYear' | 'endYear' | 'look'>, requestedYear: number) {
  const categoryBoard = timeline.look.viewMode === '2d' && timeline.look.layout === 'categories';
  const totalSpan = Math.max(1, timeline.endYear - timeline.startYear);
  const visibleSpan = computeVisibleSpan(totalSpan, timeline.look.zoom);
  const halfRange = Math.min(visibleSpan, totalSpan) / 2;
  const centerYear = categoryBoard
    ? Math.max(timeline.startYear + halfRange, Math.min(timeline.endYear - halfRange, requestedYear))
    : requestedYear;
  const viewStart = centerYear - visibleSpan / 2;
  const viewEnd = centerYear + visibleSpan / 2;
  return { totalSpan, visibleSpan, centerYear, viewStart, viewEnd, categoryBoard };
}

export function clampYear(startYear: number, endYear: number, y: number) {
  const margin = Math.max(1, endYear - startYear) * 0.05;
  return Math.max(startYear - margin, Math.min(endYear + margin, y));
}
export function panByPixels(center: number, dx: number, width: number, span: number) {
  return center - (dx / width) * span;
}
export function zoomAt(center: number, span: number, totalSpan: number, zoom: number, ratio: number) {
  return center + (Math.max(0, Math.min(1, ratio)) - 0.5) * (span - computeVisibleSpan(totalSpan, zoom));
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
  viewport: ReturnType<typeof getViewport>,
  stageWidth: number,
) {
  const { viewStart, viewEnd, categoryBoard, centerYear, visibleSpan } = viewport;
  const maxColumns = Math.max(4, Math.min(16, Math.floor(stageWidth / 89)));
  const columns = buildAxisColumns(viewStart, viewEnd, maxColumns);
  const cards =
    categoryBoard || timeline.look.viewMode !== '2d'
      ? []
      : layoutStories2D(
          filteredStories,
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
    const pStart = period.startDate.era === 'BC' ? -period.startDate.year : period.startDate.year;
    const pEnd = period.endDate.era === 'BC' ? -period.endDate.year : period.endDate.year;
    const leftPct = ((pStart - viewStart) / visibleSpan) * 100;
    const widthPct = ((pEnd - pStart) / visibleSpan) * 100;
    return leftPct + widthPct < 0 || leftPct > 100 ? [] : [{ period, leftPct, widthPct: Math.max(1, widthPct) }];
  });
  const activePeriod = getActivePeriod(timeline.periods, centerYear);
  return { columns, placed2D, height, placed3D, bands, activePeriod };
}
