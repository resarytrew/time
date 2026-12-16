import { useEffectEvent, useEffect, useMemo, useState } from 'react';
import { createTimeline, openProject } from '../application/timeline/projects';
import { createDemoTimeline } from '../data/demoTimeline';
import {
  deleteLocalTimeline,
  deleteTimelineFromFirestore,
  fetchTimelineWithStories,
  fetchUserTimelines,
  joinTimelineAsEditor,
  loadLocalTimelines,
  saveLocalTimeline,
  saveTimelineToFirestore,
  syncUserProfile,
} from '../services/timelineService';
import type { TimelineData } from '../types/timeline';
import { isLocalOnlyTimeline } from '../features/timeline-sharing/access';
import { computeInitialCenterYear } from '../features/timeline-explorer/timelineGeometry';
import type { WorkspaceContext } from './workspaceTypes';

export function syncTimelineUrl(timelineId: string | null) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (timelineId && timelineId !== 'demo_space_history') {
    url.searchParams.set('timeline', timelineId);
  } else {
    url.searchParams.delete('timeline');
  }
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.replaceState({}, '', next);
  }
}
export function useInitialProject() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const isEmbedMode = params.get('embed') === '1';
  const requestedTimelineId = params.get('timeline');

  const initialDemo = useMemo(() => {
    const locals = loadLocalTimelines();
    if (requestedTimelineId) {
      const match = locals.find((t) => t.id === requestedTimelineId);
      if (match) return match;
    }
    const savedDemo = locals.find((t) => t.id === 'demo_space_history');
    return savedDemo || createDemoTimeline();
  }, [requestedTimelineId]);
  return { initialDemo, requestedTimelineId, isEmbedMode };
}

export function useProjects(
  {
    user,
    draft: { draftTimeline, savedTimeline, activateDraft, snapshot, isDirty },
    ui: { setCenterYear, setSelectedStoryId, setModalStoryId, setActiveTab },
    reportError,
    showToast,
  }: WorkspaceContext,
  authReady: boolean,
  requestedTimelineId: string | null,
  runWithUnsavedGuard: (action: () => Promise<void>) => void,
  authVersion: number,
) {
  const [invite, setInvite] = useState(() => {
    const code = new URLSearchParams(location.hash.slice(1)).get('join');
    return code && requestedTimelineId && /^[a-zA-Z0-9_-]{1,128}$/.test(requestedTimelineId) && code.length <= 32
      ? { id: requestedTimelineId, code }
      : null;
  });
  const [invited] = useState(!!invite);
  function closeInvite() {
    setInvite(null);
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState({}, '', url);
    syncTimelineUrl(snapshot().history.current.id);
  }
  const [userTimelines, setUserTimelines] = useState<TimelineData[]>(() => {
    const locals = loadLocalTimelines();
    const hasDemo = locals.some((t) => t.id === 'demo_space_history');
    return hasDemo ? locals : [createDemoTimeline(), ...locals];
  });
  const [saveStatusText, setSaveStatusText] = useState('Сохранено');

  function activate(timeline: TimelineData, revision: number | null, status?: string) {
    activateDraft(timeline, revision);
    setCenterYear(computeInitialCenterYear(timeline));
    setSelectedStoryId(null);
    setModalStoryId(null);
    if (status) setSaveStatusText(status);
    syncTimelineUrl(timeline.id);
  }
  const openLinked = useEffectEvent(activate);
  const restoreLocal = useEffectEvent((locals: TimelineData[]) => {
    if (!isLocalOnlyTimeline(savedTimeline))
      activate(locals.find((t) => t.id === 'demo_space_history') || createDemoTimeline(), null);
  });
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    if (user) {
      if (!user.emailVerified) {
        const locals = loadLocalTimelines();
        setUserTimelines([
          createDemoTimeline(),
          ...locals.filter((item) => !item.isDemo && item.ownerId === 'guest'),
        ]);
        return;
      }
      const nextUser = user;
      void (async () => {
        try {
          await syncUserProfile(nextUser);
          const cloudList = await fetchUserTimelines(nextUser.uid);
          const demo = createDemoTimeline();
          const locals = loadLocalTimelines().filter(
            (t) => !t.isDemo && t.id !== 'demo_space_history' && t.ownerId === 'guest',
          );
          const mergedLocals = locals.filter((l) => !cloudList.some((c) => c.id === l.id));
          if (!cancelled) setUserTimelines([demo, ...cloudList, ...mergedLocals]);
        } catch (err) {
          console.error('Failed to sync user profile or timelines:', err);
        }
      })();
    } else {
      const locals = loadLocalTimelines();
      const hasDemo = locals.some((t) => t.id === 'demo_space_history');
      setUserTimelines(hasDemo ? locals : [createDemoTimeline(), ...locals]);
      restoreLocal(locals);
    }
    return () => {
      cancelled = true;
    };
  }, [authReady, user, authVersion]);
  // Load shared cloud timeline if ?timeline=ID is in URL
  useEffect(() => {
    if (invited || !authReady || !requestedTimelineId || requestedTimelineId === 'demo_space_history') {
      return;
    }
    // If it was found locally, initial state already loaded it.
    const localMatch = loadLocalTimelines().some((t) => t.id === requestedTimelineId);
    if (localMatch) return;

    let cancelled = false;
    (async () => {
      try {
        const fetched = await openProject(fetchTimelineWithStories, requestedTimelineId);
        if (cancelled) return;
        if (fetched) {
          openLinked(fetched.timeline, fetched.revision);
        } else {
          showToast('Шкала по ссылке не найдена или недоступна.');
          syncTimelineUrl(null);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Could not load requested timeline:', err);
          showToast('Не удалось загрузить шкалу по ссылке.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, requestedTimelineId, showToast]);
  const handleSelectTimeline = (tl: TimelineData) => {
    runWithUnsavedGuard(async () => {
      try {
        if (isLocalOnlyTimeline(tl)) {
          const loaded = tl.isDemo && tl.stories.length === 0 ? createDemoTimeline() : tl;
          activate(loaded, null, 'Сохранено локально');
          return;
        }

        if (!user) {
          activate(tl, null, 'Только просмотр');
          return;
        }

        const full = await openProject(fetchTimelineWithStories, tl.id);
        if (!full) {
          showToast('Шкала не найдена или у вас нет доступа.');
          return;
        }
        activate(full.timeline, full.revision, 'Сохранено в облаке');
      } catch (err) {
        reportError(err, 'Не удалось открыть выбранную шкалу.');
      }
    });
  };

  const handleCreateTimeline = (title: string, startYear: number, endYear: number) => {
    if (user && !user.emailVerified) {
      showToast('Подтвердите адрес электронной почты, прежде чем создавать облачные ленты.');
      return;
    }
    runWithUnsavedGuard(async () => {
      const initial = snapshot();
      const created = createTimeline(user, title, startYear, endYear);
      if (!user) {
        saveLocalTimeline(created);
        activate(created, null, 'Сохранено локально');
        setActiveTab('stories');
        setUserTimelines((prev) => [created, ...prev]);
        showToast('Создана шкала «' + title + '»');
        return;
      }
      try {
        const result = await saveTimelineToFirestore(created, [], user, false, null);
        if (snapshot() === initial) {
          activate(result.timeline, result.revision, 'Сохранено в облаке');
          setActiveTab('stories');
        }
        try {
          const list = await fetchUserTimelines(user.uid);
          setUserTimelines([createDemoTimeline(), ...list]);
        } catch (listErr) {
          console.error('Failed to refresh timelines list after create:', listErr);
        }
        showToast(`Создана шкала «${title}»`);
      } catch (err) {
        reportError(err, 'Не удалось создать шкалу в облаке. Попробуйте ещё раз.');
      }
    });
  };

  const handleDeleteTimeline = async (id: string) => {
    try {
      const target = userTimelines.find((t) => t.id === id) || (draftTimeline.id === id ? draftTimeline : null);

      if (target?.isDemo) {
        showToast('Демо-шкалу нельзя удалить.');
        return;
      }

      const isLocal = !target || isLocalOnlyTimeline(target);
      if (!isLocal && user) {
        await deleteTimelineFromFirestore(id);
        const list = await fetchUserTimelines(user.uid);
        setUserTimelines([createDemoTimeline(), ...list]);
      } else {
        deleteLocalTimeline(id);
        setUserTimelines((prev) => prev.filter((t) => t.id !== id));
      }

      if (draftTimeline.id === id) {
        const demo = createDemoTimeline();
        activate(demo, null, 'Сохранено');
      }
      showToast('Временная шкала удалена');
    } catch (err) {
      reportError(err, 'Не удалось удалить временную шкалу.');
    }
  };

  const handleRefreshFromCloud = async () => {
    if (!user || isLocalOnlyTimeline(draftTimeline)) {
      showToast('Обновление из облака доступно только для облачных шкал.');
      return;
    }
    if (isDirty) {
      showToast('Сначала сохраните или отмените локальные изменения, затем обновите шкалу.');
      return;
    }
    try {
      const full = await openProject(fetchTimelineWithStories, draftTimeline.id);
      if (!full) {
        showToast('Шкала не найдена или недоступна.');
        return;
      }
      activate(full.timeline, full.revision, 'Сохранено в облаке');
      showToast('Данные шкалы обновлены из облака.');
    } catch (err) {
      reportError(err, 'Не удалось обновить шкалу из облака.');
    }
  };

  const handleJoinGroupTimeline = async (timelineId: string, code: string): Promise<string | null> => {
    if (!user) return 'Сначала войдите в аккаунт.';
    try {
      await joinTimelineAsEditor(timelineId, code, user);
      const full = await openProject(fetchTimelineWithStories, timelineId);
      if (!full) return 'Шкала с таким ID не найдена или недоступна.';
      activate(full.timeline, full.revision, 'Сохранено в облаке');
      showToast('Вы присоединились к групповому редактированию!');
      return null;
    } catch (err) {
      console.error('Join group timeline failed:', err);
      return 'Не удалось присоединиться. Проверьте ID, код, доступ и то, что вы вошли в аккаунт.';
    }
  };
  return {
    invite: authReady ? invite : null,
    closeInvite,
    userTimelines,
    setUserTimelines,
    saveStatusText,
    setSaveStatusText,
    handleSelectTimeline,
    handleCreateTimeline,
    handleDeleteTimeline,
    handleRefreshFromCloud,
    handleJoinGroupTimeline,
  };
}
