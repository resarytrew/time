import { parseRgb } from './posterColor';
import { itemAt } from './array';
import type { TimelineData } from '../types/timeline';
import type { EditorialLayout, EditorialEdits } from './editorialLayout';
import { orbitLayout } from './orbitLayout';
import { packedCenters } from './posterIntervals';
import { block, cover, rect, sans, type Context, type posterPhotos } from './posterCanvas';

const ink = '#072f27',
  paper = '#fff7eb',
  black = '#14171b';
const radius = 396,
  outerRadius = 374,
  centerX = 800;
const polar = (a: number, r: number) => ({ x: Math.sin(a) * r, y: -Math.cos(a) * r });
const font = (size: number) => '800 ' + size + 'px ' + sans;
function foreground(color: string) {
  const [r, g, b] = parseRgb(color);
  function linear(channel: number) {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return linear(r) * 0.2126 + linear(g) * 0.7152 + linear(b) * 0.0722 > 0.31 ? '#0c211c' : '#ffffff';
}
function wrap(ctx: Context, value: string, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of value.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (ctx.measureText(next).width <= width) line = next;
    else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// A glyph's baseline follows the tangent. Reverse the path on the lower
// semicircle so that the text reads upright on both sides of the dial.
function curved(ctx: Context, line: string, size: number, mid: number, r: number, reverse: boolean) {
  const dir = reverse ? -1 : 1;
  ctx.font = font(size);
  const glyphs = Array.from(line).map((char) => ({ char, w: ctx.measureText(char).width }));
  let at = mid - (dir * glyphs.reduce((sum, g) => sum + g.w, 0)) / (2 * r);
  for (const { char, w } of glyphs) {
    const a = at + (dir * w) / (2 * r);
    const p = polar(a, r);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a + (reverse ? Math.PI : 0));
    ctx.fillText(char, 0, 0);
    ctx.restore();
    at += (dir * w) / r;
  }
}

type Model = ReturnType<typeof orbitLayout>;
type Arc = Model['inner']['arcs'][number];
function inscription(ctx: Context, arc: Arc, mid: number, angle: number, inner: number, outer: number) {
  const reverse = Math.cos(mid) < 0;
  const limit = arc.period ? 36 : 21;
  const title = arc.name.trim();
  for (let size = limit; size >= 13; size--) {
    const dateSize = Math.min(25, Math.round(size * 0.81));
    const lineHeight = size * 1.16;
    const dateHeight = arc.period ? dateSize * 1.24 : 0;
    ctx.font = font(size);
    const lines = wrap(
      ctx,
      title,
      Math.min(angle * (reverse ? inner + size * 0.65 : inner + dateHeight + size * 0.65) - 14, outer * 2.1),
    );
    const height = lines.length * lineHeight + dateHeight;
    if (height > outer - inner - 6) continue;
    const first = (inner + outer) / 2 + (reverse ? -1 : 1) * (height / 2 - lineHeight / 2);
    const rows = lines.map((text, i) => ({ text, size, r: first + (reverse ? 1 : -1) * i * lineHeight }));
    if (arc.period)
      rows.push({
        text: '(' + arc.date + ')',
        size: dateSize,
        r: (inner + outer) / 2 + ((reverse ? 1 : -1) * (height - dateHeight)) / 2,
      });
    if (
      rows.some((row) => {
        ctx.font = font(row.size);
        return ctx.measureText(row.text).width + 14 > Math.min(angle, 2.45) * row.r;
      })
    )
      continue;
    return () => {
      ctx.fillStyle = foreground(arc.color);
      for (const row of rows) curved(ctx, row.text, row.size, mid, row.r, reverse);
    };
  }
}

export async function orbitPoster(
  ctx: Context,
  t: TimelineData,
  m: EditorialLayout,
  photos: ReturnType<typeof posterPhotos>,
  edits: EditorialEdits,
) {
  const model = orbitLayout(t, m, edits);
  if (model.empty) throw Error('Выберите событие, процесс или период.');
  const image = m.cover ? await photos.first([m.cover], 1400) : undefined;
  const outer = model.outer.count,
    inner = model.inner.count;
  const depth = outer + inner > 0 ? Math.min(196, outer * 99 + inner * 55 + (outer && inner ? 7 : 0)) : 0;
  const gap = outer && inner ? Math.min(9, (depth / (outer + inner)) * 0.18) : 0;
  const step = (depth - gap) / (outer * 1.89 + inner || 1);
  const hole = outerRadius - depth;
  const keyRows: { key: string; label: string; color: string }[] = [];
  const pins: { x: number; y: number; key: string }[] = [];
  const sectors = [...model.outer.arcs, ...model.inner.arcs].map((arc) => {
    const size = step * (arc.period ? 1.89 : 1);
    const outside = outerRadius - (arc.period ? 0 : outer * step * 1.89 + gap) - arc.track * size;
    const inside = outside - size + Math.min(3, size * 0.1);
    const a = model.angle(arc.from),
      b = model.angle(arc.until);
    const mid = (a + b) / 2,
      pad = Math.min(0.003, (b - a) * 0.06);
    const write = inscription(ctx, arc, mid, b - a, inside, outside);
    // Tiny adjacent intervals can share a numbered callout. Keep their
    // true arcs and list each range below instead of painting numbers on top.
    const p = polar(mid, (inside + outside) / 2);
    const nearby = !write && pins.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 25);
    const key = nearby ? nearby.key : String(pins.length + 1);
    if (!write && !nearby) pins.push({ ...p, key });
    if (!write) keyRows.push({ key, label: arc.date + '  ·  ' + arc.name, color: arc.color });
    return { arc, inside, outside, a: a + pad, b: b - pad, mid, write, key, nearby };
  });
  const centerText = (size: number) => {
    const header = block(ctx, m.heading, hole * 1.62, size, 800, sans, 1.025, 0.91);
    const line = block(ctx, m.subtitle, hole * 1.52, Math.min(35, size * 0.53), 800, sans, 1.1, 0.95);
    const dateSize = Math.min(28, Math.max(16, size * 0.46));
    const height = header.height + (line.height ? line.height + 8 : 0) + dateSize + 14;
    return { header, line, dateSize, height };
  };
  let size = Math.min(74, hole * 0.35),
    center = centerText(size);
  while (size > 10 && center.height > hole * 1.12) center = centerText(--size);
  if (center.height > hole * 1.4) throw Error('Сократите заголовок или подзаголовок в центре круга.');
  const sides = [-1, 1].map((sign) => {
    const list = model.events.filter((e) => (e.angle <= Math.PI ? 1 : -1) === sign);
    if (sign < 0) list.reverse();
    const measure = (size: number) =>
      list.map((event) => {
        const width = 273;
        ctx.font = font(size);
        const lines = wrap(ctx, event.name, width);
        const lineHeight = size * 1.1;
        const height = lines.length * lineHeight + (event.showDate ? size : 0);
        const used = Math.max(
          ...lines.map((l) => ctx.measureText(l).width),
          event.showDate ? event.date.length * size * 0.44 : 0,
        );
        const p = polar(event.angle, 441);
        return { event, lines, lineHeight, height, used: Math.min(width, used), p, size };
      });
    let size = 20,
      labels = measure(size);
    const total = () => labels.reduce((s, l) => s + l.height + 8, 0);
    while (size > 16 && total() > 888) labels = measure(--size);
    return { sign, labels, height: total() };
  });
  const chartHeight = Math.ceil(Math.max(900, ...sides.map((s) => s.height))) + 22;
  const cy = chartHeight / 2;
  const legend = edits.legend === false ? [] : model.categories;
  const legendRows: { color: string; title: string; w: number }[][] = [];
  ctx.font = font(17);
  let used = 250;
  for (const c of legend) {
    const w = Math.min(450, ctx.measureText(c.title).width + 76);
    if (used + w > 1510) {
      used = 0;
      legendRows.push([]);
    }
    if (!legendRows.length) legendRows.push([]);
    legendRows.at(-1)!.push({ title: c.title, color: c.color, w });
    used += w;
  }
  let y = chartHeight + 5;
  const keys = keyRows.map((entry, i) => {
    const label = block(ctx, entry.label, 683, 17, 800, sans, 1.18);
    return { entry, label, x: 44 + (i % 2) * 763, top: 0 };
  });
  for (let i = 0; i < keys.length; i += 2) {
    const pair = keys.slice(i, i + 2);
    for (const k of pair) k.top = y;
    y += Math.max(23, ...pair.map((k) => k.label.height)) + 11;
  }
  const legendY = y + 23,
    height = y + legendRows.length * 40 + 18;
  function line(x: number, y: number, u: number, v: number, color: string, w = 1.5) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  function dot(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function draw() {
    rect(ctx, 0, 0, 1600, height, 0, paper);
    ctx.save();
    ctx.translate(centerX, cy);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const { arc, a, b, outside, inside } of sectors) {
      ctx.beginPath();
      ctx.arc(0, 0, outside, a - Math.PI / 2, b - Math.PI / 2);
      ctx.arc(0, 0, inside, b - Math.PI / 2, a - Math.PI / 2, true);
      ctx.closePath();
      ctx.fillStyle = arc.color;
      ctx.fill();
    }
    for (const { arc, mid, outside, inside, write, key, nearby } of sectors) {
      if (nearby) continue;
      if (write) {
        write();
        continue;
      }
      const p = polar(mid, (inside + outside) / 2);
      dot(p.x, p.y, 12, paper);
      dot(p.x, p.y, 10.5, arc.color);
      ctx.fillStyle = foreground(arc.color);
      ctx.font = font(14);
      ctx.fillText(key, p.x, p.y, 18);
    }
    if (image) {
      ctx.save();
      if (!edits.color) ctx.filter = 'grayscale(100%)';
      const r = hole - 5;
      cover(ctx, image, -r, -r, r * 2, r * 2, r);
      ctx.restore();
      dot(0, 0, r, '#fff7ebcb');
    }
    const top = -center.height / 2;
    center.header.draw(0, top, ink, 'center');
    center.line.draw(0, top + center.header.height + 8, ink, 'center');
    ctx.font = font(center.dateSize);
    ctx.fillStyle = ink;
    ctx.fillText(model.range, 0, center.height / 2 - center.dateSize / 2, hole * 1.23);
    ctx.beginPath();
    ctx.arc(0, 0, radius, model.angle(model.start) - Math.PI / 2, model.angle(model.end) - Math.PI / 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.stroke();
    const labelled = model.ticks.filter((t) => t.label);
    let index = 0;
    for (const tick of model.ticks) {
      const a = tick.angle;
      const r = tick.major ? 10 : 5;
      const p = polar(a, radius - r),
        q = polar(a, radius + r);
      line(p.x, p.y, q.x, q.y, ink, tick.major ? 1.6 : 1);
      if (!tick.label) continue;
      const mark = polar(a, 424);
      const before = a - (labelled[index - 1]?.angle ?? -Infinity),
        after = (labelled[index + 1]?.angle ?? Infinity) - a;
      const max = Math.max(12, Math.min(before, after) * 416 - 4);
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(a + (Math.cos(a) < 0 ? Math.PI : 0));
      ctx.font = font(!index || index === labelled.length - 1 ? 20 : 16);
      ctx.fillStyle = ink;
      ctx.fillText(tick.label, 0, 0, max);
      ctx.restore();
      index++;
    }
    for (const { labels, sign } of sides) {
      const centers = packedCenters(
        labels.map((l) => cy + l.p.y - 10),
        labels.map((l) => l.height + 8),
        chartHeight - 20,
      );
      for (const [i, l] of labels.entries()) {
        const y = itemAt(centers, i) - cy + 10;
        const x = sign < 0 ? -765 : 492;
        const end = sign < 0 ? x + l.used + 10 : x - 10;
        // Map the ordered anchors to the ordered captions through the
        // same corridor. At each radius the leaders retain their order.
        const color = l.event.color;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.65;
        ctx.beginPath();
        ctx.moveTo(l.p.x, l.p.y);
        for (let i = 0; i <= 36; i++) {
          const t = i / 36;
          const dy = l.p.y + (y - l.p.y) * Math.min(1, t * 1.5);
          const edge = Math.sqrt(Math.max(55 ** 2, 441 ** 2 - dy * dy)) + 5;
          ctx.lineTo(sign * (edge + (478 - edge) * t), dy);
        }
        ctx.lineTo(end, y);
        ctx.stroke();
        let top = y - l.height / 2;
        ctx.textAlign = 'left';
        if (l.event.showDate) {
          ctx.fillStyle = ink;
          ctx.font = font(l.size * 0.79);
          ctx.fillText(l.event.date, x, top + l.size * 0.4, 273);
          top += l.size;
        }
        ctx.fillStyle = black;
        ctx.font = font(l.size);
        for (const title of l.lines) {
          ctx.fillText(title, x, top + l.lineHeight / 2, 273);
          top += l.lineHeight;
        }
      }
    }
    const dots = new Map<number, string[]>();
    for (const e of model.events) {
      const group = dots.get(e.angle) ?? [];
      if (!group.includes(e.color)) group.push(e.color);
      dots.set(e.angle, group);
    }
    for (const [angle, colors] of dots) {
      const p = polar(angle, radius);
      dot(p.x, p.y, 7.5, paper);
      colors.forEach((color, i) => {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, 6.4, (2 * Math.PI * i) / colors.length, (2 * Math.PI * (i + 1)) / colors.length);
        ctx.fillStyle = color;
        ctx.fill();
      });
    }
    ctx.restore();
    ctx.textBaseline = 'middle';
    for (const { entry, top, x, label } of keys) {
      rect(ctx, x, top, 30, 23, 5, entry.color);
      ctx.font = font(15);
      ctx.fillStyle = foreground(entry.color);
      ctx.textAlign = 'center';
      ctx.fillText(entry.key, x + 15, top + 11, 26);
      label.draw(x + 40, top, black);
    }
    ctx.font = font(17);
    ctx.textAlign = 'left';
    for (const [i, row] of legendRows.entries()) {
      const y = legendY + i * 40;
      const w = row.reduce((s, c) => s + c.w, i ? 0 : 251);
      let x = centerX - w / 2;
      line(25, y, x - 16, y, ink);
      line(x + w + 2, y, 1575, y, ink);
      if (!i) {
        ctx.fillStyle = black;
        ctx.fillText('Условные обозначения', x, y, 229);
        x += 251;
      }
      for (const c of row) {
        rect(ctx, x, y - 10, 43, 21, 6, c.color);
        ctx.fillStyle = black;
        ctx.fillText(c.title, x + 52, y, c.w - 73);
        x += c.w;
      }
    }
  }
  return { width: 1600, height, draw };
}
