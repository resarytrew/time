import type { Story, TimelineData } from '../../types/timeline';
import { dateToDecimalYear } from '../../domain/time/calendar';
import { mergeText, textFields } from './sharedText';

export type Conflict = { path: string[]; title: string; local: unknown; remote: unknown };
type Fields = Record<string, unknown>;
type Item = { id: string; title: string };
const collections = ['stories', 'processes', 'categories', 'periods'] as const;

export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b))
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => equal(v, b[i]));
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (!equal((a as Fields)[k], (b as Fields)[k])) return false;
  return true;
}

// Reapply only the local delta to the latest committed version. Dates are
// indivisible values. A deleted entity stays in the draft until resolved.
export function mergeTimeline(base: TimelineData, local: TimelineData, remote: TimelineData, historical = false) {
  const conflicts: Conflict[] = [];
  function choose(b: unknown, l: unknown, r: unknown, path: string[], title: string) {
    if (equal(l, b) || equal(l, r)) return r;
    if (equal(b, r)) return l;
    if (historical) return r;
    conflicts.push({ path, title, local: l, remote: r });
    return l;
  }
  function fields(b: object, l: object, r: object, path: string[], title: string, skip: readonly string[] = []) {
    const out: Fields = { ...r };
    for (const key of new Set([...Object.keys(b), ...Object.keys(l)])) {
      if (skip.includes(key)) continue;
      const next = choose((b as Fields)[key], (l as Fields)[key], (r as Fields)[key], [...path, key], title);
      if (next === undefined) delete out[key];
      else out[key] = next;
    }
    return out;
  }
  function rows<T extends Item>(kind: string, b: T[], l: T[], r: T[]): T[] {
    const original = new Map(b.map((v) => [v.id, v]));
    const mine = new Map(l.map((v) => [v.id, v]));
    const theirs = new Map(r.map((v) => [v.id, v]));
    const result: T[] = [];
    for (const id of new Set([...theirs.keys(), ...mine.keys()])) {
      const first = original.get(id),
        left = mine.get(id),
        right = theirs.get(id);
      const path = [kind, id];
      if (!first || !left || !right) {
        const value = choose(first, left, right, path, (left ?? right)!.title);
        if (value) result.push(value as T);
      } else if (equal(first, left) || equal(left, right)) result.push(right);
      else if (equal(first, right)) result.push(left);
      else if (kind === 'stories') {
        const a = first as unknown as Story,
          x = left as unknown as Story,
          y = right as unknown as Story;
        const merged = fields(a, x, y, path, x.title, [...textFields, 'sortKey', 'textState']);
        const edited = textFields.some((k) => x[k] !== a[k]);
        const incoming = textFields.some((k) => y[k] !== a[k]);
        if (edited && incoming && textFields.some((k) => x[k] !== y[k])) {
          // Undo snapshots describe desired text, not an update to replay verbatim.
          Object.assign(merged, mergeText(a, historical ? { ...x, textState: a.textState } : x, y));
        } else if (edited && !incoming) {
          for (const key of textFields) merged[key] = x[key];
          merged.textState = x.textState;
        }
        merged.sortKey = dateToDecimalYear(merged.startDate as Story['startDate']);
        result.push(merged as T);
      } else result.push(fields(first, left, right, path, left.title) as T);
    }
    return result;
  }
  if (equal(local, base)) return { timeline: remote, conflicts };
  const meta = fields(base, local, remote, [], local.title, [...collections, 'look', 'settings']);
  const timeline = {
    ...meta,
    look: fields(base.look, local.look, remote.look, ['look'], local.title),
    settings: fields(base.settings, local.settings, remote.settings, ['settings'], local.title),
    stories: rows('stories', base.stories, local.stories, remote.stories),
    processes: rows('processes', base.processes, local.processes, remote.processes),
    categories: rows('categories', base.categories, local.categories, remote.categories),
    periods: rows('periods', base.periods, local.periods, remote.periods),
  } as unknown as TimelineData;
  return { timeline, conflicts };
}

export function takeRemote(t: TimelineData, conflict: Conflict): TimelineData {
  const [kind, id, key] = conflict.path;
  const value = conflict.remote;
  if (!id) return { ...t, [kind]: value };
  if (kind === 'settings' || kind === 'look') return { ...t, [kind]: { ...t[kind], [id]: value } };
  const items: Item[] = t[kind as (typeof collections)[number]];
  if (!key) {
    const keep = items.filter((row) => row.id !== id);
    if (value) keep.push(value as Item);
    return { ...t, [kind]: keep };
  }
  return {
    ...t,
    [kind]: items.map((row) => {
      if (row.id !== id) return row;
      const updated: Fields = { ...row, [key]: value };
      if (kind === 'stories' && key === 'startDate')
        updated.sortKey = dateToDecimalYear(value as Story['startDate']);
      return updated;
    }),
  };
}
