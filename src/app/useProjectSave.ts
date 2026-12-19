import { useEffectEvent, useEffect, useState } from 'react';
import { saveLocalTimeline, saveTimelineToFirestore } from '../services/timelineService';
import { useProjectSubscription } from './useProjectSubscription';
import { useProjectShortcuts } from './useProjectShortcuts';
import { assignmentIssue, type Lesson } from '../features/timeline-sharing/lesson';
import {
  saveTimeline,
  type SaveResult,
  InvalidTimeline,
  RevisionConflict,
} from '../application/timeline/projects';

import { isLocalOnlyTimeline } from '../features/timeline-sharing/access';
import type { WorkspaceContext, ProjectListActions } from './workspaceTypes';
import { syncTimelineUrl } from './useProjectLink';

export function useProjectSave(
  context: WorkspaceContext,
  { refreshProjects, setSaveStatusText, updateSummary }: ProjectListActions,
  lesson?: Lesson,
) {
  const {
    user,
    draft: {
      savedTimeline,
      snapshot,
      acceptSave,
      hasPendingEdits,
      setDraftTimeline,
      isDirty,
      conflicts,
      session,
      serverRevision,
      revision,
    },
    ui: { openPanel },
    access: { canEdit, isOwner },
    showToast,
  } = context;
  const [saveError, setError] = useState('');
  const { beginSave, isSaving, online, connectionError, reconnect, cloud } = useProjectSubscription(context);
  const error = connectionError || saveError;
  const handleSave = async (automatic = false): Promise<SaveResult> => {
    if (isSaving) return { status: 'busy' };
    const sent = snapshot();
    if (sent.session !== session) return { status: 'stale' };
    if (!canEdit || (user && !user.emailVerified)) {
      if (!automatic)
        showToast(
          user && !user.emailVerified
            ? 'Подтвердите адрес электронной почты, прежде чем сохранять ленты.'
            : 'Нет прав на сохранение изменений.',
        );
      return { status: 'forbidden' };
    }
    const issue =
      lesson && user && assignmentIssue(lesson, user.uid, sent.savedTimeline, sent.history.current);
    if (sent.conflicts.length || issue) {
      if (issue) setError(issue);
      if (!automatic) showToast(issue || 'Сначала выберите версию спорной правки');
      return { status: issue ? 'forbidden' : 'conflict' };
    }
    setError('');
    const request = beginSave();
    if (!request) return { status: 'busy' };
    try {
      const result = await saveTimeline(
        { saveLocalTimeline, saveTimelineToFirestore },
        sent.history.current,
        sent.savedTimeline,
        user,
        sent.serverRevision,
      );
      const saved = result.timeline;
      if (!request.current() || !acceptSave(sent, saved, result.revision)) return { status: 'stale' };
      request.acknowledge('minimumRevision' in result ? (result.minimumRevision ?? 0) : 0);
      setSaveStatusText(user ? 'Сохранено в облаке' : 'Сохранено локально');
      if (automatic) updateSummary(saved);
      else {
        showToast(
          hasPendingEdits()
            ? 'Версия сохранена. Есть более новые несохранённые изменения.'
            : !user
              ? 'Изменения сохранены в этом браузере'
              : isOwner
                ? 'Изменения сохранены в облаке Firebase'
                : 'Изменения сохранены. Настройки ленты может менять только владелец.',
        );
        syncTimelineUrl(saved.id);
        void refreshProjects();
      }
      return { status: 'saved', timeline: saved };
    } catch (err) {
      if (!request.current() || snapshot().session !== session) return { status: 'stale' };
      if (err instanceof RevisionConflict) {
        if (!automatic) showToast(err.message);
        return { status: 'conflict' };
      }
      if (
        err instanceof Error &&
        'code' in err &&
        ['unavailable', 'aborted', 'deadline-exceeded'].includes(String(err.code))
      ) {
        if (!automatic) showToast('Связь прервана. Изменения остались в черновике.');
        return { status: 'offline' };
      }
      if (err instanceof InvalidTimeline) {
        if (snapshot().revision === sent.revision) setError(err.message);
        if (!automatic) {
          if (err.issue.tab) openPanel(err.issue.tab, err.issue.story);
          showToast(err.message);
        }
        return { status: 'invalid' };
      }
      const message =
        !user && err instanceof Error
          ? err.message
          : 'Не удалось сохранить изменения. Проверьте права доступа и подключение.';
      setError(message);
      if (!automatic) showToast(message);
      return { status: 'failed' };
    } finally {
      request.finish();
    }
  };

  const autoSave = useEffectEvent(() => {
    void handleSave(true);
  });
  useEffect(() => {
    setError('');
  }, [session, revision, serverRevision, lesson]);
  useEffect(() => {
    if (!cloud || !canEdit || !online || !isDirty || conflicts.length || isSaving || error) return;
    const timer = setTimeout(autoSave, 850 + Math.random() * 350);
    return () => clearTimeout(timer);
  }, [cloud, session, canEdit, online, isDirty, conflicts.length, isSaving, revision, error]);
  const handleUndo = () => {
    if (isSaving) return;
    setDraftTimeline(() => snapshot().savedTimeline);
    setSaveStatusText(isLocalOnlyTimeline(savedTimeline) ? 'Сохранено локально' : 'Сохранено');
    showToast('Несохранённые изменения отменены');
  };
  useProjectShortcuts(context, isSaving, handleSave);
  return {
    isSaving,
    handleSave,
    handleUndo,
    online,
    error,
    reconnect: () => {
      setError('');
      reconnect();
    },
  };
}
