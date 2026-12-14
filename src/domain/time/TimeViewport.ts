import type { TimeCoordinate } from './calendar';

// start/end are the coordinates at the left/right edge in astronomical years.
// widthPx is the usable track width in CSS pixels. scale = CSS pixels per year.
export interface TimeViewport {
  readonly start: TimeCoordinate;
  readonly end: TimeCoordinate;
  readonly center: TimeCoordinate;
  readonly widthPx: number;
  readonly scale: number;
}
export function timeViewport(center: TimeCoordinate, span: number, widthPx: number): TimeViewport {
  const start = center - span / 2,
    end = center + span / 2,
    scale = widthPx / span;
  if (!(widthPx > 0 && end > start && scale > 0 && [start, end, scale].every(Number.isFinite)))
    throw new RangeError('Invalid viewport');
  return { start, end, center, widthPx, scale };
}
export function pixelAt(v: TimeViewport, date: TimeCoordinate) {
  return (date - v.start) * v.scale;
}
export function timeAt(v: TimeViewport, x: number) {
  return v.start + x / v.scale;
}
// Dragging the content to the right moves the center into the past.
export function panViewport(v: TimeViewport, deltaPx: number): TimeViewport {
  return timeViewport(v.center - deltaPx / v.scale, v.widthPx / v.scale, v.widthPx);
}
// factor > 1 zooms in. The coordinate under the pointer remains stationary.
export function zoomViewport(v: TimeViewport, factor: number, anchorPx: number): TimeViewport {
  if (!Number.isFinite(factor) || factor <= 0) throw new RangeError('Invalid zoom factor');
  const anchor = timeAt(v, Math.max(0, Math.min(v.widthPx, anchorPx)));
  return timeViewport(anchor + (v.center - anchor) / factor, v.widthPx / v.scale / factor, v.widthPx);
}
