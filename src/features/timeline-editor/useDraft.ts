import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Conflict } from '../../application/timeline/merge';
import {
  receiveRemote,
  resolveConflict,
  acknowledgeSave,
  editDraft,
  openDraft,
  type DraftState,
} from '../../application/timeline/draft';
import type { TimelineData } from '../../types/timeline';

function createDraftStore(initial: TimelineData) {
  let state = openDraft(initial);
  const listeners = new Set<() => void>();
  const publish = (next: DraftState) => {
    if (state === next) return;
    state = next;
    listeners.forEach((fn) => fn());
  };
  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    snapshot: () => state,
    hasPendingEdits: () => state.isDirty,
    activateDraft: (t: TimelineData, revision: number | null) =>
      publish(openDraft(t, revision, state.session + 1)),
    setDraftTimeline(value: TimelineData | ((prev: TimelineData) => TimelineData)) {
      publish(
        editDraft(state, typeof value === 'function' ? { type: 'edit', update: value } : { type: 'reset', value }),
      );
    },
    receive(t: TimelineData, version: number) {
      publish(receiveRemote(state, t, version));
    },
    recover(base: TimelineData, current: TimelineData, conflicts: Conflict[]) {
      if (
        state.isDirty ||
        state.serverRevision === null ||
        base.id !== state.savedTimeline.id ||
        current.id !== base.id
      )
        return;
      publish(
        receiveRemote(
          { ...state, savedTimeline: base, conflicts },
          state.savedTimeline,
          state.serverRevision,
          current,
        ),
      );
    },
    resolve(conflict: Conflict, cloud: boolean) {
      publish(resolveConflict(state, conflict, cloud));
    },
    changeHistory: (type: 'undo' | 'redo') => publish(editDraft(state, { type })),
    acceptSave(sent: DraftState, t: TimelineData, revision: number | null) {
      const next = acknowledgeSave(state, sent, t, revision);
      if (next === state) return false;
      publish(next);
      return true;
    },
  };
}
export function useDraft(initial: TimelineData) {
  const [store] = useState(() => createDraftStore(initial));
  const state = useSyncExternalStore(store.subscribe, store.snapshot);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (store.hasPendingEdits()) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [store]);
  return { ...state, ...store, draftTimeline: state.history.current };
}
