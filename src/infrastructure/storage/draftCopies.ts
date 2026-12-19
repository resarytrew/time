import { z } from 'zod';
import type { DraftState } from '../../application/timeline/draft';
import type { Conflict } from '../../application/timeline/merge';
import { draftSchema } from '../../domain/timeline/schemas';
import { decodeTimeline } from '../validation/timelineSchema';

const row = z.enum(['stories', 'processes', 'categories', 'periods']);
const field = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/);
const rowId = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const path = z.union([
  z.tuple([field]),
  z.tuple([z.enum(['look', 'settings']), field]),
  z.tuple([row, rowId]),
  z.tuple([row, rowId, field]),
]);
const copySchema = z.object({
  current: draftSchema,
  savedTimeline: z.unknown(),
  conflicts: z.array(z.object({ path, title: z.string() })).default([]),
  savedAt: z.number().default(0),
  serverRevision: z.int().nullable().optional(),
});

export function readCopy(raw: string, id: string) {
  const copy = copySchema.parse(JSON.parse(raw));
  const base = decodeTimeline(copy.savedTimeline);
  const { current } = copy;
  if (
    base.id !== id ||
    current.id !== id ||
    current.ownerId !== base.ownerId ||
    current.stories.some((s) => s.timelineId !== id)
  )
    throw Error('Чужой черновик');
  // Values are always reconstructed from the two snapshots after the merge.
  const conflicts: Conflict[] = copy.conflicts.map((c) => ({ ...c, local: undefined, remote: undefined }));
  return { ...copy, savedTimeline: base, conflicts };
}

export function writeCopy(store: Pick<Storage, 'setItem' | 'removeItem'>, key: string, state: DraftState) {
  if (!state.isDirty) {
    store.removeItem(key);
    return;
  }
  store.setItem(
    key,
    JSON.stringify({
      savedAt: Date.now(),
      serverRevision: state.serverRevision,
      savedTimeline: state.savedTimeline,
      current: state.history.current,
      conflicts: state.conflicts.map(({ path, title }) => ({ path, title })),
    }),
  );
}

export function copyKeys(store: Storage, prefix: string) {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key && (key === prefix || key.startsWith(prefix + ':'))) keys.push(key);
  }
  return keys;
}

// A newly opened or duplicated tab may inherit sessionStorage from its opener.
// Only a reload keeps ownership of the existing copy.
export function pageId() {
  const key = 'timeloom:page';
  const fresh = crypto.randomUUID();
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined;
    const id = (navigation?.type === 'reload' && sessionStorage.getItem(key)) || fresh;
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return fresh;
  }
}
