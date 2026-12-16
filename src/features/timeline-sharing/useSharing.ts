import { doc, collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { useEffect, useState } from 'react';
import { type User } from 'firebase/auth';
import { removeTimelineEditor, saveGroupEditCode } from '../../services/timelineService';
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
  // Keep the owner roster and the current invitation in sync during a lesson.
  useEffect(() => {
    if (
      !user ||
      (!draftTimeline.groupEditEnabled && activeTab !== 'share') ||
      draftTimeline.isDemo ||
      draftTimeline.ownerId !== user.uid
    ) {
      return;
    }
    const parent = doc(db, 'timelines', draftTimeline.id);
    const config = onSnapshot(
      doc(parent, 'config/groupEdit'),
      (s) => setGroupCode(s.data()?.code || ''),
      () => setGroupCode(''),
    );
    const roster = onSnapshot(
      collection(parent, 'editors'),
      (s) => setEditors(s.docs.map((d) => d.data() as TimelineEditorMember)),
      () => setEditors([]),
    );
    return () => {
      config();
      roster();
    };
  }, [
    user,
    activeTab,
    draftTimeline.groupEditEnabled,
    draftTimeline.id,
    draftTimeline.isDemo,
    draftTimeline.ownerId,
  ]);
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
      setGroupCode(await removeTimelineEditor(draftTimeline.id, uid));
      setEditors((prev) => prev.filter((e) => e.uid !== uid));
      showToast('Участник удалён. Код и QR-приглашение обновлены.');
    } catch (err) {
      reportError(err, 'Не удалось удалить участника.');
    }
  }
  return { groupCode, editors, onSaveGroupCode, onRemoveEditor };
}
