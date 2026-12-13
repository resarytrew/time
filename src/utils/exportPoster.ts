import type { TimelineData } from '../types/timeline';
import { formatDateRange } from './dateUtils';
import { placeCards } from './boardLayout';
import { buildAxisColumns } from './timelineMath';
import { getPrimaryImage } from './mediaUtils';

// Draw from the data so collapsed groups, filters, sidebars and the current
// scroll position cannot accidentally remove events from the poster.
export async function exportPoster(timeline: TimelineData) {
  const start = Math.min(timeline.startYear, ...timeline.stories.map((s) => s.sortKey));
  const end = Math.max(timeline.endYear, start + 1, ...timeline.stories.map((s) => s.sortKey));
  const inset = (end - start) * 0.04;
  const span = end - start + inset * 2;
  const categories = [...timeline.categories];
  const known = new Set(categories.map((c) => c.id));
  if (timeline.stories.some((s) => !known.has(s.categoryId))) {
    categories.push({ id: '', title: 'Без категории', color: '#adbad5' });
  }
  const lanes = categories
    .map((c) => {
      const members = timeline.stories.filter((s) => (c.id ? s.categoryId === c.id : !known.has(s.categoryId)));
      const cards = placeCards(members, start - inset, span, 1480, 336, 32);
      return { ...c, cards, height: 46 + ((cards.at(-1)?.row ?? 0) + 1) * 172 };
    })
    .filter((c) => c.cards.length);
  const height = 220 + lanes.reduce((sum, l) => sum + l.height, 0) + 48;
  if (!lanes.length) throw Error('Сначала добавьте события.');
  if (height > 15500) throw Error('Слишком много рядов для одного PNG. Выберите печать в PDF.');
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  const scale = Math.min(2, 15500 / height, Math.sqrt(28000000 / (height * 1920)));
  canvas.width = Math.ceil(1920 * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  const box = (x: number, y: number, w: number, h: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  const text = (str: string, x: number, y: number, w: number, sz: number, color: string, lines = 1) => {
    ctx.fillStyle = color;
    ctx.font = '700 ' + sz + 'px Manrope, sans-serif';
    let tail = str.trim();
    for (let i = 0; i < lines && tail; i++) {
      let n = tail.length;
      while (n > 1 && ctx.measureText(tail.slice(0, n)).width > w) n--;
      if (n < tail.length) {
        if (i === lines - 1) {
          ctx.fillText(tail.slice(0, n - 1) + '…', x, y, w);
          return;
        }
        const space = tail.lastIndexOf(' ', n);
        if (space > 0) n = space;
      }
      ctx.fillText(tail.slice(0, n), x, y, w);
      tail = tail.slice(n).trimStart();
      y += sz * 1.23;
    }
  };
  box(0, 0, 1921, height + 1, 0, '#0b111e');
  text(timeline.title, 60, 76, 1800, 44, '#f5f7ff', 2);
  text('ЛЕНТА', 60, 185, 240, 21, '#7bafff');
  for (const col of buildAxisColumns(start - inset, end + inset, 12)) {
    if (col.leftPct < 0 || col.leftPct > 100) continue;
    const x = 354 + col.leftPct * 14.8;
    text(col.label, x - 24, 185, 100, 18, '#adbbd4');
    box(x, 206, 1, height - 250, 0, '#22314a');
  }
  let y = 218;
  let skipped = 0;
  for (const lane of lanes) {
    box(48, y, 1824, 1, 0, '#2f394a');
    box(60, y + 48, 40, 6, 3, lane.color);
    text(lane.title, 60, y + 98, 253, 26, '#edf4ff', 3);
    for (let row = 0; row < Math.floor(lane.height / 172); row++) {
      box(350, y + 166 + row * 172, 1490, 2, 1, lane.color);
    }
    await Promise.all(
      lane.cards.map(async ({ story, left, row, anchor }) => {
        const x = 354 + left,
          top = y + 26 + row * 172;
        ctx.strokeStyle = lane.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.max(x + 16, Math.min(x + 320, 354 + anchor)), top + 116);
        ctx.lineTo(354 + anchor, top + 141);
        ctx.stroke();
        box(347 + anchor, top + 134, 14, 14, 7, lane.color);
        box(x, top, 336, 116, 15, '#192437');
        const url = getPrimaryImage(story.media)?.url;
        let pad = 16;
        if (url) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = url;
          try {
            await Promise.race([img.decode(), new Promise((_, reject) => setTimeout(reject, 5000))]);
            const side = Math.min(img.width, img.height);
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(x + 8, top + 8, 100, 100, 10);
            ctx.clip();
            ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, x + 8, top + 8, 100, 100);
            ctx.restore();
            pad = 121;
          } catch {
            skipped++;
          }
        }
        const w = 324 - pad;
        const date = formatDateRange(
          { ...story.startDate, hour: null },
          story.endDate ? { ...story.endDate, hour: null } : null,
          'dd.MM.yyyy'
        );
        text(date, x + pad, top + 26, w, 16, lane.color);
        text(story.title, x + pad, top + 55, w, 20, '#f4f8ff', 3);
      })
    );
    y += lane.height;
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw Error('Не удалось создать PNG. Попробуйте печать в PDF.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = (timeline.title || 'Лента') + '.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return skipped;
}
