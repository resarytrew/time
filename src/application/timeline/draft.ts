import { editHistory, type EditHistory, type EditAction } from '../../utils/editHistory';
import type { TimelineData } from '../../types/timeline';
import { currentConflicts, equal, mergeTimeline, takeRemote, type Conflict } from './merge';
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
  const isDirty = !equal(history.current, state.savedTimeline);
  return {
    ...state,
    history,
    revision: state.revision + 1,
    conflicts:
      action.type === 'reset' || !isDirty
        ? []
        : currentConflicts(state.conflicts, history.current, state.savedTimeline),
    isDirty,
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
  version: number | null,
  recover?: TimelineData,
): DraftState {
  if (
    remote.id !== state.savedTimeline.id ||
    (!recover && (version === null || version <= (state.serverRevision ?? -1)))
  )
    return state;
  const baseline = state.savedTimeline;
  const { timeline, conflicts } = mergeTimeline(baseline, recover ?? state.history.current, remote);
  const rebase = (t: TimelineData) => mergeTimeline(baseline, t, remote, true).timeline;
  const isDirty = !equal(timeline, remote);
  return {
    ...state,
    savedTimeline: remote,
    serverRevision: version,
    isDirty,
    conflicts: isDirty ? currentConflicts([...state.conflicts, ...conflicts], timeline, remote) : [],
    history: {
      past: state.history.past.map(rebase),
      current: timeline,
      future: state.history.future.map(rebase),
    },
  };
}

export function resolveConflict(state: DraftState, conflict: Conflict, useRemote: boolean): DraftState {
  if (!state.conflicts.includes(conflict)) return state;
  const next = useRemote ? editDraft(state, { type: 'edit', update: (t) => takeRemote(t, conflict) }) : state;
  return {
    ...next,
    revision: state.revision + 1,
    conflicts: next.conflicts.filter((c) => c.path.join('/') !== conflict.path.join('/')),
  };
}
