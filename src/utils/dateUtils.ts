import type { DateFormatPreset, Era, TimelineDate } from '../types/timeline';

export const RUSSIAN_MONTHS_NOM = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
] as const;

export const RUSSIAN_MONTHS_GEN = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
] as const;

export const RUSSIAN_MONTHS_SHORT = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
] as const;

const MONTH_NAME_MAP: Record<string, number> = {
  // English
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
  // Russian (nominative, genitive, short)
  янв: 1, январь: 1, января: 1,
  фев: 2, февр: 2, февраль: 2, февраля: 2,
  мар: 3, март: 3, марта: 3,
  апр: 4, апрель: 4, апреля: 4,
  май: 5, мая: 5,
  июн: 6, июнь: 6, июня: 6,
  июл: 7, июль: 7, июля: 7,
  авг: 8, август: 8, августа: 8,
  сен: 9, сент: 9, сентябрь: 9, сентября: 9,
  окт: 10, октябрь: 10, октября: 10,
  ноя: 11, нояб: 11, ноябрь: 11, ноября: 11,
  дек: 12, декабрь: 12, декабря: 12,
};

/**
 * Parses a full or partial date pasted/typed into the Day field or quick-date input.
 * Supports:
 * - "14 Oct 1066", "12 апр 1961", "12 апреля 1961"
 * - "14/10/1066", "18.03.1965", "1066-10-14"
 * - "44 BC", "44 до н.э.", "100", "1961"
 * - "Oct 1066", "Апрель 1961"
 */
export function parseSmartDateInput(raw: string): TimelineDate | null {
  const date = parseParts(raw);
  return date && validDate(date) ? date : null;
}

export function validDate(date: TimelineDate) {
  if (!Number.isInteger(date.year) || date.year <= 0 || date.year > (date.era === 'BC' ? 1000000 : 100000)) return false;
  if (date.month == null) return date.day == null;
  if (!Number.isInteger(date.month) || date.month < 1 || date.month > 12) return false;
  if (date.day == null) return true;
  const y = date.era === 'BC' ? 1-date.year : date.year;
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31,leap ? 29 : 28,31,30,31,30,31,31,30,31,30,31];
  return Number.isInteger(date.day) && date.day > 0 && date.day <= days[date.month-1];
}

function parseParts(raw: string): TimelineDate | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let working = trimmed;
  let era: Era = 'AD';

  // Detect BC / до н.э. / BCE
  const bcRegex = /\b(bc|bce)\b|до\s*н\.?\s*э\.?/i;
  const adRegex = /\b(ad|ce)\b|н\.?\s*э\.?/i;
  if (bcRegex.test(working)) {
    era = 'BC';
    working = working.replace(bcRegex, '').trim();
  } else if (adRegex.test(working)) {
    era = 'AD';
    working = working.replace(adRegex, '').trim();
  }

  // Handle leading negative year like "-44"
  if (/^-\d{1,6}$/.test(working)) {
    return {
      year: Math.abs(parseInt(working, 10)),
      month: null,
      day: null,
      era: 'BC',
    };
  }

  // ISO format: YYYY-MM-DD (also supports 3-4+ digit years like 1066-10-14)
  const isoMatch = working.match(/^(\d{1,6})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    return { year, month, day, era };
  }

  // Slash or dot format: DD/MM/YYYY or DD.MM.YYYY
  const dmyMatch = working.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{1,6})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    return { year, month, day, era };
  }

  // Month/Year slash or dot: MM/YYYY or MM.YYYY
  const mySlashMatch = working.match(/^(\d{1,2})[/.](\d{1,6})$/);
  if (mySlashMatch) {
    const month = parseInt(mySlashMatch[1], 10);
    const year = parseInt(mySlashMatch[2], 10);
    return { year, month, day: null, era };
  }

  // Day MonthName Year (e.g. "14 Oct 1066", "12 апреля 1961", "1st December 1240")
  const tokens = working
    .replace(/,/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 3) {
    const t0Num = parseOrdinalNumber(tokens[0]);
    const t1Month = lookupMonth(tokens[1]);
    const t2Year = Number(tokens[2]);
    if (t0Num !== null && t1Month !== null && !Number.isNaN(t2Year)) {
      return {
        day: t0Num,
        month: t1Month,
        year: Math.abs(t2Year),
        era,
      };
    }

    // MonthName Day Year (e.g. "Oct 14 1066")
    const m0 = lookupMonth(tokens[0]);
    const d1 = parseOrdinalNumber(tokens[1]);
    if (m0 !== null && d1 !== null && !Number.isNaN(t2Year)) {
      return {
        day: d1,
        month: m0,
        year: Math.abs(t2Year),
        era,
      };
    }
  }

  if (tokens.length === 2) {
    const m0 = lookupMonth(tokens[0]);
    const y1 = Number(tokens[1]);
    if (m0 !== null && !Number.isNaN(y1)) {
      return { year: Math.abs(y1), month: m0, day: null, era };
    }
  }

  // Year only (e.g. "100", "44", "1961")
  if (/^\d{1,6}$/.test(working)) {
    return {
      year: parseInt(working, 10),
      month: null,
      day: null,
      era,
    };
  }

  return null;
}

function parseOrdinalNumber(token: string): number | null {
  const m = token.match(/^(\d{1,2})(st|nd|rd|th|-е|-го)?$/i);
  if (!m) return null;
  return parseInt(m[1], 10);
}

function lookupMonth(token: string): number | null {
  const clean = token.toLowerCase().replace(/\.$/, '');
  return MONTH_NAME_MAP[clean] ?? null;
}

function clampInt(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Converts a TimelineDate to a signed astronomical/continuous decimal year
 * suitable for sorting and placing along the horizontal axis.
 * BC years are negative (e.g., 44 BC => -44 + fractional year).
 */
export function dateToDecimalYear(d: TimelineDate): number {
  const signedYear = d.era === 'BC' ? -Math.abs(d.year) : Math.abs(d.year);
  const monthIdx = d.month ? clampInt(d.month, 1, 12) - 1 : 0;
  const dayOffset = d.day ? (clampInt(d.day, 1, 31) - 1) / 31 : 0;
  const timeOffset =
    d.hour !== null && d.hour !== undefined
      ? (clampInt(d.hour, 0, 23) + (d.minute ?? 0) / 60) / (24 * 31)
      : 0;
  return signedYear + (monthIdx + dayOffset + timeOffset) / 12;
}

/**
 * Formats a single TimelineDate cleanly in Russian (respecting partial dates!).
 * If day or day+month are omitted, only the provided parts are rendered.
 */
export function formatTimelineDate(
  d: TimelineDate,
  globalFormat: DateFormatPreset = 'auto'
): string {
  const fmt = d.formatOverride && d.formatOverride !== 'auto' ? d.formatOverride : globalFormat;
  const eraSuffix = d.era === 'BC' ? ' до н.э.' : '';
  const hasMonth = d.month !== null && d.month !== undefined && d.month >= 1 && d.month <= 12;
  const hasDay = hasMonth && d.day !== null && d.day !== undefined && d.day >= 1 && d.day <= 31;

  let base = '';
  if (fmt === 'yyyy' || !hasMonth) {
    base = `${d.year}${eraSuffix}`;
  } else if (fmt === 'dd.MM.yyyy' && hasDay) {
    const dd = String(d.day).padStart(2, '0');
    const mm = String(d.month).padStart(2, '0');
    base = `${dd}.${mm}.${d.year}${eraSuffix}`;
  } else if (fmt === 'MMMM yyyy' || !hasDay) {
    base = `${RUSSIAN_MONTHS_NOM[(d.month as number) - 1]} ${d.year}${eraSuffix}`;
  } else {
    base = `${d.day} ${RUSSIAN_MONTHS_GEN[(d.month as number) - 1]} ${d.year}${eraSuffix}`;
  }

  if (d.hour !== null && d.hour !== undefined) {
    const hh = String(d.hour).padStart(2, '0');
    const mm = String(d.minute ?? 0).padStart(2, '0');
    base += `, ${hh}:${mm}`;
  }

  return base;
}

export function formatDateRange(
  start: TimelineDate,
  end: TimelineDate | null,
  globalFormat: DateFormatPreset = 'auto'
): string {
  const startStr = formatTimelineDate(start, globalFormat);
  if (!end) return startStr;
  return `${startStr} — ${formatTimelineDate(end, globalFormat)}`;
}

/**
 * Formats a continuous decimal year (e.g. viewport center on scrubber)
 * into a human-friendly Russian header indicator like "Апрель 1961" or "44 до н.э.".
 */
export function formatDecimalYearIndicator(decimalYear: number, visibleSpanYears: number): string {
  const isBC = decimalYear < 0;
  const absYear = Math.abs(Math.floor(decimalYear));
  const frac = decimalYear - Math.floor(decimalYear);
  const eraSuffix = isBC ? ' до н.э.' : '';

  if (visibleSpanYears > 25) {
    return `${absYear || 1}${eraSuffix}`;
  }

  const monthIdx = clampInt(Math.floor(frac * 12), 0, 11);
  if (visibleSpanYears <= 1.2) {
    const monthFrac = frac * 12 - monthIdx;
    const day = clampInt(Math.floor(monthFrac * 31) + 1, 1, 31);
    return `${day} ${RUSSIAN_MONTHS_GEN[monthIdx]} ${absYear}${eraSuffix}`;
  }

  return `${RUSSIAN_MONTHS_NOM[monthIdx]} ${absYear}${eraSuffix}`;
}

export function timelineDateToHtmlInput(d: TimelineDate | null): string {
  if (!d || d.era === 'BC' || d.year < 100 || d.year > 9999) return '';
  const yyyy = String(d.year).padStart(4, '0');
  const mm = String(d.month ?? 1).padStart(2, '0');
  const dd = String(d.day ?? 1).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
