import { processLinkIssue } from '../../domain/timeline/processes';
import { z } from 'zod';
import { validDate, dateToDecimalYear, fromHistoricalYear } from '../../domain/time/calendar';
import type { TimelineData } from '../../types/timeline';
import { withAppAssetUrls } from '../../utils/assetPaths';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const format = z.enum(['auto', 'd MMMM yyyy', 'dd.MM.yyyy', 'MMMM yyyy', 'yyyy']);
const date = z
  .object({
    year: z.int(),
    era: z.enum(['AD', 'BC']),
    month: z.int().nullish(),
    day: z.int().nullish(),
    hour: z.int().nullish(),
    minute: z.int().nullish(),
    formatOverride: format.nullish(),
  })
  .refine(validDate);
const text = (max: number) => z.string().max(max).default('');
const url = text(1000).refine((value) => !value || /^(https?:\/\/|\/(?!\/))/i.test(value));
const media = z.object({
  id,
  type: z.enum(['image', 'video', 'audio']),
  url,
  caption: text(300),
  credit: text(160),
  index: z.number(),
});
const unique = (items: { id: string }[]) => new Set(items.map((item) => item.id)).size === items.length;
const story = z
  .object({
    id,
    title: z
      .string()
      .max(200)
      .refine((v) => !!v.trim()),
    intro: text(1200),
    body: text(12000),
    startDate: date,
    endDate: date.nullish().transform((v) => v ?? null),
    categoryId: text(128),
    processId: id.optional(),
    groupName: z.string().max(80).optional(),
    tags: z.array(z.string().max(40)).max(15).default([]),
    link: url,
    media: z.array(media).max(12).refine(unique).default([]),
  })
  .refine((s) => !s.endDate || dateToDecimalYear(s.startDate) <= dateToDecimalYear(s.endDate));
const category = z.object({ id, title: z.string().max(120), color, description: text(400) });
const historicalProcess = z.object({
  id,
  title: z.string().trim().min(1).max(160),
  description: text(4000),
  categoryId: z.union([id, z.literal('')]),
  startDate: date,
  endDate: date,
});
const period = z
  .object({ id, title: z.string().max(160), color, description: text(500), startDate: date, endDate: date })
  .refine((p) => dateToDecimalYear(p.startDate) <= dateToDecimalYear(p.endDate));
const look = z.object({
  viewMode: z.enum(['2d', '3d']),
  layout: z.enum(['categories', 'standard', 'colored', 'duration']),
  backgroundColor: color,
  backgroundImage: url,
  primaryColor: color,
  spacing: z.enum(['compact', 'normal', 'wide']),
  zoom: z.number().min(1).max(100),
  panel3dAngle: z.number().min(35).max(75),
  panel3dDepth: z.number().min(0.6).max(1.6),
});
const settings = z.object({
  language: z.enum(['ru', 'en']),
  fontFamily: z.enum(['manrope', 'editorial', 'mono']),
  dateFormat: format,
  showMinimap: z.boolean(),
  showZoomControls: z.boolean(),
  showSearch: z.boolean(),
  show3dButton: z.boolean(),
  classicEditor: z.boolean(),
});
const year = z.int().min(-1000000).max(100001);
const fields = {
  timeSystem: z.literal('astronomical-v1').optional(),
  title: z
    .string()
    .max(160)
    .refine((v) => !!v.trim()),
  intro: text(1000),
  about: text(5000),
  introImage: url,
  opensAt: z.enum(['first', 'last', 'start', 'today']),
  startYear: year,
  endYear: year,
  privacy: z.enum(['public', 'private', 'unlisted']),
  groupEditEnabled: z.boolean(),
  look,
  settings,
  categories: z.array(category).max(20).refine(unique),
  processes: z.array(historicalProcess).refine(unique).default([]),
  periods: z.array(period).max(30).refine(unique),
};
export const importSchema = z
  .object(fields)
  .partial()
  .extend({
    title: fields.title,
    look: look.partial().optional(),
    settings: settings.partial().optional(),
    stories: z.array(story).max(500).refine(unique),
  });
export const memberSchema = z.object({
  uid: id,
  role: z.literal('editor'),
  displayName: z.string().max(100),
  joinedWithCode: z.string().max(32),
  joinedAt: z.unknown().optional(),
});
const stored = z.object({
  ...fields,
  id,
  ownerId: id,
  ownerName: z.string().max(100),
  isDemo: z.boolean().optional(),
  stories: z
    .array(
      story.safeExtend({
        timelineId: id,
        authorId: id,
        textState: z
          .string()
          .max(400000)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/)
          .optional(),
      }),
    )
    .refine(unique),
});
export function decodeTimeline(input: unknown): TimelineData {
  const parsed = stored.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join('.') || 'timeline';
    throw new Error('Проверьте данные проекта в поле «' + field + '».');
  }
  const data = parsed.data;
  const convert = data.timeSystem ? (n: number) => n : fromHistoricalYear;
  const startYear = convert(data.startYear),
    endYear = convert(data.endYear);
  if (endYear <= startYear || data.stories.some((s) => s.timelineId !== data.id))
    throw new Error('Неверные границы или идентификатор проекта.');
  const timeline: TimelineData = {
    ...data,
    timeSystem: 'astronomical-v1',
    startYear,
    endYear,
    stories: data.stories.map((s) => ({ ...s, sortKey: dateToDecimalYear(s.startDate) })),
  };
  const issue = processLinkIssue(timeline);
  if (issue) throw new Error(issue.message);
  return withAppAssetUrls(timeline);
}
