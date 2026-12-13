import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AboutModal } from './components/AboutModal';
import { EditorPanel } from './components/editor/EditorPanel';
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

function computeInitialCenterYear(tl: TimelineData): number {
  const sorted = [...tl.stories].sort((a, b) => a.sortKey - b.sortKey);
  if (tl.opensAt === 'first' && sorted.length > 0) {
    return sorted[0].sortKey + Math.min(5.2, (tl.endYear - tl.startYear) * 0.085);
  }
  if (tl.opensAt === 'last' && sorted.length > 0) {
    return sorted[sorted.length - 1].sortKey;
  }
  if (tl.opensAt === 'today') {
    return new Date().getFullYear();
  }
  return tl.startYear + (tl.endYear - tl.startYear) * 0.2;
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
  const [draftTimeline, setDraftTimeline] = useState<TimelineData>(initialDemo);
  const [centerYear, setCenterYear] = useState<number>(() =>
    computeInitialCenterYear(initialDemo)
  );

  const [userTimelines, setUserTimelines] = useState<TimelineData[]>(() => {
    const locals = loadLocalTimelines();
    const hasDemo = locals.some((t) => t.id === 'demo_space_history');
    return hasDemo ? locals : [createDemoTimeline(), ...locals];
  });

  const [editorOpen, setEditorOpen] = useState<boolean>(
    () => !isEmbedMode && (typeof window === 'undefined' || window.innerWidth >= 768)
  );
  const [activeTab, setActiveTab] = useState<EditorTab>('stories');
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [modalStoryId, setModalStoryId] = useState<string | null>(null);

  const [showAbout, setShowAbout] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [timelinesModalMode, setTimelinesModalMode] = useState<'timelines' | 'account' | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveStatusText, setSaveStatusText] = useState('Сохранено');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const [groupCode, setGroupCode] = useState('');
  const [editors, setEditors] = useState<TimelineEditorMember[]>([]);

  const isDirty = useMemo(
    () => JSON.stringify(draftTimeline) !== JSON.stringify(savedTimeline),
    [draftTimeline, savedTimeline]
  );

  const isOwner = Boolean(
    draftTimeline.isDemo ||
      draftTimeline.ownerId === 'guest' ||
      draftTimeline.ownerId === 'demo' ||
      (user && draftTimeline.ownerId === user.uid)
  );

  const canEdit = Boolean(!isEmbedMode && (isOwner || draftTimeline.groupEditEnabled));

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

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
          setUserTimelines([demo, ...cloudList]);
        } catch (err) {
          console.error('Failed to sync user profile or timelines:', err);
        }
      } else {
        const locals = loadLocalTimelines();
        const hasDemo = locals.some((t) => t.id === 'demo_space_history');
        setUserTimelines(hasDemo ? locals : [createDemoTimeline(), ...locals]);
      }
    });
    return unsubscribe;
  }, []);

  // Load shared cloud timeline if ?timeline=ID is in URL
  useEffect(() => {
    if (!authReady || !requestedTimelineId || requestedTimelineId === 'demo_space_history') {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const fetched = await fetchTimelineWithStories(requestedTimelineId);
        if (fetched && !cancelled) {
          setSavedTimeline(fetched);
          setDraftTimeline(fetched);
          setCenterYear(computeInitialCenterYear(fetched));
        }
      } catch (err) {
        console.error('Could not load requested timeline:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, requestedTimelineId]);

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
        // Ignore if not saved to cloud yet
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, activeTab, draftTimeline.id, draftTimeline.isDemo, draftTimeline.ownerId]);

  const runWithUnsavedGuard = (action: () => void) => {
    if (isDirty) {
      setPendingAction(() => action);
    } else {
      action();
    }
  };

  const handleSave = async (): Promise<boolean> => {
    setIsSaving(true);
    try {
      if (user) {
        let toSave = draftTimeline;
        const isGroupEditorOnly =
          !draftTimeline.isDemo &&
          draftTimeline.ownerId !== user.uid &&
          draftTimeline.ownerId !== 'guest' &&
          draftTimeline.ownerId !== 'demo';

        // If user edited the demo timeline while signed in, save as their own cloud timeline
        if (draftTimeline.isDemo || draftTimeline.ownerId === 'demo' || draftTimeline.ownerId === 'guest') {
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

        const saved = await saveTimelineToFirestore(
          toSave,
          savedTimeline.stories,
          user,
          isGroupEditorOnly
        );
        setSavedTimeline(saved);
        setDraftTimeline(saved);
        setSaveStatusText('Сохранено в облаке');
        showToast('Изменения сохранены в облаке Firebase');

        const cloudList = await fetchUserTimelines(user.uid);
        setUserTimelines([createDemoTimeline(), ...cloudList]);
        return true;
      } else {
        // Guest mode: persist cleanly to localStorage
        saveLocalTimeline(draftTimeline);
        setSavedTimeline(draftTimeline);
        setSaveStatusText('Сохранено');
        showToast('Изменения сохранены');

        const locals = loadLocalTimelines();
        const hasDemo = locals.some((t) => t.id === 'demo_space_history');
        setUserTimelines(hasDemo ? locals : [createDemoTimeline(), ...locals]);
        return true;
      }
    } catch (err) {
      console.error('Save failed:', err);
      showToast('Не удалось сохранить изменения. Проверьте права доступа.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleUndo = () => {
    setDraftTimeline(savedTimeline);
    showToast('Несохранённые изменения отменены');
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Вы вошли в аккаунт Ленты');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Вход через Google был отменён');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      showToast('Вы вышли из аккаунта');
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const handleSelectTimeline = (tl: TimelineData) => {
    runWithUnsavedGuard(async () => {
      if (tl.isDemo || tl.ownerId === 'guest' || tl.ownerId === 'demo') {
        const loaded = tl.stories.length > 0 ? tl : createDemoTimeline();
        setSavedTimeline(loaded);
        setDraftTimeline(loaded);
        setCenterYear(computeInitialCenterYear(loaded));
        setSelectedStoryId(null);
        return;
      }
      if (user) {
        const full = await fetchTimelineWithStories(tl.id);
        if (full) {
          setSavedTimeline(full);
          setDraftTimeline(full);
          setCenterYear(computeInitialCenterYear(full));
          setSelectedStoryId(null);
        }
      } else {
        setSavedTimeline(tl);
        setDraftTimeline(tl);
        setCenterYear(computeInitialCenterYear(tl));
        setSelectedStoryId(null);
      }
    });
  };

  const handleCreateTimeline = (title: string) => {
    runWithUnsavedGuard(() => {
      const ownerId = user?.uid || 'guest';
      const ownerName = user?.displayName || user?.email?.split('@')[0] || 'Гость';
      const created = createBlankTimeline(ownerId, ownerName, title);
      setSavedTimeline(created);
      setDraftTimeline(created);
      setCenterYear(computeInitialCenterYear(created));
      setSelectedStoryId(null);
      setActiveTab('stories');
      if (!user) {
        saveLocalTimeline(created);
        setUserTimelines((prev) => [created, ...prev]);
      } else {
        void saveTimelineToFirestore(created, [], user, false).then(async (saved) => {
          setSavedTimeline(saved);
          setDraftTimeline(saved);
          const list = await fetchUserTimelines(user.uid);
          setUserTimelines([createDemoTimeline(), ...list]);
        });
      }
      showToast(`Создана шкала «${title}»`);
    });
  };

  const handleDeleteTimeline = async (id: string) => {
    if (user) {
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
      setCenterYear(computeInitialCenterYear(demo));
    }
    showToast('Временная шкала удалена');
  };

  const handleJoinGroupTimeline = async (
    timelineId: string,
    code: string
  ): Promise<string | null> => {
    if (!user) return 'Сначала войдите через Google.';
    try {
      await joinTimelineAsEditor(timelineId, code, user);
      const full = await fetchTimelineWithStories(timelineId);
      if (!full) return 'Шкала с таким ID не найдена.';
      setSavedTimeline(full);
      setDraftTimeline(full);
      setCenterYear(computeInitialCenterYear(full));
      showToast('Вы присоединились к групповому редактированию!');
      return null;
    } catch {
      return 'Неверный ID шкалы, неверный код или групповое редактирование отключено.';
    }
  };

  // --- Draft mutations (all update live immediately!) ---
  const handleAddStory = (story: Story) => {
    setDraftTimeline((prev) => ({
      ...prev,
      startYear: Math.min(prev.startYear, Math.floor(story.sortKey) - 2),
      endYear: Math.max(prev.endYear, Math.ceil(story.sortKey) + 2),
      stories: [...prev.stories, story],
    }));
  };

  const handleUpdateStory = (updated: Story) => {
    setDraftTimeline((prev) => ({
      ...prev,
      stories: prev.stories.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDeleteStory = (storyId: string) => {
    setDraftTimeline((prev) => ({
      ...prev,
      stories: prev.stories.filter((s) => s.id !== storyId),
    }));
  };

  const handleUpdateTimeline = (patch: Partial<TimelineData>) => {
    setDraftTimeline((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateLook = (patch: Partial<TimelineLook>) => {
    setDraftTimeline((prev) => ({
      ...prev,
      look: { ...prev.look, ...patch },
    }));
  };

  const handleUpdateSettings = (patch: Partial<TimelineSettings>) => {
    setDraftTimeline((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleUpdatePrivacy = (privacy: PrivacyMode) => {
    setDraftTimeline((prev) => ({ ...prev, privacy }));
  };

  const handleChangeCategories = (categories: Category[]) => {
    setDraftTimeline((prev) => ({ ...prev, categories }));
  };

  const handleChangePeriods = (periods: Period[]) => {
    setDraftTimeline((prev) => ({ ...prev, periods }));
  };

  const handleImportJson = (imported: TimelineData) => {
    setDraftTimeline((prev) => ({
      ...imported,
      id: prev.id,
      ownerId: prev.ownerId,
      ownerName: prev.ownerName,
    }));
    setCenterYear(computeInitialCenterYear(imported));
    showToast('Данные шкалы импортированы. Нажмите «Сохранить» для фиксации.');
  };

  // Story modal navigation
  const sortedStories = useMemo(
    () => [...draftTimeline.stories].sort((a, b) => a.sortKey - b.sortKey),
    [draftTimeline.stories]
  );
  const modalStoryIdx = modalStoryId
    ? sortedStories.findIndex((s) => s.id === modalStoryId)
    : -1;
  const modalStory = modalStoryIdx >= 0 ? sortedStories[modalStoryIdx] : null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0e0c14]">
      {/* TOP BAR (Sleek 3-Zone Contract matching reference screenshot) */}
      <header className="no-print z-40 flex h-10 shrink-0 items-center justify-between gap-8 border-b border-white/10 bg-[#08070b] px-4 text-white">
        {/* Zone 1: Brand Wordmark + Active Timeline Name */}
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
            Лента
          </span>
          <span className="h-3.5 w-px bg-white/20 shrink-0" aria-hidden="true" />
          <span className="truncate text-xs font-medium text-neutral-300">
            {draftTimeline.title}
          </span>
        </div>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-[11px] font-semibold tracking-wider uppercase text-neutral-300">
          <button
            type="button"
            onClick={() => setShowAbout(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            О шкале
          </button>
          <button
            type="button"
            onClick={() => setTimelinesModalMode('timelines')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Мои ленты
          </button>
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Справка
          </button>
        </nav>

        {/* Zone 3: Single Primary Account Action */}
        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="text-[11px] font-semibold tracking-wider uppercase text-neutral-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Выйти
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="rounded-md bg-white/10 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
            >
              Войти
            </button>
          )}
        </div>
      </header>

      {/* MAIN STUDIO WORKSPACE: Timeline Canvas (Left) + White Editor Drawer (Right) */}
      <main className="no-print relative flex min-h-0 flex-1 overflow-hidden">
        <TimelineCanvas
          timeline={draftTimeline}
          centerYear={centerYear}
          onCenterYearChange={setCenterYear}
          onZoomChange={(zoom) => handleUpdateLook({ zoom })}
          onToggleViewMode={() =>
            handleUpdateLook({
              viewMode: draftTimeline.look.viewMode === '2d' ? '3d' : '2d',
            })
          }
          selectedStoryId={selectedStoryId}
          onOpenStoryModal={(story) => setModalStoryId(story.id)}
          onEditStory={(story) => {
            setSelectedStoryId(story.id);
            setActiveTab('stories');
            setEditorOpen(true);
            setCenterYear(story.sortKey);
          }}
          onOpenAbout={() => setShowAbout(true)}
          canEdit={canEdit}
        />

        {!isEmbedMode && (
          <EditorPanel
            timeline={draftTimeline}
            isOpen={editorOpen}
            onToggleOpen={() => setEditorOpen((o) => !o)}
            activeTab={activeTab}
            onChangeTab={setActiveTab}
            selectedStoryId={selectedStoryId}
            onSelectStory={setSelectedStoryId}
            isDirty={isDirty}
            isSaving={isSaving}
            saveStatusText={saveStatusText}
            onSave={() => {
              void handleSave();
            }}
            onUndo={handleUndo}
            user={user}
            isOwner={isOwner}
            groupCode={groupCode}
            editors={editors}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onOpenMyTimelines={() => setTimelinesModalMode('timelines')}
            onOpenAccount={() => setTimelinesModalMode('account')}
            onOpenHelp={() => setShowHelp(true)}
            onAddStory={handleAddStory}
            onUpdateStory={handleUpdateStory}
            onDeleteStory={handleDeleteStory}
            onFocusStoryDate={(y) => setCenterYear(y)}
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
              if (draftTimeline.isDemo) {
                const ok = await handleSave();
                if (!ok) return;
              }
              await saveGroupEditCode(draftTimeline.id, code);
              setGroupCode(code);
              showToast('Секретный код группового редактирования обновлён');
            }}
            onRemoveEditor={async (uid) => {
              await removeTimelineEditor(draftTimeline.id, uid);
              setEditors((prev) => prev.filter((e) => e.uid !== uid));
              showToast('Участник удалён из группового редактирования');
            }}
            onImportJson={handleImportJson}
          />
        )}
      </main>

      {/* PRINTABLE CHRONOLOGY VIEW */}
      <PrintView timeline={draftTimeline} />

      {/* MODALS */}
      {modalStory && (
        <StoryModal
          story={modalStory}
          category={draftTimeline.categories.find((c) => c.id === modalStory.categoryId)}
          settings={draftTimeline.settings}
          canEdit={canEdit}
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
          onSignOut={handleSignOut}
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
              fn();
            }
          }}
          onDiscardAndContinue={() => {
            setDraftTimeline(savedTimeline);
            const fn = pendingAction;
            setPendingAction(null);
            fn();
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
