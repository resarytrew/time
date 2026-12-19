import { dateToDecimalYear } from '../../domain/time/calendar';
import type { Story } from '../../types/timeline';
import { editedDoc, encodeText, textFields } from '../../application/timeline/sharedText';
import { versionDelta } from '../../application/timeline/versions';
import { stored } from '../../domain/timeline/schemas';
import { toPortableAssetUrl } from '../../utils/assetPaths';
import { decodeTimeline } from '../validation/timelineSchema';
import type { ProjectWrite } from '../../application/timeline/projects';

function portableStory(story: Story, authorId: string) {
  // Preserve the document shape of older cards, omitting optional fields
  // that have no value. Removals are handled explicitly by the transaction.
  const { processId, groupName, ...data } = story;
  delete data.textState;
  return {
    ...data,
    authorId,
    ...(processId ? { processId } : {}),
    ...(groupName !== undefined ? { groupName } : {}),
    media: story.media.map((item) => ({ ...item, url: toPortableAssetUrl(item.url) })),
  };
}

export function prepareWrite({ timeline, actor, baseline }: ProjectWrite) {
  const clean = stored.parse(timeline);
  const { stories: inputs, processes, ...data } = clean;
  delete data.isDemo;
  const groupOnly = actor.uid !== timeline.ownerId;
  if (baseline && (timeline.id !== baseline.id || timeline.ownerId !== baseline.ownerId))
    throw Error('Проект изменился. Откройте ленту заново.');
  const before = new Map(baseline?.stories.map((s) => [s.id, s]));
  const stories = inputs.map((card) => {
    const s = { ...card, sortKey: dateToDecimalYear(card.startDate) };
    const prior = before.get(s.id);
    const payload = portableStory(s, prior?.authorId || actor.uid);
    let textState = prior?.textState;
    if (s.textState !== textState || (prior && textFields.some((k) => s[k] !== prior[k]))) {
      const shared = editedDoc(prior ?? s, s);
      textState = encodeText(shared);
      shared.destroy();
    }
    return textState ? { ...payload, textState } : payload;
  });
  const meta = {
    ...data,
    timeSystem: 'astronomical-v1',
    introImage: toPortableAssetUrl(data.introImage),
    look: { ...data.look, backgroundImage: toPortableAssetUrl(data.look.backgroundImage) },
  };
  const patch = groupOnly ? { categories: meta.categories, periods: meta.periods } : meta;
  const saved = decodeTimeline({ ...baseline, ...patch, stories, processes, isDemo: false });
  // Derive writes and the undo log from the same normalized snapshot.
  const delta = versionDelta(baseline ?? { ...saved, stories: [], processes: [] }, saved);
  const history = baseline && prepareHistory(delta);
  const payloads = new Map(stories.map((s) => [s.id, s]));
  const cards = delta.stories.map(({ id, before, after }) => {
    const story = payloads.get(id);
    if (after && !story) throw Error('Отсутствует событие для записи.');
    return { id, before, story };
  });
  // Independent cards use document preconditions without locking the parent.
  const cardsOnly =
    !!baseline &&
    cards.length > 0 &&
    cards.length <= 50 &&
    Object.keys(delta.meta).length === 0 &&
    delta.processes.length === 0;
  return { cards, processChanges: delta.processes, cardsOnly, meta, patch, saved, history };
}

function prepareHistory(delta: ReturnType<typeof versionDelta>) {
  const content = JSON.stringify(delta, (k, v) => (k === 'textState' || k === 'after' ? undefined : v));
  const parts = content.match(/[\s\S]{1,180000}/gu) ?? [];
  const first = delta.stories[0] ?? delta.processes[0];
  const summary = first ? first.after?.title || first.before?.title || 'Событие' : 'Настройки ленты';

  return { parts, summary: summary.slice(0, 200), storyIds: delta.stories.map((c) => c.id).slice(0, 500) };
}
