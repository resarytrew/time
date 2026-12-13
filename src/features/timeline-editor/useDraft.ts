import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { TimelineData } from '../../types/timeline';
import { editHistory } from '../../utils/editHistory';

export function useDraft(initialDemo: TimelineData) {
  const [savedTimeline, setSavedTimeline] = useState<TimelineData>(initialDemo);
  const [history, dispatchDraft] = useReducer(editHistory<TimelineData>, {
    past: [],
    current: initialDemo,
    future: [],
  });
  const draftTimeline = history.current;
  const setDraftTimeline = useCallback((value: TimelineData | ((prev: TimelineData) => TimelineData)) => {
    dispatchDraft(typeof value === 'function' ? { type: 'edit', update: value } : { type: 'reset', value });
  }, []);
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null);
  const isDirty = useMemo(
    () => JSON.stringify(draftTimeline) !== JSON.stringify(savedTimeline),
    [draftTimeline, savedTimeline],
  );
  // Warn browser tab close when unsaved changes exist
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);
  const changeHistory = useCallback((type: 'undo' | 'redo') => dispatchDraft({ type }), []);
  return {
    history,
    draftTimeline,
    setDraftTimeline,
    savedTimeline,
    setSavedTimeline,
    isDirty,
    changeHistory,
    lastSyncedAtMs,
    setLastSyncedAtMs,
  };
}
