import {
  collection,
  doc,
  onSnapshot,
  onSnapshotsInSync,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import type { TimelineSnapshot } from '../../application/timeline/projects';
import { decodeTimeline } from '../validation/timelineSchema';

// Firestore delivers separate callbacks for an atomic multi-collection change.
// Publish only after all three server-backed listeners have caught up.
export function watchTimeline(
  db: Firestore,
  id: string,
  notify: (s: TimelineSnapshot) => void,
  failed: (e: unknown) => void,
  connection: (online: boolean) => void,
) {
  const parent = doc(db, 'timelines', id);
  const ready = new Set<string>();
  let meta: DocumentData | undefined;
  const rows = { stories: new Map<string, DocumentData>(), processes: new Map<string, DocumentData>() };
  let published = -1;
  const options = { includeMetadataChanges: true };
  function mark(key: string, m: { fromCache: boolean; hasPendingWrites: boolean }) {
    if (m.fromCache || m.hasPendingWrites) ready.delete(key);
    else ready.add(key);
    connection(ready.size === 3);
  }
  const stops = [
    onSnapshot(
      parent,
      options,
      (s) => {
        mark('parent', s.metadata);
        meta = s.get('deleting') === true ? undefined : s.data();
        if (!meta && !s.metadata.fromCache) failed(new Error('Лента удалена'));
      },
      failed,
    ),
    ...(['stories', 'processes'] as const).map((kind) =>
      onSnapshot(
        collection(parent, kind),
        options,
        (s) => {
          mark(kind, s.metadata);
          for (const change of s.docChanges()) {
            const d = change.doc;
            if (change.type === 'removed') rows[kind].delete(d.id);
            else rows[kind].set(d.id, { ...d.data(), id: d.id });
          }
        },
        failed,
      ),
    ),
    onSnapshotsInSync(db, () => {
      const revision = meta?.revision ?? 0;
      if (!meta || ready.size !== 3 || revision <= published) return;
      try {
        const timeline = decodeTimeline({
          ...meta,
          id,
          stories: [...rows.stories.values()],
          processes: [...rows.processes.values()],
        });
        timeline.stories.sort((a, b) => a.sortKey - b.sortKey);
        notify({ timeline, revision });
        published = revision;
      } catch (error) {
        failed(error);
      }
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
