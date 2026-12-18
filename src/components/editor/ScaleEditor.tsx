import { useRef, useState } from 'react';
import { ChevronDown, ImagePlus, RotateCcw } from 'lucide-react';
import {
  scaleDates,
  scaleLayout,
  type ScaleEdits,
  type ScaleEntryEdit,
  type ScaleStyle,
  type ScaleModel,
} from '../../utils/scaleLayout';
import { assetUrl } from '../../utils/assetPaths';
import { PhotoPicker, Thumbnail, type PhotoSources } from './PosterPhotoPicker';

type Props = PhotoSources & { style: ScaleStyle; edits: ScaleEdits; onChange: (value: ScaleEdits) => void };
type Slot = { key: string; name: string; image?: string; auto?: string; plate: number };

export function DateEdit({
  item,
  apply,
}: {
  item: Pick<ScaleModel['spans'][number], 'kind' | 'startText' | 'endText'>;
  apply: (dates: ScaleEntryEdit['dates']) => void;
}) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(item.startText),
    [end, setEnd] = useState(item.endText);
  if (!open)
    return (
      <button
        type="button"
        className="scale-date-toggle"
        onClick={() => {
          setStart(item.startText);
          setEnd(item.endText);
          setOpen(true);
        }}
      >
        Изменить даты
      </button>
    );
  const dates = scaleDates(start, end, item.kind !== 'story');
  return (
    <div className="scale-dates">
      <label className="editorial-field">
        Начало
        <input value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label className="editorial-field">
        Конец
        <input
          placeholder={item.kind === 'story' ? 'Необязательно' : ''}
          value={end}
          onChange={(e) => setEnd(e.target.value)}
        />
      </label>
      {!dates && <p role="alert">Проверьте даты и их порядок. Укажите год или дату, например 12.04.1961.</p>}
      <button
        type="button"
        disabled={!dates}
        onClick={() => {
          if (dates) apply(dates);
          setOpen(false);
        }}
      >
        Применить
      </button>
      <button type="button" onClick={() => setOpen(false)}>
        Отмена
      </button>
    </div>
  );
}

export function ScaleEditor({ style, edits, onChange, ...sources }: Props) {
  const [expanded, setExpanded] = useState(true);
  const [picker, setPicker] = useState<Slot>();
  const scroll = useRef<HTMLDivElement>(null),
    top = useRef(0);
  const model = scaleLayout(sources.timeline, edits);
  const vertical = style === 'modernism',
    count = style === 'contrast' ? 8 : 4;
  function back() {
    setPicker(undefined);
    requestAnimationFrame(() => {
      if (scroll.current) scroll.current.scrollTop = top.current;
    });
  }
  function change(patch: ScaleEdits) {
    onChange({ ...edits, ...patch });
  }
  function update(key: string, patch: ScaleEntryEdit) {
    change({ entries: { ...edits.entries, [key]: { ...edits.entries?.[key], ...patch } } });
  }
  function choose(mode: 'all' | 'none' | 'sample') {
    const entries = { ...edits.entries };
    for (const s of model.stories)
      entries[s.key] = { ...entries[s.key], hidden: mode === 'sample' ? s.plate < 0 : mode === 'none' };
    change(mode === 'sample' ? { entries, plates: true, noImages: false, perRow: count } : { entries });
  }
  function picture(slot: Slot) {
    const plate = model.demo && edits.plates && slot.plate >= 0 && edits.photos?.[slot.key] === undefined;
    return (
      <button
        type="button"
        className="poster-thumb"
        aria-label={'Иллюстрация — ' + slot.name}
        onClick={() => {
          top.current = scroll.current?.scrollTop ?? 0;
          setPicker(slot);
        }}
      >
        {plate ? (
          <i
            style={{
              backgroundImage: 'url(' + assetUrl('/space/plates.png') + ')',
              backgroundPosition: (slot.plate % 3) * 50 + '% ' + Math.floor(slot.plate / 3) * 50 + '%',
            }}
          />
        ) : (
          <Thumbnail src={slot.image} />
        )}
        <span>
          <ImagePlus size={14} />
        </span>
      </button>
    );
  }
  function toggle(label: string, value: boolean, fn: (v: boolean) => void) {
    return (
      <label className="editorial-check">
        <input type="checkbox" checked={value} onChange={(e) => fn(e.target.checked)} />
        {label}
      </label>
    );
  }
  return (
    <aside
      className="poster-edit editorial-edit scale-edit"
      data-expanded={expanded}
      onKeyDown={(e) => {
        if (picker && e.key === 'Escape') {
          e.preventDefault();
          back();
        }
      }}
    >
      {picker ? (
        <PhotoPicker
          {...sources}
          heading={picker.name}
          automatic={picker.auto}
          selected={picker.image}
          onBack={back}
          onPick={(url) => {
            change({ photos: { ...edits.photos, [picker.key]: url } });
            back();
          }}
        />
      ) : (
        <>
          <div className="poster-edit-head">
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              Оформление <ChevronDown size={16} />
            </button>
            <button type="button" onClick={() => onChange(vertical && model.demo ? { plates: true } : {})}>
              <RotateCcw size={15} />
              Сбросить
            </button>
          </div>
          {expanded && (
            <div ref={scroll} className="poster-scroll">
              <label className="editorial-field">
                Заголовок
                <input
                  value={model.heading}
                  maxLength={160}
                  onChange={(e) => change({ heading: e.target.value })}
                />
              </label>
              {!vertical && model.stories.length > 0 && (
                <label className="editorial-check">
                  Событий на шкале, до
                  <select value={edits.perRow ?? count} onChange={(e) => change({ perRow: +e.target.value })}>
                    {(count === 8 ? [4, 6, 8] : [2, 3, 4, 5]).map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              )}
              {toggle('Иллюстрации', !edits.noImages, (v) => change({ noImages: !v }))}
              {!edits.noImages && (
                <>
                  {model.demo && toggle('Иллюстрации из образца', !!edits.plates, (plates) => change({ plates }))}
                  {toggle('Фотографии в цвете', !!edits.color, (color) => change({ color }))}
                  {vertical &&
                    picture({
                      key: 'cover',
                      name: 'Обложка',
                      auto: model.coverAuto,
                      image: model.cover,
                      plate: 8,
                    })}
                </>
              )}
              {model.stories.length > 0 &&
                toggle('Только годы событий', !!edits.yearsOnly, (yearsOnly) => change({ yearsOnly }))}
              {model.demo && (
                <div className="poster-choices">
                  <button type="button" onClick={() => choose('sample')}>
                    Как в образце
                  </button>
                </div>
              )}
              {model.empty && <p role="alert">Выберите хотя бы один элемент.</p>}
              {(
                [
                  ['Периоды', model.periods],
                  ['Процессы', model.processes],
                  ['События', model.stories],
                ] as const
              ).map(
                ([label, list]) =>
                  list.length > 0 && (
                    <section key={label}>
                      <h3>
                        {label} · {list.filter((s) => !s.hidden).length} из {list.length}
                      </h3>
                      {list === model.stories && (
                        <div className="poster-choices">
                          <button type="button" onClick={() => choose('all')}>
                            Все
                          </button>
                          <button type="button" onClick={() => choose('none')}>
                            Снять
                          </button>
                        </div>
                      )}
                      {list.map((s, i) => (
                        <div key={s.key} className="editorial-section">
                          {toggle(s.date + (s.hidden ? ' · ' + s.name : ''), !s.hidden, (visible) =>
                            update(s.key, { hidden: !visible }),
                          )}
                          {!s.hidden && (
                            <div className="poster-chapter">
                              {!vertical && !edits.noImages && 'plate' in s && picture(s)}
                              <input
                                aria-label={label + ' — название ' + (i + 1)}
                                value={s.title}
                                maxLength={200}
                                onChange={(e) => update(s.key, { title: e.target.value })}
                              />
                            </div>
                          )}
                          {!s.hidden && <DateEdit item={s} apply={(dates) => update(s.key, { dates })} />}
                        </div>
                      ))}
                    </section>
                  ),
              )}
              <p>
                Изменения действуют только для этого шаблона до закрытия предпросмотра. Данные ленты сохраняют
                исходные значения.
              </p>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
