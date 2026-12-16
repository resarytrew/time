import { diffChars } from 'diff';
import * as Y from 'yjs';
import type { Story } from '../../types/timeline';

export const textFields = ['title', 'intro', 'body'] as const;
export type TextField = (typeof textFields)[number];

export function replaceText(text: Y.Text, value: string) {
  const old = text.toString();
  if (old === value) return;
  let index = 0;
  const changes = diffChars(old, value, { maxEditLength: 1000 }) ?? [
    { removed: true, added: false, value: old },
    { added: true, removed: false, value },
  ];
  for (const change of changes) {
    if (change.removed) text.delete(index, change.value.length);
    else {
      if (change.added) text.insert(index, change.value);
      index += change.value.length;
    }
  }
}

export function readText(doc: Y.Doc) {
  return {
    title: doc.getText('title').toString(),
    intro: doc.getText('intro').toString(),
    body: doc.getText('body').toString(),
  };
}

export function encodeText(doc: Y.Doc) {
  const bytes = Y.encodeStateAsUpdate(doc);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

export function applyText(doc: Y.Doc, state: string) {
  Y.applyUpdate(
    doc,
    Uint8Array.from(atob(state), (c) => c.charCodeAt(0)),
    'sync',
  );
}

// A damaged replica from storage must not prevent recovery from the text copy.
export function tryApplyText(doc: Y.Doc, state: string) {
  try {
    applyText(doc, state);
    return true;
  } catch {
    return false;
  }
}

// Imported and legacy cards have no binary state. Give their common prefix
// identical struct IDs on every replica, then switch back to a unique client.
export function storyDoc(story: Story) {
  const doc = new Y.Doc();
  if (story.textState) {
    if (!tryApplyText(doc, story.textState)) {
      doc.destroy();
      return storyDoc({ ...story, textState: undefined });
    }
  } else {
    const client = doc.clientID;
    doc.clientID = 1;
    for (const key of textFields) doc.getText(key).insert(0, story[key]);
    doc.clientID = client;
  }
  return doc;
}

export function editedDoc(base: Story, current: Story) {
  const doc = storyDoc(base);
  if (current.textState && current.textState !== base.textState) tryApplyText(doc, current.textState);
  doc.transact(() => {
    for (const key of textFields) replaceText(doc.getText(key), current[key]);
  });
  return doc;
}

export function mergeText(base: Story, local: Story, remote: Story) {
  // A complete encoded replica may predate the supplied base (reconnection).
  // Deriving a deletion from its plain text would erase unseen insertions.
  const doc = editedDoc(local.textState ? local : base, local);
  const incoming = editedDoc(remote.textState ? remote : base, remote);
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(incoming));
  const result = { ...readText(doc), textState: encodeText(doc) };
  doc.destroy();
  incoming.destroy();
  return result;
}
