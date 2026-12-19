import { useLayoutEffect, useRef } from 'react';
import type { EditContext } from '../timeline-editor/useTimelineEdits';
import type { TimelineData } from '../../types/timeline';
import { computeInitialCenterYear } from '../timeline-explorer/timelineGeometry';
import { sanitizeImportedTimeline } from './importTimeline';

export function useTimelineImport({
  user,
  access: { canEditTimelineMeta },
  draft: { snapshot, session, draftTimeline, setDraftTimeline },
  ui: { setViewZoom, setCenterYear, setSelectedStoryId, setModalStoryId },
  showToast,
}: EditContext) {
  // A file read can finish after sign-out, access revocation or a project switch.
  const owner = useRef<string | null>(null);
  const identity = user?.uid ?? 'guest';
  useLayoutEffect(() => {
    owner.current = canEditTimelineMeta ? identity : null;
    return () => {
      owner.current = null;
    };
  }, [identity, canEditTimelineMeta]);
  return (imported: unknown) => {
    if (!canEditTimelineMeta || owner.current !== identity) {
      showToast('Импортировать JSON может только владелец шкалы.');
      return;
    }
    const current = snapshot();
    if (
      current.session !== session ||
      current.history.current !== draftTimeline ||
      current.conflicts.length
    ) {
      showToast('Лента изменилась или есть конфликт. Проверьте правки и повторите импорт.');
      return;
    }
    const sanitized = sanitizeImportedTimeline(
      imported,
      draftTimeline,
      user?.uid || draftTimeline.ownerId || 'guest',
      true,
    );
    if (!sanitized) {
      showToast('Файл не соответствует формату Ленты JSON.');
      return;
    }
    const labels = { private: 'приватная', public: 'публичная', unlisted: 'по ссылке' };
    function describe(t: TimelineData) {
      return (
        labels[t.privacy] + ', групповое редактирование ' + (t.groupEditEnabled ? 'включено' : 'выключено')
      );
    }
    if (
      (draftTimeline.privacy !== sanitized.privacy ||
        draftTimeline.groupEditEnabled !== sanitized.groupEditEnabled) &&
      !window.confirm(
        'Заменить настройки доступа?\nСейчас — ' +
          describe(draftTimeline) +
          '.\nВ файле — ' +
          describe(sanitized) +
          '.\nНажмите «Отмена», чтобы импортировать содержимое с прежним доступом.',
      )
    ) {
      sanitized.privacy = draftTimeline.privacy;
      sanitized.groupEditEnabled = draftTimeline.groupEditEnabled;
    }
    setViewZoom(null);
    setDraftTimeline(() => sanitized);
    setCenterYear(computeInitialCenterYear(sanitized));
    setSelectedStoryId(null);
    setModalStoryId(null);
    showToast('Лента импортирована. Для отмены нажмите Ctrl + Z.');
  };
}
