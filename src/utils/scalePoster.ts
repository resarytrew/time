import { parseRgb } from './posterColor';
import { itemAt } from './array';
import type { TimelineData } from '../types/timeline';
import { verticalScaleLayout } from './verticalScaleLayout';
import { intervalList } from './posterIntervals';
import { assetUrl } from './assetPaths';
import { block, cover, display, sans, type Context, type Photo, type posterPhotos } from './posterCanvas';
import { posterDimensions, posterWidth } from './posterLayout';
import {
  ruler,
  scaleLayout,
  horizontalSection,
  eventRows,
  spanTracks,
  type ScaleEdits,
  type ScaleStyle,
  type ScaleRow,
} from './scaleLayout';

const styles = {
  modernism: { paper: '#ffffff', ink: '#070809', accent: '#0826d8', strip: '#0826d8', face: display },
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
  const fg = parseRgb(style === 'modernism' ? accent : ink),
    bg = parseRgb(paper);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height),
    d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = ((d[i] ?? 0) * 0.3 + (d[i + 1] ?? 0) * 0.59 + (d[i + 2] ?? 0) * 0.11) / 255;
    const x = (i / 4) % canvas.width,
      y = Math.floor(i / (4 * canvas.width));
    let tone = 1 - l;
    if (style === 'contrast')
      tone = cell ? (l * 0.83 + 0.17) * Math.max(0, Math.min(1, (0.965 - l) * 17)) : l;
    if (style === 'modernism') tone = tone * 1.34;
    if (style === 'engraving' && !cell) {
      const hatch = Math.sin(0.77 * x + 1.43 * y) * 0.13 + Math.sin(1.73 * x - 0.51 * y) * 0.07;
      tone = tone * 1.22 - 0.12 + hatch;
    }
    tone = Math.min(1, Math.max(0, tone));
    d[i] = bg[0] + tone * (fg[0] - bg[0]);
    d[i + 1] = bg[1] + tone * (fg[1] - bg[1]);
    d[i + 2] = bg[2] + tone * (fg[2] - bg[2]);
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
    if (plates && index >= 0 && edits.photos?.[key] === undefined)
      return printPhoto(plates, style, index, false);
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
  function axisFor(row: ScaleRow, length: number) {
    const axis = ruler(row, length);
    const tracks = spanTracks(
      m.spans.filter((s) => s.kind === 'period'),
      row,
      axis,
    );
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
    const top = 63;
    const draw = (x: number, y: number) => {
      ctx.save();
      ctx.translate(x, y);
      line(0, 0, length, 0, accent, 3);
      let right = -Infinity;
      for (const tick of axis.ticks) {
        const p = tick.pos;
        line(p, 0, p, tick.major ? -21 : -10, accent, tick.major ? 2.6 : 1.5);
        const half = Math.min(55, tick.label.length * 6);
        if (tick.label && tick.major && p - half > right + 3) {
          text(tick.label, p, -39, tick.label.length > 6 ? 16 : 20, half * 2, ink);
          right = p + half;
        }
      }
      line(length, 0, length, -23, accent, 2.5);
      for (const { s, caption } of labels) {
        const a = s.left,
          b = s.right,
          y0 = itemAt(offsets, s.track),
          h = itemAt(heights, s.track),
          width = b - a;
        fill(a, y0, Math.max(1, width), s.inside ? h : 10, strip);
        line(a, y0, a, y0 + (s.inside ? h : 10), paper, Math.min(width * 0.4, 2));
        ctx.save();
        ctx.translate(s.center, y0 + h / 2 + (s.inside ? 0 : 7));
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
    const image = await photo('cover', m.cover, 8);
    const { head, w, h, spine, tracks, axis, bars, keys, keyY, labels, rows, markers } = verticalScaleLayout(
      m,
      title,
      !!image,
      block.bind(null, ctx),
      (word, size) => {
        ctx.font = '700 ' + size + 'px ' + display;
        return ctx.measureText(word).width;
      },
    );
    return finish(w, h, () => {
      head.draw(22, 30, ink);
      const arrow = head.height + 73;
      line(55, arrow, 55, arrow + 132, accent, 7);
      line(55, arrow + 135, 28, arrow + 102, accent, 7);
      line(55, arrow + 135, 82, arrow + 102, accent, 7);
      text(m.range.replace('–', ' – '), 24, arrow + 182, 44, 250, accent, sans, 'left');
      for (const { label, date, number, top } of keys) {
        text(number, 23, top + 12, 23, 32, accent, display, 'left');
        date.draw(64, top, accent);
        label.draw(64, top + date.height + 1, ink);
      }
      if (image) {
        const ih = Math.min(838, h - keyY - 14);
        if (plates && edits.photos?.cover === undefined) {
          const d = Math.min(1020, ih * 1.23);
          ctx.drawImage(image, (tracks === 1 && !keys.length ? 360 : 314) - d, h - ih - 32, d, d);
        } else cover(ctx, image, 0, h - Math.min(555, ih), 281, Math.min(555, ih));
      }
      for (const { x, breadth, start, end, period, caption, date, number } of bars) {
        const center = (start + end) / 2;
        if (period) {
          fill(x, start, breadth - 3, Math.max(1, end - start - 2), accent);
        } else {
          const marker = x + breadth - 12;
          line(marker, start, marker, end, accent, 4);
          for (const y of [start, end]) line(marker - 9, y, marker + 9, y, accent, 3);
        }
        if (caption) {
          const { heading, dateSize } = caption;
          ctx.save();
          ctx.translate(x + (breadth - (period ? 3 : 20)) / 2, center);
          ctx.rotate(-Math.PI / 2);
          if (period) text(date, 0, -heading.height / 2, dateSize, end - start - 12, paper);
          heading.draw(0, (dateSize - heading.height) / 2, period ? paper : ink, 'center');
          ctx.restore();
        } else {
          const left = x + (breadth - (period ? 3 : 16)) / 2;
          fill(left - 13, center - 13, 26, 26, accent);
          text(number, left, center, 18, 23, paper);
        }
      }
      line(spine, 42, spine, h - 50, ink, 5);
      for (const tick of axis.ticks) {
        const y = 42 + tick.pos;
        line(spine, y, spine + (tick.major ? 19 : 13), y, ink, tick.major ? 3 : 2);
      }
      for (const { y, label, center, font } of labels) {
        line(spine, y, spine + 29, y, ink, 4);
        text(label, spine + 34, center, font, 63, ink, display, 'left');
      }
      for (const y of markers) {
        fill(spine - 10, y - 10, 20, 20, paper);
        fill(spine - 8, y - 8, 16, 16, accent);
      }
      for (const [index, { event, notes, top, center, dayY }] of rows.entries()) {
        if (index) line(spine + 105, top, w - 18, top, '#777f90', 1.35);
        text(event.year, spine + 105, center, event.year.length > 6 ? 54 : 119, 189, accent, display, 'left');
        const x = spine + 315;
        if (event.day) text(event.day, x, dayY, 30, 310, ink, sans, 'left');
        for (const [i, { caption, y }] of notes.entries()) {
          if (i) line(x, y - 7, x + 56, y - 7, accent, 2);
          caption.draw(x, y, ink);
        }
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
  const chartWidth = w - 2 * left;
  const edge = 180,
    run = chartWidth - 2 * edge;
  const sections = eventRows(m, edits.perRow ?? (dark ? 8 : 4), run, 337);
  for (const section of sections) {
    const geometry = horizontalSection(section, w, left, edge);
    const pics = await Promise.all(section.events.map((e) => photo(e.key, e.image, e.plate)));
    const rule = dark ? '#49483d' : '#cfc6ae';
    function side(lower: boolean) {
      const selected = lower ? geometry.lower : geometry.upper;
      const cards = selected.map(({ indices, point: x, label, width }) => {
        const notes = indices.map((i) => {
          const e = itemAt(section.events, i),
            image = pics[i];
          const caption = block(ctx, e.name, width, dark ? 31 : 32, 750, dark ? sans : face, 1.17, 0.96);
          return { caption, image, e, h: caption.height + (image ? 178 : 0) };
        });
        const height = notes.reduce((sum, c) => sum + c.h, 0) + 18 * (notes.length - 1);
        return { notes, x, label, width, height };
      });
      const depth = cards.length ? Math.max(...cards.map((c) => c.height)) + 102 : 0;
      return {
        depth,
        draw(base: number) {
          const dir = lower ? 1 : -1;
          for (const { notes, x, label, width, height } of cards) {
            const dateY = base + dir * 48;
            line(x, base, x, base + dir * 21, accent, 2);
            text(label, x, dateY, label.length <= 5 ? 49 : label.length <= 13 ? 35 : 27, width, accent, face);
            let top = lower ? base + 87 : base - 87 - height;
            for (const [i, { caption, image, e, h }] of notes.entries()) {
              if (i) line(x - 35, top - 9, x + 35, top - 9, accent, 1.6);
              if (image) {
                const photoTop = lower ? top + caption.height + 11 : top;
                if (plates && e.plate >= 0 && edits.photos?.[e.key] === undefined) {
                  ctx.drawImage(image, x - 82, photoTop, 164, 164);
                } else {
                  const imgW = Math.min(width - 2, 260);
                  cover(ctx, image, x - imgW / 2, photoTop, imgW, 164, 0);
                }
              }
              caption.draw(x, top + (!lower && image ? 178 : 0), ink, 'center');
              top += h + 18;
            }
          }
        },
      };
    }
    const upper = side(false),
      lower = side(true);
    const bar = y + upper.depth + 18;
    const bottom = bar + lower.depth + 14;
    y = bottom + 27;
    posterDimensions((y * posterWidth) / w);
    draws.push(() => {
      upper.draw(bar);
      lower.draw(bar);
      line(left + edge - 26, bar, w - left - edge + 26, bar, accent, 3);
      for (const tick of geometry.ticks) {
        const { pos } = tick;
        const len = tick.major ? 11 : 5;
        line(pos, bar - len, pos, bar + len, accent, tick.major ? 2.2 : 1.3);
      }

      for (const point of geometry.points) mark(point, bar);
      if (section !== sections.at(-1) || m.spans.length) line(38, bottom, w - 38, bottom, rule, 1.6);
    });
  }
  // One continuous overview: a process crossing two event rows is printed
  // once. Both periods and processes are measured against the same ticks.
  if (m.spans.length) {
    const axis = axisFor({ ...m, events: [] }, chartWidth);
    const ledger = intervalList(
      ctx,
      m.spans
        .filter((s) => s.kind === 'process')
        .map((s) => ({
          name: s.name,
          range: s.date,
          left: axis.at(s.from),
          right: axis.at(s.until),
        })),
      chartWidth,
      { ink, accent, rule: dark ? '#45453d' : '#cfc6ae', face: engraved ? face : sans },
    );
    const bar = y + axis.top;
    y = bar + axis.depth + ledger.height + 42;
    draws.push(() => {
      axis.draw(left, bar);
      ledger.draw(left, bar + axis.depth + 1);
    });
  }
  const height = y;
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
