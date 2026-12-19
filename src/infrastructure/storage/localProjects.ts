import { equal } from '../../application/timeline/merge';
import { decodeTimeline } from '../validation/timelineSchema';
import type { TimelineData } from '../../types/timeline';

const KEY = 'lenta_local_timelines_v1';

function entries(): unknown[] {
  let value: unknown;
  try {
    value = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    throw Error('Не удалось прочитать локальные ленты. Скачайте копию проекта в JSON.');
  }
  if (!Array.isArray(value)) throw new Error('Локальное хранилище повреждено.');
  return value;
}
function hasId(item: unknown, id: string) {
  return !!item && typeof item === 'object' && 'id' in item && item.id === id;
}

export function loadLocalTimelines() {
  const result = new Map<string, TimelineData>();
  try {
    for (const item of entries()) {
      try {
        const project = decodeTimeline(item);
        if (!result.has(project.id)) result.set(project.id, project);
      } catch {
        continue;
      }
    }
  } catch {
    return [];
  }
  return [...result.values()];
}
// Leave unrelated entries intact, even ones written by an incompatible version.
export function saveLocalTimeline(project: TimelineData, baseline?: TimelineData) {
  const data = decodeTimeline(project);
  const list = entries();
  const index = list.findIndex((item) => hasId(item, project.id));
  if (baseline) {
    if (index < 0 && !baseline.isDemo)
      throw Error('Лента удалена в другой вкладке. Скачайте копию проекта в JSON.');
    if (index >= 0 && !equal(decodeTimeline(list[index]), decodeTimeline(baseline))) {
      throw Error(
        'Лента изменилась в другой вкладке. Скачайте JSON или перезагрузите страницу для сверки правок.',
      );
    }
  }
  if (index < 0) list.unshift(data);
  else list[index] = data;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    throw new Error('Браузеру не хватает места для сохранения. Скачайте копию проекта в JSON.');
  }
}
export function deleteLocalTimeline(id: string) {
  const rest = entries().filter((item) => !hasId(item, id));
  localStorage.setItem(KEY, JSON.stringify(rest));
}
