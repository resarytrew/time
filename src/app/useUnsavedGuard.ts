import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { WorkspaceContext } from './workspaceTypes';
import type { SaveResult } from '../application/timeline/projects';

type PendingAction = { run: () => void | Promise<void>; cancel?: () => void; session: number; uid?: string };

export function useUnsavedGuard(
  draft: WorkspaceContext['draft'],
  uid: string | undefined,
  reportError: WorkspaceContext['reportError'],
) {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const pending = useRef<PendingAction | null>(null);
  async function executeAction(action: PendingAction['run']) {
    try {
      await action();
    } catch (err) {
      reportError(err, 'Не удалось выполнить действие.');
    }
  }
  const runWithUnsavedGuard = (action: () => void | Promise<void>, cancel?: () => void) => {
    if (pending.current) {
      cancel?.();
      return;
    }
    if (draft.hasPendingEdits()) {
      pending.current = { run: action, cancel, session: draft.snapshot().session, uid };
      setPendingAction(pending.current);
    } else {
      void executeAction(action);
    }
  };

  const cancelPending = useCallback(() => {
    const action = pending.current;
    pending.current = null;
    setPendingAction(null);
    action?.cancel?.();
  }, []);
  useLayoutEffect(() => {
    const action = pending.current;
    if (action && (action.session !== draft.session || action.uid !== uid)) cancelPending();
  }, [draft.session, uid, cancelPending]);

  function valid(action: PendingAction | null): action is PendingAction {
    return (
      !!action &&
      action === pending.current &&
      action.session === draft.snapshot().session &&
      action.uid === uid
    );
  }
  function resume() {
    if (!valid(pendingAction) || draft.hasPendingEdits()) return;
    pending.current = null;
    setPendingAction(null);
    void executeAction(pendingAction.run);
  }
  async function saveAndContinue(save: () => Promise<SaveResult>) {
    if (!valid(pendingAction)) return;
    if (!draft.hasPendingEdits() || (await save()).status === 'saved') resume();
  }
  function discardAndContinue() {
    if (!valid(pendingAction)) return;
    draft.setDraftTimeline(draft.snapshot().savedTimeline);
    resume();
  }
  return { runWithUnsavedGuard, pendingAction, cancelPending, saveAndContinue, discardAndContinue };
}
