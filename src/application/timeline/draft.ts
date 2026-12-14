import { editHistory, type EditHistory, type EditAction } from '../../utils/editHistory';
import type { TimelineData } from '../../types/timeline';
import { assignCloudIdentity } from './projects';

export interface DraftState {
  history: EditHistory<TimelineData>;
  savedTimeline: TimelineData;
  serverRevision: number | null;
  session: number;
  revision: number;
  isDirty: boolean;
}
export function openDraft(t: TimelineData, serverRevision: number | null = null, session = 0): DraftState {
  return {
    history: { past: [], current: t, future: [] },
    savedTimeline: t,
    serverRevision,
    session,
    revision: 0,
    isDirty: false,
  };
}
export function editDraft(state: DraftState, action: EditAction<TimelineData>): DraftState {
  const history = editHistory(state.history, action);
  if (history === state.history) return state;
  return {
    ...state,
    history,
    revision: state.revision + 1,
    isDirty: JSON.stringify(history.current) !== JSON.stringify(state.savedTimeline),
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
    isDirty: state.revision !== sent.revision && JSON.stringify(history.current) !== JSON.stringify(saved),
  };
}
