import { parseRgb } from './posterColor';
import type { TimelineData } from '../types/timeline';
import { demoPoster } from '../data/demoPoster';
import { chronologyPoster } from './chronologyPoster';
import { editorialPoster } from './editorialPoster';
import { scalePoster } from './scalePoster';
import { getPrimaryImage } from './mediaUtils';
import { processDates } from './dateUtils';
import { buildAxisColumns } from './timelineMath';
import { block, cover, display, posterPhotos, rect, sans, slab, type Context } from './posterCanvas';
import { processBars, processKeys, processMark, processStrip } from './posterProcesses';
import {
  magazineLayout,
  type MagazineEdits,
  type PosterEdits,
  posterDate,
  posterDimensions,
  posterLanes,
  posterRange,
  posterWidth as W,
  trackLeft,
  trackWidth,
  type PosterStyle,
} from './posterLayout';

type Photos = ReturnType<typeof posterPhotos>;
const white = '#f7f9ff';

function accent(color: string) {
  if (!/^#[a-f0-9]{6}$/i.test(color)) return '#b9c9e6';
  const rgb = parseRgb(color);
  const luma = rgb[0] * 0.21 + rgb[1] * 0.72 + rgb[2] * 0.07;
  const mix = Math.max(0, (150 - luma) / (255 - luma || 1));
  return 'rgb(' + rgb.map((c) => Math.round(c + (255 - c) * mix)).join(',') + ')';
}

function ruler(ctx: Context, start: number, span: number, y: number) {
  rect(ctx, trackLeft, y, trackWidth, 1.5, 0, '#7491ad');
  const columns = buildAxisColumns(start, start + span, 10);
  let right = trackLeft - 30;
  ctx.font = '800 22px ' + sans;
  ctx.textAlign = 'center';
  for (const col of columns) {
    const x = trackLeft + (col.leftPct * trackWidth) / 100;
    const steps = col.endYear - col.startYear >= 5 ? 10 : 4;
    for (let i = 0; i < steps; i++) {
      const px = x + (i * col.widthPct * trackWidth) / (100 * steps);
      if (px < trackLeft || px > trackLeft + trackWidth) continue;
      const h = i === 0 ? 21 : i === steps / 2 ? 14 : 8;
      rect(ctx, px - 0.8, y - h, 1.6, h, 0, '#7491ad');
    }
    const half = ctx.measureText(col.label).width / 2;
    if (x < trackLeft || x > trackLeft + trackWidth || x - half < right + 12 || x + half > W - 6) continue;
    ctx.fillStyle = '#bfcede';
    ctx.fillText(col.label, x, y - 28);
    right = x + half;
  }
  ctx.textAlign = 'left';
}

async function classic(ctx: Context, timeline: TimelineData, photos: Photos) {
  const { start, span, label } = posterRange(timeline.stories, timeline.processes);
  const keys = processKeys(timeline.processes);
  const project = (time: number) => trackLeft + ((time - start) / span) * trackWidth;
  const title = block(ctx, timeline.title || 'Лента', 1160, 61, 800, sans, 1.14);
  const axis = 74 + title.height;
  let y = axis + 12;
  const paint: (() => void)[] = [];
  for (const lane of posterLanes(timeline)) {
    const color = accent(lane.color);
    const heading = block(ctx, lane.title, trackLeft - 40, 28, 800, sans, 1.17, 0.88);
    const laneTop = y;
    const events = lane.rows.flatMap((r) => r.cards.map((c) => c.story));
    const compact =
      lane.processes.length > 0 && events.length > 0 && events.every((s) => !getPrimaryImage(s.media));
    if (lane.processes.length) {
      const bars = processBars(lane.processes, project, trackLeft, trackLeft + trackWidth);
      const points = compact
        ? events.map((s) => ({
            name: s.title,
            range: posterDate(s, timeline.settings.dateFormat),
            key: s.processId ? keys.get(s.processId) : undefined,
            point: true,
            left: project(s.sortKey) - trackLeft,
            right: project(s.sortKey) - trackLeft,
          }))
        : [];
      const strip = processStrip(ctx, bars, keys, color, '#33465c', white, points);
      paint.push(() => strip.draw(laneTop + 16));
      y += strip.height + 30;
    }
    for (const row of compact ? [] : lane.rows) {
      const width = row.width;
      const top = y + 16;
      const cards = await Promise.all(
        row.cards.map(async ({ story, left, anchor }) => {
          const image = await photos.first([getPrimaryImage(story.media)?.url ?? ''], 520);
          const side = width > 350 ? 156 : 124;
          const pad = image ? side + 21 : 16;
          const textWidth = width - pad - 10;
          const date = block(
            ctx,
            posterDate(story, timeline.settings.dateFormat),
            textWidth,
            width > 350 ? 20 : 18,
            800,
            sans,
            1.16,
            0.94,
          );
          const name = block(ctx, story.title, textWidth, width > 350 ? 25 : 23, 800, sans, 1.15, 0.94);
          return {
            key: story.processId && keys.get(story.processId),
            image,
            side,
            pad,
            date,
            name,
            x: trackLeft + left,
            dot: trackLeft + anchor,
            textHeight: date.height + 7 + name.height,
          };
        }),
      );
      const height = Math.max(146, ...cards.map((c) => c.textHeight + 26));
      const offset = Math.max(...cards.map((c) => Math.abs(c.dot - (c.x + width / 2)) - (width / 2 - 18)));
      const base = top + height + (offset > 18 || cards.some((c) => c.key) ? 42 : 24);
      paint.push(() => {
        rect(ctx, trackLeft, base - 2, trackWidth, 4, 2, color);
        for (const { image, side, pad, date, name, x, dot, textHeight, key } of cards) {
          const stem = Math.max(x + 18, Math.min(x + width - 18, dot));
          ctx.strokeStyle = color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(stem, top + height);
          const mid = (top + height + base) / 2;
          ctx.bezierCurveTo(stem, mid + 4, dot, mid - 4, dot, base);
          ctx.stroke();
          if (key) processMark(ctx, key, dot, base, color, '#080f1c');
          else rect(ctx, dot - 7, base - 7, 14, 14, 7, color);
          rect(ctx, x, top, width, height, 17, '#172538');
          if (image) cover(ctx, image, x + 8, top + 8, side, height - 16, 11);
          const ty = top + (height - textHeight) / 2;
          date.draw(x + pad, ty, color);
          name.draw(x + pad, ty + date.height + 7, white);
        }
      });
      y = base + 26;
      posterDimensions(y);
    }
    y = Math.max(y, laneTop + heading.height + 84);
    paint.push(() => {
      if (laneTop > axis + 12) rect(ctx, 22, laneTop, W - 44, 1.5, 0, '#536880');
      rect(ctx, 22, laneTop + 32, 82, 10, 5, color);
      heading.draw(22, laneTop + 55, white);
    });
    posterDimensions(y);
  }
  const height = Math.ceil(y + 6);
  return {
    height,
    draw() {
      rect(ctx, 0, 0, W, height, 0, '#080f1c');
      title.draw(28, 12, white);
      ctx.font = '800 45px ' + sans;
      ctx.fillStyle = white;
      ctx.textAlign = 'right';
      ctx.fillText(label, W - 26, 64, 370);
      ctx.textAlign = 'left';
      ruler(ctx, start, span, axis);
      paint.forEach((draw) => draw());
    },
  };
}

async function magazine(ctx: Context, timeline: TimelineData, photos: Photos, edits?: MagazineEdits) {
  const { label } = posterRange(timeline.stories, timeline.processes);
  const { chapters, covers } = magazineLayout(timeline, edits);
  const banner = await photos.first(covers, 3840);
  const demo = covers[0] === demoPoster.panoramicCover;
  const headline = (timeline.title || 'Лента').toUpperCase();
  const titleAt = (size: number) => block(ctx, headline, banner ? 780 : W - 120, size, 700, display, 0.99, 0.69);
  let title = titleAt(110);
  for (let size = 102; title.height > 290 && size >= 46; size -= 8) title = titleAt(size);
  const hero = Math.max(banner ? 304 : 212, title.height + 88);
  const stride = W / chapters.length;
  const width = stride - 48;
  const columns = await Promise.all(
    chapters.map(async (chapter) => {
      const image = await photos.first(chapter.photos, 1700);
      const heading = block(ctx, chapter.title, width, 36, 900, slab, 1.2, 0.9);
      const items = chapter.sections.map(({ process, stories, category }) => {
        const indent = process ? 18 : 0;
        const entries = stories.map((s) => {
          const date = block(
            ctx,
            posterDate(s, timeline.settings.dateFormat),
            width - indent,
            20,
            800,
            sans,
            1.2,
            0.94,
          );
          const name = block(ctx, s.title, width - indent, 25, 800, sans, 1.16, 0.94);
          return { date, name, indent, height: date.height + name.height + 15 };
        });
        if (process && (chapter.sections.length > 1 || chapter.title !== process.title)) {
          const date = block(ctx, processDates(process), width, 21, 800, sans);
          const name = block(ctx, process.title, width, 28, 900, slab);
          entries.unshift({ date, name, indent: 0, height: date.height + name.height + 15 });
        }
        const tag = category ? block(ctx, category, width, 20, 800, sans, 1.15) : undefined;
        const height = entries.reduce((h, e) => h + e.height, tag ? tag.height + 9 : 0);
        return { entries, tag, height };
      });
      return { image, heading, items, range: chapter.range };
    }),
  );
  const photoTop = hero + 80 + Math.max(...columns.map((c) => c.heading.height));
  const photoHeight = columns.some((c) => c.image) ? Math.min(350, (stride - 36) * 0.74) : 0;
  const contentTop = photoTop + photoHeight + 14;
  const height = Math.ceil(
    Math.max(
      ...columns.map((c) => (c.image ? contentTop : photoTop) + c.items.reduce((h, item) => h + item.height, 0)),
    ) + 22,
  );
  return {
    height,
    draw() {
      rect(ctx, 0, 0, W, height, 0, '#fcf6e8');
      rect(ctx, 0, 0, W, hero, 0, '#101217');
      if (banner) {
        cover(ctx, banner, 0, 0, W, hero, 0, demo ? 0.27 : 0.5);
        const shade = ctx.createLinearGradient(0, 0, W * 0.72, 0);
        shade.addColorStop(0, '#000000db');
        shade.addColorStop(0.58, '#00000099');
        shade.addColorStop(1, '#00000000');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, W, hero);
      }
      ctx.font = 'italic 800 36px ' + sans;
      ctx.fillStyle = '#ff801c';
      ctx.fillText(label, 54, 46, W - 108);
      title.draw(54, 60, '#ffffff');
      columns.forEach(({ range, heading, image, items }, i) => {
        const x = i * stride + 24;
        if (i) rect(ctx, x - 24, hero + 14, 1.2, height - hero - 44, 0, '#baa993');
        ctx.fillStyle = '#98180d';
        ctx.font = '700 46px ' + display;
        ctx.fillText(range, x, hero + 56, width);
        heading.draw(x, hero + 65, '#16130f');
        if (image) cover(ctx, image, x - 6, photoTop, stride - 36, photoHeight);
        let top = image ? contentTop : photoTop;
        for (const { entries, tag } of items) {
          if (tag) {
            tag.draw(x, top, '#535948');
            top += tag.height + 9;
          }
          for (const { date, name, height: h, indent } of entries) {
            if (indent) rect(ctx, x, top, 4, h - 4, 2, '#bb6e48');
            date.draw(x + indent, top, '#98180d');
            name.draw(x + indent, top + date.height + 3, '#12110f');
            top += h;
          }
        }
      });
    },
  };
}

// Encode once. The preview and the download use exactly the same PNG bytes.
export async function renderPoster(
  timeline: TimelineData,
  style: PosterStyle,
  signal: AbortSignal,
  edits?: PosterEdits,
) {
  const fonts = ['800 24px Manrope'];
  if (style !== 'classic') fonts.push('700 46px Oswald', '900 33px "Roboto Slab"');
  // The font stacks also support offline projects with incomplete font caches.
  await Promise.allSettled(fonts.map((font) => document.fonts.load(font, 'АЯAa123')));
  signal.throwIfAborted();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Браузер не смог создать изображение.');
  const photos = posterPhotos(signal);
  const layout = await (style === 'classic'
    ? classic(ctx, timeline, photos)
    : style === 'chronology'
      ? chronologyPoster(ctx, timeline, photos, edits?.eventImages)
      : style === 'magazine'
        ? magazine(ctx, timeline, photos, edits)
        : style === 'modernism' || style === 'contrast' || style === 'engraving'
          ? scalePoster(ctx, timeline, photos, style, edits?.scale)
          : editorialPoster(ctx, timeline, photos, style, edits?.editorial));
  signal.throwIfAborted();
  const dimensions = posterDimensions(layout.height);
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  try {
    ctx.scale(canvas.width / W, canvas.height / layout.height);
    ctx.imageSmoothingQuality = 'high';
    layout.draw();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw Error('Не удалось создать PNG. Попробуйте печать в PDF.');
    return { blob, ...dimensions, skipped: photos.skipped };
  } finally {
    canvas.width = 0;
  }
}
