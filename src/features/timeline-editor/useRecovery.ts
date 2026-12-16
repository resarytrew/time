import { useEffect, useRef } from 'react';
import type { useDraft } from './useDraft';
import type { DraftState } from '../../application/timeline/draft';

// Keep the original merge base, including any unresolved delete/edit conflicts.
export function useRecovery(
  draft: ReturnType<typeof useDraft>,
  uid: string | undefined,
  canEdit: boolean,
  show: (msg: string) => void,
) {
  const key = uid && draft.serverRevision !== null ? 'timeloom:draft:' + uid + ':' + draft.savedTimeline.id : '';
  const opened = useRef('');
  const warned = useRef(false);
  useEffect(() => {
    if (!key || !canEdit) {
      opened.current = '';
      return;
    }
    const session = key + ':' + draft.session;
    if (opened.current !== session) {
      opened.current = session;
      try {
        const raw = localStorage.getItem(key);
        if (raw && !draft.isDirty) {
          const saved = JSON.parse(raw) as Pick<DraftState, 'savedTimeline' | 'conflicts'> & {
            current: DraftState['savedTimeline'];
          };
          draft.recover(saved.savedTimeline, saved.current, saved.conflicts ?? []);
          if (draft.hasPendingEdits()) show('Восстановлен локальный черновик. Изменения сверены с облаком.');
        }
      } catch {
        show('Не удалось прочитать локальный черновик');
        return;
      }
    }
    try {
      const latest = draft.snapshot();
      if (latest.isDirty)
        localStorage.setItem(
          key,
          JSON.stringify({
            savedTimeline: latest.savedTimeline,
            current: latest.history.current,
            conflicts: latest.conflicts,
          }),
        );
      else localStorage.removeItem(key);
    } catch {
      if (!warned.current) show('Недостаточно места для черновика. Экспортируйте ленту перед выходом.');
      warned.current = true;
    }
  }, [key, canEdit, draft.session, draft.revision, draft.serverRevision, draft.isDirty, show]);
}
