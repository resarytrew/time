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
        line(649, top + 50, 649, items[items.length - 1].base + 18, wine, 2.2);
        for (const { base, date, head, note, height: h, s } of items) {
          dot(649, base + 18, 15, paper);
          dot(649, base + 18, 9, wine);
          text(s.year, 683, base + 18, 35, wine, 145, 'left', slab, 900);
          date.draw(683, base + 48, sub);
          head.draw(850, base, ink);
          note.draw(850, base + head.height + 6, sub);
          if (s !== items[items.length - 1].s) line(683, base + h - 16, 1384, base + h - 16, rule);
        }
      }
      line(76, y, 1384, y, ink);
      line(76, y + 8, 1384, y + 8, ink, 4);
    },
  };
}

async function orbit(ctx: Context, m: EditorialLayout, photos: Photos, edits: EditorialEdits) {
  const { text, dot, line } = primitives(ctx);
  const ink = '#112f32',
    red = '#bc482a',
    paper = '#f6f1e4',
    muted = '#5e756e';
  const cx = 870,
    r = 438,
    pi = Math.PI;
  const image = m.cover ? await photos.first([m.cover], 1800) : undefined;
  const titleText = m.heading.toUpperCase();
  let title = block(ctx, titleText, 510, 88, 700, display, 1.12, 0.96);
  for (let size = 85; title.height > 353 && size >= 22; size -= 3)
    title = block(ctx, titleText, 510, size, 700, display, 1.12, 0.96);
  const groups = splitEvenly(m.items, Math.ceil(m.items.length / 14));
  let y = 117,
    number = 0;
  const circles = groups.map((group) => {
    const n = group.length;
    const points = group.map((s, i) => {
      const right = i < Math.ceil(n / 2),
        sign = right ? 1 : -1;
      const k = right ? i : n - 1 - i,
        count = right ? Math.ceil(n / 2) : Math.floor(n / 2);
      const angle = (sign * (k + 0.5) * pi) / count;
      const position = (radius: number) => ({ x: cx + Math.sin(angle) * radius, dy: -Math.cos(angle) * radius });
      const p = position(r),
        q = position(r + 30);
      const ideal =
        count === 6 ? [-523, -366, -136, 136, 366, 523][k] : count === 1 ? 0 : (k / (count - 1) - 0.5) * 1040;
      const offset = Math.min(
        552,
        Math.max(237, Math.abs(q.x - cx) + 48, Math.sqrt(Math.max(0, 510 ** 2 - ideal ** 2)) + 26),
      );
      const x = cx + sign * offset;
      const w = Math.min(350, cx - offset - 40);
      const compact = s.year.length > 5 || s.day.length > 12;
      const label = block(ctx, s.label, w, 25, 700, sans, 1.18, 0.96);
      const date = block(ctx, s.day, compact ? w : w - 152, 21);
      const h = 65 + label.height + (compact ? date.height : Math.max(0, date.height - 30));
      return { p, q, x, dy: ideal, s, label, date, h, compact, w, sign, num: ++number };
    });
    // Push labels away from the equator. Long captions can extend the page
    // without covering the dial or changing the sequence of the markers.
    for (const sign of [-1, 1]) {
      const side = points.filter((p) => p.sign === sign);
      let up = -10,
        down = 10;
      for (const point of side.sort((a, b) => Math.abs(a.dy) - Math.abs(b.dy))) {
        if (point.dy === 0) {
          up = -point.h / 2 - 20;
          down = -up;
        } else if (point.dy > 0) {
          point.dy = Math.max(point.dy, down + point.h / 2);
          down = point.dy + point.h / 2 + 20;
        } else {
          point.dy = Math.min(point.dy, up - point.h / 2);
          up = point.dy - point.h / 2 - 20;
        }
      }
    }
    const cy = y + Math.max(530, ...points.map((p) => p.h / 2 - p.dy)) + 14;
    y = cy + Math.max(530, ...points.map((p) => p.h / 2 + p.dy)) + 34;
    return { points, cy, range: m.rangeOf(group) };
  });
  const height = y + 76;
  return {
    width: 1740,
    height,
    draw() {
      rect(ctx, 0, 0, 1740, height, 0, paper);
      text(m.rubric.toUpperCase(), 65, 72, 21, ink, 370, 'left', sans, 800, 3);
      line(458, 72, 1322, 72, ink, 1.3);
      text(m.range.replace('—', '   /   '), 1675, 72, 23, ink, 335, 'right', sans, 800, 2);
      for (const { points, cy, range } of circles) {
        ctx.beginPath();
        ctx.arc(cx, cy, r - 46, 0, 2 * pi);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, r, -pi / 2 + 0.102, 1.5 * pi - 0.11);
        ctx.strokeStyle = red;
        ctx.lineWidth = 5;
        ctx.stroke();
        for (let t = 0; t < 180; t++) {
          const a = (t * pi) / 90,
            u = r - 46,
            v = u - (t % 5 === 0 ? 20 : 9);
          line(cx + u * Math.cos(a), cy + u * Math.sin(a), cx + v * Math.cos(a), cy + v * Math.sin(a), muted, 1.2);
        }
        ctx.beginPath();
        ctx.moveTo(cx + 56, cy - r + 3);
        ctx.lineTo(cx + 33, cy - r - 9);
        ctx.lineTo(cx + 32, cy - r + 13);
        ctx.closePath();
        ctx.fillStyle = red;
        ctx.fill();
        dot(cx, cy, 340, ink);
        const textY = image ? Math.min(16, 190 - title.height) : -title.height / 2 - 30;
        if (image) {
          ctx.save();
          if (!edits.color) ctx.filter = 'grayscale(100%) contrast(110%)';
          cover(ctx, image, cx - 340, cy - 340, 680, 680, 340);
          ctx.restore();
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, 340, 0, 2 * pi);
          ctx.clip();
          const gradient = ctx.createLinearGradient(0, cy + textY - 170, 0, cy + textY + 192);
          gradient.addColorStop(0, '#041a1c50');
          gradient.addColorStop(0.55, '#041a1cab');
          gradient.addColorStop(1, '#0c2628');
          ctx.fillStyle = gradient;
          ctx.fillRect(cx - 340, cy - 340, 680, 680);
          ctx.restore();
        }
        title.draw(cx, cy + textY, paper, 'center');
        text(range, cx, cy + textY + title.height + 49, 30, '#ffb490', 375, 'center', sans, 800, 2);
        for (const { p, q, x, dy, s, label, date, h, compact, w, sign, num: index } of points) {
          const align = sign === 1 ? 'left' : 'right';
          const top = cy + dy - h / 2;
          line(p.x, cy + p.dy, q.x, cy + q.dy, muted, 2);
          line(q.x, cy + q.dy, x - sign * 22, cy + dy, muted, 2);
          dot(p.x, cy + p.dy, 27, red);
          text(num(index), p.x, cy + p.dy, 22, paper, 43, 'center');
          text(s.year, x, top + 24, compact ? 39 : 51, ink, compact ? w : 138, align, slab, 900, -1);
          date.draw(compact ? x : x + sign * 152, top + (compact ? 53 : 15), red, align);
          label.draw(x, top + h - label.height, ink, align);
        }
      }
      line(64, y, 1676, y, ink, 1.3);
      text(countLabel(m), 64, y + 35, 18, muted, 700, 'left', sans, 800, 2);
      text('ПО ЧАСОВОЙ СТРЕЛКЕ   ↻', 1676, y + 35, 18, muted, 700, 'right', sans, 800, 2);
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
  if (!m.items.length) throw Error('Выберите хотя бы одно событие или процесс.');
  const result = await (style === 'orbit'
    ? orbit(ctx, m, photos, edits)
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
