import { useCallback, useState } from 'react';
import { useAuth } from '../features/auth/useAuth';
import { useDraft } from '../features/timeline-editor/useDraft';
import { useTimelineEdits } from '../features/timeline-editor/useTimelineEdits';
import { useSharing } from '../features/timeline-sharing/useSharing';
import { useAccess } from '../features/timeline-sharing/access';
import { useWorkspaceUI } from './useWorkspaceUI';
import { useProjects, useInitialProject } from './useProjects';
import { useProjectSave } from './useProjectSave';

export function useWorkspace() {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void | Promise<void>) | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const reportError = useCallback(
    (err: unknown, fallback: string) => {
      console.error(fallback, err);
      const message = err instanceof Error && err.message ? err.message : fallback;
      showToast(message);
    },
    [showToast],
  );

  const executeAction = useCallback(
    (action: () => void | Promise<void>) => {
      void Promise.resolve()
        .then(action)
        .catch((err) => reportError(err, 'Не удалось выполнить действие.'));
    },
    [reportError],
  );
  const {
    user,
    authReady,
    authVersion,
    authDialogOpen,
    handleSignIn,
    closeAuthDialog,
    handleGoogleSignIn,
    handleEmailSignIn,
    handleEmailRegister,
    handlePasswordReset,
    handleResendVerification,
    handleCheckVerification,
    handleLinkPassword,
    handleSignOut,
  } = useAuth(showToast);
  const { initialDemo, requestedTimelineId, isEmbedMode } = useInitialProject();
  const draft = useDraft(initialDemo);
  const { isDirty, savedTimeline, setDraftTimeline } = draft;
  const access = useAccess(draft.draftTimeline, user, isEmbedMode);
  const ui = useWorkspaceUI(draft.draftTimeline, access.canEdit, !!pendingAction);
  const context = { user, draft, ui, access, showToast, reportError };
  const runWithUnsavedGuard = (action: () => void | Promise<void>) => {
    if (isDirty) {
      setPendingAction(() => action);
    } else {
      executeAction(action);
    }
  };

  const projects = useProjects(context, authReady, requestedTimelineId, runWithUnsavedGuard, authVersion);
  const { handleSave, handleUndo, isSaving } = useProjectSave(context, projects);
  const sharing = useSharing(context, handleSave);
  const edits = useTimelineEdits(context);
  function cancelPending() {
    setPendingAction(null);
  }
  function resume() {
    if (!pendingAction) return;
    cancelPending();
    executeAction(pendingAction);
  }
  async function saveAndContinue() {
    if ((await handleSave()) && !draft.hasPendingEdits()) resume();
  }
  function discardAndContinue() {
    setDraftTimeline(savedTimeline);
    resume();
  }
  return {
    user,
    authDialogOpen,
    handleSignIn,
    closeAuthDialog,
    handleGoogleSignIn,
    handleEmailSignIn,
    handleEmailRegister,
    handlePasswordReset,
    handleResendVerification,
    handleCheckVerification,
    handleLinkPassword,
    handleSignOut,
    isEmbedMode,
    toastMessage,
    pendingAction,
    runWithUnsavedGuard,
    saveAndContinue,
    discardAndContinue,
    cancelPending,
    draft,
    ui,
    access,
    projects,
    sharing,
    edits,
    handleSave,
    handleUndo,
    isSaving,
  };
}
