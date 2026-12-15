import {
  Plus,
  Check,
  ChevronDown,
  Download,
  FileText,
  FolderOpen,
  Info,
  CircleHelp,
  Redo2,
  Undo2,
  Settings,
  UserRound,
  LogOut,
  LogIn,
  Menu,
} from 'lucide-react';
import { isLocalOnlyTimeline } from '../features/timeline-sharing/access';
import type { HeaderModel } from './workspaceTypes';

export function StudioHeader({ workspace, create }: { workspace: HeaderModel; create: () => void }) {
  const { user, handleSignIn, handleSignOut, isEmbedMode, runWithUnsavedGuard, isSaving, handleSave, handleUndo } =
    workspace;

  const { history, draftTimeline, isDirty, changeHistory } = workspace.draft;

  const { isOwner } = workspace.access;

  const { projectMenuOpen, setProjectMenuOpen, setShowAbout, setShowHelp, setTimelinesModalMode, editing, openPanel } =
    workspace.ui;

  const { saveStatusText } = workspace.projects;

  return (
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
              aria-label={isDirty ? 'Сохранить' : user && isLocalOnlyTimeline(draftTimeline) ? 'В облако' : 'Сохранено'}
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
        {!isEmbedMode ? (
          <button
            className="project-trigger"
            type="button"
            aria-label={`Открыть список лент. Сейчас: ${draftTimeline.title}`}
            title="Мои ленты"
            onClick={() => setTimelinesModalMode('timelines')}
          >
            <span title={draftTimeline.title}>{draftTimeline.title}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        ) : (
          <span className="project-trigger project-title" title={draftTimeline.title}>
            <span>{draftTimeline.title}</span>
          </span>
        )}
      </div>
      <div className="account-menu-wrap">
        <button
          type="button"
          className="account-trigger"
          aria-label={isEmbedMode ? 'Меню ленты' : user ? 'Меню аккаунта и ленты' : 'Меню — войти или зарегистрироваться'}
          aria-expanded={projectMenuOpen}
          aria-controls={projectMenuOpen ? 'account-menu-content' : undefined}
          title={user?.displayName || user?.email || 'Меню'}
          onClick={() => setProjectMenuOpen(!projectMenuOpen)}
        >
          {isEmbedMode ? (
            <Menu aria-hidden="true" />
          ) : user ? (
            <span className="account-avatar" aria-hidden="true">
              {user.displayName?.trim().charAt(0).toUpperCase() || user.email?.charAt(0).toUpperCase() || 'U'}
              {user.photoURL && (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                  }}
                />
              )}
            </span>
          ) : (
            <UserRound aria-hidden="true" />
          )}
        </button>
        {projectMenuOpen && (
          <div
            className="pop-menu account-menu"
            id="account-menu-content"
            role="group"
            aria-label={isEmbedMode ? 'Меню ленты' : 'Меню аккаунта и ленты'}
            onClick={() => setProjectMenuOpen(false)}
          >
            {!isEmbedMode && (
              <div className="account-menu-identity">
                <strong>{user?.displayName || user?.email || 'Гостевой режим'}</strong>
                <span>{user ? user.email : 'Войдите, чтобы сохранять ленты в облаке'}</span>
              </div>
            )}
            <div className="account-menu-section">Лента</div>
            {!isEmbedMode && (
              <button type="button" onClick={() => setTimelinesModalMode('timelines')}>
                <FolderOpen />Мои ленты
              </button>
            )}
            {editing && isOwner && (
              <button type="button" onClick={() => openPanel('details')}>
                <FileText />Название и даты
              </button>
            )}
            {editing && isOwner && (
              <button type="button" onClick={() => openPanel('settings')}>
                <Settings />Настройки ленты
              </button>
            )}
            {editing && isDirty && (
              <button type="button" onClick={handleUndo}>
                <Undo2 />Сбросить все правки
              </button>
            )}
            <button type="button" onClick={() => setShowAbout(true)}>
              <Info />О ленте
            </button>
            <button type="button" onClick={() => setShowHelp(true)}>
              <CircleHelp />Справка
            </button>
            {!isEmbedMode && (
              <>
                <hr />
                <div className="account-menu-section">Аккаунт</div>
                <button type="button" onClick={() => (user ? setTimelinesModalMode('account') : void handleSignIn())}>
                  {user ? <UserRound /> : <LogIn />}
                  {user ? 'Мой аккаунт' : 'Войти / Регистрация'}
                </button>
                {user && (
                  <button type="button" onClick={() => runWithUnsavedGuard(handleSignOut)}>
                    <LogOut />Выйти
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
