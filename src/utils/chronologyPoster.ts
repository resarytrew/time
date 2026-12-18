import type { TimelineData } from '../types/timeline';
import { dateToDecimalYear, yearLabel } from '../domain/time/calendar';
import { buildAxisColumns } from './timelineMath';
import { chronologyLayout, chronologyYears, inset } from './chronologyLayout';
import { posterDate, posterDimensions, posterWidth as W } from './posterLayout';
import { block, cover, display, rect, slab, type Context, type posterPhotos } from './posterCanvas';
import { processKeys, processMark, processStrip } from './posterProcesses';

const ink = '#281a12',
  wine = '#941c12',
  paper = '#fff6e3';
type Layout = ReturnType<typeof chronologyLayout>;

function drawRuler(ctx: Context, axis: Layout, y: number) {
  const { start, span, last, x } = axis;
  const cols = buildAxisColumns(start, start + span, 10);
  const end = Math.floor(last);
  const first = x(start),
    right = x(start + span);
  rect(ctx, first, y, W - 2 * inset, 2, 0, ink);
  ctx.font = '900 22px ' + slab;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const ticks = [{ time: start, label: yearLabel(start) }];
  if (end > start) ticks.push({ time: end, label: yearLabel(end) });
  for (const col of cols) {
    const step = col.endYear - col.startYear;
    const divisions = step >= 5 ? Math.min(10, step) : step >= 1 ? 4 : 1;
    for (let i = 0; i < divisions; i++) {
      const left = x(col.startYear + (step * i) / divisions);
      if (left < first || left > right) continue;
      rect(ctx, left - 0.8, y - 8, 1.6, 9, 0, ink);
    }
    const time = col.startYear;
    if (time <= start || time >= start + span) continue;
    const label = col.label;
    if (
      ticks.some(
        (t) =>
          Math.abs(x(t.time) - x(time)) < (ctx.measureText(t.label).width + ctx.measureText(label).width) / 2 + 22,
      )
    )
      continue;
    ticks.push({ time, label });
  }
  for (const { time, label } of ticks) {
    const left = x(time);
    rect(ctx, left - 1.2, y - 17, 2.4, 18, 0, ink);
    ctx.fillStyle = ink;
    ctx.fillText(label, left, y + 7, 2 * inset - 12);
  }
}

export async function chronologyPoster(
  ctx: Context,
  timeline: TimelineData,
  photos: ReturnType<typeof posterPhotos>,
  images?: ReadonlyMap<string, string>,
) {
  const axis = chronologyLayout(timeline);
  const keys = processKeys(timeline.processes);
  const teal = '#195957';
  const processes = processStrip(ctx, axis.processes, keys, teal, '#cac5ad', ink);
  const head = (size: number) =>
    block(ctx, (timeline.title || 'Лента').toUpperCase(), W - 144, size, 700, display, 1.1, 0.94);
  let title = head(61);
  for (let size = 59; title.height > 74 && size >= 37; size -= 2) title = head(size);
  const arrowHeight = Math.max(76, title.height + 18);
  const bands = axis.bands.map((b) => {
    const rowText = b.years + '   ' + b.title;
    const size = Math.min(32, Math.max(19, b.labelWidth / 12));
    ctx.font = '900 ' + size + 'px ' + slab;
    const measure = ctx.measureText(rowText).width;
    const factor = Math.min(0.94, (b.labelWidth - 18) / measure);
    const wrapped = factor < 0.7 ? block(ctx, b.title, b.labelWidth - 14, size, 900, slab, 1.16, 0.88) : undefined;
    return { ...b, size, measure, factor, wrapped };
  });
  const bandHeight = Math.max(52, ...bands.map((b) => (b.wrapped ? b.wrapped.height + b.size + 14 : 0)));
  const stripHeight = (1 + Math.max(-1, ...bands.map((b) => b.row))) * bandHeight;

  async function measureColumn(group: Layout['upper'][number], index: number) {
    const { center, width, events } = group;
    const stacked = events.length > 1;
    const gutter = stacked ? 11 : 0;
    const centerX = center - gutter;
    const notes = [];
    let depth = stacked ? 78 : 84 + (index % 2 === 0 ? 32 : 0);
    for (const { story, anchor } of events) {
      const src = images?.get(story.id);
      const photo = src ? await photos.first([src], 640) : undefined;
      const years =
        axis.span < 5
          ? posterDate(story, timeline.settings.dateFormat)
          : chronologyYears(story.sortKey, story.endDate ? dateToDecimalYear(story.endDate) : story.sortKey);
      const yearSize = years.length <= 5 ? 61 : years.length <= 10 ? 39 : 28;
      const date = block(ctx, years, width, yearSize, 700, display, 1.15, 0.88);
      const caption = story.title.replace(/\s+(?=[IVXLCDM]+\b)/g, '\u00a0');
      ctx.font = '900 26px ' + slab;
      const longest = Math.max(...caption.split(' ').map((word) => ctx.measureText(word).width));
      const name = block(
        ctx,
        caption,
        width,
        26,
        900,
        slab,
        1.13,
        Math.max(0.65, Math.min(0.88, (width - 1) / longest)),
      );
      const photoWidth = Math.min(172, width - 12),
        photoHeight = photo ? photoWidth * 0.68 : 0;
      const height = date.height + name.height + 7 + (photo ? photoHeight + 13 : 0);
      const key = story.processId && keys.get(story.processId);
      notes.push({ anchor, depth, height, date, name, photo, photoWidth, photoHeight, key });
      depth += height + 38;
      posterDimensions(depth);
    }
    return { centerX, width, notes, depth: depth - 38 };
  }
  async function side(groups: Layout['upper']) {
    const columns = await Promise.all(groups.map(measureColumn));
    return {
      depth: Math.max(0, ...columns.map((c) => c.depth)),
      draw(base: number, dir: number) {
        for (const { centerX, width, notes } of columns) {
          for (const [index, n] of notes.entries()) {
            const { anchor, depth, height, date, name, photo, photoWidth, photoHeight } = n;
            const top = dir < 0 ? base - depth - height : base + depth;
            const bend =
              index === 0
                ? Math.abs(anchor - centerX) < 18
                  ? anchor
                  : centerX
                : centerX + width / 2 + 10 + 16 * (index / notes.length);
            ctx.strokeStyle = wine;
            ctx.lineWidth = 2;
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(anchor, base);
            const run = notes.length === 1 ? depth - 10 : 58;
            ctx.bezierCurveTo(
              anchor,
              base + dir * run * 0.45,
              bend,
              base + dir * run * 0.55,
              bend,
              base + dir * run,
            );
            ctx.lineTo(bend, base + dir * (depth - 10));
            if (index) ctx.lineTo(centerX, base + dir * (depth - 10));
            ctx.stroke();
            rect(ctx, anchor - 5, base - 5, 10, 10, 5, wine);
            if (n.key) processMark(ctx, n.key, centerX, base + dir * (depth - 19), teal, paper);
            const dateY = top + (photo && dir < 0 ? photoHeight + 13 : 0);
            date.draw(centerX, dateY, wine, 'center');
            name.draw(centerX, dateY + date.height + 7, ink, 'center');
            if (photo)
              cover(
                ctx,
                photo,
                centerX - photoWidth / 2,
                dir < 0 ? top : top + height - photoHeight,
                photoWidth,
                photoHeight,
                6,
              );
          }
        }
      },
    };
  }
  const upper = await side(axis.upper),
    lower = await side(axis.lower);
  const margin = 48;
  const arrowTop = margin + upper.depth + stripHeight + 14;
  const arrowBottom = arrowTop + arrowHeight;
  const ledgerTop = arrowBottom + 74 + lower.depth + margin;
  const height = Math.ceil(ledgerTop + (processes.height ? processes.height + 90 : 0));
  return {
    height,
    draw() {
      rect(ctx, 0, 0, W, height, 0, paper);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      bands.forEach((b, i) => {
        const top = arrowTop - 4 - (b.row + 1) * bandHeight;
        const bg = i % 2 ? '#f4af86' : '#f9d187';
        rect(ctx, b.center - b.labelWidth / 2 + 1, top, b.labelWidth - 2, bandHeight - 2, 0, bg);
        if (b.labelWidth > b.right - b.left + 1)
          rect(ctx, b.left, top + bandHeight - 5, Math.max(2, b.right - b.left), 3, 0, wine);
        if (b.wrapped) {
          const labelTop = top + (bandHeight - b.wrapped.height - b.size - 2) / 2;
          ctx.font = '900 ' + b.size + 'px ' + slab;
          ctx.fillStyle = wine;
          ctx.fillText(b.years, b.center, labelTop + b.size / 2, b.labelWidth - 14);
          b.wrapped.draw(b.center, labelTop + b.size + 2, ink, 'center');
        } else {
          ctx.save();
          ctx.translate(b.center, top + bandHeight / 2 - 1);
          ctx.scale(b.factor, 1);
          ctx.font = '900 ' + b.size + 'px ' + slab;
          ctx.textAlign = 'left';
          ctx.fillStyle = wine;
          ctx.fillText(b.years, -b.measure / 2, 0);
          ctx.fillStyle = ink;
          ctx.fillText(b.title, ctx.measureText(b.years + '   ').width - b.measure / 2, 0);
          ctx.restore();
        }
      });
      ctx.beginPath();
      ctx.moveTo(14, arrowTop);
      ctx.lineTo(W - 62, arrowTop);
      ctx.lineTo(W - 62, arrowTop - 23);
      ctx.lineTo(W - 10, arrowTop + arrowHeight / 2);
      ctx.lineTo(W - 62, arrowBottom + 23);
      ctx.lineTo(W - 62, arrowBottom);
      ctx.lineTo(14, arrowBottom);
      ctx.closePath();
      ctx.fillStyle = '#ae2116';
      ctx.fill();
      title.draw(W / 2 - 16, arrowTop + (arrowHeight - title.height) / 2 + 1, paper, 'center');
      drawRuler(ctx, axis, arrowBottom + 24);
      upper.draw(arrowTop - stripHeight - 14, -1);
      lower.draw(arrowBottom + 74, 1);
      if (processes.height) {
        drawRuler(ctx, axis, ledgerTop + 18);
        processes.draw(ledgerTop + 62);
      }
    },
  };
}
