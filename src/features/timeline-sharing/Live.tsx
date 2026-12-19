import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  lazy,
  Suspense,
  type ReactNode,
} from 'react';
import { UsersRound, CloudOff, TriangleAlert, MousePointer2 } from 'lucide-react';
import { color, fields, type Peer } from './peers';
import { subscribeWhenReady } from '../../services/timelineService';
import type { useWorkspace } from '../../app/useWorkspace';
import { boardWidth } from '../timeline-explorer/boardGeometry';
import { pixelAt, timeAt, type TimeViewport } from '../../domain/time/TimeViewport';
import './live.css';

const TeamDialog = lazy(() => import('./TeamDialog'));
export type Workspace = ReturnType<typeof useWorkspace>;
interface LiveState {
  workspace: Workspace;
  peers: Peer[];
  publish(patch: Partial<Peer>): void;
  open(): void;
  highlight: string[];
  setHighlight(ids: string[]): void;
}
const Context = createContext<LiveState | null>(null);
export const useLive = () => useContext(Context);

export function LiveProvider({ workspace: w, children }: { workspace: Workspace; children: ReactNode }) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [opened, setOpen] = useState(false);
  const [highlight, setHighlight] = useState<string[]>([]);
  const { ui, user, shared, draft, showToast } = w;
  const id = draft.savedTimeline.id;
  const channel = useRef<{ publish(patch: Partial<Peer>): void } | null>(null);
  const publish = (patch: Partial<Peer>) => channel.current?.publish(patch);
  useEffect(() => {
    setPeers([]);
    setOpen(false);
    setHighlight([]);
    if (!shared || !user) return;
    const fail = () => showToast('Не удалось обновить список участников');
    // Preserve the current selection and viewport until the connection starts.
    const pending: Partial<Peer> = {};
    channel.current = { publish: (patch) => Object.assign(pending, patch) };
    const stop = subscribeWhenReady(
      import('./presence'),
      ({ presence }) => {
        const link = presence(user, id, setPeers, fail);
        channel.current = link;
        link.publish(pending);
        return link.stop;
      },
      fail,
    );
    return () => {
      channel.current = null;
      stop();
    };
  }, [user, id, shared, showToast]);
  const storyId = ui.editorOpen && ui.editing && ui.activeTab === 'stories' ? (ui.selectedStoryId ?? '') : '';
  useEffect(() => {
    publish({ storyId, field: '' });
  }, [shared, id, storyId]);
  useEffect(() => {
    publish({ center: ui.centerYear, zoom: ui.visibleTimeline.look.zoom });
  }, [shared, id, ui.centerYear, ui.visibleTimeline.look.zoom]);
  const marks = new Map(highlight.map((key) => [key, '#f59e0b']));
  for (const p of peers) if (p.storyId) marks.set(p.storyId, color(p.uid));
  const live = { workspace: w, peers, publish, open: () => setOpen(true), highlight, setHighlight };
  const enabled = shared || (draft.serverRevision !== null && w.access.canEdit);
  return (
    <Context.Provider value={enabled ? live : null}>
      {children}
      {enabled && marks.size > 0 && (
        <style>
          {[...marks]
            .filter(([key]) => /^[\w-]+$/.test(key))
            .map(
              ([key, c]) =>
                '[data-story-card][data-id="' +
                key +
                '"]{outline:3px solid ' +
                c +
                '!important;outline-offset:3px;border-radius:10px}',
            )
            .join('')}
        </style>
      )}
      {enabled && opened && (
        <Suspense fallback={null}>
          <TeamDialog live={live} close={() => setOpen(false)} />
        </Suspense>
      )}
      {!w.authDialogOpen && w.projects.invite && <Invitation w={w} />}
      {draft.isDirty && !w.access.canEdit && !w.room.locked && (
        <div className="live-alert">Нет прав на запись. Правки остались в черновике.</div>
      )}
    </Context.Provider>
  );
}

function Invitation({ w }: { w: Workspace }) {
  const { invite, closeInvite, handleJoinGroupTimeline } = w.projects;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!invite) return null;
  return (
    <div className="live-shade">
      <section className="team-dialog" role="dialog" aria-label="Приглашение">
        <h2>Присоединиться к ленте?</h2>
        <p>Владелец и участники увидят ваше имя и место работы на шкале.</p>
        {error && <p role="alert">{error}</p>}
        <div className="team-row">
          <button onClick={closeInvite}>Отмена</button>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              if (!w.user?.emailVerified) {
                void w.handleSignIn();
                return;
              }
              setBusy(true);
              const message = await handleJoinGroupTimeline(invite.id, invite.code);
              if (message) setError(message);
              else closeInvite();
              setBusy(false);
            }}
          >
            {w.user?.emailVerified ? 'Присоединиться' : 'Войти в аккаунт'}
          </button>
        </div>
      </section>
    </div>
  );
}

export function TeamButton({ inline = false }: { inline?: boolean } = {}) {
  const live = useLive();
  if (!live) return null;
  const { peers, workspace: w, highlight, setHighlight } = live;
  const { conflicts } = w.draft;
  const { room, sync } = w;
  const status = conflicts.length
    ? 'Выберите версию'
    : sync.error
      ? 'Ошибка синхронизации'
      : !sync.online
        ? 'Нет связи'
        : room.unassigned
          ? 'Ждём группу'
          : room.locked
            ? 'Пауза'
            : room.lesson.active
              ? 'Урок'
              : w.shared
                ? 'В сети'
                : 'История';
  if (inline)
    return (
      <button
        type="button"
        className="team-inline"
        onClick={live.open}
        aria-label={'Участники и история · ' + status}
      >
        {sync.error || conflicts.length ? <TriangleAlert size={16} /> : <UsersRound size={16} />}
        {sync.error || conflicts.length ? 'Проверить' : w.shared ? peers.length + 1 : 'История'}
      </button>
    );
  return (
    <div className="team-control">
      <button
        type="button"
        className="team-open"
        title={sync.error || 'Совместная работа и история'}
        onClick={live.open}
        aria-label={'Совместная работа и история. ' + status}
      >
        {conflicts.length || sync.error ? (
          <TriangleAlert color="#ffc778" />
        ) : !sync.online ? (
          <CloudOff />
        ) : peers.length ? (
          peers.slice(0, 4).map((p) => (
            <b key={p.uid} title={p.name} style={{ background: color(p.uid) }}>
              {p.name[0]}
            </b>
          ))
        ) : (
          <UsersRound />
        )}
        <span>
          {status}
          {w.shared && sync.online && !conflicts.length && !sync.error ? ' · ' + (peers.length + 1) : ''}
        </span>
      </button>
      {!!highlight.length && (
        <button className="team-open" onClick={() => setHighlight([])}>
          Снять подсветку
        </button>
      )}
    </div>
  );
}

export function Cursors({
  viewport,
  stage,
  width,
  board,
  mode,
}: {
  viewport: TimeViewport;
  stage: React.RefObject<HTMLDivElement | null>;
  width: number;
  board: boolean;
  mode: string;
}) {
  const live = useLive();
  const geometry = boardWidth(width);
  const offset = board ? geometry.labelWidth + geometry.pad : 0;
  const overlay = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el || !board || !live?.workspace.shared) return;
    const position = () => {
      const origin = el.getBoundingClientRect().top;
      const lanes = new Map(
        [...el.querySelectorAll<HTMLElement>('[data-lane]')].map((lane) => [lane.dataset.lane, lane]),
      );
      for (const cursor of overlay.current?.querySelectorAll<HTMLElement>('[data-peer-lane]') ?? []) {
        const lane = lanes.get(cursor.dataset.peerLane);
        if (lane)
          cursor.style.top =
            Math.max(12, Math.min(el.clientHeight - 44, lane.getBoundingClientRect().top - origin + 20)) +
            'px';
      }
    };
    position();
    el.addEventListener('scroll', position, true);
    return () => el.removeEventListener('scroll', position, true);
  }, [live, stage, board]);
  useEffect(() => {
    const el = stage.current;
    if (!el || !live?.workspace.shared) return;
    function move(e: PointerEvent) {
      const x = e.clientX - el!.getBoundingClientRect().left - offset;
      const lane = (e.target as Element).closest<HTMLElement>('[data-lane]')?.dataset.lane ?? '';
      const card = (e.target as Element).closest<HTMLElement>('[data-story-card]')?.dataset.id;
      const year =
        mode === '3d'
          ? (live!.workspace.draft.draftTimeline.stories.find((s) => s.id === card)?.sortKey ??
            viewport.center)
          : timeAt(viewport, x);
      live!.publish({ year, cursor: x >= 0 && x <= viewport.widthPx, lane });
    }
    const leave = () => live!.publish({ cursor: false });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [stage, viewport, offset, mode, live]);
  if (!live) return null;
  return (
    <div ref={overlay} className="live-cursors" aria-hidden>
      {live.peers
        .filter((p) => p.cursor && p.year >= viewport.start && p.year <= viewport.end)
        .map((p, i) => {
          const x = offset + pixelAt(viewport, p.year);
          return (
            <span
              key={p.uid}
              data-peer-lane={p.lane || undefined}
              style={{
                left: x,
                ...(mode === '3d' ? { bottom: 48 + (i % 4) * 25 } : { top: 25 + (i % 5) * 28 }),
                color: color(p.uid),
              }}
            >
              <MousePointer2 size={18} fill="currentColor" stroke="white" />
              <b style={{ background: color(p.uid), right: x > width - 125 ? 0 : undefined }}>{p.name}</b>
            </span>
          );
        })}
    </div>
  );
}

export function EditingPeers({ id }: { id: string }) {
  const live = useLive();
  return live?.peers
    .filter((p) => p.storyId === id)
    .map((p) => (
      <p className="text-xs font-semibold" key={p.uid} style={{ color: color(p.uid) }}>
        {p.name} {p.field ? 'редактирует ' + fields[p.field] : 'открыл карточку'}
      </p>
    ));
}
