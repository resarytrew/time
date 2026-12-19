import { orbitPoster } from './orbitPoster';
import type { TimelineData } from '../types/timeline';
import { block, cover, display, rect, sans, slab, type Context, type posterPhotos } from './posterCanvas';
import { posterDimensions, posterWidth } from './posterLayout';
import {
  editorialLayout,
  splitEvenly,
  type EditorialStyle,
  type EditorialEdits,
  type EditorialLayout,
} from './editorialLayout';

type Photos = ReturnType<typeof posterPhotos>;
const num = (n: number) => String(n).padStart(2, '0');
function countLabel(m: EditorialLayout) {
  const n = m.items.length - m.processCount;
  const form = new Intl.PluralRules('ru').select(n);
  const amount = n + ' ' + (form === 'one' ? 'СОБЫТИЕ' : form === 'few' ? 'СОБЫТИЯ' : 'СОБЫТИЙ');
  return [n ? amount : '', m.processCount ? 'ПРОЦЕССОВ — ' + m.processCount : ''].filter(Boolean).join('   /   ');
}
function primitives(ctx: Context) {
  function line(x: number, y: number, u: number, v: number, color: string, size = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.stroke();
  }
  function dot(x: number, y: number, r: number, color: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function text(
    s: string | number,
    x: number,
    y: number,
    size: number,
    color: string,
    max: number,
    align: CanvasTextAlign = 'left',
    family = sans,
    weight = 800,
    space = 0,
  ) {
    ctx.save();
    ctx.font = weight + ' ' + size + 'px ' + family;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.letterSpacing = space + 'px';
    ctx.fillText(String(s), x, y, max);
    ctx.restore();
  }
  function heading(s: string, w: number, size: number, family = sans, weight = 800) {
    let title = block(ctx, s, w, size, weight, family, 1.12, 0.96);
    for (let n = size - 3; title.height > size * 1.25 && n >= size * 0.6; n -= 3)
      title = block(ctx, s, w, n, weight, family, 1.12, 0.96);
    return title;
  }
  return { line, dot, text, heading };
}

async function exhibition(ctx: Context, m: EditorialLayout, photos: Photos, edits: EditorialEdits) {
  const { line, text, heading } = primitives(ctx);
  const paper = '#f3f0e9',
    ink = '#161714',
    red = '#cb361e';
  const columns = edits.columns ?? 6;
  const title = heading(m.heading, 1190, 89);
  const top = 265 + Math.max(0, title.height - 100);
  let y = top;
  const draws: (() => void)[] = [];
  const batches = splitEvenly(m.items, Math.ceil(m.items.length / columns));
  let number = 0;
  for (const group of batches) {
    const first = number;
    number += group.length;
    const rowY = y,
      w = 1676 / group.length;
    const cards = await Promise.all(
      group.map(async (s) => {
        const image = s.image ? await photos.first([s.image], Math.ceil(w * 2.4)) : undefined;
        const name = block(ctx, s.label, w - 21, 25, 700, sans, 1.18);
        const full = s.year.length > 5 || s.day.length > 12;
        const day = block(ctx, s.day, full ? w - 18 : w - 155, 19);
        return { s, image, day, name, full };
      }),
    );
    const pics = cards.some((c) => c.image);
    const photoH = pics ? Math.min(290, w * 0.74) : 0;
    const axis = rowY + (pics ? photoH + 32 : 50);
    const labelY =
      axis + 91 + Math.max(...cards.map((c) => (c.full ? c.day.height : Math.max(0, c.day.height - 25))));
    y = labelY + Math.max(...cards.map((c) => c.name.height)) + 65;
    posterDimensions((y * posterWidth) / 1800);
    draws.push(() => {
      cards.forEach(({ s, image, day, name, full }, j) => {
        const x = 62 + w * j;
        if (image) {
          ctx.save();
          if (!s.color) ctx.filter = 'grayscale(100%) contrast(110%)';
          const zoom = s.image?.includes('story_sputnik_') ? 1.38 : 1;
          ctx.beginPath();
          ctx.rect(x, rowY, w - 5, photoH);
          ctx.clip();
          cover(
            ctx,
            image,
            x - ((w - 5) * (zoom - 1)) / 2,
            rowY - (photoH * (zoom - 1)) / 2,
            (w - 5) * zoom,
            photoH * zoom,
          );
          ctx.restore();
        } else if (pics) {
          rect(ctx, x, rowY, w - 5, photoH, 0, '#e5e0d6');
          text(s.year, x + (w - 5) / 2, rowY + photoH / 2, 80, '#8e877d', w - 46, 'center', display, 700);
        }
        rect(ctx, x, rowY, 54, 40, 0, paper);
        text(num(first + j + 1), x + 23, rowY + 18, 20, ink, 47, 'center');
        line(x, axis, x + w - 5, axis, red, 4);
        rect(ctx, x, axis - 9, 18, 18, 0, red);
        text(s.year, x - 2, axis + 47, full ? 43 : 57, ink, full ? w - 19 : 140, 'left', sans, 800, -2);
        day.draw(full ? x : x + 145, axis + (full ? 77 : 44), red);
        name.draw(x, labelY, ink);
      });
      line(
        62,
        labelY + Math.max(...cards.map((c) => c.name.height)) + 35,
        1738,
        labelY + Math.max(...cards.map((c) => c.name.height)) + 35,
        ink,
        1.6,
      );
    });
  }
  return {
    width: 1800,
    height: y + 21,
    draw() {
      rect(ctx, 0, 0, 1800, y + 21, 0, paper);
      rect(ctx, 62, 54, 30, 30, 0, red);
      text(m.rubric.toUpperCase(), 111, 69, 20, ink, 1000, 'left', sans, 800, 3);
      text('ХРОНИКА    /    ' + countLabel(m), 1738, 69, 19, ink, 550, 'right', sans, 700, 2);
      line(62, 107, 1738, 107, ink, 2);
      title.draw(58, (107 + top - title.height) / 2, ink);
      text(m.range, 1738, (107 + top) / 2, 77, red, 425, 'right', sans, 600, -3);
      draws.forEach((draw) => draw());
    },
  };
}

function roman(index: number) {
  let n = index,
    s = '';
  for (const [v, c] of [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ] as const) {
    while (n >= v) {
      s += c;
      n -= v;
    }
  }
  return s;
}

async function atlas(ctx: Context, m: EditorialLayout, photos: Photos) {
  const { text, heading, dot, line } = primitives(ctx);
  const ink = '#25231e',
    paper = '#fcfaf4',
    wine = '#832b1f',
    sub = '#655d51',
    rule = '#b7ad99';
  const title = heading(m.heading, 1308, 85, slab, 900);
  const subtitle = block(ctx, m.subtitle, 936, 26, 650);
  const titleLine = 200 + title.height;
  const start = titleLine + Math.max(94, subtitle.height + 45);
  let y = start;
  const chapters = await Promise.all(
    m.chapters.map(async (ch) => (ch.image ? photos.first([ch.image], 1250) : undefined)),
  );
  const parts = m.chapters.map((ch, i) => {
    const top = y;
    const image = chapters[i];
    const caption = block(ctx, ch.caption, 470, 22, 600);
    const name = block(ctx, ch.title.trim() || ch.label, 406, 36, 900, slab, 1.15, 0.94);
    const photoTop = top + name.height + 60;
    let offset = 0;
    const items = ch.group.map((s) => {
      const base = top + offset + 32;
      const date = block(ctx, s.day, 150, 19, 650);
      const head = block(ctx, s.label, 540, 29, 800, sans, 1.15, 0.95);
      const note = block(ctx, s.note, 530, 21, 550, sans, 1.26);
      const height = Math.max(122, head.height + note.height + 36, date.height + 74);
      offset += height;
      return { base, date, head, note, height, s };
    });
    y = Math.max(top + offset + 40, photoTop + (image ? 327 + caption.height + 77 : 0));
    posterDimensions((y * posterWidth) / 1460);
    return { top, bottom: y, photoTop, name, caption, image, items, i };
  });
  const height = y + 66;
  return {
    width: 1460,
    height,
    draw() {
      rect(ctx, 0, 0, 1460, height, 0, paper);
      line(76, 62, 1384, 62, ink, 4);
      line(76, 70, 1384, 70, ink);
      text('ИСТОРИЧЕСКИЙ АТЛАС', 76, 106, 21, ink, 600, 'left', sans, 800, 4);
      text(m.rubric.toUpperCase(), 1384, 106, 21, ink, 670, 'right', sans, 800, 4);
      line(76, 140, 1384, 140, ink);
      title.draw(73, 170, ink);
      line(76, titleLine, 1384, titleLine, ink, 2);
      text(m.range, 76, (titleLine + start) / 2, 39, wine, 340, 'left', slab, 900, -1);
      subtitle.draw(1384, (titleLine + start - subtitle.height) / 2, sub, 'right');
      for (const { top, bottom, name, photoTop, caption, image, items, i } of parts) {
        line(76, top, 1384, top, ink, 2.4);
        text(roman(i + 1), 76, top + 53, 35, wine, 60, 'left', slab, 900);
        name.draw(151, top + 32, ink);
        if (image) {
          cover(ctx, image, 76, photoTop, 470, 327);
          caption.draw(76, photoTop + 348, sub);
        }
        line(592, top + 32, 592, bottom - 32, rule);
        const last = items.at(-1);
        if (!last) continue;
        line(649, top + 50, 649, last.base + 18, wine, 2.2);
        for (const { base, date, head, note, height: h, s } of items) {
          dot(649, base + 18, 15, paper);
          dot(649, base + 18, 9, wine);
          text(s.year, 683, base + 18, 35, wine, 145, 'left', slab, 900);
          date.draw(683, base + 48, sub);
          head.draw(850, base, ink);
          note.draw(850, base + head.height + 6, sub);
          if (s !== last.s) line(683, base + h - 16, 1384, base + h - 16, rule);
        }
      }
      line(76, y, 1384, y, ink);
      line(76, y + 8, 1384, y + 8, ink, 4);
    },
  };
}

export async function editorialPoster(
  ctx: Context,
  t: TimelineData,
  photos: Photos,
  style: EditorialStyle,
  edits: EditorialEdits = {},
) {
  const m = editorialLayout(t, style, edits);
  if (style !== 'orbit' && !m.items.length) throw Error('Выберите хотя бы одно событие или процесс.');
  const result = await (style === 'orbit'
    ? orbitPoster(ctx, t, m, photos, edits)
    : style === 'atlas'
      ? atlas(ctx, m, photos)
      : exhibition(ctx, m, photos, edits));
  const scale = posterWidth / result.width;
  return {
    height: Math.ceil(result.height * scale),
    draw() {
      ctx.save();
      ctx.scale(scale, Math.ceil(result.height * scale) / result.height);
      result.draw();
      ctx.restore();
    },
  };
}
