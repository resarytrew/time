import React, { useMemo, useRef, useState } from 'react';
import type { TimelineData } from '../types/timeline';
import { dateToDecimalYear } from '../utils/dateUtils';
import type { AxisColumn } from '../utils/timelineMath';

interface BottomScrubberProps {
  timeline: TimelineData;
  columns: AxisColumn[];
  centerYear: number;
  visibleSpan: number;
  onCenterYearChange: (year: number) => void;
}

export const BottomScrubber: React.FC<BottomScrubberProps> = ({
  timeline,
  columns,
  centerYear,
  visibleSpan,
  onCenterYearChange,
}) => {
  const railRef = useRef<HTMLDivElement>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const startYear = timeline.startYear;
  const endYear = Math.max(startYear + 1, timeline.endYear);
  const totalSpan = endYear - startYear;

  const viewStart = centerYear - visibleSpan / 2;
  const thumbLeftPct = Math.max(0, Math.min(96, ((viewStart - startYear) / totalSpan) * 100));
  const thumbWidthPct = Math.max(4, Math.min(100 - thumbLeftPct, (visibleSpan / totalSpan) * 100));

  // Generate clean evenly spaced ticks across the minimap rail
  const minimapTicks = useMemo(() => {
    const stepCandidates = [1, 2, 5, 10, 20, 25, 50, 100, 250, 500, 1000];
    let step = 10;
    for (const c of stepCandidates) {
      if (totalSpan / c <= 12) {
        step = c;
        break;
      }
    }
    const first = Math.ceil(startYear / step) * step;
    const ticks: { year: number; pct: number; label: string }[] = [];
    for (let y = first; y <= endYear; y += step) {
      const pct = ((y - startYear) / totalSpan) * 100;
      ticks.push({
        year: y,
        pct,
        label: y < 0 ? `${Math.abs(y)} до н.э.` : String(y),
      });
    }
    return ticks;
  }, [startYear, endYear, totalSpan]);

  const catColorMap = useMemo(
    () => new Map(timeline.categories.map((c) => [c.id, c.color])),
    [timeline.categories]
  );

  const updateFromClientX = (clientX: number) => {
    if (!railRef.current) return;
    const rect = railRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const nextYear = startYear + ratio * totalSpan;
    onCenterYearChange(nextYear);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsScrubbing(true);
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    setIsScrubbing(false);
  };

  return (
    <div className="z-30 shrink-0 border-t border-white/10 bg-[#0b0910] text-white select-none">
      {/* Upper Dynamic Date Ruler Synced with Viewport Columns */}
      <div className="relative h-7 overflow-hidden border-b border-white/10 bg-[#181422]">
        {columns.map((col) => (
          <div
            key={col.key}
            className="absolute top-0 bottom-0 flex items-center justify-center border-r border-white/[0.06] text-[11px] font-timeline-mono"
            style={{
              left: `${col.leftPct}%`,
              width: `${col.widthPct}%`,
              backgroundColor: col.isMajor ? timeline.look.primaryColor : 'transparent',
              color: col.isMajor ? '#130e1c' : 'rgba(255,255,255,0.72)',
              fontWeight: col.isMajor ? 700 : 500,
            }}
          >
            <span className="truncate px-1">{col.label}</span>
          </div>
        ))}
      </div>

      {/* Lower Interactive Minimap Scrubber Rail */}
      <div
        ref={railRef}
        role="slider"
        tabIndex={0}
        aria-label="Интерактивный нижний ползунок временной шкалы"
        aria-valuemin={startYear}
        aria-valuemax={endYear}
        aria-valuenow={Math.round(centerYear)}
        data-testid="bottom-scrubber"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          const step = Math.max(0.5, totalSpan * 0.04);
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onCenterYearChange(Math.min(endYear, centerYear + step));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onCenterYearChange(Math.max(startYear, centerYear - step));
          }
        }}
        className="relative h-12 cursor-ew-resize overflow-hidden bg-[#09080d] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        {/* Period colored ribbons along minimap */}
        {timeline.periods.map((period) => {
          const pStart = dateToDecimalYear(period.startDate);
          const pEnd = dateToDecimalYear(period.endDate);
          const left = Math.max(0, ((pStart - startYear) / totalSpan) * 100);
          const width = Math.max(1.5, ((pEnd - pStart) / totalSpan) * 100);
          return (
            <div
              key={period.id}
              className="pointer-events-none absolute top-0 bottom-0 flex items-end overflow-hidden px-1.5 pb-1"
              style={{
                left: `${left}%`,
                width: `${Math.min(100 - left, width)}%`,
                backgroundColor: `${period.color}33`,
                borderBottom: `2px solid ${period.color}`,
              }}
            >
              <span className="truncate text-[10px] font-medium text-white/80">
                {period.title}
              </span>
            </div>
          );
        })}

        {/* Year Ticks across Minimap */}
        {minimapTicks.map((tick) => (
          <div
            key={tick.year}
            className="pointer-events-none absolute top-0 bottom-0 border-l border-white/10"
            style={{ left: `${tick.pct}%` }}
          >
            <span className="ml-1 mt-0.5 block text-[10px] font-timeline-mono text-white/55">
              {tick.label}
            </span>
          </div>
        ))}

        {/* Story Dots on Minimap */}
        {timeline.stories.map((story) => {
          const pct = ((story.sortKey - startYear) / totalSpan) * 100;
          if (pct < 0 || pct > 100) return null;
          const color = catColorMap.get(story.categoryId) ?? timeline.look.primaryColor;
          return (
            <div
              key={story.id}
              title={story.title}
              className="pointer-events-none absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-black/60"
              style={{
                left: `${pct}%`,
                backgroundColor: color,
              }}
            />
          );
        })}

        {/* Draggable Viewport Frame Window (iconic screenshot slider box!) */}
        <div
          data-testid="scrubber-thumb"
          className="pointer-events-none absolute top-0.5 bottom-0.5 rounded-[3px] border-2 border-white/85 bg-white/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)] transition-[left,width] duration-75"
          style={{
            left: `${thumbLeftPct}%`,
            width: `${thumbWidthPct}%`,
          }}
        >
          <div className="absolute top-1/2 left-1 h-4 w-0.5 -translate-y-1/2 rounded bg-white/70" />
          <div className="absolute top-1/2 right-1 h-4 w-0.5 -translate-y-1/2 rounded bg-white/70" />
        </div>
      </div>
    </div>
  );
};
