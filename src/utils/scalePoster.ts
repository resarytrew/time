import type { TimelineData } from '../types/timeline';
import { intervalList, packedCenters } from './posterIntervals';
import { assetUrl } from './assetPaths';
import { block, cover, display, sans, type Context, type Photo, type posterPhotos } from './posterCanvas';
import { posterDimensions, posterWidth } from './posterLayout';
import {
  ruler,
  scaleLayout,
  eventColumns,
  eventRows,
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
        fill(a, y0, Math.max(1, width), s.inside ? h : 10, strip);
        line(a, y0, a, y0 + (s.inside ? h : 10), paper, Math.min(width * 0.4, 2));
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
    const rows = eventColumns(m).map(({ indices }) => {
      const e = m.events[indices[0]];
      const captions = indices.map((i) => block(ctx, m.events[i].name, 386, 29, 800, sans, 1.14));
      const height = captions.reduce((h, c) => h + c.height + 18, -18) + (e.day ? 35 : 0);
      return { e, captions, height, h: Math.max(135, height + 37) };
    });
    const total = rows.reduce((a, r) => a + r.h, 0);
    const processes = m.spans
      .filter((s) => s.kind === 'process')
      .map((s) => {
        const caption = block(ctx, s.name, 357, 25, 750, sans);
        return { s, caption, height: caption.height + 69 };
      });
    const h = Math.max(
      1580,
      total + 70,
      titleBlock.height + 1030,
      processes.reduce((a, p) => a + p.height, 130),
    );
    const ruler = axisFor(m, h - 130);
    const ends: number[] = [];
    const spans = processes.map((p) => {
      const from = ruler.at(p.s.from),
        to = ruler.at(p.s.until);
      let lane = ends.findIndex((end) => end + 7 < from);
      if (lane < 0) lane = ends.length;
      ends[lane] = to;
      return { ...p, from, to, lane };
    });
    spans.sort((a, b) => a.from + a.to - b.from - b.to);
    const mids = packedCenters(
      spans.map((p) => (p.from + p.to) / 2),
      spans.map((p) => p.height),
      h - 130,
    );
    const inset = spans.length ? 850 + ends.length * 18 : 390;
    const spine = inset + ruler.depth;
    const w = spine + (rows.length ? 832 : 120);
    const image = await photo('cover', m.cover, 8);
    const centers = packedCenters(
      rows.map((r) => 30 + ruler.at(r.e.from)),
      rows.map((r) => r.h),
      h - 70,
    );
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
      spans.forEach(({ s, caption, from, to, lane }, i) => {
        const x = inset - 16 - lane * 18,
          cy = mids[i] + 65;
        const mid = 65 + (from + to) / 2;
        text(s.date, 764, cy - caption.height / 2 - 14, 24, 353, accent, sans, 'right');
        caption.draw(764, cy - caption.height / 2 + 8, ink, 'right');
        line(778, cy, x - 5, mid, '#6780cd', 1.7);
        fill(x - 4, 65 + from, 8, Math.max(2, to - from), accent);
        line(x - 6, 65 + from, x + 6, 65 + from, accent, 3);
        line(x - 6, 65 + to, x + 6, 65 + to, accent, 3);
      });
      for (const [index, row] of rows.entries()) {
        const { e, captions, height } = row;
        const center = centers[index] + 35;
        const target = 65 + ruler.at(e.from);
        line(spine + ruler.top, target, spine + 192, center, accent);
        line(spine + 192, center, spine + 207, center, accent);
        if (index) {
          const y = 35 + (centers[index - 1] + rows[index - 1].h / 2 + centers[index] - row.h / 2) / 2;
          line(spine + 216, y, w - 25, y, '#a8a8ab');
        }
        text(e.year, spine + 216, center - 1, e.year.length > 6 ? 60 : 98, 180, accent, display, 'left');
        let base = center - height / 2;
        if (e.day) {
          text(e.day, spine + 419, base + 13, 24, 386, ink, sans, 'left');
          base += 35;
        }
        for (const [i, c] of captions.entries()) {
          if (i) line(spine + 419, base - 9, spine + 483, base - 9, accent, 2);
          c.draw(spine + 419, base, ink);
          base += c.height + 18;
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
    // Each row uses a linear scale. For a single instant show the whole year.
    const start = section.events[0].from,
      last = section.events.at(-1)!.from;
    const from = last === start ? section.start : start,
      until = last === start ? section.end : last;
    const position = (time: number) => edge + (run * (time - from)) / (until - from);
    const axis = ruler(section, chartWidth);
    const columns = eventColumns(section);
    const pics = await Promise.all(section.events.map((e) => photo(e.key, e.image, e.plate)));
    const rule = dark ? '#49483d' : '#cfc6ae';
    const staged = columns.map((group, i) => ({ ...group, lower: !!(i % 2), point: left + position(group.from) }));
    function side(lower: boolean) {
      const selected = staged.filter((c) => c.lower === lower);
      const sizes = selected.map((c, i) =>
        Math.min(
          500,
          (c.point - 29) * 2,
          (w - 29 - c.point) * 2,
          i ? c.point - selected[i - 1].point : Infinity,
          i + 1 < selected.length ? selected[i + 1].point - c.point : Infinity,
        ),
      );
      const cards = selected.map(({ indices, point, label }, j) => {
        const x = point,
          width = sizes[j] - 23;
        const notes = indices.map((i) => {
          const e = section.events[i],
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
      for (const tick of axis.ticks) {
        const moment = section.start + (tick.pos / chartWidth) * (section.end - section.start);
        if (moment < from || moment > until) continue;
        const pos = left + position(moment);
        const len = tick.major ? 11 : 5;
        line(pos, bar - len, pos, bar + len, accent, tick.major ? 2.2 : 1.3);
      }

      for (const c of staged) mark(c.point, bar);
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
