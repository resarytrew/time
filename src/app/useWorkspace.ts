import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLesson } from '../features/timeline-sharing/useLesson';
import { assignmentIssue } from '../features/timeline-sharing/lesson';
import { useRecovery } from '../features/timeline-editor/useRecovery';
import { useAuth } from '../features/auth/useAuth';
import { useDraft } from '../features/timeline-editor/useDraft';
import { useTimelineEdits } from '../features/timeline-editor/useTimelineEdits';
import { useSharing } from '../features/timeline-sharing/useSharing';
import { useAccess } from '../features/timeline-sharing/access';
import { useWorkspaceUI } from './useWorkspaceUI';
import { useInitialProject } from './useProjectLink';
import { useUnsavedGuard } from './useUnsavedGuard';
import { useProjects } from './useProjects';
import { useProjectSave } from './useProjectSave';

export function useWorkspace() {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const reportError = useCallback(
    (err: unknown, fallback: string) => {
      const message =
        err instanceof Error && err.message && !('code' in err) && !('issues' in err)
          ? err.message
          : fallback;
      showToast(message);
    },
    [showToast],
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
  const { savedTimeline, setDraftTimeline } = draft;
  const role = useAccess(draft.draftTimeline, user, isEmbedMode);
  const shared = !!user && role.canEdit && draft.serverRevision !== null && !!savedTimeline.groupEditEnabled;
  const room = useLesson(savedTimeline.id, user, shared, role.isOwner);
  const access = { ...role, canEdit: role.canEdit && !room.locked };
  useRecovery(draft, user?.uid, role.canEdit, showToast);
  const { pendingAction, runWithUnsavedGuard, cancelPending, discardAndContinue, saveAndContinue } =
    useUnsavedGuard(draft, user?.uid, reportError);
  const ui = useWorkspaceUI(draft.draftTimeline, access.canEdit, !!pendingAction);
  const signal = useRef('');
  const followTeacher = useEffectEvent(() => {
    if (room.student && room.lesson.active && room.lesson.signal && room.lesson.signal !== signal.current) {
      ui.setModalStoryId(null);
      ui.setModalProcessId(null);
      signal.current = room.lesson.signal;
      ui.setCenterYear(room.lesson.focus);
      ui.setViewZoom(room.lesson.zoom);
      ui.setViewerMode('2d');
      showToast('Учитель показал фрагмент ленты');
    }
  });
  useEffect(() => {
    followTeacher();
  }, [room.student, room.lesson]);
  const context = { user, draft, ui, access, showToast, reportError };
  const projects = useProjects(context, authReady, requestedTimelineId, runWithUnsavedGuard, authVersion);
  const sync = useProjectSave(context, projects, room.student ? room.lesson : undefined);
  const { handleSave, handleUndo, isSaving } = sync;
  const sharing = useSharing(context, handleSave);
  const edits = useTimelineEdits({
    ...context,
    draft: {
      ...draft,
      setDraftTimeline(update) {
        if (!room.student || !user) return setDraftTimeline(update);
        const before = draft.snapshot().history.current;
        const next = update(before);
        const issue = assignmentIssue(room.lesson, user.uid, before, next);
        if (issue) {
          showToast(issue);
          return false;
        } else setDraftTimeline(() => next);
      },
    },
    propose: room.student && room.lesson.active && room.lesson.review ? room.propose : undefined,
  });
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
    showToast,
    pendingAction,
    runWithUnsavedGuard,
    saveAndContinue: () => saveAndContinue(handleSave),
    discardAndContinue: () => {
      if (!isSaving) discardAndContinue();
    },
    cancelPending,
    draft,
    ui,
    access,
    projects,
    shared,
    room,
    sync,
    sharing,
    edits,
    handleSave,
    handleUndo,
    isSaving,
  };
}
