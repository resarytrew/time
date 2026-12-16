import { editHistory, type EditHistory, type EditAction } from '../../utils/editHistory';
import type { TimelineData } from '../../types/timeline';
import { equal, mergeTimeline, takeRemote, type Conflict } from './merge';
import { assignCloudIdentity } from './projects';

export interface DraftState {
  history: EditHistory<TimelineData>;
  savedTimeline: TimelineData;
  serverRevision: number | null;
  session: number;
  revision: number;
  isDirty: boolean;
  conflicts: Conflict[];
}
export function openDraft(t: TimelineData, serverRevision: number | null = null, session = 0): DraftState {
  return {
    history: { past: [], current: t, future: [] },
    savedTimeline: t,
    serverRevision,
    session,
    revision: 0,
    isDirty: false,
    conflicts: [],
  };
}
export function editDraft(state: DraftState, action: EditAction<TimelineData>): DraftState {
  const history = editHistory(state.history, action);
  if (history === state.history) return state;
  return {
    ...state,
    history,
    revision: state.revision + 1,
    conflicts: action.type === 'reset' || equal(history.current, state.savedTimeline) ? [] : state.conflicts,
    isDirty: !equal(history.current, state.savedTimeline),
  };
}
// Acknowledgements advance only the submitted baseline. Rebind every undo/redo
// entry when a local project becomes a new cloud project.
export function acknowledgeSave(
  state: DraftState,
  sent: DraftState,
  saved: TimelineData,
  serverRevision: number | null,
): DraftState {
  if (state.session !== sent.session || state.serverRevision !== sent.serverRevision) return state;
  const rebind = (t: TimelineData) =>
    t === sent.history.current
      ? saved
      : t.id === saved.id
        ? t
        : assignCloudIdentity(t, saved.id, saved.ownerId, saved.ownerName);
  const history = editHistory(state.history, { type: 'view', update: rebind });
  return {
    ...state,
    history,
    savedTimeline: saved,
    serverRevision,
    isDirty: state.revision !== sent.revision && !equal(history.current, saved),
  };
}

export function receiveRemote(
  state: DraftState,
  remote: TimelineData,
  version: number,
  recover?: TimelineData,
): DraftState {
  if (remote.id !== state.savedTimeline.id || (!recover && version <= (state.serverRevision ?? -1))) return state;
  const baseline = state.savedTimeline;
  const { timeline, conflicts } = mergeTimeline(baseline, recover ?? state.history.current, remote);
  const rebase = (t: TimelineData) => mergeTimeline(baseline, t, remote, true).timeline;
  const pending = new Map<string, Conflict>();
  for (const c of state.conflicts) {
    const [kind, id, key] = c.path;
    function at(t: TimelineData) {
      const part = t[kind as keyof TimelineData];
      if (!id) return part;
      if (Array.isArray(part)) {
        const item = part.find((row) => row.id === id);
        return key ? (item as unknown as Record<string, unknown>)?.[key] : item;
      }
      return (part as unknown as Record<string, unknown>)[id];
    }
    const local = at(timeline),
      incoming = at(remote);
    if (!equal(local, incoming)) pending.set(c.path.join('/'), { ...c, local, remote: incoming });
  }
  for (const conflict of conflicts) pending.set(conflict.path.join('/'), conflict);
  const isDirty = !equal(timeline, remote);
  return {
    ...state,
    savedTimeline: remote,
    serverRevision: version,
    isDirty,
    conflicts: isDirty ? [...pending.values()] : [],
    history: { past: state.history.past.map(rebase), current: timeline, future: state.history.future.map(rebase) },
  };
}

export function resolveConflict(state: DraftState, conflict: Conflict, useRemote: boolean): DraftState {
  const next = useRemote ? editDraft(state, { type: 'edit', update: (t) => takeRemote(t, conflict) }) : state;
  return { ...next, revision: next.revision + 1, conflicts: next.conflicts.filter((c) => c !== conflict) };
}
