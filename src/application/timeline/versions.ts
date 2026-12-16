import type { Story, TimelineData } from '../../types/timeline';
import { equal } from './merge';
import { decodeTimeline } from '../../infrastructure/validation/timelineSchema';

type Change<T> = { id: string; before?: T; after?: T };
export function changes<T extends { id: string }>(before: T[], after: T[]): Change<T>[] {
  const prev = new Map(before.map((row) => [row.id, row]));
  const next = new Map(after.map((row) => [row.id, row]));
  return [...new Set([...prev.keys(), ...next.keys()])]
    .filter((id) => !equal(prev.get(id), next.get(id)))
    .map((id) => ({ id, before: prev.get(id), after: next.get(id) }));
}
export function metadata(t: TimelineData) {
  return { ...t, stories: undefined, processes: undefined };
}

export function versionDelta(base: TimelineData, t: TimelineData) {
  const before = metadata(base),
    after = metadata(t);
  const meta = Object.keys(before).filter(
    (k) => !equal(before[k as keyof typeof before], after[k as keyof typeof after]),
  );
  return {
    stories: changes(base.stories, t.stories),
    processes: changes(base.processes, t.processes),
    meta: Object.fromEntries(meta.map((k) => [k, before[k as keyof typeof before]])),
  };
}

function revert<T extends { id: string }>(rows: T[], delta: Change<T>[]) {
  const map = new Map(rows.map((row) => [row.id, row]));
  for (const change of delta) {
    if (change.before) map.set(change.id, change.before);
    else map.delete(change.id);
  }
  return [...map.values()];
}

// Restore only affected objects. Never take identity or sharing policy from history.
export function revertVersion(t: TimelineData, delta: ReturnType<typeof versionDelta>) {
  const stories = revert<Story>(t.stories, delta.stories).map((story) => {
    const current = t.stories.find((s) => s.id === story.id);
    return { ...story, authorId: current?.authorId ?? story.authorId, textState: current?.textState };
  });
  return decodeTimeline({
    ...t,
    ...delta.meta,
    id: t.id,
    ownerId: t.ownerId,
    ownerName: t.ownerName,
    timeSystem: t.timeSystem,
    privacy: t.privacy,
    groupEditEnabled: t.groupEditEnabled,
    isDemo: false,
    stories,
    processes: revert(t.processes, delta.processes),
  });
}
