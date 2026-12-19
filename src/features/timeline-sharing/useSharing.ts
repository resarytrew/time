import { loadCloud, subscribeWhenReady } from '../../services/timelineService';
import { useEffect, useState } from 'react';
import type { WorkspaceContext } from '../../app/workspaceTypes';
import type { TimelineEditorMember } from '../../types/timeline';

import { invitationCode } from '../../domain/timeline/schemas';
import { memberSchema } from '../../infrastructure/validation/timelineSchema';
import { isLocalOnlyTimeline } from './access';
export function useSharing(
  {
    user,
    draft: { draftTimeline, snapshot, session },
    ui: { activeTab },
    showToast,
    reportError,
  }: Omit<WorkspaceContext, 'ui'> & { ui: { activeTab: string } },
  handleSave: () => Promise<import('../../application/timeline/projects').SaveResult>,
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
    return subscribeWhenReady(
      loadCloud(),
      ({ db, doc, collection, onSnapshot }) => {
        const parent = doc(db, 'timelines', draftTimeline.id);
        const config = onSnapshot(
          doc(parent, 'config/groupEdit'),
          (s) => setGroupCode(invitationCode.safeParse(s.data()?.code).data ?? ''),
          () => setGroupCode(''),
        );
        const roster = onSnapshot(
          collection(parent, 'editors'),
          (s) =>
            setEditors(
              s.docs.flatMap((d) => {
                const result = memberSchema.safeParse(d.data());
                return result.success ? [result.data] : [];
              }),
            ),
          () => setEditors([]),
        );
        return () => {
          config();
          roster();
        };
      },
      () => {
        setEditors([]);
        setGroupCode('');
        showToast('Не удалось загрузить список участников.');
      },
    );
  }, [
    showToast,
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
        if (saved.status !== 'saved') return;
        timelineId = saved.timeline.id;
      }
      const { saveGroupEditCode } = await loadCloud();
      await saveGroupEditCode(timelineId, code);
      if (snapshot().session !== session || snapshot().savedTimeline.id !== timelineId) return;
      showToast('Секретный код группового редактирования обновлён');
    } catch (err) {
      reportError(err, 'Не удалось сохранить код группового редактирования.');
    }
  }
  async function onRemoveEditor(uid: string) {
    try {
      const { removeTimelineEditor } = await loadCloud();
      await removeTimelineEditor(draftTimeline.id, uid);
      if (snapshot().session !== session) return;
      showToast('Участник удалён. Код и QR-приглашение обновлены.');
    } catch (err) {
      reportError(err, 'Не удалось удалить участника.');
    }
  }
  return { groupCode, editors, onSaveGroupCode, onRemoveEditor };
}
