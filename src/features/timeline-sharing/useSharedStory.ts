import { useLayoutEffect, useEffect, useEffectEvent, useRef, useState } from 'react';
import * as Y from 'yjs';
import type { Story } from '../../types/timeline';
import {
  editedDoc,
  encodeText,
  readText,
  replaceText,
  tryApplyText,
  textFields,
  type TextField,
} from '../../application/timeline/sharedText';
import { useLive } from './Live';
import { allowedStory } from './lesson';

const local = 'typing';
const url = import.meta.env.VITE_SYNC_URL;
type Input = HTMLInputElement | HTMLTextAreaElement;

// The socket is a fast preview. Only local edits enter the save queue.
// Committed Firestore updates reach the same Y.Doc, idempotently.
export function useSharedStory(story: Story | undefined, update: (s: Story) => void) {
  const live = useLive();
  const w = live?.workspace;
  const user = w?.user;
  const base = w?.draft.savedTimeline.stories.find((s) => s.id === story?.id);
  const writable = !!(user && base && (!w?.room.student || allowedStory(w.room.lesson, user.uid, base)));
  const enabled = !!story && !!w?.shared && writable;
  const [preview, setPreview] = useState<ReturnType<typeof readText> | null>(null);
  const state = useRef<{ doc: Y.Doc; undo: Y.UndoManager } | null>(null);
  const last = useRef<Story | undefined>(undefined);
  const selection = useRef<{ el: Input; start: Y.RelativePosition; end: Y.RelativePosition } | null>(null);
  const storyId = story?.id;
  const timelineId = story?.timelineId;
  const startDocument = useEffectEvent(() => {
    if (!enabled || !story) {
      setPreview(null);
      return;
    }
    const doc = editedDoc(base ?? story, story);
    const undo = new Y.UndoManager(
      textFields.map((k) => doc.getText(k)),
      { trackedOrigins: new Set([local]) },
    );
    state.current = { doc, undo };
    last.current = story;
    doc.on('beforeTransaction', (tr: Y.Transaction) => {
      if (tr.origin === local) return;
      const el = document.activeElement as Input | null;
      const key = textFields.find((k) => el?.id === 'edit-story-' + k);
      if (!key || !el) return;
      const text = doc.getText(key);
      selection.current = {
        el,
        start: Y.createRelativePositionFromTypeIndex(text, el.selectionStart ?? 0),
        end: Y.createRelativePositionFromTypeIndex(text, el.selectionEnd ?? 0),
      };
    });
    doc.on('afterTransaction', (tr: Y.Transaction) => {
      if (tr.origin !== local && tr.changed.size) setPreview(readText(doc));
    });
    setPreview(readText(doc));
    return () => {
      state.current = null;
      undo.destroy();
      doc.destroy();
    };
  });
  // Keep the replica and its undo stack alive across keystrokes.
  useLayoutEffect(() => startDocument(), [enabled, storyId, timelineId]);
  useEffect(() => {
    const current = state.current;
    if (!enabled || !url || !current || !storyId || !timelineId || !user) return;
    let cancelled = false,
      disconnect: (() => void) | undefined;
    void import('@hocuspocus/provider').then(({ HocuspocusProvider }) => {
      if (cancelled) return;
      const provider = new HocuspocusProvider({
        url,
        name: timelineId + ':story:' + storyId,
        document: current.doc,
        token: () => user.getIdToken(),
        onAuthenticationFailed: () => provider.disconnect(),
      });
      disconnect = () => provider.destroy();
    });
    return () => {
      cancelled = true;
      disconnect?.();
    };
  }, [enabled, storyId, timelineId, user]);
  useLayoutEffect(() => {
    const current = state.current;
    if (!current || !story || story === last.current) return;
    const { doc } = current;
    const applied =
      story.textState && last.current?.textState !== story.textState && tryApplyText(doc, story.textState);
    // Accommodate find/replace, version restoration, and global undo.
    doc.transact(() => {
      for (const k of textFields)
        if (last.current?.[k] !== story[k] && (!applied || story !== base)) {
          replaceText(doc.getText(k), story[k]);
        }
    }, 'external');
    last.current = story;
  }, [story, base]);
  useLayoutEffect(() => {
    const sel = selection.current,
      doc = state.current?.doc;
    if (!sel || !doc || document.activeElement !== sel.el) return;
    const start = Y.createAbsolutePositionFromRelativePosition(sel.start, doc);
    const end = Y.createAbsolutePositionFromRelativePosition(sel.end, doc);
    if (start && end) sel.el.setSelectionRange(start.index, end.index);
    selection.current = null;
  }, [preview]);
  function commit(doc: Y.Doc) {
    if (!story) return;
    const next = { ...story, ...readText(doc), textState: encodeText(doc) };
    last.current = next;
    setPreview(readText(doc));
    update(next);
  }
  function bind(key: TextField) {
    return {
      value: (enabled && preview ? preview[key] : story?.[key]) ?? '',
      readOnly: !!w?.room.student && !!base && !writable,
      onChange: (e: React.ChangeEvent<Input>) => {
        if (!story) return;
        const { value } = e.target;
        const current = state.current;
        if (!current) {
          update({ ...story, [key]: value });
          return;
        }
        current.doc.transact(() => replaceText(current.doc.getText(key), value), local);
        commit(current.doc);
      },
      onKeyDown: (e: React.KeyboardEvent<Input>) => {
        const current = state.current;
        if (!current || !(e.ctrlKey || e.metaKey) || !['KeyZ', 'KeyY'].includes(e.code)) return;
        e.preventDefault();
        const changed = e.shiftKey || e.code === 'KeyY' ? current.undo.redo() : current.undo.undo();
        if (changed) commit(current.doc);
      },
    };
  }
  return {
    bind,
    focus: (id: string) => {
      if (id === 'edit-comment') return;
      const key = textFields.find((k) => id === 'edit-story-' + k);
      live?.publish({ field: key ?? (id === 'edit-story-cat' ? 'category' : !id ? 'date' : 'other') });
    },
    blur: () => live?.publish({ field: '' }),
  };
}
