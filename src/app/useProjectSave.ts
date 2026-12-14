import { useEffect, useState, useRef } from 'react';
import { createDemoTimeline } from '../data/demoTimeline';
import {
  fetchUserTimelines,
  loadLocalTimelines,
  saveLocalTimeline,
  saveTimelineToFirestore,
} from '../services/timelineService';
import type { TimelineData } from '../types/timeline';
import { saveTimeline, InvalidTimeline } from '../application/timeline/projects';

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
    },
    ui: { openPanel, previewMode },
    access: { canEdit, isOwner },
    showToast,
  }: WorkspaceContext,
  { setUserTimelines, setSaveStatusText }: ProjectListActions,
) {
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const handleSave = async (): Promise<TimelineData | null> => {
    if (isSaving || !canEdit) return null;
    if (user && !user.emailVerified) {
      showToast('Подтвердите адрес электронной почты, прежде чем сохранять ленты.');
      return null;
    }
    const sent = snapshot();
    if (saving.current) return null;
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
      if (user) {
        const isGroupEditorOnly = !isOwner;
        setSaveStatusText(isGroupEditorOnly ? 'Сохранено (истории/категории/периоды)' : 'Сохранено в облаке');
        showToast(
          hasPendingEdits()
            ? 'Версия сохранена. Есть более новые несохранённые изменения.'
            : isGroupEditorOnly
              ? 'Сохранены истории, категории и периоды. Настройки шкалы может менять только владелец.'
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
      if (err instanceof InvalidTimeline) {
        if (err.issue.tab) openPanel(err.issue.tab, err.issue.story);
        showToast(err.message);
        return null;
      }
      console.error('Save failed:', err);
      const message =
        err instanceof Error && err.message ? err.message : 'Не удалось сохранить изменения. Проверьте права доступа.';
      showToast(message);
      return null;
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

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
  return { isSaving, handleSave, handleUndo };
}
