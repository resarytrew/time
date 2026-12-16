import { useEffectEvent, useEffect, useState, useRef } from 'react';
import { createDemoTimeline } from '../data/demoTimeline';
import {
  fetchUserTimelines,
  loadLocalTimelines,
  saveLocalTimeline,
  saveTimelineToFirestore,
} from '../services/timelineService';
import type { TimelineData } from '../types/timeline';
import { db } from '../firebase';
import { watchTimeline } from '../infrastructure/firebase/liveTimeline';
import { assignmentIssue, type Lesson } from '../features/timeline-sharing/lesson';
import {
  saveTimeline,
  InvalidTimeline,
  RevisionConflict,
  type TimelineSnapshot,
} from '../application/timeline/projects';

import { isLocalOnlyTimeline } from '../features/timeline-sharing/access';
import type { WorkspaceContext, ProjectListActions } from './workspaceTypes';
import { syncTimelineUrl } from './useProjects';

export function useProjectSave(
  {
    user,
    draft: {
      draftTimeline,
      savedTimeline,
      snapshot,
      acceptSave,
      hasPendingEdits,
      setDraftTimeline,
      isDirty,
      changeHistory,
      receive,
      conflicts,
      session,
      serverRevision,
      revision,
    },
    ui: { openPanel, previewMode },
    access: { canEdit, isOwner },
    showToast,
  }: WorkspaceContext,
  { setUserTimelines, setSaveStatusText }: ProjectListActions,
  lesson?: Lesson,
) {
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const queue = useRef<TimelineSnapshot | null>(null);
  const fence = useRef(0);
  const id = savedTimeline.id;
  const cloud = serverRevision !== null;
  const flush = () => {
    const remote = queue.current;
    if (!remote || saving.current || remote.revision < fence.current) return;
    queue.current = null;
    receive(remote.timeline, remote.revision);
  };
  useEffect(() => {
    queue.current = null;
    fence.current = 0;
    setError('');
    setOnline(false);
    if (!cloud) return;
    return watchTimeline(
      db,
      id,
      (remote) => {
        queue.current = remote;
        flush();
      },
      () => {
        setOnline(false);
        setError('Синхронизация прервана. Проверьте доступ к ленте.');
      },
      setOnline,
    );
  }, [id, session, cloud, user?.uid, retry]);
  const handleSave = async (automatic = false): Promise<TimelineData | null> => {
    if (isSaving || !canEdit) return null;
    if (user && !user.emailVerified) {
      showToast('Подтвердите адрес электронной почты, прежде чем сохранять ленты.');
      return null;
    }
    const sent = snapshot();
    if (saving.current || sent.session !== session) return null;
    const issue = lesson && user && assignmentIssue(lesson, user.uid, sent.savedTimeline, sent.history.current);
    if (sent.conflicts.length || issue) {
      if (issue) setError(issue);
      showToast(issue || 'Сначала выберите версию спорной правки');
      return null;
    }
    setError('');
    saving.current = true;
    setIsSaving(true);
    try {
      const result = await saveTimeline(
        { saveLocalTimeline, saveTimelineToFirestore },
        sent.history.current,
        sent.savedTimeline,
        user,
        sent.serverRevision,
      );
      const saved = result.timeline;
      if (!acceptSave(sent, saved, result.revision)) return null;
      fence.current = 'minimumRevision' in result ? (result.minimumRevision ?? 0) : 0;
      if (automatic) {
        setSaveStatusText('Сохранено в облаке');
        return saved;
      }
      if (user) {
        const isGroupEditorOnly = !isOwner;
        setSaveStatusText('Сохранено в облаке');
        showToast(
          hasPendingEdits()
            ? 'Версия сохранена. Есть более новые несохранённые изменения.'
            : isGroupEditorOnly
              ? 'Сохранены события, процессы, категории и периоды. Настройки шкалы может менять только владелец.'
              : 'Изменения сохранены в облаке Firebase',
        );
        syncTimelineUrl(saved.id);

        try {
          const cloudList = await fetchUserTimelines(user.uid);
          setUserTimelines([createDemoTimeline(), ...cloudList]);
        } catch (err) {
          console.error('Failed to refresh timelines list:', err);
        }
        return saved;
      } else {
        setSaveStatusText('Сохранено локально');
        showToast('Изменения сохранены в этом браузере');
        syncTimelineUrl(draftTimeline.id);

        const locals = loadLocalTimelines();
        const hasDemo = locals.some((t) => t.id === 'demo_space_history');
        setUserTimelines(hasDemo ? locals : [createDemoTimeline(), ...locals]);
        return draftTimeline;
      }
    } catch (err) {
      if (snapshot().session !== session) return null;
      if (err instanceof RevisionConflict) return null;
      if (
        automatic &&
        err instanceof Error &&
        'code' in err &&
        ['unavailable', 'aborted', 'deadline-exceeded'].includes(String(err.code))
      )
        return null;
      if (err instanceof InvalidTimeline) {
        setError(err.message);
        if (automatic) return null;
        if (err.issue.tab) openPanel(err.issue.tab, err.issue.story);
        showToast(err.message);
        return null;
      }
      console.error('Save failed:', err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Не удалось сохранить изменения. Проверьте права доступа.';
      setError(message);
      if (!automatic) showToast(message);
      return null;
    } finally {
      saving.current = false;
      flush();
      setIsSaving(false);
    }
  };

  const autoSave = useEffectEvent(() => {
    void handleSave(true);
  });
  useEffect(() => {
    setError('');
  }, [revision, serverRevision, lesson]);
  useEffect(() => {
    if (!cloud || !canEdit || !online || !isDirty || conflicts.length || isSaving || error) return;
    const timer = setTimeout(autoSave, 850 + Math.random() * 350);
    return () => clearTimeout(timer);
  }, [cloud, session, canEdit, online, isDirty, conflicts.length, isSaving, revision, error]);
  const handleUndo = () => {
    setDraftTimeline(() => savedTimeline);
    setSaveStatusText(isLocalOnlyTimeline(savedTimeline) ? 'Сохранено локально' : 'Сохранено');
    showToast('Несохранённые изменения отменены');
  };
  useEffect(() => {
    if (!canEdit || isSaving || previewMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"]',
        )
      )
        return;
      const key = event.code.slice(3).toLowerCase();
      const type = key === 'y' || (key === 'z' && event.shiftKey) ? 'redo' : key === 'z' ? 'undo' : null;
      if (!type) return;
      event.preventDefault();
      changeHistory(type);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canEdit, isSaving, changeHistory, previewMode]);

  useEffect(() => {
    if (!canEdit || previewMode) return;
    const onSaveKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.code !== 'KeyS'
      )
        return;
      event.preventDefault();
      if (!event.repeat && isDirty && !isSaving) void handleSave();
    };
    window.addEventListener('keydown', onSaveKey);
    return () => window.removeEventListener('keydown', onSaveKey);
  });
  return { isSaving, handleSave, handleUndo, online, error, reconnect: () => setRetry((n) => n + 1) };
}
