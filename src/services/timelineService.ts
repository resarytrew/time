import type { ProjectWrite } from '../application/timeline/projects';
export {
  loadLocalTimelines,
  saveLocalTimeline,
  deleteLocalTimeline,
} from '../infrastructure/storage/localProjects';

export const loadCloud = () => import('./cloud');

export async function saveTimelineToFirestore(command: ProjectWrite) {
  return (await loadCloud()).saveTimelineToFirestore(command);
}

// An effect can unmount or change accounts while its module is in flight.
export function subscribeWhenReady<T>(
  module: Promise<T>,
  subscribe: (api: T) => () => void,
  failed: (error: unknown) => void,
) {
  let cancelled = false;
  let unsubscribe: (() => void) | undefined;
  void module
    .then((api) => {
      if (!cancelled) unsubscribe = subscribe(api);
    })
    .catch((error: unknown) => {
      if (!cancelled) failed(error);
    });
  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}
