import { useEffect, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  fetchGroupEditCode,
  fetchTimelineEditors,
  removeTimelineEditor,
  saveGroupEditCode,
} from '../../services/timelineService';
import type { TimelineData, TimelineEditorMember } from '../../types/timeline';

import { isLocalOnlyTimeline } from './access';
export function useSharing(
  {
    user,
    draft: { draftTimeline },
    ui: { activeTab },
    showToast,
    reportError,
  }: {
    user: User | null;
    draft: { draftTimeline: TimelineData };
    ui: { activeTab: string };
    showToast: (message: string) => void;
    reportError: (error: unknown, fallback: string) => void;
  },
  handleSave: () => Promise<TimelineData | null>,
) {
  const [groupCode, setGroupCode] = useState('');
  const [editors, setEditors] = useState<TimelineEditorMember[]>([]);
  useEffect(() => {
    setGroupCode('');
    setEditors([]);
  }, [draftTimeline.id, user]);
  // Load group edit metadata when owner views Share tab on a cloud timeline
  useEffect(() => {
    if (!user || activeTab !== 'share' || draftTimeline.isDemo || draftTimeline.ownerId !== user.uid) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [code, list] = await Promise.all([
          fetchGroupEditCode(draftTimeline.id),
          fetchTimelineEditors(draftTimeline.id),
        ]);
        if (!cancelled) {
          setGroupCode(code);
          setEditors(list);
        }
      } catch {
        // Ignore if not saved to cloud yet or no access.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, activeTab, draftTimeline.id, draftTimeline.isDemo, draftTimeline.ownerId]);
  async function onSaveGroupCode(code: string) {
    if (!user) return;
    try {
      let timelineId = draftTimeline.id;
      if (isLocalOnlyTimeline(draftTimeline)) {
        const saved = await handleSave();
        if (!saved) return;
        timelineId = saved.id;
      }
      await saveGroupEditCode(timelineId, code);
      setGroupCode(code);
      showToast('Секретный код группового редактирования обновлён');
    } catch (err) {
      reportError(err, 'Не удалось сохранить код группового редактирования.');
    }
  }
  async function onRemoveEditor(uid: string) {
    try {
      await removeTimelineEditor(draftTimeline.id, uid);
      setEditors((prev) => prev.filter((e) => e.uid !== uid));
      showToast('Участник удалён из группового редактирования');
    } catch (err) {
      reportError(err, 'Не удалось удалить участника.');
    }
  }
  return { groupCode, editors, onSaveGroupCode, onRemoveEditor };
}
