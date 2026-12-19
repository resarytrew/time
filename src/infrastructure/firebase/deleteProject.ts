import {
  collection,
  doc,
  getDocsFromServer,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

const collections = [
  'checks',
  'stories',
  'processes',
  'editors',
  'history',
  'historyParts',
  'presence',
  'comments',
  'proposals',
];

// The marker is monotonic. Only its owner can read the content or finish
// cleanup. A retry after an interrupted page starts at the first remaining row.
export async function markDeleting(db: Firestore, id: string) {
  const ref = doc(db, 'timelines', id);
  return runTransaction(db, async (tx) => {
    const current = await tx.get(ref);
    if (!current.exists()) return false;
    if (current.get('deleting') !== true) {
      tx.update(ref, {
        deleting: true,
        privacy: 'private',
        groupEditEnabled: false,
        revision: (current.get('revision') ?? 0) + 1,
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  });
}

export async function deleteProject(db: Firestore, id: string) {
  if (!(await markDeleting(db, id))) return;
  const parent = doc(db, 'timelines', id);
  for (const name of collections) {
    const page = query(collection(parent, name), limit(200));
    while (true) {
      const rows = await getDocsFromServer(page);
      if (rows.empty) break;
      const batch = writeBatch(db);
      for (const row of rows.docs) batch.delete(row.ref);
      await batch.commit();
      if (rows.size < 200) break;
    }
  }
  await runTransaction(db, async (tx) => {
    const current = await tx.get(parent);
    if (!current.exists()) return;
    if (current.get('deleting') !== true) throw Error('Удаление отменено');
    tx.delete(doc(parent, 'lesson/current'));
    tx.delete(doc(parent, 'config/groupEdit'));
    tx.delete(parent);
  });
}
