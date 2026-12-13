import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Printer,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  DateFormatPreset,
  FontChoice,
  PrivacyMode,
  TimelineData,
  TimelineEditorMember,
  TimelineSettings,
} from '../../types/timeline';
import { exportTimelineToCsv } from '../../utils/timelineMath';

interface ShareTabProps {
  timeline: TimelineData;
  isSignedIn: boolean;
  isOwner: boolean;
  canEditMeta: boolean;
  groupCode: string;
  editors: TimelineEditorMember[];
  onToggleGroupEdit: (enabled: boolean) => void;
  onSaveGroupCode: (code: string) => Promise<void>;
  onRemoveEditor: (uid: string) => Promise<void>;
  onSignIn: () => void;
  onImportJson: (imported: TimelineData) => void;
  onRefreshFromCloud: () => Promise<void>;
}

export const ShareTab: React.FC<ShareTabProps> = ({
  timeline,
  isSignedIn,
  isOwner,
  canEditMeta,
  groupCode,
  editors,
  onToggleGroupEdit,
  onSaveGroupCode,
  onRemoveEditor,
  onSignIn,
  onImportJson,
  onRefreshFromCloud,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [codeDraft, setCodeDraft] = useState(groupCode || 'KLASS2026');
  const [savingCode, setSavingCode] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (groupCode) setCodeDraft(groupCode);
  }, [groupCode]);

  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://lenta.app/';
  const shareUrl = `${baseUrl}?timeline=${encodeURIComponent(timeline.id)}`;
  const embedCode = `<iframe src="${shareUrl}&embed=1" width="100%" height="620" style="border:0;border-radius:8px;" allowfullscreen title="${timeline.title.replace(/"/g, '&quot;')}"></iframe>`;
  const isLocalOnlyTimeline = Boolean(
    timeline.isDemo || timeline.ownerId === 'guest' || timeline.ownerId === 'demo'
  );

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback for environments where Clipboard API is unavailable.
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 1800);
      } catch {
        setCopiedKey(null);
      }
    }
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      app: 'lenta',
      timeline,
    };
    downloadFile(
      JSON.stringify(payload, null, 2),
      `${timeline.title.replace(/[^\wа-яА-ЯёЁ-]+/g, '_') || 'lenta'}.json`,
      'application/json;charset=utf-8'
    );
  };

  const handleExportCsv = () => {
    const csv = exportTimelineToCsv(timeline);
    downloadFile(
      csv,
      `${timeline.title.replace(/[^\wа-яА-ЯёЁ-]+/g, '_') || 'lenta'}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const parsed = data?.timeline ?? data;
      if (!parsed || typeof parsed.title !== 'string' || !Array.isArray(parsed.stories)) {
        setImportError('Проверьте формат файла проекта Ленты.');
        return;
      }
      onImportJson(parsed);
    } catch {
      setImportError('Не удалось прочитать JSON-файл.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-medium text-neutral-500 truncate">{timeline.title}</p>
        <h3 className="text-lg font-bold text-neutral-950">Файлы проекта</h3>
      </div>

      {/* Print, Export & Import */}
      <div className="space-y-2 border-t border-neutral-200 pt-4">
        <button className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 font-semibold text-white disabled:opacity-45"
          disabled={rendering || !timeline.stories.length} onClick={async () => {
            setRendering(true);
            setImportError('');
            try {
              const {exportPoster} = await import('../../utils/exportPoster');
              const skipped = await exportPoster(timeline);
              if (skipped) setImportError('PNG готов. Не удалось загрузить изображений по внешним ссылкам — ' + skipped + '.');
            } catch (error) {
              setImportError(error instanceof Error ? error.message : 'Не удалось сохранить PNG.');
            } finally { setRendering(false); }
          }}>
          <Download size={17}/>{rendering ? 'Создаём изображение…' : 'Скачать ленту в PNG'}
        </button>
        <p className="text-xs text-neutral-400">Все события по категориям, включая скрытые. Для переноса проекта со всеми настройками выберите JSON.</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Печать / PDF
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Экспорт CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
          >
            <Download className="h-3.5 w-3.5" />
            Экспорт JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!canEditMeta}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-45 disabled:cursor-not-allowed"
            title={!canEditMeta ? 'Импорт доступен только владельцу шкалы' : undefined}
          >
            <Upload className="h-3.5 w-3.5" />
            Импорт JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            className="sr-only"
          />
        </div>
        {importError && <p className="text-xs font-medium text-rose-600">{importError}</p>}
      </div>

      {/* Direct Link */}
      <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700">
          <Link2 className="h-3.5 w-3.5 text-neutral-500" />
          Ссылка на временную шкалу
        </label>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Прямая ссылка на временную шкалу"
            className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-neutral-50 px-2.5 py-2 text-xs font-timeline-mono text-neutral-700"
          />
          <button
            type="button"
            onClick={() => copyText(shareUrl, 'link')}
            className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 whitespace-nowrap"
          >
            {copiedKey === 'link' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedKey === 'link' ? 'Готово' : 'Копировать'}
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            readOnly
            value={timeline.id}
            aria-label="ID временной шкалы"
            className="min-w-0 flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-[11px] font-timeline-mono text-neutral-500"
          />
          <button
            type="button"
            onClick={() => copyText(timeline.id, 'id')}
            className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 whitespace-nowrap"
            title="Скопировать ID шкалы (нужен для группового редактирования)"
          >
            {copiedKey === 'id' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedKey === 'id' ? 'Готово' : 'ID'}
          </button>
        </div>
        {isLocalOnlyTimeline && !timeline.isDemo && (
          <p className="text-[11px] leading-relaxed text-amber-700">
            Эта шкала сейчас сохранена только в этом браузере. Войдите и нажмите «Сохранить», чтобы получить облачную ссылку для других.
          </p>
        )}
        {timeline.isDemo && (
          <p className="text-[11px] leading-relaxed text-neutral-500">
            Это демо-шкала. Ссылка откроет демо-версию. Чтобы поделиться своей шкалой, сохраните её как отдельную.
          </p>
        )}
        {!isLocalOnlyTimeline && isSignedIn && (
          <button
            type="button"
            onClick={() => {
              void onRefreshFromCloud();
            }}
            className="inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            Обновить из облака
          </button>
        )}
      </div>

      {/* Group Editing (Classroom / Team collaboration!) */}
      <div className="space-y-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-blue-600" />
            <span className="text-xs font-bold text-neutral-900">Групповое редактирование</span>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-neutral-700">
            <input
              type="checkbox"
              checked={timeline.groupEditEnabled}
              disabled={!isOwner}
              onChange={(e) => onToggleGroupEdit(e.target.checked)}
              className="h-4 w-4 rounded accent-blue-600"
            />
            Вкл
          </label>
        </div>
        <p className="text-[11px] leading-relaxed text-neutral-600">
          Идеально для учителя и класса: ученики смогут добавлять и редактировать истории на одной общей шкале по секретному коду приглашения.
        </p>

        {!isSignedIn && (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Войти через Google для совместной работы
          </button>
        )}

        {isSignedIn && isOwner && timeline.groupEditEnabled && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <KeyRound className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-neutral-400" />
                <input
                  type="text"
                  value={codeDraft}
                  onChange={(e) => setCodeDraft(e.target.value)}
                  placeholder="Код доступа (минимум 6 символов)"
                  aria-label="Секретный код группового редактирования"
                  className="w-full rounded-md border border-neutral-300 bg-white py-1.5 pr-2.5 pl-8 text-xs font-timeline-mono text-neutral-900"
                />
              </div>
              <button
                type="button"
                disabled={savingCode || codeDraft.trim().length < 6}
                onClick={async () => {
                  setSavingCode(true);
                  try {
                    await onSaveGroupCode(codeDraft.trim());
                  } finally {
                    setSavingCode(false);
                  }
                }}
                className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-40 whitespace-nowrap"
              >
                {savingCode ? '...' : 'Сохранить код'}
              </button>
            </div>
            <p className="text-[11px] text-neutral-500">
              Передайте участникам ID шкалы и этот код. Для безопасности используйте неочевидный код и меняйте его при необходимости.
            </p>

            {editors.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold text-neutral-600">
                  Участники ({editors.length}):
                </p>
                {editors.map((ed) => (
                  <div
                    key={ed.uid}
                    className="flex items-center justify-between rounded border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium text-neutral-800">{ed.displayName}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveEditor(ed.uid)}
                      aria-label={`Удалить участника ${ed.displayName}`}
                      className="text-neutral-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Embed on Website / Blog */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700">
            <Code2 className="h-3.5 w-3.5 text-neutral-500" />
            Встроить на сайт или в блог
          </label>
          <button
            type="button"
            onClick={() => copyText(embedCode, 'embed')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800"
          >
            {copiedKey === 'embed' ? 'Скопировано!' : 'Копировать код'}
          </button>
        </div>
        <textarea
          readOnly
          rows={3}
          value={embedCode}
          aria-label="HTML код для встраивания шкалы"
          className="w-full rounded-lg border border-neutral-300 bg-neutral-50 p-2.5 font-timeline-mono text-[11px] text-neutral-700"
        />
      </div>


    </div>
  );
};

interface SettingsTabProps {
  timeline: TimelineData;
  canEditMeta: boolean;
  onUpdateSettings: (patch: Partial<TimelineSettings>) => void;
  onUpdatePrivacy: (privacy: PrivacyMode) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  timeline,
  canEditMeta,
  onUpdateSettings,
  onUpdatePrivacy,
}) => {
  return (
    <div className="space-y-5">
      {!canEditMeta && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          Только владелец шкалы может менять настройки доступа и отображения.
        </div>
      )}
      <fieldset disabled={!canEditMeta} className="space-y-5 disabled:opacity-75">
      <div>
        <p className="text-[11px] font-medium text-neutral-500 truncate">{timeline.title}</p>
        <h3 className="text-lg font-bold text-neutral-950">Настройки</h3>
      </div>

      {/* Privacy */}
      <div>
        <label htmlFor="set-privacy" className="block text-xs font-semibold text-neutral-700 mb-1">
          Конфиденциальность
        </label>
        <select
          id="set-privacy"
          value={timeline.privacy}
          onChange={(e) => onUpdatePrivacy(e.target.value as PrivacyMode)}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900"
        >
          <option value="public">Публичная (видна всем и по ссылке)</option>
          <option value="unlisted">Доступ только по прямой ссылке</option>
          <option value="private">Приватная (только для автора и редакторов)</option>
        </select>
      </div>

      {/* Font Family */}
      <div>
        <label htmlFor="set-font" className="block text-xs font-semibold text-neutral-700 mb-1">
          Шрифт временной шкалы
        </label>
        <select
          id="set-font"
          value={timeline.settings.fontFamily}
          onChange={(e) => onUpdateSettings({ fontFamily: e.target.value as FontChoice })}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900"
        >
          <option value="manrope">Manrope (современный гротеск)</option>
          <option value="editorial">Playfair Display + Lora (журнальная антиква)</option>
          <option value="mono">JetBrains Mono (архивный моноширинный)</option>
        </select>
      </div>

      {/* Global Date Format */}
      <div>
        <label htmlFor="set-date-fmt" className="block text-xs font-semibold text-neutral-700 mb-1">
          Формат дат по умолчанию
        </label>
        <select
          id="set-date-fmt"
          value={timeline.settings.dateFormat}
          onChange={(e) =>
            onUpdateSettings({ dateFormat: e.target.value as DateFormatPreset })
          }
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900"
        >
          <option value="auto">Автоматически (12 апреля 1961)</option>
          <option value="d MMMM yyyy">Полный (12 апреля 1961)</option>
          <option value="dd.MM.yyyy">Цифровой (12.04.1961)</option>
          <option value="MMMM yyyy">Месяц и год (Апрель 1961)</option>
          <option value="yyyy">Только год (1961)</option>
        </select>
      </div>

      {/* Language */}
      <div>
        <label htmlFor="set-lang" className="block text-xs font-semibold text-neutral-700 mb-1">
          Язык шкалы
        </label>
        <select
          id="set-lang"
          value={timeline.settings.language}
          onChange={(e) =>
            onUpdateSettings({ language: e.target.value as 'ru' | 'en' })
          }
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900"
        >
          <option value="ru">Русский</option>
          <option value="en">Русский (международный формат)</option>
        </select>
      </div>

      {/* Timeline Controls Toggles */}
      <div className="space-y-2.5 border-t border-neutral-200 pt-4">
        <span className="block text-xs font-semibold text-neutral-700">
          Элементы управления на шкале
        </span>

        {[
          { key: 'showMinimap' as const, label: 'Интерактивный нижний ползунок' },
          { key: 'show3dButton' as const, label: 'Кнопка переключения 2D / 3D' },
          { key: 'showZoomControls' as const, label: 'Управление масштабом' },
          { key: 'showSearch' as const, label: 'Поиск событий на шкале' },
        ].map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-center justify-between text-xs text-neutral-700"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={timeline.settings[item.key]}
              onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
              className="h-4 w-4 rounded accent-blue-600"
            />
          </label>
        ))}
      </div>
      </fieldset>
    </div>
  );
};
