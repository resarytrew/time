import type { HistoricalProcess } from '../types/timeline';
import { dateToDecimalYear } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { processDates } from './dateUtils';
import { intervalList, type Interval } from './posterIntervals';
import { rect, sans, type Context } from './posterCanvas';

const startOf = (p: HistoricalProcess) => dateToDecimalYear(p.startDate);

// Use the same key on a process and its events, even for simultaneous processes
// with the same title. A coincident date alone never establishes membership.
export function processKeys(processes: HistoricalProcess[]) {
  return new Map(
    [...processes].sort((a, b) => startOf(a) - startOf(b)).map((p, i) => [p.id, String(i + 1).padStart(2, '0')]),
  );
}

export function processBars(
  processes: HistoricalProcess[],
  x: (time: number) => number,
  left: number,
  right: number,
) {
  return [...processes]
    .sort((a, b) => startOf(a) - startOf(b))
    .map((process, row) => {
      const from = x(startOf(process)),
        to = x(processEnd(process.endDate));
      // Each label gets its own full-width row, independent of the duration.
      return { process, row, from, to, labelX: left, width: right - left };
    });
}

export function processMark(ctx: Context, key: string, x: number, y: number, color: string, ink: string) {
  ctx.save();
  rect(ctx, x - 16, y - 14, 32, 28, 8, color);
  ctx.font = '800 16px ' + sans;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  ctx.fillText(key, x, y, 27);
  ctx.restore();
}

export function processStrip(
  ctx: Context,
  bars: ReturnType<typeof processBars>,
  keys: Map<string, string>,
  color: string,
  background: string,
  ink: string,
  events: Interval[] = [],
) {
  const { labelX: left = 0, width = 0 } = bars[0] ?? {};
  const strip = intervalList(
    ctx,
    [
      ...bars.map(({ process, from, to }) => ({
        key: keys.get(process.id),
        name: process.title,
        range: processDates(process),
        left: from - left,
        right: to - left,
      })),
      ...events,
    ].sort((a, b) => a.left - b.left),
    width,
    { ink, accent: color, rule: background },
  );
  return { height: strip.height, draw: (top: number) => strip.draw(left, top) };
}
