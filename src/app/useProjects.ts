import { useEffectEvent, useEffect, useMemo, useState } from 'react';
import { createBlankTimeline, createDemoTimeline } from '../data/demoTimeline';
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
    draft: { draftTimeline, savedTimeline, setSavedTimeline, setDraftTimeline, setLastSyncedAtMs, isDirty },
    ui: { setCenterYear, setSelectedStoryId, setModalStoryId, setActiveTab },
    reportError,
    showToast,
  }: WorkspaceContext,
  authReady: boolean,
  requestedTimelineId: string | null,
  runWithUnsavedGuard: (action: () => Promise<void>) => void,
) {
  const [userTimelines, setUserTimelines] = useState<TimelineData[]>(() => {
    const locals = loadLocalTimelines();
    const hasDemo = locals.some((t) => t.id === 'demo_space_history');
    return hasDemo ? locals : [createDemoTimeline(), ...locals];
  });
  const [saveStatusText, setSaveStatusText] = useState('Сохранено');

  function activate(timeline: TimelineData, timestamp: number | null, status?: string) {
    setSavedTimeline(timeline);
    setDraftTimeline(timeline);
    setLastSyncedAtMs(timestamp);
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
  }, [authReady, user]);
  // Load shared cloud timeline if ?timeline=ID is in URL
  useEffect(() => {
    if (!authReady || !requestedTimelineId || requestedTimelineId === 'demo_space_history') {
      return;
    }
    // If it was found locally, initial state already loaded it.
    const localMatch = loadLocalTimelines().some((t) => t.id === requestedTimelineId);
    if (localMatch) return;

    let cancelled = false;
    (async () => {
      try {
        const fetched = await fetchTimelineWithStories(requestedTimelineId);
        if (cancelled) return;
        if (fetched) {
          openLinked(fetched.timeline, fetched.updatedAtMs);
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

        const full = await fetchTimelineWithStories(tl.id);
        if (!full) {
          showToast('Шкала не найдена или у вас нет доступа.');
          return;
        }
        activate(full.timeline, full.updatedAtMs, 'Сохранено в облаке');
      } catch (err) {
        reportError(err, 'Не удалось открыть выбранную шкалу.');
      }
    });
  };

  const handleCreateTimeline = (title: string, startYear: number, endYear: number) => {
    runWithUnsavedGuard(async () => {
      const ownerId = user?.uid || 'guest';
      const ownerName = user?.displayName || user?.email?.split('@')[0] || 'Гость';
      const created = { ...createBlankTimeline(ownerId, ownerName, title), startYear, endYear };
      if (!user) saveLocalTimeline(created);
      setSavedTimeline(created);
      setDraftTimeline(created);
      setCenterYear(computeInitialCenterYear(created));
      setSelectedStoryId(null);
      setModalStoryId(null);
      setActiveTab('stories');
      if (!user) {
        setLastSyncedAtMs(null);
        setUserTimelines((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
        setSaveStatusText('Сохранено локально');
        syncTimelineUrl(created.id);
        showToast(`Создана шкала «${title}»`);
        return;
      }

      try {
        const result = await saveTimelineToFirestore(created, [], user, false, null);
        const saved = result.timeline;
        setSavedTimeline(saved);
        setDraftTimeline(saved);
        setLastSyncedAtMs(result.updatedAtMs);
        setSaveStatusText('Сохранено в облаке');
        syncTimelineUrl(saved.id);
        try {
          const list = await fetchUserTimelines(user.uid);
          setUserTimelines([createDemoTimeline(), ...list]);
        } catch (listErr) {
          console.error('Failed to refresh timelines list after create:', listErr);
        }
        showToast(`Создана шкала «${title}»`);
      } catch (err) {
        // Keep the draft so the user can retry; mark baseline as unsaved.
        setSavedTimeline({ ...created, stories: [] });
        setDraftTimeline(created);
        setLastSyncedAtMs(null);
        setSaveStatusText('Не сохранено');
        syncTimelineUrl(null);
        reportError(err, 'Шкала создана, но не сохранена в облаке. Нажмите «Сохранить», чтобы повторить попытку.');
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
      const full = await fetchTimelineWithStories(draftTimeline.id);
      if (!full) {
        showToast('Шкала не найдена или недоступна.');
        return;
      }
      activate(full.timeline, full.updatedAtMs, 'Сохранено в облаке');
      showToast('Данные шкалы обновлены из облака.');
    } catch (err) {
      reportError(err, 'Не удалось обновить шкалу из облака.');
    }
  };

  const handleJoinGroupTimeline = async (timelineId: string, code: string): Promise<string | null> => {
    if (!user) return 'Сначала войдите через Google.';
    try {
      await joinTimelineAsEditor(timelineId, code, user);
      const full = await fetchTimelineWithStories(timelineId);
      if (!full) return 'Шкала с таким ID не найдена или недоступна.';
      activate(full.timeline, full.updatedAtMs, 'Сохранено в облаке');
      showToast('Вы присоединились к групповому редактированию!');
      return null;
    } catch (err) {
      console.error('Join group timeline failed:', err);
      return 'Не удалось присоединиться. Проверьте ID, код, доступ и то, что вы вошли в аккаунт.';
    }
  };
  return {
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
