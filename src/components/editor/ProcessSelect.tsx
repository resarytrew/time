import { ArrowUpRight } from 'lucide-react';
import { ProcessIcon } from '../ProcessIcon';
import { containsStory } from '../../domain/timeline/processes';
import type { Story, TimelineData } from '../../types/timeline';
import { processDates } from '../../utils/dateUtils';

export function ProcessSelect({
  timeline,
  value,
  onChange,
  story,
  onOpen,
}: {
  timeline: TimelineData;
  value: string;
  onChange: (id: string) => void;
  story?: Story;
  onOpen?: () => void;
}) {
  if (!timeline.processes.length && !value) return null;
  const process = timeline.processes.find((p) => p.id === value);
  return (
    <div className="proc-select" data-linked={!!value}>
      <label htmlFor="story-process">
        <ProcessIcon size={17} /> Процесс
      </label>
      {onOpen && (
        <button type="button" onClick={onOpen}>
          К процессам <ArrowUpRight size={14} />
        </button>
      )}
      <select id="story-process" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Отдельное событие</option>
        {value && !process && (
          <option value={value} disabled>
            Процесс удалён
          </option>
        )}
        {timeline.processes.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title} · {processDates(p)}
          </option>
        ))}
      </select>
      {value && !process && <p role="alert">Процесс удалён. Выберите другой процесс или отдельное событие.</p>}
      {process && story && !containsStory(process, story) && (
        <p role="alert">Событие выходит за границы процесса. Проверьте даты или выберите «Отдельное событие».</p>
      )}
    </div>
  );
}
