import { parseSmartDateInput, validDate } from './dateUtils';

export function parseEventLines(source: string) {
  return source.split(/\r?\n/).flatMap((line, index) => {
    if (!line.trim()) return [];
    const match = line.trim().match(/^(.+?)(?:\s*\t+\s*|\s*[;—–]\s*|\s+-\s+)(.*)$/);
    const title = match?.[2]?.trim() ?? '';
    const date = match?.[1] ? parseSmartDateInput(match[1]) : null;
    const error = !match
      ? 'Отделите название от даты тире или табуляцией'
      : !date || !validDate(date)
        ? 'Проверьте дату'
        : !title
          ? 'Укажите название'
          : title.length > 200
            ? 'Сократите название до 200 знаков'
            : '';
    return [{ number: index + 1, title, date, error }];
  });
}
