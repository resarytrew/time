import type { DraftState } from './draft';
import type { TimelineData } from '../../types/timeline';
import { createDemoTimeline } from '../../data/demoTimeline';

export type ProjectEntry = TimelineData & { deleting?: boolean };

export function projectList(locals: TimelineData[], cloud: ProjectEntry[] = []): ProjectEntry[] {
  const demo = locals.find((t) => t.id === 'demo_space_history') ?? createDemoTimeline();
  const projects = new Map(cloud.map((t) => [t.id, t]));
  for (const t of locals) {
    if (t.ownerId === 'guest' && !projects.has(t.id)) projects.set(t.id, t);
  }
  projects.delete(demo.id);
  return [demo, ...projects.values()];
}

// Navigation has its own sequence: a second selection supersedes the first
// even if neither request has resolved and the session is still the same.
export function navigationRequests(snapshot: () => DraftState) {
  let generation = 0;
  return {
    invalidate() {
      generation++;
    },
    begin() {
      const request = ++generation;
      const initial = snapshot();
      const current = () =>
        request === generation &&
        snapshot().session === initial.session &&
        snapshot().savedTimeline.id === initial.savedTimeline.id;
      return {
        current,
        canReplace: () => current() && !snapshot().isDirty && snapshot().revision === initial.revision,
      };
    },
  };
}
