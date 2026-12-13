import React, { useEffect } from 'react';
import { Image as ImageIcon, X } from 'lucide-react';
import { BUILT_IN_GALLERY } from '../../data/demoTimeline';

interface ImagePickerPopoverProps {
  onSelect: (url: string) => void;
  onClose: () => void;
}

export const ImagePickerPopover: React.FC<ImagePickerPopoverProps> = ({
  onSelect,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Выбрать изображение из галереи"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-neutral-600" />
            <h3 className="text-sm font-bold text-neutral-900">Галерея изображений Ленты</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть галерею"
            className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <p className="text-xs text-neutral-500 mb-3.5">
            Выберите готовое изображение для карточки или заставки, либо вставьте прямую веб-ссылку в поле редактора.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {BUILT_IN_GALLERY.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item.url);
                  onClose();
                }}
                className="group overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 text-left transition-all hover:border-blue-500 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-neutral-900">
                  <img
                    src={item.url}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </div>
                <p className="px-2.5 py-2 text-[11px] font-medium text-neutral-800 line-clamp-2">
                  {item.title}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
