import {yearLabel,yearDate} from '../domain/time/calendar';
import type { Category, Period, Story, TimelineData, TimelineLayoutMode } from '../types/timeline';
import { dateToDecimalYear, RUSSIAN_MONTHS_SHORT } from './dateUtils';

export interface AxisColumn {
  key: string;
  startYear: number;
  endYear: number;
  label: string;
  isMajor: boolean;
  leftPct: number;
  widthPct: number;
  isOdd: boolean;
}

export interface PositionedStory {
  story: Story;
  startDecimal: number;
  endDecimal: number | null;
  xPct: number; // 0..100 inside viewport
  endXPct: number | null;
  lane: number; // 0-based vertical row
  categoryColor: string;
  categoryTitle: string;
}

export interface Positioned3DCard {
  story: Story;
  depthRatio: number; // 0 = foreground (active center), 1 = far horizon
  scale: number;
  opacity: number;
  translateY: number; // px from horizon
  translateX: number; // px offset from center
  zIndex: number;
  categoryColor: string;
  categoryTitle: string;
}

/**
 * Computes how many years are visible across the main viewport based on
 * total timeline span and zoom level (1 = widest view, 100 = closest zoom).
 */
export function computeVisibleSpan(totalSpanYears: number, zoom: number): number {
  const safeTotal = Math.max(1, totalSpanYears);
  const clampedZoom = Math.max(1, Math.min(100, zoom));
  // Exponential zoom curve: zoom 1 => ~100% of span, zoom 50 => ~12% of span, zoom 100 => ~0.6 years
  const minSpan = Math.min(0.6, safeTotal * 0.15);
  const maxSpan = safeTotal * 1.05;
  const t = (clampedZoom - 1) / 99;
  const span = maxSpan * Math.pow(minSpan / maxSpan, t);
  return Math.max(minSpan, Math.min(maxSpan, span));
}

/**
 * Generates vertical zebra-striped columns & bottom tick labels matching the Tiki-Toki aesthetic.
 */
export function buildAxisColumns(
  viewStart: number,
  viewEnd: number,
  maxColumns = 16
): AxisColumn[] {
  const span = Math.max(0.05, viewEnd - viewStart);
  const safeMaxCols = Math.max(4, Math.min(20, maxColumns));

  // Pick a clean step so columns stay comfortably wide and never truncate years
  const candidateSteps = [
    1 / 12, // 1 month
    2 / 12, // 2 months (Jan, Mar, May, Jul, Sep, Nov like screenshot!)
    3 / 12, // quarterly
    6 / 12, // semi-annual
    1,      // 1 year
    2,
    5,
    10,
    25,
    50,
    100,
    250,
    500,
    1000,
  ];

  let step = Math.max(1000, 10 ** Math.ceil(Math.log10(span / safeMaxCols)));
  for (const s of candidateSteps) {
    const count = span / s;
    if (count <= safeMaxCols) {
      step = s;
      break;
    }
  }

  const firstIndex = Math.floor(viewStart / step) - 1;
  const lastIndex = Math.ceil(viewEnd / step) + 1;
  const columns: AxisColumn[] = [];

  const boundary = (index: number) => {
    if (step >= 1) return index * step;
    const month = Math.round(index * step * 12);
    return dateToDecimalYear({ ...yearDate(Math.floor(month / 12)), month: ((month % 12) + 12) % 12 + 1 });
  };
  for (let idx = firstIndex; idx <= lastIndex; idx++) {
    const colStart = boundary(idx);
    const colEnd = boundary(idx + 1);
    const leftPct = ((colStart - viewStart) / span) * 100;
    const widthPct = ((colEnd - colStart) / span) * 100;

    if (leftPct + widthPct < -10 || leftPct > 110) continue;

    let label: string;
    let isMajor: boolean;

    if (step < 1) {
      const yearInt = Math.floor(colStart + 1e-6);
      const monthIdx = ((Math.round(idx * step * 12) % 12) + 12) % 12;
      if (monthIdx === 0) {
        label = yearLabel(yearInt);
        isMajor = true;
      } else {
        label = RUSSIAN_MONTHS_SHORT[monthIdx] ?? '';
        isMajor = false;
      }
    } else {
      const yearInt = Math.round(colStart);
      label = yearLabel(yearInt);
      isMajor = yearInt % (step * 5) === 0 || step >= 10;
    }

    columns.push({
      key: `${idx}_${step.toFixed(4)}`,
      startYear: colStart,
      endYear: colEnd,
      label,
      isMajor,
      leftPct,
      widthPct,
      isOdd: Math.abs(idx) % 2 === 1,
    });
  }

  return columns;
}

/**
 * Computes collision-free story placement along horizontal viewport percentages
 * for Standard, Category Bands, Colored Cards, and Duration layouts.
 */
export function layoutStories2D(
  stories: Story[],
  categories: Category[],
  viewStart: number,
  viewEnd: number,
  layout: TimelineLayoutMode,
  spacing: 'compact' | 'normal' | 'wide',
  primaryColor: string,
  stageWidthPx = 1000
): PositionedStory[] {
  const span = Math.max(0.05, viewEnd - viewStart);
  const catMap = new Map(categories.map((c, i) => [c.id, { cat: c, idx: i }]));

  const sorted = [...stories].sort((a, b) => a.sortKey - b.sortKey);
  const safeWidth = Math.max(280, stageWidthPx);
  const cardPx = safeWidth < 520 ? 216 : 254;
  const paddingPx = spacing === 'compact' ? 10 : spacing === 'wide' ? 36 : 20;
  // Minimum horizontal center-to-center distance in % so two cards in the same lane NEVER touch
  const minGapPct = ((cardPx + paddingPx) / safeWidth) * 100;
  const maxLanes = layout === 'categories' ? Math.max(1, categories.length) : 0;

  // Track last occupied center xPct per lane for greedy collision avoidance
  const laneLastCenter: number[] = Array(maxLanes).fill(-999);
  const result: PositionedStory[] = [];

  for (const story of sorted) {
    const startDec = dateToDecimalYear(story.startDate);
    const endDec = story.endDate ? dateToDecimalYear(story.endDate) : null;
    const anchor = ((startDec - viewStart) / span) * 100;
    const xPct = Math.max(134 / safeWidth * 100, Math.min(100-134 / safeWidth * 100, anchor));
    const endXPct = endDec !== null ? ((endDec - viewStart) / span) * 100 : null;

    if (anchor > 100 || (anchor < 0 && (endXPct === null || endXPct < 0))) continue;

    const catInfo = catMap.get(story.categoryId);
    const categoryColor = catInfo?.cat.color ?? primaryColor;
    const categoryTitle = catInfo?.cat.title ?? 'Без категории';

    let chosenLane: number;
    if (layout === 'categories') {
      chosenLane = catInfo ? catInfo.idx : 0;
    } else {
      const free = laneLastCenter.findIndex(right => xPct - right >= minGapPct);
      chosenLane = free < 0 ? laneLastCenter.length : free;
      laneLastCenter[chosenLane] = xPct;
    }

    result.push({
      story,
      startDecimal: startDec,
      endDecimal: endDec,
      xPct,
      endXPct,
      lane: chosenLane,
      categoryColor,
      categoryTitle,
    });
  }

  return result;
}

/**
 * Builds a perspective gallery around the nearest event.

 */
export function layoutStories3D(
  stories: Story[],
  categories: Category[],
  centerYear: number,
  visibleSpanYears: number,
  primaryColor: string,
  depthScale = 1
): Positioned3DCard[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const sorted = [...stories].sort((a, b) => a.sortKey - b.sortKey);
  // Use discrete neighbour positions so nearby launches never share a slot.
  const cards: Positioned3DCard[] = [];
  let closest = 0, distance = Infinity;
  sorted.forEach((story, index) => {
    const delta = Math.abs(story.sortKey - centerYear);
    if (delta < distance) {
      closest = index;
      distance = delta;
    }
  });
  sorted.forEach((story, index) => {
    const slot = index - closest;
    const d = Math.abs(slot);
    if (d > 2 || Math.abs(story.sortKey-centerYear) > visibleSpanYears * .55) return;
    const cat = catMap.get(story.categoryId);
    cards.push({
      story, depthRatio: d / 2,
      scale: 1 / (1 + d * .25 * depthScale),
      opacity: 1 - d * .16,
      translateY: -d * 16,
      translateX: Math.sign(slot) * (d === 0 ? 0 : d === 1 ? 340 : 575),
      zIndex: 10 - d,
      categoryColor: cat?.color ?? primaryColor,
      categoryTitle: cat?.title ?? 'Без категории',
    });
  });

  return cards.sort((a, b) => a.zIndex - b.zIndex);
}

/**
 * Finds the active Period covering centerYear (for top-left Period banner).
 */
export function getActivePeriod(periods: Period[], centerYear: number): Period | null {
  for (const period of periods) {
    const s = dateToDecimalYear(period.startDate);
    const e = dateToDecimalYear(period.endDate);
    if (centerYear >= Math.min(s, e) && centerYear <= Math.max(s, e)) {
      return period;
    }
  }
  return null;
}

/**
 * Generates clean CSV text of timeline stories for Export.
 * Uses semicolon delimiter for better compatibility with RU Excel locale.
 */
export function exportTimelineToCsv(timeline: TimelineData): string {
  const catMap = new Map(timeline.categories.map((c) => [c.id, c.title]));
  const processes = new Map(timeline.processes.map(p => [p.id, p.title]));
  const header = [
    'Заголовок',
    'Год начала',
    'Месяц начала',
    'День начала',
    'Эра начала',
    'Год окончания',
    'Месяц окончания',
    'День окончания',
    'Эра окончания',
    'Категория',
    'Введение',
    'Подробный текст',
    'Ссылка',
    'Теги',
    ...(processes.size ? ['Процесс', 'ID процесса'] : []),
  ];
  const escapeCsv = (val: string | number | null | undefined): string => {
    const s = String(val ?? '');
    if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const rows = [...timeline.stories]
    .sort((a, b) => a.sortKey - b.sortKey)
    .map((story) => [
      story.title,
      story.startDate.year,
      story.startDate.month ?? '',
      story.startDate.day ?? '',
      story.startDate.era === 'BC' ? 'до н.э.' : 'н.э.',
      story.endDate?.year ?? '',
      story.endDate?.month ?? '',
      story.endDate?.day ?? '',
      story.endDate ? (story.endDate.era === 'BC' ? 'до н.э.' : 'н.э.') : '',
      catMap.get(story.categoryId) ?? '',
      story.intro,
      story.body,
      story.link,
      story.tags.join('; '),
      ...(processes.size ? [processes.get(story.processId ?? '') ?? '', story.processId ?? ''] : []),
    ].map(escapeCsv).join(';'));

  return '\uFEFF' + [header.join(';'), ...rows].join('\n');
}
