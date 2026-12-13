import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Clock, SlidersHorizontal } from 'lucide-react';
import type { DateFormatPreset, Era, TimelineDate } from '../../types/timeline';
import {
  parseSmartDateInput, validDate,
  RUSSIAN_MONTHS_NOM,
  timelineDateToHtmlInput,
} from '../../utils/dateUtils';

interface DateFieldGroupProps {
  label: string;
  value: TimelineDate;
  onChange: (next: TimelineDate) => void;
  allowTimeAndFormat?: boolean;
  compact?: boolean;
}

export const DateFieldGroup: React.FC<DateFieldGroupProps> = ({
  label,
  value,
  onChange,
  allowTimeAndFormat = false,
  compact = false,
}) => {
  const calendarInputRef = useRef<HTMLInputElement>(null);
  const [yearText,setYearText] = useState(String(value.year));
  useEffect(() => setYearText(String(value.year)),[value.year]);
  const [dayText, setDayText] = useState(value.day ? String(value.day) : '');
  const [showTime, setShowTime] = useState(
    value.hour !== null && value.hour !== undefined
  );
  const [showFormat, setShowFormat] = useState(
    Boolean(value.formatOverride && value.formatOverride !== 'auto')
  );
  const [smartParsedNote, setSmartParsedNote] = useState<string | null>(null);

  // Sync local dayText when switching between stories
  const externalDayStr = value.day ? String(value.day) : '';
  useEffect(() => {
    setDayText(externalDayStr);
    setSmartParsedNote(null);
  }, [externalDayStr, value.year, value.month, value.era]);

  const handleDayChange = (raw: string) => {
    setDayText(raw);
    setSmartParsedNote(null);

    const trimmed = raw.trim();
    if (!trimmed) {
      onChange({ ...value, day: null });
      return;
    }

    // If user typed/pasted a full date (e.g., "14 Oct 1066", "14/10/1066", "1066-10-14", "18.03.1965")
    if (/[\/\.\-\s]/.test(trimmed) || trimmed.length > 2) {
      const parsed = parseSmartDateInput(trimmed);
      if (parsed) {
        onChange({
          ...value,
          year: parsed.year,
          month: parsed.month ?? null,
          day: parsed.day ?? null,
          era: parsed.era,
        });
        setDayText(parsed.day ? String(parsed.day) : '');
        setSmartParsedNote('Дата распознана автоматически');
        return;
      }
    }

    if (/^\d{1,2}$/.test(trimmed)) onChange({ ...value, day: Number(trimmed) });
    else onChange({ ...value, day: 0 });
  };

  const handleYearChange = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {setYearText(String(value.year)); return;}
    // Allow typing "44 BC" or "44 до н.э." directly in year field too!
    if (/bc|до/i.test(trimmed)) {
      const parsed = parseSmartDateInput(trimmed);
      if (parsed) {
        onChange({ ...value, year: parsed.year, era: parsed.era });
        return;
      }
    }
    const num = Number(trimmed);
    if (Number.isInteger(num) && num && trimmed !== String(value.year)) {
      onChange({ ...value, year:Math.abs(num), era:num < 0 ? 'BC':value.era });
      setYearText(String(Math.abs(num)));
    } else setYearText(String(value.year));
  };

  const handleCalendarPick = (iso: string) => {
    if (!iso) return;
    const parsed = parseSmartDateInput(iso);
    if (parsed) {
      onChange({
        ...value,
        year: parsed.year,
        month: parsed.month ?? null,
        day: parsed.day ?? null,
        era: parsed.era,
      });
      setDayText(parsed.day ? String(parsed.day) : '');
    }
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-neutral-700">{label}</span>
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const el = calendarInputRef.current;
              if (!el) return;
              if (typeof el.showPicker === 'function') {
                el.showPicker();
              } else {
                el.focus();
                el.click();
              }
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
          >
            <Calendar className="h-3.5 w-3.5" />
            Выбрать из календаря
          </button>
          <input
            ref={calendarInputRef}
            type="date"
            aria-label={`Выбрать дату из календаря: ${label}`}
            value={timelineDateToHtmlInput(value)}
            onChange={(e) => handleCalendarPick(e.target.value)}
            className="sr-only"
          />
        </div>
      </div>

      {/* 4-column Date Inputs: День | Месяц | Год | Эра */}
      <div className="grid grid-cols-12 gap-1.5">
        <div className="col-span-3">
          <label className="block text-[10px] font-medium text-neutral-500 mb-0.5">
            День
          </label>
          <input
            type="text"
            value={dayText}
            onChange={(e) => handleDayChange(e.target.value)}
            placeholder="14/10/..."
            aria-label={`${label} — День (или целая дата)`}
            className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="col-span-4">
          <label className="block text-[10px] font-medium text-neutral-500 mb-0.5">
            Месяц
          </label>
          <select
            value={value.month ?? ''}
            onChange={(e) =>
              onChange({
                ...value,
                month: e.target.value ? Number(e.target.value) : null,
              })
            }
            aria-label={`${label} — Месяц`}
            className="w-full rounded-md border border-neutral-300 bg-white px-1.5 py-1.5 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="">—</option>
            {RUSSIAN_MONTHS_NOM.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-3">
          <label className="block text-[10px] font-medium text-neutral-500 mb-0.5">
            Год *
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={yearText}
            onChange={e => setYearText(e.target.value)}
            onBlur={e => handleYearChange(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' || ((e.ctrlKey || e.metaKey) && e.code === 'KeyS')) {
                e.currentTarget.blur();
              }
            }}
            aria-label={`${label} — Год`}
            className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-xs font-timeline-mono text-neutral-900 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="col-span-2">
          <label className="block text-[10px] font-medium text-neutral-500 mb-0.5">
            Эра
          </label>
          <select
            value={value.era}
            onChange={(e) => onChange({ ...value, era: e.target.value as Era })}
            aria-label={`${label} — Эра`}
            className="w-full rounded-md border border-neutral-300 bg-white px-1 py-1.5 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="AD">н.э.</option>
            <option value="BC">до н.э.</option>
          </select>
        </div>
      </div>

      {!validDate(value) && <p className="text-xs text-rose-600" role="alert">
        {value.day && !value.month ? 'Выберите месяц для указанного дня.' : 'Проверьте дату. Такой даты нет в календаре.'}
      </p>}
      {smartParsedNote && (
        <p className="text-[11px] font-medium text-emerald-700">{smartParsedNote}</p>
      )}

      {!compact && (
        <p className="text-[11px] text-neutral-500 leading-snug">
          Обязателен только год. В поле «День» можно вставить целую дату, например 14 Oct 1066 или 14/10/1066.
        </p>
      )}

      {/* Optional Time & Custom Format Toggles */}
      {allowTimeAndFormat && (
        <div className="space-y-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (showTime) {
                  setShowTime(false);
                  onChange({ ...value, hour: null, minute: null });
                } else {
                  setShowTime(true);
                  onChange({ ...value, hour: value.hour ?? 12, minute: value.minute ?? 0 });
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
            >
              <Clock className="h-3.5 w-3.5" />
              {showTime ? 'Убрать время' : 'Добавить время'}
            </button>

            <button
              type="button"
              onClick={() => setShowFormat((s) => !s)}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Изменить формат даты
            </button>
          </div>

          {showTime && (
            <div className="flex items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-2">
              <span className="text-xs text-neutral-600">Время:</span>
              <input
                type="number"
                min={0}
                max={23}
                value={value.hour ?? 0}
                onChange={(e) =>
                  onChange({
                    ...value,
                    hour: Math.max(0, Math.min(23, Number(e.target.value) || 0)),
                  })
                }
                aria-label="Часы"
                className="w-14 rounded border border-neutral-300 bg-white px-2 py-1 text-xs font-timeline-mono text-neutral-900"
              />
              <span className="text-xs font-bold text-neutral-500">:</span>
              <input
                type="number"
                min={0}
                max={59}
                value={value.minute ?? 0}
                onChange={(e) =>
                  onChange({
                    ...value,
                    minute: Math.max(0, Math.min(59, Number(e.target.value) || 0)),
                  })
                }
                aria-label="Минуты"
                className="w-14 rounded border border-neutral-300 bg-white px-2 py-1 text-xs font-timeline-mono text-neutral-900"
              />
            </div>
          )}

          {showFormat && (
            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-2">
              <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                Формат отображения для этой истории
              </label>
              <select
                value={value.formatOverride ?? 'auto'}
                onChange={(e) =>
                  onChange({
                    ...value,
                    formatOverride: e.target.value as DateFormatPreset,
                  })
                }
                className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 text-xs text-neutral-900"
              >
                <option value="auto">По умолчанию (как в шкале)</option>
                <option value="d MMMM yyyy">12 апреля 1961</option>
                <option value="dd.MM.yyyy">12.04.1961</option>
                <option value="MMMM yyyy">Апрель 1961</option>
                <option value="yyyy">Только год (1961)</option>
              </select>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
