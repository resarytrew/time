import { z } from 'zod';
import { id } from './schemas';

const groupSchema = z
  .object({
    name: z.string().min(1).max(70),
    category: id.or(z.literal('')),
    from: z.int(),
    to: z.int(),
  })
  .refine((group) => group.from <= group.to);
export const lessonSchema = z
  .object({
    active: z.boolean(),
    locked: z.boolean(),
    review: z.boolean(),
    groups: z.record(id, groupSchema).refine((groups) => Object.keys(groups).length <= 30),
    assignments: z.record(id, id.or(z.literal(''))).refine((entries) => Object.keys(entries).length <= 200),
    focus: z.number().min(-2000000).max(2000000),
    zoom: z.number().min(1).max(100),
    signal: z.string().max(64),
  })
  .refine(
    ({ groups, assignments }) =>
      Object.values(assignments).every((group) => !group || Object.hasOwn(groups, group)),
    { path: ['assignments'] },
  );
export type Group = z.infer<typeof groupSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
export const emptyLesson: Lesson = {
  active: false,
  locked: false,
  review: false,
  groups: {},
  assignments: {},
  focus: 0,
  zoom: 1,
  signal: '',
};
