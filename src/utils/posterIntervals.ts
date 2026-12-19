import { itemAt } from './array';
import { block, sans, type Context } from './posterCanvas';

export type Interval = { name: string; range: string; left: number; right: number; key?: string; point?: boolean };
type Palette = { ink: string; accent: string; rule: string; face?: string };

// One line of type and an aligned duration bar per interval. Text is free
// to span the row, while the painted extent always uses the projected dates.
export function intervalList(ctx: Context, items: Interval[], width: number, palette: Palette) {
  const { ink, accent, rule, face = sans } = palette;
  const size = width > 1500 ? 28 : 23;
  const dates = Math.min(width * 0.29, Math.max(size * 6, ...items.map((s) => s.range.length * size * 0.51)));
  const inset = items.some((s) => s.key) ? 50 : 0;
  let height = 0;
  const rows = items.map((item) => {
    const title = block(ctx, item.name, width - dates - inset - 28, size, 750, face, 1.18);
    const date = block(ctx, item.range, dates, size - 2, 800, sans, 1.17);
    const h = Math.max(title.height, date.height) + size + 8;
    const top = height;
    height += h;
    return { item, title, date, h, top };
  });
  return {
    height,
    draw(x: number, y: number) {
      ctx.save();
      for (const { item, title, date, h, top } of rows) {
        const cy = y + top + (h - 10) / 2,
          baseline = y + top + h - 6;
        if (item.key) {
          ctx.fillStyle = accent;
          ctx.font = '800 18px ' + sans;
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          ctx.fillText(item.key, x, cy, 42);
        }
        date.draw(x + inset, cy - date.height / 2, accent);
        title.draw(x + inset + dates + 20, cy - title.height / 2, ink);
        ctx.fillStyle = rule;
        ctx.fillRect(x, baseline - 1, width, 2);
        ctx.fillStyle = accent;
        if (item.point) {
          ctx.beginPath();
          ctx.arc(x + item.left, baseline, 6, 0, 2 * Math.PI);
          ctx.fill();
          continue;
        }
        ctx.fillRect(x + item.left, baseline - 3, Math.max(1, item.right - item.left), 6);
        for (const pos of [item.left, item.right]) ctx.fillRect(x + pos - 1.5, baseline - 6, 3, 12);
      }
      ctx.restore();
    },
  };
}

// Place labels in chronological order as close as possible to their anchors.
// Pool crowded neighbours; displacements never move dates on the scale.
export function packedCenters(anchors: number[], sizes: number[], length: number) {
  const total = sizes.reduce((a, b) => a + b, 0);
  if (total > length + 1e-6) throw Error('Недостаточно места для подписей. Уменьшите число событий в ряду.');
  const offsets: number[] = [];
  const groups: { target: number; count: number }[] = [];
  let cursor = 0;
  anchors.forEach((p, i) => {
    const size = itemAt(sizes, i);
    const center = cursor + size / 2;
    offsets.push(center);
    cursor += size;
    let target = p - center,
      count = 1;
    while ((groups.at(-1)?.target ?? -Infinity) > target) {
      const last = groups.pop()!;
      target = (last.target * last.count + target * count) / (last.count + count);
      count += last.count;
    }
    groups.push({ target, count });
  });
  let index = 0;
  return groups.flatMap((g) =>
    Array.from({ length: g.count }, () => itemAt(offsets, index++) + Math.max(0, Math.min(length - total, g.target))),
  );
}
