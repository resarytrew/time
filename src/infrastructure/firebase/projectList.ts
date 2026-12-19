import {
  collection,
  documentId,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type Firestore,
} from 'firebase/firestore';
import { decodeTimeline } from '../validation/timelineSchema';
import type { ProjectEntry } from '../../application/timeline/navigation';

export async function listProjects(db: Firestore, uid: string) {
  const projects: ProjectEntry[] = [];
  let skipped = 0;
  let cursor: string | undefined;
  const size = 30;
  do {
    const page = await getDocsFromServer(
      query(
        collection(db, 'timelines'),
        where('ownerId', '==', uid),
        orderBy(documentId()),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(size),
      ),
    );
    for (const doc of page.docs) {
      try {
        const project = decodeTimeline({ ...doc.data(), id: doc.id, stories: [] });
        projects.push(doc.get('deleting') === true ? { ...project, deleting: true } : project);
      } catch {
        skipped++;
      }
    }
    cursor = page.size === size ? page.docs.at(-1)?.id : undefined;
  } while (cursor);
  return { projects, skipped };
}
