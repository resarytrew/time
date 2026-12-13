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

  let step = candidateSteps[candidateSteps.length - 1];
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

  for (let idx = firstIndex; idx <= lastIndex; idx++) {
    const colStart = idx * step;
    const colEnd = (idx + 1) * step;
    const leftPct = ((colStart - viewStart) / span) * 100;
    const widthPct = ((colEnd - colStart) / span) * 100;

    if (leftPct + widthPct < -10 || leftPct > 110) continue;

    let label = '';
    let isMajor = false;

    if (step < 1) {
      const yearInt = Math.floor(colStart + 1e-6);
      const frac = colStart - yearInt;
      const monthIdx = Math.round(frac * 12) % 12;
      if (monthIdx === 0) {
        label = yearInt < 0 ? `${Math.abs(yearInt)} до н.э.` : `${yearInt}`;
        isMajor = true;
      } else {
        label = RUSSIAN_MONTHS_SHORT[monthIdx] ?? '';
        isMajor = false;
      }
    } else {
      const yearInt = Math.round(colStart);
      label = yearInt < 0 ? `${Math.abs(yearInt)} до н.э.` : `${yearInt}`;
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
  const maxLanes = layout === 'categories' ? Math.max(1, categories.length) : 4;

  // Track last occupied center xPct per lane for greedy collision avoidance
  const laneLastCenter: number[] = Array(maxLanes).fill(-999);
  const result: PositionedStory[] = [];

  for (const story of sorted) {
    const startDec = dateToDecimalYear(story.startDate);
    const endDec = story.endDate ? dateToDecimalYear(story.endDate) : null;
    const xPct = ((startDec - viewStart) / span) * 100;
    const endXPct = endDec !== null ? ((endDec - viewStart) / span) * 100 : null;

    // Keep slightly off-screen cards for smooth panning transitions
    if (xPct < -35 && (endXPct === null || endXPct < -10)) continue;
    if (xPct > 135) continue;

    const catInfo = catMap.get(story.categoryId);
    const categoryColor = catInfo?.cat.color ?? primaryColor;
    const categoryTitle = catInfo?.cat.title ?? 'Без категории';

    let chosenLane = 0;
    if (layout === 'categories') {
      chosenLane = catInfo ? catInfo.idx : 0;
    } else {
      let bestLane = 0;
      let smallestEdge = Infinity;
      let placed = false;
      for (let lane = 0; lane < maxLanes; lane++) {
        if (xPct - laneLastCenter[lane] >= minGapPct) {
          chosenLane = lane;
          placed = true;
          break;
        }
        if (laneLastCenter[lane] < smallestEdge) {
          smallestEdge = laneLastCenter[lane];
          bestLane = lane;
        }
      }
      if (!placed) chosenLane = bestLane;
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
 * Computes 3D perspective corridor placement for stories relative to the current centerYear.
 * Stories close to centerYear appear large in the foreground; future stories recede along the Z axis.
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
  const windowForward = visibleSpanYears * 1.45 * depthScale;
  const windowBehind = visibleSpanYears * 0.08;

  const cards: Positioned3DCard[] = [];
  sorted.forEach((story, idx) => {
    const startDec = dateToDecimalYear(story.startDate);
    const delta = startDec - centerYear;
    if (delta < -windowBehind || delta > windowForward) return;

    const depthRatio = Math.max(0, Math.min(1, delta / Math.max(0.5, windowForward)));
    const scale = Math.max(0.36, 1.04 - depthRatio * 0.64);
    const opacity =
      delta < 0
        ? Math.max(0.25, 1 + (delta / Math.max(0.1, windowBehind)) * 0.75)
        : Math.max(0.24, 1 - depthRatio * 0.72);

    // Alternate left / right / center lanes cleanly so foreground cards never stack directly over each other
    const laneOrder = [-1, 1, 0];
    const laneSlot = laneOrder[idx % 3];
    const spreadX = 275 * scale;
    const translateX = laneSlot * spreadX;
    // Perspective vertical convergence: foreground near bottom (+135px), horizon near top (-175px)
    const translateY = 135 - depthRatio * 310;
    const zIndex = Math.round(1000 - depthRatio * 500);

    const cat = catMap.get(story.categoryId);
    cards.push({
      story,
      depthRatio,
      scale,
      opacity,
      translateY,
      translateX,
      zIndex,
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
    ].map(escapeCsv).join(';'));

  return '\uFEFF' + [header.join(';'), ...rows].join('\n');
}
