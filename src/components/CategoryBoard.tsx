import { useState } from 'react';
import { ChevronDown, Folder, Layers, Pencil, Scan } from 'lucide-react';
import type { Story, TimelineData } from '../types/timeline';
import { dateToDecimalYear, formatDateRange } from '../utils/dateUtils';
import { getPrimaryImage } from '../utils/mediaUtils';

interface Props {
  timeline: TimelineData;
  stories: Story[];
  start: number;
  span: number;
  width: number;
  hidden: string[];
  selected: string | null;
  onOpen: (story: Story) => void;
  onEdit?: (story: Story) => void;
  onFocusPeriod: (from: number, to: number) => void;
}

export function CategoryBoard({ timeline, stories, start, span, width, hidden, selected, onOpen, onEdit, onFocusPeriod }: Props) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const compact = width < 640;
  const track = Math.max(80, width - (compact ? 46 : 196));
  const cardWidth = Math.min(compact ? 158 : 208, track);
  const x = (year: number) => ((year - start) / span) * track;
  const categoryIds = new Set(timeline.categories.map((category) => category.id));
  const lanes = timeline.categories.filter((category) => !hidden.includes(category.id));
  if (stories.some((story) => !categoryIds.has(story.categoryId))) {
    lanes.push({ id: '', title: 'Без категории', color: '#94a3b8' });
  }
  const periods = timeline.periods.map((period) => ({
    ...period, from: dateToDecimalYear(period.startDate), to: dateToDecimalYear(period.endDate),
  })).filter(({ from, to }) => to >= start && from <= start + span);

  return (
    <div className="category-board lenta-scroll" data-category-board>
      {periods.length > 0 && <div className="category-periods" aria-label="Периоды на экране">
        {periods.map((period) => (
          <button type="button" key={period.id} style={{ color: period.color }}
            onClick={() => onFocusPeriod(period.from, period.to)}
            title={period.description || period.title}>
            <Folder size={15} /> <span>{period.title}</span>
            <small>{formatDateRange(period.startDate, period.endDate, 'yyyy')}</small>
          </button>
        ))}
      </div>}
      {!lanes.length && <p className="category-empty">Нет видимых категорий или событий.</p>}
      {lanes.map((category) => {
        const members = stories.filter((story) => category.id ? story.categoryId === category.id : !categoryIds.has(story.categoryId));
        const isCollapsed = Boolean(collapsed[category.id]);
        const groups = new Map<string, Story[]>();
        const ungrouped: Story[] = [];
        for (const story of members) {
          if (!category.id || !story.groupName) ungrouped.push(story);
          else {
            const group = groups.get(story.groupName);
            if (group) group.push(story);
            else groups.set(story.groupName, [story]);
          }
        }
        const renderTrack = (trackStories: Story[]) => {
        const ends: number[] = [];
        const cards = trackStories.filter((story) => story.sortKey >= start && story.sortKey <= start + span)
          .sort((a, b) => a.sortKey - b.sortKey).map((story) => {
            const anchor = x(story.sortKey);
            const left = Math.max(0, Math.min(track - cardWidth, anchor - cardWidth / 2));
            let row = ends.findIndex((end) => end + 10 <= left);
            if (row < 0) row = ends.length;
            ends[row] = left + cardWidth;
            return { story, left, anchor, row };
          });
          return (
          <div className="category-track" style={{ height: 28 + Math.max(1, ends.length) * 67 }}>
            {periods.map((period) => {
              const left = Math.max(0, x(period.from));
              return <span key={period.id} aria-hidden="true" className="category-period-band"
                style={{ left, width: Math.max(0, Math.min(track, x(period.to)) - left), color: period.color }} />;
            })}
            {cards.length === 0 && <p className="category-empty">На этом отрезке нет событий</p>}
            {cards.map(({ story, left, anchor, row }) => {
              const image = getPrimaryImage(story.media);
              return <div key={story.id} className="category-card" data-story-card="true"
                data-selected={selected === story.id} style={{ left, width: cardWidth, top: 20 + row * 67 }}>
                <span className="category-date-pin" aria-hidden="true" style={{ left: Math.max(3, Math.min(cardWidth - 3, anchor - left)) }} />
                <button type="button" className="category-card-open" onClick={() => onOpen(story)} title={story.title}>
                  {image && !broken[image.url] && <img src={image.url} alt="" loading="lazy" onError={() => setBroken((prev) => ({ ...prev, [image.url]: true }))} />}
                  <span><small>{formatDateRange(story.startDate, story.endDate, timeline.settings.dateFormat)}</small><strong>{story.title}</strong></span>
                </button>
                {onEdit && <button type="button" className="category-edit" title="Редактировать" aria-label={`Редактировать: ${story.title}`} onClick={() => onEdit(story)}><Pencil size={13} /></button>}
              </div>;
            })}
          </div>
          );
        };
        return <section className="category-lane" key={category.id} style={{ '--lane': category.color } as React.CSSProperties}>
          <h2><button type="button" className="category-lane-toggle" aria-expanded={!isCollapsed}
            onClick={() => setCollapsed((prev) => ({ ...prev, [category.id]: !isCollapsed }))}>
            <Layers size={17} aria-hidden="true" /> <span>{category.title}</span> <small title="Событий в категории после фильтрации">{members.length}</small>
            <ChevronDown size={13} className={isCollapsed ? '-rotate-90' : ''} aria-hidden="true" />
          </button></h2>
          <div hidden={isCollapsed} className="category-lane-content">
            {(ungrouped.length > 0 || groups.size === 0) && renderTrack(ungrouped)}
            {[...groups].map(([name, group]) => {
              const id = JSON.stringify([category.id, name]);
              const open = !closedGroups[id];
              return <section key={name} className="category-event-group" aria-label={name}>
                <div className="category-group-heading"><button type="button" className="category-group-toggle" aria-expanded={open}
                  onClick={() => setClosedGroups((prev) => ({ ...prev, [id]: open }))}>
                  <Folder size={15} aria-hidden="true" /><strong>{name}</strong><small>{group.length}</small>
                  <ChevronDown size={14} className={open ? '' : '-rotate-90'} aria-hidden="true" />
                </button>
                <button type="button" className="category-group-focus" title="Показать даты группы" aria-label={`Показать даты группы: ${name}`}
                  onClick={() => {
                    const from = Math.min(...group.map((story) => story.sortKey));
                    const to = Math.max(...group.map((story) => story.endDate ? Math.max(story.sortKey, dateToDecimalYear(story.endDate)) : story.sortKey));
                    setClosedGroups((prev) => ({ ...prev, [id]: false }));
                    onFocusPeriod(from, to);
                  }}><Scan size={15} /></button></div>
                {open && renderTrack(group)}
              </section>;
            })}
          </div>
        </section>;
      })}
    </div>
  );
}
