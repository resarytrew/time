import { z } from 'zod';
import { id } from '../../domain/timeline/schemas';

export const peerSchema = z.object({
  uid: id,
  name: z.string().min(1).max(80),
  storyId: id.or(z.literal('')),
  field: z.enum(['', 'title', 'intro', 'body', 'date', 'category', 'other']),
  year: z.number().min(-2000000).max(2000000),
  center: z.number().min(-2000000).max(2000000),
  zoom: z.number().min(1).max(100),
  cursor: z.boolean(),
  lane: z.string().max(128),
});
export type Peer = z.infer<typeof peerSchema>;
export const fields = {
  title: 'заголовок',
  intro: 'введение',
  body: 'описание',
  date: 'дату',
  category: 'категорию',
  other: 'событие',
  '': 'событие',
};
export function color(uid: string) {
  let hash = 0;
  for (const char of uid) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return 'hsl(' + Math.abs((hash * 137) % 360) + ' 73% 44%)';
}
