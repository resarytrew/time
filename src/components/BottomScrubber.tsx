import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Story, TimelineData } from '../types/timeline';
import { buildAxisColumns, computeVisibleSpan, type AxisColumn } from '../utils/timelineMath';

interface Props {
  timeline: TimelineData;
  stories: Story[];
  columns: AxisColumn[];
  categoryBoard: boolean;
  centerYear: number;
  visibleSpan: number;
  onCenterYearChange: (year: number) => void;
  onZoom: (zoom: number) => void;
  wheelOpen: boolean;
  onWheelMenu: () => void;
  onJump: (dir: -1 | 1) => void;
}

export function BottomScrubber({
  timeline,
  stories,
  columns,
  categoryBoard,
  centerYear,
  visibleSpan,
  onCenterYearChange,
  onZoom,
  wheelOpen,
  onWheelMenu,
  onJump,
}: Props) {
  const drag = useRef<{ side: string; offset: number; edge: number } | null>(null);
  const { startYear, endYear, settings, look } = timeline;
  const total = Math.max(1, endYear - startYear);
  const pct = (year: number) => Math.min(100, Math.max(0, ((year - startYear) / total) * 100));
  const left = pct(centerYear - visibleSpan / 2);
  const right = pct(centerYear + visibleSpan / 2);
  const yearAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return startYear + total * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const { side, offset, edge } = drag.current;
    const year = yearAt(e);
    if (!side) {
      onCenterYearChange(Math.max(startYear, Math.min(endYear, year - offset)));
      return;
    }
    const dir = side === 'left' ? -1 : 1;
    const target = Math.max(computeVisibleSpan(total, 100), dir * (year - edge));
    const zoom = Math.max(
      1,
      Math.min(
        100,
        1 + (99 * Math.log(target / (total * 1.05))) / Math.log(computeVisibleSpan(total, 100) / (total * 1.05)),
      ),
    );
    onZoom(zoom);
    onCenterYearChange(edge + (dir * computeVisibleSpan(total, zoom)) / 2);
  };
  const rail = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [settings.showMinimap]);
  const ticks = buildAxisColumns(startYear, endYear, Math.floor(width / 115)).filter(
    (c) => c.leftPct >= 0 && c.leftPct <= 100,
  );
  const levels = Math.max(1, timeline.categories.length);
  return (
    <footer className="navigator">
      {!categoryBoard && (
        <div className="linear-ruler">
          {columns.map((c) => (
            <span key={c.key} style={{ left: c.leftPct + '%' }}>
              {c.label}
            </span>
          ))}
        </div>
      )}
      <button
        className="surface wheel-launch"
        aria-expanded={wheelOpen}
        aria-haspopup="menu"
        title="Круговое меню (Ctrl+K) · Инструменты и вид ленты"
        aria-label="Круговое меню"
        onClick={onWheelMenu}
      >
        {wheelOpen ? (
          <X />
        ) : (
          <span>
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
      </button>
      {settings.showMinimap && (
        <div
          className="map-rail"
          ref={rail}
          data-testid="bottom-scrubber"
          role="slider"
          tabIndex={0}
          aria-label="Обзор ленты. Перетаскивайте границы для выбора периода"
          aria-valuemin={startYear}
          aria-valuemax={endYear}
          aria-valuenow={Math.round(centerYear)}
          title="Потяните за край, чтобы изменить масштаб. Перетащите рамку для перемещения."
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              onCenterYearChange(
                Math.max(
                  startYear,
                  Math.min(endYear, centerYear + (e.key === 'ArrowRight' ? 1 : -1) * visibleSpan * 0.1),
                ),
              );
            }
          }}
          onPointerDown={(e) => {
            const side = (e.target as HTMLElement).dataset.side || '';
            const year = yearAt(e);
            drag.current = {
              side,
              offset: pct(year) >= left && pct(year) <= right ? year - centerYear : 0,
              edge: startYear + (total * (side === 'left' ? right : left)) / 100,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
            if (!side) move(e);
          }}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {ticks.map((t) => (
            <span
              key={t.key}
              className="map-tick"
              style={{ left: t.leftPct + '%', width: Math.min(100 - t.leftPct, t.widthPct) + '%' }}
            >
              <b>{t.label}</b>
            </span>
          ))}
          {stories.map((s) => {
            const idx = Math.max(
              0,
              timeline.categories.findIndex((c) => c.id === s.categoryId),
            );
            return (
              <i
                key={s.id}
                style={{
                  left: pct(s.sortKey) + '%',
                  top: ((idx + 0.5) / levels) * 100 + '%',
                  background: timeline.categories[idx]?.color ?? look.primaryColor,
                }}
              />
            );
          })}
          <div
            className="map-selection"
            data-testid="scrubber-thumb"
            style={{ left: left + '%', width: right - left + '%' }}
          >
            <span data-side="left" />
            <span data-side="right" />
          </div>
        </div>
      )}
      <div className="jump-controls">
        <button
          aria-label="Предыдущее событие"
          title="Предыдущее событие"
          disabled={!stories.length}
          onClick={() => onJump(-1)}
        >
          <ChevronLeft />
        </button>
        <button
          aria-label="Следующее событие"
          title="Следующее событие"
          disabled={!stories.length}
          onClick={() => onJump(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </footer>
  );
}
