import type { TimelineData } from '../types/timeline';
import { assetUrl } from './assetPaths';
import { block, cover, display, sans, type Context, type Photo, type posterPhotos } from './posterCanvas';
import { posterDimensions, posterWidth } from './posterLayout';
import {
  ruler,
  scaleLayout,
  scaleRows,
  spanTracks,
  type ScaleEdits,
  type ScaleStyle,
  type ScaleRow,
} from './scaleLayout';

const styles = {
  modernism: { paper: '#ffffff', ink: '#101112', accent: '#1534d9', strip: '#1534d9', face: display },
  contrast: { paper: '#101010', ink: '#fafafa', accent: '#ffea00', strip: '#ffea00', face: display },
  engraving: {
    paper: '#fcf6e9',
    ink: '#103d2a',
    accent: '#a5281c',
    strip: '#143e2b',
    face: 'Georgia, "Times New Roman", serif',
  },
};

// Map luminance to two printing inks on an isolated canvas so the shared source stays unmodified.
function printPhoto(src: Photo, style: ScaleStyle, plate: number, color: boolean) {
  const cell = plate >= 0 ? src.width / 3 : 0;
  const canvas = document.createElement('canvas');
  canvas.width = cell || src.width;
  canvas.height = cell || src.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(
    src,
    (plate % 3) * cell,
    Math.floor(plate / 3) * cell,
    cell || src.width,
    cell || src.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  if (color && !cell) return canvas;
  const { paper, ink, accent } = styles[style];
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const fg = rgb(style === 'modernism' ? accent : ink),
    bg = rgb(paper);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height),
    d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
    const x = (i / 4) % canvas.width,
      y = Math.floor(i / (4 * canvas.width));
    let tone = 1 - l;
    if (style === 'contrast') tone = cell ? (l * 0.83 + 0.17) * Math.max(0, Math.min(1, (0.965 - l) * 17)) : l;
    if (style === 'modernism') tone = tone * 1.34;
    if (style === 'engraving' && !cell) {
      const hatch = Math.sin(0.77 * x + 1.43 * y) * 0.13 + Math.sin(1.73 * x - 0.51 * y) * 0.07;
      tone = tone * 1.22 - 0.12 + hatch;
    }
    tone = Math.min(1, Math.max(0, tone));
    for (let k = 0; k < 3; k++) d[i + k] = bg[k] + tone * (fg[k] - bg[k]);
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

export async function scalePoster(
  ctx: Context,
  t: TimelineData,
  photos: ReturnType<typeof posterPhotos>,
  style: ScaleStyle,
  edits: ScaleEdits = {},
) {
  const m = scaleLayout(t, edits);
  if (m.empty) throw Error('Выберите события, периоды или процессы для плаката.');
  const vertical = style === 'modernism',
    dark = style === 'contrast',
    engraved = style === 'engraving';
  const { paper, ink, accent, strip, face } = styles[style];
  const title = m.heading.trim() || t.title || 'Лента';
  const plates =
    m.demo && edits.plates && !edits.noImages
      ? await photos.first([assetUrl('/space/plates.png')], 1800)
      : undefined;
  async function photo(key: string, url: string | undefined, index: number) {
    if (edits.noImages) return;
    if (plates && index >= 0 && edits.photos?.[key] === undefined) return printPhoto(plates, style, index, false);
    const source = url && (await photos.first([url], vertical ? 1600 : 740));
    return source ? printPhoto(source, style, -1, !!edits.color) : undefined;
  }
  function line(x: number, y: number, u: number, v: number, c: string, w = 1.6) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  function fill(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  }
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    max: number,
    c: string,
    font = face,
    align: CanvasTextAlign = 'center',
    italic = false,
  ) {
    ctx.fillStyle = c;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.font = (italic ? 'italic ' : '') + (font === sans ? 800 : 700) + ' ' + size + 'px ' + font;
    ctx.fillText(s, x, y, max);
  }
  function mark(x: number, y: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = accent;
    if (dark) {
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      if (engraved) ctx.rotate(Math.PI / 4);
      ctx.fillRect(-7, -7, 14, 14);
    }
    ctx.restore();
  }
  // Local x always measures time. For Modernism the whole ruler rotates as one
  // unit, including all lanes, marker positions and continuation indicators.
  function axisFor(row: ScaleRow, length: number) {
    const axis = ruler(row, length);
    const tracks = spanTracks(m.spans, row, axis);
    const heights: number[] = [];
    const labels = tracks.map((s) => {
      const caption = block(ctx, s.title, s.room - 14, engraved ? 24 : 22, 700, engraved ? face : sans);
      const h = caption.height + (s.inside ? 41 : 58);
      heights[s.track] = Math.max(heights[s.track] || 0, h);
      return { s, caption };
    });
    const offsets = [8];
    for (const h of heights) offsets.push(offsets.at(-1)! + h + 5);
    const depth = offsets.at(-1)!;
    const top = vertical ? 94 : 63;
    const draw = (x: number, y: number) => {
      ctx.save();
      ctx.translate(x, y);
      if (vertical) ctx.rotate(Math.PI / 2);
      line(0, 0, length, 0, accent, 3);
      const points = row.events.map((e) => axis.at(e.from));
      const labelPositions: number[] = [];
      const tickText = (p: number, label: string, event: boolean) => {
        const half = vertical ? 11 : Math.min(55, label.length * 6);
        if (labelPositions.some((other) => Math.abs(p - other) < half + (vertical ? 11 : 55) + 3)) return;
        if (!event && points.some((other) => Math.abs(p - other) < half + 3)) return;
        labelPositions.push(p);
        ctx.save();
        ctx.translate(p, vertical ? -55 : -39);
        if (vertical) ctx.rotate(-Math.PI / 2);
        fill(vertical ? -33 : -half, -11, vertical ? 66 : half * 2, 22, paper);
        text(label, 0, 0, label.length > 6 ? 16 : 20, vertical ? 65 : half * 2, event ? accent : ink);
        ctx.restore();
      };
      for (const p of points) line(p, 0, p, -top + 4, accent, 1.5);
      for (const [i, e] of row.events.entries()) {
        if (row.end - row.start > 5) tickText(points[i], e.year.split('–')[0], true);
      }
      for (const tick of axis.ticks) {
        const p = tick.pos;
        line(p, 0, p, tick.major ? -21 : -10, vertical ? ink : accent, tick.major ? 2.6 : 1.5);
        if (tick.label && tick.major) tickText(p, tick.label, false);
      }
      line(length, 0, length, -23, accent, 2.5);
      for (const { s, caption } of labels) {
        const a = s.left,
          b = s.right,
          y0 = offsets[s.track],
          h = heights[s.track],
          width = b - a;
        if (s.kind === 'period') {
          fill(a, y0, Math.max(1, width), s.inside ? h : 10, strip);
          line(a, y0, a, y0 + (s.inside ? h : 10), paper, Math.min(width * 0.4, 2));
        } else {
          line(a, y0, a, y0 + 12, accent, 2.5);
          line(b, y0, b, y0 + 12, accent, 2.5);
          line(a, y0 + 12, b, y0 + 12, accent, 2.5);
        }
        ctx.save();
        ctx.translate(s.center, y0 + h / 2 + (s.inside ? 0 : 7));
        if (vertical) ctx.rotate(Math.PI);
        const fg = s.inside ? paper : ink;
        text(
          s.label,
          0,
          -caption.height / 2,
          20,
          s.room - 12,
          s.inside ? paper : accent,
          face,
          'center',
          engraved,
        );
        caption.draw(0, 14 - caption.height / 2, fg, 'center');
        ctx.restore();
      }
      for (const e of row.events) mark(axis.at(e.from), 0);
      ctx.restore();
    };
    return { ...axis, top, depth, draw };
  }
  function finish(w: number, h: number, draw: () => void) {
    const scale = posterWidth / w;
    return {
      height: Math.ceil(h * scale),
      draw() {
        ctx.save();
        ctx.scale(scale, scale);
        fill(0, 0, w, h + 2, paper);
        draw();
        ctx.restore();
      },
    };
  }
  if (vertical) {
    let titleBlock = block(ctx, title, 344, 93, 700, display, 1.09, 0.87);
    for (let size = 89; size >= 33 && titleBlock.height > 530; size -= 4) {
      titleBlock = block(ctx, title, 344, size, 700, display, 1.09, 0.87);
    }
    const rows = m.events.map((e) => {
      const caption = block(ctx, e.name, 355, 32, 800, sans, 1.14);
      return { e, caption, h: Math.max(165, caption.height + 88) };
    });
    const total = rows.reduce((a, r) => a + r.h, 0);
    const h = Math.max(1660, total + 70, titleBlock.height + 1100);
    const ruler = axisFor(m, h - 130);
    const spine = 390 + ruler.depth;
    const w = spine + (rows.length ? 832 : 120);
    const image = await photo('cover', m.cover, 8);
    return finish(w, h, () => {
      titleBlock.draw(25, 33, ink);
      const bottom = titleBlock.height + 70;
      line(51, bottom, 51, bottom + 108, accent, 6);
      line(51, bottom + 108, 29, bottom + 78, accent, 6);
      line(51, bottom + 108, 73, bottom + 78, accent, 6);
      text(m.range, 25, bottom + 176, 50, 333, accent, face, 'left');
      if (image) {
        if (plates && edits.photos?.cover === undefined) ctx.drawImage(image, -465, h - 828, 850, 850);
        else cover(ctx, image, 0, h - 521, 363, 521, 0);
      }
      ruler.draw(spine, 65);
      let y = 35;
      const gap = (h - 70 - total) / Math.max(1, rows.length);
      for (const { e, caption, h: height } of rows) {
        const center = y + (height + gap) / 2;
        const target = 65 + ruler.at(e.from);
        line(spine + ruler.top, target, spine + 192, center, accent);
        line(spine + 192, center, spine + 207, center, accent);
        if (y > 36) line(spine + 216, y, w - 25, y, '#a8a8ab');
        text(e.year, spine + 216, center - 1, e.year.length > 6 ? 64 : 119, 211, accent, display, 'left');
        const base = center - (caption.height + (e.day ? 40 : 0)) / 2;
        if (e.day) text(e.day, spine + 452, base + 13, 25, 355, ink, sans, 'left');
        caption.draw(spine + 452, base + (e.day ? 40 : 0), ink);
        y += height + gap;
      }
    });
  }
  const w = 1920,
    left = 72;
  const heading = block(
    ctx,
    dark ? title.toUpperCase() : title,
    dark ? 1390 : 1810,
    dark ? 93 : 94,
    700,
    face,
    1.12,
    0.96,
  );
  let y = heading.height + (dark ? 45 : 102);
  const draws: (() => void)[] = [];
  const sections = scaleRows(m, edits.perRow ?? (dark ? 8 : 4));
  for (const section of sections) {
    const axis = axisFor(section, w - 2 * left);
    const pics = await Promise.all(section.events.map((e) => photo(e.key, e.image, e.plate)));
    const pictureH = pics.some(Boolean) ? (dark ? 158 : 231) : 0;
    const cards = section.events.map((e, i) => {
      const lower = dark && i % 2 === 1;
      const n = dark
        ? lower
          ? Math.floor(section.events.length / 2)
          : Math.ceil(section.events.length / 2)
        : section.events.length;
      const stride = (w - 74) / (n + (dark && n > 1 ? 0.33 : 0));
      const slot = dark ? Math.floor(i / 2) : i;
      const x = 37 + stride * (slot + 0.5 + (lower && n > 1 ? 0.33 : 0));
      const width = Math.min(stride - 24, 535);
      const caption = block(ctx, e.name, width, dark ? 29 : 31, 700, dark ? sans : face);
      return { e, x, caption, width, lower, image: pics[i], point: left + axis.at(e.from) };
    });
    const above = dark ? cards.filter((c) => !c.lower) : cards;
    const below = dark ? cards.filter((c) => c.lower) : cards;
    const captionH = Math.max(0, ...cards.map((c) => c.caption.height));
    const labelH = captionH + (dark ? 89 : 112);
    const lead = dark ? 37 : 47;
    const start = y;
    const bar = y + (above.length ? (dark ? labelH : 0) + pictureH + (dark || pictureH ? lead : 0) : 0) + axis.top;
    const floor = bar + axis.depth;
    const after = floor + (below.length ? lead + labelH + (dark ? pictureH : 0) : 0) + (dark ? 22 : 38);
    y = after + (dark ? 16 : 26);
    posterDimensions((y * posterWidth) / w);
    draws.push(() => {
      axis.draw(left, bar);
      for (const card of cards) {
        const { e, point, x, width, caption, image, lower } = card;
        const edge = bar - axis.top;
        const leader = dark ? '#c3bb86' : '#98594a';
        if (!lower && (dark || pictureH)) line(x, edge - lead + 6, point, edge + 5, leader, 1.5);
        if (!dark || lower) {
          line(point, floor, x, floor + lead - 5, leader, 1.5);
          fill(point - 3, floor - 4, 6, 6, accent);
        }
        const base = dark && !lower ? start + pictureH : floor + lead;
        if (image) {
          const top = lower ? base + labelH : start;
          if (plates && e.plate >= 0 && edits.photos?.[e.key] === undefined) {
            const size = Math.min(width, pictureH - 9);
            ctx.drawImage(image, x - size / 2, top, size, size);
          } else {
            const imgW = Math.min(width - 8, pictureH * 1.49);
            cover(ctx, image, x - imgW / 2, top, imgW, pictureH - 13, 0);
          }
        }
        if (dark) {
          const yearW = e.day ? width * 0.45 : width;
          text(
            e.year,
            e.day ? x - width * 0.035 : x,
            base + 31,
            59,
            yearW,
            accent,
            face,
            e.day ? 'right' : 'center',
          );
          if (e.day) text(e.day, x, base + 41, 24, width * 0.49, ink, sans, 'left');
          caption.draw(x, base + 76, ink, 'center');
        } else {
          text(e.year, x, base + 30, 68, width, accent);
          if (e.day) text(e.day, x, base + 81, 29, width, accent, face, 'center', true);
          caption.draw(x, base + (e.day ? 106 : 77), ink, 'center');
        }
      }
      line(38, after, w - 38, after, ink, 1.7);
    });
  }
  const height = dark && sections.length === 1 && m.events.length >= 2 && !edits.noImages ? Math.max(1080, y) : y;
  return finish(w, height, () => {
    if (dark) {
      heading.draw(36, 11, ink);
      text(m.range, w - 38, heading.height / 2 + 11, 77, 399, accent, face, 'right');
      line(36, heading.height + 24, w - 36, heading.height + 24, ink, 2.3);
    } else {
      heading.draw(w / 2, 14, ink, 'center');
      const baseline = heading.height + 52;
      text(m.range, w / 2, baseline, 46, 534, accent, face, 'center', true);
      line(109, baseline, 667, baseline, accent);
      line(w - 667, baseline, w - 109, baseline, accent);
    }
    for (const draw of draws) draw();
    if (engraved) line(38, y - 19, w - 38, y - 19, ink, 4);
  });
}
