import { useProjectLink, syncTimelineUrl } from './useProjectLink';
import { validateTimeline } from '../domain/timeline/timelineValidation';
import { navigationRequests } from '../application/timeline/navigation';
import { useProjectList } from './useProjectList';
import { useEffectEvent, useRef, useLayoutEffect, useMemo, useState } from 'react';
import { createTimeline, openProject } from '../application/timeline/projects';
import { createDemoTimeline } from '../data/demoTimeline';
import {
  deleteLocalTimeline,
  loadCloud,
  loadLocalTimelines,
  saveLocalTimeline,
  saveTimelineToFirestore,
} from '../services/timelineService';
import type { TimelineData } from '../types/timeline';
import { isLocalOnlyTimeline } from '../features/timeline-sharing/access';
import { computeInitialCenterYear } from '../features/timeline-explorer/timelineGeometry';
import type { WorkspaceContext } from './workspaceTypes';

export function useProjects(
  {
    user,
    draft: { activateDraft, snapshot, receive },
    ui: { setCenterYear, setSelectedStoryId, setModalStoryId, setActiveTab },
    reportError,
    showToast,
  }: WorkspaceContext,
  authReady: boolean,
  requestedTimelineId: string | null,
  runWithUnsavedGuard: (action: () => Promise<void>, cancel?: () => void) => void,
  authVersion: number,
) {
  const list = useProjectList({ user, showToast }, authReady, authVersion);
  const requests = useMemo(() => navigationRequests(snapshot), [snapshot]);
  useLayoutEffect(() => () => requests.invalidate(), [requests, user?.uid]);
  const [saveStatusText, setSaveStatusText] = useState('Сохранено');

  function activate(timeline: TimelineData, revision: number | null, status?: string) {
    activateDraft(timeline, revision);
    setCenterYear(computeInitialCenterYear(timeline));
    setSelectedStoryId(null);
    setModalStoryId(null);
    if (status) setSaveStatusText(status);
    syncTimelineUrl(timeline.id);
  }

  const restoreLocal = useEffectEvent(() => {
    if (!isLocalOnlyTimeline(snapshot().savedTimeline)) {
      const demo = loadLocalTimelines().find((t) => t.id === 'demo_space_history') ?? createDemoTimeline();
      activate(demo, null, 'Сохранено локально');
    }
  });
  const previousUser = useRef(user?.uid);
  useLayoutEffect(() => {
    const previous = previousUser.current;
    previousUser.current = user?.uid;
    if (authReady && previous && previous !== user?.uid) restoreLocal();
  }, [authReady, user?.uid]);

  async function openCloud(id: string, code?: string) {
    const request = requests.begin();
    try {
      const cloud = await loadCloud();
      if (!request.current()) return 'Переход отменён.';
      if (code) {
        if (!user?.emailVerified) return 'Подтвердите адрес электронной почты.';
        await cloud.joinTimelineAsEditor(id, code, user);
        if (!request.current()) return 'Переход отменён.';
      }
      const full = await openProject(cloud.fetchTimelineWithStories, id);
      if (!request.current()) return 'Переход отменён.';
      if (!full) return 'Лента не найдена или недоступна.';
      if (snapshot().savedTimeline.id === id && snapshot().serverRevision !== null) {
        receive(full.timeline, full.revision);
      } else {
        if (!request.canReplace()) return 'Лента изменилась во время загрузки. Переход отменён.';
        activate(full.timeline, full.revision, 'Сохранено в облаке');
      }
      if (code) showToast('Вы присоединились к групповому редактированию!');
      return null;
    } catch {
      if (!request.current()) return 'Переход отменён.';
      return code
        ? 'Не удалось присоединиться. Проверьте ID, код и доступ.'
        : 'Не удалось открыть ленту. Проверьте доступ и подключение.';
    }
  }
  const link = useProjectLink(authReady, requestedTimelineId, snapshot, openCloud, showToast);

  function handleSelectTimeline(tl: TimelineData) {
    runWithUnsavedGuard(async () => {
      if (isLocalOnlyTimeline(tl)) {
        requests.invalidate();
        const latest = loadLocalTimelines().find((t) => t.id === tl.id);
        if (!latest && !tl.isDemo) {
          showToast('Лента недоступна. Список будет обновлён.');
          void list.refreshProjects();
          return;
        }
        activate(latest ?? createDemoTimeline(), null, 'Сохранено локально');
        return;
      }
      const message = await openCloud(tl.id);
      if (message) showToast(message);
    });
  }

  function handleCreateTimeline(title: string, startYear: number, endYear: number) {
    if (user && !user.emailVerified) {
      showToast('Подтвердите адрес электронной почты, прежде чем создавать облачные ленты.');
      return;
    }
    runWithUnsavedGuard(async () => {
      const request = requests.begin();
      const created = createTimeline(user, title, startYear, endYear);
      const issue = validateTimeline(created);
      if (issue) {
        showToast(issue.message);
        return;
      }
      if (!user) saveLocalTimeline(created);
      const result = user
        ? await saveTimelineToFirestore({ timeline: created, actor: user, revision: null })
        : { timeline: created, revision: null };
      if (request.canReplace()) {
        activate(result.timeline, result.revision, user ? 'Сохранено в облаке' : 'Сохранено локально');
        setActiveTab('stories');
      }
      if (request.current() || snapshot().savedTimeline.id === result.timeline.id) {
        showToast('Создана шкала «' + title + '»');
        void list.refreshProjects();
      }
    });
  }

  async function handleDeleteTimeline(id: string) {
    const target = list.userTimelines.find((t) => t.id === id);
    if (!target || target.isDemo) return;
    const remove = async () => {
      const initial = snapshot();
      try {
        const leaveDeleted = () => {
          if (
            initial.savedTimeline.id === id &&
            snapshot().session === initial.session &&
            !snapshot().isDirty
          ) {
            requests.invalidate();
            activate(
              loadLocalTimelines().find((t) => t.id === 'demo_space_history') ?? createDemoTimeline(),
              null,
              'Сохранено',
            );
          }
        };
        if (isLocalOnlyTimeline(target)) {
          deleteLocalTimeline(id);
          leaveDeleted();
        } else if (user && user.uid === target.ownerId) {
          // Leave the editor before the first await. A marked project cannot accept new edits.
          leaveDeleted();
          const { deleteTimelineFromFirestore } = await loadCloud();
          await deleteTimelineFromFirestore(id);
        } else return;
        showToast('Временная шкала удалена');
      } catch (err) {
        reportError(err, 'Удаление прервано. Его можно продолжить в списке лент.');
      } finally {
        void list.refreshProjects();
      }
    };
    if (snapshot().savedTimeline.id === id) runWithUnsavedGuard(remove);
    else await remove();
  }

  async function handleRefreshFromCloud() {
    const t = snapshot().savedTimeline;
    if (!user || isLocalOnlyTimeline(t)) return;
    const message = await openCloud(t.id);
    showToast(message ?? 'Данные шкалы обновлены из облака.');
  }

  function handleJoinGroupTimeline(id: string, code: string): Promise<string | null> {
    return new Promise((resolve) => {
      runWithUnsavedGuard(
        async () => resolve(await openCloud(id, code)),
        () => resolve('Переход отменён.'),
      );
    });
  }
  return {
    ...link,
    ...list,
    saveStatusText,
    setSaveStatusText,
    handleSelectTimeline,
    handleCreateTimeline,
    handleDeleteTimeline,
    handleRefreshFromCloud,
    handleJoinGroupTimeline,
  };
}
