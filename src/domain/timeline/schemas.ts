import { z } from 'zod';
import { validDate, dateToDecimalYear } from '../time/calendar';

export const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
// Previously issued invitations had a four-character minimum.
export const invitationCode = z.string().min(4).max(32);
export const newInvitationCode = z.string().trim().min(6).max(32);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const format = z.enum(['auto', 'd MMMM yyyy', 'dd.MM.yyyy', 'MMMM yyyy', 'yyyy']);
const dateInput = z.object({
  year: z.int(),
  era: z.enum(['AD', 'BC']),
  month: z.int().nullish(),
  day: z.int().nullish(),
  hour: z.int().nullish(),
  minute: z.int().nullish(),
  formatOverride: format.nullish(),
});
const date = dateInput.refine(validDate);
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
const storyInput = z.object({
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
});
const story = storyInput.refine(
  (s) => !s.endDate || dateToDecimalYear(s.startDate) <= dateToDecimalYear(s.endDate),
);
export const proposedStory = story.safeExtend({ timelineId: id, authorId: id });
const category = z.object({ id, title: z.string().max(120), color, description: text(400) });
const historicalProcess = z.object({
  id,
  title: z.string().trim().min(1).max(160),
  description: text(4000),
  categoryId: z.union([id, z.literal('')]),
  startDate: date,
  endDate: date,
});
const periodInput = z.object({
  id,
  title: z.string().max(160),
  color,
  description: text(500),
  startDate: date,
  endDate: date,
});
const period = periodInput.refine((p) => dateToDecimalYear(p.startDate) <= dateToDecimalYear(p.endDate));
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
// Versioned backups must round-trip every saved project, including large timelines.
export const backupSchema = importSchema.extend({ stories: z.array(story).refine(unique) });
export const stored = z.object({
  ...fields,
  id,
  ownerId: id,
  ownerName: z
    .string()
    .max(100)
    .transform((name) => name.trim() || 'Автор'),
  isDemo: z.boolean().optional(),
  stories: z
    .array(
      proposedStory.safeExtend({
        textState: z
          .string()
          .max(400000)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/)
          .optional(),
      }),
    )
    .refine(unique),
});
// An edit may contain an empty title, an unfinished date or a partially typed URL.
// Structural validation still applies before any component consumes a recovered draft.
export const draftSchema = stored.extend({
  title: z.string(),
  intro: z.string(),
  about: z.string(),
  introImage: z.string(),
  startYear: z.number(),
  endYear: z.number(),
  categories: z
    .array(category.extend({ title: z.string(), description: z.string().optional() }))
    .refine(unique),
  look: look.extend({ backgroundImage: z.string() }),
  processes: z
    .array(
      historicalProcess.extend({
        title: z.string(),
        description: z.string().default(''),
        startDate: dateInput,
        endDate: dateInput,
      }),
    )
    .refine(unique),
  periods: z
    .array(
      periodInput.extend({
        title: z.string(),
        description: z.string().optional(),
        startDate: dateInput,
        endDate: dateInput,
      }),
    )
    .refine(unique),
  stories: z
    .array(
      storyInput.extend({
        tags: z.array(z.string()),
        groupName: z.string().optional(),
        title: z.string(),
        intro: z.string(),
        body: z.string(),
        startDate: dateInput,
        endDate: dateInput.nullable(),
        timelineId: id,
        authorId: id,
        textState: z.string().optional(),
        sortKey: z.number(),
        link: z.string(),
        media: z
          .array(media.extend({ url: z.string(), caption: z.string(), credit: z.string().optional() }))
          .refine(unique),
      }),
    )
    .refine(unique),
});
