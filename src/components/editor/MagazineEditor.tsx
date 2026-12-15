import { useRef, useState } from 'react';
import { ChevronDown, ImagePlus, RotateCcw } from 'lucide-react';
import { magazineLayout, type MagazineEdits, type PhotoSlot } from '../../utils/posterLayout';
import { PhotoPicker, Thumbnail, type PhotoSources } from './PosterPhotoPicker';
type Props = PhotoSources & {
  edits: MagazineEdits;
  onChange: (edits: MagazineEdits) => void;
};

export function MagazineEditor(props: Props) {
  const { timeline, edits, onChange } = props;
  const [slot, setSlot] = useState<PhotoSlot>();
  const [expanded, setExpanded] = useState(true);
  const { chapters, covers } = magazineLayout(timeline, edits);
  const image = (key: PhotoSlot) => (key === 'cover' ? covers[0] : chapters[key]?.photos[0]);
  const buttons = useRef<Partial<Record<PhotoSlot, HTMLButtonElement | null>>>({});
  function back() {
    setSlot(undefined);
    if (slot !== undefined) requestAnimationFrame(() => buttons.current[slot]?.focus());
  }
  function pickButton(key: PhotoSlot) {
    const label = key === 'cover' ? 'Выбрать обложку' : 'Выбрать фото главы ' + (key + 1);
    return (
      <button
        type="button"
        className="poster-thumb"
        aria-label={label}
        title={label}
        ref={(node) => {
          buttons.current[key] = node;
        }}
        onClick={() => setSlot(key)}
      >
        <Thumbnail src={image(key)} />
        <span>
          <ImagePlus size={15} />
        </span>
      </button>
    );
  }
  return (
    <aside
      className="poster-edit"
      aria-label="Оформление фотоплаката"
      data-expanded={expanded}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && slot !== undefined) {
          e.preventDefault();
          back();
        }
      }}
    >
      {slot !== undefined ? (
        <PhotoPicker
          {...props}
          heading={slot === 'cover' ? 'Обложка' : 'Фото главы ' + (slot + 1)}
          automatic={magazineLayout(timeline).covers[0]}
          selected={image(slot)}
          onBack={back}
          onPick={(url) => {
            onChange({ ...edits, images: { ...edits.images, [slot]: url } });
            back();
          }}
        />
      ) : (
        <>
          <div className="poster-edit-head">
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              Оформление <ChevronDown size={16} />
            </button>
            <button
              type="button"
              aria-label="Сбросить настройки фотоплаката"
              title="Сбросить настройки фотоплаката"
              disabled={!edits.images && !edits.titles}
              onClick={() => onChange({})}
            >
              <RotateCcw size={15} />
              Сбросить
            </button>
          </div>
          {expanded && (
            <div className="poster-scroll">
              <h4>Обложка</h4>
              {pickButton('cover')}
              {chapters.map(({ range, defaultTitle }, i) => (
                <div className="poster-chapter" key={i}>
                  {pickButton(i)}
                  <label>
                    Глава {i + 1} · {range}
                    <input
                      type="text"
                      aria-label={'Название главы ' + (i + 1)}
                      value={edits.titles?.[i] ?? defaultTitle}
                      placeholder={defaultTitle}
                      maxLength={160}
                      onChange={(e) => onChange({ ...edits, titles: { ...edits.titles, [i]: e.target.value } })}
                    />
                  </label>
                </div>
              ))}
              <p>Настройки действуют до закрытия предпросмотра.</p>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
