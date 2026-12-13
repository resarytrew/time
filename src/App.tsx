import { copyStory } from './utils/copyStory';
import { replaceStoryText } from './utils/storyText';
import { applyStoryTags } from './utils/storyTags';
import { groupCategoryStories, normalizeStoryGroup } from './utils/storyGroups';
import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { Plus, Check, ChevronDown, Download, FileText, FolderOpen, Info, CircleHelp, Pencil, Play, Redo2, Undo2, Settings, UserRound, LogOut, LogIn } from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AboutModal } from './components/AboutModal';
import {
  HelpFaqModal,
  MyTimelinesModal,
  PrintView,
  UnsavedConfirmModal,
} from './components/HelpAccountModals';
import { StoryModal } from './components/StoryModal';
import { TimelineCanvas } from './components/TimelineCanvas';
import { createBlankTimeline, createDemoTimeline } from './data/demoTimeline';
import { auth, googleProvider } from './firebase';
import {
  deleteLocalTimeline,
  deleteTimelineFromFirestore,
  fetchGroupEditCode,
  fetchTimelineEditors,
  fetchTimelineWithStories,
  fetchUserTimelines,
  joinTimelineAsEditor,
  loadLocalTimelines,
  removeTimelineEditor,
  saveGroupEditCode,
  saveLocalTimeline,
  saveTimelineToFirestore,
  syncUserProfile,
} from './services/timelineService';
import type {
  Category,
  EditorTab,
  Period,
  PrivacyMode,
  Story,
  TimelineData,
  TimelineEditorMember,
  TimelineLook,
  TimelineSettings,
} from './types/timeline';
import { editHistory } from './utils/editHistory';
import { dateToDecimalYear, validDate } from './utils/dateUtils';

const EditorPanel = lazy(() => import('./components/editor/EditorPanel').then(module => ({default:module.EditorPanel})));

function computeInitialCenterYear(tl: TimelineData): number {
  const sorted = [...tl.stories].sort((a, b) => a.sortKey - b.sortKey);
  if (tl.look.zoom === 1) return (tl.startYear + tl.endYear) / 2;
  if (tl.opensAt === 'first' && sorted.length > 0) {
    return sorted[0].sortKey + Math.min(5.2, (tl.endYear - tl.startYear) * 0.085);
  }
  if (tl.opensAt === 'last' && sorted.length > 0) {
    return sorted[sorted.length - 1].sortKey;
  }
  if (tl.opensAt === 'today') {
    return new Date().getFullYear();
  }
  return tl.startYear;
}

function syncTimelineUrl(timelineId: string | null) {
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

function isLocalOnlyTimeline(tl: TimelineData): boolean {
  return Boolean(tl.isDemo || tl.ownerId === 'guest' || tl.ownerId === 'demo');
}

function clampStr(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function sanitizeImportedTimeline(
  imported: unknown,
  current: TimelineData,
  currentUserId: string
): TimelineData | null {
  if (!imported || typeof imported !== 'object') return null;
  const container = imported as Record<string, unknown>;
  const candidate =
    container.timeline && typeof container.timeline === 'object'
      ? (container.timeline as Partial<TimelineData>)
      : (container as Partial<TimelineData>);
  const raw = candidate as Partial<TimelineData> & { stories?: unknown[]; categories?: unknown[]; periods?: unknown[] };
  if (typeof raw.title !== 'string' || !Array.isArray(raw.stories)) return null;

  const base = createBlankTimeline(current.ownerId, current.ownerName || 'Автор', raw.title || current.title);
  const categoriesRaw = Array.isArray(raw.categories) ? raw.categories : base.categories;
  const periodsRaw = Array.isArray(raw.periods) ? raw.periods : base.periods;

  if (raw.stories.length > 500 || categoriesRaw.length > 20 || periodsRaw.length > 30) return null;
  if ([...raw.stories,...periodsRaw].some(item => !item?.startDate || !validDate(item.startDate) ||
    (item.endDate && !validDate(item.endDate)))) return null;
  if (raw.look && (raw.look.zoom != null && !isFiniteNumber(raw.look.zoom) ||
      raw.look.panel3dDepth != null && !isFiniteNumber(raw.look.panel3dDepth))) return null;

  const categories: Category[] = categoriesRaw
    .filter((c): c is Category => Boolean(c && typeof c === 'object'))
    .slice(0, 20)
    .map((c, idx) => ({
      id: clampStr((c as Category).id, 128) || `cat_${idx + 1}`,
      title: clampStr((c as Category).title, 120) || `Категория ${idx + 1}`,
      color: clampStr((c as Category).color, 32) || '#a478db',
      description: clampStr((c as Category).description, 400),
    }));

  const safeCategoryIds = new Set(categories.map((c) => c.id));


  const periods: Period[] = periodsRaw
    .filter((p): p is Period => Boolean(p && typeof p === 'object'))
    .slice(0, 30)
    .map((p, idx) => {
      const pp = p as Period;
      const startDate = pp.startDate && typeof pp.startDate === 'object'
        ? pp.startDate
        : { year: current.startYear, month: 1, day: 1, era: 'AD' as const };
      const endDate = pp.endDate && typeof pp.endDate === 'object'
        ? pp.endDate
        : startDate;
      return {
        id: clampStr(pp.id, 128) || `per_${idx + 1}`,
        title: clampStr(pp.title, 160) || `Период ${idx + 1}`,
        startDate,
        endDate,
        color: clampStr(pp.color, 32) || '#a478db',
        description: clampStr(pp.description, 500),
      };
    });

  const stories: Story[] = (raw.stories as unknown[])
    .filter((s): s is Story => Boolean(s && typeof s === 'object'))
    .slice(0, 500)
    .map((s, idx) => {
      const ss = s as Story;
      const startDate = ss.startDate && typeof ss.startDate === 'object'
        ? ss.startDate
        : { year: new Date().getFullYear(), month: 1, day: 1, era: 'AD' as const };
      const endDate = ss.endDate && typeof ss.endDate === 'object' ? ss.endDate : null;
      const sortKey = dateToDecimalYear(startDate);
      const media = Array.isArray(ss.media)
        ? ss.media.slice(0, 12).map((m: any, mIdx: number) => ({
            id: clampStr(m?.id, 128) || `m_${idx + 1}_${mIdx + 1}`,
            type: (m?.type === 'video' || m?.type === 'audio' ? m.type : 'image') as Story['media'][number]['type'],
            url: clampStr(m?.url, 1000),
            caption: clampStr(m?.caption, 300),
            credit: clampStr(m?.credit, 160),
            index: isFiniteNumber(m?.index) ? m.index : mIdx + 1,
          }))
        : [];
      return {
        id: clampStr(ss.id, 128) || `st_${idx + 1}_${Date.now().toString(36)}`,
        timelineId: current.id,
        authorId: currentUserId || current.ownerId || 'guest',
        title: clampStr(ss.title, 200) || 'Без названия',
        intro: clampStr(ss.intro, 1200),
        body: clampStr(ss.body, 12000),
        startDate,
        endDate,
        sortKey,
        categoryId: safeCategoryIds.has(ss.categoryId) ? ss.categoryId : '',
        ...(safeCategoryIds.has(ss.categoryId) && normalizeStoryGroup(ss.groupName) ? { groupName: normalizeStoryGroup(ss.groupName) } : {}),
        tags: Array.isArray(ss.tags) ? ss.tags.slice(0, 15).map((t) => clampStr(t, 40)).filter(Boolean) : [],
        link: clampStr(ss.link, 1000),
        media,
      };
    });

  const lookRaw = (raw.look && typeof raw.look === 'object') ? raw.look as Partial<TimelineLook> : {};
  const settingsRaw = (raw.settings && typeof raw.settings === 'object') ? raw.settings as Partial<TimelineSettings> : {};

  const merged: TimelineData = {
    ...base,
    ...raw,
    id: current.id,
    ownerId: current.ownerId,
    ownerName: current.ownerName,
    isDemo: false,
    title: clampStr(raw.title, 160) || current.title,
    intro: clampStr(raw.intro, 1000),
    about: clampStr(raw.about, 5000),
    introImage: clampStr(raw.introImage, 1000),
    opensAt: (raw.opensAt === 'last' || raw.opensAt === 'start' || raw.opensAt === 'today' || raw.opensAt === 'first')
      ? raw.opensAt
      : current.opensAt,
    startYear: isFiniteNumber(raw.startYear) ? raw.startYear : current.startYear,
    endYear: isFiniteNumber(raw.endYear) ? raw.endYear : current.endYear,
    privacy: (raw.privacy === 'public' || raw.privacy === 'unlisted' || raw.privacy === 'private')
      ? raw.privacy
      : current.privacy,
    groupEditEnabled: Boolean(raw.groupEditEnabled),
    look: { ...base.look, ...current.look, ...lookRaw },
    settings: { ...base.settings, ...current.settings, ...settingsRaw },
    categories,
    periods,
    stories,
  };

  // Ensure stories remain within the declared range for a sensible default view.
  if (merged.stories.length > 0) {
    const years = merged.stories.map((s) => s.sortKey);
    const minY = Math.floor(Math.min(...years));
    const maxY = Math.ceil(Math.max(...years));
    if (merged.startYear > minY) merged.startYear = minY - 1;
    if (merged.endYear < maxY) merged.endYear = maxY + 1;
  }
  if (merged.endYear <= merged.startYear) {
    merged.endYear = merged.startYear + 1;
  }

  return merged;
}

export default function App() {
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

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [savedTimeline, setSavedTimeline] = useState<TimelineData>(initialDemo);
  const [history, dispatchDraft] = useReducer(editHistory<TimelineData>, { past: [], current: initialDemo, future: [] });
  const draftTimeline = history.current;
  const setDraftTimeline = useCallback((value: TimelineData | ((prev: TimelineData) => TimelineData)) => {
    dispatchDraft(typeof value === 'function' ? { type: 'edit', update: value } : { type: 'reset', value });
  }, []);
  const [centerYear, setCenterYear] = useState<number>(() =>
    computeInitialCenterYear(initialDemo)
  );

  const [userTimelines, setUserTimelines] = useState<TimelineData[]>(() => {
    const locals = loadLocalTimelines();
    const hasDemo = locals.some((t) => t.id === 'demo_space_history');
    return hasDemo ? locals : [createDemoTimeline(), ...locals];
  });

  const [panelSession, setPanelSession] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [viewerMode, setViewerMode] = useState<TimelineLook['viewMode'] | null>(null);
  const [viewZoom, setViewZoom] = useState<number | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [createRequest, setCreateRequest] = useState<{ year: number; categoryId?: string; span?:number } | null>(null);
  const [activeTab, setActiveTab] = useState<EditorTab>('stories');
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [modalStoryId, setModalStoryId] = useState<string | null>(null);

  const [showAbout, setShowAbout] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [timelinesModalMode, setTimelinesModalMode] = useState<'timelines' | 'account' | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveStatusText, setSaveStatusText] = useState('Сохранено');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void | Promise<void>) | null>(null);

  const [groupCode, setGroupCode] = useState('');
  const [editors, setEditors] = useState<TimelineEditorMember[]>([]);
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null);

  const isDirty = useMemo(
    () => JSON.stringify(draftTimeline) !== JSON.stringify(savedTimeline),
    [draftTimeline, savedTimeline]
  );

  const isOwner = Boolean(
    isLocalOnlyTimeline(draftTimeline) ||
      (user && draftTimeline.ownerId === user.uid)
  );

  const isGroupEditableByCurrentUser = Boolean(
    !isOwner && user && draftTimeline.groupEditEnabled && !draftTimeline.isDemo
  );

  const canEdit = Boolean(!isEmbedMode && (isOwner || isGroupEditableByCurrentUser));
  const canEditTimelineMeta = Boolean(!isEmbedMode && isOwner);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const reportError = useCallback((err: unknown, fallback: string) => {
    console.error(fallback, err);
    const message = err instanceof Error && err.message ? err.message : fallback;
    showToast(message);
  }, [showToast]);

  const executeAction = useCallback((action: () => void | Promise<void>) => {
    void Promise.resolve()
      .then(action)
      .catch((err) => reportError(err, 'Не удалось выполнить действие.'));
  }, [reportError]);

  // Warn browser tab close when unsaved changes exist
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await syncUserProfile(nextUser);
          const cloudList = await fetchUserTimelines(nextUser.uid);
          const demo = createDemoTimeline();
          const locals = loadLocalTimelines().filter(
            (t) => !t.isDemo && t.id !== 'demo_space_history' && t.ownerId === 'guest'
          );
          const mergedLocals = locals.filter((l) => !cloudList.some((c) => c.id === l.id));
          setUserTimelines([demo, ...cloudList, ...mergedLocals]);
        } catch (err) {
          console.error('Failed to sync user profile or timelines:', err);
        }
      } else {
        const locals = loadLocalTimelines();
        const hasDemo = locals.some((t) => t.id === 'demo_space_history');
        setUserTimelines(hasDemo ? locals : [createDemoTimeline(), ...locals]);

        // If we were viewing a cloud timeline, fall back to a safe local/demo view on sign-out.
        setSavedTimeline((prevSaved) => {
          if (isLocalOnlyTimeline(prevSaved)) return prevSaved;
          const demo = locals.find((t) => t.id === 'demo_space_history') || createDemoTimeline();
          setDraftTimeline(demo);
          setLastSyncedAtMs(null);
          setCenterYear(computeInitialCenterYear(demo));
          setSelectedStoryId(null);
          setModalStoryId(null);
          setGroupCode('');
          setEditors([]);
          syncTimelineUrl(demo.id);
          return demo;
        });
      }
    });
    return unsubscribe;
  }, []);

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
          setSavedTimeline(fetched.timeline);
          setDraftTimeline(fetched.timeline);
          setLastSyncedAtMs(fetched.updatedAtMs);
          setCenterYear(computeInitialCenterYear(fetched.timeline));
          setSelectedStoryId(null);
          setModalStoryId(null);
          syncTimelineUrl(fetched.timeline.id);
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

  const runWithUnsavedGuard = (action: () => void | Promise<void>) => {
    if (isDirty) {
      setPendingAction(() => action);
    } else {
      executeAction(action);
    }
  };

  const handleSave = async (): Promise<TimelineData | null> => {
    if (isSaving || !canEdit) return null;
    if (!draftTimeline.title.trim() || draftTimeline.endYear <= draftTimeline.startYear) {
      showToast('Укажите название ленты и год окончания позже начала.');
      return null;
    }
    const invalid = draftTimeline.stories.find(s => !s.title.trim() || !validDate(s.startDate) || (s.endDate && (!validDate(s.endDate) || dateToDecimalYear(s.endDate) < s.sortKey)));
    if (invalid) {
      showToast('Проверьте название и порядок дат события «' + (invalid.title || 'Без названия') + '».');
      openPanel('stories', invalid);
      return null;
    }
    if (draftTimeline.periods.some(p => !validDate(p.startDate) || !validDate(p.endDate) || dateToDecimalYear(p.endDate) < dateToDecimalYear(p.startDate))) {
      showToast('Проверьте даты периодов. Конец должен быть после начала.');
      openPanel('periods');
      return null;
    }
    setIsSaving(true);
    try {
      if (user) {
        let toSave = draftTimeline;
        const isGroupEditorOnly =
          !draftTimeline.isDemo &&
          draftTimeline.ownerId !== user.uid &&
          draftTimeline.ownerId !== 'guest' &&
          draftTimeline.ownerId !== 'demo';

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
          isLocalOnlyTimeline(draftTimeline) ? null : lastSyncedAtMs
        );
        const saved = result.timeline;
        setSavedTimeline(saved);
        setDraftTimeline(saved);
        setLastSyncedAtMs(result.updatedAtMs);
        setSaveStatusText(isGroupEditorOnly ? 'Сохранено (истории/категории/периоды)' : 'Сохранено в облаке');
        showToast(
          isGroupEditorOnly
            ? 'Сохранены истории, категории и периоды. Настройки шкалы может менять только владелец.'
            : 'Изменения сохранены в облаке Firebase'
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
      const message = err instanceof Error && err.message
        ? err.message
        : 'Не удалось сохранить изменения. Проверьте права доступа.';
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

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Вы вошли в аккаунт Ленты');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Вход через Google не выполнен.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      showToast('Вы вышли из аккаунта');
    } catch (err) {
      console.error('Sign out failed:', err);
      showToast('Не удалось выйти из аккаунта.');
    }
  };

  const handleSelectTimeline = (tl: TimelineData) => {
    runWithUnsavedGuard(async () => {
      try {
        if (isLocalOnlyTimeline(tl)) {
          const loaded = tl.isDemo && tl.stories.length === 0 ? createDemoTimeline() : tl;
          setSavedTimeline(loaded);
          setDraftTimeline(loaded);
          setLastSyncedAtMs(null);
          setCenterYear(computeInitialCenterYear(loaded));
          setSelectedStoryId(null);
          setModalStoryId(null);
          setGroupCode('');
          setEditors([]);
          setSaveStatusText('Сохранено локально');
          syncTimelineUrl(loaded.id);
          return;
        }

        if (!user) {
          // A non-local timeline cannot be reliably loaded without auth in this client.
          setSavedTimeline(tl);
          setDraftTimeline(tl);
          setLastSyncedAtMs(null);
          setCenterYear(computeInitialCenterYear(tl));
          setSelectedStoryId(null);
          setModalStoryId(null);
          setSaveStatusText('Только просмотр');
          syncTimelineUrl(tl.id);
          return;
        }

        const full = await fetchTimelineWithStories(tl.id);
        if (!full) {
          showToast('Шкала не найдена или у вас нет доступа.');
          return;
        }
        setSavedTimeline(full.timeline);
        setDraftTimeline(full.timeline);
        setLastSyncedAtMs(full.updatedAtMs);
        setCenterYear(computeInitialCenterYear(full.timeline));
        setSelectedStoryId(null);
        setModalStoryId(null);
        setGroupCode('');
        setEditors([]);
        setSaveStatusText('Сохранено в облаке');
        syncTimelineUrl(full.timeline.id);
      } catch (err) {
        reportError(err, 'Не удалось открыть выбранную шкалу.');
      }
    });
  };

  const handleCreateTimeline = (title: string, startYear:number, endYear:number) => {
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
      setGroupCode('');
      setEditors([]);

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
      const target =
        userTimelines.find((t) => t.id === id) || (draftTimeline.id === id ? draftTimeline : null);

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
        setSavedTimeline(demo);
        setDraftTimeline(demo);
        setLastSyncedAtMs(null);
        setCenterYear(computeInitialCenterYear(demo));
        setSelectedStoryId(null);
        setModalStoryId(null);
        setGroupCode('');
        setEditors([]);
        setSaveStatusText('Сохранено');
        syncTimelineUrl(null);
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
      setSavedTimeline(full.timeline);
      setDraftTimeline(full.timeline);
      setLastSyncedAtMs(full.updatedAtMs);
      setCenterYear(computeInitialCenterYear(full.timeline));
      setSelectedStoryId(null);
      setModalStoryId(null);
      setGroupCode('');
      setEditors([]);
      setSaveStatusText('Сохранено в облаке');
      showToast('Данные шкалы обновлены из облака.');
    } catch (err) {
      reportError(err, 'Не удалось обновить шкалу из облака.');
    }
  };

  const handleJoinGroupTimeline = async (
    timelineId: string,
    code: string
  ): Promise<string | null> => {
    if (!user) return 'Сначала войдите через Google.';
    try {
      await joinTimelineAsEditor(timelineId, code, user);
      const full = await fetchTimelineWithStories(timelineId);
      if (!full) return 'Шкала с таким ID не найдена или недоступна.';
      setSavedTimeline(full.timeline);
      setDraftTimeline(full.timeline);
      setLastSyncedAtMs(full.updatedAtMs);
      setCenterYear(computeInitialCenterYear(full.timeline));
      setSelectedStoryId(null);
      setModalStoryId(null);
      setGroupCode('');
      setEditors([]);
      setSaveStatusText('Сохранено в облаке');
      syncTimelineUrl(full.timeline.id);
      showToast('Вы присоединились к групповому редактированию!');
      return null;
    } catch (err) {
      console.error('Join group timeline failed:', err);
      return 'Не удалось присоединиться. Проверьте ID, код, доступ и то, что вы вошли в аккаунт.';
    }
  };

  // --- Draft mutations (all update live immediately!) ---
  const handleAddStory = (input: Story | Story[]) => {
    if (!canEdit) return;
    const batch = Array.isArray(input) ? input : [input];
    setDraftTimeline(prev => ({
      ...prev,
      startYear: Math.min(prev.startYear, ...batch.map(story => Math.floor(story.sortKey))),
      endYear: Math.max(prev.endYear, ...batch.map(story => Math.ceil(story.sortKey))),
      stories: [...prev.stories, ...batch],
    }));
    if (Array.isArray(input)) {
      setViewZoom(1);
      closeEditor();
      showToast('Добавлено событий — ' + batch.length);
    }
  };

  const handleUpdateStory = (updated: Story) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => ({
      ...prev,
      startYear: Math.min(prev.startYear, Math.floor(updated.sortKey)),
      endYear: Math.max(prev.endYear, Math.ceil(updated.endDate ? Math.max(updated.sortKey, dateToDecimalYear(updated.endDate)) : updated.sortKey)),
      stories: prev.stories.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDeleteStory = (storyId: string) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => ({
      ...prev,
      stories: prev.stories.filter((s) => s.id !== storyId),
    }));
  };

  const handleUpdateTimeline = (patch: Partial<TimelineData>) => {
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateLook = (patch: Partial<TimelineLook>) => {
    if (patch.zoom !== undefined) setViewZoom(null);
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => ({
      ...prev,
      look: { ...prev.look, ...patch },
    }));
  };

  const handleUpdateSettings = (patch: Partial<TimelineSettings>) => {
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleUpdatePrivacy = (privacy: PrivacyMode) => {
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => ({ ...prev, privacy }));
  };

  const handleChangeCategories = (categories: Category[]) => {
    if (!canEdit) return;
    const ids = new Set(categories.map(c => c.id));
    setDraftTimeline(prev => ({ ...prev, categories, stories:prev.stories.map(s =>
      s.categoryId && !ids.has(s.categoryId) ? { ...s, categoryId:'', groupName:'' } : s) }));
  };

  const handleChangePeriods = (periods: Period[]) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => ({ ...prev, periods }));
  };

  const handleImportJson = (imported: TimelineData) => {
    if (!canEditTimelineMeta) {
      showToast('Импортировать JSON может только владелец шкалы.');
      return;
    }
    const sanitized = sanitizeImportedTimeline(imported, draftTimeline, user?.uid || draftTimeline.ownerId || 'guest');
    if (!sanitized) {
      showToast('Файл не соответствует формату Ленты JSON.');
      return;
    }
    setViewZoom(null);
    setDraftTimeline(() => sanitized);
    setCenterYear(computeInitialCenterYear(sanitized));
    setSelectedStoryId(null);
    setModalStoryId(null);
    showToast('Лента импортирована. Для отмены нажмите Ctrl + Z.');
  };

  const changeHistory = useCallback((type: 'undo' | 'redo') => {
    if (!canEdit || isSaving) return;
    dispatchDraft({ type });
  }, [canEdit, isSaving]);

  useEffect(() => {
    if (!canEdit || isSaving || previewMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"]')) return;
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
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey) || event.code !== 'KeyS') return;
      event.preventDefault();
      if (!event.repeat && isDirty && !isSaving) void handleSave();
    };
    window.addEventListener('keydown', onSaveKey);
    return () => window.removeEventListener('keydown', onSaveKey);
  });

  // Story modal navigation
  const sortedStories = useMemo(
    () => [...draftTimeline.stories].sort((a, b) => a.sortKey - b.sortKey),
    [draftTimeline.stories]
  );
  const modalStoryIdx = modalStoryId
    ? sortedStories.findIndex((s) => s.id === modalStoryId)
    : -1;
  const modalStory = modalStoryIdx >= 0 ? sortedStories[modalStoryIdx] : null;

  const editing = canEdit && !previewMode;
  const closeEditor = () => {
    setEditorOpen(false);
    setSelectedStoryId(null);
    setCreateRequest(null);
  };
  const openPanel = (tab: EditorTab, story?: Story) => {
    setProjectMenuOpen(false);
    setPanelSession(n=>n+1);
    setSelectedStoryId(story?.id ?? null);
    setActiveTab(tab);
    setEditorOpen(true);
  };
  const createAt = (year: number, categoryId?: string, span?:number) => {
    openPanel('stories');
    setCreateRequest({ year, categoryId, span });
  };
  useEffect(() => {
    closeEditor();
    setViewerMode(null);
    setViewZoom(null);
  }, [draftTimeline.id]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.project-switch')) setProjectMenuOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]') || modalStory || showAbout || timelinesModalMode || showHelp || pendingAction) return;
      if (event.key === 'Escape') {
        if (projectMenuOpen) setProjectMenuOpen(false);
        else if (editorOpen) closeEditor();
        else if (previewMode) {setViewerMode(null);setPreviewMode(false);}
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.code === 'KeyN' && editing && !editorOpen && !(event.target as Element).closest('input,select,textarea,[contenteditable]')) {
        event.preventDefault();
        createAt(centerYear);
      }
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', key);
    };
  });

  return (
    <div className="lenta-app flex h-dvh w-full flex-col overflow-hidden">
      <main className="no-print relative flex min-h-0 flex-1 overflow-hidden lenta-workspace">
        <TimelineCanvas
          key={draftTimeline.id}
          renderHeader={(create) => (
            <header className="studio-header">
              <section className="studio-left">
                <svg className="panel-shell" viewBox="0 0 460 142" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M-2 -2H460 C416 -2 445 54 394 54 H384 C328 54 357 103 295 103 H49 Q0 103 -1 142Z" />
                </svg>
                <div className="studio-top">
                  <div className="brand">
                    <img src="/lenta.svg" alt="" />
                    <b>Лента</b>
                  </div>
                  {editing && (
                    <>
                      <button className="create-event" title="Новое событие (N)" onClick={create}>
                        <Plus />
                        Событие
                      </button>
                      <button
                        title="Отменить (Ctrl+Z)"
                        aria-label="Отменить правку"
                        disabled={isSaving || !history.past.length}
                        onClick={() => changeHistory('undo')}
                      >
                        <Undo2 />
                      </button>
                      <button
                        title="Повторить (Ctrl+Shift+Z)"
                        aria-label="Повторить правку"
                        disabled={isSaving || !history.future.length}
                        onClick={() => changeHistory('redo')}
                      >
                        <Redo2 />
                      </button>
                    </>
                  )}
                </div>
                {editing && (
                  <div className="studio-bottom">
                    <button className="surface" title="Экспорт и доступ" onClick={() => openPanel('share')}>
                      <Download />
                      Экспорт
                      <ChevronDown size={14} />
                    </button>
                    <button
                      aria-label={
                        isDirty ? 'Сохранить' : user && isLocalOnlyTimeline(draftTimeline) ? 'В облако' : 'Сохранено'
                      }
                      className={isDirty ? 'save-action' : 'save-state'}
                      title={isDirty ? 'Сохранить (Ctrl+S)' : saveStatusText}
                      disabled={(!isDirty && !(user && isLocalOnlyTimeline(draftTimeline))) || isSaving}
                      onClick={() => void handleSave()}
                    >
                      <Check />
                      <span>
                        {isSaving
                          ? 'Сохраняем…'
                          : isDirty
                            ? 'Сохранить'
                            : user && isLocalOnlyTimeline(draftTimeline)
                              ? 'В облако'
                              : 'Сохранено'}
                      </span>
                    </button>
                  </div>
                )}
              </section>
              <div className="project-switch">
                <button
                  className="project-trigger"
                  aria-label="Меню проекта"
                  aria-expanded={projectMenuOpen}
                  onClick={() => setProjectMenuOpen(!projectMenuOpen)}
                >
                  <span title={draftTimeline.title}>{draftTimeline.title}</span>
                  <ChevronDown size={16} />
                </button>
                {projectMenuOpen && (
                  <div
                    className="pop-menu project-menu"
                    role="group"
                    aria-label="Меню проекта"
                    onClick={() => setProjectMenuOpen(false)}
                  >
                    {!isEmbedMode && (
                      <button onClick={() => setTimelinesModalMode('timelines')}>
                        <FolderOpen />
                        Мои ленты
                      </button>
                    )}
                    {editing && isOwner && (
                      <button onClick={() => openPanel('details')}>
                        <FileText />
                        Название и даты
                      </button>
                    )}
                    {editing && isOwner && (
                      <button onClick={() => openPanel('settings')}>
                        <Settings />
                        Настройки ленты
                      </button>
                    )}
                    {editing && isDirty && (
                      <button onClick={handleUndo}>
                        <Undo2 />
                        Сбросить все правки
                      </button>
                    )}
                    <hr />
                    <button onClick={() => setShowAbout(true)}>
                      <Info />О ленте
                    </button>
                    <button onClick={() => setShowHelp(true)}>
                      <CircleHelp />
                      Справка
                    </button>
                    {!isEmbedMode && (
                      <>
                        <hr />
                        <button onClick={() => (user ? setTimelinesModalMode('account') : void handleSignIn())}>
                          {user ? <UserRound /> : <LogIn />}
                          {user ? 'Мой аккаунт' : 'Войти через Google'}
                        </button>
                        {user && (
                          <button onClick={() => runWithUnsavedGuard(handleSignOut)}>
                            <LogOut />
                            Выйти
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </header>
          )}
          previewButton={
            canEdit && (
              <button
                className="surface preview-action"
                aria-label={previewMode ? 'Редактор' : 'Просмотр'}
                title={previewMode ? 'Вернуться в редактор' : 'Просмотр'}
                onClick={() => {
                  setViewerMode(null);
                  setPreviewMode(!previewMode);
                  closeEditor();
                }}
              >
                {previewMode ? <Pencil /> : <Play />}
                <span>{previewMode ? 'Редактор' : 'Просмотр'}</span>
              </button>
            )
          }
          onDuplicate={
            editing
              ? (story) => {
                  const copy = copyStory(story, user?.uid || 'guest');
                  handleAddStory(copy);
                  openPanel('stories', copy);
                }
              : undefined
          }
          timeline={{ ...draftTimeline, look: { ...draftTimeline.look, zoom: viewZoom ?? draftTimeline.look.zoom, viewMode: viewerMode ?? draftTimeline.look.viewMode } }}
          centerYear={centerYear}
          onCenterYearChange={setCenterYear}
          onZoomChange={setViewZoom}
          onCreateAt={editing ? createAt : undefined}
          onPanel={editing ? openPanel : undefined}
          onMoveStory={editing ? handleUpdateStory : undefined}
          onToggleViewMode={() => {
            const nextMode = (viewerMode ?? draftTimeline.look.viewMode) === '2d' ? '3d' : '2d';
            if (canEditTimelineMeta && editing) {
              handleUpdateLook({ viewMode: nextMode });
            } else {
              setViewerMode(nextMode);
            }
          }}
          selectedStoryId={selectedStoryId}
          onOpenStoryModal={(story) => setModalStoryId(story.id)}
          onEditStory={(story) => openPanel('stories', story)}
          canEdit={canEdit && !previewMode}
          onOpenAppearance={canEditTimelineMeta && editing ? () => openPanel('look') : undefined}
        />

        {editing && editorOpen && (
          <Suspense fallback={<aside className="lenta-context-editor p-5" aria-busy="true">Загружаем редактор…</aside>}>
          <EditorPanel key={panelSession}
            timeline={draftTimeline}
            isOpen={editorOpen}
            onToggleOpen={closeEditor}
            activeTab={activeTab}
            selectedStoryId={selectedStoryId}
            onSelectStory={setSelectedStoryId}
            isDirty={isDirty}
            isSaving={isSaving}
            saveStatusText={saveStatusText}
            user={user}
            isOwner={isOwner}
            canEditMeta={canEditTimelineMeta}
            groupCode={groupCode}
            editors={editors}
            onSignIn={handleSignIn}
            createRequest={createRequest}
            onCreateRequestHandled={() => setCreateRequest(null)}
            onAddStory={handleAddStory}
            onUpdateStory={handleUpdateStory}
            onReplaceStoryText={(ids, field, find, replacement) => {
              if (!canEdit || !ids.length || !find.trim()) return;
              const selected = new Set(ids);
              setDraftTimeline((prev) => ({ ...prev, stories: prev.stories.map((story) =>
                selected.has(story.id) ? replaceStoryText(story, field, find, replacement) : story) }));
            }}
            onBulkTags={(ids, tags, remove) => {
              if (!canEdit || !ids.length || !tags.length) return;
              const selected = new Set(ids);
              setDraftTimeline((prev) => {
                let changed = false;
                const stories = prev.stories.map((story) => {
                  if (!selected.has(story.id)) return story;
                  const next = applyStoryTags(story.tags, tags, remove);
                  if (next.length === story.tags.length && next.every((tag, i) => tag === story.tags[i])) return story;
                  changed = true;
                  return { ...story, tags: next };
                });
                return changed ? { ...prev, stories } : prev;
              });
            }}
            onBulkStories={(ids, categoryId) => {
              if (!canEdit || !ids.length || (categoryId && !draftTimeline.categories.some((category) => category.id === categoryId))) return;
              const selected = new Set(ids);
              setDraftTimeline((prev) => ({ ...prev, stories: categoryId === null
                ? prev.stories.filter((story) => !selected.has(story.id))
                : prev.stories.map((story) => selected.has(story.id) && story.categoryId !== categoryId
                  ? { ...story, categoryId, ...(story.groupName ? { groupName: '' } : {}) } : story) }));
            }}
            onGroupStories={(categoryId, ids, name, removed = []) => {
              if (!canEdit || !draftTimeline.categories.some((category) => category.id === categoryId)) return;
              setDraftTimeline((prev) => ({ ...prev, stories: groupCategoryStories(groupCategoryStories(prev.stories, categoryId, new Set(removed), ''), categoryId, new Set(ids), name) }));
            }}
            onDeleteStory={handleDeleteStory}
            onFocusStoryDate={(y) => { if ((viewZoom ?? draftTimeline.look.zoom) !== 1) setCenterYear(y); }}
            onUpdateTimeline={handleUpdateTimeline}
            onUpdateLook={handleUpdateLook}
            onUpdateSettings={handleUpdateSettings}
            onUpdatePrivacy={handleUpdatePrivacy}
            onChangeCategories={handleChangeCategories}
            onChangePeriods={handleChangePeriods}
            onToggleGroupEdit={(enabled) =>
              handleUpdateTimeline({ groupEditEnabled: enabled })
            }
            onSaveGroupCode={async (code) => {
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
            }}
            onRemoveEditor={async (uid) => {
              try {
                await removeTimelineEditor(draftTimeline.id, uid);
                setEditors((prev) => prev.filter((e) => e.uid !== uid));
                showToast('Участник удалён из группового редактирования');
              } catch (err) {
                reportError(err, 'Не удалось удалить участника.');
              }
            }}
            onImportJson={handleImportJson}
            onRefreshFromCloud={handleRefreshFromCloud}
          />
          </Suspense>
        )}
      </main>

      {/* PRINTABLE CHRONOLOGY VIEW */}
      <PrintView timeline={draftTimeline} />

      {/* MODALS */}
      {modalStory && (
        <StoryModal
          key={modalStory.id}
          story={modalStory}
          category={draftTimeline.categories.find((c) => c.id === modalStory.categoryId)}
          settings={draftTimeline.settings}
          canEdit={editing}
          hasPrev={modalStoryIdx > 0}
          hasNext={modalStoryIdx < sortedStories.length - 1}
          onPrev={() => {
            const prev = sortedStories[modalStoryIdx - 1];
            if (prev) {
              setModalStoryId(prev.id);
              setCenterYear(prev.sortKey);
            }
          }}
          onNext={() => {
            const next = sortedStories[modalStoryIdx + 1];
            if (next) {
              setModalStoryId(next.id);
              setCenterYear(next.sortKey);
            }
          }}
          onEdit={(story) => {
            if (!canEdit) return;
            setSelectedStoryId(story.id);
            setActiveTab('stories');
            setEditorOpen(true);
          }}
          onClose={() => setModalStoryId(null)}
        />
      )}

      {showAbout && (
        <AboutModal timeline={draftTimeline} onClose={() => setShowAbout(false)} />
      )}

      {showHelp && <HelpFaqModal onClose={() => setShowHelp(false)} />}

      {timelinesModalMode && (
        <MyTimelinesModal
          mode={timelinesModalMode}
          user={user}
          timelines={userTimelines}
          activeTimelineId={draftTimeline.id}
          onSelectTimeline={handleSelectTimeline}
          onCreateTimeline={handleCreateTimeline}
          onDeleteTimeline={handleDeleteTimeline}
          onJoinGroupTimeline={handleJoinGroupTimeline}
          onSignIn={handleSignIn}
          onSignOut={() => runWithUnsavedGuard(handleSignOut)}
          onClose={() => setTimelinesModalMode(null)}
        />
      )}

      {pendingAction && (
        <UnsavedConfirmModal
          onSaveAndContinue={async () => {
            const ok = await handleSave();
            if (ok) {
              const fn = pendingAction;
              setPendingAction(null);
              executeAction(fn);
            }
          }}
          onDiscardAndContinue={() => {
            setDraftTimeline(savedTimeline);
            const fn = pendingAction;
            setPendingAction(null);
            executeAction(fn);
          }}
          onCancel={() => setPendingAction(null)}
        />
      )}

      {/* Subtle Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="no-print fixed bottom-16 left-5 z-50 rounded-lg border border-white/15 bg-[#12101a]/95 px-4 py-2.5 text-xs font-medium text-white shadow-2xl backdrop-blur-md"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
