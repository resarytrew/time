import type { HistoricalProcess } from '../types/timeline';
import { dateToDecimalYear } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { processDates } from './dateUtils';
import { block, rect, sans, type Context } from './posterCanvas';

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
  const ends: number[] = [];
  return [...processes]
    .sort((a, b) => startOf(a) - startOf(b))
    .map((process) => {
      const from = x(startOf(process)),
        to = x(processEnd(process.endDate));
      // Reserve room for the label separately, never stretch the time interval.
      const width = Math.min(
        right - left,
        Math.max(to - from, Math.min(540, Math.max(320, process.title.length * 11 + 76))),
      );
      const labelX = Math.max(left, Math.min(right - width, (from + to - width) / 2));
      let row = 0;
      while (ends[row] + 12 > labelX) row++;
      ends[row] = labelX + width;
      return { process, row, from, to, labelX, width };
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
) {
  const heights: number[] = [];
  const labels = bars.map((bar) => {
    const { process, row, width } = bar;
    const range = processDates(process);
    ctx.font = '800 20px ' + sans;
    const inline = ctx.measureText(range + '    ' + process.title).width <= width - 68;
    const title = block(ctx, process.title, width - 68, 20, 800, sans, 1.2);
    const date = block(ctx, range, width - 68, inline ? 20 : 17, 800, sans, 1.2);
    const height = inline ? title.height : date.height + title.height + 3;
    heights[row] = Math.max(heights[row] ?? 0, height + 24);
    return { ...bar, title, date, range, inline, height };
  });
  let height = 0;
  const offsets = heights.map((h) => {
    height += h + 10;
    return height - 10 - h;
  });
  return {
    height,
    draw(top: number) {
      for (const b of labels) {
        const { process, row, from, to, labelX, width, title, date, range, inline } = b;
        const y = top + offsets[row],
          h = heights[row];
        rect(ctx, labelX, y, width, h, 8, background);
        const center = labelX + width / 2;
        ctx.save();
        ctx.font = '800 20px ' + sans;
        const dateWidth = ctx.measureText(range + '    ').width;
        const textX = inline ? center - (dateWidth + ctx.measureText(process.title).width) / 2 + 22 : labelX + 54;
        const textY = y + (h - b.height) / 2 - 2;
        processMark(ctx, keys.get(process.id)!, textX - 29, y + h / 2 - 2, color, background);
        date.draw(textX, textY, color);
        title.draw(inline ? textX + dateWidth : textX, inline ? textY : textY + date.height + 3, ink);
        const baseline = y + h - 3;
        rect(ctx, from, baseline - 2, Math.max(1, to - from), 4, 2, color);
        for (const x of [from, to]) rect(ctx, x - 3, baseline - 6, 6, 9, 2, color);
        ctx.restore();
      }
    },
  };
}
