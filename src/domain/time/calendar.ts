import type { TimelineDate } from '../../types/timeline';

// Proleptic Gregorian calendar. Coordinates are astronomical years + elapsed
// minutes / minutes in that year. 1 BC starts at 0, 2 BC at -1, AD 1 at 1.
// Historical signed years (negative BC, no zero) exist only at I/O boundaries.
export type TimeCoordinate = number;
export const fromHistoricalYear = (year: number) => (year < 0 ? year + 1 : year);
export const toHistoricalYear = (year: number) => (year <= 0 ? year - 1 : year);
export const yearLabel = (year: number) => (year <= 0 ? 1 - year + ' до н.э.' : String(year));
export function yearDate(y: number): TimelineDate {
  return { year: y <= 0 ? 1 - y : y, era: y <= 0 ? 'BC' : 'AD' };
}
export function astronomicalYear(d: TimelineDate) {
  return d.era === 'BC' ? 1 - d.year : d.year;
}
export function daysInYear(y: number) {
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365;
}
function months(y: number) {
  return [31, daysInYear(y) === 366 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
}
function daysInMonth(year: number, month: number) {
  const length = months(year)[month - 1];
  if (length === undefined) throw new RangeError('Invalid month');
  return length;
}
export function validDate(d: TimelineDate) {
  if (
    !d ||
    !['BC', 'AD'].includes(d.era) ||
    !Number.isInteger(d.year) ||
    d.year < 1 ||
    d.year > (d.era === 'BC' ? 1000000 : 100000)
  )
    return false;
  if (d.hour != null && (!Number.isInteger(d.hour) || d.hour < 0 || d.hour > 23)) return false;
  if (d.minute != null && (d.hour == null || !Number.isInteger(d.minute) || d.minute < 0 || d.minute > 59))
    return false;
  if (d.month == null) return d.day == null;
  if (!Number.isInteger(d.month) || d.month < 1 || d.month > 12) return false;
  return (
    d.day == null ||
    (Number.isInteger(d.day) && d.day >= 1 && d.day <= daysInMonth(astronomicalYear(d), d.month))
  );
}
// Missing fields denote the beginning of the specified period.
export function dateToDecimalYear(d: TimelineDate): TimeCoordinate {
  const y = astronomicalYear(d);
  const days =
    months(y)
      .slice(0, (d.month ?? 1) - 1)
      .reduce((a, b) => a + b, 0) +
    (d.day ?? 1) -
    1;
  return y + (days + ((d.hour ?? 0) * 60 + (d.minute ?? 0)) / 1440) / daysInYear(y);
}
export function coordinateDate(t: TimeCoordinate): TimelineDate {
  if (!Number.isFinite(t)) throw new RangeError('Invalid time coordinate');
  const year = Math.floor(t);
  // Compensate for sub-minute roundoff at large absolute coordinates.
  const minutes = Math.min(
    daysInYear(year) * 1440 - 1,
    Math.floor((t - year) * daysInYear(year) * 1440 + 0.00005),
  );
  let day = Math.floor(minutes / 1440);
  const lengths = months(year);
  let m = 0;
  for (const length of lengths) {
    if (day < length) break;
    day -= length;
    m++;
  }
  return {
    ...yearDate(year),
    month: m + 1,
    day: day + 1,
    hour: Math.floor(minutes / 60) % 24,
    minute: minutes % 60,
  };
}
export function cursorDate(position: number, span: number): TimelineDate {
  const { year, era, month, day } = coordinateDate(position);
  return { year, era, ...(span <= 25 ? { month } : {}), ...(span <= 1.2 ? { day } : {}) };
}
export function shiftDate(d: TimelineDate, years: number, span: number): TimelineDate {
  const y = astronomicalYear(d);
  if (span <= 1.2) {
    const delta = Math.round(years * daysInYear(y));
    if (!delta) return d;
    // Shift within the 400-year Gregorian cycle to stay inside the Date range.
    const date = new Date(0);
    date.setUTCFullYear(y % 400, (d.month ?? 1) - 1, (d.day ?? 1) + delta);
    return {
      ...d,
      ...yearDate(y - (y % 400) + date.getUTCFullYear()),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    };
  }
  const offset = span <= 25 ? Math.round(years * 12) : Math.round(years) * 12;
  if (!offset) return d;
  const m = (d.month ?? 1) - 1 + offset;
  const next = y + Math.floor(m / 12);
  const month = (((m % 12) + 12) % 12) + 1;
  return {
    ...d,
    ...yearDate(next),
    ...(d.month || span <= 25 ? { month } : {}),
    ...(d.day ? { day: Math.min(d.day, daysInMonth(next, month)) } : {}),
  };
}
