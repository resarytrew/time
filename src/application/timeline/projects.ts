import { validateTimeline } from '../../domain/timeline/timelineValidation';
import type { TimelineData, Story } from '../../types/timeline';
import { createBlankTimeline } from '../../data/demoTimeline';
import { isLocalOnlyTimeline } from '../../domain/permissions/accessPolicy';
export interface Actor {
  uid: string;
  displayName: string | null;
  email: string | null;
}
export interface TimelineSnapshot {
  timeline: TimelineData;
  revision: number;
}
export class RevisionConflict extends Error {
  constructor() {
    super(
      'Проект уже изменён в облаке. Черновик сохранён в редакторе. Экспортируйте его в JSON и откройте актуальную версию перед повторным сохранением.',
    );
  }
}
export class InvalidTimeline extends Error {
  constructor(readonly issue: NonNullable<ReturnType<typeof validateTimeline>>) {
    super(issue.message);
  }
}
export interface ProjectStorage {
  saveLocalTimeline: (timeline: TimelineData) => void;
  saveTimelineToFirestore: (
    timeline: TimelineData,
    previous: Story[],
    actor: Actor,
    groupOnly: boolean,
    revision: number | null,
    previousProcesses: TimelineData['processes'],
  ) => Promise<TimelineSnapshot>;
}
export function createTimeline(user: Actor | null, title: string, startYear: number, endYear: number) {
  return {
    ...createBlankTimeline(user?.uid || 'guest', user?.displayName || user?.email?.split('@')[0] || 'Гость', title),
    startYear,
    endYear,
  };
}
export function assignCloudIdentity(t: TimelineData, id: string, ownerId: string, ownerName: string): TimelineData {
  return {
    ...t,
    id,
    ownerId,
    ownerName,
    isDemo: false,
    stories: t.stories.map((s) => ({ ...s, timelineId: id, authorId: ownerId })),
  };
}
export async function saveTimeline(
  storage: ProjectStorage,
  t: TimelineData,
  baseline: TimelineData,
  user: Actor | null,
  revision: number | null,
) {
  const issue = validateTimeline(t);
  if (issue) throw new InvalidTimeline(issue);
  if (!user) {
    if (!isLocalOnlyTimeline(t)) throw new Error('Войдите в аккаунт для сохранения.');
    storage.saveLocalTimeline(t);
    return { timeline: t, revision: null };
  }
  const local = isLocalOnlyTimeline(t);
  const target = local
    ? assignCloudIdentity(
        t,
        'tl_' + crypto.randomUUID(),
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Автор',
      )
    : t;
  return storage.saveTimelineToFirestore(
    target,
    local ? [] : baseline.stories,
    user,
    target.ownerId !== user.uid,
    local ? null : revision,
    local ? [] : baseline.processes,
  );
}

export async function openProject(load: (id: string) => Promise<TimelineSnapshot | null>, id: string) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return null;
  const result = await load(id);
  if (result && result.timeline.id !== id) throw new Error('В ответе получена другая шкала.');
  return result;
}
