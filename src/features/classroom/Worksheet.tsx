import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, Printer } from 'lucide-react';
import type { Story } from '../../types/timeline';
import { getPrimaryImage } from '../../utils/mediaUtils';
import { dateLabel, type PaperTask } from './exercises';
import type { SheetSettings } from './Classroom';
import './worksheet.css';

type Props = {
  task: PaperTask;
  events: Story[];
  title: string;
  blanks: string[];
  settings: SheetSettings;
  onBack: () => void;
};
export function Worksheet({ task, events, title, blanks, settings, onBack }: Props) {
  const { landscape, images, color } = settings;
  const [answers, setAnswers] = useState(false);
  const [breaks, setBreaks] = useState([0]);
  const measure = useRef<HTMLDivElement>(null);
  const columns = landscape ? 4 : 3;
  const rows = Array.from({ length: Math.ceil(events.length / columns) }, (_, i) =>
    events.slice(i * columns, (i + 1) * columns),
  );
  const css = 'worksheet ' + (landscape ? 'landscape' : 'portrait') + (color ? ' color' : '');
  const dates = task === 'dates';
  const heading = (page: number, total: number) => (
    <header>
      <div>
        <h1>{title}</h1>
        <b>
          {page} / {total}
        </b>
      </div>
      {answers ? (
        <h2>Ответы преподавателя</h2>
      ) : (
        <div className="worksheet-name">
          ФИО <span /> Класс <span />
        </div>
      )}
      <p>{dates ? 'Впишите пропущенные даты начала событий.' : 'Впишите названия событий по датам начала.'}</p>
    </header>
  );
  function row(items: Story[], index: number) {
    return (
      <section className="worksheet-row" key={index}>
        {items.map((story, i) => {
          const blank = blanks.includes(story.id);
          const image = images && getPrimaryImage(story.media);
          return (
            <article key={story.id}>
              <div className="worksheet-date">
                {dates && blank && !answers ? (
                  <span className="worksheet-rule" />
                ) : (
                  <b className={dates && blank ? 'solution' : ''}>{dateLabel(story)}</b>
                )}
              </div>
              <div className="worksheet-marker">
                <b>{index * columns + i + 1}</b>
              </div>
              {image && (
                <div className="worksheet-photo">
                  <img
                    alt=""
                    src={image.url}
                    referrerPolicy="no-referrer"
                    onError={(e) => (e.currentTarget.hidden = true)}
                  />
                </div>
              )}
              {!dates && blank && !answers ? (
                <div className="worksheet-lines">
                  <span />
                  <span />
                  <span />
                </div>
              ) : (
                <div className={'worksheet-title' + (!dates && blank ? ' solution' : '')}>{story.title}</div>
              )}
            </article>
          );
        })}
      </section>
    );
  }

  // Measure real line wrapping at paper width, independent of the window and preview scale.
  useLayoutEffect(() => {
    const sheet = measure.current!;
    const [head, ...lines] = Array.from(sheet.children);
    if (!head) return;
    const styles = getComputedStyle(sheet);
    const height =
      sheet.getBoundingClientRect().height -
      parseFloat(styles.paddingTop) -
      parseFloat(styles.paddingBottom) -
      head.getBoundingClientRect().height -
      6;
    let used = 0;
    const starts = [0];
    lines.forEach((line, i) => {
      const h = line.getBoundingClientRect().height;
      if (used && used + h > height) {
        starts.push(i);
        used = 0;
      }
      used += h;
    });
    setBreaks(starts);
  }, [answers, events, blanks, settings, title, task]);

  const pages = breaks.map((from, i) => (
    <div className={css} key={from}>
      {heading(i + 1, breaks.length)}
      {rows.slice(from, breaks[i + 1]).map((items, j) => row(items, from + j))}
    </div>
  ));
  return (
    <div className="worksheet-preview">
      <header className="lesson-header">
        <button className="lesson-button" onClick={onBack}>
          <ChevronLeft />К настройкам
        </button>
        <div className="lesson-switch">
          <button aria-pressed={!answers} onClick={() => setAnswers(false)}>
            Лист ученика
          </button>
          <button aria-pressed={answers} onClick={() => setAnswers(true)}>
            Ответы преподавателя
          </button>
        </div>
        <button className="lesson-button primary" onClick={() => window.print()}>
          <Printer />
          Печать / PDF
        </button>
      </header>
      <div className="worksheet-scroll lenta-scroll" key={String(answers)}>
        {pages}
      </div>
      <div aria-hidden className="worksheet-measure">
        <div className={css} ref={measure}>
          {heading(1, 1)}
          {rows.map(row)}
        </div>
      </div>
      {createPortal(
        <div className="worksheet-print">
          <style>{'@page {size: A4 ' + (landscape ? 'landscape' : 'portrait') + '; margin:0}'}</style>
          {pages}
        </div>,
        document.body,
      )}
    </div>
  );
}
