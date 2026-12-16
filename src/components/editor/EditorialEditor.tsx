import { useRef, useState } from 'react';
import { ChevronDown, ImagePlus, RotateCcw } from 'lucide-react';
import { editorialLayout, type EditorialEdits, type EditorialStyle } from '../../utils/editorialLayout';
import { PhotoPicker, Thumbnail, type PhotoSources } from './PosterPhotoPicker';

type Props = PhotoSources & {
  style: EditorialStyle;
  edits: EditorialEdits;
  onChange: (value: EditorialEdits) => void;
};
type Slot = { key: string; label: string; image?: string; auto?: string };
export function EditorialEditor({ style, edits, onChange, ...sources }: Props) {
  const [expanded, setExpanded] = useState(true);
  const [picker, setPicker] = useState<Slot>();
  const scroll = useRef<HTMLDivElement>(null);
  const savedTop = useRef(0);
  const m = editorialLayout(sources.timeline, style, edits);
  const exhibition = style === 'exhibition',
    atlas = style === 'atlas';
  function back() {
    setPicker(undefined);
    requestAnimationFrame(() => {
      if (scroll.current) scroll.current.scrollTop = savedTop.current;
    });
  }
  function change(patch: EditorialEdits) {
    onChange({ ...edits, ...patch });
  }
  function editEntry(key: string, patch: NonNullable<EditorialEdits['entries']>[string]) {
    change({ entries: { ...edits.entries, [key]: { ...edits.entries?.[key], ...patch } } });
  }
  function picture(slot: Slot) {
    return (
      <button
        type="button"
        className="poster-thumb"
        aria-label={slot.label}
        title={slot.label}
        onClick={() => {
          savedTop.current = scroll.current?.scrollTop ?? 0;
          setPicker(slot);
        }}
      >
        <Thumbnail src={slot.image} />
        <span>
          <ImagePlus size={14} />
        </span>
      </button>
    );
  }
  function field(label: string, value: string, set: (v: string) => void, max = 160, multi = false) {
    return (
      <label className="editorial-field">
        {label}
        {multi ? (
          <textarea
            aria-label={label}
            rows={3}
            value={value}
            maxLength={max}
            onChange={(e) => set(e.target.value)}
          />
        ) : (
          <input type="text" value={value} maxLength={max} onChange={(e) => set(e.target.value)} />
        )}
      </label>
    );
  }
  function choose(mode: 'all' | 'none' | 'sample') {
    change({
      ...(mode === 'sample' ? { startOnly: true } : {}),
      entries: Object.fromEntries(
        m.all.map((s) => [
          s.key,
          {
            ...edits.entries?.[s.key],
            hidden: mode === 'none' || (mode === 'sample' && ['st_dragon', 'st_tiangong'].includes(s.source.id)),
          },
        ]),
      ),
    });
  }
  return (
    <aside
      className="poster-edit editorial-edit"
      data-expanded={expanded}
      aria-label="Оформление плаката"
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
          heading={picker.label}
          automatic={picker.auto}
          selected={picker.image}
          onBack={back}
          onPick={(url) => {
            const patch: EditorialEdits = { photos: { ...edits.photos, [picker.key]: url } };
            if (atlas) {
              const index = m.chapters.findIndex((c) => c.key === picker.key);
              if (index !== -1 && edits.captions?.[index] !== undefined) {
                patch.captions = { ...edits.captions };
                delete patch.captions[index];
              }
            }
            change(patch);
            back();
          }}
        />
      ) : (
        <>
          <div className="poster-edit-head">
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              Оформление <ChevronDown size={16} />
            </button>
            <button type="button" disabled={!Object.keys(edits).length} onClick={() => onChange({})}>
              <RotateCcw size={15} />
              Сбросить
            </button>
          </div>
          {expanded && (
            <div className="poster-scroll" ref={scroll}>
              {field('Заголовок', m.title, (heading) => change({ heading }))}
              {field('Рубрика', m.rubric, (rubric) => change({ rubric }), 64)}
              {sources.timeline.stories.some((s) => s.endDate) && (
                <label className="editorial-check">
                  <input
                    type="checkbox"
                    checked={!!edits.startOnly}
                    onChange={(e) => change({ startOnly: e.target.checked })}
                  />
                  Только даты начала событий
                </label>
              )}
              {atlas && field('Подзаголовок', m.subtitle, (subtitle) => change({ subtitle }), 500, true)}
              {style === 'orbit' && (
                <>
                  <h4>Центральная иллюстрация</h4>
                  {picture({
                    key: 'cover',
                    image: m.cover,
                    auto: m.coverAuto,
                    label: 'Выбрать центральную иллюстрацию',
                  })}
                  <label className="editorial-check">
                    <input
                      type="checkbox"
                      checked={!!edits.color}
                      onChange={(e) => change({ color: e.target.checked })}
                    />
                    В цвете
                  </label>
                  {m.items.length > 14 && (
                    <p>
                      Кругов на плакате — {Math.ceil(m.items.length / 14)}. Чтобы оставить один круг, выберите до
                      14 записей.
                    </p>
                  )}
                </>
              )}
              {exhibition && (
                <>
                  <label className="editorial-check">
                    Максимум столбцов
                    <select
                      value={edits.columns ?? 6}
                      onChange={(e) => change({ columns: Number(e.target.value) })}
                    >
                      {[3, 4, 5, 6].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <div className="poster-choices">
                    {[false, true].map((color) => (
                      <button
                        type="button"
                        key={String(color)}
                        aria-pressed={m.all.length > 0 && m.all.every((s) => s.color === color)}
                        onClick={() => {
                          const entries = { ...edits.entries };
                          for (const key of Object.keys(entries))
                            entries[key] = { ...entries[key], color: undefined };
                          change({ entries, color });
                        }}
                      >
                        {color ? 'Все в цвете' : 'Все ч/б'}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {atlas && m.items.length > 0 && (
                <>
                  <label className="editorial-check">
                    Количество глав
                    <select
                      value={Math.min(edits.chapterCount ?? 0, m.items.length)}
                      onChange={(e) => change({ chapterCount: +e.target.value || undefined })}
                    >
                      <option value="0">Авто · {Math.ceil(m.items.length / 5)}</option>
                      {Array.from({ length: Math.min(24, m.items.length) }, (_, i) => (
                        <option key={i}>{i + 1}</option>
                      ))}
                    </select>
                  </label>
                  {m.chapters.map((ch, i) => (
                    <div className="editorial-section" key={ch.key}>
                      <div className="poster-chapter">
                        {picture({ ...ch, label: 'Выбрать фото главы ' + (i + 1) })}
                        {field('Глава ' + (i + 1), ch.title, (v) =>
                          change({ chapters: { ...edits.chapters, [i]: v } }),
                        )}
                      </div>
                      {ch.image &&
                        field(
                          'Подпись к фото ' + (i + 1),
                          ch.caption,
                          (v) => change({ captions: { ...edits.captions, [i]: v } }),
                          200,
                        )}
                    </div>
                  ))}
                </>
              )}
              <h3>
                На плакате · {m.items.length} из {m.all.length}
              </h3>
              <div className="poster-choices">
                <button type="button" onClick={() => choose('all')}>
                  Все
                </button>
                <button type="button" onClick={() => choose('none')}>
                  Снять
                </button>
                {sources.timeline.isDemo && m.all.length === 14 && (
                  <button type="button" onClick={() => choose('sample')}>
                    Как в образце
                  </button>
                )}
              </div>
              {!m.items.length && <p role="alert">Выберите хотя бы одно событие или процесс.</p>}
              {m.all.map((s, i) => (
                <div className="editorial-section" key={s.key}>
                  <label className="editorial-check">
                    <input
                      type="checkbox"
                      checked={!s.hidden}
                      onChange={() => editEntry(s.key, { hidden: !s.hidden })}
                    />
                    {s.process ? 'Процесс · ' : ''}
                    {s.year}
                    {s.hidden ? ' · ' + s.name : ''}
                  </label>
                  {!s.hidden && (
                    <>
                      <div className="poster-chapter">
                        {exhibition && picture({ ...s, label: 'Фото — ' + s.name })}
                        {field('Название ' + (i + 1), s.title, (title) => editEntry(s.key, { title }), 200)}
                      </div>
                      {exhibition && s.image && (
                        <label className="editorial-check">
                          <input
                            type="checkbox"
                            checked={s.color}
                            onChange={() => editEntry(s.key, { color: !s.color })}
                          />
                          В цвете
                        </label>
                      )}
                      {atlas &&
                        field('Описание ' + (i + 1), s.note, (note) => editEntry(s.key, { note }), 500, true)}
                    </>
                  )}
                </div>
              ))}
              <p>Правки действуют только для этого шаблона до закрытия предпросмотра.</p>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
