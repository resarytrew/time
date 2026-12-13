import { useEffect, useState } from 'react';
import { createDemoTimeline } from '../data/demoTimeline';
import {
  fetchUserTimelines,
  loadLocalTimelines,
  saveLocalTimeline,
  saveTimelineToFirestore,
} from '../services/timelineService';
import type { TimelineData } from '../types/timeline';
import { dateToDecimalYear, validDate } from '../utils/dateUtils';
import { isLocalOnlyTimeline } from '../features/timeline-sharing/access';
import type { WorkspaceContext } from './workspaceTypes';
import { syncTimelineUrl, type useProjects } from './useProjects';

export function useProjectSave(
  {
    user,
    draft: {
      draftTimeline,
      savedTimeline,
      setSavedTimeline,
      setDraftTimeline,
      lastSyncedAtMs,
      setLastSyncedAtMs,
      isDirty,
      changeHistory,
    },
    ui: { openPanel, previewMode },
    access: { canEdit, isOwner },
    showToast,
  }: WorkspaceContext,
  { setUserTimelines, setSaveStatusText }: ReturnType<typeof useProjects>,
) {
  const [isSaving, setIsSaving] = useState(false);
  const handleSave = async (): Promise<TimelineData | null> => {
    if (isSaving || !canEdit) return null;
    if (!draftTimeline.title.trim() || draftTimeline.endYear <= draftTimeline.startYear) {
      showToast('Укажите название ленты и год окончания позже начала.');
      return null;
    }
    const invalid = draftTimeline.stories.find(
      (s) =>
        !s.title.trim() ||
        !validDate(s.startDate) ||
        (s.endDate && (!validDate(s.endDate) || dateToDecimalYear(s.endDate) < s.sortKey)),
    );
    if (invalid) {
      showToast('Проверьте название и порядок дат события «' + (invalid.title || 'Без названия') + '».');
      openPanel('stories', invalid);
      return null;
    }
    if (
      draftTimeline.periods.some(
        (p) =>
          !validDate(p.startDate) ||
          !validDate(p.endDate) ||
          dateToDecimalYear(p.endDate) < dateToDecimalYear(p.startDate),
      )
    ) {
      showToast('Проверьте даты периодов. Конец должен быть после начала.');
      openPanel('periods');
      return null;
    }
    setIsSaving(true);
    try {
      if (user) {
        let toSave = draftTimeline;
        const isGroupEditorOnly = !isOwner;

        // If user edited the demo/local timeline while signed in, save as their own cloud timeline.
        if (isLocalOnlyTimeline(draftTimeline)) {
          const newId = `tl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          toSave = {
            ...draftTimeline,
            id: newId,
            ownerId: user.uid,
            ownerName: user.displayName || user.email?.split('@')[0] || 'Автор',
            isDemo: false,
            stories: draftTimeline.stories.map((s) => ({
              ...s,
              timelineId: newId,
              authorId: user.uid,
            })),
          };
        }

        const result = await saveTimelineToFirestore(
          toSave,
          savedTimeline.stories,
          user,
          isGroupEditorOnly,
          isLocalOnlyTimeline(draftTimeline) ? null : lastSyncedAtMs,
        );
        const saved = result.timeline;
        setSavedTimeline(saved);
        setDraftTimeline(saved);
        setLastSyncedAtMs(result.updatedAtMs);
        setSaveStatusText(isGroupEditorOnly ? 'Сохранено (истории/категории/периоды)' : 'Сохранено в облаке');
        showToast(
          isGroupEditorOnly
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
        // Guest mode: persist cleanly to localStorage
        saveLocalTimeline(draftTimeline);
        setSavedTimeline(draftTimeline);
        setLastSyncedAtMs(null);
        setSaveStatusText('Сохранено локально');
        showToast('Изменения сохранены в этом браузере');
        syncTimelineUrl(draftTimeline.id);

        const locals = loadLocalTimelines();
        const hasDemo = locals.some((t) => t.id === 'demo_space_history');
        setUserTimelines(hasDemo ? locals : [createDemoTimeline(), ...locals]);
        return draftTimeline;
      }
    } catch (err) {
      console.error('Save failed:', err);
      const message =
        err instanceof Error && err.message ? err.message : 'Не удалось сохранить изменения. Проверьте права доступа.';
      showToast(message);
      return null;
    } finally {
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
