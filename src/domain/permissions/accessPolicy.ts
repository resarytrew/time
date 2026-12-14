import type { TimelineData } from '../../types/timeline';
export interface TimelineAccess {
  isOwner: boolean;
  canEdit: boolean;
  canEditTimelineMeta: boolean;
}
export function isLocalOnlyTimeline(t: TimelineData) {
  return !!(t.isDemo || t.ownerId === 'guest' || t.ownerId === 'demo');
}
export function getAccess(
  t: TimelineData,
  user: { uid: string; emailVerified: boolean } | null,
  embed: boolean,
  role: 'editor' | null = null,
): TimelineAccess {
  const local = isLocalOnlyTimeline(t);
  const isOwner = local || t.ownerId === user?.uid;
  const enabled = !embed && (local || !!user?.emailVerified);
  return {
    isOwner,
    canEdit: enabled && (isOwner || (!!user && t.groupEditEnabled && role === 'editor')),
    canEditTimelineMeta: enabled && isOwner,
  };
}
