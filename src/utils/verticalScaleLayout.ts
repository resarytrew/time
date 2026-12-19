import { itemAt } from './array';
import { packedCenters } from './posterIntervals';
import { eventColumns, ruler, verticalTracks, type ScaleModel } from './scaleLayout';
import { display, sans } from './posterCanvas';

type Measure<T> = (
  text: string,
  width: number,
  size: number,
  weight: number,
  family: string,
  leading?: number,
  stretch?: number,
) => T;

function scaleLabels(m: ScaleModel, axis: ReturnType<typeof ruler>, h: number) {
  const ticks = new Map<number, { y: number; label: string }>();
  for (const e of m.events)
    if (!ticks.has(Math.floor(e.from)))
      ticks.set(Math.floor(e.from), { y: 42 + axis.at(e.from), label: e.year.split('–')[0] ?? e.year });
  const points = [...ticks.values()];
  const labels = [...points];
  for (const [y, label] of [
    [42, m.range.split('–')[0] ?? m.range],
    [h - 50, m.range.split('–').at(-1)!],
  ] as const) {
    if (!labels.some((p) => p.label === label || Math.abs(p.y - y) < 38)) labels.push({ y, label });
  }
  if (!points.length)
    for (const tick of axis.ticks) {
      const y = 42 + tick.pos;
      if (tick.major && tick.label && !labels.some((p) => Math.abs(p.y - y) < 65))
        labels.push({ y, label: tick.label });
    }
  labels.sort((a, b) => a.y - b.y);
  const font = Math.min(30, (h - 65) / labels.length - 3);
  const centers = packedCenters(
    labels.map((p) => p.y - 23),
    labels.map(() => font + 3),
    h - 46,
  );

  return labels.map(({ label, y }, i) => ({ label, y, center: itemAt(centers, i) + 23, font }));
}

export function verticalScaleLayout<T extends { height: number }>(
  m: ScaleModel,
  title: string,
  image: boolean,
  block: Measure<T>,
  measureWord: (word: string, size: number) => number,
) {
  let size = 86;
  const headline = () => block(title, 263, size, 700, display, 1.01, 0.79);
  let head = headline();
  while (
    size > 33 &&
    (head.height > 436 || title.split(/\s+/).some((word) => measureWord(word, size) * 0.79 > 263))
  ) {
    size -= 2;
    head = headline();
  }
  const rows = eventColumns(m).map(({ indices }) => {
    const event = itemAt(m.events, indices[0]);
    const captions = indices.map((i) => {
      const name = itemAt(m.events, i).name;
      const size = name.length > 50 ? 27 : name.length > 30 ? 31 : 38;
      return block(name, 315, size, 800, sans, 1.09, 0.92);
    });
    const height = captions.reduce((sum, c) => sum + c.height + 14, -14) + (event.day ? 37 : 0);
    return { event, captions, height, min: Math.max(154, height + 29) };
  });
  const total = rows.reduce((sum, r) => sum + r.min, 0);
  const periods = m.spans.filter((s) => s.kind === 'period');
  const processes = m.spans.filter((s) => s.kind === 'process');
  const minimum = (30 * (m.end - m.start)) / 1310;
  const periodTracks = verticalTracks(periods, minimum),
    processTracks = verticalTracks(processes, minimum);
  const bands = periodTracks.count,
    tracks = processTracks.count;
  const processWidth = tracks === 1 ? 76 : tracks * 36;
  const periodWidth = bands === 1 ? 89 : bands * 57;
  const spine = 299 + processWidth + periodWidth + 14;
  const w = spine + (rows.length ? 647 : 116);
  const keyTop = head.height + 298;
  const minHeight = Math.max(1402, total + 114, keyTop + (image ? 535 : 0) + 50);
  function measure(height: number) {
    const axis = ruler(m, height - 92);
    let keyY = keyTop;
    const keys: {
      label: T;
      date: T;
      top: number;
      number: string;
    }[] = [];
    const bars = [...periodTracks.items, ...processTracks.items].map(({ span, track }, index) => {
      const period = span.kind === 'period';
      const breadth = period ? periodWidth / bands : processWidth / tracks;
      const x = spine - 14 - (period ? 0 : periodWidth) - breadth * (track + 1);
      const start = 42 + axis.at(span.from),
        end = 42 + axis.at(span.until);
      const midpoint = (start + end) / 2;
      // Bracket captions may extend into a free gap, never into the next caption.
      let room = end - start - 14;
      if (!period && tracks === 1) {
        const i = index - periods.length;
        const before = processes[i - 1] ? axis.at(itemAt(processes, i - 1).until) + 42 : 10;
        const after = i + 1 < processes.length ? axis.at(itemAt(processes, i + 1).from) + 42 : height - 10;
        room = Math.min(2 * (midpoint - 10), 2 * (height - 10 - midpoint), end - before, after - start) - 10;
      }
      const date = span.year.includes('–') ? span.year : span.date;
      let caption;
      if (room > 100 && breadth >= 56) {
        for (let size = period ? 32 : 25; size >= 19; size--) {
          const heading = block(
            period ? span.name : span.name + ' · ' + date,
            room,
            size,
            700,
            display,
            1.04,
            0.88,
          );
          const dateSize = period ? size + 1 : 0;
          if (
            heading.height + dateSize <= breadth - (period ? 8 : 23) &&
            (!period || date.length * size * 0.43 < room)
          ) {
            caption = { heading, dateSize };
            break;
          }
        }
      }
      let number = '';
      if (!caption) {
        number = String(keys.length + 1).padStart(2, '0');
        const label = block(span.name, 221, 19, 800, sans, 1.12, 0.94);
        const date = block(span.date, 221, 18, 700, display);
        keys.push({ label, date, number, top: keyY });
        keyY += label.height + date.height + 17;
      }
      return { x, breadth, start, end, period, caption, date, number };
    });
    return { axis, bars, keys, keyY };
  }
  let h = minHeight;
  let layout = measure(h);
  const required = layout.keyY + (image ? 430 : 0) + 32;
  if (h < required) {
    h = required;
    layout = measure(h);
  }
  const { axis, bars, keys, keyY } = layout;
  const extra = (h - 114 - total) / Math.max(1, rows.length);

  let top = 38;
  const placedRows = rows.map(({ event, captions, height, min }) => {
    const center = top + (min + extra) / 2;
    const y = center - height / 2;
    let next = y + (event.day ? 37 : 0);
    const notes = captions.map((caption) => {
      const start = next;
      next += caption.height + 14;
      return { caption, y: start };
    });
    const row = { top, center, dayY: y + 15, event, notes };
    top += min + extra;
    return row;
  });
  return {
    head,
    w,
    h,
    spine,
    tracks,
    axis,
    bars,
    keys,
    keyY,
    labels: scaleLabels(m, axis, h),
    rows: placedRows,
    markers: m.events.map((e) => 42 + axis.at(e.from)),
  };
}
